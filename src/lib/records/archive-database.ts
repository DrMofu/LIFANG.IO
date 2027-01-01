import { isTurnRecognitionResult } from "@/lib/training/turn-recognition-history";
import {
  ACTIVE_STATISTICS_ARCHIVE_KEY, ARCHIVE_DB_MARKER, ARCHIVE_SCOPED_STORAGE_KEYS, CUBE_HISTORY_KEY, DAILY_LEVELS_KEY,
  DAILY_PRACTICE_SECONDS_KEY, DEVICE_RECOGNITION_KEY, DEFAULT_STATISTICS_ARCHIVE_ID, STATISTICS_ARCHIVES_KEY,
  TRAINING_PREFERENCES, addPracticeDurationToEntries, getArchiveScopedStorageKey, isDatabaseField,
  isStatisticsArchive, loadPendingPracticeSession, normalizeDailyLevelEntry,
  normalizeDailyPracticeEntry, normalizeStatisticsArchives, type DailyLevelEntry, type DailyPracticeEntry,
  updateSolveDays, type SolveDays, type SolveHistoryEntry, type StatisticsArchive,
} from "@/lib/records/solve-history";

export const DB_NAME = "lifang";
const STORES = ["meta", "archives", "solveBlocks", "fields"];
export const BLOCK_SIZE = 100;
const RECORD_KEYS = [CUBE_HISTORY_KEY, DAILY_LEVELS_KEY, DAILY_PRACTICE_SECONDS_KEY];
export const isRecordKey = (key: string) => RECORD_KEYS.some(base => key === base || key.startsWith(base + ":"));
export const isLegacyKey = (key: string) => isRecordKey(key) || isDatabaseField(key);
export const range = (id: string) => IDBKeyRange.bound([id], [id, []]);
export type CatalogRow = {
  archive: StatisticsArchive;
  revision: number;
  generation: string;
  next: number;
  count: number;
  days: SolveDays;
  timeZone: string;
  best: number | null;
  levels: DailyLevelEntry[];
  practice: DailyPracticeEntry[];
  settled?: Record<string, number>;
};
type SolveRow = { archiveId: string; position: number; entry: SolveHistoryEntry };
export type SolveBlock = {
  archiveId: string;
  block: number;
  rows: SolveRow[];
  best?: number;
  tests: [string, string][];
  cfop?: number;
};
export type Legacy = Record<string, string>;

export function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Only await IDB requests inside a transaction. A successful request can still
// be followed by a quota abort, so don't publish until the transaction completes.
export async function transact<T>(db: IDBDatabase, mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>) {
  const tx = db.transaction(STORES, mode, { durability: mode === "readwrite" ? "strict" : "default" });
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Archive transaction aborted"));
  });
  try {
    const result = await work(tx);
    await done;
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* already aborted */ }
    await done.catch(() => undefined);
    throw error;
  }
}

export function openDatabase(onClose: (db: IDBDatabase) => void) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open(DB_NAME, 2);
    let blocked = false;
    // An open request can hang without firing onblocked. Give opening a much
    // shorter deadline than a legitimate large migration.
    const stop = () => {
      blocked = true;
      window.clearTimeout(timer);
      reject(new Error("Archive connection unavailable"));
    };
    const timer = window.setTimeout(stop, 1500);
    opening.onblocked = stop;
    opening.onupgradeneeded = event => {
      // Only initialize new databases. Leave any unsupported schema untouched.
      if (blocked || event.oldVersion !== 0) {
        opening.transaction!.abort();
        return;
      }
      const db = opening.result;
      db.createObjectStore("meta");
      db.createObjectStore("archives", { keyPath: "archive.id" });
      db.createObjectStore("fields");
      const blocks = db.createObjectStore("solveBlocks", { keyPath: ["archiveId", "block"] });
      blocks.createIndex("best", ["archiveId", "best"]);
      blocks.createIndex("test", "tests", { multiEntry: true });
      blocks.createIndex("cfop", ["archiveId", "cfop"]);
    };
    opening.onerror = () => { window.clearTimeout(timer); reject(opening.error); };
    opening.onsuccess = () => {
      window.clearTimeout(timer);
      const db = opening.result;
      if (blocked) return db.close();
      db.onclose = () => onClose(db);
      db.onversionchange = () => { db.close(); onClose(db); };
      resolve(db);
    };
  });
}

