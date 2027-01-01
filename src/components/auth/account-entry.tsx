"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { UserRound } from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import { useNotification } from "@/components/notifications/notification-provider";
import { validPhoto } from "@/lib/account/avatar";
import { isProvider, loginIdentity, loginMethod, matchesMethod, methodConflict, oauthMessage, providerName } from "@/lib/account/oauth";
import { withoutLocale } from "@/lib/i18n/i18n";
import { searchBlocked, useSearchTarget } from "@/lib/search/client";
import { useAuth } from "./auth-provider";

const AccountDialog = dynamic(() => import("./account-dialog"), { ssr: false });
export type Panel = "menu" | "account" | "edit" | "backup";
type Profile = { nickname?: string; photo?: string };
const AccountContext = createContext<{
  open: (panel: Panel | null) => void;
  panel: Panel | null;
  revision: number;
  finish: (message: string) => void;
} | null>(null);

export function useAccount() {
  const context = useContext(AccountContext);
  if (!context) throw new Error("Missing AccountProvider");
  return context;
}

const returnKey = "lifang-oauth-return";
const legacyKey = "lifang-wca-return";
export function rememberAccountPage() {
  try {
    sessionStorage.setItem(returnKey, JSON.stringify({ href: location.href, time: Date.now() }));
  } catch { /* The callback can always land on Settings. */ }
}

