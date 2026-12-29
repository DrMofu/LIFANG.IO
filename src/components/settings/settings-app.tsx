"use client";

import { ArrowUpRight, Copy, Mail } from "lucide-react";
import { DISCORD_INVITE, QQ_GROUP } from "@/lib/community";
import settings from "@/settings.json";
import { useSettingsPopover } from "./use-settings-popover";
import { handleSettingMenuKeyDown, SettingNumber, SettingToggle } from "@/components/ui/setting-controls";
import { useSettingsDialog } from "@/components/settings/settings-dialog";
import { StableScoreSetting } from "@/components/settings/stable-score-setting";
import { saveNightMode, useNightMode } from "@/lib/settings/theme";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useNotification } from "@/components/notifications/notification-provider";
import { ArchiveRecovery, useArchiveIssue } from "@/components/records/archive-startup";
import { startWcaAuth, wcaIdentity } from "@/lib/account/wca";
import { useAuth } from "@/components/auth/auth-provider";
import { LocalDataPage } from "@/components/shell/app-shell";
import { SettingsVisitorCounts } from "@/components/shell/site-visitors";
import { PaletteSelectField } from "@/components/settings/palette-select-field";
import { ColorSelectField } from "@/components/settings/color-select-field";
import { CubeColorLegend } from "@/components/cube/cube-color-legend";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { useCubeConnection } from "@/components/connection/cube-connection-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { englishCount, profileSummary } from "@/lib/i18n/english-copy";
import { useSystemNotification } from "@/components/notifications/system-notification-dialog";
import { formatMessage, type MessageKey } from "@/lib/i18n/i18n-messages";
import {
  COLOR_LIST,
  COLOR_OPPOSITE,
  COLOR_PALETTES,
  MAX_BACK_FACE_PROJECTION_DISTANCE,
  MIN_BACK_FACE_PROJECTION_DISTANCE,
  isValidOrientation,
  type CubeRenderMaxFps,
  type CubeColor,
} from "@/lib/cube/cube-appearance";
import { CUBE_STYLES } from "@/lib/cube/cube-style";
import { mountSmartCube, type SmartCubeApi } from "@/lib/cube/smart-cube";
import { createArchive, readArchiveHistory, renameArchive } from "@/lib/records/indexed-archives";
import { ArchiveChangedError, ArchiveRollbackError, prepareArchiveDeletion } from "@/lib/records/archive-write";
import {
  emitStatisticsArchiveChange,
  archiveView,
  DEFAULT_STATISTICS_ARCHIVE_ID,
  getActiveStatisticsArchive,
  loadStatisticsArchives,
  setActiveStatisticsArchive,
  subscribeStatisticsArchiveChange,
  type StatisticsArchive,
} from "@/lib/records/solve-history";
import {
  loadAverageTimeSettings,
  saveAverageTimeSettings,
  type AverageTimeSettings,
} from "@/lib/records/average-time";
import {
  loadConsoleLoggingSettings,
  saveConsoleLoggingSettings,
  type ConsoleLoggingSettingKey,
  type ConsoleLoggingSettings,
} from "@/lib/settings/console-logging";
import {
  DEFAULT_PRACTICE_INSPECTION_SECONDS,
  MAX_PRACTICE_INSPECTION_SECONDS,
  MIN_PRACTICE_INSPECTION_SECONDS,
  loadPracticeInspectionSettings,
  normalizePracticeInspectionSettings,
  savePracticeInspectionSettings,
  type PracticeInspectionMode,
  type PracticeInspectionSettings,
} from "@/lib/training/practice-inspection";
import {
  loadCloudSnapshot,
  loadCloudSnapshotMetadata,
  saveCloudSnapshot,
  type CloudSnapshotMetadata,
} from "@/lib/account/cloud-sync";
import {
  buildUserDataExportPayload,
  cleanupDeprecatedFormulaLocalStorage,
  cleanupFormulaRecordSpeedData,
  getLocalUserDataPackageUpdatedAt,
  getPayloadTimestamp,
  hasFormulaExportData,
  isNewerTimestamp,
  parseUserDataImport,
  prepareStatisticsClear,
  prepareUserDataImport,
  readFormulaExportData,
  touchLocalUserDataPackageUpdatedAt,
  type UserDataExportPayload,
} from "@/lib/account/user-data-package";

type StatusKind = "info" | "success" | "error";
type StatusMessage = { kind: StatusKind; text: string };

const CONSOLE_LOGGING_OPTIONS: Array<{
  key: Exclude<ConsoleLoggingSettingKey, "enabled">;
  label: string;
  hint: string;
}> = [
  { key: "logSentCommands", label: "发送命令", hint: "REQUEST_HARDWARE / BATTERY / FACELETS 等设备命令" },
  { key: "logMove", label: "MOVE", hint: "真实魔方转动事件，含方向、序号和时间戳" },
  { key: "logGyro", label: "GYRO", hint: "陀螺仪四元数与角速度，高频数据" },
  { key: "logFacelets", label: "FACELETS", hint: "完整魔方状态和 Kociemba facelets 字符串" },
  { key: "logBattery", label: "BATTERY", hint: "电量回报事件" },
  { key: "logHardware", label: "HARDWARE", hint: "硬件型号、固件版本、生产日期" },
  { key: "logDisconnect", label: "DISCONNECT", hint: "蓝牙断开事件" },
];

const RENDER_FPS_OPTIONS: Array<{ value: CubeRenderMaxFps; labelKey: MessageKey }> = [
  { value: null, labelKey: "settings.fps.unlimited" },
  { value: 120, labelKey: "settings.fps.120" },
  { value: 60, labelKey: "settings.fps.60" },
  { value: 30, labelKey: "settings.fps.30" },
];

const AUTH_ERRORS: Record<string, string> = {
  error: "登录链接无效或已过期，请重新发送验证码。",
  "wca-error": "WCA 登录失败，请重试或使用邮箱登录。",
  "wca-link-error": "未能确认 WCA 绑定，请刷新页面后重试。",
  "wca-conflict": "此 WCA 账号已绑定，无法重复绑定。",
  "wca-unverified": "无法确认此 WCA 账号的邮箱。请联系站点管理员。",
};

const CLOUD_SNAPSHOT_AUTO_REFRESH_TTL_MS = 5 * 60 * 1000;

let recentCloudSnapshotMetadata: { userId: string; metadata: CloudSnapshotMetadata | null; fetchedAt: number } | null = null;

function getRecentCloudSnapshotMetadata(userId: string) {
  if (!recentCloudSnapshotMetadata || recentCloudSnapshotMetadata.userId !== userId) return null;
  if (Date.now() - recentCloudSnapshotMetadata.fetchedAt >= CLOUD_SNAPSHOT_AUTO_REFRESH_TTL_MS) return null;
  return { metadata: recentCloudSnapshotMetadata.metadata };
}

function rememberCloudSnapshotMetadata(userId: string, metadata: CloudSnapshotMetadata | null) {
  recentCloudSnapshotMetadata = { userId, metadata, fetchedAt: Date.now() };
}