function check(condition: unknown, key: string): asserts condition {
  if (!condition) throw new Error("Archive verification failed: " + key);
}

export function readLegacy(includeDirectory = true) {
  const snapshot: Legacy = {};
  for (const key of Object.keys(localStorage).sort()) {
    if (!isLegacyKey(key) && !(includeDirectory && key === STATISTICS_ARCHIVES_KEY)) continue;
    const value = localStorage.getItem(key);
    check(value !== null, key);
    snapshot[key] = value;
  }
  return snapshot;
}

// Only the automatic upgrade can skip damaged input. An explicit replacement
// must still fail as a whole, before overwriting a good archive.
function readArray<T>(raw: string | undefined, key: string, valid: (entry: T) => unknown, skipped?: () => void): T[] {
  const parsed: unknown = parseLegacy(raw ?? "[]");
  if (!Array.isArray(parsed)) {
    check(skipped, key);
    skipped();
    return [];
  }
  if (parsed.every(valid)) return parsed;
  check(skipped, key);
  skipped();
  return parsed.filter(valid);
}

function parseLegacy(raw: string): unknown {
  try { return JSON.parse(raw); }
  catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

function legacyArchives(snapshot: Legacy, skipped: () => void) {
  const directory = readArray<StatisticsArchive>(snapshot[STATISTICS_ARCHIVES_KEY], STATISTICS_ARCHIVES_KEY, isStatisticsArchive, skipped);
  const ids = new Set(directory.map(item => item.id));
  if (ids.size !== directory.length) skipped();
  ids.add(DEFAULT_STATISTICS_ARCHIVE_ID);
  // A full localStorage may have lost the directory write but kept data.
  const hasDirectory = directory.length > 0;
  function recover(id: string | null) {
    if (!id || ids.has(id)) return;
    ids.add(id);
    directory.push({ id, name: id, createdAt: 0 });
  }
  for (const key of new Set([...Object.keys(localStorage), ...Object.keys(snapshot)])) {
    const base = ARCHIVE_SCOPED_STORAGE_KEYS.find(name => key.startsWith(name + ":"));
    if (!base) continue;
    if (hasDirectory && TRAINING_PREFERENCES.includes(base)) continue;
    const id = key.slice(base.length + 1);
    // Unused preference keys stay in localStorage. Only data we will actually
    // remove must resolve unambiguously to a database row.
    if (isLegacyKey(key) && (!id || id === DEFAULT_STATISTICS_ARCHIVE_ID)) skipped();
    recover(id);
  }
  recover(localStorage.getItem(ACTIVE_STATISTICS_ARCHIVE_KEY));
  const pending = loadPendingPracticeSession();
  if (pending && pending.lastMoveAt > pending.startAt) recover(pending.archiveId);
  return normalizeStatisticsArchives(directory);
}

export function validSolve(entry: SolveHistoryEntry) {
  return !!entry && Number.isFinite(entry.ms) && Number.isFinite(entry.ts) &&
    Number.isFinite(new Date(entry.ts).valueOf());
}

export function compactSolve(entry: SolveHistoryEntry) {
  check(validSolve(entry), CUBE_HISTORY_KEY);
  // Preserve partial metrics, unknown fields and even legacy scrambles.
  const stored = { ...entry };
  for (const key of ["cfop", "cfopMoves", "cfopF2l", "cfopF2lMoves"] as const) {
    const metrics = stored[key];
    if (metrics && Object.values(metrics).every(value => value === "—")) delete stored[key];
  }
  return stored;
}

// randomUUID is unavailable when developing on a phone over LAN HTTP.
export function archiveToken() {
  return crypto.getRandomValues(new Uint32Array(4)).join("-");
}

export function newCatalogRow(archive: StatisticsArchive): CatalogRow {
  return { archive, revision: 0, generation: archiveToken(), next: 0, count: 0, levels: [], practice: [],
    best: null, days: {}, timeZone: localZone() };
}

function localZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function hasCfop(entry: SolveHistoryEntry) {
  const phases = entry.cfop;
  return !!phases && [phases.cross, phases.f2l, phases.oll, phases.pll].some(
    value => typeof value === "number" && value >= 0 && Number.isFinite(value),
  );
}

// Each row keeps its original position, even after deleting a neighbour.
// The indexes refer to blocks, never to an array offset within a block.
export function makeBlock(archiveId: string, block: number, rows: SolveRow[]): SolveBlock {
  check(rows.length > 0 && rows.length <= BLOCK_SIZE, archiveId);
  const result: SolveBlock = { archiveId, block, rows, tests: [] };
  const tests = new Set<string>();
  for (const { entry } of rows) {
    if (entry.ms > 0 && (result.best === undefined || result.best > entry.ms)) result.best = entry.ms;
    if (entry.dailyTest?.id) tests.add(entry.dailyTest.id);
    if (hasCfop(entry)) result.cfop = block;
  }
  result.tests = Array.from(tests, id => [archiveId, id]);
  return result;
}

export async function prependSolve(store: IDBObjectStore, row: CatalogRow, entry: SolveHistoryEntry) {
  const id = row.archive.id;
  const [head]: SolveBlock[] = await request(store.getAll(range(id), 1));
  if (!!head !== (row.count > 0) || (head && (!validBlock(head, id) || head.rows.length > row.count ||
    head.rows[0].position < row.next))) throw new DamagedHistory(id);
  const solve = { archiveId: id, position: --row.next, entry };
  if (head && head.rows.length < BLOCK_SIZE) store.put(makeBlock(id, head.block, [solve, ...head.rows]));
  else store.add(makeBlock(id, head ? head.block - 1 : 0, [solve]));
  updateSolveDays(row.days, entry, 1);
  if (entry.ms > 0 && (row.best === null || entry.ms < row.best)) row.best = entry.ms;
  row.count++;
}

export async function bestTime(store: IDBObjectStore, id: string) {
  const first = await request(store.index("best").openKeyCursor(range(id)));
  return first ? (first.key as [string, number])[1] : null;
}

async function writeVerifiedBlocks(tx: IDBTransaction, row: CatalogRow, history: SolveHistoryEntry[], blockSizes?: number[]) {
  const id = row.archive.id;
  if (blockSizes) {
    check(blockSizes.every(n => Number.isInteger(n) && n > 0 && n <= BLOCK_SIZE) &&
      blockSizes.reduce((sum, n) => sum + n, 0) === history.length, id);
  }
  const store = tx.objectStore("solveBlocks");
  store.delete(range(id));
  row.days = {};
  row.timeZone = localZone();
  // Align the partial block with the newest end, where future appends go.
  const count = blockSizes?.length ?? Math.ceil(history.length / BLOCK_SIZE);
  let written = 0;
  for (let start = 0; start < count; start += 20) {
    const until = Math.min(start + 20, count);
    const expected: SolveBlock[] = [];
    for (let block = start; block < until; block++) {
      const end = blockSizes ? written + blockSizes[block] : history.length - (count - 1 - block) * BLOCK_SIZE;
      const chunk: SolveRow[] = [];
      for (; written < end; written++) {
        const entry = history[written];
        updateSolveDays(row.days, entry, 1);
        chunk.push({ archiveId: id, position: written, entry });
      }
      const value = makeBlock(id, block, chunk);
      expected.push(value);
      store.add(value);
    }
    const bounds = IDBKeyRange.bound([id, start], [id, start + expected.length - 1]);
    check(JSON.stringify(await request(store.getAll(bounds))) === JSON.stringify(expected), id);
  }
  check(written === row.count && await request(store.count(range(id))) === count, id);
  row.best = await bestTime(store, id);
  const catalog = tx.objectStore("archives");
  catalog.put(row);
  check(JSON.stringify(await request(catalog.get(id))) === JSON.stringify(row), id);
}

export class DamagedHistory extends Error {
  constructor(readonly id: string) { super("Incomplete archive history"); }
}

export function validBlock(block: SolveBlock, id: string) {
  return block?.archiveId === id && Number.isSafeInteger(block.block) && Array.isArray(block.rows) &&
    block.rows.length > 0 && block.rows.length <= BLOCK_SIZE &&
    block.rows.every((solve, index, rows) => solve?.archiveId === id && Number.isSafeInteger(solve.position) &&
      (!index || solve.position > rows[index - 1].position) && validSolve(solve.entry));
}

function preserve(tx: IDBTransaction, id: string, raw: unknown) {
  const meta = tx.objectStore("meta");
  meta.put(raw, ["damaged", id, archiveToken()]);
  meta.put(true, "skipped");
}

function validSummary(row: CatalogRow) {
  if (!Number.isSafeInteger(row.count) || row.count < 0 || !Number.isSafeInteger(row.next) || row.next > 0 ||
    !(row.best === null || (Number.isFinite(row.best) && row.best > 0)) ||
    !row.days || typeof row.days !== "object" || Array.isArray(row.days)) return false;
  let count = 0;
  for (const day of Object.values(row.days)) {
    if (!day || !Number.isSafeInteger(day.count) || day.count < 0 || !Number.isFinite(day.ms)) return false;
    count += day.count;
  }
  return count === row.count;
}

// Only a damaged archive or a timezone change warrants reading all its blocks.
// Never substitute old data for a later edit, deletion or explicit replacement.
async function rebuildHistory(tx: IDBTransaction, row: CatalogRow, damaged: boolean) {
  const id = row.archive.id;
  const store = tx.objectStore("solveBlocks");
  const days: SolveDays = {};
  let seen = 0;
  let next = Number.isSafeInteger(row.next) ? Math.min(row.next, 0) : 0;
  let best: number | null = null;
  let bounds = range(id);
  let last = -Infinity;
  for (;;) {
    const blocks: SolveBlock[] = await request(store.getAll(bounds, 40));
    if (!blocks.length) break;
    for (const block of blocks) {
      if (!validBlock(block, id) || block.rows[0].position <= last) {
        preserve(tx, id, block);
        damaged = true;
        const valid = Array.isArray(block.rows) ? block.rows.filter(solve => validSolve(solve?.entry)) : [];
        if (!valid.length) {
          store.delete([id, block.block]);
          continue;
        }
        // Keep all readable entries. If their order keys are unusable the
        // archive needs a fresh set of positions rather than dropping solves.
        if (valid.length > BLOCK_SIZE || !Number.isSafeInteger(block.block) ||
          valid.some((solve, i) => !Number.isSafeInteger(solve.position) ||
            solve.position <= (i ? valid[i - 1].position : last))) {
          const all: SolveBlock[] = await request(store.getAll(range(id)));
          const entries = all.flatMap(item => Array.isArray(item.rows)
            ? item.rows.filter(solve => validSolve(solve?.entry)).map(solve => solve.entry) : []);
          preserve(tx, id, all);
          row.count = entries.length;
          row.next = 0;
          row.generation = archiveToken();
          row.revision++;
          return writeVerifiedBlocks(tx, row, entries);
        }
        block.rows = valid.map(solve => ({ ...solve, archiveId: id }));
        store.put(makeBlock(id, block.block, block.rows));
      }
      for (const { position, entry } of block.rows) {
        last = position;
        next = Math.min(next, position);
        if (entry.ms > 0 && (best === null || entry.ms < best)) best = entry.ms;
        updateSolveDays(days, entry, 1);
        seen++;
      }
    }
    if (blocks.length < 40) break;
    bounds = IDBKeyRange.bound([id, blocks[blocks.length - 1].block], [id, []], true);
  }
  if (damaged || seen !== row.count) {
    preserve(tx, id, row);
    if (seen < row.count) {
      const original: Legacy | undefined = await request(tx.objectStore("meta").get("legacy"));
      const raw = original?.[getArchiveScopedStorageKey(CUBE_HISTORY_KEY, id)];
      const history = readArray(raw, id, validSolve, () => {});
      // If the original count plus all prepends still matches the catalog,
      // no deletion has taken place. Never guess about missing new solves.
      if (history.length && history.length - row.next === row.count) {
        const surviving: SolveBlock[] = await request(store.getAll(range(id)));
        const recent = surviving.flatMap(block => block.rows.filter(solve => solve.position < 0));
        if (recent.length === -row.next && surviving.every(block => block.rows.every(solve =>
          solve.position < 0 || JSON.stringify(history[solve.position]) === JSON.stringify(solve.entry)))) {
          row.revision++;
          row.next = 0;
          if (recent.length) row.generation = archiveToken();
          return writeVerifiedBlocks(tx, row, [...recent.map(solve => solve.entry), ...history]);
        }
      }
    }
  }
  Object.assign(row, { days, next, best, count: seen, timeZone: localZone(), revision: row.revision + 1 });
  tx.objectStore("archives").put(row);
}

export async function repairHistory(db: IDBDatabase, id: string) {
  await transact(db, "readwrite", async tx => {
    const row: CatalogRow | undefined = await request(tx.objectStore("archives").get(id));
    if (row) await rebuildHistory(tx, row, true);
  });
}

export async function checkCatalog(tx: IDBTransaction) {
  const catalog = tx.objectStore("archives");
  const rows: CatalogRow[] = await request(catalog.getAll());
  if (!rows.some(row => row.archive.id === DEFAULT_STATISTICS_ARCHIVE_ID)) {
    const [archive] = normalizeStatisticsArchives([]);
    const row = newCatalogRow(archive);
    row.revision++;
    await rebuildHistory(tx, row, true);
  }
  const zone = localZone();
  for (const row of rows) {
    const id = row.archive.id;
    const levels = Array.isArray(row.levels) ? row.levels.filter(normalizeDailyLevelEntry) : [];
    const practice = Array.isArray(row.practice) ? row.practice.filter(normalizeDailyPracticeEntry) : [];
    const damaged = !validSummary(row);
    const changed = !isStatisticsArchive(row.archive) || !row.generation || !Number.isSafeInteger(row.revision) ||
      !Array.isArray(row.levels) || !Array.isArray(row.practice) ||
      levels.length !== row.levels.length || practice.length !== row.practice.length;
    if (changed) {
      preserve(tx, id, row);
      if (!isStatisticsArchive(row.archive)) row.archive = { id, name: id, createdAt: 0 };
      if (!row.generation) row.generation = archiveToken();
      if (!Number.isSafeInteger(row.revision)) row.revision = 1;
      row.levels = levels;
      row.practice = practice;
    }
    if (damaged || row.timeZone !== zone) await rebuildHistory(tx, row, damaged);
    else if (changed) {
      row.revision++;
      catalog.put(row);
    }
  }
}

export async function replaceRecords(tx: IDBTransaction, row: CatalogRow, values: Legacy, skipped?: () => void, blockSizes?: number[]) {
  const id = row.archive.id;
  const read = <T>(key: string, valid: (entry: T) => unknown) =>
    readArray(values[getArchiveScopedStorageKey(key, id)], key, valid, skipped);
  const history = read(CUBE_HISTORY_KEY, validSolve);
  row.levels = read<DailyLevelEntry>(DAILY_LEVELS_KEY, normalizeDailyLevelEntry);
  row.practice = read<DailyPracticeEntry>(DAILY_PRACTICE_SECONDS_KEY, normalizeDailyPracticeEntry);
  row.count = history.length;
  // Keep the exact stored values, including fields older clients no longer display.
  await writeVerifiedBlocks(tx, row, history, blockSizes);
}

function validField(key: string, value: string) {
  const parsed = parseLegacy(value);
  if (key === DEVICE_RECOGNITION_KEY || key.split(":")[0] === "formula-favs") return Array.isArray(parsed);
  return typeof parsed === "object" && parsed !== null;
}

// A tab running the published timer can still finish solves after the original
// localStorage keys were retired. Only accept a strictly newer, disjoint batch.
// A timer's daily totals must describe exactly this batch, never a prior total.
async function importLateSolves(tx: IDBTransaction, id: string, values: Legacy, migratedAt: number) {
  const catalog = tx.objectStore("archives");
  const store = tx.objectStore("solveBlocks");
  const row: CatalogRow = await request(catalog.get(id));
  const key = (name: string) => getArchiveScopedStorageKey(name, id);
  const history: SolveHistoryEntry[] = JSON.parse(values[key(CUBE_HISTORY_KEY)] ?? "[]");
  const practice: DailyPracticeEntry[] = JSON.parse(values[key(DAILY_PRACTICE_SECONDS_KEY)] ?? "[]");
  check(row && Number.isFinite(migratedAt) && Array.isArray(history) && history.length &&
    Array.isArray(practice) && practice.every(normalizeDailyPracticeEntry), id);
  const [head]: SolveBlock[] = await request(store.getAll(range(id), 1));
  let latest = Math.max(migratedAt, head?.rows[0].entry.ts ?? 0);
  let measured: DailyPracticeEntry[] = [];
  const chronological = history.slice().reverse();
  for (const entry of chronological) {
    check(validSolve(entry), CUBE_HISTORY_KEY);
    check(entry.ts > latest && entry.ts <= Date.now() && entry.ms > 0 && !entry.dailyTest &&
      (entry.source === "timer" || entry.source === "smart-cube"), id);
    latest = entry.ts;
    if (entry.source === "timer") {
      // Reject implausible input before walking an unbounded number of midnights.
      check(entry.ms <= (practice.length + 1) * 86_400_000, id);
      measured = addPracticeDurationToEntries(measured, entry.ts - entry.ms, entry.ts);
    }
  }
  check(measured.length === practice.length, id);
  for (const day of measured) {
    const saved = practice.find(item => item.localDate === day.localDate);
    check(saved && saved.seconds === day.seconds && saved.updatedAt > migratedAt, id);
    const prior = row.practice.find(item => item.localDate === day.localDate);
    if (!prior) row.practice.push(saved);
    else {
      prior.seconds = Math.round((prior.seconds + saved.seconds) * 1_000_000) / 1_000_000;
      prior.updatedAt = Math.max(prior.updatedAt, saved.updatedAt);
    }
  }
  for (const entry of chronological) await prependSolve(store, row, entry);
  const blocks: SolveBlock[] = await request(store.getAll(range(id), Math.ceil(history.length / BLOCK_SIZE) + 1));
  const added = blocks.flatMap(block => block.rows).slice(0, history.length).map(solve => solve.entry);
  check(JSON.stringify(added) === JSON.stringify(history), id);
  row.revision++;
  catalog.put(row);
  check(JSON.stringify(await request(catalog.get(id))) === JSON.stringify(row), id);
}

// Handle fields added to migration later and exact replays without ever replacing
// a live archive. The original raw snapshot remains available for recovery.
async function supplementLegacy(tx: IDBTransaction, snapshot: Legacy, migratedAt: number) {
  const meta = tx.objectStore("meta");
  const fields = tx.objectStore("fields");
  const backup: Legacy = await request(meta.get("legacy"));
  check(backup && typeof backup === "object" && !Array.isArray(backup), "Missing migration backup");
  let changedBackup = false;
  const records = new Set<string>();
  for (const [key, value] of Object.entries(snapshot)) {
    if (backup[key] === value) continue;
    const separator = key.indexOf(":");
    const id = separator === -1 ? DEFAULT_STATISTICS_ARCHIVE_ID : key.slice(separator + 1);
    if (separator !== -1) {
      check(id && id !== DEFAULT_STATISTICS_ARCHIVE_ID && await request(tx.objectStore("archives").getKey(id)), key);
    } else if (key !== DEVICE_RECOGNITION_KEY) {
      // An old tab falls back to unscoped keys if it cannot find the active
      // archive in its own directory. Never guess where that data belongs.
      const active = localStorage.getItem(ACTIVE_STATISTICS_ARCHIVE_KEY);
      if (active && active !== DEFAULT_STATISTICS_ARCHIVE_ID) {
        const directory: unknown = JSON.parse(localStorage.getItem(STATISTICS_ARCHIVES_KEY) ?? "[]");
        check(Array.isArray(directory) && directory.some(item => isStatisticsArchive(item) && item.id === active), key);
      }
    }
    if (isRecordKey(key) && !key.startsWith(DAILY_LEVELS_KEY)) {
      records.add(id);
      continue;
    }
    check(isDatabaseField(key), "Conflicting legacy data: " + key);
    check(validField(key, value), key);
    const live: string | undefined = await request(fields.get(key));
    if (live === undefined) {
      check(!(key in backup), key);
      fields.add(value, key);
    } else if (live !== value) {
      check(key === DEVICE_RECOGNITION_KEY && Number.isFinite(migratedAt), "Conflicting legacy field: " + key);
      const incoming = JSON.parse(value);
      const current = JSON.parse(live);
      const ids = new Set(current.map((result: { id: string }) => result.id));
      for (const result of incoming) {
        check(isTurnRecognitionResult(result) && Date.parse(result.endedAt) > migratedAt &&
          Date.parse(result.endedAt) <= Date.now() && !ids.has(result.id), key);
        ids.add(result.id);
      }
      check(incoming.length, key);
      const merged = JSON.stringify([...incoming, ...current]);
      fields.put(merged, key);
      check(await request(fields.get(key)) === merged, key);
      continue;
    }
    check(await request(fields.get(key)) === value, key);
    if (!(key in backup)) {
      backup[key] = value;
      changedBackup = true;
    }
  }
  for (const id of records) await importLateSolves(tx, id, snapshot, migratedAt);
  check(JSON.stringify(readLegacy(false)) === JSON.stringify(snapshot), "Legacy data changed");
  if (changedBackup) meta.put(backup, "legacy");
  // Commit the exact inputs alongside the changes. If cleanup is interrupted,
  // resume removing only those inputs without adding time or solves twice.
  meta.put(snapshot, "cleanup");
  return backup;
}

function markMigrated() {
  if (localStorage.getItem(ARCHIVE_DB_MARKER)) return;
  try {
    localStorage.setItem(ARCHIVE_DB_MARKER, "1");
  } catch (error) {
    // The committed database is authoritative. Retry this small startup hint
    // next visit if unrelated local preferences consumed the entire quota.
    if (!(error instanceof DOMException && error.name === "QuotaExceededError")) throw error;
  }
}

export async function migrate(db: IDBDatabase): Promise<void> {
  // The same readwrite scope serializes first loads, even without Web Locks.
  const cleanup = await transact(db, "readwrite", async tx => {
    const meta = tx.objectStore("meta");
    const ready = await request(meta.get("ready"));
    if (ready) {
      await checkCatalog(tx);
      const pending = await request(meta.get("cleanup"));
      if (pending) {
        const backup: Legacy = await request(meta.get("legacy"));
        return { backup, snapshot: pending === true ? backup : pending as Legacy, initial: pending === true };
      }
      const snapshot = readLegacy(false);
      if (!Object.keys(snapshot).length) return null;
      return { backup: await supplementLegacy(tx, snapshot, ready), snapshot, initial: false };
    }
    // The local hint can outlive a deleted database. Only initialize a
    // genuinely empty schema, never replace an interrupted or unknown one.
    for (const name of STORES) check(await request(tx.objectStore(name).count()) === 0, "Unexpected " + name);
    const snapshot = readLegacy();
    let skipped = !!localStorage.getItem(ARCHIVE_DB_MARKER);
    const noteSkipped = () => { skipped = true; };
    const archives = legacyArchives(snapshot, noteSkipped);
    for (const archive of archives) await replaceRecords(tx, newCatalogRow(archive), snapshot, noteSkipped);
    const fields = tx.objectStore("fields");
    for (const [key, value] of Object.entries(snapshot)) {
      if (!isDatabaseField(key)) continue;
      if (!validField(key, value)) { noteSkipped(); continue; }
      fields.add(value, key);
      check(await request(fields.get(key)) === value, key);
    }
    check(JSON.stringify(readLegacy()) === JSON.stringify(snapshot), "Legacy data changed");
    meta.add(snapshot, "legacy");
    if (skipped) meta.put(true, "skipped");
    meta.add(true, "cleanup");
    meta.add(Date.now(), "ready");
    return { backup: snapshot, snapshot, initial: true };
  });
  if (!cleanup) return markMigrated();
  // Check the durable copy before touching localStorage.
  const { backup, snapshot, initial } = cleanup;
  await transact(db, "readonly", async tx => {
    const copy = await request(tx.objectStore("meta").get("legacy"));
    check(JSON.stringify(copy) === JSON.stringify(backup), "Migration backup");
    if (!initial) {
      const receipt = await request(tx.objectStore("meta").get("cleanup"));
      check(JSON.stringify(receipt) === JSON.stringify(snapshot) ||
        (receipt === undefined && Object.keys(snapshot).every(key => localStorage.getItem(key) === null)), "Migration receipt");
      return;
    }
    const fields = tx.objectStore("fields");
    for (const [key, raw] of Object.entries(snapshot)) {
      if (isDatabaseField(key) && validField(key, raw)) check(await request(fields.get(key)) === raw, key);
    }
  });
  for (const [key, raw] of Object.entries(snapshot)) {
    // The published app uses this small directory to resolve its active id.
    // Removing it redirects still-open tabs to the default archive.
    if (key === STATISTICS_ARCHIVES_KEY) continue;
    const current = localStorage.getItem(key);
    check(current === null || current === raw, key);
    if (current === raw) localStorage.removeItem(key);
  }
  markMigrated();
  await transact(db, "readwrite", tx => request(tx.objectStore("meta").delete("cleanup")));
  // A crash during an earlier build's cleanup can also leave newly supported fields.
  if (initial && Object.keys(localStorage).some(isLegacyKey)) return migrate(db);
  check(!Object.keys(localStorage).some(isLegacyKey), "Legacy data changed");
}
