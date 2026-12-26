import type { KPattern } from "cubing/kpuzzle";
import { invertMoveNotation } from "@/lib/cube/algorithms";
import { patternToFacelets } from "@/lib/cube/facelets-pattern";

async function scrambleForTarget(target: KPattern): Promise<string[]> {
  const { experimentalSolve3x3x3IgnoringCenters } = await import("cubing/search");
  // Reverse the solution to reach the exact sampled target from solved.
  const solution = await experimentalSolve3x3x3IgnoringCenters(target);
  const moves = solution.toString().trim().split(/\s+/);
  if (moves.length < 2 || moves.some(move => !/^[URFDLB][2']?$/.test(move))) {
    throw new Error("Invalid 3x3 solution");
  }
  return moves.reverse().map(invertMoveNotation);
}

// Mulberry32. Only the selected calendar date seeds this sequence, never the
// player's clock, UTC offset, archive, or number of previous attempts.
function dailyRandom(localDate: string) {
  let seed = Number(localDate.replaceAll("-", ""));
  return (limit: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * limit);
  };
}

function samplePieces(count: number, modulus: number, random: (limit: number) => number) {
  const pieces = Array.from({ length: count }, (_, i) => i);
  let odd = false;
  for (let i = count - 1; i > 0; i--) {
    const j = random(i + 1);
    if (i === j) continue;
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    odd = !odd;
  }
  const orientation = Array.from({ length: count - 1 }, () => random(modulus));
  const sum = orientation.reduce((a, b) => a + b, 0);
  orientation.push((modulus - sum % modulus) % modulus);
  return { odd, data: { pieces, orientation } };
}

export async function generateDailyScrambles(localDate: string, count: number): Promise<string[][]> {
  const [{ cube3x3x3 }, { KPattern }] = await Promise.all([import("cubing/puzzles"), import("cubing/kpuzzle")]);
  const puzzle = await cube3x3x3.kpuzzle();
  const solved = puzzle.defaultPattern();
  const excluded = new Set([patternToFacelets(solved.patternData)]);
  for (const face of "URFDLB") {
    for (const suffix of ["", "'", "2"]) {
      excluded.add(patternToFacelets(solved.applyMove(face + suffix).patternData));
    }
  }

  const random = dailyRandom(localDate);
  const scrambles: string[][] = [];
  while (scrambles.length < count) {
    const corners = samplePieces(8, 3, random);
    const edges = samplePieces(12, 2, random);
    // A legal 3x3 has matching corner and edge permutation parity.
    if (corners.odd !== edges.odd) {
      const pieces = edges.data.pieces;
      [pieces[0], pieces[1]] = [pieces[1], pieces[0]];
    }
    const target = new KPattern(puzzle, {
      CORNERS: corners.data, EDGES: edges.data, CENTERS: solved.patternData.CENTERS,
    });
    const key = patternToFacelets(target.patternData);
    if (excluded.has(key)) continue;
    excluded.add(key);
    scrambles.push(await scrambleForTarget(target));
  }
  return scrambles;
}
