export const MISSING_HISTORY_VALUE = "—";
export type HistoryMetricValue = number | typeof MISSING_HISTORY_VALUE;
export type CfopPhaseMetrics = {
  cross: HistoryMetricValue;
  f2l: HistoryMetricValue;
  oll: HistoryMetricValue;
  pll: HistoryMetricValue;
};

export type F2lSubphaseMetrics = {
  one: HistoryMetricValue;
  two: HistoryMetricValue;
  three: HistoryMetricValue;
  four: HistoryMetricValue;
};

export type SolveSource = "smart-cube" | "timer";

export type SolveHistoryEntry = {
  ms: number;
  ts: number;
  mode?: "scramble" | "free";
  source?: SolveSource;
  moves?: number;
  moveMetric?: "HTM" | "STM";
  dailyTest?: {
    id: string;
    localDate: string;
    index: number;
    completed: boolean;
  };
  ollCase?: string;
  pllCase?: string;
  cfop?: CfopPhaseMetrics;
  cfopMoves?: CfopPhaseMetrics;
  cfopF2l?: F2lSubphaseMetrics;
  cfopF2lMoves?: F2lSubphaseMetrics;
};

export type DailyLevelSolve = {
  ms: number;
  ts: number;
  source?: SolveSource;
  moves?: number;
};

export type DailyLevelEntry = {
  id: string;
  localDate: string;
  completedAt: number;
  averageMs: number;
  solves: DailyLevelSolve[];
};

export type DailyPracticeEntry = {
  localDate: string;
  seconds: number;
  updatedAt: number;
};

export type PendingPracticeSession = {
  archiveId: string;
  startAt: number;
  lastMoveAt: number;
};

export const CUBE_HISTORY_KEY = "cube-history";
export const DAILY_LEVELS_KEY = "cube-daily-levels";
export const DAILY_PRACTICE_SECONDS_KEY = "cube-daily-practice-seconds";
export const PRACTICE_PENDING_SESSION_KEY = "cube-practice-pending-session";
export const STATISTICS_ARCHIVES_KEY = "cube-stat-archives";
export const ACTIVE_STATISTICS_ARCHIVE_KEY = "cube-active-stat-archive";
export const STATISTICS_ARCHIVE_CHANGE_EVENT = "cube-stat-archive-change";
export const DEVICE_RECOGNITION_KEY = "lifang-turn-recognition-history-v1";
const DATABASE_FIELDS = ["formula-favs", "formula-learning-status", "formula-practice-stats", "cfop-stage-training-history"] as const;

// Older releases did not remove these preferences when deleting an archive.
// They still belong to their archive, but alone cannot override a saved directory.
export const TRAINING_PREFERENCES = [
  "cube-practice-formula-recognition-enabled",
  "cfop-trainer-selected-phase",
  "cfop-trainer-color-top",
  "cfop-trainer-session-rounds",
  "cfop-trainer-session-rounds-v2",
  "cfop-trainer-rotation-variants",
  "cfop-trainer-f2l-focus-mode",
  "cfop-trainer-formula-hint",
  "cfop-trainer-rotation-arrow",
  "cfop-trainer-f2l-edge-only",
  "cfop-trainer-recognition-slices",
  "cfop-trainer-recognition-wide",
  "cfop-trainer-recognition-hint",
  ...["f2l", "oll", "pll"].flatMap(phase => [
    `cfop-trainer-${phase}-library-v1`, `cfop-trainer-${phase}-rotation-variants`,
  ]),
];
export const ARCHIVE_SCOPED_STORAGE_KEYS = [
  CUBE_HISTORY_KEY,
  DAILY_LEVELS_KEY,
  DAILY_PRACTICE_SECONDS_KEY,
  "cube-appearance",
  "cube-tps-enabled",
  "cube-style",
  "cube-color-palette",
  "cube-render-fps-limit",
  "cube-back-face-projection",
  "cube-back-face-projection-distance",
  "average-time-settings",
  "cube-practice-inspection-settings",
  "cube-console-logging-settings",
  "cube-practice-gyro-disabled",
  "cube-practice-display-state",
  "cube-practice-ui-preferences-v1",
  "cube-user-data-package-updated-at",
  "cube-visual-state",
  "formula-state",
  "formula-focus-mode",
  ...DATABASE_FIELDS,
  ...TRAINING_PREFERENCES,
] as const;

