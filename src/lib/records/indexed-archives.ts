import {
  ACTIVE_STATISTICS_ARCHIVE_KEY, ARCHIVE_DB_MARKER, CUBE_HISTORY_KEY, DEVICE_RECOGNITION_KEY, DEFAULT_STATISTICS_ARCHIVE_ID, PRACTICE_PENDING_SESSION_KEY, STATISTICS_ARCHIVES_KEY,
  addPracticeDurationToEntries, updateSolveDays, getActiveStatisticsArchiveId, getArchiveScopedStorageKey, installArchiveReader,
  emitStatisticsArchiveChange, loadStatisticsArchives, loadSolveHistory, loadDailyLevels, loadDailyPracticeSeconds,
  isDatabaseField, normalizeDailyLevelEntry, normalizeDailyPracticeEntry, normalizeSolveHistoryEntry, normalizeStatisticsArchives,
  type ArchiveView, type DailyLevelEntry, type PendingPracticeSession, type SolveHistoryEntry,
} from "@/lib/records/solve-history";
import {
  archiveToken, bestTime, BLOCK_SIZE, hasCfop, makeBlock, prependSolve, compactSolve, isLegacyKey, isRecordKey, migrate, newCatalogRow, openDatabase, range, readLegacy,
  checkCatalog, DamagedHistory, repairHistory, validBlock, validSolve, replaceRecords, request, transact, type CatalogRow, type Legacy, type SolveBlock,
} from "@/lib/records/archive-database";

import { acknowledge, flushInFlight, writeId, readPending, stageWrite, type PendingField, type PendingSolve, type PendingWrite } from "@/lib/records/solve-journal";

const PAGE = BLOCK_SIZE;
const STARTUP_TIMEOUT_MS = 8000;
let database: IDBDatabase | undefined;
let channel: BroadcastChannel | undefined;
let opening: Promise<void> | undefined;
let queue = Promise.resolve();
let status: "loading" | "ready" | "temporary" = "loading";
let skipped = false;
let recentReaders = 0;
const listeners = new Set<() => void>();
const summary = new Map<string, CatalogRow>();
const views = new Map<string, ArchiveView>();
const fields = new Map<string, string>();
const positions = new WeakMap<SolveHistoryEntry, { generation: string; block: number; position: number }>();
const limits = new Map<string, number>();
const pendingFields = new Map<string, string>();
const edits = new Map<string, PendingField>();
const unsaved = new Map<string, PendingSolve>();
const unconfirmed = new Set<string>();
let backupAvailable = false;
let retryTimer: number | undefined;
let attempts = 0;
let reconnecting = false;
let persistenceRequested = false;
function requestPersistence() {
  try {
    if (persistenceRequested || !navigator.storage?.persist) return;
    persistenceRequested = true;
    void navigator.storage.persist().catch(() => false);
  } catch { /* An optional permission cannot invalidate a committed write. */ }
}

