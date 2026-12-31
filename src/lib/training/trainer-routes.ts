import type { CfopTrainerPhase } from "./cfop-trainer";

export type TrainerSpecialty = CfopTrainerPhase | "turn-recognition" | "color-reaction";

export const TRAINER_SPECIALTIES: Array<{ key: TrainerSpecialty; name: string }> = [
  { key: "f2l", name: "F2L专项" },
  { key: "oll", name: "OLL专项" },
  { key: "pll", name: "PLL专项" },
  { key: "turn-recognition", name: "转动专项" },
  { key: "color-reaction", name: "颜色反应" },
];

export function trainerPath(phase: TrainerSpecialty) {
  return `/trainer/${phase}`;
}

export const trainerRoutes = new Map(TRAINER_SPECIALTIES.map(({ key }) => [trainerPath(key), key]));
