"use client";

import { useSyncExternalStore } from "react";
import { getActiveStatisticsArchiveId, subscribeStatisticsArchiveChange } from "@/lib/records/solve-history";

// A history update must not restart a live timer. Only a different archive changes the key.
export function useActiveArchiveId() {
  return useSyncExternalStore(subscribeStatisticsArchiveChange, getActiveStatisticsArchiveId, () => null);
}