export function SettingsApp() {
  return (
    <LocalDataPage className="lf-stats-app lf-settings-app">
      <SettingsContent />
    </LocalDataPage>
  );
}

function SettingsContent() {
  const { locale, setLocale, t } = useLanguage();
  const en = locale === "en";
  function profileName(archive: StatisticsArchive) {
    return archive.id === DEFAULT_STATISTICS_ARCHIVE_ID && archive.name === "默认存档" ? t("默认存档") : archive.name;
  }
  const issue = useArchiveIssue();
  const temporary = issue === "temporary" || issue === "backup";
  const { notify, startTask, finishTask } = useNotification();
  const flashStatus = useCallback((kind: StatusKind, text: string, scope = "archive") => {
    notify(kind, text, `${scope}:${text}`);
  }, [notify]);
  const { request: requestDialog, dialog: settingsDialog } = useSettingsDialog();
  const { connectionState, connectionInfo, prepareCubeReset, getFacelets, subscribeFacelets } = useCubeConnection();
  const [cubeResetPending, setCubeResetPending] = useState(false);
  const { openSystemNotification } = useSystemNotification();
  const { configured: authConfigured, loading: authLoading, user, supabase } = useAuth();
  const {
    orientation,
    cubeStyle,
    colorPaletteId,
    faceColors,
    renderMaxFps,
    backFaceProjectionEnabled,
    backFaceProjectionDistance,
    setOrientation,
    setCubeStyle,
    setColorPaletteId,
    setRenderMaxFps,
    setBackFaceProjectionEnabled,
    setBackFaceProjectionDistance,
  } = useCubeAppearance();
  const [view, setView] = useState(() => archiveView()!);
  const { count, levels: dailyLevels, practice: dailyPractice } = view;
  const [hasFormulaData, setHasFormulaData] = useState(() => hasFormulaExportData(readFormulaExportData()));
  const [statisticsArchives, setStatisticsArchives] = useState<StatisticsArchive[]>(loadStatisticsArchives);
  const [activeStatisticsArchive, setActiveStatisticsArchiveState] = useState<StatisticsArchive>(getActiveStatisticsArchive);
  const theme = useNightMode() ? "night" : "classic";
  const [averageSettings, setAverageSettings] = useState<AverageTimeSettings>(loadAverageTimeSettings);
  const [inspectionSettings, setInspectionSettings] = useState<PracticeInspectionSettings>(loadPracticeInspectionSettings);
  const [consoleLoggingSettings, setConsoleLoggingSettings] = useState<ConsoleLoggingSettings>(loadConsoleLoggingSettings);
  const [showDebugSettings, setShowDebugSettings] = useState(false);
  const [authMethod, setAuthMethod] = useState<"wca" | "email">("wca");
  const [authEmail, setAuthEmail] = useState("");
  const [authCode, setAuthCode] = useState("");
  const [authCodeSent, setAuthCodeSent] = useState(false);
  const authCodeRef = useRef<HTMLInputElement>(null);
  const [authActionPending, setAuthActionPending] = useState(false);
  const [authStatusMessage, setAuthStatusMessage] = useState<StatusMessage | null>(null);
  const [initialCloudSnapshot] = useState(() => user && getRecentCloudSnapshotMetadata(user.id));
  const [cloudSnapshotMetadata, setCloudSnapshotMetadata] = useState(initialCloudSnapshot?.metadata ?? null);
  const [cloudLoading, setCloudLoading] = useState(Boolean(user && supabase && !initialCloudSnapshot));
  const [cloudActionPending, setCloudActionPending] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importArchiveRef = useRef<StatisticsArchive | null>(null);
  const cubeMountRef = useRef<HTMLDivElement | null>(null);
  const cubeApiRef = useRef<SmartCubeApi | null>(null);

  useEffect(cleanupFormulaRecordSpeedData, []);

  useEffect(() => {
    if (authCodeSent) authCodeRef.current?.focus();
  }, [authCodeSent]);

  useEffect(() => {
    function refreshArchiveData() {
      setStatisticsArchives(loadStatisticsArchives());
      setActiveStatisticsArchiveState(getActiveStatisticsArchive());
      setView(archiveView()!);
      setHasFormulaData(hasFormulaExportData(readFormulaExportData()));
      setAverageSettings(loadAverageTimeSettings());
      setInspectionSettings(loadPracticeInspectionSettings());
      setConsoleLoggingSettings(loadConsoleLoggingSettings());
    }

    return subscribeStatisticsArchiveChange(refreshArchiveData);
  }, []);

  const getInitialProjectionDistance = useEffectEvent(() => backFaceProjectionDistance);

  useEffect(() => {
    if (!cubeMountRef.current) return;
    cubeApiRef.current = mountSmartCube(cubeMountRef.current, {
      cubeStyle,
      faceColors,
      orientation,
      maxFps: renderMaxFps,
      showBackFaceProjection: backFaceProjectionEnabled,
      backFaceProjectionDistance: getInitialProjectionDistance(),
      fitToViewport: true,
      interactionLocked: true,
      wheelZoomEnabled: false,
      pinchZoomEnabled: false,
      initialFacelets: getFacelets(),
    });
    return () => {
      const api = cubeApiRef.current;
      api?.dispose();
      if (cubeApiRef.current === api) cubeApiRef.current = null;
    };
  }, [cubeStyle, backFaceProjectionEnabled, faceColors, getFacelets, orientation, renderMaxFps]);

  useEffect(() => subscribeFacelets((facelets, signal) => {
    if (signal.source === "remote") cubeApiRef.current?.setFacelets(facelets);
  }), [subscribeFacelets]);

  useEffect(() => {
    cubeApiRef.current?.setBackFaceProjectionDistance(backFaceProjectionDistance);
  }, [backFaceProjectionDistance]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const authResult = url.searchParams.get("auth");
    if (!authResult || authLoading) return;
    const timer = window.setTimeout(() => {
      if (authResult === "error") setAuthMethod("email");
      if (authResult === "success" && user) {
        flashStatus("success", t("已登录，可以同步云端数据。"), "cloud");
      } else if (authResult === "wca-cancelled") {
        flashStatus("info", t("已取消 WCA 授权。"), "cloud");
      } else if (authResult === "wca-email") {
        flashStatus("info", t("请先查收确认邮件，验证邮箱后再登录。"), "cloud");
      } else if (Object.hasOwn(AUTH_ERRORS, authResult)) {
        setAuthStatusMessage({ kind: "error", text: t(AUTH_ERRORS[authResult]) });
      }
      url.searchParams.delete("auth");
      if (url.hash === "#cloud") document.getElementById("cloud")?.scrollIntoView({ block: "center" });
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authLoading, flashStatus, t, user]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (!supabase || !user) {
        setCloudSnapshotMetadata(null);
        setCloudLoading(false);
        return;
      }

      const recentMetadata = getRecentCloudSnapshotMetadata(user.id);
      if (recentMetadata !== null) {
        setCloudSnapshotMetadata(recentMetadata.metadata);
        setCloudLoading(false);
        return;
      }

      setCloudSnapshotMetadata(null);
      setCloudLoading(true);
      try {
        const metadata = await loadCloudSnapshotMetadata(supabase, user.id);
        if (cancelled) return;
        rememberCloudSnapshotMetadata(user.id, metadata);
        setCloudSnapshotMetadata(metadata);
      } catch {
        if (!cancelled) flashStatus("error", t("读取云端数据失败。"), "cloud");
      } finally {
        if (!cancelled) setCloudLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [supabase, user, t, flashStatus]);

  async function buildCurrentUserDataPayload() {
    const history = await readArchiveHistory(view);
    if (history.length !== count || view.archive.id !== activeArchiveId || archiveView() !== view) {
      throw new ArchiveChangedError();
    }
    return buildUserDataExportPayload({
      activeArchiveId,
      activeArchiveName,
      history,
      dailyLevels,
      dailyPractice,
      orientation,
      cubeStyle,
      colorPaletteId,
      renderMaxFps,
      backFaceProjectionEnabled,
      backFaceProjectionDistance,
      averageSettings,
      inspectionSettings,
      consoleLoggingSettings,
    });
  }

  function getCloudSnapshotTimestamp(snapshot: CloudSnapshotMetadata) {
    return (
      getPayloadTimestamp(null, snapshot.clientUpdatedAt) ??
      getPayloadTimestamp(null, snapshot.updatedAt)
    );
  }

  function archiveErrorMessage(error: unknown) {
    if (error instanceof ArchiveChangedError) return t("存档已变化，操作已取消。请重新确认存档。");
    if (error instanceof ArchiveRollbackError) return t("无法完整恢复原数据，请先检查并导出当前存档。");
    return t("本地存储空间不足或不可用，未更改存档。请检查浏览器权限或释放空间后重试。");
  }

  function handleTopChange(top: CubeColor) {
    let { front } = orientation;
    if (!isValidOrientation(top, front)) {
      front = COLOR_LIST.find((color) => isValidOrientation(top, color)) ?? "green";
    }
    setOrientation({ top, front });
  }

  function handleFrontChange(front: CubeColor) {
    if (!isValidOrientation(orientation.top, front)) return;
    setOrientation({ top: orientation.top, front });
  }

  async function handleWcaAuth() {
    if (!supabase || cloudBusy || wcaIdentity(user)) return;
    setAuthActionPending(true);
    setAuthStatusMessage(null);
    try {
      if (await startWcaAuth(supabase, user, en)) return;
    } catch {
      // Keep the existing session and email sign-in available on network errors.
    } finally {
      setAuthActionPending(false);
    }
    setAuthStatusMessage({ kind: "error", text: t(AUTH_ERRORS[user ? "wca-link-error" : "wca-error"]) });
  }

  async function sendAuthCode() {
    const email = authEmail.trim();
    if (!supabase || !email || authActionPending) return;
    setAuthActionPending(true);
    setAuthStatusMessage(null);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback${locale === "en" ? "?next=/en/settings" : ""}`,
          shouldCreateUser: true,
        },
      });
      if (error) throw error;
      setAuthCode("");
      setAuthCodeSent(true);
      const successMessage = t("验证码已发送，请查看邮箱。若未在收件箱中找到验证码，请检查垃圾邮件。");
      flashStatus("success", successMessage, "cloud");
    } catch {
      flashStatus("error", t("cloud.sendCodeFailed"), "cloud");
    } finally {
      setAuthActionPending(false);
    }
  }

  async function verifyAuthCode() {
    const email = authEmail.trim();
    const token = authCode.trim();
    if (!supabase || !email || !token || authActionPending) return;
    setAuthActionPending(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: "email",
      });
      if (error) throw error;
      setAuthCode("");
      setAuthCodeSent(false);
      setAuthStatusMessage(null);
      flashStatus("success", t("已登录，可以同步云端数据。"), "cloud");
    } catch {
      setAuthStatusMessage({ kind: "error", text: t("验证码无效或已过期。") });
    } finally {
      setAuthActionPending(false);
    }
  }

  async function signOutCloudAccount() {
    if (!supabase || authActionPending) return;
    setAuthActionPending(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setAuthMethod("wca");
      setAuthEmail("");
      setAuthCode("");
      setAuthCodeSent(false);
      setCloudSnapshotMetadata(null);
      setAuthStatusMessage(null);
      flashStatus("success", t("已退出登录，本地数据仍保留。"), "cloud");
    } catch {
      flashStatus("error", t("退出失败，请稍后重试。"), "cloud");
    } finally {
      setAuthActionPending(false);
    }
  }

  async function refreshCloudSnapshot() {
    if (!supabase || !user || cloudActionPending) return;
    setCloudLoading(true);
    const task = startTask(t("cloud.reading"), "cloud-refresh");
    try {
      const metadata = await loadCloudSnapshotMetadata(supabase, user.id);
      rememberCloudSnapshotMetadata(user.id, metadata);
      setCloudSnapshotMetadata(metadata);
      finishTask(task, "success", t("已刷新云端状态。"));
    } catch {
      finishTask(task, "error", t("读取云端数据失败。"));
    } finally {
      setCloudLoading(false);
    }
  }

  async function uploadToCloud() {
    if (!supabase || !user || cloudActionPending) return;
    setCloudActionPending(true);
    let task = startTask(t("cloud.reading"), "cloud-upload");
    try {
      const snapshot = await loadCloudSnapshot(supabase, user.id);
      if (snapshot) {
        const cloudData = parseUserDataImport(snapshot.payload);
        if (!cloudData) throw new Error("Invalid cloud data package");
        const cloudCount = cloudData.history.length;
        const localCount = count;
        if (cloudCount > localCount) {
          finishTask(task);
          const confirmed = (await requestDialog({
            title: t("上传到云端"),
            message: formatMessage(t("cloud.confirmOverwriteMoreSolves"), { cloudCount, localCount }),
            confirmLabel: t("上传到云端"),
            danger: true,
          })) !== null;
          if (!confirmed) return;
        }
      }
      task = startTask(t("cloud.uploading"), "cloud-upload");
      const payload = await buildCurrentUserDataPayload();
      const clientUpdatedAt = touchLocalUserDataPackageUpdatedAt() ?? new Date().toISOString();
      await saveCloudSnapshot({ supabase, userId: user.id, payload, clientUpdatedAt });
      const metadata = await loadCloudSnapshotMetadata(supabase, user.id);
      rememberCloudSnapshotMetadata(user.id, metadata);
      setCloudSnapshotMetadata(metadata);
      finishTask(task, "success", t("已上传当前存档到云端。"));
    } catch {
      finishTask(task, "error", t("上传失败，请检查网络后重试。"));
    } finally {
      finishTask(task);
      setCloudActionPending(false);
    }
  }

  async function downloadFromCloud() {
    if (!supabase || !user || cloudActionPending) return;
    setCloudActionPending(true);
    let task = startTask(t("cloud.reading"), "cloud-download");
    let restoring = false;
    try {
      const snapshot = await loadCloudSnapshot(supabase, user.id);
      if (!snapshot) {
        rememberCloudSnapshotMetadata(user.id, null);
        setCloudSnapshotMetadata(null);
        finishTask(task, "info", t("云端还没有可恢复的数据。"));
        return;
      }
      const metadata: CloudSnapshotMetadata = {
        payloadVersion: snapshot.payloadVersion,
        clientUpdatedAt: snapshot.clientUpdatedAt,
        updatedAt: snapshot.updatedAt,
      };
      rememberCloudSnapshotMetadata(user.id, metadata);
      setCloudSnapshotMetadata(metadata);
      const imported = parseUserDataImport(snapshot.payload);
      if (!imported) {
        finishTask(task, "error", t("云端数据格式异常，未覆盖本地数据。"));
        return;
      }
      const cloudTimestamp = getCloudSnapshotTimestamp(snapshot);
      restoring = true;
      const commit = prepareUserDataImport(imported, activeStatisticsArchive, cloudTimestamp ?? getPayloadTimestamp(snapshot.payload));
      const localTimestamp = getLocalUserDataPackageUpdatedAt() ?? new Date().toISOString();
      const confirmMessage = isNewerTimestamp(localTimestamp, cloudTimestamp)
        ? t("本地数据包更新时间晚于云端。继续恢复会覆盖较新的本地数据。是否继续？")
        : formatMessage(t("profile.confirmRestore"), { name: activeArchiveName });
      finishTask(task);
      const confirmed = (await requestDialog({ title: t("从云端恢复"), message: `${t("当前存档")}: ${activeArchiveName}\n${confirmMessage}`, confirmLabel: t("从云端恢复"), danger: true })) !== null;
      if (!confirmed) return;
      task = startTask(t("cloud.restoring"), "cloud-download");
      await commit();
      finishTask(task, "success", formatMessage(t("profile.restored"), { name: activeArchiveName }));
    } catch (error) {
      finishTask(task, "error", restoring ? archiveErrorMessage(error) : t("恢复失败，请稍后重试。"));
    } finally {
      finishTask(task);
      setCloudActionPending(false);
    }
  }

  async function exportHistory() {
    const formulas = readFormulaExportData();
    if (count === 0 && dailyLevels.length === 0 && dailyPractice.length === 0 && !hasFormulaExportData(formulas)) return;
    let payload: UserDataExportPayload;
    try {
      payload = await buildCurrentUserDataPayload();
    } catch (error) {
      flashStatus("error", archiveErrorMessage(error));
      return;
    }
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cube-user-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    flashStatus("success", formatMessage(t("profile.exported"), { name: activeArchiveName }));
  }

  function triggerImport() {
    importArchiveRef.current = activeStatisticsArchive;
    fileInputRef.current?.click();
  }

  function handleArchiveChange(archiveId: string) {
    try {
      const nextArchive = setActiveStatisticsArchive(archiveId);
      flashStatus("info", formatMessage(t("profile.switched"), { name: profileName(nextArchive) }));
    } catch (error) { flashStatus("error", archiveErrorMessage(error)); }
  }

  async function handleCreateArchive() {
    const name = await requestDialog({ title: t("创建新存档"), inputLabel: t("存档名称"), confirmLabel: t("profile.create") });
    if (!name) return;
    try {
      const archive = await createArchive(name);
      setActiveStatisticsArchive(archive.id);
      flashStatus("success", formatMessage(t("profile.created"), { name: archive.name }));
    } catch (error) { flashStatus("error", archiveErrorMessage(error)); }
  }

  async function handleRenameArchive() {
    const nextName = await requestDialog({ title: t("重命名存档"), inputLabel: t("存档名称"), initialValue: activeArchiveName, confirmLabel: t("保存") });
    if (!nextName || nextName === activeArchiveName) return;
    try {
      await renameArchive(activeArchiveId, nextName);
      flashStatus("success", formatMessage(t("profile.renamed"), { name: nextName }));
    } catch (error) { flashStatus("error", archiveErrorMessage(error)); }
  }

  async function handleImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    const archive = importArchiveRef.current;
    importArchiveRef.current = null;
    event.target.value = "";
    if (!file || !archive) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      flashStatus("error", t("解析失败：不是有效的 JSON 文件。"));
      return;
    }
    const imported = parseUserDataImport(parsed);
    if (!imported) {
      flashStatus("error", t("文件格式不对，应为 v3 用户数据导出 JSON。"));
      return;
    }
    if (!imported.history.length && !imported.dailyLevels.length && !imported.dailyPractice.length && !hasFormulaExportData(imported.formulas)) {
      flashStatus("error", t("文件中没有可识别的记录。"));
      return;
    }
    try {
      const commit = prepareUserDataImport(imported, archive, getPayloadTimestamp(parsed as UserDataExportPayload));
      const name = profileName(archive);
      const confirmed = await requestDialog({
        title: t("导入到当前存档"),
        message: `${file.name}\n${formatMessage(t("profile.confirmImport"), { name })}`,
        confirmLabel: t("导入到当前存档"), danger: true,
      });
      if (confirmed === null) return;
      await commit();
      flashStatus("success", formatMessage(t("profile.imported"), { name }));
    } catch (error) {
      flashStatus("error", archiveErrorMessage(error));
    }
  }

  async function handleArchiveDangerAction() {
    const clear = activeArchiveId === DEFAULT_STATISTICS_ARCHIVE_ID;
    if (clear && !count && !dailyLevels.length && !dailyPractice.length) return;
    try {
      const commit = clear ? prepareStatisticsClear(activeStatisticsArchive) : prepareArchiveDeletion(activeStatisticsArchive);
      const title = clear ? t("清空当前存档") : t("删除当前存档");
      const message = clear
        ? formatMessage(t("profile.confirmClear"), {
            name: activeArchiveName,
            solves: en ? englishCount(count, "solve") : count,
            tests: en ? englishCount(dailyLevels.length, "test day") : dailyLevels.length,
            days: en ? englishCount(dailyPractice.length, "day") : dailyPractice.length,
          })
        : formatMessage(t("profile.confirmDelete"), { name: activeArchiveName });
      if (await requestDialog({ title, message, confirmLabel: title, danger: true }) === null) return;
      await commit();
      flashStatus("success", clear
        ? formatMessage(t("profile.cleared"), { name: activeArchiveName })
        : formatMessage(t("profile.deleted"), { name: activeArchiveName, next: profileName(getActiveStatisticsArchive()) }));
    } catch (error) {
      flashStatus("error", archiveErrorMessage(error));
    }
  }

  function updateAverageSettings(nextSettings: AverageTimeSettings) {
    setAverageSettings(nextSettings);
    saveAverageTimeSettings(nextSettings);
    touchLocalUserDataPackageUpdatedAt();
  }

  function updateInspectionSettings(nextSettings: PracticeInspectionSettings) {
    const normalized = normalizePracticeInspectionSettings(nextSettings);
    setInspectionSettings(normalized);
    savePracticeInspectionSettings(normalized);
    touchLocalUserDataPackageUpdatedAt();
  }

  function handleInspectionModeChange(mode: PracticeInspectionMode) {
    updateInspectionSettings({ ...inspectionSettings, mode });
  }

  function handleInspectionSecondsChange(value: string) {
    const parsed = Number(value);
    updateInspectionSettings({
      ...inspectionSettings,
      seconds: Number.isFinite(parsed) ? parsed : DEFAULT_PRACTICE_INSPECTION_SECONDS,
    });
  }

  function updateConsoleLoggingSettings(nextSettings: ConsoleLoggingSettings) {
    setConsoleLoggingSettings(nextSettings);
    saveConsoleLoggingSettings(nextSettings);
    touchLocalUserDataPackageUpdatedAt();
  }

  function handleConsoleLoggingChange(key: ConsoleLoggingSettingKey, checked: boolean) {
    updateConsoleLoggingSettings({ ...consoleLoggingSettings, [key]: checked });
  }

  async function cleanupDeprecatedFormulaData() {
    const confirmed = await requestDialog({ title: t("清理弃用数据"), message: t("删除收藏、学习状态、练习统计和页面状态中已不在公式 JSON 里的公式数据。"), confirmLabel: t("清理弃用数据"), danger: true });
    if (confirmed === null) return;
    const result = cleanupDeprecatedFormulaLocalStorage();
    const removed = result.favorites + result.learning + result.stats + result.state;
    if (removed > 0) {
      touchLocalUserDataPackageUpdatedAt();
      emitStatisticsArchiveChange();
      flashStatus("success", en ? `Removed ${englishCount(removed, "obsolete algorithm record")}.` : `已清理 ${removed} 条弃用公式数据。`, "debug");
      return;
    }
    flashStatus("info", t("没有发现需要清理的弃用公式数据。"), "debug");
  }

  const activeArchiveName = profileName(activeStatisticsArchive);
  const activeArchiveId = activeStatisticsArchive.id;
  const wca = wcaIdentity(user);
  const profile = wca?.identity_data;
  const wcaName = [profile?.wca_id, profile?.preferred_username, profile?.name, profile?.full_name]
    .find((value): value is string => typeof value === "string" && !!value.trim())?.trim();
  const wcaLabel = !wcaName ? t("当前账号") : /^\d{4}[A-Z]{4}\d{2}$/i.test(wcaName) ? "WCA ID" : t("WCA 账号");
  const cloudUpdatedLabel = cloudLoading
    ? t("读取中")
    : cloudSnapshotMetadata
      ? new Date(getCloudSnapshotTimestamp(cloudSnapshotMetadata) ?? cloudSnapshotMetadata.updatedAt).toLocaleString(locale === "zh" ? "zh-CN" : "en-US", { hour12: false })
      : t("暂无云端数据");
  async function handleCubeReset() {
    const reset = prepareCubeReset();
    if (!reset) return;

    const confirmed = await requestDialog({
      title: t("settings.cube.reset"),
      detail: reset.deviceName,
      message: t("settings.cube.resetMessage"),
      confirmLabel: t("settings.cube.confirmReset"),
      danger: "primary",
    });
    if (confirmed === null) return;

    setCubeResetPending(true);
    try {
      const result = await reset.confirm();
      if (result === "success") {
        flashStatus("success", t("settings.cube.resetSuccess"), "cube-reset");
      } else {
        const key = result === "connection-changed" ? "settings.cube.connectionChanged" : "settings.cube.resetUnverified";
        flashStatus("error", t(key), "cube-reset");
      }
    } finally {
      setCubeResetPending(false);
    }
  }

  const localUpdatedAt = getLocalUserDataPackageUpdatedAt();
  const localUpdatedLabel = localUpdatedAt
    ? new Date(localUpdatedAt).toLocaleString(locale === "zh" ? "zh-CN" : "en-US", { hour12: false })
    : t("尚未记录");
  const cloudBusy = cloudLoading || cloudActionPending || authLoading || authActionPending;
  return (
    <>
      <main className="settings-main">
        <section className="settings-card ui-info-panel settings-card-appearance">
          <div className="ui-section-head settings-card-head">
            <div className="ui-section-title-line">
              <div className="ui-section-title">{t("settings.display.title")}</div>
              <div className="ui-section-kicker">APPEARANCE</div>
            </div>
          </div>
          <div className="settings-card-body settings-card-body-appearance">
            <div className="settings-preview">
              <div className="cube-mount" ref={cubeMountRef} />
              <CubeColorLegend faceColors={faceColors} className="settings-color-legend" aria-label={t("settings.colorLegend")} />
            </div>
            <div className="settings-controls">
              <div className="settings-row">
                <div className="settings-row-label" id="settings-cube-style">{t("settings.cubeStyle")}</div>
                <div className="ui-setting-segments" role="group" aria-labelledby="settings-cube-style">
                  {CUBE_STYLES.map((style) => (
                    <button
                      key={style}
                      type="button"
                      aria-pressed={cubeStyle === style}
                      className={`ui-setting-segment${cubeStyle === style ? " active" : ""}`}
                      onClick={() => setCubeStyle(style)}
                    >
                      {t(`settings.cubeStyle.${style}`)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="settings-row">
                <label className="settings-row-label" htmlFor="settings-color-palette">{t("settings.colorPalette")}</label>
                <PaletteSelectField
                  id="settings-color-palette"
                  selected={colorPaletteId}
                  onSelect={setColorPaletteId}
                />
              </div>
              <div className="settings-row">
                <label className="settings-row-label" htmlFor="settings-top-color">{t("settings.topFace")}</label>
                <ColorSelectField
                  id="settings-top-color"
                  selected={orientation.top}
                  paletteColors={COLOR_PALETTES[colorPaletteId].colors}
                  onSelect={handleTopChange}
                />
              </div>
              <div className="settings-row">
                <label className="settings-row-label" htmlFor="settings-front-color">{t("settings.frontFace")}</label>
                <ColorSelectField
                  id="settings-front-color"
                  selected={orientation.front}
                  disabledColors={[orientation.top, COLOR_OPPOSITE[orientation.top]]}
                  paletteColors={COLOR_PALETTES[colorPaletteId].colors}
                  onSelect={handleFrontChange}
                />
              </div>
              <div className="settings-projection-box">
                <SettingToggle label={t("settings.backProjection")} checked={backFaceProjectionEnabled} onChange={setBackFaceProjectionEnabled} />
                {backFaceProjectionEnabled && (
                  <label className="settings-projection-distance">
                    <span>{t("settings.projectionDistance")}</span>
                    <input
                      type="range"
                      min={MIN_BACK_FACE_PROJECTION_DISTANCE}
                      max={MAX_BACK_FACE_PROJECTION_DISTANCE}
                      step="0.05"
                      value={backFaceProjectionDistance}
                      aria-label={t("settings.backProjectionDistance")}
                      onChange={(event) => setBackFaceProjectionDistance(Number(event.target.value))}
                    />
                    <output>{backFaceProjectionDistance.toFixed(2)}</output>
                  </label>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="settings-card ui-info-panel settings-card-other">
          <div className="ui-section-head settings-card-head">
            <div className="ui-section-title-line">
              <div className="ui-section-title">{t("settings.other.title")}</div>
              <div className="ui-section-kicker">SETTINGS</div>
            </div>
          </div>
          <div className="settings-card-body settings-card-body-other">
            <div className="settings-setting-group">
              <div className="settings-inline-select-row">
                <div className="settings-setting-title">{t("settings.language.label")}</div>
                <div role="group" className="ui-setting-segments" aria-label={t("settings.language.aria")}>
                  <button
                    type="button"
                    aria-pressed={locale === "zh"} className={`ui-setting-segment${locale === "zh" ? " active" : ""}`}
                    onClick={() => setLocale("zh")}
                  >
                    {t("settings.language.zh")}
                  </button>
                  <button
                    type="button"
                    aria-pressed={locale === "en"} className={`ui-setting-segment${locale === "en" ? " active" : ""}`}
                    onClick={() => setLocale("en")}
                  >
                    {t("settings.language.en")}
                  </button>
                </div>
              </div>
            </div>

            <div className="settings-setting-group">
              <div className="settings-inline-select-row">
                <div className="settings-setting-title">{t("settings.theme.label")}</div>
                <div role="group" className="ui-setting-segments" aria-label={t("settings.theme.label")}>
                  {(["classic", "night"] as const).map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      aria-pressed={theme === choice}
                      className={`ui-setting-segment${theme === choice ? " active" : ""}`}
                      onClick={() => {
                        if (theme !== choice && !saveNightMode(choice === "night")) {
                          flashStatus("error", t("settings.theme.saveError"), "theme");
                        }
                      }}
                    >
                      {t(`settings.theme.${choice}`)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="settings-setting-group">
              <div className="settings-inline-select-row">
                <div className="settings-setting-title">{t("settings.renderFps")}</div>
                <div role="group" className="ui-setting-segments settings-render-fps-segmented" aria-label={t("settings.renderFpsAria")}>
                  {RENDER_FPS_OPTIONS.map((option) => (
                    <button
                      key={option.labelKey}
                      type="button"
                      aria-pressed={renderMaxFps === option.value} className={`ui-setting-segment${renderMaxFps === option.value ? " active" : ""}`}
                      onClick={() => setRenderMaxFps(option.value)}
                    >
                      {t(option.labelKey)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="settings-setting-group">
              <div className="settings-inline-select-row">
                <div className="settings-setting-title">{t("settings.inspection")}</div>
                <div className="settings-inspection-inline-controls">
                  <div role="group" className="ui-setting-segments settings-inspection-mode-segmented" aria-label={t("settings.inspectionMode")}>
                    {(["unlimited", "timed"] as PracticeInspectionMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={inspectionSettings.mode === mode} className={`ui-setting-segment${inspectionSettings.mode === mode ? " active" : ""}`}
                        onClick={() => handleInspectionModeChange(mode)}
                      >
                        {mode === "unlimited" ? t("settings.inspectionUnlimited") : t("settings.inspectionTimed")}
                      </button>
                    ))}
                  </div>
                  <div className="settings-inspection-seconds-control">
                    <SettingNumber className="settings-inspection-seconds-input" min={MIN_PRACTICE_INSPECTION_SECONDS} max={MAX_PRACTICE_INSPECTION_SECONDS} value={inspectionSettings.seconds} disabled={inspectionSettings.mode === "unlimited"} aria-label={t("settings.inspectionSeconds")} onCommit={(value) => handleInspectionSecondsChange(String(value))} />
                    <span aria-hidden="true">s</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="settings-setting-group">
              <StableScoreSetting key={activeArchiveId} settings={averageSettings} onSave={updateAverageSettings} />
            </div>
          </div>
        </section>

        <section id="cloud" className="settings-card ui-info-panel settings-card-cloud">
          <div className="ui-section-head settings-card-head">
            <div className="ui-section-title-line">
              <div className="ui-section-title">{t("云端同步")}</div>
              <div className="ui-section-kicker">CLOUD</div>
            </div>
          </div>
          <div className="settings-card-body settings-card-body-cloud" aria-busy={cloudBusy}>
            {!authConfigured ? (
              <div className="settings-data-note">{t("云端同步暂不可用，本地数据不受影响。")}</div>
            ) : user ? (
              <>
                <div className="settings-cloud-metrics">
                  {wca ? (
                    <>
                      <div>
                        <span>{wcaLabel}</span>
                        <b>{wcaName ?? t("WCA 账号")}</b>
                      </div>
                      {user.email && <div><span>{t("邮箱")}</span><b>{user.email}</b></div>}
                    </>
                  ) : (
                    <div className="settings-cloud-account">
                      <b>{user.email}</b>
                      <button type="button" className="ui-setting-action" onClick={handleWcaAuth} disabled={cloudBusy}>
                        {t("绑定 WCA 账号")}
                      </button>
                    </div>
                  )}
                  <div>
                    <span>{t("云端更新时间")}</span>
                    <b>{cloudUpdatedLabel}</b>
                  </div>
                  <div>
                    <span>{t("本地记录时间")}</span>
                    <b>{localUpdatedLabel}</b>
                  </div>
                  <div>
                    <span>{t("当前存档")}</span>
                    <b>{activeArchiveName}</b>
                  </div>
                </div>
                <div className="settings-cloud-actions">
                  <button type="button" className="ui-setting-action ui-setting-action-primary" onClick={uploadToCloud} disabled={cloudBusy || temporary}>{t("上传到云端")}</button>
                  <button
                    type="button"
                    className="ui-setting-action"
                    onClick={downloadFromCloud}
                    disabled={cloudBusy || temporary || !cloudSnapshotMetadata}
                  >{t("从云端恢复")}</button>
                  <button type="button" className="ui-setting-action" onClick={refreshCloudSnapshot} disabled={cloudBusy}>{t("刷新状态")}</button>
                  <button type="button" className="ui-setting-action" onClick={signOutCloudAccount} disabled={cloudActionPending || authActionPending}>{t("退出登录")}</button>
                </div>
              </>
            ) : (
              <>
                <div className="ui-setting-segments settings-auth-method" role="group" aria-label={t("登录方式")}>
                  {(["wca", "email"] as const).map(method => (
                    <button
                      key={method}
                      type="button"
                      className={authMethod === method ? "active" : ""}
                      aria-pressed={authMethod === method}
                      disabled={cloudBusy}
                      onClick={() => {
                        if (authMethod === method) return;
                        setAuthMethod(method);
                        setAuthStatusMessage(null);
                      }}
                    >
                      {method === "wca" ? <>WCA <span>{t("推荐")}</span></> : <><Mail size={15} aria-hidden />{t("邮箱")}</>}
                    </button>
                  ))}
                </div>
                {authMethod === "wca" ? (
                  <>
                    <CloudSyncGraphic />
                    <button type="button" className="ui-setting-action ui-setting-action-primary settings-wca-login"
                      onClick={handleWcaAuth} disabled={cloudBusy}>
                      {t("使用 WCA 登录")} <ArrowUpRight size={16} aria-hidden />
                    </button>
                  </>
                ) : (
                  <form className="settings-email-login" onSubmit={event => {
                    event.preventDefault();
                    if (!cloudBusy) void (authCodeSent ? verifyAuthCode() : sendAuthCode());
                  }}>
                    <label className="settings-auth-field">
                      <span>{t("邮箱")}</span>
                      <input
                        type="email" inputMode="email" autoComplete="email" required
                        value={authEmail}
                        onChange={event => {
                          setAuthEmail(event.target.value);
                          setAuthCodeSent(false);
                          setAuthCode("");
                          setAuthStatusMessage(null);
                        }}
                        placeholder="name@example.com"
                        disabled={cloudBusy}
                      />
                    </label>
                    <div className="settings-auth-field">
                      <label htmlFor="settings-email-code">{t("验证码")}</label>
                      <div className="settings-code-field">
                        <input
                          ref={authCodeRef} id="settings-email-code" type="text" inputMode="numeric"
                          autoComplete="one-time-code" required
                          value={authCode}
                          onChange={event => {
                            setAuthCode(event.target.value);
                            setAuthStatusMessage(null);
                          }}
                          placeholder={t("8 位验证码")}
                          disabled={cloudBusy || !authCodeSent}
                        />
                        <button
                          type={authCodeSent ? "button" : "submit"}
                          onClick={authCodeSent ? sendAuthCode : undefined}
                          disabled={cloudBusy}
                        >
                          {authCodeSent ? t("重新发送验证码") : t("发送验证码")}
                        </button>
                      </div>
                    </div>
                    <button type="submit" className="ui-setting-action ui-setting-action-primary"
                      disabled={cloudBusy || !authCodeSent || !authCode.trim()}>
                      {authActionPending && authCode ? t("处理中") : t("登录")}
                    </button>
                  </form>
                )}
              </>
            )}
            {authStatusMessage && (
              <div className={`settings-status settings-status-${authStatusMessage.kind}`} role="alert">
                {authStatusMessage.text}
              </div>
            )}
          </div>
        </section>

        <section className="settings-card ui-info-panel settings-card-archive">
          <div className="ui-section-head settings-card-head">
            <div className="ui-section-title-line">
              <div className="ui-section-title">{t("存档管理")}</div>
              <div className="ui-section-kicker">ARCHIVE</div>
            </div>
          </div>
          <div className="settings-card-body settings-card-body-data">
            {issue && <ArchiveRecovery issue={issue} />}
            <div className="settings-archive-controls">
              <div className="settings-archive-select-field">
                <label htmlFor="settings-statistics-archive">{t("当前存档")}</label>
                <ArchiveSelectField
                  id="settings-statistics-archive"
                  archives={statisticsArchives}
                  selected={activeArchiveId}
                  profileName={profileName}
                  summary={en ? profileSummary(count, dailyLevels.length) : `${count} ${t("次复原")}，${dailyLevels.length} ${t("天测试")}`}
                  onSelect={handleArchiveChange}
                />
              </div>
              <button type="button" className="ui-setting-action" disabled={temporary} onClick={handleCreateArchive}>{t("创建新存档")}</button>
              <button type="button" className="ui-setting-action" disabled={temporary} onClick={handleRenameArchive}>{t("重命名存档")}</button>

            </div>
            <div className="settings-data-actions">
              <button
                type="button"
                className="ui-setting-action"
                onClick={exportHistory}
                disabled={count === 0 && dailyLevels.length === 0 && dailyPractice.length === 0 && !hasFormulaData}
              >{t("导出当前存档")}</button>
              <button type="button" className="ui-setting-action" disabled={temporary} onClick={triggerImport}>{t("导入到当前存档")}</button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                style={{ display: "none" }}
                onChange={handleImportFile}
              />
            </div>
            <div className="ui-setting-actions ui-setting-divider settings-danger-actions">
              <button
                type="button"
                className="ui-setting-action ui-setting-action-danger"
                onClick={handleArchiveDangerAction}
                disabled={temporary || (activeArchiveId === DEFAULT_STATISTICS_ARCHIVE_ID && count === 0 && dailyLevels.length === 0 && dailyPractice.length === 0)}
              >
                {activeArchiveId === DEFAULT_STATISTICS_ARCHIVE_ID ? t("清空当前存档") : t("删除当前存档")}
              </button>
            </div>
          </div>
        </section>

        <div className="settings-debug-block">
          {showDebugSettings && (
            <>
              <section className="settings-card ui-info-panel settings-card-console">
                <div className="ui-section-head settings-card-head">
                  <div className="ui-section-title-line">
                    <div className="ui-section-title">{t("Console 打印管理")}</div>
                    <div className="ui-section-kicker">CONSOLE</div>
                  </div>
                  <div className="settings-current">{consoleLoggingSettings.enabled ? "ON" : "OFF"}</div>
                </div>
                <div className="settings-card-body settings-card-body-console">
                  <SettingToggle label={t("开启 Console 打印")} hint={t("打印内容进入浏览器 DevTools Console；默认关闭。")} checked={consoleLoggingSettings.enabled} onChange={(checked) => handleConsoleLoggingChange("enabled", checked)} />

                  <div className="settings-toggle-grid" aria-label={t("Console 打印类别")}>
                    {CONSOLE_LOGGING_OPTIONS.map((option) => (
                      <label key={option.key} className="settings-toggle-row">
                        <input
                          type="checkbox"
                          checked={consoleLoggingSettings[option.key]}
                          disabled={!consoleLoggingSettings.enabled}
                          onChange={(event) => handleConsoleLoggingChange(option.key, event.target.checked)}
                        />
                        <span className="settings-toggle-copy">
                          <b>{t(option.label)}</b>
                          <small>{t(option.hint)}</small>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </section>

              <section className="settings-card ui-info-panel settings-card-console settings-card-debug-tools">
                <div className="ui-section-head settings-card-head">
                  <div className="ui-section-title-line">
                    <div className="ui-section-title">{t("Debug 管理")}</div>
                    <div className="ui-section-kicker">DEBUG</div>
                  </div>
                </div>
                <div className="settings-card-body settings-card-body-console">
                  <div className="settings-debug-actions">
                    <div className="settings-debug-action-item">
                      <button type="button" className="ui-setting-action" onClick={cleanupDeprecatedFormulaData}>{t("清理弃用数据")}</button>
                      <div className="settings-data-note">{t("删除收藏、学习状态、练习统计和页面状态中已不在公式 JSON 里的公式数据。")}</div>
                    </div>
                    <div className="settings-debug-action-item">
                      <button
                        type="button"
                        className="ui-setting-action"
                        aria-haspopup="dialog"
                        onClick={openSystemNotification}
                      >
                        {t("打开系统通知")}
                      </button>
                      <div className="settings-data-note">{t("预览向用户展示的系统提示和版本更新内容。")}</div>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          <div className="settings-debug-row">
            {connectionState === "connected" && connectionInfo.canReset && (
              <button
                type="button"
                className="ui-setting-action ui-setting-action-subtle"
                disabled={cubeResetPending}
                aria-busy={cubeResetPending}
                aria-haspopup="dialog"
                onClick={handleCubeReset}
              >
                {t(cubeResetPending ? "settings.cube.resetting" : "settings.cube.reset")}
              </button>
            )}
            <button
              type="button"
              className="settings-footer-link settings-debug-toggle"
              aria-expanded={showDebugSettings}
              onClick={() => setShowDebugSettings((isVisible) => !isVisible)}
            >
              {t(showDebugSettings ? "关闭 Debug 窗口" : "开启 Debug 窗口")}
            </button>
            <div className="settings-footer">
              <SettingsVisitorCounts />
              <div className="settings-footer-links">
                <FeedbackMenu />
                <a
                  className="settings-footer-link"
                  href="https://mwhitelab.com/"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("作者：皌白")}
                </a>
              </div>
            </div>
          </div>
        </div>
      </main>

      {settingsDialog}
    </>
  );
}

const FEEDBACK_EMAIL = "mwhite@mwhitelab.com";

function CloudSyncGraphic() {
  const face = Array.from({ length: 9 }, (_, i) => (
    <rect key={i} x={(i % 3) * 12} y={Math.floor(i / 3) * 12} width="10.5" height="10.5" rx="2" />
  ));
  return (
    <svg className="settings-cloud-graphic" viewBox="0 0 244 104" aria-hidden="true">
      <g fill="currentColor">
        <g transform="matrix(1 .5 -1 .5 44 12)">{face}</g>
        <g transform="matrix(1 .5 0 1 8 31)" opacity=".35">{face}</g>
        <g transform="matrix(1 -.5 0 1 45.5 48.25)" opacity=".68">{face}</g>
        <ellipse cx="44" cy="92" rx="28" ry="3" opacity=".09" />
        <ellipse cx="194" cy="92" rx="34" ry="3" opacity=".09" />
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M94 38q26-18 53 0m0 26q-26 18-53 0" strokeDasharray="3 6" opacity=".65" />
        <path d="m139 40 9-2-2-9m-45 33-9 2 2 9" />
        <path d="M176 76a19 19 0 0 1-3-38 26 26 0 0 1 51 6 16 16 0 0 1-1 32Z"
          fill="currentColor" fillOpacity=".12" strokeWidth="3" />
        <path d="M184 40a15 15 0 0 1 14-11" opacity=".45" />
      </g>
    </svg>
  );
}

function FeedbackMenu() {
  const { locale, t } = useLanguage();
  const { notify } = useNotification();
  const { open, setOpen, trigger, panel } = useSettingsPopover(190);
  const subject = encodeURIComponent(`LiFang.io ${settings.version} ${t("问题反馈")}`);

  async function copyGroup() {
    try {
      await navigator.clipboard.writeText(QQ_GROUP);
      panel.current?.hidePopover();
      notify("success", "QQ 群号已复制");
    } catch {
      notify("error", t("复制失败，请重试"));
    }
  }

  return (
    <div onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) panel.current?.hidePopover();
    }}>
      <button type="button" ref={trigger} className="settings-footer-link"
        popoverTarget="settings-feedback" aria-expanded={open}>
        {t("问题反馈")}
      </button>
      <div id="settings-feedback" ref={panel} popover="auto" className="settings-color-menu"
        onBeforeToggle={(event) => setOpen(event.newState === "open")}>
        <a className="settings-color-option" href="https://github.com/DrMofu/LIFANG.IO/issues/new"
          target="_blank" rel="noreferrer" onClick={() => panel.current?.hidePopover()}>
          GitHub Issues <ArrowUpRight size={16} aria-hidden />
        </a>
        <a className="settings-color-option" href={`mailto:${FEEDBACK_EMAIL}?subject=${subject}`}
          onClick={() => panel.current?.hidePopover()}>
          {t("邮件反馈")} <Mail size={16} aria-hidden />
        </a>
        {locale === "zh" ? (
          <button type="button" className="settings-color-option" onClick={copyGroup}>
            QQ 群反馈 <Copy size={16} aria-hidden />
          </button>
        ) : (
          <a className="settings-color-option" href={DISCORD_INVITE}
            target="_blank" rel="noreferrer" onClick={() => panel.current?.hidePopover()}>
            Discord feedback <ArrowUpRight size={16} aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
}

function ArchiveSelectField({
  id,
  archives,
  selected,
  profileName,
  summary,
  onSelect,
}: {
  id: string;
  archives: StatisticsArchive[];
  selected: string;
  profileName(archive: StatisticsArchive): string;
  summary: string;
  onSelect(archiveId: string): void;
}) {
  const { t, locale } = useLanguage();
  const optionLabel = (name: string, counts: string) => locale === "en" ? `${name} (${counts})` : `${name}（${counts}）`;
  const [isOpen, setIsOpen] = useState(false);
  const [archiveCounts, setArchiveCounts] = useState<Record<string, { solves: number; testDays: number }>>({});
  const selectedArchive = archives.find((archive) => archive.id === selected);

  function handleSelect(archiveId: string) {
    onSelect(archiveId);
    setIsOpen(false);
  }

  return (
    <div
      className={`settings-palette-select-wrap settings-archive-select-wrap${isOpen ? " open" : ""}`}
      onKeyDown={(event) => handleSettingMenuKeyDown(event, () => setIsOpen(false))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
      }}
    >
      <button
        id={id}
        type="button"
        className="settings-palette-trigger"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? `${id}-menu` : undefined}
        onClick={() => {
          if (!isOpen) {
            setArchiveCounts(Object.fromEntries(archives.map((archive) => [archive.id, {
              solves: archiveView(archive.id)?.count ?? 0,
              testDays: archiveView(archive.id)?.levels.length ?? 0,
            }])));
          }
          setIsOpen((current) => !current);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsOpen(false);
        }}
      >
        <span className="settings-color-select-label">{optionLabel(selectedArchive ? profileName(selectedArchive) : t("默认存档"), summary)}</span>
      </button>
      {isOpen && (
        <div id={`${id}-menu`} className="settings-color-menu settings-palette-menu" role="listbox" aria-labelledby={id}>
          {archives.map((archive) => {
            const isSelected = selected === archive.id;
            const counts = archiveCounts[archive.id];
            const archiveSummary = isSelected ? summary : locale === "en" ? profileSummary(counts?.solves ?? 0, counts?.testDays ?? 0) : `${counts?.solves ?? 0} ${t("次复原")}，${counts?.testDays ?? 0} ${t("天测试")}`;
            return (
              <button
                key={archive.id}
                type="button"
                className={`settings-color-option settings-palette-option${isSelected ? " selected" : ""}`}
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(archive.id)}
              >
                <span>{optionLabel(profileName(archive), archiveSummary)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