export type StatisticsArchive = {
  id: string;
  name: string;
  createdAt: number;
};

export const DEFAULT_STATISTICS_ARCHIVE_ID = "default";
export const ARCHIVE_DB_MARKER = "lifang-archive-db-v1";
const DEFAULT_STATISTICS_ARCHIVE: StatisticsArchive = {
  id: DEFAULT_STATISTICS_ARCHIVE_ID,
  name: "默认存档",
  createdAt: 0,
};

const EMPTY_CFOP_PHASE_METRICS: CfopPhaseMetrics = {
  cross: MISSING_HISTORY_VALUE,
  f2l: MISSING_HISTORY_VALUE,
  oll: MISSING_HISTORY_VALUE,
  pll: MISSING_HISTORY_VALUE,
};

const EMPTY_F2L_SUBPHASE_METRICS: F2lSubphaseMetrics = {
  one: MISSING_HISTORY_VALUE,
  two: MISSING_HISTORY_VALUE,
  three: MISSING_HISTORY_VALUE,
  four: MISSING_HISTORY_VALUE,
};

// Browser pages subscribe to a committed snapshot. During startup the directory
// may still be read synchronously for first-paint preferences.
export type SolveDays = Record<string, { count: number; ms: number }>;
export type ArchiveView = {
  days: SolveDays;
  settled?: Record<string, number>;
  archive: StatisticsArchive;
  history: SolveHistoryEntry[];
  count: number;
  best: number | null;
  levels: DailyLevelEntry[];
  practice: DailyPracticeEntry[];
};
type ArchiveReader = {
  temporary?: boolean;
  directory: StatisticsArchive[];
  views: Map<string, ArchiveView>;
  fields: Map<string, string>;
  setField(key: string, value: string): void;
  settle(session: PendingPracticeSession): Promise<void>;
};

let reader: ArchiveReader | undefined;
export function installArchiveReader(next: ArchiveReader) {
  reader = next;
  emitStatisticsArchiveChange();
}

export function archiveView(id = getActiveStatisticsArchiveId()) {
  return reader?.views.get(id);
}

export function isDatabaseField(key: string) {
  return key === DEVICE_RECOGNITION_KEY || DATABASE_FIELDS.some(base => key === base || key.startsWith(base + ":"));
}

export function readArchiveField(key: string) {
  return reader && isDatabaseField(key) ? reader.fields.get(key) ?? null : window.localStorage.getItem(key);
}

export function writeArchiveField(key: string, value: string) {
  if (reader && isDatabaseField(key)) reader.setField(key, value);
  else if (!reader?.temporary) window.localStorage.setItem(key, value);
}

export function archiveFieldKeys() {
  const keys = Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index));
  return reader ? [...keys, ...reader.fields.keys()] : keys;
}

export async function settlePendingPractice(session: PendingPracticeSession) {
  if (!reader) await new Promise<void>(resolve => {
    const stop = subscribeStatisticsArchiveChange(() => {
      if (reader) { stop(); resolve(); }
    });
  });
  if (reader?.temporary) throw new Error("Pending practice is not yet persisted");
  if (!reader || !reader.views.has(session.archiveId)) return;
  await reader.settle(session);
}

type ArrayStorageCache<T> = {
  storageKey: string;
  raw: string;
  value: T[];
};

let archivesCache: { raw: string | null; value: StatisticsArchive[] } | null = null;
let solveHistoryCache: ArrayStorageCache<SolveHistoryEntry> | null = null;
let dailyLevelsCache: ArrayStorageCache<DailyLevelEntry> | null = null;
let dailyPracticeCache: ArrayStorageCache<DailyPracticeEntry> | null = null;

