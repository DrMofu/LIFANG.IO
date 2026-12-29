import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { expandMoveNotation } from "@/lib/cube/algorithms";
import { faceletIndex } from "@/lib/cube/cube-appearance";
import { createCubeStyleAssets } from "@/lib/cube/cube-style-renderer";
import { CUBE_RENDER_COLORS, type CubeStyle } from "@/lib/cube/cube-style";
import type { CubeFace, CubeMoveLayer } from "@/lib/cube/smart-cube";
import type { Digit, PlaybackFrame, PlaybackStep, Side } from "../playback";

const normals = {
  U: new Vector3(0, 1, 0), D: new Vector3(0, -1, 0),
  F: new Vector3(0, 0, 1), B: new Vector3(0, 0, -1),
  R: new Vector3(1, 0, 0), L: new Vector3(-1, 0, 0),
};
const axes: Record<CubeMoveLayer, Vector3> = { ...normals, M: normals.L, E: normals.D, S: normals.F };
const contactColor = new Color("#45e4ff");
const digits: Digit[] = ["thumb", "index", "middle", "ring", "little"];
const faces = Object.keys(normals) as CubeFace[];

type Pose = { position: Vector3; quaternion: Quaternion };
function turn(state: Pose[], move: string, fraction: number, out: Pose[]) {
  const triple = move.endsWith("3");
  const layers = expandMoveNotation(triple ? move[0] : move);
  const rotation = new Quaternion();
  state.forEach(({ position, quaternion }, i) => {
    const piece = out[i];
    piece.position.copy(position);
    piece.quaternion.copy(quaternion);
    for (const { layer, dir } of layers) {
      const axis = axes[layer];
      if (position.dot(axis) !== (layer in normals ? 1 : 0)) continue;
      rotation.setFromAxisAngle(axis, -dir * fraction * (triple ? 3 : 1) * Math.PI / 2);
      piece.position.applyQuaternion(rotation);
      piece.quaternion.premultiply(rotation);
    }
    if (Math.abs(fraction) === 1) piece.position.round();
  });
}

export interface CubeView {
  style: CubeStyle;
  colors: Record<CubeFace, string>;
  facelets?: string;
  solvedStart: boolean;
}

export function createCube(steps: readonly PlaybackStep[], view: CubeView) {
  const root = new Group();
  root.scale.setScalar(.24);
  const assets = createCubeStyleAssets(view.style);
  const materials: MeshBasicMaterial[] = [];
  const pieces: Group[] = [];
  const stickers: { piece: number; normal: Vector3; mesh: Mesh; overlay?: MeshBasicMaterial; material: MeshBasicMaterial; color: string; lower: boolean }[] = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    if (!x && !y && !z) continue;
    const piece = new Group();
    piece.position.set(x, y, z);
    const body = new MeshBasicMaterial({ color: assets.spec.bodyColor });
    materials.push(body);
    piece.add(assets.bodyMesh(x, y, z, body));
    for (const face of faces) {
      const normal = normals[face];
      if (normal.dot(piece.position) !== 1) continue;
      const mark = view.facelets?.[faceletIndex(face, x, y, z)] ?? face;
      const color = mark === "X" ? CUBE_RENDER_COLORS.dimmedSticker : view.colors[mark as CubeFace];
      const material = new MeshBasicMaterial({ color });
      materials.push(material);
      const mesh = new Mesh(assets.flatSticker, material);
      mesh.position.copy(normal).multiplyScalar(assets.spec.offset);
      mesh.quaternion.setFromUnitVectors(normals.F, normal);
      assets.applyFaceStyle(mesh, x, y, z);
      stickers.push({ piece: pieces.length, normal, mesh, material, color, lower: y !== 1 });
      piece.add(mesh);
    }
    root.add(piece);
    pieces.push(piece);
  }

  // Cache exact boundary poses so dragging backwards never accumulates turns.
  const capture = () => pieces.map(p => ({ position: p.position.clone(), quaternion: p.quaternion.clone() }));
  if (!view.facelets && !view.solvedStart) {
    for (const step of steps.toReversed()) turn(capture(), step.turn, -1, pieces);
  }
  type Contact = { phase: number; sticker: typeof stickers[number]; side: Side; digit: Digit };
  const contacts: Contact[][] = [];
  const states = steps.map(step => {
    const before = capture();
    const targets: Contact[] = [];
    // G denotes a grip, not a contact. A relay's second cell is numbered
    // in space after 90° for a double turn or 180° for a triple turn.
    const phases = step.symbol.split(" ").at(-1)!.split(",");
    phases.forEach((phase, index) => {
      if (index) turn(before, step.turn, step.turn.endsWith("3") ? 2/3 : .5, pieces);
      for (const [, side, finger, cells] of phase.matchAll(/([LR])([1-5])@([UDFBLR][1-9](?:&[UDFBLR][1-9])?)/g)) {
        for (const cell of cells.split("&")) {
          const face = cell[0] as CubeFace;
          const sticker = stickers.find(({ piece, normal }) => {
            const { position, quaternion } = pieces[piece];
            if (normal.clone().applyQuaternion(quaternion).round().dot(normals[face]) !== 1) return false;
            const { x, y, z } = position;
            return faceletIndex(face, Math.round(x), Math.round(y), Math.round(z)) % 9 + 1 === Number(cell[1]);
          });
          if (sticker) targets.push({ phase: index, sticker, side: side as Side, digit: digits[Number(finger) - 1] });
        }
      }
    });
    contacts.push(targets);
    turn(before, step.turn, 1, pieces);
    return before;
  });
  // Only the translucent contact layer draws through the cube and hands.
  function overlayFor(sticker: typeof stickers[number]) {
    if (sticker.overlay) return sticker.overlay;
    const material = new MeshBasicMaterial({
      color: contactColor, transparent: true, side: DoubleSide, depthTest: false, depthWrite: false,
    });
    material.forceSinglePass = true;
    const overlay = new Mesh(sticker.mesh.geometry, material);
    overlay.renderOrder = 1;
    sticker.mesh.add(overlay);
    materials.push(material);
    sticker.overlay = material;
    return material;
  }

  let focused = false;
  let active: Contact[] = [];
  function restore(s: typeof stickers[number]) {
    if (s.overlay) s.overlay.visible = false;
    s.material.color.set(focused && s.lower ? CUBE_RENDER_COLORS.dimmedSticker : s.color);
  }
  return {
    root,
    show(index: number, progress: number, light?: PlaybackFrame["light"]) {
      turn(states[index], steps[index].turn, progress, pieces);
      for (const { sticker } of active) restore(sticker);
      active = contacts[index];
      for (const { sticker, side, digit, phase } of active) {
        const phases = steps[index].phases;
        if (phases?.length === 2 && phase !== Number(progress >= (steps[index].turn.endsWith("3") ? 2/3 : .5))) continue;
        const strength = light?.[side]?.[digit] ?? 0;
        if (!strength) continue;
        sticker.material.color.lerp(contactColor, strength * .9);
        const overlay = overlayFor(sticker);
        overlay.visible = true;
        overlay.opacity = strength * .55;
      }
    },
    focus(enabled: boolean) {
      focused = enabled;
      stickers.forEach(restore);
    },
    dispose() {
      materials.forEach(m => m.dispose());
      assets.dispose();
    },
  };
}
