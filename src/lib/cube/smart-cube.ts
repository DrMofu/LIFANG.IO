import * as THREE from "three";
import { CUBE_RENDER_COLORS, DEFAULT_CUBE_STYLE, type CubeStyle } from "@/lib/cube/cube-style";
import { createCubeStyleAssets } from "@/lib/cube/cube-style-renderer";
import {
  DEFAULT_BACK_FACE_PROJECTION_DISTANCE, DEFAULT_ORIENTATION, DEFAULT_RENDER_MAX_FPS,
  HARDWARE_ORIENTATION, faceletIndex, getFaceHexColors, getOrientationMapping,
  type CubeColor, type CubeOrientation,
} from "@/lib/cube/cube-appearance";
import { expandMoveNotation } from "@/lib/cube/algorithms";
import { isNightMode, subscribeNightMode } from "@/lib/settings/theme";

export type CubeFace = "U" | "D" | "L" | "R" | "F" | "B";
export type CubeSlice = "M" | "E" | "S";
export type CubeMoveLayer = CubeFace | CubeSlice;

export type CubeQuaternion = {
  x: number;
  y: number;
  z: number;
  w: number;
};

export type CubeGyroPose = CubeQuaternion & { reference?: CubeQuaternion };

export type CubeDisplayState = {
  cameraDistance: number;
  cameraLatitude: number;
  cameraLongitude: number;
};

export type CubeCameraDistanceRange = {
  min: number;
  max: number;
};

export type CubeCameraViewportInsets = {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
};

export type CubeSceneOffset = {
  x?: number;
  y?: number;
  z?: number;
};

export const DEFAULT_CUBE_DISPLAY_STATE: CubeDisplayState = {
  cameraDistance: 7,
  cameraLatitude: 35,
  cameraLongitude: 45,
};

export type SmartCubeApi = {
  applyMove(layer: CubeMoveLayer, dir?: 1 | -1, durationMs?: number): void;
  applyMoves(moves: Array<{ layer: CubeMoveLayer; dir: 1 | -1 }>, durationMs?: number): void;
  setFacelets(facelets: string): boolean;
  setFormulaFacelets(facelets: string): boolean;
  setGyroOrientation(quaternion: CubeGyroPose): void;
  resetGyroOrientation(): void;
  resetDisplayOrientation(): void;
  getDisplayState(): CubeDisplayState;
  setInteractionLocked(locked: boolean): void;
  setRenderingPaused(paused: boolean): void;
  setLowerLayerDimmed(dimmed: boolean): void;
  setTransparentFormulaFacelets(enabled: boolean): void;
  setBackFaceProjectionDistance(distance: number): void;
  reset(): void;
  setHintMove(move: string | null): void;
  isAnimating(): boolean;
  queueLength(): number;
  dispose(): void;
};

const FACE_COLORS = getFaceHexColors(DEFAULT_ORIENTATION);
const TRANSPARENT_FORMULA_CUBIE_OPACITY = 0.045;
const TRANSPARENT_FORMULA_FACELET_OPACITY = 0.1;

const LAYER_AXIS: Record<CubeMoveLayer, { axis: "x" | "y" | "z"; sign: 1 | -1; coord: -1 | 0 | 1 }> = {
  R: { axis: "x", sign: 1, coord: 1 },
  L: { axis: "x", sign: -1, coord: -1 },
  M: { axis: "x", sign: -1, coord: 0 },
  U: { axis: "y", sign: 1, coord: 1 },
  D: { axis: "y", sign: -1, coord: -1 },
  E: { axis: "y", sign: -1, coord: 0 },
  F: { axis: "z", sign: 1, coord: 1 },
  B: { axis: "z", sign: -1, coord: -1 },
  S: { axis: "z", sign: 1, coord: 0 },
};

const HOME_ORIENTATION = new THREE.Quaternion();
const DEFAULT_CAMERA_DISTANCE = DEFAULT_CUBE_DISPLAY_STATE.cameraDistance;
const MIN_CAMERA_DISTANCE = 5.0;
const MAX_CAMERA_DISTANCE = 14.0;
const CAMERA_ZOOM_SPEED = 0.0014;
const CAMERA_ORBIT_RADIUS_SCALE = Math.sqrt(3);
const DEFAULT_CAMERA_LATITUDE = DEFAULT_CUBE_DISPLAY_STATE.cameraLatitude;
const DEFAULT_CAMERA_LONGITUDE = DEFAULT_CUBE_DISPLAY_STATE.cameraLongitude;
const CAMERA_LATITUDE_LIMIT = 35;
const CAMERA_ORBIT_DRAG_SPEED = 2;
const GYRO_SETTLE_ANGLE = 0.001;
const GYRO_FOLLOW_SLERP = 0.35;
const BACK_FACE_PROJECTION_BORDER_OFFSET = 0.006;
const BACK_FACE_PROJECTION_BORDER_OPACITY = 0.82;
const PROJECTION_DISTANCE_EPSILON = 1e-6;

const COLOR_VECTOR: Record<CubeColor, THREE.Vector3> = {
  white: new THREE.Vector3(0, 1, 0),
  yellow: new THREE.Vector3(0, -1, 0),
  green: new THREE.Vector3(0, 0, 1),
  blue: new THREE.Vector3(0, 0, -1),
  red: new THREE.Vector3(1, 0, 0),
  orange: new THREE.Vector3(-1, 0, 0),
};

const FACE_VECTOR: Record<CubeFace, THREE.Vector3> = {
  U: new THREE.Vector3(0, 1, 0),
  D: new THREE.Vector3(0, -1, 0),
  R: new THREE.Vector3(1, 0, 0),
  L: new THREE.Vector3(-1, 0, 0),
  F: new THREE.Vector3(0, 0, 1),
  B: new THREE.Vector3(0, 0, -1),
};

type StickerMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> & {
  userData: {
    stickerLocalFace: CubeFace;
    stickerBaseColor: string;
    stickerBaseFace: CubeFace;
    stickerLowerLayerDimmed: boolean;
    isProjectionSticker?: boolean;
  };
};

type ProjectionBorderObject = THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial> & {
  userData: {
    isProjectionBorder: true;
  };
};

type CubieFaceRecord = {
  localFace: CubeFace;
  sticker: StickerMesh;
  projectionSticker?: StickerMesh;
  projectionBorder?: ProjectionBorderObject;
  localNormal: THREE.Vector3;
};

type Cubie = THREE.Group & {
  userData: {
    logicalPos: THREE.Vector3;
    homePos: THREE.Vector3;
    faces: CubieFaceRecord[];
  };
};

export type HintArrowStyle = "standard" | "compact";

type HintArrowAssets = {
  group: THREE.Group;
  rings: THREE.Group[];
  geometries: THREE.BufferGeometry[];
  material: THREE.MeshBasicMaterial;
  outline: THREE.MeshBasicMaterial;
};

const AXIS_VECTOR: Record<"x" | "y" | "z", THREE.Vector3> = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};
const HINT_LAYER_COORD_SCALE = 1;
const HINT_MAX_RINGS = 3;

function freezeLocalTransform(object: THREE.Object3D) {
  object.updateMatrix();
  object.matrixAutoUpdate = false;
}

function createHintArrow(style: HintArrowStyle = "standard"): HintArrowAssets {
  const compact = style === "compact";
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthTest: true,
  });
  const outline = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  const radius = 2.2;
  const tubeRadius = 0.065;
  const arcAngle = (Math.PI * 2) / 3;
  const headLength = tubeRadius * 7.2;
  const headRadius = tubeRadius * 3.4;
  const edge = compact ? 0.045 : 0.03;

  // All layers and both directions share the same geometry and theme materials.
  const segments = 10;
  // The open end of the torus starts at +X and runs towards +Y.
  // Match its cross-section with the lower hemisphere, including the outline.
  const tailCap = (size: number) => new THREE.SphereGeometry(
    size, segments, 5, 0, 2 * Math.PI, Math.PI / 2, Math.PI / 2,
  ).translate(radius, 0, 0);
  const arc = new THREE.TorusGeometry(radius, tubeRadius, segments, 40, arcAngle);
  const tail = tailCap(tubeRadius);
  const head = new THREE.ConeGeometry(headRadius, headLength, 18);
  const arcEdge = new THREE.TorusGeometry(radius, tubeRadius + edge, segments, 40, arcAngle);
  const tailEdge = tailCap(tubeRadius + edge);
  const headEdge = new THREE.ConeGeometry(headRadius + edge * 1.5, headLength + edge * 3, 18);

  const group = new THREE.Group();
  const rings = Array.from({ length: HINT_MAX_RINGS }, () => {
    const ring = new THREE.Group();
    // The static thumbnail only needs the front arc. Interactive cubes can be viewed from any angle.
    for (let i = 0; i < (compact ? 1 : 2); i++) {
      const arrow = new THREE.Group();
      const torus = new THREE.Mesh(arc, material);
      const cap = new THREE.Mesh(tail, material);
      const cone = new THREE.Mesh(head, material);
      torus.renderOrder = cap.renderOrder = cone.renderOrder = 10;
      // Align the arrowhead with the tangent at the end of the arc.
      cone.position.set(Math.cos(arcAngle) * radius, Math.sin(arcAngle) * radius, 0);
      cone.rotation.z = arcAngle;
      cone.translateY(headLength / 2 - tubeRadius * 0.4);
      const border = new THREE.Mesh(headEdge, outline);
      border.position.copy(cone.position);
      border.rotation.copy(cone.rotation);
      border.translateY(edge / 2);
      arrow.add(torus, cap, cone, new THREE.Mesh(arcEdge, outline), new THREE.Mesh(tailEdge, outline), border);
      arrow.children.forEach(freezeLocalTransform);
      arrow.rotation.z = i * Math.PI;
      freezeLocalTransform(arrow);
      ring.add(arrow);
    }
    ring.visible = false;
    group.add(ring);
    return ring;
  });
  group.visible = false;
  return { group, rings, geometries: [arc, tail, head, arcEdge, tailEdge, headEdge], material, outline };
}

