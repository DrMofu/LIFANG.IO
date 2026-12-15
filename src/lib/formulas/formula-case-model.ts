"use client";
import { isFormulaLearningStatus as isLearningStatus,type FormulaLearningStatus as LearningStatus } from "@/lib/formulas/formula-learning-status";
import { type FormulaRotationOffset } from "@/lib/formulas/formula-rotation";
import {
  getFormulaVariants, OLL_SHAPES, type FormulaArrow, type FormulaItem, type FormulaKey, type FormulaVariant, type OllShape,
} from "@/lib/formulas/formulas-data";

export type FormulaViewKey = FormulaKey | "favorites";

export type FormulaVariantItem = FormulaVariant & {
  key: string;
  caseId: string;
  caseName: string;
  caseImage?: string;
  caseArrows?: FormulaArrow[];
  sourceCat: FormulaKey;
};

export type FormulaCaseItem = FormulaItem & {
  sourceCat: FormulaKey;
  variants: FormulaVariantItem[];
};

export type LearningStatusFilter = "all" | LearningStatus;

export type OllShapeFilter = "all" | OllShape;

export const OLL_SHAPE_OPTIONS: readonly OllShapeFilter[] = ["all", ...OLL_SHAPES];

const FORMULA_ROTATION_SUFFIX: Record<Exclude<FormulaRotationOffset, 0>, string> = {
  1: "@view-y",
  2: "@view-y2",
  3: "@view-y-prime",
};

export type FormulaStats = {
  count: number;
  times: number[];
  bestMs?: number;
  todayKey?: string;
  todayCount?: number;
};

export function isLearningStatusFilter(value: unknown): value is LearningStatusFilter {
  return value === "all" || isLearningStatus(value);
}

export function isOllShapeFilter(value: unknown): value is OllShapeFilter {
  return OLL_SHAPE_OPTIONS.some((shape) => shape === value);
}

export function formulaPracticeStatsKey(baseKey: string, sourceCat: FormulaKey, rotationOffset: FormulaRotationOffset) {
  if (sourceCat !== "f2l" || rotationOffset === 0) return baseKey;
  return `${baseKey}${FORMULA_ROTATION_SUFFIX[rotationOffset]}`;
}

export function normalizeFormulaCase(item: FormulaItem, sourceCat: FormulaKey): FormulaCaseItem {
  const variants = getFormulaVariants(item).map((variant) => ({
    ...variant,
    key: `${item.id}:${variant.id}`,
    description: variant.description ?? item.description,
    facelets: variant.facelets ?? item.facelets,
    caseId: item.id,
    caseName: item.name,
    caseImage: item.image,
    caseArrows: item.arrows,
    sourceCat,
  }));
  return { ...item, sourceCat, variants };
}

export function preferredCaseVariant(item: FormulaCaseItem, preferences: Record<string, string>) {
  return item.variants.find((variant) => variant.key === preferences[variant.caseId]) ?? item.variants[0];
}

export function usesTopViewFormulaImage(sourceCat: FormulaKey) {
  return sourceCat === "oll" || sourceCat === "pll";
}

export function getFormulaCasePreviewFacelets(item: FormulaCaseItem) {
  return item.facelets ?? item.variants.find((variant) => variant.facelets)?.facelets;
}

export function getLocalDayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayPracticeCount(stats: FormulaStats) {
  return stats.todayKey === getLocalDayKey() ? stats.todayCount ?? 0 : 0;
}

export function getTodayPracticeTone(count: number) {
  if (count >= 50) return "gold";
  if (count >= 10) return "silver";
  if (count >= 1) return "bronze";
  return "idle";
}