export function subscribeDatabase(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const databaseStatus = () => status;
export const archiveIssue = () => status === "temporary"
  ? (backupAvailable && !unconfirmed.size ? "backup" : "temporary") : skipped ? "skipped" : null;
export const hasDatabase = () => !!database;
export const recentReady = () => {
  const view = views.get(getActiveStatisticsArchiveId());
  return !!view && view.history.length >= Math.min(view.count, PAGE);
};
function signal() { listeners.forEach(listener => listener()); }
function scheduleRecovery() {
  if (retryTimer !== undefined || reconnecting) return;
  const delay = [2000, 5000, 15000, 30000][attempts++] ?? 60000;
  retryTimer = window.setTimeout(() => { retryTimer = undefined; recover(); }, delay);
}

function enterTemporaryMode(error: unknown) {
  scheduleRecovery();
  if (status === "temporary") return;
  console.warn("LiFang using backup storage", error);
  status = "temporary";
  const directory = [...loadStatisticsArchives()];
  let active = getActiveStatisticsArchiveId();
  try { active = localStorage.getItem(ACTIVE_STATISTICS_ARCHIVE_KEY) || active; } catch { /* use the visible archive */ }
  if (!directory.some(item => item.id === active)) directory.push({ id: active, name: active, createdAt: 0 });
  let legacy = false;
  try {
    legacy = !views.size && !localStorage.getItem(ARCHIVE_DB_MARKER);
    if (legacy) for (const [key, value] of Object.entries(readLegacy(false))) {
      if (isDatabaseField(key)) fields.set(key, value);
    }
  } catch { /* Browser storage may be entirely disabled. */ }
  for (const archive of directory) {
    if (views.has(archive.id)) continue;
    const history = legacy ? loadSolveHistory(archive.id).filter(validSolve) : [];
    const days: ArchiveView["days"] = {};
    let best: number | null = null;
    for (const entry of history) {
      updateSolveDays(days, entry, 1);
      if (entry.ms > 0 && (best === null || entry.ms < best)) best = entry.ms;
    }
    views.set(archive.id, { archive, history, count: history.length, best, days,
      levels: legacy ? loadDailyLevels(archive.id) : [], practice: legacy ? loadDailyPracticeSeconds(archive.id) : [] });
  }
  installArchiveReader({ directory, views, fields, setField, settle, temporary: true });
  signal();
}

function enqueue<T>(run: () => Promise<T>) {
  const result = queue.then(run);
  queue = result.then(() => undefined, () => undefined);
  return result;
}

function serial<T>(run: (db: IDBDatabase) => Promise<T>) {
  return enqueue(() => {
    if (!database || status === "temporary") throw new Error("Archive unavailable");
    return run(database);
  });
}

// Bounded getAll calls amortize IndexedDB IPC. A page can straddle
// blocks after deletion, so resume at the last row's stable position.
async function readRows(tx: IDBTransaction, row: CatalogRow, limit: number, cached?: ArchiveView, raw = false, signal?: AbortSignal, blockSizes?: number[]) {
  const id = row.archive.id;
  const history = cached?.history.slice(0, limit) ?? [];
  const target = Math.min(limit, row.count);
  const cursor = history.length ? positions.get(history[history.length - 1]) : undefined;
  let lower = cursor ? [id, cursor.block] : [id];
  let exclusive = false;
  const store = tx.objectStore("solveBlocks");
  while (history.length < target) {
    signal?.throwIfAborted();
    const bounds = IDBKeyRange.bound(lower, [id, []], exclusive, true);
    const batch = Math.min(40, Math.ceil((target - history.length) / BLOCK_SIZE));
    const blocks: SolveBlock[] = await request(store.getAll(bounds, batch));
    if (!blocks.length) throw new DamagedHistory(id);
    for (const block of blocks) {
      if (!validBlock(block, id)) throw new DamagedHistory(id);
      blockSizes?.push(block.rows.length);
      for (const solve of block.rows) {
        if (cursor && solve.position <= cursor.position) continue;
        if (history.length === target) break;
        if (raw) history.push(solve.entry);
        else {
          const entry = normalizeSolveHistoryEntry(solve.entry);
          positions.set(entry, { generation: row.generation, block: block.block, position: solve.position });
          history.push(entry);
        }
      }
    }
    lower = [id, blocks[blocks.length - 1].block];
    exclusive = true;
  }
  return history;
}

async function loadView(tx: IDBTransaction, row: CatalogRow, limit: number, cached?: ArchiveView): Promise<ArchiveView> {
  const history = await readRows(tx, row, limit, cached);
  const levels = Array.isArray(row.levels) ? row.levels.map(normalizeDailyLevelEntry).filter(level => level !== null) : [];
  const practice = Array.isArray(row.practice) ? row.practice.filter(normalizeDailyPracticeEntry) : [];
  return { archive: row.archive, levels, practice, history, days: row.days, settled: row.settled,
    count: row.count, best: row.best };
}

// Full reads are private to their caller. Never publish a partially loaded
// export to a different archive or replace the practice page's recent cache.
export function readArchiveHistory(view: ArchiveView, limit = Infinity, signal?: AbortSignal) {
  return readHistory(view, limit, signal);
}

// Read sizes and rows in the same revision. A historical deletion can leave
// short blocks in the middle, so offsets alone cannot recover the boundaries.
export async function readArchiveForBackup(view: ArchiveView) {
  const blockSizes: number[] = [];
  const history = await readHistory(view, Infinity, undefined, blockSizes);
  return { history, blockSizes };
}

function readHistory(view: ArchiveView, limit: number, signal?: AbortSignal, blockSizes?: number[]) {
  if (status === "temporary") return Promise.resolve(view.history.slice(0, limit));
  const id = view.archive.id;
  const expected = summary.get(id);
  return serial(async db => {
    const result = await transact(db, "readonly", async tx => {
      const row: CatalogRow = await request(tx.objectStore("archives").get(id));
      if (!row || row.generation !== expected?.generation || row.revision !== expected.revision) {
        throw new Error("Archive changed");
      }
      return readRows(tx, row, limit, undefined, true, signal, blockSizes);
    }).catch(async error => {
      if (error instanceof DamagedHistory) {
        await repairHistory(db, id);
        await publish(db, true);
      }
      // A repaired snapshot is a new revision. Do not export a mixed view.
      throw error;
    });
    if (views.get(id) !== view || getActiveStatisticsArchiveId() !== id) throw new Error("Archive switched");
    return result;
  });
}

export function readRecentCfop(view: ArchiveView) {
  if (status === "temporary") return Promise.resolve(view.history.filter(hasCfop).slice(0, PAGE));
  return serial(db => transact(db, "readonly", async tx => {
    const id = view.archive.id;
    const index = tx.objectStore("solveBlocks").index("cfop");
    const entries: SolveHistoryEntry[] = [];
    let bounds = range(id);
    while (entries.length < PAGE) {
      const blocks: SolveBlock[] = await request(index.getAll(bounds, 4));
      if (!blocks.length) break;
      for (const block of blocks) {
        if (!validBlock(block, id)) continue;
        for (const solve of block.rows) {
          if (hasCfop(solve.entry)) entries.push(normalizeSolveHistoryEntry(solve.entry));
          if (entries.length === PAGE) return entries;
        }
      }
      bounds = IDBKeyRange.bound([id, blocks[blocks.length - 1].block], [id, []], true);
    }
    return entries;
  }));
}

async function refresh(db: IDBDatabase, remote = false, includeFields = remote, reconnect?: "ready" | "backup", repaired = false): Promise<void> {
  const active = getActiveStatisticsArchiveId();
  const data = await transact(db, "readonly", async tx => {
    const rows: CatalogRow[] = await request(tx.objectStore("archives").getAll());
    if (!rows.some(row => row.archive.id === DEFAULT_STATISTICS_ARCHIVE_ID)) throw new Error("Missing default archive");
    const updates = new Map<string, ArchiveView>();
    for (const row of rows) {
      const id = row.archive.id;
      const previous = summary.get(id);
      const limit = (recentReaders || reconnect === "backup") && id === active ? limits.get(id) ?? PAGE : 0;
      const size = Math.min(row.count, limit);
      const unchanged = previous?.generation === row.generation && previous.revision === row.revision;
      const cached = unchanged && !reconnect ? views.get(id) : undefined;
      if (cached?.history.length === size) continue;
      updates.set(id, await loadView(tx, row, limit, cached));
    }
    if (!includeFields) return { rows, updates };
    const store = tx.objectStore("fields");
    const keys = await request(store.getAllKeys());
    const values = await request(store.getAll());
    return { rows, updates, keys, values, skipped: await request(tx.objectStore("meta").get("skipped")) };
  }).catch(async error => {
    if (repaired || !(error instanceof DamagedHistory)) throw error;
    await repairHistory(db, error.id);
    await refresh(db, remote, true, reconnect, true);
  });
  if (!data || (status === "temporary" && !reconnect)) return;
  if (data.skipped) skipped = true;
  summary.clear();
  for (const row of data.rows) summary.set(row.archive.id, row);
  for (const id of views.keys()) if (!summary.has(id)) views.delete(id);
  data.updates.forEach((view, id) => views.set(id, view));
  const changed = new Set<string>();
  if (data.keys && data.values) {
    const present = new Set(data.keys);
    for (const key of fields.keys()) {
      if (present.has(key) || pendingFields.has(key)) continue;
      fields.delete(key);
      changed.add(key);
    }
    for (const [index, key] of data.keys.entries()) {
      const name = String(key);
      const value = pendingFields.get(name) ?? data.values[index];
      if (fields.get(name) !== value) changed.add(name);
      fields.set(name, value);
    }
  }
  const directory = normalizeStatisticsArchives(data.rows.map(row => row.archive));
  if (reconnect) {
    status = reconnect === "ready" ? "ready" : "temporary";
    if (status === "ready") {
      attempts = 0;
      unconfirmed.clear();
    }
    unsaved.clear();
  }
  installArchiveReader({ directory, views, fields, setField, settle, temporary: status === "temporary" });
  if (remote) for (const key of changed) window.dispatchEvent(new CustomEvent("lifang-field-change", { detail: key }));
  signal();
}

function syncViews(remote = false) {
  if (status !== "ready") return Promise.resolve();
  return serial(db => refresh(db, remote)).catch(enterTemporaryMode);
}

// Optional browser APIs must not be part of the commit result.
function broadcast() {
  try { channel?.postMessage("refresh"); } catch { /* resync on focus */ }
}

async function withArchiveLock(run: () => Promise<void>) {
  let entered = false;
  try {
    if (navigator.locks) return await navigator.locks.request("cube-archive-write", () => {
      entered = true;
      return run();
    });
  } catch (error) {
    if (entered) throw error;
  }
  return run();
}

async function retry<T>(run: () => Promise<T>) {
  try { return await run(); }
  catch { return run(); }
}

async function reconcile(db: IDBDatabase) {
  try {
    await migrate(db);
  } catch (error) {
    // A late write or interrupted cleanup cannot invalidate an already
    // committed database. Leave conflicting originals available for recovery.
    const ready = await transact(db, "readonly", tx => request(tx.objectStore("meta").get("ready")));
    if (!ready) throw error;
    // A rejected supplemental import also rolls back its catalog repairs.
    await transact(db, "readwrite", checkCatalog).catch(() => undefined);
    skipped = true;
    console.warn("LiFang skipped conflicting legacy data", error);
  }
}

function listen() {
  try {
    channel = new BroadcastChannel("lifang-archives");
    channel.onmessage = () => status === "temporary" ? recover() : void syncViews(true);
  } catch { /* BroadcastChannel may be blocked by browser policy. */ }
  let pendingLegacy: number | undefined;
  window.addEventListener("storage", event => {
    if (status !== "ready") return;
    if (event.key === null) return enterTemporaryMode(new Error("Local archives cleared outside this version"));
    if (!isLegacyKey(event.key) || event.newValue === null) return;
    // The old site writes history and practice time in separate calls.
    window.clearTimeout(pendingLegacy);
    pendingLegacy = window.setTimeout(() => {
      void serial(db => withArchiveLock(async () => {
        if (!Object.keys(localStorage).some(isLegacyKey)) return;
        await reconcile(db);
        await refresh(db, true);
        broadcast();
      })).catch(enterTemporaryMode);
    }, 100);
  });
  const resume = () => status === "temporary" ? recover() : void syncViews(true);
  window.addEventListener("pageshow", event => { if (event.persisted) resume(); });
  window.addEventListener("pagehide", flushInFlight);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") resume();
    else flushInFlight();
  });
}

