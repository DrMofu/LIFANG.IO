import { DEVICE_RECOGNITION_KEY, readArchiveField, writeArchiveField } from "@/lib/records/solve-history";

// Device-local history deliberately lives outside archive-scoped data and exports.
export const TURN_RECOGNITION_HISTORY_KEY = DEVICE_RECOGNITION_KEY;

export type TurnRecognitionResult = {
  id: string;
  endedAt: string;
  correct: number;
  wrong: number;
  responseTotalMs: number;
  roundLimit: number;
};

export function isTurnRecognitionResult(value: unknown): value is TurnRecognitionResult {
  if (!value || typeof value !== "object") return false;
  const entry = value as TurnRecognitionResult;
  return typeof entry.id === "string" && typeof entry.endedAt === "string" && Number.isFinite(Date.parse(entry.endedAt))
    && Number.isInteger(entry.correct) && entry.correct >= 0
    && Number.isInteger(entry.wrong) && entry.wrong >= 0
    && Number.isInteger(entry.roundLimit) && entry.roundLimit > 0
    && entry.correct + entry.wrong > 0 && entry.correct + entry.wrong <= entry.roundLimit
    && Number.isFinite(entry.responseTotalMs) && entry.responseTotalMs >= 0;
}

export function loadTurnRecognitionHistory(): TurnRecognitionResult[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(readArchiveField(TURN_RECOGNITION_HISTORY_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isTurnRecognitionResult) : [];
  } catch {
    return [];
  }
}

export function appendTurnRecognitionResult(result: Omit<TurnRecognitionResult, "id" | "endedAt">) {
  const entry = { ...result, id: crypto.randomUUID(), endedAt: new Date().toISOString() };
  const history = loadTurnRecognitionHistory();
  if (!isTurnRecognitionResult(entry)) return history;
  const next = [entry, ...history];
  try {
    writeArchiveField(TURN_RECOGNITION_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Keep the result visible for this visit when browser storage is unavailable.
  }
  return next;
}

export function deleteTurnRecognitionResult(id: string) {
  const next = loadTurnRecognitionHistory().filter((entry) => entry.id !== id);
  writeArchiveField(TURN_RECOGNITION_HISTORY_KEY, JSON.stringify(next));
  return next;
}
