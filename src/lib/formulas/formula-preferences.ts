"use client";
import { type FormulaStats, type FormulaViewKey, type LearningStatusFilter, type OllShapeFilter, isLearningStatusFilter, isOllShapeFilter } from "@/lib/formulas/formula-case-model";
import { FORMULA_LEARNING_STATUS_KEY } from "@/lib/formulas/formula-learning-status";
import { AVERAGE_TIME_SETTINGS_KEY } from "@/lib/records/average-time";
import { FORMULA_STATS_LIMIT } from "@/lib/formulas/formula-time-distribution";
import { FORMULA_CATALOG, FORMULAS, formulaVariantKey } from "@/lib/formulas/formulas-data";
import { ACTIVE_STATISTICS_ARCHIVE_KEY, DEFAULT_STATISTICS_ARCHIVE_ID, getArchiveScopedStorageKey, getLocalDateKey, readArchiveField, writeArchiveField } from "@/lib/records/solve-history";

const FAV_KEY = "formula-favs";

const STATE_KEY = "formula-state";

// Browser-only preferences shared by all archives.
const METHOD_PREFERENCES_KEY = "formula-method-preferences";
const FINGER_MODE_KEY = "formula-fingertrick-enabled";
const CATALOG_VIEW_KEY = "formula-catalog-view";
const CATALOG_STATUS_KEY = "formula-catalog-show-learning-status";

const STATS_KEY = "formula-practice-stats";

const FOCUS_MODE_KEY = "formula-focus-mode";

// Run before first paint. Only defer regions whose contents depend on saved preferences.
export const formulaRestoreScript = `try {
  const grid = document.currentScript.parentElement;
  const archive = localStorage.getItem("${ACTIVE_STATISTICS_ARCHIVE_KEY}");
  const saved = localStorage.getItem(archive && archive !== "${DEFAULT_STATISTICS_ARCHIVE_ID}" ? "${STATE_KEY}:" + archive : "${STATE_KEY}");
  if (saved && grid.hasAttribute("data-library")) grid.dataset.restore = "page";
  else {
    if (localStorage.getItem("${CATALOG_VIEW_KEY}") === "list" || localStorage.getItem("${CATALOG_STATUS_KEY}") === "0") grid.dataset.restore = "catalog";
    const method = grid.dataset.method && JSON.parse(localStorage.getItem("${METHOD_PREFERENCES_KEY}") || "{}")[grid.dataset.initialCase];
    if (method && method !== grid.dataset.method) grid.dataset.restoreMethod = "";
  }
} catch {}`;

// A solve or practice-duration update in another tab must not restart formula playback.
export function subscribeFormulaStorage(archiveId: string, onChange: () => void) {
  const keys = new Set([FAV_KEY, STATE_KEY, STATS_KEY, FOCUS_MODE_KEY, FORMULA_LEARNING_STATUS_KEY, AVERAGE_TIME_SETTINGS_KEY]
    .map((key) => getArchiveScopedStorageKey(key, archiveId)));
  function onStorage(event: StorageEvent) {
    if (event.key === null || keys.has(event.key)) onChange();
  }
  function onField(event: Event) {
    if (keys.has((event as CustomEvent<string>).detail)) onChange();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener("lifang-field-change", onField);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("lifang-field-change", onField);
  };
}

function isFormulaStats(value: unknown): value is FormulaStats {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as FormulaStats).count === "number" &&
    Array.isArray((value as FormulaStats).times)
  );
}

function normalizeFormulaStats(stats: FormulaStats): FormulaStats {
  const times = stats.times.filter((time) => Number.isFinite(time) && time > 0).slice(-FORMULA_STATS_LIMIT);
  const storedBest = typeof stats.bestMs === "number" && Number.isFinite(stats.bestMs) && stats.bestMs > 0 ? stats.bestMs : null;
  const bestMs = storedBest ?? (times.length ? Math.min(...times) : undefined);
  return {
    count: stats.count,
    todayKey: stats.todayKey,
    todayCount: stats.todayCount,
    times,
    bestMs,
  };
}

export type FormulaCatalogView = "grid" | "list";

