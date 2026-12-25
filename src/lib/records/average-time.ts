import { getArchiveScopedStorageKey } from "@/lib/records/solve-history";

export type AverageTimeMethod = "trimmed" | "arithmetic" | "median";

export type AverageTimeSettings = {
  method: AverageTimeMethod;
  sampleSize: number;
  trimBest: number;
  trimWorst: number;
};

export const AVERAGE_TIME_SETTINGS_KEY = "average-time-settings";
export const DEFAULT_AVERAGE_TIME_SETTINGS: AverageTimeSettings = {
  method: "trimmed",
  sampleSize: 20,
  trimBest: 2,
  trimWorst: 2,
};

export const AVERAGE_TIME_METHOD_LABELS: Record<AverageTimeMethod, string> = {
  trimmed: "去极值平均",
  arithmetic: "算术平均",
  median: "中位数",
};

function clampInteger(value: unknown, fallback: number, min: number, max: number) {
  const numberValue = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numberValue)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(numberValue)));
}

export function normalizeAverageTimeSettings(value: unknown): AverageTimeSettings {
  if (!value || typeof value !== "object") return DEFAULT_AVERAGE_TIME_SETTINGS;
  const candidate = value as Partial<AverageTimeSettings>;
  const method: AverageTimeMethod =
    candidate.method === "arithmetic" || candidate.method === "median" || candidate.method === "trimmed"
      ? candidate.method
      : DEFAULT_AVERAGE_TIME_SETTINGS.method;
  const sampleSize = clampInteger(candidate.sampleSize, DEFAULT_AVERAGE_TIME_SETTINGS.sampleSize, 1, 100);
  const trimBest = clampInteger(candidate.trimBest, DEFAULT_AVERAGE_TIME_SETTINGS.trimBest, 0, 20);
  const trimWorst = clampInteger(candidate.trimWorst, DEFAULT_AVERAGE_TIME_SETTINGS.trimWorst, 0, 20);
  return { method, sampleSize, trimBest, trimWorst };
}

export function loadAverageTimeSettings(): AverageTimeSettings {
  if (typeof window === "undefined") return DEFAULT_AVERAGE_TIME_SETTINGS;
  try {
    return normalizeAverageTimeSettings(
      JSON.parse(window.localStorage.getItem(getArchiveScopedStorageKey(AVERAGE_TIME_SETTINGS_KEY)) || "null"),
    );
  } catch {
    return DEFAULT_AVERAGE_TIME_SETTINGS;
  }
}

export function saveAverageTimeSettings(settings: AverageTimeSettings) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getArchiveScopedStorageKey(AVERAGE_TIME_SETTINGS_KEY),
      JSON.stringify(normalizeAverageTimeSettings(settings)),
    );
  } catch {
    // Local storage can be unavailable in restricted browsing modes.
  }
}

function mean(values: readonly number[], start = 0, end = values.length) {
  if (end <= start) return null;
  let sum = 0;
  for (let index = start; index < end; index++) sum += values[index];
  return sum / (end - start);
}

// AO5, AO20 and AO100 use symmetric trims, independent of the user's stable score settings.
export function trimmedMean(values: readonly number[], trim = 1) {
  if (values.length <= 2 * trim) return null;
  return mean(values.toSorted((a, b) => a - b), trim, values.length - trim);
}

// Median and trimmed samples are sorted. Arithmetic samples stay in input order.
function sampleValue(sample: readonly number[], settings: AverageTimeSettings) {
  if (!sample.length) return null;
  if (settings.method === "arithmetic") return mean(sample);
  if (settings.method === "trimmed") return mean(sample, settings.trimBest, sample.length - settings.trimWorst);
  const middle = Math.floor(sample.length / 2);
  return sample.length % 2 === 0 ? (sample[middle - 1] + sample[middle]) / 2 : sample[middle];
}

export function calculateAverageTime(times: readonly number[], settings: AverageTimeSettings) {
  const normalized = normalizeAverageTimeSettings(settings);
  const sample: number[] = [];
  for (let index = times.length - 1; index >= 0 && sample.length < normalized.sampleSize; index--) {
    const time = times[index];
    if (Number.isFinite(time) && time > 0) sample.push(time);
  }
  if (normalized.method === "arithmetic") sample.reverse();
  else sample.sort((a, b) => a - b);
  return sampleValue(sample, normalized);
}

export function rollingAverageValues(points: readonly (number | null)[], settings: AverageTimeSettings) {
  const normalized = normalizeAverageTimeSettings(settings);
  const window: number[] = [];
  const sorted: number[] = [];
  return points.map((value) => {
    if (value == null || !Number.isFinite(value) || value <= 0) return null;
    window.push(value);
    const expired = window.length > normalized.sampleSize ? window.shift() : undefined;
    if (normalized.method === "arithmetic") return mean(window);

    // Keep one sorted window across the trend. Evict only one copy of a tied value.
    if (expired !== undefined) sorted.splice(sorted.indexOf(expired), 1);
    const index = sorted.findIndex((time) => time > value);
    if (index < 0) sorted.push(value);
    else sorted.splice(index, 0, value);
    return sampleValue(sorted, normalized);
  });
}

export function describeAverageTimeSettings(settings: AverageTimeSettings) {
  const normalized = normalizeAverageTimeSettings(settings);
  if (normalized.method === "trimmed") {
    return `当前使用${AVERAGE_TIME_METHOD_LABELS.trimmed}：最近 ${normalized.sampleSize} 次练习，去掉最快 ${normalized.trimBest} 次、最慢 ${normalized.trimWorst} 次，剩余取平均。`;
  }
  if (normalized.method === "arithmetic") {
    return `当前使用${AVERAGE_TIME_METHOD_LABELS.arithmetic}：最近 ${normalized.sampleSize} 次练习取平均。`;
  }
  return `当前使用${AVERAGE_TIME_METHOD_LABELS.median}：最近 ${normalized.sampleSize} 次练习，按用时排序后取中位数。`;
}