function readCachedArray<T>(
  storageKey: string,
  cache: ArrayStorageCache<T> | null,
  normalize: (value: unknown) => T | null,
): ArrayStorageCache<T> {
  const raw = window.localStorage.getItem(storageKey) || "[]";
  if (cache?.storageKey === storageKey && cache.raw === raw) return cache;

  const parsed = JSON.parse(raw);
  const value = Array.isArray(parsed)
    ? parsed.map(normalize).filter((entry): entry is T => entry !== null)
    : [];
  return { storageKey, raw, value };
}

export function getLocalDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function getArchiveScopedStorageKey(baseKey: string, archiveId = getActiveStatisticsArchiveId()) {
  return archiveId === DEFAULT_STATISTICS_ARCHIVE_ID ? baseKey : `${baseKey}:${archiveId}`;
}

export function isStatisticsArchive(value: unknown): value is StatisticsArchive {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    typeof candidate.name === "string" &&
    candidate.name.length > 0 &&
    typeof candidate.createdAt === "number"
  );
}

export function normalizeStatisticsArchives(value: unknown): StatisticsArchive[] {
  const byId = new Map<string, StatisticsArchive>();
  byId.set(DEFAULT_STATISTICS_ARCHIVE_ID, DEFAULT_STATISTICS_ARCHIVE);

  if (Array.isArray(value)) {
    value.forEach((archive) => {
      if (!isStatisticsArchive(archive)) return;
      byId.set(archive.id, {
        id: archive.id,
        name: archive.name.trim() || DEFAULT_STATISTICS_ARCHIVE.name,
        createdAt: archive.id === DEFAULT_STATISTICS_ARCHIVE_ID ? DEFAULT_STATISTICS_ARCHIVE.createdAt : archive.createdAt,
      });
    });
  }

  return Array.from(byId.values()).sort((left, right) => {
    if (left.id === DEFAULT_STATISTICS_ARCHIVE_ID) return -1;
    if (right.id === DEFAULT_STATISTICS_ARCHIVE_ID) return 1;
    return left.createdAt - right.createdAt;
  });
}

function saveStatisticsArchives(archives: StatisticsArchive[]) {
  if (reader) throw new Error("Use the archive transaction");
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STATISTICS_ARCHIVES_KEY, JSON.stringify(normalizeStatisticsArchives(archives)));
  } catch {
    // Local storage can be unavailable in private contexts.
  }
}

// Imports and archive creation update several keys in one turn. Notify once after all writes.
let archiveChangePending = false;

export function emitStatisticsArchiveChange() {
  if (typeof window === "undefined" || archiveChangePending) return;
  archiveChangePending = true;
  queueMicrotask(() => {
    archiveChangePending = false;
    window.dispatchEvent(new CustomEvent(STATISTICS_ARCHIVE_CHANGE_EVENT));
  });
}

export function loadStatisticsArchives(): StatisticsArchive[] {
  if (reader) return reader.directory;
  if (typeof window === "undefined") return [DEFAULT_STATISTICS_ARCHIVE];
  try {
    const raw = window.localStorage.getItem(STATISTICS_ARCHIVES_KEY);
    if (archivesCache?.raw !== raw) {
      archivesCache = { raw, value: normalizeStatisticsArchives(JSON.parse(raw || "null")) };
    }
    return archivesCache.value;
  } catch {
    return [DEFAULT_STATISTICS_ARCHIVE];
  }
}

export function getActiveStatisticsArchive() {
  if (typeof window === "undefined") return DEFAULT_STATISTICS_ARCHIVE;
  try {
    const activeId = window.localStorage.getItem(ACTIVE_STATISTICS_ARCHIVE_KEY) || DEFAULT_STATISTICS_ARCHIVE_ID;
    // After migration, pre-hydration preferences still need the selected id
    // until the IndexedDB directory becomes available.
    if (!reader && activeId !== DEFAULT_STATISTICS_ARCHIVE_ID && window.localStorage.getItem(ARCHIVE_DB_MARKER)) {
      return { ...DEFAULT_STATISTICS_ARCHIVE, id: activeId };
    }
    return loadStatisticsArchives().find((archive) => archive.id === activeId) ?? DEFAULT_STATISTICS_ARCHIVE;
  } catch {
    return DEFAULT_STATISTICS_ARCHIVE;
  }
}