function byCreation(a: PendingWrite, b: PendingWrite) {
  return a.created - b.created || a.slot - b.slot;
}

async function connect() {
  const [pending, primary] = await Promise.all([
    readPending(),
    openDatabase(db => {
      if (database === db) enterTemporaryMode(new Error("Archive connection closed"));
    }).then(db => ({ db }), error => ({ error })),
  ]);
  backupAvailable = pending.available;
  skipped ||= pending.damaged;
  let expired = false;
  let timeout: number;
  const stalled = new Promise<never>((_, reject) => {
    timeout = window.setTimeout(() => {
      expired = true;
      reject(new Error("Archive startup timed out"));
    }, STARTUP_TIMEOUT_MS);
  });
  // Never hold the write queue waiting for an open request or a Web Lock.
  // Another timer may finish while a background retry is still in progress.
  const start = async () => {
    if ("error" in primary) throw primary.error;
    const { db } = primary;
    database?.close();
    database = db;
    await withArchiveLock(() => expired ? Promise.resolve() : retry(() => reconcile(db)));
    if (expired) return;
    await enqueue(async () => {
      const stagedEdits = new Map([...pending.edits, ...edits]);
      let edited = false;
      for (const item of [...stagedEdits.values()].sort(byCreation)) {
        if (expired) return;
        try {
          await commitField(db, item);
          edited = true;
        } catch {
          // Conflicting edits stay in the recovery download. They cannot
          // overwrite a newer field or block replay of unrelated solves.
          edits.set(item.uid, item);
          skipped = true;
        }
      }
      const writes = new Map([...pending.writes, ...unsaved]);
      const ordered = [...writes.values()].sort(byCreation);
      const remaining: PendingSolve[] = [];
      let failure: unknown;
      for (const item of ordered) {
        if (expired) return;
        try {
          await commitSolve(db, item);
          unconfirmed.delete(item.uid);
          await acknowledge(item);
        } catch (error) {
          failure = error;
          remaining.push(item);
        }
      }
      if (expired) return;
      // Read-only storage can still show the committed history. Only overlay
      // results that did not commit, including after a browser restart.
      await refresh(db, status === "temporary", true, remaining.length ? "backup" : "ready");
      if (remaining.length) {
        enterTemporaryMode(failure);
        for (const item of remaining) appendTemporary(item);
      }
      if (edited || ordered.length > remaining.length) broadcast();
      if ([...summary.values()].some(row => row.count)) requestPersistence();
    });
  };
  try {
    await Promise.race([start(), stalled]);
  } catch (error) {
    enterTemporaryMode(error);
    for (const item of [...pending.writes.values()].sort(byCreation)) appendTemporary(item);
    for (const item of [...pending.edits.values()].sort(byCreation)) {
      edits.set(item.uid, item);
      if (item.before === fields.get(item.field)) {
        fields.set(item.field, item.value);
        pendingFields.set(item.field, item.value);
      }
    }
  } finally { window.clearTimeout(timeout!); }
}

