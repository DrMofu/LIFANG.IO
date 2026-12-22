import type { KPattern, KPuzzle } from "cubing/kpuzzle";
import { FACELET_ORDER, faceletsToPattern } from "@/lib/cube/facelets-pattern";

// Outer face turns leave centers fixed. Encode every movable piece and its orientation.
function stateKey({ patternData: { EDGES, CORNERS } }: KPattern) {
  return String.fromCharCode(...EDGES.pieces, ...EDGES.orientation, ...CORNERS.pieces, ...CORNERS.orientation);
}

function buildTwoTurnIndex(puzzle: KPuzzle) {
  const solved = puzzle.defaultPattern();
  const turns = [...FACELET_ORDER].flatMap(face =>
    ["", "'", "2"].map(suffix => puzzle.moveToTransformation(face + suffix)),
  );
  const paths = new Map([[stateKey(solved), puzzle.identityTransformation()]]);
  for (const first of turns) {
    paths.set(stateKey(first.toKPattern()), first);
    for (const second of turns) {
      const pair = first.applyTransformation(second);
      paths.set(stateKey(pair.toKPattern()), pair);
    }
  }
  return paths;
}

let twoTurns: ReturnType<typeof buildTwoTurnIndex> | undefined;

export async function isFreeScrambleReady(facelets: string) {
  const current = await faceletsToPattern(facelets);
  const index = twoTurns ??= buildTwoTurnIndex(current.kpuzzle);
  // A solution of at most four moves exists iff the two radius-two sets intersect.
  for (const path of index.values()) {
    if (index.has(stateKey(current.applyTransformation(path)))) return false;
  }
  return true;
}
