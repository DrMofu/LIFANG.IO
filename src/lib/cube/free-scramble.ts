import type { KPattern, KPuzzle } from "cubing/kpuzzle";
import { FACELET_ORDER, faceletsToPattern } from "@/lib/cube/facelets-pattern";

// Outer face turns leave centers fixed. Encode every movable piece and its orientation.
function stateKey({ patternData: { EDGES, CORNERS } }: KPattern) {
  return String.fromCharCode(...EDGES.pieces, ...EDGES.orientation, ...CORNERS.pieces, ...CORNERS.orientation);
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
        const key = stateKey(candidate.toKPattern());
        if (paths.has(key)) continue;
        paths.set(key, candidate);
        next.push(candidate);
      }
    }
    frontier = next;
  }
  return paths;
}

let threeTurns: ReturnType<typeof buildThreeTurnIndex> | undefined;

export async function isFreeScrambleReady(facelets: string) {
  const current = await faceletsToPattern(facelets);
  const index = threeTurns ??= buildThreeTurnIndex(current.kpuzzle);
  // A solution of at most six moves exists iff the two radius-three sets intersect.
  for (const path of index.values()) {
    if (index.has(stateKey(current.applyTransformation(path)))) return false;
  }
  return true;
}
