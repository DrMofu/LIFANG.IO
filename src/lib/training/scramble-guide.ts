import type { KPattern } from "cubing/kpuzzle";
import { invertMoveNotation } from "@/lib/cube/algorithms";
import { solveFacelets } from "@/lib/cube/cubing-solver";
import { patternToFacelets } from "@/lib/cube/facelets-pattern";
import { compressUndoMoveSequence } from "@/lib/cube/move-sequence";

export type ScrambleProgress = {
  completed: string[];
  corrections: string[];
  remaining: string[];
  // The token keeps the full move while remaining[0] guides the last 90°.
  originalDoubleMove?: string;
  status: "pending" | "partial" | "correction" | "confirming";
};

export function initialProgress(moves: string[]): ScrambleProgress {
  return { completed: [], corrections: [], remaining: moves, status: "pending" };
}

export function nextScrambleMove(progress: ScrambleProgress) {
  return progress.corrections[0] ?? progress.remaining[0] ?? null;
}

const REPLAN_THRESHOLD = 4;
const TURNS = ["", "2", "'"];
const key = (pattern: KPattern) => patternToFacelets(pattern.patternData);

// Index full steps and all intermediate angles, including either way around a half turn.
function buildRoute(start: KPattern, moves: string[], completed: string[] = []) {
  const steps = new Map<string, ScrambleProgress>();
  const intermediate = new Map<string, ScrambleProgress>();
  let state = start;
  for (const [index, move] of moves.entries()) {
    const progress = { ...initialProgress(moves.slice(index)), completed: [...completed, ...moves.slice(0, index)] };
    steps.set(key(state), progress);
    const originalDoubleMove = move.endsWith("2") ? move : undefined;
    for (const suffix of TURNS) {
      const turn = move[0] + suffix;
      if (turn === move) continue;
      const [left] = compressUndoMoveSequence([invertMoveNotation(turn), move]);
      intermediate.set(key(state.applyMove(turn)), {
        ...progress,
        remaining: [left, ...moves.slice(index + 1)],
        originalDoubleMove,
        status: originalDoubleMove ? "partial" : "correction",
      });
    }
    state = state.applyMove(move);
  }
  steps.set(key(state), { ...initialProgress([]), completed: [...completed, ...moves] });
  return { steps, intermediate, target: state };
}

export class ScrambleGuide {
  private readonly original;
  private route;
  private current: KPattern;
  progress: ScrambleProgress;

  constructor(start: KPattern, moves: string[], origin: "current" | "solved" = "current") {
    this.current = start;
    // Daily moves encode a fixed target from solved. Until replan() has a
    // route from the actual cube, never display the solved-start formula.
    if (origin === "solved" && !start.isIdentical(start.kpuzzle.defaultPattern())) {
      const target = start.kpuzzle.defaultPattern().applyAlg(moves.join(" "));
      this.original = this.route = buildRoute(target, []);
      this.progress = initialProgress([]);
      return;
    }
    this.original = this.route = buildRoute(start, moves);
    this.progress = this.original.steps.get(key(start))!;
  }

  get finished() {
    return this.current.isIdentical(this.original.target);
  }

  get needsReplan() {
    return !this.finished && (this.progress.corrections.length >= REPLAN_THRESHOLD || !nextScrambleMove(this.progress));
  }

  private match() {
    const state = key(this.current);
    const exact = this.route.steps.get(state) ?? this.original.steps.get(state);
    if (exact) return exact;
    const intermediate = this.route.intermediate.get(state) ?? this.original.intermediate.get(state);
    if (intermediate) return intermediate;

    // A user may already have made the intended move on the opposite (commuting) face.
    for (const face of "URFDLB") {
      for (const suffix of TURNS) {
        const turn = face + suffix;
        const corrected = key(this.current.applyMove(turn));
        const step = this.route.steps.get(corrected) ?? this.original.steps.get(corrected);
        if (step) return { ...step, corrections: [turn] };
      }
    }
  }

  turn(move: string) {
    const actual = move.replace(/'2$/, "2");
    this.current = this.current.applyMove(actual);
    const match = this.match();
    if (match) {
      this.progress = match;
    } else if (nextScrambleMove(this.progress)) {
      this.progress = {
        ...this.progress,
        corrections: compressUndoMoveSequence([invertMoveNotation(actual), ...this.progress.corrections]),
      };
    }
  }

  matches(facelets: string) {
    return key(this.current) === facelets;
  }

  synchronize(state: KPattern) {
    this.current = state;
    // After lost moves, never suggest a correction based on a stale position.
    this.progress = this.match() ?? { ...initialProgress([]), completed: this.progress.completed };
  }

  async replan() {
    const current = this.current;
    // Solving target^-1 * current gives the moves from current to the original target.
    const difference = this.original.target.experimentalToTransformation()!.invert()
      .applyTransformation(current.experimentalToTransformation()!).toKPattern();
    const moves = await solveFacelets(key(difference));
    if (current !== this.current) return false;
    const { completed, remaining, corrections } = this.progress;
    const stepsLeft = corrections.length + remaining.length;
    if (stepsLeft && moves.length > stepsLeft) return false;
    const route = buildRoute(current, moves, completed);
    if (!route.target.isIdentical(this.original.target)) return false;
    this.route = route;
    this.progress = route.steps.get(key(current))!;
    return true;
  }
}
