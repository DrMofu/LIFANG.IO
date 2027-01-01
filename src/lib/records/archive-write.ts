import { databaseStatus, hasDatabase, prepareReplacement } from "@/lib/records/indexed-archives";
import { isLegacyKey, isRecordKey } from "@/lib/records/archive-database";
import {
  ACTIVE_STATISTICS_ARCHIVE_KEY,
  ARCHIVE_SCOPED_STORAGE_KEYS,
  DEFAULT_STATISTICS_ARCHIVE_ID,
  STATISTICS_ARCHIVES_KEY,
  emitStatisticsArchiveChange,
  getActiveStatisticsArchive,
  getArchiveScopedStorageKey,
  loadStatisticsArchives,
  readArchiveField,
  type StatisticsArchive,
} from "@/lib/records/solve-history";

export class ArchiveChangedError extends Error {}
export class ArchiveRollbackError extends Error {}

type Change = { key: string; before: string | null; after: string | null };

function write(storage: Storage, key: string, value: string | null) {
  if (value === null) storage.removeItem(key);
  else storage.setItem(key, value);
  if (storage.getItem(key) !== value) throw new Error("Archive write did not persist");
}

function rollback(storage: Storage, attempted: Change[]) {
  let failed = false;
  // Reverse order also releases any space taken by the later writes first.
  for (const { key, before, after } of attempted.reverse()) {
    try {
      const current = storage.getItem(key);
      if (current === before) continue;
      // Do not undo a newer edit made by another tab.
      if (current !== after) failed = true;
      else write(storage, key, before);
    } catch {
      failed = true;
    }
  }
  if (failed) throw new ArchiveRollbackError();
}

// Snapshot the original strings before opening the dialog. Never resolve a
// destination from the current tab selection after waiting for confirmation.
function prepareChanges(
  archive: StatisticsArchive, fields: Record<string, string> | "delete", blockSizes?: number[], checkInputs?: () => void,
) {
  if (databaseStatus() === "temporary") throw new ArchiveChangedError();
  const storage = window.localStorage;
  const directory = storage.getItem(STATISTICS_ARCHIVES_KEY);
  const active = storage.getItem(ACTIVE_STATISTICS_ARCHIVE_KEY);
  const current = getActiveStatisticsArchive();
  if (
    (active ?? DEFAULT_STATISTICS_ARCHIVE_ID) !== archive.id || current.id !== archive.id ||
    current.name !== archive.name || current.createdAt !== archive.createdAt
  ) {
    throw new ArchiveChangedError();
  }

  const changes: Change[] = [];
  const records: Record<string, string | null> = {};
  function stage(key: string, after: string | null) {
    if (hasDatabase() && isLegacyKey(key)) {
      records[key] = after;
      return;
    }
    changes.push({ key, before: storage.getItem(key), after });
  }
  if (fields === "delete") {
    if (archive.id === DEFAULT_STATISTICS_ARCHIVE_ID || (!hasDatabase() && !directory)) throw new ArchiveChangedError();
    // A malformed legacy directory may have been reconstructed from scoped keys.
    const archives: StatisticsArchive[] = hasDatabase() ? loadStatisticsArchives() : JSON.parse(directory ?? "[]");
    for (const key of ARCHIVE_SCOPED_STORAGE_KEYS) stage(getArchiveScopedStorageKey(key, archive.id), null);
    if (directory) stage(STATISTICS_ARCHIVES_KEY, JSON.stringify(archives.filter(item => item.id !== archive.id)));
    stage(ACTIVE_STATISTICS_ARCHIVE_KEY, DEFAULT_STATISTICS_ARCHIVE_ID);
  } else {
    for (const [key, value] of Object.entries(fields)) stage(getArchiveScopedStorageKey(key, archive.id), value);
  }

  function selectionChanged() {
    return storage.getItem(ACTIVE_STATISTICS_ARCHIVE_KEY) !== active ||
      storage.getItem(STATISTICS_ARCHIVES_KEY) !== directory;
  }

  const attempted: Change[] = [];
  function commitPreferences() {
    // The review may have closed or changed while waiting for another tab's lock.
    checkInputs?.();
    if (selectionChanged() || changes.some(({ key, before }) => storage.getItem(key) !== before)) {
      throw new ArchiveChangedError();
    }
    try {
      for (const change of changes) {
        if (change.before === change.after) continue;
        if (storage.getItem(change.key) !== change.before) throw new ArchiveChangedError();
        attempted.push(change);
        write(storage, change.key, change.after);
      }
      if ((fields !== "delete" && selectionChanged()) || changes.some(({ key, after }) => storage.getItem(key) !== after)) {
        throw new ArchiveChangedError();
      }
    } catch (error) {
      rollback(storage, attempted);
      throw error;
    }
  }

  const commit = hasDatabase()
    ? prepareReplacement(archive.id, records, fields === "delete", commitPreferences,
        () => rollback(storage, attempted), () => new ArchiveChangedError(), blockSizes)
    : () => { commitPreferences(); emitStatisticsArchiveChange(); };

  return async () => {
    // Serialize simultaneous confirmations across tabs where Web Locks are available.
    if (window.navigator?.locks) await window.navigator.locks.request("cube-archive-write", commit);
    else await commit();
  };
}

// The cloud payload is fetched only after confirmation. Guard the intervening
// time as well as the final transaction, including fields outside ArchiveView.
export function guardArchiveInputs(archive: StatisticsArchive) {
  const keys = ARCHIVE_SCOPED_STORAGE_KEYS.filter(key => !isRecordKey(key))
    .map(key => getArchiveScopedStorageKey(key, archive.id));
  keys.push(ACTIVE_STATISTICS_ARCHIVE_KEY, STATISTICS_ARCHIVES_KEY);
  const before = keys.map(readArchiveField);
  return () => {
    if (keys.some((key, i) => readArchiveField(key) !== before[i])) throw new ArchiveChangedError();
  };
}

export function prepareArchiveUpdate(
  archive: StatisticsArchive, fields: Record<string, string>, blockSizes?: number[], checkInputs?: () => void,
) {
  return prepareChanges(archive, fields, blockSizes, checkInputs);
}

export function prepareArchiveDeletion(archive: StatisticsArchive) {
  return prepareChanges(archive, "delete");
}
