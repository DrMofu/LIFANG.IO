import { archiveToken, BLOCK_SIZE, request, validSolve } from "@/lib/records/archive-database";
import {
  isDatabaseField, isStatisticsArchive, normalizeDailyLevelEntry, type DailyLevelEntry, type SolveHistoryEntry, type StatisticsArchive,
} from "@/lib/records/solve-history";

// A failed upgrade, blocked connection or aborted transaction on lifang must
// not also prevent us from recording the solve. Only unconfirmed writes live here.
const JOURNAL = "lifang-pending";
const STORE = "writes";
const PREFIX = "lifang-pending:";
const TIMEOUT = 1500;
const MAX_LOCAL_WRITES = 128;
const MAX_LOCAL_CHARS = 512 * 1024;
let connection: Promise<IDBDatabase> | undefined;
let retryAfter = 0;
let batch = "";
let slot = BLOCK_SIZE;
const inFlight = new Set<PendingWrite>();

type WriteId = { uid: string; batch: string; slot: number; created: number };
export type PendingField = WriteId & { field: string; before?: string; value: string; generation?: string };
export type PendingWrite = PendingSolve | PendingField;
export type PendingSolve = WriteId & {
  id: string;
  archive?: StatisticsArchive;
  generation?: string;
  entry: SolveHistoryEntry;
  level?: DailyLevelEntry;
};

export function writeId(): WriteId {
  if (slot === BLOCK_SIZE) {
    batch = archiveToken();
    slot = 0;
  }
  return { uid: batch + "." + slot, batch, slot: slot++, created: performance.timeOrigin + performance.now() };
}

function validWrite(item: PendingWrite) {
  if (!item || typeof item.batch !== "string" || !item.batch || !Number.isInteger(item.slot) ||
    item.slot < 0 || item.slot >= BLOCK_SIZE || item.uid !== item.batch + "." + item.slot ||
    !Number.isFinite(item.created)) return false;
  if ("field" in item) return typeof item.field === "string" && isDatabaseField(item.field) &&
    typeof item.value === "string" && (item.before === undefined || typeof item.before === "string");
  return typeof item.id === "string" && item.id.length && validSolve(item.entry) &&
    (!item.archive || (isStatisticsArchive(item.archive) && item.archive.id === item.id));
}

function open() {
  if (connection) return connection;
  if (Date.now() < retryAfter) return Promise.reject(new Error("Pending writes unavailable"));
  connection = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(JOURNAL, 1);
    let blocked = false;
    const fail = () => {
      blocked = true;
      window.clearTimeout(timer);
      reject(new Error("Pending writes unavailable"));
    };
    const timer = window.setTimeout(() => {
      // Do not delay every solve when the browser leaves open() hanging.
      retryAfter = Date.now() + 5000;
      fail();
    }, TIMEOUT);
    req.onblocked = req.onerror = fail;
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "uid" });
    req.onsuccess = () => {
      window.clearTimeout(timer);
      const db = req.result;
      if (blocked) return db.close();
      db.onclose = db.onversionchange = () => { db.close(); connection = undefined; };
      resolve(db);
    };
  }).catch(error => { connection = undefined; throw error; });
  return connection;
}

async function journal<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  const tx = db.transaction(STORE, mode, { durability: mode === "readwrite" ? "strict" : "default" });
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Pending write aborted"));
  });
  let timer: number;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      try { tx.abort(); } catch { /* already committing */ }
      reject(new Error("Pending write timed out"));
    }, TIMEOUT);
  });
  try {
    const result = request(run(tx.objectStore(STORE)));
    // A navigation can tear down this document before onsuccess runs.
    // Request commit as soon as the last operation is queued.
    if (mode === "readwrite") {
      try { tx.commit?.(); } catch { /* aborted, or auto-committing */ }
    }
    return (await Promise.race([Promise.all([result, done]), timeout]))[0];
  } catch (error) {
    void done.catch(() => undefined);
    throw error;
  } finally { window.clearTimeout(timer!); }
}

function localKeys() {
  return Object.keys(localStorage).filter(key => key.startsWith(PREFIX));
}

// Never evict an earlier result or touch a key owned by the old site.
function spill(item: PendingWrite) {
  try {
    const key = PREFIX + item.uid;
    const value = JSON.stringify(item);
    if (localStorage.getItem(key) === value) return true;
    const keys = localKeys();
    if (keys.length >= MAX_LOCAL_WRITES ||
      keys.reduce((size, name) => size + (localStorage.getItem(name)?.length ?? 0), value.length) > MAX_LOCAL_CHARS) return false;
    localStorage.setItem(key, value);
    return localStorage.getItem(key) === value;
  } catch { return false; }
}

export function flushInFlight() {
  for (const item of inFlight) spill(item);
}

export async function stageWrite(item: PendingWrite) {
  inFlight.add(item);
  try {
    await journal("readwrite", store => store.put(item));
    return true;
  } catch { return spill(item); }
  finally { inFlight.delete(item); }
}

export async function readPending() {
  const writes = new Map<string, PendingSolve>();
  const edits = new Map<string, PendingField>();
  let available = false;
  let damaged = false;
  const accept = (item: PendingWrite, key?: string) => {
    if (!validWrite(item) || (key && key !== PREFIX + item.uid)) {
      damaged = true;
      return;
    }
    if ("field" in item) {
      edits.set(item.uid, item);
      return;
    }
    if (item.level && !normalizeDailyLevelEntry(item.level)) {
      delete item.level;
      damaged = true;
    }
    writes.set(item.uid, item);
  };
  try {
    const items: PendingWrite[] = await journal("readonly", store => store.getAll());
    available = true;
    items.forEach(item => accept(item));
  } catch { /* The separate localStorage fallback may still be readable. */ }
  try {
    const keys = localKeys();
    for (const key of keys) {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      try { accept(JSON.parse(raw), key); }
      catch { damaged = true; }
    }
    available ||= keys.length < MAX_LOCAL_WRITES;
  } catch { /* Access can be disabled independently of IndexedDB. */ }
  return { writes, edits, available, damaged };
}

export async function acknowledge(item: PendingWrite) {
  // A crash or failed deletion here is safe. The receipt is part of the
  // primary transaction, including any changes to practice time and levels.
  try { localStorage.removeItem(PREFIX + item.uid); } catch { /* retry on next replay */ }
  await journal("readwrite", store => store.delete(item.uid)).catch(() => undefined);
}