export function getActiveStatisticsArchiveId() {
  return getActiveStatisticsArchive().id;
}

export function setActiveStatisticsArchive(id: string) {
  if (typeof window === "undefined") return getActiveStatisticsArchive();
  const archives = loadStatisticsArchives();
  const nextActive = archives.find((archive) => archive.id === id) ?? DEFAULT_STATISTICS_ARCHIVE;
  try {
    window.localStorage.setItem(ACTIVE_STATISTICS_ARCHIVE_KEY, nextActive.id);
  } catch {
    if (reader) throw new Error("Cannot switch archive");
  }
  emitStatisticsArchiveChange();
  return nextActive;
}

export function createStatisticsArchive() {
  const archives = loadStatisticsArchives();
  const existingIds = new Set(archives.map((archive) => archive.id));
  const createdAt = Date.now();
  let index = archives.length + 1;
  let id = `archive-${createdAt}`;
  while (existingIds.has(id)) {
    index += 1;
    id = `archive-${createdAt}-${index}`;
  }
  const archive: StatisticsArchive = {
    id,
    name: `存档 ${archives.length + 1}`,
    createdAt,
  };
  const nextArchives = [...archives, archive];
  saveStatisticsArchives(nextArchives);
  setActiveStatisticsArchive(archive.id);
  return archive;
}

export function renameStatisticsArchive(id: string, name: string) {
  const nextName = name.trim();
  if (typeof window === "undefined" || nextName.length === 0) return getActiveStatisticsArchive();
  const archives = loadStatisticsArchives();
  const archive = archives.find((candidate) => candidate.id === id);
  if (!archive) return getActiveStatisticsArchive();

  const nextArchive = { ...archive, name: nextName };
  saveStatisticsArchives(archives.map((candidate) => (candidate.id === id ? nextArchive : candidate)));
  emitStatisticsArchiveChange();
  return getActiveStatisticsArchiveId() === id ? nextArchive : getActiveStatisticsArchive();
}

export function subscribeStatisticsArchiveChange(handler: () => void) {
  if (typeof window === "undefined") return () => {};

  const handleStorageChange = (event: StorageEvent) => {
    if (event.key === STATISTICS_ARCHIVES_KEY || event.key === ACTIVE_STATISTICS_ARCHIVE_KEY) {
      handler();
      return;
    }
    const archiveId = getActiveStatisticsArchiveId();
    if (ARCHIVE_SCOPED_STORAGE_KEYS.some((key) => event.key === getArchiveScopedStorageKey(key, archiveId))) handler();
  };

  window.addEventListener(STATISTICS_ARCHIVE_CHANGE_EVENT, handler);
  window.addEventListener("storage", handleStorageChange);
  return () => {
    window.removeEventListener(STATISTICS_ARCHIVE_CHANGE_EVENT, handler);
    window.removeEventListener("storage", handleStorageChange);
  };
}

export function loadSolveHistory(archiveId?: string): SolveHistoryEntry[] {
  if (reader) return archiveView(archiveId)?.history ?? [];
  if (typeof window === "undefined") return [];
  const storageKey = getArchiveScopedStorageKey(CUBE_HISTORY_KEY, archiveId);
  try {
    solveHistoryCache = readCachedArray(storageKey, solveHistoryCache, (entry) => {
      if (!entry || typeof entry !== "object") return null;
      const candidate = entry as SolveHistoryEntry;
      return typeof candidate.ms === "number" && typeof candidate.ts === "number"
        ? normalizeSolveHistoryEntry(candidate)
        : null;
    });
    return solveHistoryCache.value;
  } catch {
    return [];
  }
}

function normalizeHistoryMetric(value: unknown): HistoryMetricValue {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  return MISSING_HISTORY_VALUE;
}

