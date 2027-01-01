"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronRight, Cloud, CloudUpload, FolderPlus, Laptop, RefreshCw, TriangleAlert } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useLanguage } from "@/components/i18n/language-provider";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { ArchiveRecovery, useArchiveIssue, useArchiveReady } from "@/components/records/archive-startup";
import { CloudSnapshotChangedError, loadCloudSnapshot, loadCloudSnapshotMetadata, saveCloudSnapshot } from "@/lib/account/cloud-sync";
import { exportArchive } from "@/lib/account/export-archive";
import {
  getLocalUserDataPackageUpdatedAt, getPayloadTimestamp, isNewerTimestamp, parseUserDataImport, prepareUserDataImport, readFormulaExportData, userDataFields,
  type ParsedUserDataImport,
} from "@/lib/account/user-data-package";
import { ArchiveChangedError, ArchiveRollbackError } from "@/lib/records/archive-write";
import { createArchive, databaseStatus } from "@/lib/records/indexed-archives";
import {
  archiveView, DEFAULT_STATISTICS_ARCHIVE_ID, loadStatisticsArchives, subscribeStatisticsArchiveChange, type ArchiveView,
} from "@/lib/records/solve-history";
import { useAccount } from "./account-entry";
import { useAuth } from "./auth-provider";
import { backupTime } from "./backup-summary";

class InvalidBackup extends Error {}

async function readBackup(supabase: SupabaseClient, userId: string) {
  const snapshot = await loadCloudSnapshot(supabase, userId);
  if (!snapshot) return null;
  const data = parseUserDataImport(snapshot.payload);
  if (!data || data.version !== snapshot.payloadVersion || !Number.isFinite(Date.parse(snapshot.updatedAt))) {
    throw new InvalidBackup();
  }
  const name = snapshot.payload.archive?.name;
  return {
    name: typeof name === "string" ? name.trim() : "",
    updatedAt: snapshot.updatedAt,
    timestamp: getPayloadTimestamp(null, snapshot.clientUpdatedAt) ?? snapshot.updatedAt,
    data,
  };
}

type Backup = Awaited<ReturnType<typeof readBackup>>;
type Confirmation = { view: ArchiveView } & (
  { action: "upload" } | { action: "copy"; name: string } | { action: "replace"; commit: () => Promise<void> }
);

// Zero timed solves does not imply an empty profile.
function otherRecords(formulas: ParsedUserDataImport["formulas"], tests: number, days: number, en: boolean) {
  const favorites = formulas.favorites.length;
  if (favorites) return en ? (favorites === 1 ? "1 favorite" : favorites + " favorites") : favorites + " 项公式收藏";
  if (formulas.learning.length || formulas.stats.length) return en ? "Algorithm progress" : "含公式进度";
  if (tests) return en ? "Daily tests" : "含每日测试";
  if (days) return en ? "Practice time" : "含练习时长";
  return en ? "Preferences" : "含偏好设置";
}

function copyName(source: string) {
  const names = new Set(loadStatisticsArchives().map(archive => archive.name));
  let name = source;
  for (let i = 2; names.has(name); i++) name = source + " (" + i + ")";
  return name;
}

export default function BackupPanel() {
  const { user, supabase } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const issue = useArchiveIssue();
  const ready = useArchiveReady();
  if (!user || !supabase || !ready) return <span role="status">…</span>;
  if (issue === "temporary" || issue === "backup") return <ArchiveRecovery issue={issue} />;
  return <BackupReview key={attempt} userId={user.id} supabase={supabase} reload={() => setAttempt(n => n + 1)} />;
}

