"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronRight, Cloud, FolderOpen, Globe2, LogOut, Moon, Pencil, Sun, X } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useLanguage } from "@/components/i18n/language-provider";
import { useArchiveIssue, useArchiveReady } from "@/components/records/archive-startup";
import { localizedPath } from "@/lib/i18n/i18n";
import { archiveView, DEFAULT_STATISTICS_ARCHIVE_ID, subscribeStatisticsArchiveChange } from "@/lib/records/solve-history";
import { searchBlocked } from "@/lib/search/client";
import { saveNightMode, useNightMode } from "@/lib/settings/theme";
import { Avatar, useAccount, useProfile, type Panel } from "./account-entry";
import { useAuth } from "./auth-provider";
import { useBackupSummary } from "./backup-summary";
import { AccountDetails, EditProfile, Login } from "./account-forms";

const Backup = dynamic(() => import("./backup-panel"), { loading: () => <span role="status">…</span> });

function AccountMenu() {
  const { locale, setLocale, t } = useLanguage();
  const en = locale === "en";
  const { user, supabase, configured, loading } = useAuth();
  const { open, finish } = useAccount();
  const profile = useProfile();
  const backup = useBackupSummary();
  const ready = useArchiveReady();
  const issue = useArchiveIssue();
  const temporary = issue === "temporary" || issue === "backup";
  const archive = useSyncExternalStore(subscribeStatisticsArchiveChange, archiveView, () => undefined)?.archive;
  const name = archive?.id === DEFAULT_STATISTICS_ARCHIVE_ID && archive.name === "默认存档" ? t("默认存档") : archive?.name;
  const dark = useNightMode();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dragStart = useRef<number | null>(null);

  async function signOut() {
    if (!supabase || !user || busy) return;
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user.id !== user.id) throw new Error();
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      finish(en ? "Signed out. Local profiles are still on this device." : "已退出登录，本机存档仍保留。");
    } catch {
      setBusy(false);
      setError(en ? "Couldn't sign out. Please try again." : "退出登录失败，请重试。");
    }
  }

  const hint = temporary ? (en ? "Temporary storage, export now" : "当前为临时存储，请及时导出")
    : user ? profile.detail : !configured ? (en ? "Saved on this device" : "存档保存在本机")
    : en ? "Sign in to back up" : "登录后可备份当前存档";
  const archiveHref = localizedPath("/settings#archives", locale);
  return <div className="account-menu">
    <button type="button" className="account-handle" aria-label={en ? "Close" : "关闭"} onClick={() => open(null)}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        dragStart.current = event.clientY;
      }}
      onPointerUp={event => {
        if (dragStart.current !== null && event.clientY - dragStart.current > 40) open(null);
        dragStart.current = null;
      }}
      onPointerCancel={() => { dragStart.current = null; }} />
    <div className="account-identity">
      {!user && !loading ? <button type="button" className="account-edit-avatar" title={en ? "Edit profile" : "编辑资料"}
        aria-label={en ? "Edit profile" : "编辑资料"}
        onClick={() => open("edit")}>
        <Avatar {...profile} /><Pencil size={15} aria-hidden />
      </button> : <Avatar {...profile} loading={loading} />}
      <button type="button" className="account-summary" disabled={busy || loading}
        onClick={() => open(!configured ? "edit" : "account")}>
        <span className="account-lines">
          <strong>{loading ? "…" : !user && profile.nickname ? profile.name + (en ? " (Guest)" : "（游客）") : profile.name}</strong>
          {!loading && hint && <small>{hint}</small>}
        </span>
        {!loading && (user
          ? <span className="account-text">{en ? "Manage" : "管理账号"}<ChevronRight size={15} /></span>
          : configured ? <span className="ui-setting-action ui-setting-action-primary">{t("登录")}</span>
          : <span className="account-text">{en ? "Edit" : "编辑"}</span>)}
      </button>
    </div>
    <Link className="account-row" href={archiveHref} onNavigate={() => {
      open(null);
      document.getElementById("archives")?.scrollIntoView({ block: "center" });
    }}>
      <FolderOpen />{en ? "Local profiles" : "本机存档"}
      <span>{temporary ? (en ? "Export" : "导出恢复数据") : ready ? name : "…"}</span><ChevronRight />
    </Link>
    {user && <button className="account-row" type="button" onClick={() => open("backup")} disabled={busy}>
      <Cloud />{en ? "Cloud backup" : "云端备份"}<span>{backup}</span><ChevronRight />
    </button>}
    <div className="account-preferences">
      <div className="account-row">
        {dark ? <Moon /> : <Sun />}{en ? "Theme" : "主题"}
        <div className="ui-setting-segments" role="group" aria-label={t("settings.theme.label")}>
          {(["classic", "night"] as const).map(choice => {
            const selected = dark === (choice === "night");
            return <button type="button" key={choice} className={selected ? "active" : ""} aria-pressed={selected}
              onClick={() => setError(saveNightMode(choice === "night") ? "" : t("settings.theme.saveError"))}>
              {t(`settings.theme.${choice}`)}
            </button>;
          })}
        </div>
      </div>
      <div className="account-row">
        <Globe2 />{t("settings.language.label")}
        <div className="ui-setting-segments" role="group" aria-label={t("settings.language.aria")}>
          {(["zh", "en"] as const).map(lang => <button key={lang} type="button" lang={lang}
            className={locale === lang ? "active" : ""} aria-pressed={locale === lang}
            onClick={() => { if (locale !== lang) { open(null); setLocale(lang); } }}>
            {lang === "zh" ? "中文" : "EN"}
          </button>)}
        </div>
      </div>
    </div>
    {user && <button className="account-row account-signout" type="button" disabled={busy} onClick={signOut}>
      <LogOut />{t("退出登录")}
    </button>}
    {error && <div role="alert">{error}</div>}
  </div>;
}