function normalizeCfopPhaseMetrics(value: unknown): CfopPhaseMetrics {
  if (!value || typeof value !== "object") return { ...EMPTY_CFOP_PHASE_METRICS };
  const candidate = value as Partial<Record<keyof CfopPhaseMetrics, unknown>>;
  return {
    cross: normalizeHistoryMetric(candidate.cross),
    f2l: normalizeHistoryMetric(candidate.f2l),
    oll: normalizeHistoryMetric(candidate.oll),
    pll: normalizeHistoryMetric(candidate.pll),
  };
}

function normalizeF2lSubphaseMetrics(value: unknown): F2lSubphaseMetrics {
  if (!value || typeof value !== "object") return { ...EMPTY_F2L_SUBPHASE_METRICS };
  const candidate = value as Partial<Record<keyof F2lSubphaseMetrics, unknown>>;
  return {
    one: normalizeHistoryMetric(candidate.one),
    two: normalizeHistoryMetric(candidate.two),
    three: normalizeHistoryMetric(candidate.three),
    four: normalizeHistoryMetric(candidate.four),
  };
}

export function normalizeSolveHistoryEntry(entry: SolveHistoryEntry): SolveHistoryEntry {
  const { scramble, ...rest } = entry as SolveHistoryEntry & { scramble?: unknown };
  void scramble;
  if (!Number.isFinite(rest.moves)) delete rest.moves;
  if (rest.mode !== "scramble" && rest.mode !== "free") delete rest.mode;
  const test = rest.dailyTest;
  if (test && (typeof test.id !== "string" || typeof test.localDate !== "string" || !Number.isFinite(test.index))) {
    delete rest.dailyTest;
  }
  return {
    ...rest,
    source: entry.source === "timer" ? "timer" : "smart-cube",
    moveMetric: entry.moveMetric === "HTM" || entry.moveMetric === "STM" ? entry.moveMetric : undefined,
    ollCase: typeof entry.ollCase === "string" && entry.ollCase ? entry.ollCase : undefined,
    pllCase: typeof entry.pllCase === "string" && entry.pllCase ? entry.pllCase : undefined,
    cfop: normalizeCfopPhaseMetrics(entry.cfop),
    cfopMoves: normalizeCfopPhaseMetrics(entry.cfopMoves),
    cfopF2l: normalizeF2lSubphaseMetrics(entry.cfopF2l),
    cfopF2lMoves: normalizeF2lSubphaseMetrics(entry.cfopF2lMoves),
  };
}

function solveHistoryEntryKey(entry: SolveHistoryEntry) {
  return `${entry.ts}:${entry.ms}:${entry.mode ?? ""}:${entry.dailyTest?.id ?? ""}:${entry.dailyTest?.index ?? ""}`;
}

export function prependSolveHistoryEntry(
  history: SolveHistoryEntry[],
  entry: SolveHistoryEntry,
  stored: SolveHistoryEntry[],
) {
  // Another tab can write between the last notification and this solve.
  const byKey = new Map<string, SolveHistoryEntry>();
  for (const row of history) byKey.set(solveHistoryEntryKey(row), row);
  if (stored !== history) {
    for (const row of stored) byKey.set(solveHistoryEntryKey(row), row);
  }
  byKey.delete(solveHistoryEntryKey(entry));
  const previous = Array.from(byKey.values()).sort((left, right) => right.ts - left.ts);
  return [normalizeSolveHistoryEntry(entry), ...previous];
}

// Load, import and prepend normalize incoming rows once. Keep unchanged rows
// and the array shared with the practice view when committing edits.
export function saveSolveHistory(history: SolveHistoryEntry[], archiveId?: string) {
  if (reader) throw new Error("Use the archive transaction");
  if (typeof window === "undefined") return false;
  try {
    const storageKey = getArchiveScopedStorageKey(CUBE_HISTORY_KEY, archiveId);
    const before = window.localStorage.getItem(storageKey);
    if (before !== null && !Array.isArray(JSON.parse(before))) return false;
    const raw = JSON.stringify(history);
    window.localStorage.setItem(storageKey, raw);
    solveHistoryCache = { storageKey, raw, value: history };
    emitStatisticsArchiveChange();
    return true;
  } catch {
    return false;
  }
}