function recover() {
  if (status !== "temporary" || reconnecting) return;
  reconnecting = true;
  window.clearTimeout(retryTimer);
  retryTimer = undefined;
  void connect().catch(enterTemporaryMode).finally(() => {
    reconnecting = false;
    if (status === "temporary") scheduleRecovery();
  });
}

export function initializeArchives() {
  if (!opening) {
    listen();
    opening = connect().catch(enterTemporaryMode);
  }
  return opening;
}

export function requireRecentHistory() {
  recentReaders++;
  const timeout = window.setTimeout(() => {
    if (!recentReady()) enterTemporaryMode(new Error("Loading recent history timed out"));
  }, STARTUP_TIMEOUT_MS);
  void syncViews().finally(() => window.clearTimeout(timeout));
  return () => {
    window.clearTimeout(timeout);
    if (--recentReaders === 0) limits.clear();
    void syncViews();
  };
}

export function expandHistory(id: string, count: number) {
  limits.set(id, Math.max(PAGE, count));
  return syncViews();
}

async function publish(db: IDBDatabase, includeFields = false) {
  broadcast();
  await retry(() => refresh(db, false, includeFields)).catch(enterTemporaryMode);
}

function fieldArchive(key: string) {
  if (key === DEVICE_RECOGNITION_KEY) return undefined;
  return key.includes(":") ? key.slice(key.indexOf(":") + 1) : DEFAULT_STATISTICS_ARCHIVE_ID;
}