function BackupReview({ userId, supabase, reload }: { userId: string; supabase: SupabaseClient; reload: () => void }) {
  const { locale, t } = useLanguage();
  const en = locale === "en";
  const { finish } = useAccount();
  const appearance = useCubeAppearance();
  const view = useSyncExternalStore(subscribeStatisticsArchiveChange, archiveView, () => undefined);
  const [cloud, setCloud] = useState<Backup>();
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const mounted = useRef(false);

  useEffect(() => {
    let stale = false;
    mounted.current = true;
    readBackup(supabase, userId).then(snapshot => {
      if (!stale) setCloud(snapshot);
    }).catch(error => {
      if (!stale) setError(error instanceof InvalidBackup ? t("云端数据格式异常，未覆盖本地数据。")
        : en ? "Couldn't read the backup." : "无法读取云端备份，请检查网络。");
    });
    return () => { stale = true; mounted.current = false; };
  }, [supabase, userId, t, en]);

  const refresh = <button className="account-text" type="button" onClick={reload}>
    <RefreshCw size={15} />{t("刷新状态")}
  </button>;
  if (error) return <><div role="alert">{error}</div>{refresh}</>;
  if (cloud === undefined || !view) return <span role="status">{t("cloud.reading")}</span>;

  const localName = view.archive.id === DEFAULT_STATISTICS_ARCHIVE_ID && view.archive.name === "默认存档"
    ? t("默认存档") : view.archive.name;
  const remoteName = cloud?.name || (en ? "Cloud backup" : "云端备份");
  const remoteCount = cloud?.data.history.length ?? 0;
  const localExtra = view.count ? "" : otherRecords(readFormulaExportData(), view.levels.length, view.practice.length, en);
  const cloudExtra = !cloud || remoteCount ? "" : otherRecords(cloud.data.formulas, cloud.data.dailyLevels.length, cloud.data.dailyPractice.length, en);
  const count = (number: number, extra: string) =>
    (en ? number === 1 ? "1 solve" : number + " solves" : number + " 次复原") + (extra ? " · " + extra : "");
  const changed = t("存档已变化，操作已取消。请重新确认存档。");

  function prepare(action: Confirmation["action"], current: ArchiveView) {
    try {
      if (action === "upload") setConfirmation({ action, view: current });
      if (cloud && action === "copy") setConfirmation({ action, name: copyName(remoteName), view: current });
      if (cloud && action === "replace") {
        // Capture local revisions and original preference strings before confirmation.
        const commit = prepareUserDataImport(cloud.data, current.archive, cloud.timestamp);
        setConfirmation({ action, view: current, commit });
      }
    } catch { setError(changed); }
  }

  async function confirm(choice: Confirmation, preview: Backup) {
    if (pending) return;
    setPending(true);
    function checkLocal() {
      if (!mounted.current || archiveView() !== choice.view || databaseStatus() !== "ready") throw new ArchiveChangedError();
    }
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error || data.user?.id !== userId) {
        setError(en ? "Couldn't verify this account. Check your connection and sign in again." : "无法确认当前账号，请检查网络或重新登录。");
        return;
      }
      checkLocal();
      if (choice.action === "upload") {
        const payload = await exportArchive(choice.view, localName, appearance);
        checkLocal();
        await saveCloudSnapshot({
          supabase, userId, payload, clientUpdatedAt: getLocalUserDataPackageUpdatedAt() ?? payload.exportedAt,
          expectedUpdatedAt: preview?.updatedAt ?? null,
        });
        if (mounted.current) finish(en ? "Profile backed up." : "已备份当前存档。");
      } else if (preview) {
        const latest = await loadCloudSnapshotMetadata(supabase, userId);
        if (latest?.updatedAt !== preview.updatedAt) throw new CloudSnapshotChangedError();
        checkLocal();
        if (choice.action === "copy") {
          if (copyName(remoteName) !== choice.name) throw new ArchiveChangedError();
          await createArchive(choice.name, userDataFields(preview.data, preview.timestamp));
          if (mounted.current) finish(en ? `Created “${choice.name}”. Switch profiles in Settings.`
            : `已恢复为「${choice.name}」，可在存档管理中切换。`);
        } else {
          await choice.commit();
          if (mounted.current) finish(en ? `Restored “${localName}”.` : `已恢复到「${localName}」。`);
        }
      }
    } catch (error) {
      setError(error instanceof ArchiveChangedError ? changed
        : error instanceof CloudSnapshotChangedError ? (en ? "The backup changed. Refresh before continuing." : "云端备份已变化，请刷新后重新确认。")
        : error instanceof ArchiveRollbackError ? t("无法完整恢复原数据，请先检查并导出当前存档。")
        : choice.action === "upload" ? t("上传失败，请检查网络后重试。")
        : en ? "Couldn't restore. Check your connection and free space." : "恢复失败，请检查网络和本机剩余空间。");
    } finally { setPending(false); }
  }

  const copy = en ? "Restore as new profile" : "恢复为新存档";
  const upload = en ? "Back up current profile" : "备份当前存档";
  const replace = en ? "Replace local profile" : "覆盖当前存档";
  if (confirmation) {
    if (confirmation.view !== view && !pending) return <><div role="alert">{changed}</div>{refresh}</>;
    const copying = confirmation.action === "copy";
    const uploading = confirmation.action === "upload";
    const danger = !!cloud && !copying;
    const localNewer = confirmation.action === "replace" && isNewerTimestamp(getLocalUserDataPackageUpdatedAt(), cloud?.timestamp);
    const label = copying ? copy : !uploading ? replace : cloud ? (en ? "Replace cloud backup" : "替换云端备份") : upload;
    const local = en ? `“${localName}” (${count(view.count, localExtra)})` : `「${localName}」（${count(view.count, localExtra)}）`;
    const remote = en ? `“${remoteName}” (${count(remoteCount, cloudExtra)})` : `「${remoteName}」（${count(remoteCount, cloudExtra)}）`;
    return <>
      <div className="backup-confirm" data-danger={danger}>
        {danger ? <TriangleAlert /> : copying ? <FolderPlus /> : <CloudUpload />}
        <div>
          <strong>{label}</strong>
          {localNewer && <p className="backup-warning">{en ? "Your local profile has a newer timestamp." : "本机存档的更新时间更晚。"}</p>}
          <p>{copying
            ? en ? `Restore ${remote} as “${confirmation.name}”? Your local profile “${localName}” and the cloud backup will be kept.`
              : `将云端${remote}恢复为「${confirmation.name}」。本机的「${localName}」和云端备份都会保留。`
            : !uploading
            ? en ? `Replace local ${local} with cloud ${remote}? Existing local records and settings will be lost.`
              : `用云端${remote}覆盖本机${local}？当前存档的原有记录和设置将被替换，无法撤销。`
            : cloud
            ? en ? `Replace cloud ${remote} with local ${local}? You can’t undo this.`
              : `用本机${local}替换云端${remote}？原云端备份将无法找回。`
            : en ? `Back up ${local} to this account?` : `将本机${local}备份到当前账号？`}</p>
        </div>
      </div>
      <div className="ui-setting-actions">
        <button className="ui-setting-action" type="button" disabled={pending}
          onClick={() => setConfirmation(undefined)}>{en ? "Cancel" : "取消"}</button>
        <button className={"ui-setting-action " + (danger ? "ui-setting-action-danger-primary" : "ui-setting-action-primary")}
          type="button" disabled={pending} onClick={() => void confirm(confirmation, cloud)}>{pending ? t("处理中") : label}</button>
      </div>
    </>;
  }

  return <>
    <div className="backup-comparison">
      <div>
        <small><Laptop />{en ? "On device" : "本机存档"}</small>
        <strong>{localName}</strong>
        <div><b>{view.count}</b> {en ? view.count === 1 ? "solve" : "solves" : "次复原"}</div>
        {localExtra && <small>{localExtra}</small>}
        <small>{backupTime(getLocalUserDataPackageUpdatedAt(), en)}</small>
      </div>
      <div>
        <small><Cloud />{en ? "Cloud" : "账号云端"}</small>
        <strong>{cloud ? remoteName : en ? "No backup" : "尚未备份"}</strong>
        {cloud && <>
          <div><b>{remoteCount}</b> {en ? remoteCount === 1 ? "solve" : "solves" : "次复原"}</div>
          {cloudExtra && <small>{cloudExtra}</small>}
          <small>{backupTime(cloud.updatedAt, en)}</small>
        </>}
      </div>
    </div>
    <div className="ui-setting-stack">
      {cloud && <button type="button" className="backup-choice" onClick={() => prepare("copy", view)}>
        <FolderPlus /><span>{copy}<small>{en ? `Keep “${localName}” on this device` : `保留本机的「${localName}」`}</small></span><ChevronRight />
      </button>}
      <button type="button" className="backup-choice" onClick={() => prepare("upload", view)}>
        <CloudUpload /><span>{upload}{cloud && <small>{en ? `Replaces “${remoteName}” in the cloud` : `将替换云端的「${remoteName}」`}</small>}</span><ChevronRight />
      </button>
    </div>
    <div className="backup-more">
      {refresh}
      {cloud && <button type="button" className="account-text" onClick={() => prepare("replace", view)}>
        {en ? "Restore over local profile…" : "恢复到当前存档…"}
      </button>}
    </div>
  </>;
}