function takeAccountPage() {
  try {
    const value = sessionStorage.getItem(returnKey) ?? sessionStorage.getItem(legacyKey);
    sessionStorage.removeItem(legacyKey);
    sessionStorage.removeItem(returnKey);
    if (!value) return;
    const { href, time } = JSON.parse(value);
    const url = new URL(href);
    if (url.origin === location.origin && !url.pathname.startsWith("//") &&
        !url.searchParams.has("auth") && Date.now() - time < 15 * 60_000) {
      return url.pathname + url.search + url.hash;
    }
  } catch { /* Ignore an expired or inaccessible return address. */ }
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const { loading, user } = useAuth();
  const { t, locale } = useLanguage();
  const { notify } = useNotification();
  const pathname = usePathname();
  const router = useRouter();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [result, setResult] = useState({ revision: 0, message: "" });
  useEffect(() => {
    if (!result.message) return;
    // Notifications are suppressed while a modal is open. Wait for the
    // dialog removal to reach the notification provider's mutation observer.
    const frame = requestAnimationFrame(() => notify("success", result.message, "account"));
    return () => cancelAnimationFrame(frame);
  }, [result, notify]);
  const open = useCallback((next: Panel | null) => {
    if (next === null || !searchBlocked()) setPanel(next);
    else notify("info", locale === "en" ? "Finish your attempt before opening the account menu." : "请先结束当前练习再打开账号菜单。", "account");
  }, [locale, notify]);
  const value = useMemo(() => ({
    panel, revision: result.revision, open,
    finish(message: string) {
      setPanel(null);
      setResult(previous => ({ revision: previous.revision + 1, message }));
    },
  }), [panel, result.revision, open]);

  useSearchTarget(url => {
    if (withoutLocale(url.pathname) !== "/settings") return false;
    const target = url.searchParams.get("panel");
    if (target === "account" || target === "backup") {
      open(target);
      return true;
    }
    if (target === "archives" && url.pathname === pathname) {
      document.getElementById("archives")?.scrollIntoView({ block: "center" });
      return true;
    }
    return false;
  });

  useEffect(() => {
    if (loading || withoutLocale(pathname) !== "/settings") return;
    const url = new URL(location.href);
    const result = url.searchParams.get("auth");
    const target = url.searchParams.get("panel");
    if (!result && target !== "account" && target !== "backup") return;
    const timer = window.setTimeout(() => {
      if (!result) {
        url.searchParams.delete("panel");
        setPanel(target === "backup" ? "backup" : "account");
      } else {
        url.searchParams.delete("auth");
        const back = url.hash === "#cloud" ? takeAccountPage() : undefined;
        const [id, reason] = result.split("-");
        if (result === "linked-proof" && user) setPanel("account");
        else if (result === "success" && user) setPanel("menu");
        else if (result === "conflict") notify("error", methodConflict(locale === "en"));
        else if (isProvider(id)) {
          notify(reason === "cancelled" || reason === "email" ? "info" : "error", oauthMessage(id, reason, locale === "en"));
        } else if (result === "error") notify("error", t("登录链接无效或已过期，请重新发送验证码。"));
        else notify("error", locale === "en" ? "Please sign in again." : "请重新登录。");
        if (back) {
          router.replace(back, { scroll: false });
          return;
        }
      }
      window.history.replaceState(window.history.state, "", url);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loading, locale, notify, pathname, router, t, user]);

  return <AccountContext.Provider value={value}>
    {children}
    {panel && <AccountDialog panel={panel} />}
  </AccountContext.Provider>;
}

const changeEvent = "lifang:profile";
function subscribeProfile(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(changeEvent, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(changeEvent, notify);
  };
}

function readProfile(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function parseProfile(raw: string | null): Profile {
  if (!raw) return {};
  try {
    const { nickname, photo } = JSON.parse(raw);
    return {
      nickname: typeof nickname === "string" ? nickname.trim().slice(0, 24) : undefined,
      photo: validPhoto(photo) ? photo : undefined,
    };
  } catch { return {}; }
}

export function useProfile() {
  const { user, account } = useAuth();
  const { locale } = useLanguage();
  const key = "lifang-profile:" + (account?.accountId ?? user?.id ?? "guest");
  const raw = useSyncExternalStore(subscribeProfile, () => readProfile(key), () => null);
  const profile = useMemo(() => parseProfile(raw), [raw]);
  const sharedEmail = matchesMethod(user, "google");
  const method = sharedEmail ? "google" : loginMethod(user);
  const info = method && method !== "email" ? loginIdentity(user, method)?.identity_data : null;
  const names = [info?.name, info?.full_name, info?.global_name, info?.preferred_username, info?.wca_id]
    .filter((s): s is string => typeof s === "string" && !!s.trim() && !s.includes("@"));
  const wcaId = method === "wca" ? names.find(s => /^\d{4}[A-Z]{4}\d{2}$/i.test(s)) : null;
  const displayName = names.find(s => s !== wcaId);
  const email = user?.email;
  const masked = email?.replace(/^(.{1,2})[^@]*@/, "$1•••@");
  const guest = locale === "en" ? "Guest" : "游客";
  const fallback = user ? (displayName || wcaId || (locale === "en" ? "My account" : "我的账号")) : guest;
  const platform = method && method !== "email" ? providerName[method] : "";
  const fallbackInitial = Array.from(displayName || email || wcaId || platform)[0]?.toUpperCase();
  return {
    nickname: profile.nickname, fallback, fallbackInitial, name: profile.nickname || fallback,
    photo: !user ? profile.photo : account?.avatarVersion === null ? profile.photo : account?.photo,
    initial: Array.from(profile.nickname || "")[0]?.toUpperCase() || fallbackInitial,
    method, sharedEmail, identifier: wcaId || (method === "wca" && displayName) || email || displayName,
    detail: wcaId || masked || platform,
    save(next: Profile) {
      if (raw !== readProfile(key)) return false;
      try {
        localStorage.setItem(key, JSON.stringify(next));
        window.dispatchEvent(new Event(changeEvent));
        return true;
      } catch { return false; }
    },
  };
}

export function Avatar({ photo, initial, loading }: { photo?: string; initial?: string; loading?: boolean }) {
  return <span className="account-avatar" data-initial={!!initial} aria-hidden="true">
    {!loading && (photo
      ? <span className="account-photo" style={{ backgroundImage: `url("${photo}")` }} />
      : initial || <UserRound size={20} strokeWidth={1.7} />)}
  </span>;
}

export function AccountButton() {
  const { locale } = useLanguage();
  const { panel, open } = useAccount();
  const { loading } = useAuth();
  const profile = useProfile();
  return <button type="button" className="account-trigger" aria-haspopup="dialog" aria-expanded={!!panel}
    aria-label={locale === "en" ? "Account menu" : "账号菜单"} onClick={() => open("menu")}>
    <Avatar {...profile} loading={loading} />
  </button>;
}