export function loadDailyLevels(archiveId?: string): DailyLevelEntry[] {
  if (reader) return archiveView(archiveId)?.levels ?? [];
  if (typeof window === "undefined") return [];
  const storageKey = getArchiveScopedStorageKey(DAILY_LEVELS_KEY, archiveId);
  try {
    dailyLevelsCache = readCachedArray(storageKey, dailyLevelsCache, normalizeDailyLevelEntry);
    return dailyLevelsCache.value;
  } catch {
    return [];
  }
}

function normalizeDailyLevelSolve(value: unknown): DailyLevelSolve | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.ms !== "number" ||
    !Number.isFinite(candidate.ms) ||
    typeof candidate.ts !== "number"
  ) {
    return null;
  }
  return {
    ms: candidate.ms,
    ts: candidate.ts,
    source: candidate.source === "timer" ? "timer" : "smart-cube",
    ...(typeof candidate.moves === "number" ? { moves: candidate.moves } : {}),
  };
}

export function getDailyLevelExcludedSolveIndexes(solves: DailyLevelSolve[]) {
  let fastest = -1;
  let slowest = -1;
  let count = 0;
  for (let index = 0; index < solves.length; index++) {
    const { ms } = solves[index];
    if (!Number.isFinite(ms)) continue;
    // Ties exclude the earliest fastest solve and the latest slowest solve.
    if (fastest < 0 || ms < solves[fastest].ms) fastest = index;
    if (slowest < 0 || ms >= solves[slowest].ms) slowest = index;
    count++;
  }
  return new Set(count < 3 ? [] : [fastest, slowest]);
}

export function calculateDailyLevelAverage(solves: DailyLevelSolve[]) {
  const excluded = getDailyLevelExcludedSolveIndexes(solves);
  let total = 0;
  let count = 0;
  solves.forEach(({ ms }, index) => {
    if (excluded.has(index) || !Number.isFinite(ms)) return;
    total += ms;
    count++;
  });
  return count ? total / count : null;
}

export function normalizeDailyLevelEntry(value: unknown): DailyLevelEntry | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    typeof candidate.localDate !== "string" ||
    typeof candidate.completedAt !== "number" ||
    !Array.isArray(candidate.solves)
  ) {
    return null;
  }
  const solves = candidate.solves.map(normalizeDailyLevelSolve);
  if (solves.some((solve) => solve === null)) return null;
  const parsedSolves = solves as DailyLevelSolve[];
  const averageMs = calculateDailyLevelAverage(parsedSolves);
  const fallbackAverageMs = typeof candidate.averageMs === "number" ? candidate.averageMs : null;
  const normalizedAverageMs = averageMs ?? fallbackAverageMs;
  if (normalizedAverageMs == null) return null;
  return {
    id: candidate.id,
    localDate: candidate.localDate,
    completedAt: candidate.completedAt,
    averageMs: normalizedAverageMs,
    solves: parsedSolves,
  };
}

export function saveDailyLevels(levels: DailyLevelEntry[], archiveId?: string) {
  if (reader) throw new Error("Use the archive transaction");
  if (typeof window === "undefined") return;
  try {
    const storageKey = getArchiveScopedStorageKey(DAILY_LEVELS_KEY, archiveId);
    const normalized = levels.map(normalizeDailyLevelEntry).filter((entry): entry is DailyLevelEntry => entry !== null);
    const raw = JSON.stringify(normalized);
    window.localStorage.setItem(storageKey, raw);
    dailyLevelsCache = { storageKey, raw, value: normalized };
    emitStatisticsArchiveChange();
  } catch {
    // Local storage can be unavailable in private contexts; the in-memory state still works.
  }
}

