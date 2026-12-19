"use client";

import { useSyncExternalStore } from "react";
import { createSnapshotStore } from "@/lib/browser/snapshot-store";

// Theme belongs to this browser, independently of practice archives and language.
const THEME_KEY = "lifang-theme";
const nightMode = createSnapshotStore(false);
export const { getSnapshot: isNightMode, subscribe: subscribeNightMode } = nightMode;

// Run before rendering page content, including on statically generated routes.
export const themeInitScript = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch{}`;

export function syncNightMode() {
  function refresh(event?: StorageEvent) {
    if (event && event.key !== THEME_KEY && event.key !== null) return;
    try {
      nightMode.setSnapshot(window.localStorage.getItem(THEME_KEY) === "dark");
    } catch {
      // Keep the in-memory choice when storage is blocked.
    }
  }
  refresh();
  window.addEventListener("storage", refresh);
  return () => window.removeEventListener("storage", refresh);
}

export function useNightMode() {
  return useSyncExternalStore(subscribeNightMode, isNightMode, nightMode.getServerSnapshot);
}

export function saveNightMode(enabled: boolean) {
  nightMode.setSnapshot(enabled);
  try {
    window.localStorage.setItem(THEME_KEY, enabled ? "dark" : "light");
    return true;
  } catch {
    return false;
  }
}