async function commitField(db: IDBDatabase, item: PendingField) {
  const { field, before, value } = item;
  await commitOnce(db, item, async tx => {
    const id = fieldArchive(field);
    if (id) {
      const row: CatalogRow | undefined = await request(tx.objectStore("archives").get(id));
      if (!row || (item.generation && row.generation !== item.generation)) throw new Error("Archive replaced");
    }
    const store = tx.objectStore("fields");
    const current = await request(store.get(field));
    if (current === value) return;
    if (current !== before) throw new Error("Concurrent field edit");
    store.put(value, field);
  });
  if (pendingFields.get(field) === value) pendingFields.delete(field);
  edits.delete(item.uid);
  await acknowledge(item);
}

function setField(key: string, value: string) {
  const before = fields.get(key);
  if (before === value) return;
  fields.set(key, value);
  pendingFields.set(key, value);
  const id = fieldArchive(key);
  const item = { ...writeId(), field: key, before, value, generation: id ? summary.get(id)?.generation : undefined };
  edits.set(item.uid, item);
  const staged = stageWrite(item);
  void enqueue(async () => {
    const durable = await staged;
    if (status === "temporary" || !database) {
      if (!durable) { unconfirmed.add(item.uid); signal(); }
      return;
    }
    await commitField(database, item);
    broadcast();
  }).catch(error => {
    skipped = true;
    console.warn("LiFang kept a pending field update", error);
    signal();
  });
}