export function normalizeDailyPracticeEntry(value: unknown): DailyPracticeEntry | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.localDate !== "string" ||
    typeof candidate.seconds !== "number" ||
    typeof candidate.updatedAt !== "number" ||
    !Number.isFinite(candidate.seconds) ||
    !Number.isFinite(candidate.updatedAt) ||
    candidate.seconds < 0
  ) {
    return null;
  }
  return {
    localDate: candidate.localDate,
    seconds: candidate.seconds,
    updatedAt: candidate.updatedAt,
  };
}

function normalizePendingPracticeSession(value: unknown): PendingPracticeSession | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.archiveId !== "string" ||
    typeof candidate.startAt !== "number" ||
    typeof candidate.lastMoveAt !== "number" ||
    candidate.archiveId.length === 0 ||
    !Number.isFinite(candidate.startAt) ||
    !Number.isFinite(candidate.lastMoveAt) ||
    candidate.lastMoveAt < candidate.startAt || !Number.isFinite(new Date(candidate.lastMoveAt).valueOf()) ||
    !Number.isFinite(new Date(candidate.startAt).valueOf())
  ) {
    return null;
  }
  return {
    archiveId: candidate.archiveId,
    startAt: candidate.startAt,
    lastMoveAt: candidate.lastMoveAt,
  };
}

export function loadDailyPracticeSeconds(archiveId?: string): DailyPracticeEntry[] {
  if (reader) return archiveView(archiveId)?.practice ?? [];
  if (typeof window === "undefined") return [];
  const storageKey = getArchiveScopedStorageKey(DAILY_PRACTICE_SECONDS_KEY, archiveId);
  try {
    dailyPracticeCache = readCachedArray(storageKey, dailyPracticeCache, normalizeDailyPracticeEntry);
    return dailyPracticeCache.value;
  } catch {
    return [];
  }
}

export function loadPendingPracticeSession() {
  if (typeof window === "undefined") return null;
  try {
    return normalizePendingPracticeSession(JSON.parse(window.localStorage.getItem(PRACTICE_PENDING_SESSION_KEY) || "null"));
  } catch {
    return null;
  }
}

export function savePendingPracticeSession(session: PendingPracticeSession) {
  if (typeof window === "undefined" || reader?.temporary) return;
  try {
    window.localStorage.setItem(PRACTICE_PENDING_SESSION_KEY, JSON.stringify(session));
  } catch {
    // localStorage can be unavailable in restricted browsing modes.
  }
}

export function clearPendingPracticeSession() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PRACTICE_PENDING_SESSION_KEY);
  } catch {
    // localStorage can be unavailable in restricted browsing modes.
  }
}

export function normalizeDailyPracticeEntries(entries: DailyPracticeEntry[]) {
  const byDate = new Map<string, DailyPracticeEntry>();
  entries.forEach((entry) => {
    const normalized = normalizeDailyPracticeEntry(entry);
    if (!normalized) return;
    const existing = byDate.get(normalized.localDate);
    if (!existing || normalized.updatedAt >= existing.updatedAt) {
      byDate.set(normalized.localDate, normalized);
    }
  });
  return Array.from(byDate.values()).sort((left, right) => left.localDate.localeCompare(right.localDate));
}

export function saveDailyPracticeSeconds(entries: DailyPracticeEntry[], archiveId?: string) {
  if (reader) throw new Error("Use the archive transaction");
  if (typeof window === "undefined") return;
  try {
    const storageKey = getArchiveScopedStorageKey(DAILY_PRACTICE_SECONDS_KEY, archiveId);
    const normalized = normalizeDailyPracticeEntries(entries);
    const raw = JSON.stringify(normalized);
    window.localStorage.setItem(storageKey, raw);
    dailyPracticeCache = { storageKey, raw, value: normalized };
    emitStatisticsArchiveChange();
  } catch {
    // Local storage can be unavailable in private contexts; the in-memory state still works.
  }
}

function nextLocalMidnightMs(timestamp: number) {
  const date = new Date(timestamp);
  date.setHours(24, 0, 0, 0);
  return date.getTime();
}

