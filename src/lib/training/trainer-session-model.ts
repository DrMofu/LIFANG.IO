import { calculateTps } from "@/lib/records/tps";
import type { CfopTrainerPhase } from "@/lib/training/cfop-trainer";

export type TrainerState = "idle" | "countdown" | "loading" | "observe" | "solving" | "cancelled" | "ended" | "done" | "error";
export type FormulaHintStepStatus = "pending" | "partial" | "correct";
export type TrainerSpecialty = CfopTrainerPhase | "turn-recognition" | "color-reaction";

export const TRAINER_SPECIALTIES: Array<{ key: TrainerSpecialty; name: string }> = [
  { key: "f2l", name: "F2L专项" },
  { key: "oll", name: "OLL专项" },
  { key: "pll", name: "PLL专项" },
  { key: "turn-recognition", name: "转动专项" },
  { key: "color-reaction", name: "颜色反应" },
];

export type TrainerRoundResult = {
  observeMs: number;
  // A goal reached on the starting turn has no measurable solve interval.
  solveMs: number | null;
  moves: number;
  dnf: boolean;
};

export function summarizeTrainerSession(results: TrainerRoundResult[]) {
  let sessionDnfCount = 0;
  let observeTotal = 0;
  let observeCount = 0;
  let solveTotal = 0;
  let solveCount = 0;
  let timedMoves = 0;
  let timedMs = 0;
  for (const { dnf, observeMs, solveMs, moves } of results) {
    if (dnf) {
      sessionDnfCount++;
      continue;
    }
    if (Number.isFinite(observeMs) && observeMs >= 0) {
      observeTotal += observeMs;
      observeCount++;
    }
    if (solveMs !== null && Number.isFinite(solveMs) && solveMs >= 0) {
      solveTotal += solveMs;
      solveCount++;
      if (solveMs > 0 && Number.isFinite(moves) && moves > 0) {
        timedMoves += moves;
        timedMs += solveMs;
      }
    }
  }
  return {
    sessionDnfCount,
    sessionSuccessRate: results.length ? Math.round((results.length - sessionDnfCount) / results.length * 100) : null,
    sessionAverageObserveMs: observeCount ? observeTotal / observeCount : null,
    sessionAverageSolveMs: solveCount ? solveTotal / solveCount : null,
    sessionTps: calculateTps(timedMoves, timedMs),
  };
}

export function createTurnRecognitionSequence(
  count: number,
  includeSlices: boolean,
  includeWideMoves: boolean,
) {
  const layers = "UDFBLR" + (includeSlices ? "MES" : "") + (includeWideMoves ? "udfblr" : "");
  const moves: string[] = [];
  let previousLayer = "";
  for (let index = 0; index < count; index++) {
    const candidates = layers.replace(previousLayer, "");
    // Each layer has the same two directions. Exclude both for the previous layer.
    const choice = Math.floor(Math.random() * candidates.length * 2);
    previousLayer = candidates[Math.floor(choice / 2)];
    moves.push(choice % 2 ? previousLayer + "'" : previousLayer);
  }
  return moves;
}
