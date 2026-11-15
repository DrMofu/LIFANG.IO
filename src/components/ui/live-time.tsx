"use client";

import { useSyncExternalStore } from "react";
import type { SnapshotStore } from "@/lib/browser/snapshot-store";

export function useLiveTime(store: SnapshotStore<number>) {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}

export function LiveTime({ store, format }: { store: SnapshotStore<number>; format(ms: number): string }) {
  return format(useLiveTime(store));
}