export function addPracticeDurationToEntries(entries: DailyPracticeEntry[], startMs: number, endMs: number, updatedAt = Date.now()) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return entries;
  // A corrupt duration must not tie up the main thread walking millions of midnights.
  if (endMs - startMs > 366 * 86_400_000) return entries;
  const additions = new Map<string, number>();
  let cursor = startMs;
  while (cursor < endMs) {
    const segmentEnd = Math.min(endMs, nextLocalMidnightMs(cursor));
    if (!(segmentEnd > cursor)) return entries;
    const seconds = (segmentEnd - cursor) / 1000;
    if (seconds > 0) {
      const localDate = getLocalDateKey(new Date(cursor));
      additions.set(localDate, (additions.get(localDate) ?? 0) + seconds);
    }
    cursor = segmentEnd;
  }
  if (additions.size === 0) return entries;

  const byDate = new Map(entries.map((entry) => [entry.localDate, entry]));
  additions.forEach((seconds, localDate) => {
    const existing = byDate.get(localDate);
    byDate.set(localDate, {
      localDate,
      seconds: Math.round(((existing?.seconds ?? 0) + seconds) * 1_000_000) / 1_000_000,
      updatedAt,
    });
  });
  return Array.from(byDate.values());
}

// Counts belong to the finish date. Split elapsed time across local midnight,
// preserving the same estimate for old archives with no measured durations.
export function updateSolveDays(days: SolveDays, entry: SolveHistoryEntry, delta: 1 | -1) {
  const { ts, ms } = entry;
  const date = new Date(ts);
  const endKey = getLocalDateKey(date);
  const duration = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const previous = Math.max(0, duration - (ts - date.setHours(0, 0, 0, 0)));
  function adjust(key: string, count: number, elapsed: number) {
    const day = days[key] ??= { count: 0, ms: 0 };
    day.count += delta * count;
    day.ms = Math.max(0, day.ms + delta * elapsed);
    if (!day.count && day.ms < 0.000001) delete days[key];
  }
  if (previous > 0) adjust(getLocalDateKey(new Date(ts - duration)), 0, previous);
  adjust(endKey, 1, duration - previous);
}

export function summarizePracticeTime(history: SolveHistoryEntry[], dailyPractice: DailyPracticeEntry[]) {
  const days: SolveDays = {};
  for (const entry of history) if (Number.isFinite(entry.ts)) updateSolveDays(days, entry, 1);
  return summarizePracticeDays(days, dailyPractice);
}

export function summarizePracticeDays(days: SolveDays, dailyPractice: DailyPracticeEntry[]) {
  const practiceSecondsByDate = new Map(dailyPractice.map(entry => [entry.localDate, entry.seconds]));
  const estimated = new Set<string>();
  for (const [key, { ms }] of Object.entries(days)) {
    if (ms <= 0) continue;
    const measured = practiceSecondsByDate.get(key);
    if (measured == null || ms > measured * 1000 + 1) {
      practiceSecondsByDate.set(key, ms / 1000);
      estimated.add(key);
    }
  }
  const totalPracticeSeconds = Array.from(practiceSecondsByDate.values()).reduce((a, b) => a + b, 0);
  return { practiceSecondsByDate, estimated, totalPracticeSeconds };
}

export function loadDailyPracticeSecondsWithPendingSession(archiveId = getActiveStatisticsArchiveId()) {
  const entries = loadDailyPracticeSeconds(archiveId);
  const pending = loadPendingPracticeSession();
  if (!pending || pending.archiveId !== archiveId) return entries;
  // A tab can publish the committed duration before its recovery key is cleared.
  const start = archiveView(archiveId)?.settled?.[pending.startAt] ?? pending.startAt;
  return addPracticeDurationToEntries(entries, start, pending.lastMoveAt);
}

export function addDailyPracticeDuration(startMs: number, endMs: number, archiveId?: string) {
  if (typeof window === "undefined") return [];
  const entries = loadDailyPracticeSeconds(archiveId);
  const next = addPracticeDurationToEntries(entries, startMs, endMs);
  if (next === entries) return [];
  saveDailyPracticeSeconds(next, archiveId);
  return next;
}