type QueuedMove = {
  layers: CubeMoveLayer[];
  axis: "x" | "y" | "z";
  targetAngle: number;
  physicalTurn: 1 | -1 | 2;
  durationMs: number;
};

type ActiveMove = QueuedMove & {
  pivot: THREE.Group;
  cubies: Cubie[];
  progress: number;
  lastUpdateTime: number;
};

function isInitialLowerLayerSticker(face: CubeFace, y: number) {
  if (face === "D") return true;
  return (face === "F" || face === "B" || face === "R" || face === "L") && y !== 1;
}

function makeCubie(
  x: number,
  y: number,
  z: number,
  assets: ReturnType<typeof createCubeStyleAssets>,
  colors: Record<CubeFace, string>,
  mapping: ReturnType<typeof getOrientationMapping>,
  facelets?: string,
  formulaFacelets?: string | null,
  transparentFormulaFacelets = false,
  showBackFaceProjection = false,
  backFaceProjectionDistance = DEFAULT_BACK_FACE_PROJECTION_DISTANCE,
  lowerLayerDimmed = false,
): Cubie {
  const transparentFormulaMode = transparentFormulaFacelets && Boolean(formulaFacelets);
  const group = new THREE.Group() as Cubie;
  group.userData.faces = [];
  const inner = new THREE.MeshBasicMaterial({
    color: transparentFormulaMode ? CUBE_RENDER_COLORS.transparentBody : assets.spec.bodyColor,
    transparent: transparentFormulaMode,
    opacity: transparentFormulaMode ? TRANSPARENT_FORMULA_CUBIE_OPACITY : 1,
    depthWrite: !transparentFormulaMode,
  });
  const cube = assets.bodyMesh(x, y, z, inner);
  if (transparentFormulaMode) cube.renderOrder = -2;
  freezeLocalTransform(cube);
  group.add(cube);

  const offset = assets.spec.offset;

  const stickers: Array<{
    face: CubeFace;
    cond: boolean;
    pos: [number, number, number];
    rot: [number, number, number];
  }> = [
    { face: "R", cond: x === 1, pos: [offset, 0, 0], rot: [0, Math.PI / 2, 0] },
    { face: "L", cond: x === -1, pos: [-offset, 0, 0], rot: [0, -Math.PI / 2, 0] },
    { face: "U", cond: y === 1, pos: [0, offset, 0], rot: [-Math.PI / 2, 0, 0] },
    { face: "D", cond: y === -1, pos: [0, -offset, 0], rot: [Math.PI / 2, 0, 0] },
    { face: "F", cond: z === 1, pos: [0, 0, offset], rot: [0, 0, 0] },
    { face: "B", cond: z === -1, pos: [0, 0, -offset], rot: [0, Math.PI, 0] },
  ];

  function resolveSticker(sticker: { face: CubeFace }) {
    let stickerColor = colors[sticker.face];
    let stickerBaseFace = sticker.face;
    let transparentFacelet = false;

    if (facelets) {
      const index = faceletIndex(sticker.face, x, y, z);
      const facelet = facelets[mapping.hardwareIndexes[index]];
      const rawFace = toCubeFace(facelet);
      if (rawFace) {
        stickerBaseFace = rawFace;
        stickerColor = colors[mapping.displayFaces[rawFace]];
      }
    } else if (formulaFacelets) {
      const facelet = formulaFacelets[faceletIndex(sticker.face, x, y, z)];
      if (facelet === "X") {
        stickerColor = CUBE_RENDER_COLORS.dimmedSticker;
        transparentFacelet = transparentFormulaMode;
      } else {
        const formulaFace = toCubeFace(facelet);
        if (formulaFace) {
          stickerBaseFace = formulaFace;
          stickerColor = colors[formulaFace];
        }
      }
    }

    return { stickerColor, stickerBaseFace, transparentFacelet };
  }

  function createStickerMesh(
    sticker: {
      face: CubeFace;
      pos: [number, number, number];
      rot: [number, number, number];
    },
    stickerColor: string,
    stickerBaseFace: CubeFace,
    stickerLowerLayerDimmed: boolean,
    projected: boolean,
    transparentFacelet: boolean,
  ) {
    const transparent = projected || transparentFacelet;
    const parameters = {
      color: lowerLayerDimmed && stickerLowerLayerDimmed ? CUBE_RENDER_COLORS.dimmedSticker : stickerColor,
      side: projected ? THREE.BackSide : transparentFormulaMode ? THREE.DoubleSide : THREE.FrontSide,
      transparent,
      opacity: transparentFacelet ? TRANSPARENT_FORMULA_FACELET_OPACITY : 1,
      depthWrite: !transparent,
      forceSinglePass: transparentFacelet,
    } satisfies THREE.MeshBasicMaterialParameters;
    const mesh = new THREE.Mesh(assets.flatSticker, new THREE.MeshBasicMaterial(parameters)) as StickerMesh;
    if (projected) {
      mesh.position.copy(FACE_VECTOR[sticker.face]).multiplyScalar(backFaceProjectionDistance);
      mesh.renderOrder = -1;
      mesh.userData.isProjectionSticker = true;
    } else {
      mesh.position.set(...sticker.pos);
      if (transparentFacelet) mesh.renderOrder = -1;
    }
    mesh.rotation.set(...sticker.rot);
    if (!projected) assets.applyFaceStyle(mesh, x, y, z);
    mesh.userData.stickerLocalFace = sticker.face;
    mesh.userData.stickerBaseColor = stickerColor;
    mesh.userData.stickerBaseFace = stickerBaseFace;
    mesh.userData.stickerLowerLayerDimmed = stickerLowerLayerDimmed;
    freezeLocalTransform(mesh);
    return mesh;
  }

  function createProjectionBorder(sticker: {
    face: CubeFace;
    rot: [number, number, number];
  }) {
    const border = new THREE.LineSegments(
      assets.projectionBorder,
      new THREE.LineBasicMaterial({
        transparent: true,
        opacity: BACK_FACE_PROJECTION_BORDER_OPACITY,
        depthWrite: false,
      }),
    ) as ProjectionBorderObject;
    border.position.copy(FACE_VECTOR[sticker.face]).multiplyScalar(backFaceProjectionDistance + BACK_FACE_PROJECTION_BORDER_OFFSET);
    border.rotation.set(...sticker.rot);
    border.renderOrder = 0;
    // Line segments cannot be culled by THREE.BackSide the way the projection
    // sticker mesh is, so the face record controls visibility for both.
    border.userData.isProjectionBorder = true;
    freezeLocalTransform(border);
    return border;
  }

  stickers.forEach((sticker) => {
    if (!sticker.cond) return;
    const { stickerColor, stickerBaseFace, transparentFacelet } = resolveSticker(sticker);
    const stickerLowerLayerDimmed = isInitialLowerLayerSticker(sticker.face, y);
    const stickerMesh = createStickerMesh(
      sticker,
      stickerColor,
      stickerBaseFace,
      stickerLowerLayerDimmed,
      false,
      transparentFacelet,
    );
    const faceRecord: CubieFaceRecord = {
      localFace: sticker.face,
      sticker: stickerMesh,
      localNormal: FACE_VECTOR[sticker.face],
    };
    group.add(stickerMesh);
    if (showBackFaceProjection && !transparentFormulaMode) {
      faceRecord.projectionSticker = createStickerMesh(
        sticker,
        stickerColor,
        stickerBaseFace,
        stickerLowerLayerDimmed,
        true,
        false,
      );
      faceRecord.projectionBorder = createProjectionBorder(sticker);
      group.add(faceRecord.projectionSticker, faceRecord.projectionBorder);
    }
    group.userData.faces.push(faceRecord);
  });

  group.position.set(x, y, z);
  group.userData.logicalPos = new THREE.Vector3(x, y, z);
  group.userData.homePos = new THREE.Vector3(x, y, z);
  return group;
}

