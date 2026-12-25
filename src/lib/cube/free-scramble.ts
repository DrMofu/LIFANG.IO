import type { KPattern, KPuzzle, KTransformation } from "cubing/kpuzzle";
import { FACELET_ORDER, faceletsToPattern } from "@/lib/cube/facelets-pattern";

// Outer face turns leave centers fixed. Encode every movable piece and its orientation.
function stateKey({ patternData: { EDGES, CORNERS } }: KPattern) {
  return String.fromCharCode(...EDGES.pieces, ...EDGES.orientation, ...CORNERS.pieces, ...CORNERS.orientation);
}

// Pack eight 4-bit edge IDs. A match still requires the full state check.
function edgePrefix(pattern: KPattern, path: KTransformation) {
  const pieces = pattern.patternData.EDGES.pieces;
  const { permutation } = path.transformationData.EDGES;
  let result = 0;
  for (let i = 0; i < 8; i++) result = (result << 4) | pieces[permutation[i]];
  return result;
}

function buildThreeTurnIndex(puzzle: KPuzzle) {
  const solved = puzzle.defaultPattern();
  const turns = [...FACELET_ORDER].flatMap(face =>
    ["", "'", "2"].map(suffix => puzzle.moveToTransformation(face + suffix)),
  );
  const paths = new Map([[stateKey(solved), puzzle.identityTransformation()]]);
  let frontier = [...paths.values()];
  for (let depth = 0; depth < 3; depth++) {
    const next = [];
    for (const path of frontier) {
      for (const turn of turns) {
        const candidate = path.applyTransformation(turn);
        // The solved 3×3 has identity piece order and zero orientations.
        const { EDGES, CORNERS } = candidate.transformationData;
        const key = String.fromCharCode(...EDGES.permutation, ...EDGES.orientationDelta, ...CORNERS.permutation, ...CORNERS.orientationDelta);
        if (paths.has(key)) continue;
        paths.set(key, candidate);
        next.push(candidate);
      }
    }
    frontier = next;
  }
  const prefixes = new Set<number>();
  for (const path of paths.values()) prefixes.add(edgePrefix(solved, path));
  return { paths, prefixes };
}

let threeTurns: ReturnType<typeof buildThreeTurnIndex> | undefined;

export async function isFreeScrambleReady(facelets: string) {
  const current = await faceletsToPattern(facelets);
  const index = threeTurns ??= buildThreeTurnIndex(current.kpuzzle);
  // A solution of at most six moves exists iff the two radius-three sets intersect.
  for (const path of index.paths.values()) {
    if (!index.prefixes.has(edgePrefix(current, path))) continue;
    if (index.paths.has(stateKey(current.applyTransformation(path)))) return false;
  }
  return true;
}
