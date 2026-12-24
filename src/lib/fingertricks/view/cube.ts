import { Group, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { expandMoveNotation } from "@/lib/cube/algorithms";
import { faceletIndex } from "@/lib/cube/cube-appearance";
import { createCubeStyleAssets } from "@/lib/cube/cube-style-renderer";
import { CUBE_RENDER_COLORS, type CubeStyle } from "@/lib/cube/cube-style";
import type { CubeFace, CubeMoveLayer } from "@/lib/cube/smart-cube";
import type { PlaybackStep } from "../playback";

const normals = {
  U: new Vector3(0, 1, 0), D: new Vector3(0, -1, 0),
  F: new Vector3(0, 0, 1), B: new Vector3(0, 0, -1),
  R: new Vector3(1, 0, 0), L: new Vector3(-1, 0, 0),
};
const axes: Record<CubeMoveLayer, Vector3> = { ...normals, M: normals.L, E: normals.D, S: normals.F };
const faces = Object.keys(normals) as CubeFace[];

type Pose = { position: Vector3; quaternion: Quaternion };
function turn(state: Pose[], move: string, fraction: number, out: Pose[]) {
  const layers = expandMoveNotation(move);
  const rotation = new Quaternion();
  state.forEach(({ position, quaternion }, i) => {
    const piece = out[i];
    piece.position.copy(position);
    piece.quaternion.copy(quaternion);
    for (const { layer, dir } of layers) {
      const axis = axes[layer];
      if (position.dot(axis) !== (layer in normals ? 1 : 0)) continue;
      rotation.setFromAxisAngle(axis, -dir * fraction * Math.PI / 2);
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
  const stickers: { material: MeshBasicMaterial; color: string; lower: boolean }[] = [];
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
      stickers.push({ material, color, lower: y !== 1 });
      const mesh = new Mesh(assets.flatSticker, material);
      mesh.position.copy(normal).multiplyScalar(assets.spec.offset);
      mesh.quaternion.setFromUnitVectors(normals.F, normal);
      assets.applyFaceStyle(mesh, x, y, z);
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
  const states = steps.map(step => {
    const before = capture();
    turn(before, step.turn, 1, pieces);
    return before;
  });
  return {
    root,
    show(index: number, progress: number) {
      turn(states[index], steps[index].turn, progress, pieces);
    },
    focus(enabled: boolean) {
      for (const s of stickers) s.material.color.set(enabled && s.lower ? CUBE_RENDER_COLORS.dimmedSticker : s.color);
    },
    dispose() {
      materials.forEach(m => m.dispose());
      assets.dispose();
    },
  };
}
