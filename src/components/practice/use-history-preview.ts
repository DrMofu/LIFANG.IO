"use client";

import { useLayoutEffect, useRef, useState } from "react";

export const HISTORY_ROW_SIZE = 44;
export const HISTORY_PREVIEW_LIMIT = 5;

export function useHistoryPreview(historyLength: number, isSmallScreen: boolean, hasScorePanel = false) {
  const historyListRef = useRef<HTMLDivElement | null>(null);
  const [historyRows, setHistoryRows] = useState(HISTORY_PREVIEW_LIMIT);
  const [historyRowSize, setHistoryRowSize] = useState(HISTORY_ROW_SIZE);

  useLayoutEffect(() => {
    const list = historyListRef.current;
    const summary = list?.closest<HTMLElement>(".ui-info-panel");
    const sidebar = summary?.closest<HTMLElement>(".practice-right");
    const more = summary?.querySelector<HTMLElement>(".hist-more-btn");
    if (!list || !summary || !more) return;
    const desktop = window.matchMedia("(width > 1240px)");

    const updateRows = () => {
      if (!desktop.matches) {
        setHistoryRows(HISTORY_PREVIEW_LIMIT);
        setHistoryRowSize(HISTORY_ROW_SIZE);
        return;
      }
      if (!sidebar) return;
      const sidebarStyle = window.getComputedStyle(sidebar);
      const summaryStyle = window.getComputedStyle(summary);
      const moreStyle = window.getComputedStyle(more);
      const available = sidebar.getBoundingClientRect().bottom
        - parseFloat(sidebarStyle.paddingBottom)
        - parseFloat(summaryStyle.paddingBottom)
        - parseFloat(summaryStyle.borderBottomWidth)
        - list.getBoundingClientRect().top
        - sidebar.scrollTop
        - more.getBoundingClientRect().height
        - parseFloat(moreStyle.marginTop);
      const space = Math.max(0, available);
      const rows = Math.min(HISTORY_PREVIEW_LIMIT, Math.floor(space / (HISTORY_ROW_SIZE - 2)));
      setHistoryRows(rows);
      setHistoryRowSize(rows > 0 ? Math.min(HISTORY_ROW_SIZE, Math.floor(space / rows * 64) / 64) : HISTORY_ROW_SIZE);
    };

    updateRows();
    if (!sidebar) return;
    const observer = new ResizeObserver(updateRows);
    observer.observe(sidebar);
    observer.observe(summary);
    const score = hasScorePanel && sidebar.querySelector<HTMLElement>(".practice-score-panel");
    if (score) observer.observe(score);
    desktop.addEventListener("change", updateRows);
    return () => {
      observer.disconnect();
      desktop.removeEventListener("change", updateRows);
    };
  }, [historyLength, isSmallScreen, hasScorePanel]);

  return { historyListRef, historyRows, historyRowSize };
}
