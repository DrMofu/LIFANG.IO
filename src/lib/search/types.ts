import type { FormulaArrow } from "@/lib/formulas/formulas-data";
import type { TrainerSpecialty } from "@/lib/training/trainer-routes";
import type { RecognitionLink } from "@/lib/tutorials/pll-recognition-notes";

export type Diagram = { code: string; mark?: readonly number[]; links?: RecognitionLink[] };
export type Group = "formula" | "tutorial" | "tool";
export type Entry = {
  title: string;
  href: string;
  group: Group;
  label?: string;
  keywords?: string[];
  methods?: { key: string; algo: string; name: string }[];
  facelets?: string;
  arrows?: FormulaArrow[];
  top?: boolean;
  pll?: string;
  comparison?: string[];
  detail?: string;
  diagram?: Diagram;
  phase?: TrainerSpecialty;
  moveMatch?: { before: string; hit: string; after: string };
};
export type SearchIndex = { schemaVersion: 1; entries: Entry[] };