function change(id: string, mutate: (tx: IDBTransaction, row: CatalogRow) => Promise<void>) {
  const generation = summary.get(id)?.generation;
  return serial(async db => {
    await transact(db, "readwrite", async tx => {
      const store = tx.objectStore("archives");
      const row: CatalogRow = await request(store.get(id));
      if (!row || row.generation !== generation) throw new Error("Archive replaced");
      await mutate(tx, row);
      row.revision++;
      store.put(row);
    });
    await publish(db);
  });
}

function settle(session: PendingPracticeSession) {
  return change(session.archiveId, async (_, row) => {
    const { startAt, lastMoveAt } = session;
    const previous = row.settled?.[startAt] ?? startAt;
    if (lastMoveAt <= previous) return;
    row.practice = addPracticeDurationToEntries(row.practice, previous, lastMoveAt);
    const settled: Record<string, number> = { ...row.settled, [startAt]: lastMoveAt };
    row.settled = Object.fromEntries(Object.entries(settled).slice(-64));
  });
}

function appendTemporary(item: PendingSolve) {
  const { id, entry, level } = item;
  if (unsaved.has(item.uid)) return;
  const solve = normalizeSolveHistoryEntry(entry);
  unsaved.set(item.uid, { ...item, entry: solve });
  let view = views.get(id);
  if (!view) {
    const archive = item.archive ?? { id, name: id, createdAt: 0 };
    view = { archive, count: 0, best: null, days: {}, levels: [], history: [], practice: [] };
    views.set(id, view);
    const directory = normalizeStatisticsArchives([...loadStatisticsArchives(), archive]);
    installArchiveReader({ directory, views, fields, setField, settle, temporary: true });
  }
  const history = [solve, ...view.history];
  if (level) {
    for (const item of history) {
      if (item.dailyTest?.id === level.id) item.dailyTest.completed = true;
    }
  }
  const days = { ...view.days };
  updateSolveDays(days, solve, 1);
  views.set(id, { ...view, history, days, count: view.count + 1,
    best: entry.ms > 0 ? Math.min(view.best ?? Infinity, entry.ms) : view.best,
    levels: level ? [level, ...view.levels.filter(item => item.localDate !== level.localDate)] : view.levels,
    practice: entry.source === "timer" ? addPracticeDurationToEntries(view.practice, entry.ts - entry.ms, entry.ts) : view.practice,
  });
  emitStatisticsArchiveChange();
  signal();
}

async function commitOnce(db: IDBDatabase, item: PendingWrite, apply: (tx: IDBTransaction) => Promise<void>) {
  await retry(() => transact(db, "readwrite", async tx => {
    // Group receipts by 100 writes. A stale journal entry cannot add a solve
    // twice, even after deletion, a crash before cleanup or concurrent replay.
    const meta = tx.objectStore("meta");
    const key = ["applied", item.batch];
    const applied: number[] = await request(meta.get(key)) ?? [];
    if (applied.includes(item.slot)) return;
    await apply(tx);
    meta.put([...applied, item.slot], key);
  }).catch(async error => {
    if (error instanceof DamagedHistory) await repairHistory(db, error.id);
    throw error;
  }));
}

