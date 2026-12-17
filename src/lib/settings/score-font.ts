"use client";

import { useSyncExternalStore } from "react";
import { emitStatisticsArchiveChange, getArchiveScopedStorageKey, subscribeStatisticsArchiveChange } from "@/lib/records/solve-history";

export const SCORE_FONT_KEY = "cube-score-font";
export type ScoreFont = "inter" | "din";

export function normalizeScoreFont(value: unknown): ScoreFont {
  return value === "din" ? "din" : "inter";
}

export function loadScoreFont(): ScoreFont {
  if (typeof window === "undefined") return "inter";
  try {
    const raw = window.localStorage.getItem(getArchiveScopedStorageKey(SCORE_FONT_KEY));
    return normalizeScoreFont(raw && JSON.parse(raw));
  } catch {
    return "inter";
  }
}

export function saveScoreFont(font: ScoreFont) {
  try {
    window.localStorage.setItem(getArchiveScopedStorageKey(SCORE_FONT_KEY), JSON.stringify(font));
    emitStatisticsArchiveChange();
    return true;
  } catch {
    return false;
  }
}

export function useScoreFont() {
  return useSyncExternalStore(subscribeStatisticsArchiveChange, loadScoreFont, () => "inter" as const);
}