export default function AccountDialog({ panel }: { panel: Panel }) {
  const { user, loading } = useAuth();
  const { open } = useAccount();
  const en = useLanguage().locale === "en";
  const ref = useRef<HTMLDialogElement>(null);
  const menu = panel === "menu";
  const [emailLogin, setEmailLogin] = useState(false);
  const title = menu ? (en ? "Account menu" : "账号菜单")
    : loading ? "…" : panel === "edit" ? (en ? "Edit profile" : "编辑资料")
    : !user && emailLogin ? (en ? "Sign in with email" : "邮箱登录")
    : !user ? (en ? "Sign in to LiFang" : "登录立方")
    : panel === "backup" ? (en ? "Cloud backup" : "云端备份") : (en ? "Manage account" : "管理账号");

  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (searchBlocked()) {
      open(null);
      return;
    }
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = ref.current!;
    const dismiss = () => open(null);
    window.addEventListener("popstate", dismiss);
    dialog.focus({ preventScroll: true });
    return () => window.removeEventListener("popstate", dismiss);
  }, [panel, open]);

  return <dialog ref={ref} className="account-dialog" data-panel={panel} aria-label={title}
    onClose={event => { if (!event.currentTarget.open) open(null); }}
    onClick={event => { if (event.target === event.currentTarget) open(null); }}
    onKeyDown={event => event.stopPropagation()} onKeyUp={event => event.stopPropagation()}>
    <div className="account-body" key={user?.id ?? "guest"}>
      {menu ? <AccountMenu /> : <>
        <header className="account-heading">
          <h2>{title}</h2>
          <button type="button" aria-label={en ? "Close" : "关闭"} onClick={() => open(null)}><X size={20} /></button>
        </header>
        {loading ? null : panel === "edit" ? <EditProfile /> : !user ? <Login emailLogin={emailLogin} onEmailLogin={setEmailLogin} /> :
          panel === "backup" ? <Backup /> : <AccountDetails />}
      </>}
    </div>
  </dialog>;
}