function commitSolve(db: IDBDatabase, item: PendingSolve) {
  const { entry, level } = item;
  return commitOnce(db, item, async tx => {
    const catalog = tx.objectStore("archives");
    let id = item.id;
    let row: CatalogRow | undefined = await request(catalog.get(id));
    if (!row || (item.generation && row.generation !== item.generation)) {
      // A different tab may have cleared or replaced the original while this
      // solve was pending. Keep it separate instead of undoing that action.
      id = "recovered-" + (item.generation ?? item.batch);
      row = await request<CatalogRow | undefined>(catalog.get(id)) ?? newCatalogRow({
        id, name: item.archive?.name ?? item.id, createdAt: Date.now(),
      });
      tx.objectStore("meta").put(true, "skipped");
    }
    const store = tx.objectStore("solveBlocks");
    if (level) {
      const rounds: SolveBlock[] = await request(store.index("test").getAll([id, level.id]));
      for (const block of rounds) {
        if (!validBlock(block, id)) throw new DamagedHistory(id);
        for (const { entry } of block.rows) {
          if (entry.dailyTest?.id === level.id) entry.dailyTest.completed = true;
        }
        store.put(block);
      }
      row.levels = [level, ...row.levels.filter(item => item.localDate !== level.localDate)];
    }
    const stored = compactSolve(entry);
    if (level && stored.dailyTest) stored.dailyTest = { ...stored.dailyTest, completed: true };
    await prependSolve(store, row, stored);
    if (entry.source === "timer") row.practice = addPracticeDurationToEntries(row.practice, entry.ts - entry.ms, entry.ts);
    row.revision++;
    catalog.put(row);
  });
}

export function appendSolve(id: string, entry: SolveHistoryEntry, level?: DailyLevelEntry) {
  const item = { ...writeId(), id, entry, level, archive: views.get(id)?.archive, generation: summary.get(id)?.generation };
  // Stage before waiting behind reads, migrations or another tab's transaction.
  const staged = stageWrite(item);
  return enqueue(async () => {
    const durable = await staged;
    if (status === "ready" && database) {
      const db = database;
      try {
        await commitSolve(db, item);
      } catch (error) {
        enterTemporaryMode(error);
      }
      if (status === "ready") {
        await acknowledge(item);
        await publish(db);
        requestPersistence();
        return;
      }
    }
    if (durable) backupAvailable = true;
    else unconfirmed.add(item.uid);
    appendTemporary(item);
  });
}

export function deleteSolve(id: string, entry: SolveHistoryEntry) {
  if (status === "temporary") {
    const pending = Array.from(unsaved.values()).find(item => item.id === id && item.entry === entry);
    const view = views.get(id);
    if (!pending || !view) return Promise.reject(new Error("Stored history is unavailable"));
    unsaved.delete(pending.uid);
    unconfirmed.delete(pending.uid);
    const history = view.history.filter(item => item !== entry);
    const days = { ...view.days };
    updateSolveDays(days, entry, -1);
    const best = history.reduce<number | null>((min, item) =>
      item.ms > 0 && (min === null || item.ms < min) ? item.ms : min, null);
    views.set(id, { ...view, history, days, best, count: view.count - 1 });
    emitStatisticsArchiveChange();
    signal();
    return acknowledge(pending);
  }
  const key = positions.get(entry);
  return change(id, async (tx, row) => {
    if (!key || row.generation !== key.generation) throw new Error("Archive replaced");
    const store = tx.objectStore("solveBlocks");
    const block: SolveBlock = await request(store.get([id, key.block]));
    const index = block?.rows.findIndex(item => item.position === key.position) ?? -1;
    if (index < 0) throw new Error("Solve changed");
    const [removed] = block.rows.splice(index, 1);
    if (block.rows.length) store.put(makeBlock(id, key.block, block.rows));
    else store.delete([id, key.block]);
    if (removed.entry.ms === row.best) row.best = await bestTime(store, id);
    updateSolveDays(row.days, removed.entry, -1);
    row.count--;
  });
}

export function createArchive(
  name: string, initial?: Record<string, string>, blockSizes?: number[], checkInputs?: () => void,
) {
  return serial(async db => {
    checkInputs?.();
    const archive = { id: "archive-" + archiveToken(), name, createdAt: Date.now() };
    // Publish a restored copy only after its catalog, solves and fields commit.
    // Never switch the active archive or write any of its preference keys.
    const preferences = new Map<string, string>();
    const written: string[] = [];
    try {
      await transact(db, "readwrite", async tx => {
        const catalog = tx.objectStore("archives");
        // A second tab may have chosen the same copy name before either tab
        // received the directory change. Check inside the serialized transaction.
        if (initial) {
          const rows: CatalogRow[] = await request(catalog.getAll());
          if (rows.some(row => row.archive.name === name)) throw new DOMException("Archive name in use", "ConstraintError");
        }
        const row = newCatalogRow(archive);
        await request(catalog.add(row));
        if (!initial) return;
        const records: Legacy = {};
        for (const [base, value] of Object.entries(initial)) {
          const key = getArchiveScopedStorageKey(base, archive.id);
          if (isRecordKey(key)) records[key] = value;
          else if (isDatabaseField(key)) await request(tx.objectStore("fields").add(value, key));
          else preferences.set(key, value);
        }
        await replaceRecords(tx, row, records, undefined, blockSizes);
        checkInputs?.();
        for (const [key, value] of preferences) {
          if (localStorage.getItem(key) !== null) throw new Error("Archive preference already exists");
          localStorage.setItem(key, value);
          written.push(key);
          if (localStorage.getItem(key) !== value) throw new Error("Archive preference did not persist");
        }
      });
    } catch (error) {
      for (const key of written) {
        if (localStorage.getItem(key) === preferences.get(key)) localStorage.removeItem(key);
      }
      throw error;
    }
    await publish(db, Boolean(initial));
    return archive;
  });
}

