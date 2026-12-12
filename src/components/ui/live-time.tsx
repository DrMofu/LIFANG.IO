"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import type { SnapshotStore } from "@/lib/browser/snapshot-store";
import { fmtTime } from "@/lib/utils/format";

export function useLiveTime(store: SnapshotStore<number>) {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}

export function LiveTime({ store, format = fmtTime }: { store: SnapshotStore<number>; format?(ms: number): string }) {
  const time = format(useLiveTime(store));
  return (
    <div className="t-display" style={{ "--time-length": time.length } as CSSProperties}>
      {time}
    </div>
  );
}
