"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { parseUserDataImport, type UserDataExportPayload } from "@/lib/account/user-data-package";
import { BLOCK_SIZE } from "@/lib/records/archive-database";

export class CloudSnapshotChangedError extends Error {}
export class CloudUploadUnconfirmedError extends Error {}
export class InvalidBackup extends Error {}

export type BackupExtra = { favorites: number; progress: boolean; tests: boolean; days: boolean };
export type CloudSnapshotMetadata = {
  name: string;
  solveCount: number;
  extra: BackupExtra;
  payloadVersion: 3 | 4;
  clientUpdatedAt: string;
  updatedAt: string;
  contentHash: string | null;
};

const summaryColumns = "archive_name,solve_count,backup_extra,payload_version,client_updated_at,updated_at,content_hash";
const isHash = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

function readExtra(value: unknown): BackupExtra {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new InvalidBackup();
  const { favorites, progress, tests = false, days = false } = value as Partial<BackupExtra>;
  if (typeof favorites !== "number" || !Number.isSafeInteger(favorites) || favorites < 0 ||
      typeof progress !== "boolean" || typeof tests !== "boolean" || typeof days !== "boolean") throw new InvalidBackup();
  return { favorites, progress, tests, days };
}

export async function loadCloudSnapshotMetadata(
  supabase: SupabaseClient, userId: string, signal?: AbortSignal,
): Promise<CloudSnapshotMetadata | null> {
  const query = supabase.from("user_data_snapshots").select(summaryColumns).eq("user_id", userId);
  if (signal) query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();

  if (error) throw error;
  if (!data) return null;
  if (![3, 4].includes(data.payload_version) || !Number.isSafeInteger(data.solve_count) || data.solve_count < 0 ||
    (data.archive_name != null && typeof data.archive_name !== "string") ||
    typeof data.updated_at !== "string" || !Number.isFinite(Date.parse(data.updated_at)) ||
    (data.payload_version === 4 && !isHash(data.content_hash))) throw new InvalidBackup();
  return {
    name: data.archive_name?.trim() ?? "",
    solveCount: data.solve_count,
    extra: readExtra(data.backup_extra),
    payloadVersion: data.payload_version,
    clientUpdatedAt: data.client_updated_at,
    updatedAt: data.updated_at,
    contentHash: data.payload_version === 4 ? data.content_hash : null,
  };
}

async function digest(body: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
}

// The manifest is ordered and may reference an identical block more than once.
// Count and position are not part of a block's identity. Neither is exportedAt.
async function fingerprint(bodies: string[]) {
  const hashes = await Promise.all(bodies.map(digest));
  return { hashes, contentHash: await digest(hashes.join("")) };
}

function section(kind: string, value: unknown) {
  return JSON.stringify([kind, value], (_, v) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return v;
    return Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]]));
  });
}

function split(payload: UserDataExportPayload, blockSizes: number[]) {
  const { archive, preferences, practice } = payload;
  const { stats, ...formulas } = payload.formulas;
  const bodies = [section("profile", { archive, preferences, formulas, schema: payload.schema })];
  // Keep original order, including old imports with non-contiguous months.
  // Retain an explicit empty section so omissions can't silently erase a category.
  function chunks<T>(kind: string, rows: T[], key: (row: T, index: number) => string | number) {
    let start = 0;
    for (let i = 1; i < rows.length; i++) {
      if (key(rows[i], i) === key(rows[i - 1], i - 1)) continue;
      bodies.push(section(kind, rows.slice(start, i)));
      start = i;
    }
    bodies.push(section(kind, rows.slice(start)));
  }
  chunks("stats", stats, (_, i) => Math.floor(i / 20));
  chunks("tests", practice.dailyLevels, row => row[1].slice(0, 7));
  chunks("days", practice.dailyPractice ?? [], row => row[0].slice(0, 7));
  let offset = 0;
  for (const size of blockSizes) {
    if (!Number.isInteger(size) || size < 1 || size > BLOCK_SIZE) throw new InvalidBackup();
    bodies.push(section("history", practice.history.slice(offset, offset + size)));
    offset += size;
  }
  if (offset !== practice.history.length) throw new InvalidBackup();
  return bodies;
}

// A disposable per-account cache contains only hashes. Always compare it to
// the server head. Missing/evicted storage costs one small manifest read.
const cacheKey = (userId: string) => "lifang-backup-v4:" + userId;
function remember(userId: string, hashes: string[]) {
  try { window.localStorage.setItem(cacheKey(userId), JSON.stringify(hashes)); } catch { /* optional */ }
}

async function verifiedBlocks(hashes: unknown, contentHash: string) {
  if (!Array.isArray(hashes) || hashes.length < 4 || !hashes.every(isHash) ||
    await digest(hashes.join("")) !== contentHash) return null;
  return new Set(hashes);
}

async function existingBlocks(supabase: SupabaseClient, userId: string, preview: CloudSnapshotMetadata | null) {
  if (!preview?.contentHash) return new Set<string>();
  try {
    const hashes = JSON.parse(window.localStorage.getItem(cacheKey(userId)) ?? "null");
    const cached = await verifiedBlocks(hashes, preview.contentHash);
    if (cached) return cached;
  } catch { /* use server */ }
  const { data, error } = await supabase.from("user_data_snapshots")
    .select("hashes:payload->hashes").eq("user_id", userId).eq("updated_at", preview.updatedAt).maybeSingle();
  if (error) throw error;
  if (!data) throw new CloudSnapshotChangedError();
  const blocks = await verifiedBlocks(data.hashes, preview.contentHash);
  if (!blocks) throw new InvalidBackup();
  return blocks;
}

