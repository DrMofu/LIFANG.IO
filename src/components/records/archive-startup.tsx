"use client";

import { Component, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { useNotification } from "@/components/notifications/notification-provider";
import {
  archiveIssue, databaseStatus, recentReady, initializeArchives, recoverySnapshot, requireRecentHistory, subscribeDatabase,
} from "@/lib/records/indexed-archives";
import { getActiveStatisticsArchiveId, subscribeStatisticsArchiveChange } from "@/lib/records/solve-history";

const serverLoading = () => "loading" as const;
const serverEmpty = () => null;
export function useArchiveReady(recent = false) {
  const status = useSyncExternalStore(subscribeDatabase, databaseStatus, serverLoading);
  const id = useSyncExternalStore(subscribeStatisticsArchiveChange, getActiveStatisticsArchiveId, serverEmpty);
  const loaded = status !== "loading";
  useEffect(() => {
    if (loaded && recent && id) return requireRecentHistory();
  }, [recent, id, loaded]);
  const complete = useSyncExternalStore(subscribeDatabase, recentReady, () => false);
  return status === "temporary" || (status === "ready" && (!recent || complete));
}

export function useArchiveIssue() {
  return useSyncExternalStore(subscribeDatabase, archiveIssue, serverEmpty);
}

export function ArchiveStartup() {
  const issue = useArchiveIssue();
  const { locale } = useLanguage();
  const { notify } = useNotification();
  useEffect(() => { void initializeArchives(); }, []);
  useEffect(() => {
    if (issue === "temporary") notify("warning", locale === "zh"
      ? "暂时无法保存，刷新或关闭页面前请在设置中下载恢复数据"
      : "Saving is unavailable. Download recovery data in Settings before leaving or reloading.", "archive");
  }, [issue, locale, notify]);
  return null;
}

function RetryArchivePanel({ retry }: { retry: () => void }) {
  const { locale } = useLanguage();
  return <button className="ui-setting-action" type="button" onClick={retry}>
    {locale === "zh" ? "重新加载数据" : "Retry loading data"}
  </button>;
}

// Keep navigation and the running timer mounted if an individual data panel fails.
export class ArchivePanelBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <RetryArchivePanel retry={() => this.setState({ failed: false })} />
      : this.props.children;
  }
}

export function ArchiveRecovery({ issue }: { issue: NonNullable<ReturnType<typeof archiveIssue>> }) {
  const { locale } = useLanguage();
  const [failed, setFailed] = useState(false);
  const zh = locale === "zh";
  async function download() {
    try {
      const blob = new Blob([JSON.stringify(await recoverySnapshot())], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "lifang-recovery-" + Date.now() + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch { setFailed(true); }
  }
  return (
    <>
      <div className="settings-data-note" role="status">
        {issue === "backup"
          ? (zh ? "正在使用备用存储，恢复后会自动合并新成绩。" : "Using backup storage. New results will merge automatically when storage recovers.")
          : issue === "temporary"
          ? (zh ? "部分成绩未保存。刷新或关闭前请下载恢复数据。" : "Some results are unsaved. Download recovery data before reloading or leaving.")
          : (zh ? "已跳过部分无法读取或合并的旧数据。" : "Some older data could not be read or merged.")}
      </div>
      <button type="button" className="ui-setting-action" onClick={download}>{zh ? "下载恢复数据" : "Download recovery data"}</button>
      {failed && <div role="alert">{zh ? "无法读取恢复数据。" : "Recovery data is unavailable."}</div>}
    </>
  );
}
