"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CloudUpload, MonitorDown, RefreshCw, TriangleAlert } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useLanguage } from "@/components/i18n/language-provider";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { ArchiveRecovery, useArchiveIssue, useArchiveReady } from "@/components/records/archive-startup";
import {
  CloudSnapshotChangedError, CloudUploadUnconfirmedError, InvalidBackup, loadCloudSnapshot, loadCloudSnapshotMetadata, prepareCloudSnapshot,
  type BackupExtra, type CloudSnapshotMetadata,
} from "@/lib/account/cloud-sync";
import { exportCloudArchive } from "@/lib/account/export-archive";
import {
  getLocalUserDataPackageUpdatedAt, getPayloadTimestamp, isNewerTimestamp, readFormulaExportData, userDataFields,
} from "@/lib/account/user-data-package";
import { ArchiveChangedError, ArchiveRollbackError, guardArchiveInputs, prepareArchiveUpdate } from "@/lib/records/archive-write";
import { createArchive, databaseStatus } from "@/lib/records/indexed-archives";
import {
  archiveView, DEFAULT_STATISTICS_ARCHIVE_ID, loadStatisticsArchives, subscribeStatisticsArchiveChange, type ArchiveView,
} from "@/lib/records/solve-history";
import { useAccount } from "./account-entry";
import { BackupGraphic } from "./backup-graphic";
import { useAuth } from "./auth-provider";
import { backupTime } from "./backup-summary";

type Backup = CloudSnapshotMetadata | null;
type Confirmation = { view: ArchiveView; preview: Backup; checkInputs: () => void } & (
  { action: "upload"; commit: () => Promise<void> } | { action: "download"; name: string; replace: boolean }
);

function backupTimestamp(cloud: CloudSnapshotMetadata) {
  return getPayloadTimestamp(null, cloud.clientUpdatedAt) ?? cloud.updatedAt;
}

// Zero timed solves does not imply an empty profile.
function localRecords(view: ArchiveView): BackupExtra {
  const formulas = readFormulaExportData();
  return {
    favorites: formulas.favorites.length, progress: !!(formulas.learning.length || formulas.stats.length),
    tests: !!view.levels.length, days: !!view.practice.length,
  };
}

function otherRecords({ favorites, progress, tests, days }: BackupExtra, en: boolean) {
  if (favorites) return en ? (favorites === 1 ? "1 favorite" : favorites + " favorites") : favorites + " 项公式收藏";
  if (progress) return en ? "Algorithm progress" : "含公式进度";
  if (tests) return en ? "Daily tests" : "含每日测试";
  if (days) return en ? "Practice time" : "含练习时长";
  return en ? "Preferences" : "含偏好设置";
}

function BackupProfile({ side, name, solves, extra, timestamp }: {
  side: "local" | "cloud"; name: string; solves?: number; extra: string; timestamp: string | null;
}) {
  const { locale, t } = useLanguage();
  const en = locale === "en";
  const local = side === "local";
  return <div className="backup-profile">
    <div className="backup-location">
      <BackupGraphic side={side} />
      {local ? en ? "Local" : "本机存档" : en ? "Cloud" : "云端存档"}
    </div>
    {solves === undefined ? <strong className="backup-status" role="status">{name}</strong> : <>
      <div className="backup-count">
        <b>{solves.toLocaleString(en ? "en-US" : "zh-CN")}</b>
        <span>{en ? solves === 1 ? "solve" : "solves" : "次复原"}</span>
      </div>
      <div>
        <strong>{name}</strong>
        {extra && <small>{extra}</small>}
      </div>
      <small className="backup-time">
        <span>{local ? t("本地记录时间") : en ? "Last backup" : "上次备份"}</span>
        <span>{backupTime(timestamp, en)}</span>
      </small>
    </>}
  </div>;
}

function copyName(source: string) {
  const names = new Set(loadStatisticsArchives().map(archive => archive.name));
  let name = source;
  for (let i = 2; names.has(name); i++) name = source + " (" + i + ")";
  return name;
}