// A lost response can mean the transaction already committed. Read the head
// once, never replay the write or use a newer revision as implicit consent.
async function verifyUpload(supabase: SupabaseClient, userId: string, preview: CloudSnapshotMetadata | null, contentHash: string) {
  let latest;
  try {
    latest = await loadCloudSnapshotMetadata(supabase, userId);
  } catch (cause) {
    throw new CloudUploadUnconfirmedError("Cannot verify upload", { cause });
  }
  if (latest?.contentHash === contentHash) return;
  if (latest && latest.updatedAt !== preview?.updatedAt) throw new CloudSnapshotChangedError();
  throw new CloudUploadUnconfirmedError();
}

// No mutation until the caller invokes the returned commit after confirmation.
// An identical backup needs neither a write nor an overwrite warning.
export async function prepareCloudSnapshot(args: {
  supabase: SupabaseClient;
  userId: string;
  payload: UserDataExportPayload;
  blockSizes: number[];
  clientUpdatedAt: string;
  preview: CloudSnapshotMetadata | null;
  checkLocal: () => void;
}) {
  const { supabase, userId, payload, blockSizes, clientUpdatedAt, preview, checkLocal } = args;
  if (!parseUserDataImport(payload)) throw new InvalidBackup();
  const bodies = split(payload, blockSizes);
  const { hashes, contentHash } = await fingerprint(bodies);
  checkLocal();
  if (preview?.contentHash === contentHash) {
    // Another device may have written since the panel opened.
    const latest = await loadCloudSnapshotMetadata(supabase, userId);
    checkLocal();
    if (latest?.updatedAt !== preview.updatedAt || latest.contentHash !== contentHash) throw new CloudSnapshotChangedError();
    remember(userId, hashes);
    return null;
  }

  return async () => {
    const known = await existingBlocks(supabase, userId, preview);
    const changed = bodies.filter((_, i) => {
      if (known.has(hashes[i])) return false;
      known.add(hashes[i]);
      return true;
    });
    checkLocal();
    let result;
    try {
      result = await supabase.rpc("lifang_save_backup", {
        p_user_id: userId, p_expected_at: preview?.updatedAt ?? null, p_client_at: clientUpdatedAt,
        p_hashes: hashes, p_changed: changed,
      });
    } catch (error) {
      if (!(error instanceof TypeError || error instanceof DOMException)) throw error;
    }
    if (result?.error?.code === "PT409") throw new CloudSnapshotChangedError();
    if (!result || result.status === 0 || result.status === 408 || result.status >= 500) {
      await verifyUpload(supabase, userId, preview, contentHash);
    } else {
      if (result.error) throw result.error;
      if (result.data !== contentHash) throw new InvalidBackup();
    }
    remember(userId, hashes);
  };
}

export async function loadCloudSnapshot(
  supabase: SupabaseClient, userId: string, preview: CloudSnapshotMetadata, signal?: AbortSignal,
) {
  // One database snapshot for both the revision check and every referenced block.
  const query = supabase.rpc("lifang_restore_backup", {
    p_user_id: userId, p_expected_at: preview.updatedAt,
  });
  if (signal) query.abortSignal(signal);
  const { data, error } = await query;
  signal?.throwIfAborted();
  if (error) throw error;
  if (!data) throw new CloudSnapshotChangedError();
  let payload: unknown = data;
  let blockSizes: number[] | undefined;
  let verifiedHashes: string[] | undefined;
  if (preview.payloadVersion === 4) {
    if (!Array.isArray(data) || data.length < 4 || !data.every(body => typeof body === "string")) throw new InvalidBackup();
    const { hashes, contentHash } = await fingerprint(data);
    signal?.throwIfAborted();
    if (contentHash !== preview.contentHash) throw new InvalidBackup();
    const parts = data.map(body => {
      try {
        const part = JSON.parse(body);
        if (Array.isArray(part) && part.length === 2) return part;
      } catch { /* invalid block */ }
      throw new InvalidBackup();
    });
    const [kind, profile] = parts[0];
    if (kind !== "profile" || !profile || typeof profile !== "object" || Array.isArray(profile)) throw new InvalidBackup();
    let cursor = 1;
    function take(category: string) {
      const rows: unknown[][] = [];
      while (parts[cursor]?.[0] === category) {
        const value = parts[cursor++][1];
        if (!Array.isArray(value)) throw new InvalidBackup();
        rows.push(value);
      }
      if (!rows.length && category !== "history") throw new InvalidBackup();
      return rows;
    }
    const stats = take("stats").flat();
    const dailyLevels = take("tests").flat();
    const dailyPractice = take("days").flat();
    const blocks = take("history");
    if (cursor !== parts.length) throw new InvalidBackup();
    blockSizes = blocks.map(block => {
      if (!block.length || block.length > BLOCK_SIZE) throw new InvalidBackup();
      return block.length;
    });
    payload = {
      ...profile, version: 3, formulas: { ...profile.formulas, stats },
      practice: { history: blocks.flat(), dailyLevels, dailyPractice },
    };
    verifiedHashes = hashes;
  }
  const parsed = parseUserDataImport(payload);
  if (!parsed || parsed.history.length !== preview.solveCount) throw new InvalidBackup();
  if (verifiedHashes) remember(userId, verifiedHashes);
  return { parsed, blockSizes };
}