export function renameArchive(id: string, name: string) {
  return change(id, async (_, row) => { row.archive.name = name; });
}

export async function recoverySnapshot() {
  let raw: Legacy = {};
  try {
    raw = readLegacy();
    const pendingSession = localStorage.getItem(PRACTICE_PENDING_SESSION_KEY);
    if (pendingSession !== null) raw[PRACTICE_PENDING_SESSION_KEY] = pendingSession;
  } catch { /* Still offer the session data if browser storage is blocked. */ }
  const session = { raw, unsaved: [...unsaved.values()], pendingEdits: [...edits.values()], pendingFields: Object.fromEntries(pendingFields) };
  if (!database) return session;
  return transact(database, "readonly", async tx => ({
    ...session, original: await request(tx.objectStore("meta").get("legacy")),
    damaged: await request(tx.objectStore("meta").getAll(range("damaged"))),
    archives: await request(tx.objectStore("archives").getAll()),
    solves: (await request(tx.objectStore("solveBlocks").getAll())).flatMap((block: SolveBlock) => block.rows),
    fields: Object.fromEntries(await Promise.all((await request(tx.objectStore("fields").getAllKeys())).map(async key =>
      [key, await request(tx.objectStore("fields").get(key))]))),
  })).catch(() => session);
}

// Capture both the generation and revision before asking for confirmation.
// A different tab can replace a whole archive without changing its id.
export function prepareReplacement(
  id: string, changes: Record<string, string | null>, deleting: boolean,
  applyPreferences: () => void, undoPreferences: () => void, conflict: () => Error,
  blockSizes?: number[],
) {
  const original = summary.get(id);
  const expected = new Map(fields);
  if (!original || status !== "ready") throw conflict();
  return () => serial(async db => {
    let applied = false;
    try {
      await transact(db, "readwrite", async tx => {
        const catalog = tx.objectStore("archives");
        const row: CatalogRow = await request(catalog.get(id));
        if (!row || row.generation !== original.generation || row.revision !== original.revision) throw conflict();
        const values: Legacy = {};
        const store = tx.objectStore("fields");
        for (const [key, value] of Object.entries(changes)) {
          if (isRecordKey(key) && value !== null) values[key] = value;
          if (!isDatabaseField(key)) continue;
          if (await request(store.get(key)) !== expected.get(key)) throw conflict();
          if (value === null) store.delete(key);
          else store.put(value, key);
        }
        if (deleting) {
          catalog.delete(id);
          tx.objectStore("solveBlocks").delete(range(id));
        } else if (getArchiveScopedStorageKey(CUBE_HISTORY_KEY, id) in values) {
          await replaceRecords(tx, newCatalogRow(row.archive), values, undefined, blockSizes);
        }
        // An explicit reset/deletion also erases that archive's original backup.
        const meta = tx.objectStore("meta");
        meta.delete(IDBKeyRange.bound(["damaged", id], ["damaged", id, []]));
        const backup: Legacy = await request(meta.get("legacy"));
        for (const key of Object.keys(changes)) delete backup[key];
        if (deleting) delete backup[STATISTICS_ARCHIVES_KEY];
        meta.put(backup, "legacy");
        applyPreferences();
        applied = true;
      });
    } catch (error) {
      if (applied) undoPreferences();
      throw error;
    }
    await publish(db, true);
  });
}