export default function BackupPanel() {
  const { user, supabase, account, refreshAccount } = useAuth();
  const en = useLanguage().locale === "en";
  const [attempt, setAttempt] = useState(0);
  const issue = useArchiveIssue();
  const ready = useArchiveReady();
  if (account === null) return <><div role="alert">{en ? "Couldn’t verify this account. Retry or sign in again." : "无法确认账号，请重试或重新登录。"}</div>
    <button type="button" className="account-text" onClick={refreshAccount}>{en ? "Retry" : "重试"}</button></>;
  if (!user || !supabase || !ready || !account) return <span role="status">…</span>;
  if (issue === "temporary" || issue === "backup") return <ArchiveRecovery issue={issue} />;
  return <BackupReview key={user.id + account.accountId + attempt} loginId={user.id} userId={account.accountId} supabase={supabase} reload={() => setAttempt(n => n + 1)} />;
}

function BackupReview({ loginId, userId, supabase, reload }: { loginId: string; userId: string; supabase: SupabaseClient; reload: () => void }) {
  const { locale, t } = useLanguage();
  const en = locale === "en";
  const { finish } = useAccount();
  const appearance = useCubeAppearance();
  const view = useSyncExternalStore(subscribeStatisticsArchiveChange, archiveView, () => undefined);
  const [cloud, setCloud] = useState<Backup>();
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const reads = useRef<AbortController | null>(null);
  const running = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    reads.current = controller;
    loadCloudSnapshotMetadata(supabase, userId, controller.signal).then(snapshot => {
      if (!controller.signal.aborted) setCloud(snapshot);
    }).catch(error => {
      if (!controller.signal.aborted) setError(error instanceof InvalidBackup ? t("云端数据格式异常，未覆盖本地数据。")
        : en ? "Couldn't read the backup." : "无法读取云端备份，请检查网络。");
    });
    return () => { reads.current = null; controller.abort(); };
  }, [supabase, userId, t, en]);

  const refresh = <button className="account-text backup-refresh" type="button" disabled={pending} onClick={reload}
    aria-label={t("刷新状态")} title={t("刷新状态")}>
    <RefreshCw size={18} />
  </button>;
  if (error && cloud !== undefined) return <>{refresh}<div role="alert">{error}</div></>;
  if (!view) return <span role="status">{t("cloud.reading")}</span>;

  const reading = cloud === undefined && !error;
  const cloudStatus = reading ? (en ? "Loading…" : "读取中…")
    : error ? (en ? "Unavailable" : "读取失败") : (en ? "No backup" : "尚未备份");
  const localName = view.archive.id === DEFAULT_STATISTICS_ARCHIVE_ID && view.archive.name === "默认存档"
    ? t("默认存档") : view.archive.name;
  const remoteName = cloud?.name || (en ? "Cloud profile" : "云端存档");
  const remoteCount = cloud?.solveCount ?? 0;
  const localExtra = view.count ? "" : otherRecords(localRecords(view), en);
  const cloudExtra = !cloud || remoteCount ? "" : otherRecords(cloud.extra, en);
  const count = (number: number, extra: string) =>
    number.toLocaleString(locale) + (en ? number === 1 ? " solve" : " solves" : " 次复原") + (extra ? (en ? ", " : "，") + extra : "");
  const changed = t("存档已变化，操作已取消。请重新确认存档。");

  async function run(action: Confirmation["action"], task: () => Promise<void>) {
    if (running.current || !reads.current) return;
    running.current = true;
    setPending(true);
    try {
      await task();
    } catch (error) {
      if (reads.current) showError(error, action);
    } finally {
      running.current = false;
      if (reads.current) setPending(false);
    }
  }

  function prepare(action: Confirmation["action"], current: ArchiveView) {
    const preview = cloud;
    if (preview === undefined || (action === "download" && !preview)) return;
    return run(action, async () => {
      const guard = guardArchiveInputs(current.archive);
      function checkInputs() {
        if (!reads.current || archiveView() !== current || databaseStatus() !== "ready") throw new ArchiveChangedError();
        guard();
      }
      if (action === "upload") {
        const { payload, blockSizes } = await exportCloudArchive(current, appearance);
        checkInputs();
        const commit = await prepareCloudSnapshot({
          supabase, userId, payload, blockSizes, preview, checkLocal: checkInputs,
          clientUpdatedAt: getLocalUserDataPackageUpdatedAt() ?? payload.exportedAt,
        });
        if (!commit) finish(en ? "Your backup is up to date." : "云端备份已是最新。");
        else setConfirmation({ action, view: current, preview, checkInputs, commit });
      } else {
        setConfirmation({ action, name: copyName(remoteName), replace: false, view: current, preview, checkInputs });
      }
    });
  }

  function confirm(choice: Confirmation) {
    return run(choice.action, async () => {
      const { preview } = choice;
      choice.checkInputs();
      const { data, error } = await supabase.auth.getUser();
      choice.checkInputs();
      if (error || data.user?.id !== loginId) {
        setError(en ? "Couldn't verify this account. Check your connection and sign in again." : "无法确认当前账号，请检查网络或重新登录。");
        return;
      }
      if (choice.action === "upload") {
        await choice.commit();
        if (reads.current) finish(en ? "Profile uploaded." : "已上传存档。");
      } else if (preview) {
        const { parsed, blockSizes } = await loadCloudSnapshot(supabase, userId, preview, reads.current?.signal);
        choice.checkInputs();
        const fields = userDataFields(parsed, backupTimestamp(preview));
        if (!choice.replace) {
          if (copyName(remoteName) !== choice.name) throw new ArchiveChangedError();
          await createArchive(choice.name, fields, blockSizes, choice.checkInputs);
          if (reads.current) finish(en ? `Downloaded as “${choice.name}”. Switch profiles in Settings.`
            : `已下载为「${choice.name}」，可在存档管理中切换。`);
        } else {
          await prepareArchiveUpdate(choice.view.archive, fields, blockSizes, choice.checkInputs)();
          if (reads.current) finish(en ? `Downloaded to “${localName}”.` : `已下载到「${localName}」。`);
        }
      }
    });
  }

  function showError(error: unknown, action: Confirmation["action"]) {
    setError(error instanceof ArchiveChangedError ? changed
      : error instanceof DOMException && error.name === "ConstraintError" ? (en ? "That profile name is already taken. Refresh and download again." : "存档名称已被占用，请刷新后重新下载。")
      : error instanceof DOMException && error.name === "QuotaExceededError" ? (en ? "Free up storage on this device and try again." : "本机存储空间不足，请清理后重试。")
      : error instanceof CloudUploadUnconfirmedError ? (en ? "Upload status unknown. Reconnect and refresh before retrying." : "暂时无法确认是否已上传。请恢复网络后先刷新状态。")
      : error instanceof InvalidBackup ? t("云端数据格式异常，未覆盖本地数据。")
      : error instanceof CloudSnapshotChangedError ? (en ? "The backup changed. Refresh before continuing." : "云端备份已变化，请刷新后重新确认。")
      : error instanceof ArchiveRollbackError ? t("无法完整恢复原数据，请先检查并导出当前存档。")
      : action === "upload" ? t("上传失败，请检查网络后重试。")
      : en ? "Couldn't download. Check your connection and free space." : "下载失败，请检查网络和本机剩余空间。");
  }

  const upload = en ? "Upload" : "上传存档";
  const download = en ? "Download" : "下载存档";
  if (confirmation) {
    if (confirmation.view !== view && !pending) return <>{refresh}<div role="alert">{changed}</div></>;
    if (confirmation.preview?.updatedAt !== cloud?.updatedAt && !pending) {
      return <>{refresh}<div role="alert">{en ? "The backup changed. Refresh before continuing." : "云端备份已变化，请刷新后重新确认。"}</div></>;
    }
    const downloading = confirmation.action === "download";
    const danger = downloading ? confirmation.replace : !!cloud;
    const localTime = getLocalUserDataPackageUpdatedAt();
    const replacingNewer = danger && cloud && localTime && (downloading
      ? isNewerTimestamp(localTime, backupTimestamp(cloud)) : isNewerTimestamp(backupTimestamp(cloud), localTime));
    const label = downloading
      ? confirmation.replace ? en ? "Overwrite local profile" : "下载并覆盖本机存档" : en ? "Download" : "确认下载"
      : cloud ? en ? "Overwrite cloud backup" : "上传并覆盖云端存档" : en ? "Upload" : "确认上传";
    const local = en ? `“${localName}” (${count(view.count, localExtra)})` : `「${localName}」（${count(view.count, localExtra)}）`;
    const remote = en ? `“${remoteName}” (${count(remoteCount, cloudExtra)})` : `「${remoteName}」（${count(remoteCount, cloudExtra)}）`;
    return <>
      {downloading && <div className="ui-setting-segments" role="group" aria-label={en ? "Download to" : "下载到本机"}>
        <button type="button" disabled={pending} aria-pressed={!confirmation.replace} className={!confirmation.replace ? "active" : ""}
          onClick={() => setConfirmation({ ...confirmation, replace: false })}>{en ? "New profile" : "新建存档"}</button>
        <button type="button" disabled={pending} aria-pressed={confirmation.replace} className={confirmation.replace ? "active" : ""}
          onClick={() => setConfirmation({ ...confirmation, replace: true })}>{en ? "Replace current" : "覆盖当前存档"}</button>
      </div>}
      <div className="backup-confirm" data-danger={danger} aria-live="polite">
        {danger ? <TriangleAlert /> : downloading ? <MonitorDown /> : <CloudUpload />}
        <div>
          <strong>{downloading ? download : upload}</strong>
          {replacingNewer && <p className="backup-warning">{downloading
            ? en ? "Your local profile is newer." : "本机存档的更新时间更晚。"
            : en ? "Your cloud backup is newer." : "云端存档的更新时间更晚。"}</p>}
          <p>{downloading
            ? confirmation.replace
              ? en ? `Replace local ${local} with cloud ${remote}? This will overwrite local records and settings and can’t be undone.`
                : `用云端${remote}覆盖本机${local}？原有记录和设置将被替换，无法撤销。`
              : en ? `Download ${remote} as “${confirmation.name}”? Your current profile “${localName}” will stay unchanged.`
                : `将云端${remote}下载为「${confirmation.name}」。本机的「${localName}」将保留。`
            : cloud
              ? en ? `Replace cloud ${remote} with local ${local}? You can’t undo this.`
                : `用本机${local}覆盖云端${remote}？原云端存档将无法找回。`
              : en ? `Upload ${local} to this account?` : `将本机${local}上传至云端？`}</p>
        </div>
      </div>
      <div className="ui-setting-actions backup-actions">
        <button className="ui-setting-action" type="button" disabled={pending}
          onClick={() => setConfirmation(undefined)}>{en ? "Cancel" : "取消"}</button>
        <button className={"ui-setting-action " + (danger ? "ui-setting-action-danger-primary" : "ui-setting-action-primary")}
          type="button" disabled={pending} onClick={() => void confirm(confirmation)}>{pending ? t("处理中") : label}</button>
      </div>
    </>;
  }

  return <>
    {refresh}
    <div className="backup-comparison" aria-busy={pending || reading}>
      <BackupProfile side="local" name={localName} solves={view.count} extra={localExtra}
        timestamp={getLocalUserDataPackageUpdatedAt()} />
      <BackupProfile side="cloud" name={cloud ? remoteName : cloudStatus}
        solves={cloud?.solveCount} extra={cloudExtra} timestamp={cloud?.updatedAt ?? null} />
    </div>
    {error && <div role="alert">{error}</div>}
    <div className="backup-actions backup-transfers">
      <button type="button" disabled={pending || cloud === undefined} onClick={() => void prepare("upload", view)}>
        <CloudUpload aria-hidden />{pending ? t("处理中") : upload}
      </button>
      <button type="button" disabled={pending || !cloud} onClick={() => void prepare("download", view)}>
        <MonitorDown aria-hidden />{download}
      </button>
    </div>
  </>;
}