export function readFormulaCatalogView(): FormulaCatalogView {
  try {
    return window.localStorage.getItem(CATALOG_VIEW_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

export function saveFormulaCatalogView(view: FormulaCatalogView) {
  try {
    window.localStorage.setItem(CATALOG_VIEW_KEY, view);
  } catch { /* Keep the current view in memory when storage is unavailable. */ }
}

export function readCatalogStatusVisible() {
  try {
    return window.localStorage.getItem(CATALOG_STATUS_KEY) !== "0";
  } catch {
    return true;
  }
}

export function saveCatalogStatusVisible(visible: boolean) {
  try {
    window.localStorage.setItem(CATALOG_STATUS_KEY, visible ? "1" : "0");
  } catch { /* Keep the selection in memory when storage is unavailable. */ }
}

export function readMethodPreferences(): Record<string, string> {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(METHOD_PREFERENCES_KEY) || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  } catch {
    return {};
  }
}

export function saveMethodPreference(caseId: string, key: string) {
  try {
    const preferences = readMethodPreferences();
    window.localStorage.setItem(METHOD_PREFERENCES_KEY, JSON.stringify({ ...preferences, [caseId]: key }));
  } catch { /* Selection still works in memory if local storage is unavailable. */ }
}

export function readAllFormulaStats(): Record<string, FormulaStats> {
  if (typeof window === "undefined") return {};
  try {
    const all = JSON.parse(readArchiveField(getArchiveScopedStorageKey(STATS_KEY)) || "{}") as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(all)
        .filter((entry): entry is [string, FormulaStats] => isFormulaStats(entry[1]))
        .map(([key, value]) => [key, normalizeFormulaStats(value)]),
    );
  } catch {
    return {};
  }
}

export function saveFormulaCompletion(id: string, ms: number): FormulaStats & { previousBest?: number } {
  const todayKey = getLocalDateKey();
  let previousBest: number | undefined;
  try {
    const storageKey = getArchiveScopedStorageKey(STATS_KEY);
    const all = JSON.parse(readArchiveField(storageKey) || "{}") as Record<string, FormulaStats>;
    const prev = isFormulaStats(all[id]) ? normalizeFormulaStats(all[id]) : { count: 0, times: [] };
    previousBest = prev.bestMs;
    const next: FormulaStats = {
      count: prev.count + 1,
      times: [...prev.times, ms].slice(-FORMULA_STATS_LIMIT),
      bestMs: prev.bestMs == null ? ms : Math.min(prev.bestMs, ms),
      todayKey,
      todayCount: prev.todayKey === todayKey ? (prev.todayCount ?? 0) + 1 : 1,
    };
    all[id] = next;
    writeArchiveField(storageKey, JSON.stringify(all));
    return { ...next, previousBest };
  } catch {
    return { count: 1, times: [ms], todayKey, todayCount: 1, previousBest };
  }
}

export function readFavs(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(readArchiveField(getArchiveScopedStorageKey(FAV_KEY)) || "[]");
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((item): item is string => typeof item === "string"))];
  } catch {
    return [];
  }
}

export function saveFavs(favs: string[]) {
  try {
    writeArchiveField(getArchiveScopedStorageKey(FAV_KEY), JSON.stringify(favs));
  } catch { }
}

export function readFingerModeEnabled() {
  try {
    return window.localStorage.getItem(FINGER_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveFingerModeEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(FINGER_MODE_KEY, enabled ? "1" : "0");
  } catch { /* The switch still works without browser storage. */ }
}

export function readFocusModeEnabled() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(getArchiveScopedStorageKey(FOCUS_MODE_KEY)) === "1";
  } catch {
    return false;
  }
}

export function saveFocusModeEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(getArchiveScopedStorageKey(FOCUS_MODE_KEY), enabled ? "1" : "0");
  } catch { }
}

export function getDefaultFormulaState() {
  return {
    cat: "pll" as FormulaViewKey,
    activeCaseId: FORMULAS.pll.items[0].id,
    showFavOnly: false,
    statusFilter: "all" as LearningStatusFilter,
    ollShapeFilter: "all" as OllShapeFilter,
  };
}

export type FormulaPageState = ReturnType<typeof getDefaultFormulaState>;

export function readFormulaState(): FormulaPageState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getArchiveScopedStorageKey(STATE_KEY));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || (parsed.cat !== "favorites" && !Object.hasOwn(FORMULAS, parsed.cat))) return null;
    // Older versions stored a full case:method key.
    let activeCaseId = parsed.activeCaseId ?? parsed.activeId?.split(":")[0];
    // A saved trigger used to point at the group, with its specific method stored separately.
    if (FORMULAS.triggers.items.some((group) => group.id === activeCaseId)) {
      const saved = parsed.activeId ?? readMethodPreferences()[activeCaseId];
      const trigger = FORMULA_CATALOG.triggers.items.find((item) =>
        item.triggerGroup.id === activeCaseId && formulaVariantKey(item, item.algos[0]) === saved,
      );
      if (trigger) activeCaseId = trigger.id;
    }
    return {
      cat: parsed.cat,
      activeCaseId: typeof activeCaseId === "string" ? activeCaseId : getDefaultFormulaState().activeCaseId,
      showFavOnly: parsed.cat !== "favorites" && parsed.showFavOnly === true,
      statusFilter: isLearningStatusFilter(parsed.statusFilter) ? parsed.statusFilter : "all",
      ollShapeFilter: isOllShapeFilter(parsed.ollShapeFilter) ? parsed.ollShapeFilter : "all",
    };
  } catch {
    return null;
  }
}

export function saveFormulaState(state: FormulaPageState) {
  try {
    window.localStorage.setItem(getArchiveScopedStorageKey(STATE_KEY), JSON.stringify(state));
  } catch { /* Storage may be unavailable. */ }
}