// Reflect the outer octant of one unturned corner to get the resting
// silhouette for both flat stickers and molded edges.
function getRestingCorner(cubie: Cubie) {
  const profile: THREE.Vector3[] = [];
  const point = new THREE.Vector3();
  for (const part of cubie.children) {
    if (!(part instanceof THREE.Mesh) || part.userData.isProjectionSticker) continue;
    const positions = part.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(part.matrix);
      if (Math.min(point.x, point.y, point.z) >= 0) profile.push(point.clone().add(cubie.position));
    }
  }
  return profile;
}

function disposeCubie(cubie: Cubie) {
  const materials = new Set<THREE.Material>();
  cubie.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
      if (Array.isArray(child.material)) {
        child.material.forEach((material) => materials.add(material));
      } else {
        materials.add(child.material);
      }
    }
  });
  materials.forEach((material) => material.dispose());
}

function toCubeFace(value: string | undefined): CubeFace | null {
  return value === "U" || value === "D" || value === "L" || value === "R" || value === "F" || value === "B" ? value : null;
}

function isValidFacelets(facelets: string) {
  if (facelets.length !== 54) return false;
  const counts: Record<CubeFace, number> = { U: 0, D: 0, L: 0, R: 0, F: 0, B: 0 };
  for (const facelet of facelets) {
    const face = toCubeFace(facelet);
    if (!face) return false;
    counts[face] += 1;
  }
  return Object.values(counts).every((count) => count === 9);
}

function isValidFormulaFacelets(facelets: string) {
  return /^[UDLRFBX]{54}$/.test(facelets);
}

function vectorToFace(vector: THREE.Vector3): CubeFace {
  const x = Math.round(vector.x);
  const y = Math.round(vector.y);
  const z = Math.round(vector.z);
  if (y === 1) return "U";
  if (y === -1) return "D";
  if (x === 1) return "R";
  if (x === -1) return "L";
  if (z === 1) return "F";
  return "B";
}

function selectLayer(cubies: Cubie[], layer: CubeMoveLayer): Cubie[] {
  const { axis, coord } = LAYER_AXIS[layer];
  return cubies.filter((cubie) => Math.round(cubie.userData.logicalPos[axis]) === coord);
}

function selectLayers(cubies: Cubie[], layers: CubeMoveLayer[]): Cubie[] {
  const first = layers[0];
  if (!first) return [];
  if (layers.length === 1) return selectLayer(cubies, first);
  const { axis } = LAYER_AXIS[first];
  const coords = new Set(layers.map((layer) => LAYER_AXIS[layer].coord));
  return cubies.filter((cubie) => coords.has(Math.round(cubie.userData.logicalPos[axis]) as -1 | 0 | 1));
}

function scaleMoveDuration(durationMs: number, backlog: number) {
  if (durationMs <= 0 || backlog <= 1) return durationMs;
  if (backlog >= 12) return Math.max(12, Math.round(durationMs * 0.06));
  if (backlog >= 8) return Math.max(18, Math.round(durationMs * 0.1));
  if (backlog >= 5) return Math.max(28, Math.round(durationMs * 0.18));
  if (backlog >= 3) return Math.max(45, Math.round(durationMs * 0.35));
  return Math.max(80, Math.round(durationMs * 0.6));
}

