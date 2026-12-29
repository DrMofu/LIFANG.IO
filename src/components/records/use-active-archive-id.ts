"use client";

import { useSyncExternalStore } from "react";
import { useArchiveReady } from "@/components/records/archive-startup";
import { getActiveStatisticsArchiveId, subscribeStatisticsArchiveChange } from "@/lib/records/solve-history";

// A history update must not restart a live timer. Only a different archive changes the key.
export function useActiveArchiveId(recent = false) {
  const ready = useArchiveReady(recent);
  const id = useSyncExternalStore(subscribeStatisticsArchiveChange, getActiveStatisticsArchiveId, () => null);
  return ready ? id : null;
}
