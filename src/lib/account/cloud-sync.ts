"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserDataExportPayload } from "@/lib/account/user-data-package";

export type CloudSnapshot = {
  payload: UserDataExportPayload;
  payloadVersion: number;
  clientUpdatedAt: string;
  updatedAt: string;
};

export type CloudSnapshotMetadata = {
  payloadVersion: number;
  clientUpdatedAt: string;
  updatedAt: string;
};

type SnapshotRow = {
  payload: unknown;
  payload_version: number;
  client_updated_at: string;
  updated_at: string;
};

type SnapshotMetadataRow = {
  payload_version: number;
  client_updated_at: string;
  updated_at: string;
};

export async function loadCloudSnapshot(supabase: SupabaseClient, userId: string): Promise<CloudSnapshot | null> {
  const { data, error } = await supabase
    .from("user_data_snapshots")
    .select("payload,payload_version,client_updated_at,updated_at")
    .eq("user_id", userId)
    .maybeSingle<SnapshotRow>();

  if (error) throw error;
  if (!data) return null;
  return {
    payload: data.payload as UserDataExportPayload,
    payloadVersion: data.payload_version,
    clientUpdatedAt: data.client_updated_at,
    updatedAt: data.updated_at,
  };
}

export async function loadCloudSnapshotMetadata(supabase: SupabaseClient, userId: string): Promise<CloudSnapshotMetadata | null> {
  const { data, error } = await supabase
    .from("user_data_snapshots")
    .select("payload_version,client_updated_at,updated_at")
    .eq("user_id", userId)
    .maybeSingle<SnapshotMetadataRow>();

  if (error) throw error;
  if (!data) return null;
  return {
    payloadVersion: data.payload_version,
    clientUpdatedAt: data.client_updated_at,
    updatedAt: data.updated_at,
  };
}

export class CloudSnapshotChangedError extends Error {}

export async function saveCloudSnapshot(args: {
  supabase: SupabaseClient;
  userId: string;
  payload: UserDataExportPayload;
  clientUpdatedAt: string;
  expectedUpdatedAt: string | null;
}) {
  const { supabase, userId, payload, clientUpdatedAt, expectedUpdatedAt } = args;
  // Compare the exact timestamp returned by Postgres, including fractional seconds.
  // In particular, an empty preview only permits an INSERT, never an upsert.
  const row = {
    payload_version: payload.version,
    payload,
    client_updated_at: clientUpdatedAt,
    updated_at: new Date(Math.max(Date.now(), expectedUpdatedAt ? Date.parse(expectedUpdatedAt) + 1 : 0)).toISOString(),
  };
  const table = supabase.from("user_data_snapshots");
  const write = expectedUpdatedAt === null
    ? table.insert({ ...row, user_id: userId })
    : table.update(row).eq("user_id", userId).eq("updated_at", expectedUpdatedAt);
  const { data, error } = await write.select("updated_at").maybeSingle();
  if (error?.code === "23505" || (!error && !data)) throw new CloudSnapshotChangedError();
  if (error) throw error;
}