/** Change playback speed without retroactively changing the angle already shown. */
function advanceCubeMoveProgress(progress: number, elapsedMs: number, durationMs: number, backlog: number) {
  const scaledDuration = scaleMoveDuration(durationMs, backlog);
  if (scaledDuration <= 0) return 1;
  return Math.min(1, progress + Math.max(0, elapsedMs) / scaledDuration);
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function normalizeLongitude(longitude: number) {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

function finiteOrDefault(value: number | undefined, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function makeOrientationBasis(orientation: CubeOrientation) {
  const top = COLOR_VECTOR[orientation.top] ?? COLOR_VECTOR[HARDWARE_ORIENTATION.top];
  const front = COLOR_VECTOR[orientation.front] ?? COLOR_VECTOR[HARDWARE_ORIENTATION.front];
  const right = new THREE.Vector3().crossVectors(top, front).normalize();
  const matrix = new THREE.Matrix4().makeBasis(right, top, front);
  return new THREE.Quaternion().setFromRotationMatrix(matrix).normalize();
}

export type SmartCubeOptions = {
  cubeStyle?: CubeStyle;
  faceColors?: Partial<Record<CubeFace, string>>;
  orientation?: CubeOrientation;
  maxFps?: number | null;
  autoRotateDegPerSecond?: number;
  compensateInitialGyroOffset?: boolean;
  interactionLocked?: boolean;
  wheelZoomEnabled?: boolean;
  pinchZoomEnabled?: boolean;
  /** Reserve the canvas edges for page scrolling. */
  compactGestureRegion?: boolean;
  /** Keep the cube and visible back-face projections inside the canvas. */
  fitToViewport?: boolean;
  preserveDrawingBuffer?: boolean;
  animateHintArrow?: boolean;
  hintArrowStyle?: HintArrowStyle;
  initialHintMove?: string | null;
  showBackFaceProjection?: boolean;
  transparentFormulaFacelets?: boolean;
  backFaceProjectionDistance?: number;
  cameraDistanceRange?: Partial<CubeCameraDistanceRange>;
  defaultDisplayState?: Partial<CubeDisplayState> | null;
  initialDisplayState?: CubeDisplayState | null;
  initialFacelets?: string | null;
  initialFormulaFacelets?: string | null;
  initialMoves?: Array<{ layer: CubeMoveLayer; dir: 1 | -1 }>;
  initialGyroQuaternion?: CubeGyroPose | null;
  cameraViewportInsets?: CubeCameraViewportInsets;
  sceneOffset?: CubeSceneOffset;
  onFirstRender?: (canvas: HTMLCanvasElement, projectSticker: (index: number) => number[][] | null) => void;
  onDisplayOrientationChange?: () => void;
};

export function mountSmartCube(
  container: HTMLDivElement,
  options: SmartCubeOptions = {},
): SmartCubeApi | null {
  const colors: Record<CubeFace, string> = {
    U: options.faceColors?.U ?? FACE_COLORS.U,
    D: options.faceColors?.D ?? FACE_COLORS.D,
    F: options.faceColors?.F ?? FACE_COLORS.F,
    B: options.faceColors?.B ?? FACE_COLORS.B,
    L: options.faceColors?.L ?? FACE_COLORS.L,
    R: options.faceColors?.R ?? FACE_COLORS.R,
  };
  const mapping = getOrientationMapping(options.orientation ?? DEFAULT_ORIENTATION);
  const showBackFaceProjection = options.showBackFaceProjection ?? false;
  let transparentFormulaFacelets = options.transparentFormulaFacelets ?? false;
  let backFaceProjectionDistance = Number.isFinite(options.backFaceProjectionDistance)
    ? options.backFaceProjectionDistance ?? DEFAULT_BACK_FACE_PROJECTION_DISTANCE
    : DEFAULT_BACK_FACE_PROJECTION_DISTANCE;
  let formulaFacelets: string | null = null;
  let lowerLayerDimmed = false;
  const onDisplayOrientationChange = options.onDisplayOrientationChange;
  const maxFps = options.maxFps === null
    ? null
    : Number.isFinite(options.maxFps) && options.maxFps && options.maxFps > 0
    ? options.maxFps
    : DEFAULT_RENDER_MAX_FPS;
  const targetFrameMs = maxFps === null ? 0 : 1000 / maxFps;
  const autoRotateDegPerSecond = Number.isFinite(options.autoRotateDegPerSecond)
    ? options.autoRotateDegPerSecond ?? 0
    : 0;
  const compensateInitialGyroOffset = options.compensateInitialGyroOffset ?? true;
  const wheelZoomEnabled = options.wheelZoomEnabled ?? true;
  const pinchZoomEnabled = options.pinchZoomEnabled ?? true;
  const animateHintArrow = options.animateHintArrow ?? true;
  const minCameraDistance = Math.max(
    0.1,
    finiteOrDefault(options.cameraDistanceRange?.min, MIN_CAMERA_DISTANCE),
  );
  const maxCameraDistance = Math.max(
    minCameraDistance,
    finiteOrDefault(options.cameraDistanceRange?.max, MAX_CAMERA_DISTANCE),
  );

  const scene = new THREE.Scene();
  scene.background = null;
  scene.matrixAutoUpdate = false;

  const camera = new THREE.PerspectiveCamera(32, container.clientWidth / container.clientHeight, 0.1, 100);
  const defaultDisplayState: CubeDisplayState = {
    cameraDistance: clamp(
      finiteOrDefault(options.defaultDisplayState?.cameraDistance, DEFAULT_CAMERA_DISTANCE),
      minCameraDistance,
      maxCameraDistance,
    ),
    cameraLatitude: clamp(
      finiteOrDefault(options.defaultDisplayState?.cameraLatitude, DEFAULT_CAMERA_LATITUDE),
      -CAMERA_LATITUDE_LIMIT,
      CAMERA_LATITUDE_LIMIT,
    ),
    cameraLongitude: normalizeLongitude(
      finiteOrDefault(options.defaultDisplayState?.cameraLongitude, DEFAULT_CAMERA_LONGITUDE),
    ),
  };
  let cameraDistance = defaultDisplayState.cameraDistance;
  let cameraLatitude = defaultDisplayState.cameraLatitude;
  let cameraLongitude = defaultDisplayState.cameraLongitude;
  let projectionsDirty = true;
  let cameraDirty = true;
  let viewport = { width: 0, height: 0, padding: 0 };
  let viewportFitDirty = true;
  const fitCamera = options.fitToViewport ? new THREE.Camera() : null;
  const fitFrustum = fitCamera && showBackFaceProjection ? new THREE.Frustum() : null;

  function applyCameraViewport(width: number, height: number) {
    cameraDirty = true;
    viewport = { width, height, padding: Math.min(4, width / 4, height / 4) };
    viewportFitDirty = true;
    camera.zoom = 1;
    const insets = options.cameraViewportInsets;
    if (!insets) {
      camera.clearViewOffset();
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      return;
    }

    const left = Math.max(0, insets.left ?? 0);
    const right = Math.max(0, insets.right ?? 0);
    const top = Math.max(0, insets.top ?? 0);
    const bottom = Math.max(0, insets.bottom ?? 0);
    const viewWidth = Math.max(1, width - left - right);
    const viewHeight = Math.max(1, height - top - bottom);
    camera.aspect = viewWidth / viewHeight;
    camera.setViewOffset(viewWidth, viewHeight, -left, -top, width, height);
    camera.updateProjectionMatrix();
  }

  function positionCamera(target: THREE.Camera, latitude: number, longitude: number) {
    target.position.setFromSphericalCoords(
      cameraDistance * CAMERA_ORBIT_RADIUS_SCALE,
      (90 - latitude) * Math.PI / 180,
      longitude * Math.PI / 180,
    );
    target.lookAt(0, 0, 0);
    if (fitCamera) target.updateMatrixWorld();
  }

  function applyCameraOrbit() {
    positionCamera(camera, cameraLatitude, cameraLongitude);
    projectionsDirty = true;
    cameraDirty = true;
  }

  function applyCameraDistance(distance: number) {
    const nextDistance = clamp(distance, minCameraDistance, maxCameraDistance);
    const changed = Math.abs(nextDistance - cameraDistance) > 0.001;
    if (!changed) return false;
    cameraDistance = nextDistance;
    viewportFitDirty = true;
    applyCameraOrbit();
    return true;
  }

  function applyCameraCoordinates(latitude: number, longitude: number) {
    const nextLatitude = clamp(latitude, -CAMERA_LATITUDE_LIMIT, CAMERA_LATITUDE_LIMIT);
    const nextLongitude = normalizeLongitude(longitude);
    const changed =
      Math.abs(nextLatitude - cameraLatitude) > 0.001 ||
      Math.abs(nextLongitude - cameraLongitude) > 0.001;
    if (!changed) return false;
    cameraLatitude = nextLatitude;
    cameraLongitude = nextLongitude;
    applyCameraOrbit();
    return true;
  }

  if (options.initialDisplayState) {
    cameraDistance = clamp(
      finiteOrDefault(options.initialDisplayState.cameraDistance, defaultDisplayState.cameraDistance),
      minCameraDistance,
      maxCameraDistance,
    );
    cameraLatitude = clamp(
      finiteOrDefault(options.initialDisplayState.cameraLatitude, defaultDisplayState.cameraLatitude),
      -CAMERA_LATITUDE_LIMIT,
      CAMERA_LATITUDE_LIMIT,
    );
    cameraLongitude = normalizeLongitude(
      finiteOrDefault(options.initialDisplayState.cameraLongitude, defaultDisplayState.cameraLongitude),
    );
  }
  applyCameraOrbit();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
    });
  } catch {
    const message = document.createElement("span");
    message.className = "cube-unavailable";
    message.textContent = document.documentElement.lang.startsWith("en")
      ? "3D view unavailable. Enable WebGL and reload."
      : "无法显示 3D 魔方，请启用 WebGL 后刷新。";
    container.replaceChildren(message);
    return null;
  }
  container.querySelector?.(".cube-unavailable")?.remove();
  // Update once before projection tests, then reuse the same matrices for drawing.
  scene.matrixWorldAutoUpdate = false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  applyCameraViewport(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
  container.appendChild(renderer.domElement);

  const viewRoot = new THREE.Group();
  viewRoot.position.set(
    finiteOrDefault(options.sceneOffset?.x, 0),
    finiteOrDefault(options.sceneOffset?.y, 0),
    finiteOrDefault(options.sceneOffset?.z, 0),
  );
  freezeLocalTransform(viewRoot);
  scene.add(viewRoot);

  const cubeRoot = new THREE.Group();
  viewRoot.add(cubeRoot);

  const styleAssets = createCubeStyleAssets(options.cubeStyle ?? DEFAULT_CUBE_STYLE);

  const orientationBasis = makeOrientationBasis(options.orientation ?? HARDWARE_ORIENTATION);
  const defaultCubeOrientation = cubeRoot.quaternion.clone();
  const targetCubeOrientation = cubeRoot.quaternion.clone();

  const cubies: Cubie[] = [];
  let restingCorner: THREE.Vector3[] = [];
  const projectionCubies: Cubie[] = [];
  const queue: QueuedMove[] = [];
  let current: ActiveMove | null = null;
  let frameId = 0;
  let frameTimeoutId = 0;
  let frameScheduled = false;
  let disposed = false;
  let renderingPaused = false;
  let firstRenderPending = true;
  let dragging = false;
  const pointerPositions = new Map<number, { x: number; y: number }>();
  let pinchDistance = 0;
  let interactionLocked = Boolean(options.interactionLocked);
  let dragStartX = 0;
  let dragStartY = 0;
  let gyroBasis: THREE.Quaternion | null = null;
  let gyroReference: CubeQuaternion | undefined;
  let gyroActive = false;

  const hintArrow = createHintArrow(options.hintArrowStyle);
  cubeRoot.add(hintArrow.group);
  let lastFrameTime = performance.now();
  let hintSpinSign = 1;
  const hintTmpQuat = new THREE.Quaternion();
  const hintDefaultAxis = new THREE.Vector3(0, 0, 1);
  const gyroCubeOrientation = new THREE.Quaternion();
  const rotatedLogicalPosition = new THREE.Vector3();
  const stickerNormal = new THREE.Vector3();
  const cubieWorldQuaternion = new THREE.Quaternion();
  const cubeRootWorldQuaternion = new THREE.Quaternion();
  const cubeRootWorldQuaternionInverse = new THREE.Quaternion();
  const cubieToCubeQuaternion = new THREE.Quaternion();
  const projectionWorldNormal = new THREE.Vector3();
  const projectionCameraOffset = new THREE.Vector3();

  const gestureRegion = options.compactGestureRegion ? document.createElement("div") : null;
  const originalPosition = container.style.position;
  const needsPosition = !!gestureRegion && getComputedStyle(container).position === "static";
  const gestureCenter = new THREE.Vector3();
  if (gestureRegion) {
    if (needsPosition) container.style.position = "relative";
    gestureRegion.className = "cube-gesture-region";
    gestureRegion.setAttribute("aria-hidden", "true");
    Object.assign(gestureRegion.style, {
      position: "absolute", inset: "0", touchAction: "none",
      clipPath: "circle(0px)",
    });
    container.appendChild(gestureRegion);
  }
  renderer.domElement.style.touchAction = gestureRegion ? "pan-y pinch-zoom" : "none";

  // The bounding sphere covers every orientation, including live gyro movement.
  const cubeRadius = Math.sqrt(3) * (1 + styleAssets.spec.offset);
  function sphereExtent(offset: number, depth: number, focalLength: number) {
    const denominator = depth * depth - cubeRadius * cubeRadius;
    return focalLength * (offset * depth + cubeRadius * Math.sqrt(denominator + offset * offset)) / denominator;
  }

  function updateGestureRegion() {
    if (!gestureRegion) return;
    const { width, height } = viewport;
    gestureCenter.setFromMatrixPosition(cubeRoot.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = -gestureCenter.z;
    const offset = Math.hypot(gestureCenter.x, gestureCenter.y);
    const focalLength = height * camera.projectionMatrix.elements[5] / 2;
    const radius = sphereExtent(offset, depth, focalLength) - focalLength * offset / depth;
    const padding = clamp(radius * 0.1, 12, 24);
    gestureCenter.applyMatrix4(camera.projectionMatrix);
    const x = (gestureCenter.x + 1) * width / 2;
    const y = (1 - gestureCenter.y) * height / 2;
    // Browser hit testing and touch-action must use the same boundary.
    gestureRegion.style.clipPath = `circle(${radius + padding}px at ${x}px ${y}px)`;
  }

  // Update the existing materials without interrupting a turn or resetting the camera.
  function applyCubeTheme() {
    const dark = isNightMode();
    hintArrow.material.color.setHex(dark ? CUBE_RENDER_COLORS.nightArrow : CUBE_RENDER_COLORS.outline);
    hintArrow.material.opacity = dark ? 1 : 0.9;
    hintArrow.outline.visible = dark || options.hintArrowStyle === "compact";
    hintArrow.outline.color.setHex(dark ? CUBE_RENDER_COLORS.nightArrowOutline : 0xffffff);

    const outline = dark ? CUBE_RENDER_COLORS.nightProjectionOutline : CUBE_RENDER_COLORS.outline;
    for (const cubie of projectionCubies) {
      for (const { projectionSticker, projectionBorder } of cubie.userData.faces) {
        if (projectionSticker) projectionSticker.material.opacity = dark ? 0.62 : 0.45;
        projectionBorder?.material.color.set(outline);
      }
    }
  }

  function rebuildCubies(facelets?: string) {
    cubies.forEach((cubie) => {
      cubeRoot.remove(cubie);
      disposeCubie(cubie);
    });
    cubies.length = 0;
    projectionCubies.length = 0;
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          const cubie = makeCubie(
            x,
            y,
            z,
            styleAssets,
            colors,
            mapping,
            facelets,
            formulaFacelets,
            transparentFormulaFacelets,
            showBackFaceProjection,
            backFaceProjectionDistance,
            lowerLayerDimmed,
          );
          cubies.push(cubie);
          if (fitCamera && x === 1 && y === 1 && z === 1 && !restingCorner.length) {
            restingCorner = getRestingCorner(cubie);
          }
          if (cubie.userData.faces.some((face) => face.projectionSticker)) projectionCubies.push(cubie);
          cubeRoot.add(cubie);
        }
      }
    }
    applyCubeTheme();
    viewportFitDirty = true;
    projectionsDirty = true;
  }

  function applyBackFaceProjectionDistance(distance: number) {
    const nextDistance = Number.isFinite(distance) ? distance : DEFAULT_BACK_FACE_PROJECTION_DISTANCE;
    const changed = Math.abs(nextDistance - backFaceProjectionDistance) > 0.001;
    if (!changed) return false;
    backFaceProjectionDistance = nextDistance;
    viewportFitDirty = true;
    projectionsDirty = true;
    return changed;
  }

  function paintSticker(mesh: StickerMesh, color: string, baseFace: CubeFace) {
    mesh.material.color.set(color);
    mesh.userData.stickerBaseColor = color;
    mesh.userData.stickerBaseFace = baseFace;
  }

  function refreshStickerDisplayColors() {
    cubies.forEach((cubie) => {
      cubie.userData.faces.forEach(({ sticker, projectionSticker }) => {
        const color = lowerLayerDimmed && sticker.userData.stickerLowerLayerDimmed
            ? CUBE_RENDER_COLORS.dimmedSticker
            : sticker.userData.stickerBaseColor;
        sticker.material.color.set(color);
        projectionSticker?.material.color.set(color);
      });
    });
  }

  function resetCubiesInPlace(nextFormulaFacelets?: string) {
    cubies.forEach((cubie) => {
      cubie.position.copy(cubie.userData.homePos);
      cubie.quaternion.identity();
      cubie.scale.set(1, 1, 1);
      cubie.userData.logicalPos.copy(cubie.userData.homePos);
      cubie.userData.faces.forEach(({ localFace, sticker, projectionSticker }) => {
        const { x, y, z } = cubie.userData.homePos;
        const facelet = nextFormulaFacelets?.[faceletIndex(localFace, x, y, z)];
        const baseFace = toCubeFace(facelet) ?? localFace;
        const color = facelet === "X" ? CUBE_RENDER_COLORS.dimmedSticker : colors[baseFace];
        const transparentFacelet = transparentFormulaFacelets && facelet === "X";
        const material = sticker.material;
        if (material.transparent !== transparentFacelet) {
          material.transparent = transparentFacelet;
          material.needsUpdate = true;
        }
        material.opacity = transparentFacelet ? TRANSPARENT_FORMULA_FACELET_OPACITY : 1;
        material.depthWrite = !transparentFacelet;
        material.forceSinglePass = transparentFacelet;
        sticker.renderOrder = transparentFacelet ? -1 : 0;
        paintSticker(sticker, color, baseFace);
        if (projectionSticker) paintSticker(projectionSticker, color, baseFace);
      });
    });
    refreshStickerDisplayColors();
    projectionsDirty = true;
  }

  function repaintCubies(facelets: string) {
    cubeRoot.getWorldQuaternion(cubeRootWorldQuaternion);
    cubeRootWorldQuaternionInverse.copy(cubeRootWorldQuaternion).invert();

    cubies.forEach((cubie) => {
      const x = Math.round(cubie.userData.logicalPos.x);
      const y = Math.round(cubie.userData.logicalPos.y);
      const z = Math.round(cubie.userData.logicalPos.z);

      cubie.getWorldQuaternion(cubieWorldQuaternion);
      cubieToCubeQuaternion.copy(cubeRootWorldQuaternionInverse).multiply(cubieWorldQuaternion).normalize();

      cubie.userData.faces.forEach(({ localFace, sticker, projectionSticker }) => {
        stickerNormal.copy(FACE_VECTOR[localFace]).applyQuaternion(cubieToCubeQuaternion).normalize();
        const displayFace = vectorToFace(stickerNormal);
        const index = faceletIndex(displayFace, x, y, z);
        const facelet = facelets[mapping.hardwareIndexes[index]];
        const rawFace = toCubeFace(facelet);
        if (!rawFace) return;

        const color = colors[mapping.displayFaces[rawFace]];
        paintSticker(sticker, color, rawFace);
        if (projectionSticker) paintSticker(projectionSticker, color, rawFace);
      });
    });
    refreshStickerDisplayColors();
  }

  function startNext(now = performance.now()) {
    if (current || queue.length === 0) return;
    const next = queue.shift();
    if (!next) return;

    const selectedCubies = selectLayers(cubies, next.layers);
    const pivot = new THREE.Group();
    cubeRoot.add(pivot);
    selectedCubies.forEach((cubie) => pivot.attach(cubie));

    current = {
      ...next,
      pivot,
      cubies: selectedCubies,
      progress: 0,
      lastUpdateTime: now,
    };
  }

  function rotateLogicalPosition(
    pos: THREE.Vector3,
    axis: "x" | "y" | "z",
    physicalTurn: 1 | -1 | 2,
    rotated: THREE.Vector3,
  ) {
    if (physicalTurn === 2) {
      if (axis === "x") rotated.set(pos.x, -pos.y, -pos.z);
      else if (axis === "y") rotated.set(-pos.x, pos.y, -pos.z);
      else rotated.set(-pos.x, -pos.y, pos.z);
      return rotated;
    }

    if (axis === "x") {
      rotated.set(pos.x, physicalTurn > 0 ? -pos.z : pos.z, physicalTurn > 0 ? pos.y : -pos.y);
    } else if (axis === "y") {
      rotated.set(physicalTurn > 0 ? pos.z : -pos.z, pos.y, physicalTurn > 0 ? -pos.x : pos.x);
    } else {
      rotated.set(physicalTurn > 0 ? -pos.y : pos.y, physicalTurn > 0 ? pos.x : -pos.x, pos.z);
    }
    return rotated;
  }

  function finishCurrent() {
    if (!current) return;
    const { pivot, cubies: activeCubies, axis, targetAngle, physicalTurn } = current;
    pivot.rotation[axis] = targetAngle;

    activeCubies.forEach((cubie) => {
      cubeRoot.attach(cubie);
      const rotated = rotateLogicalPosition(cubie.userData.logicalPos, axis, physicalTurn, rotatedLogicalPosition);

      rotated.x = Math.round(rotated.x);
      rotated.y = Math.round(rotated.y);
      rotated.z = Math.round(rotated.z);
      cubie.userData.logicalPos.copy(rotated);
    });

    cubeRoot.remove(pivot);
    current = null;
    projectionsDirty = true;
  }

  function hasActiveRenderWork() {
    return !!current || queue.length > 0 || gyroActive ||
      (animateHintArrow && hintArrow.group.visible) || autoRotateDegPerSecond !== 0;
  }

  const stickerOffset = styleAssets.spec.offset;
  const faceExtent = 1 + styleAssets.spec.stickerSize / 2;
  const faceAxisX = new THREE.Vector3();
  const faceAxisY = new THREE.Vector3();

  // Fit the entire 3x3 plane, so coplanar stickers and borders stay aligned.
  // Only shorten the projection along its normal if a corner would leave the canvas.
  function fitProjectionDistance(sticker: StickerMesh, normal: THREE.Vector3, frustum: THREE.Frustum) {
    faceAxisX.setFromMatrixColumn(sticker.matrixWorld, 0);
    faceAxisY.setFromMatrixColumn(sticker.matrixWorld, 1);
    let distance = backFaceProjectionDistance;
    for (const plane of frustum.planes) {
      const towardEdge = -plane.normal.dot(normal);
      if (towardEdge <= 0) continue;
      const extent = faceExtent * (Math.abs(plane.normal.dot(faceAxisX)) + Math.abs(plane.normal.dot(faceAxisY)));
      const available = (plane.distanceToPoint(viewRoot.position) - extent) / towardEdge;
      distance = Math.min(distance, available - 1 - BACK_FACE_PROJECTION_BORDER_OFFSET);
    }
    // A fitted edge can land a rounding error inside the requested distance.
    if (backFaceProjectionDistance - distance <= PROJECTION_DISTANCE_EPSILON) return backFaceProjectionDistance;
    return Math.max(stickerOffset, distance);
  }

  function updateProjections() {
    projectionCameraOffset.subVectors(viewRoot.position, camera.position);
    projectionCubies.forEach((cubie) => {
      cubie.userData.faces.forEach(({ localNormal, projectionSticker, projectionBorder }) => {
        if (!projectionSticker || !projectionBorder) return;
        projectionWorldNormal.copy(localNormal).transformDirection(cubie.matrixWorld);
        // The outer layer centers are one unit from the cube center, even mid-turn.
        const cameraOffset = projectionCameraOffset.dot(projectionWorldNormal) + 1;
        const distance = fitFrustum && cameraOffset + backFaceProjectionDistance > 0
          ? fitProjectionDistance(projectionSticker, projectionWorldNormal, fitFrustum)
          : backFaceProjectionDistance;
        if (Math.abs(projectionSticker.position.dot(localNormal) - distance) > PROJECTION_DISTANCE_EPSILON) {
          projectionSticker.position.copy(localNormal).multiplyScalar(distance);
          projectionBorder.position.copy(localNormal).multiplyScalar(distance + BACK_FACE_PROJECTION_BORDER_OFFSET);
          projectionSticker.updateMatrix();
          projectionBorder.updateMatrix();
          projectionSticker.updateMatrixWorld();
          projectionBorder.updateMatrixWorld();
        }
        const visible = cameraOffset + distance > 0;
        projectionSticker.visible = visible;
        projectionBorder.visible = visible;
      });
    });
  }

  const viewMatrix = new THREE.Matrix4();
  const corner = new THREE.Vector3();
  function fitCubeToViewport(reference: THREE.Camera) {
    const { width, height, padding } = viewport;
    const focalLength = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    let halfWidth = 0;
    let top = 0;
    let bottom = 0;

    // Fit once at the default angles. Following the live silhouette during a drag
    // would pan and zoom against the user's rotation as projected faces change.
    positionCamera(reference, defaultDisplayState.cameraLatitude, defaultDisplayState.cameraLongitude);
    viewMatrix.multiplyMatrices(reference.matrixWorldInverse, viewRoot.matrixWorld);
    function includeCorners(extent: number, normal?: THREE.Vector3, depth = extent) {
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? extent : -extent, i & 2 ? extent : -extent, i & 4 ? extent : -extent);
        if (normal) {
          if (corner.dot(normal) < 0) continue;
          corner.addScaledVector(normal, depth - extent);
        }
        corner.applyMatrix4(viewMatrix);
        const scale = focalLength / -corner.z;
        halfWidth = Math.max(halfWidth, Math.abs(corner.x) * scale);
        top = Math.max(top, corner.y * scale);
        bottom = Math.max(bottom, -corner.y * scale);
      }
    }
    includeCorners(1 + stickerOffset);
    // Keep the square bounds for clipping, but anchor the timer gap to the
    // actual resting silhouette, independent of any ongoing turn.
    let restingBottom = 0;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? 1 : -1, y = i & 2 ? 1 : -1, z = i & 4 ? 1 : -1;
      for (const p of restingCorner) {
        corner.set(x * p.x, y * p.y, z * p.z).applyMatrix4(viewMatrix);
        restingBottom = Math.max(restingBottom, focalLength * corner.y / corner.z);
      }
    }
    if (projectionCubies.length) {
      const outline = styleAssets.flatSticker.attributes.position;
      const depth = 1 + backFaceProjectionDistance;
      projectionCameraOffset.subVectors(viewRoot.position, reference.position);
      for (const normal of Object.values(FACE_VECTOR)) {
        if (projectionCameraOffset.dot(normal) + depth <= 0) continue;
        includeCorners(faceExtent, normal, depth);
        includeCorners(faceExtent, normal, depth + BACK_FACE_PROJECTION_BORDER_OFFSET);
        if (bottom <= restingBottom) continue;
        for (let i = 0; i < outline.count; i++) {
          const x = outline.getX(i), y = outline.getY(i);
          const u = x + Math.sign(x), v = y + Math.sign(y);
          if (normal.x) corner.set(0, u, v);
          else if (normal.y) corner.set(u, 0, v);
          else corner.set(u, v, 0);
          corner.addScaledVector(normal, depth + BACK_FACE_PROJECTION_BORDER_OFFSET).applyMatrix4(viewMatrix);
          restingBottom = Math.max(restingBottom, focalLength * corner.y / corner.z);
        }
      }
    }

    // Bound the solid cube over the whole orbit. The scene offset rotates in
    // camera space, so reserve its closest depth and extreme screen offsets.
    const { x, y, z } = viewRoot.position;
    const horizontal = Math.hypot(x, z);
    const tilt = THREE.MathUtils.degToRad(CAMERA_LATITUDE_LIMIT);
    const vertical = horizontal * Math.sin(tilt);
    const depth = cameraDistance * CAMERA_ORBIT_RADIUS_SCALE - horizontal - Math.abs(y) * Math.sin(tilt);
    const extent = (offset: number) => sphereExtent(offset, depth, focalLength);
    const limitY = height / 2 - padding;
    halfWidth = Math.max(halfWidth, extent(horizontal));
    top = Math.max(top, extent(Math.max(y, y * Math.cos(tilt)) + vertical));
    bottom = Math.max(bottom, extent(Math.max(-y, -y * Math.cos(tilt)) + vertical));
    const zoom = Math.min(1, (width / 2 - padding) / halfWidth, 2 * limitY / (top + bottom));
    // Preserve the resting lower edge relative to the timer whenever possible.
    const targetY = clamp(restingBottom * (1 - zoom), top * zoom - limitY, limitY - bottom * zoom);
    camera.zoom = zoom;
    camera.setViewOffset(width, height, 0, -targetY, width, height);
    cameraDirty = true;
  }

  // Only the projection planes adapt to the live angle near a canvas edge.
  function updateFitFrustum(frustum: THREE.Frustum) {
    const { width, height, padding } = viewport;
    viewMatrix.makeScale(width / (width - 2 * padding), height / (height - 2 * padding), 1);
    viewMatrix.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewMatrix);
  }

  // Normalized image coordinates for overlays on the first rendered frame.
  function projectSticker(index: number) {
    for (const cubie of cubies) {
      const { x, y, z } = cubie.userData.homePos;
      for (const { localFace, sticker } of cubie.userData.faces) {
        if (faceletIndex(localFace, x, y, z) !== index) continue;
        if (sticker.worldToLocal(camera.getWorldPosition(new THREE.Vector3())).z <= 0) return null;
        const r = styleAssets.spec.stickerSize / 2;
        return [[-r, -r], [r, -r], [r, r], [-r, r]].map(([u, v]) => {
          const point = new THREE.Vector3(u, v, 0).applyMatrix4(sticker.matrixWorld).project(camera);
          return [(1 + point.x) / 2, (1 - point.y) / 2];
        });
      }
    }
    return null;
  }

  function renderScene() {
    scene.updateMatrixWorld();
    if (fitCamera && viewportFitDirty) {
      fitCubeToViewport(fitCamera);
      viewportFitDirty = false;
      projectionsDirty = true;
    }
    if (fitFrustum && cameraDirty) updateFitFrustum(fitFrustum);
    if (showBackFaceProjection && projectionsDirty) updateProjections();
    projectionsDirty = false;
    renderer.render(scene, camera);
    if (cameraDirty) updateGestureRegion();
    cameraDirty = false;
  }

  function scheduleRender(delayMs = 0) {
    if (disposed || renderingPaused || frameScheduled) return;
    frameScheduled = true;

    if (delayMs > 0) {
      frameTimeoutId = window.setTimeout(() => {
        frameTimeoutId = 0;
        frameId = requestAnimationFrame(loop);
      }, delayMs);
      return;
    }

    frameId = requestAnimationFrame(loop);
  }

  function requestRender() {
    scheduleRender();
  }

  function buildQueuedMove(moves: Array<{ layer: CubeMoveLayer; dir: 1 | -1 }>, durationMs: number): QueuedMove | null {
    const first = moves[0];
    if (!first) return null;
    const firstAxis = LAYER_AXIS[first.layer].axis;
    const layerTurns = new Map<CubeMoveLayer, number>();

    for (const move of moves) {
      const { axis, sign } = LAYER_AXIS[move.layer];
      if (axis !== firstAxis) return null;
      const physicalQuarterTurn = -sign * move.dir;
      layerTurns.set(move.layer, (layerTurns.get(move.layer) ?? 0) + physicalQuarterTurn);
    }

    const layers: CubeMoveLayer[] = [];
    let sharedTurn: 1 | -1 | 2 | null = null;
    let sharedTargetTurn: number | null = null;

    for (const [layer, rawTurn] of layerTurns) {
      const normalized = ((rawTurn % 4) + 4) % 4;
      if (normalized === 0) continue;
      const physicalTurn = (normalized === 3 ? -1 : normalized) as 1 | -1 | 2;
      // Preserve an explicit 270° animation while committing its equivalent quarter turn.
      const targetTurn = Math.abs(rawTurn) === 3 ? rawTurn : physicalTurn === 2 && rawTurn < 0 ? -2 : physicalTurn;
      if (sharedTurn !== null && physicalTurn !== sharedTurn) return null;
      if (sharedTargetTurn !== null && targetTurn !== sharedTargetTurn) return null;
      sharedTurn = physicalTurn;
      sharedTargetTurn = targetTurn;
      layers.push(layer);
    }

    if (sharedTurn === null || sharedTargetTurn === null || layers.length === 0) return null;

    return {
      layers,
      axis: firstAxis,
      physicalTurn: sharedTurn,
      targetAngle: sharedTargetTurn * (Math.PI / 2),
      durationMs,
    };
  }

  function applyQueuedMoveImmediately(queuedMove: QueuedMove) {
    if (current) finishCurrent();
    const selectedCubies = selectLayers(cubies, queuedMove.layers);
    const pivot = new THREE.Group();
    cubeRoot.add(pivot);
    selectedCubies.forEach((cubie) => pivot.attach(cubie));

    current = {
      ...queuedMove,
      durationMs: 0,
      pivot,
      cubies: selectedCubies,
      progress: 0,
      lastUpdateTime: performance.now(),
    };
    finishCurrent();
  }

  function flushMoveQueueImmediately() {
    if (current) finishCurrent();
    let next = queue.shift();
    while (next) {
      applyQueuedMoveImmediately(next);
      next = queue.shift();
    }
  }

  function applyMovesImmediately(moves: Array<{ layer: CubeMoveLayer; dir: 1 | -1 }>) {
    if (current) finishCurrent();
    const queuedMove = buildQueuedMove(moves, 0);
    if (!queuedMove) {
      moves.forEach((move) => applyMovesImmediately([move]));
      return;
    }
    applyQueuedMoveImmediately(queuedMove);
  }

  function resetGyroDisplayOrientation() {
    gyroBasis = null;
    gyroActive = false;
    targetCubeOrientation.copy(defaultCubeOrientation);
    cubeRoot.quaternion.copy(defaultCubeOrientation);
    projectionsDirty = true;
  }

  function applyHintMove(move: string | null) {
    hintArrow.rings.forEach((ring) => {
      ring.visible = false;
    });
    if (!move) {
      hintArrow.group.visible = false;
      return;
    }
    const queuedMove = buildQueuedMove(expandMoveNotation(move), 0);
    if (!queuedMove) {
      hintArrow.group.visible = false;
      return;
    }

    hintArrow.group.position.set(0, 0, 0);
    hintArrow.group.quaternion.identity();
    hintArrow.group.scale.set(1, 1, 1);
    const hintDirection: 1 | -1 = queuedMove.targetAngle < 0 ? -1 : 1;
    hintSpinSign = hintDirection;

    queuedMove.layers.slice(0, HINT_MAX_RINGS).forEach((layer, index) => {
      const ring = hintArrow.rings[index];
      const { axis, coord } = LAYER_AXIS[layer];
      const normal = AXIS_VECTOR[axis];

      ring.position.set(0, 0, 0);
      ring.position[axis] = coord * HINT_LAYER_COORD_SCALE;
      // Align the default torus axis (+Z local) with the move axis. The ring
      // then sits through the moving layer instead of floating outside a face.
      hintTmpQuat.setFromUnitVectors(hintDefaultAxis, normal);
      ring.quaternion.copy(hintTmpQuat);
      // Keep the arrowhead in front of the stickers in the compact three-quarter view.
      if (options.hintArrowStyle === "compact") ring.rotateZ(THREE.MathUtils.degToRad(52));
      ring.scale.set(1, hintDirection, 1);
      ring.visible = true;
    });
    hintArrow.group.visible = true;
  }

  function displayOrientation({ x, y, z, w }: CubeQuaternion, target: THREE.Quaternion) {
    // Convert sensor axes, then account for the chosen top and front colors.
    return target.set(x, z, -y, w).multiply(orientationBasis).normalize();
  }

  function applyGyroQuaternion(quaternion: CubeGyroPose, immediate: boolean) {
    if (interactionLocked) return false;
    displayOrientation(quaternion, gyroCubeOrientation);
    const { reference } = quaternion;
    if (gyroReference !== reference) {
      gyroReference = reference;
      gyroBasis = null;
    }
    // Invert the whole reference pose in display coordinates so rotations
    // after calibration follow the selected axes, including non-default grips.
    if (!gyroBasis && (reference || compensateInitialGyroOffset)) {
      gyroBasis = reference
        ? displayOrientation(reference, new THREE.Quaternion()).invert()
        : gyroCubeOrientation.clone().invert();
    }
    if (gyroBasis) gyroCubeOrientation.premultiply(gyroBasis);
    gyroCubeOrientation.premultiply(HOME_ORIENTATION);

    // q and -q describe the same pose. Ignore only numerical equality, not small real motion.
    if (!immediate && Math.abs(targetCubeOrientation.dot(gyroCubeOrientation)) >= 1 - Number.EPSILON) return false;
    targetCubeOrientation.copy(gyroCubeOrientation);

    if (immediate) {
      cubeRoot.quaternion.copy(targetCubeOrientation);
      gyroActive = false;
      projectionsDirty = true;
    } else {
      gyroActive = true;
    }
    return true;
  }

  const resizeObserver = new ResizeObserver(() => {
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height);
    applyCameraViewport(width, height);
    requestRender();
  });

  function getPinchDistance() {
    if (pointerPositions.size < 2) return 0;
    const [first, second] = Array.from(pointerPositions.values());
    if (!first || !second) return 0;
    return Math.hypot(second.x - first.x, second.y - first.y);
  }

  function onPointerDown(event: PointerEvent) {
    if (interactionLocked) return;
    if (event.button !== 0) return;
    if (event.pointerType !== "mouse" && gestureRegion && event.currentTarget !== gestureRegion) return;
    pointerPositions.set(event.pointerId, { x: event.clientX, y: event.clientY });
    renderer.domElement.setPointerCapture(event.pointerId);

    if (pointerPositions.size >= 2) {
      dragging = false;
      pinchDistance = getPinchDistance();
      requestRender();
      return;
    }

    dragging = true;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    requestRender();
  }

  function onPointerMove(event: PointerEvent) {
    if (interactionLocked) return;
    if (!pointerPositions.has(event.pointerId)) return;
    pointerPositions.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointerPositions.size >= 2) {
      const nextPinchDistance = getPinchDistance();
      if (pinchZoomEnabled && pinchDistance > 0 && nextPinchDistance > 0) {
        const nextDistance = cameraDistance * (pinchDistance / nextPinchDistance);
        if (applyCameraDistance(nextDistance)) onDisplayOrientationChange?.();
      }
      pinchDistance = nextPinchDistance;
      requestRender();
      return;
    }

    if (!dragging) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const minDim = Math.max(Math.min(rect.width, rect.height), 1);
    const deltaX = event.clientX - dragStartX;
    const deltaY = event.clientY - dragStartY;
    if (Math.abs(deltaX) < 0.1 && Math.abs(deltaY) < 0.1) return;

    const nextLatitude = cameraLatitude + (deltaY / minDim) * CAMERA_ORBIT_DRAG_SPEED * 180 / Math.PI;
    const nextLongitude = cameraLongitude - (deltaX / minDim) * CAMERA_ORBIT_DRAG_SPEED * 180 / Math.PI;
    if (applyCameraCoordinates(nextLatitude, nextLongitude)) {
      onDisplayOrientationChange?.();
      requestRender();
    }
    dragStartX = event.clientX;
    dragStartY = event.clientY;
  }

  function onPointerUp(event: PointerEvent) {
    pointerPositions.delete(event.pointerId);
    pinchDistance = getPinchDistance();

    if (pointerPositions.size === 1) {
      const remainingPointer = pointerPositions.values().next().value;
      if (remainingPointer) {
        dragging = true;
        dragStartX = remainingPointer.x;
        dragStartY = remainingPointer.y;
      }
    } else {
      dragging = false;
    }
    requestRender();
  }

  function onWheel(event: WheelEvent) {
    if (interactionLocked || (gestureRegion && event.currentTarget !== gestureRegion)) return;
    event.preventDefault();
    const nextDistance = cameraDistance * (1 + event.deltaY * CAMERA_ZOOM_SPEED);
    if (applyCameraDistance(nextDistance)) onDisplayOrientationChange?.();
    requestRender();
  }

  function loop(now: number) {
    frameId = 0;
    frameScheduled = false;
    if (disposed || renderingPaused) return;

    const frameElapsedMs = now - lastFrameTime;
    if (targetFrameMs > 0 && frameElapsedMs < targetFrameMs) {
      scheduleRender(targetFrameMs - frameElapsedMs);
      return;
    }

    const deltaSec = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    if (autoRotateDegPerSecond !== 0 && !dragging) {
      applyCameraCoordinates(cameraLatitude, cameraLongitude + autoRotateDegPerSecond * deltaSec);
    }
    if (!current) startNext(now);
    if (current) {
      const t = advanceCubeMoveProgress(current.progress, now - current.lastUpdateTime, current.durationMs, queue.length + 1);
      current.progress = t;
      current.lastUpdateTime = now;
      current.pivot.rotation[current.axis] = current.targetAngle * easeInOutCubic(t);
      projectionsDirty = true;
      if (t >= 1) {
        finishCurrent();
        startNext(now);
      }
    }
    if (gyroActive) {
      if (cubeRoot.quaternion.angleTo(targetCubeOrientation) < GYRO_SETTLE_ANGLE) {
        cubeRoot.quaternion.copy(targetCubeOrientation);
        gyroActive = false;
      } else {
        cubeRoot.quaternion.slerp(targetCubeOrientation, GYRO_FOLLOW_SLERP);
      }
      projectionsDirty = true;
    }
    if (animateHintArrow && hintArrow.group.visible) {
      // Slow rotation about each local move axis makes the arrows orbit the
      // exact layer they describe, including wide and middle-slice moves.
      hintArrow.rings.forEach((ring) => {
        if (ring.visible) ring.rotateZ(deltaSec * 0.9 * hintSpinSign);
      });
    }
    renderScene();
    if (firstRenderPending) {
      firstRenderPending = false;
      options.onFirstRender?.(renderer.domElement, projectSticker);
    }
    if (hasActiveRenderWork()) scheduleRender();
  }

  function handleVisibilityChange() {
    if (disposed || renderingPaused || document.visibilityState !== "visible") return;
    flushMoveQueueImmediately();
    lastFrameTime = performance.now();
    renderScene();
    requestRender();
  }

  const initialFormulaFacelets = options.initialFormulaFacelets &&
    isValidFormulaFacelets(options.initialFormulaFacelets)
    ? options.initialFormulaFacelets
    : null;
  if (initialFormulaFacelets) formulaFacelets = initialFormulaFacelets;
  const initialFacelets = !initialFormulaFacelets && options.initialFacelets && isValidFacelets(options.initialFacelets)
    ? options.initialFacelets
    : undefined;
  rebuildCubies(initialFacelets);
  if (options.initialMoves && options.initialMoves.length > 0) {
    applyMovesImmediately(options.initialMoves);
  }
  if (options.initialGyroQuaternion) {
    applyGyroQuaternion(options.initialGyroQuaternion, true);
  }
  applyHintMove(options.initialHintMove ?? null);
  resizeObserver.observe(container);
  const interactionSurfaces: HTMLElement[] = gestureRegion ? [renderer.domElement, gestureRegion] : [renderer.domElement];
  for (const surface of interactionSurfaces) {
    surface.addEventListener("pointerdown", onPointerDown);
    surface.addEventListener("pointermove", onPointerMove);
    surface.addEventListener("pointerup", onPointerUp);
    surface.addEventListener("pointercancel", onPointerUp);
    if (wheelZoomEnabled) surface.addEventListener("wheel", onWheel, { passive: false });
  }
  document.addEventListener("visibilitychange", handleVisibilityChange);
  const unsubscribeTheme = subscribeNightMode(() => {
    applyCubeTheme();
    if (showBackFaceProjection || hintArrow.group.visible) requestRender();
  });
  requestRender();

  return {
    applyMove(layer, dir = 1, durationMs = 180) {
      this.applyMoves([{ layer, dir }], durationMs);
    },
    applyMoves(moves, durationMs = 180) {
      if (moves.length === 0) return;
      if (document.visibilityState !== "visible") {
        flushMoveQueueImmediately();
        applyMovesImmediately(moves);
        requestRender();
        return;
      }
      if (durationMs <= 0) {
        applyMovesImmediately(moves);
        requestRender();
        return;
      }
      const queuedMove = buildQueuedMove(moves, durationMs);
      if (queuedMove) {
        queue.push(queuedMove);
        requestRender();
        return;
      }
      moves.forEach((move) => {
        const singleMove = buildQueuedMove([move], durationMs);
        if (singleMove) queue.push(singleMove);
      });
      requestRender();
    },
    setFacelets(facelets) {
      if (!isValidFacelets(facelets)) return false;
      const requiresTopologyRebuild = transparentFormulaFacelets && Boolean(formulaFacelets);
      formulaFacelets = null;
      queue.length = 0;
      if (current) finishCurrent();
      if (requiresTopologyRebuild) rebuildCubies(facelets);
      else repaintCubies(facelets);
      requestRender();
      return true;
    },
    setFormulaFacelets(facelets) {
      if (!isValidFormulaFacelets(facelets)) return false;
      const requiresTopologyRebuild = transparentFormulaFacelets && !formulaFacelets;
      formulaFacelets = facelets;
      queue.length = 0;
      if (current) finishCurrent();
      if (requiresTopologyRebuild) rebuildCubies();
      else resetCubiesInPlace(facelets);
      requestRender();
      return true;
    },
    setGyroOrientation(quaternion) {
      if (applyGyroQuaternion(quaternion, false)) requestRender();
    },
    resetGyroOrientation() {
      resetGyroDisplayOrientation();
      requestRender();
    },
    resetDisplayOrientation() {
      applyCameraDistance(defaultDisplayState.cameraDistance);
      applyCameraCoordinates(defaultDisplayState.cameraLatitude, defaultDisplayState.cameraLongitude);
      requestRender();
    },
    getDisplayState() {
      return {
        cameraDistance,
        cameraLatitude,
        cameraLongitude,
      };
    },
    setRenderingPaused(paused) {
      if (disposed || renderingPaused === paused) return;
      renderingPaused = paused;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameTimeoutId);
      frameId = 0;
      frameTimeoutId = 0;
      frameScheduled = false;
      if (!paused) {
        const now = performance.now();
        lastFrameTime = now;
        if (current) current.lastUpdateTime = now;
        requestRender();
      }
    },
    setInteractionLocked(locked) {
      if (interactionLocked === locked) return;
      interactionLocked = locked;
      if (locked) {
        dragging = false;
        pointerPositions.clear();
        pinchDistance = 0;
        gyroBasis = null;
        gyroActive = false;
        targetCubeOrientation.copy(cubeRoot.quaternion);
        projectionsDirty = true;
      }
      requestRender();
    },
    reset() {
      queue.length = 0;
      if (current) finishCurrent();
      const requiresTopologyRebuild = transparentFormulaFacelets && Boolean(formulaFacelets);
      formulaFacelets = null;
      if (requiresTopologyRebuild) rebuildCubies();
      else resetCubiesInPlace();
      requestRender();
    },
    setLowerLayerDimmed(dimmed) {
      if (lowerLayerDimmed === dimmed) return;
      lowerLayerDimmed = dimmed;
      refreshStickerDisplayColors();
      requestRender();
    },
    setTransparentFormulaFacelets(enabled) {
      if (transparentFormulaFacelets === enabled) return;
      transparentFormulaFacelets = enabled;
      queue.length = 0;
      if (current) finishCurrent();
      rebuildCubies();
      requestRender();
    },
    setBackFaceProjectionDistance(distance) {
      if (applyBackFaceProjectionDistance(distance)) requestRender();
    },
    setHintMove(move) {
      applyHintMove(move);
      requestRender();
    },
    isAnimating() {
      return !!current || queue.length > 0;
    },
    queueLength() {
      return queue.length + (current ? 1 : 0);
    },
    dispose() {
      disposed = true;
      unsubscribeTheme();
      cancelAnimationFrame(frameId);
      if (frameTimeoutId) window.clearTimeout(frameTimeoutId);
      resizeObserver.disconnect();
      for (const surface of interactionSurfaces) {
        surface.removeEventListener("pointerdown", onPointerDown);
        surface.removeEventListener("pointermove", onPointerMove);
        surface.removeEventListener("pointerup", onPointerUp);
        surface.removeEventListener("pointercancel", onPointerUp);
        surface.removeEventListener("wheel", onWheel);
      }
      if (needsPosition) container.style.position = originalPosition;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      cubies.forEach((cubie) => disposeCubie(cubie));
      cubies.length = 0;
      projectionCubies.length = 0;
      styleAssets.dispose();
      hintArrow.geometries.forEach((geom) => geom.dispose());
      hintArrow.material.dispose();
      hintArrow.outline.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      container.replaceChildren();
    },
  };
}
