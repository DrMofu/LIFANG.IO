"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import { enabledProviders, methodConflict, oauthMessage, providerName, startOAuth, verifyEmail, type LoginProvider } from "@/lib/account/oauth";
import { createEmailVerifier, loadProviders } from "@/lib/account/supabase-client";
import { searchBlocked } from "@/lib/search/client";
import { Avatar, rememberAccountPage, useAccount, useProfile } from "./account-entry";
import { useAuth } from "./auth-provider";
import { LoginMark } from "./login-mark";

export function Login({ emailLogin, onEmailLogin }: { emailLogin: boolean; onEmailLogin: (value: boolean) => void }) {
  const { supabase } = useAuth();
  const { open } = useAccount();
  const { t, locale } = useLanguage();
  const en = locale === "en";
  const [providers, setProviders] = useState(() => enabledProviders(null));
  const [pending, setPending] = useState<LoginProvider | null>(null);
  const mounted = useRef(false);
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const codeRef = useRef<HTMLInputElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4000);
    loadProviders(controller.signal).then(list => {
      if (!controller.signal.aborted) setProviders(list);
    }).catch(() => { /* Keep WCA and email available offline. */ });
    const reset = () => setPending(null);
    window.addEventListener("pageshow", reset);
    return () => {
      mounted.current = false;
      controller.abort();
      window.clearTimeout(timeout);
      window.removeEventListener("pageshow", reset);
    };
  }, []);

  useEffect(() => {
    if (emailLogin && !busy) (sent ? codeRef : addressRef).current?.focus();
  }, [emailLogin, sent, busy]);

  async function start(provider: LoginProvider) {
    if (!supabase || pending || busy || searchBlocked()) return;
    setPending(provider);
    setError("");
    try {
      const result = await startOAuth(supabase, provider, en);
      if (!mounted.current) return;
      if (result.url && !searchBlocked()) {
        rememberAccountPage();
        window.location.assign(result.url);
        return;
      }
      if (result.reason) setError(oauthMessage(provider, result.reason, en));
    } catch {
      setError(oauthMessage(provider, "error", en));
    }
    setPending(null);
  }

  async function submit(verify: boolean) {
    const email = address.trim();
    if (!supabase || busy || pending || !email || searchBlocked()) return;
    setBusy(true);
    setError("");
    try {
      if (verify) {
        const verifier = createEmailVerifier();
        const result = await verifyEmail(supabase, verifier, email, code.trim(), () => mounted.current)
          .finally(() => verifier.auth.dispose());
        if (result === "conflict") setError(methodConflict(en));
        else if (result === "invalid") setError(t("验证码无效或已过期。"));
        else if (mounted.current) open("menu");
      } else {
        const { error } = await supabase.auth.signInWithOtp({ email, options: {
          emailRedirectTo: window.location.origin + "/auth/callback" + (en ? "?next=/en/settings" : ""),
          shouldCreateUser: true,
        } });
        if (error) throw error;
        setCode("");
        setSent(true);
      }
    } catch {
      setError(t(verify ? "验证码无效或已过期。" : "cloud.sendCodeFailed"));
    } finally {
      setBusy(false);
    }
  }

  if (!supabase) return <p>{en ? "Cloud backup is unavailable. Local profiles are unaffected." : "云端备份暂不可用，本机存档不受影响。"}</p>;
  if (!emailLogin) return <>
    <div className="login-options" role="group" aria-label={t("登录方式")}>
      {providers.map(provider => <button key={provider} type="button" className="ui-setting-action"
        disabled={!!pending} onClick={() => void start(provider)}>
        <LoginMark method={provider} />
        {pending === provider ? t("处理中") : en ? `Sign in with ${providerName[provider]}` : `使用 ${providerName[provider]} 登录`}
      </button>)}
      <span className="login-divider">{en ? "or" : "或"}</span>
      <button type="button" className="ui-setting-action" disabled={!!pending}
        onClick={() => { setError(""); onEmailLogin(true); }}>
        <LoginMark method="email" />{en ? "Sign in with email" : "使用邮箱登录"}
      </button>
    </div>
    {error ? <div role="alert">{error}</div> : providers.includes("google") && <p className="login-hint">{en
      ? "Google and email share one account for the same address. WCA is separate."
      : "Google 和同邮箱验证码共用账号，WCA 独立。"}</p>}
    <button type="button" className="account-text login-guest" onClick={() => open(null)}>
      {en ? "Continue as guest" : "继续以游客身份使用"}
    </button>
  </>;

  return <>
    <button type="button" className="account-text login-back" disabled={busy}
      onClick={() => { setError(""); onEmailLogin(false); }}>
      <ChevronLeft size={17} aria-hidden />{en ? "Other methods" : "其他方式"}
    </button>
    <form className="settings-email-login" onSubmit={event => { event.preventDefault(); void submit(sent); }}>
      <label className="settings-auth-field">
        <span>{en ? "Email address" : "邮箱地址"}</span>
        <input ref={addressRef} type="email" autoComplete="email" placeholder="name@example.com" required
          value={address} disabled={busy} onChange={event => {
            setAddress(event.target.value);
            setError("");
            setSent(false);
            setCode("");
          }} />
      </label>
      {sent && <div className="settings-auth-field">
        <label htmlFor="account-code">{t("验证码")}</label>
        <div className="settings-code-field">
          <input id="account-code" ref={codeRef} autoComplete="one-time-code" type="text" inputMode="numeric" required
            value={code} disabled={busy} placeholder={t("8 位验证码")}
            onChange={event => { setCode(event.target.value); setError(""); }} />
          <button type="button" onClick={() => void submit(false)} disabled={busy}>{en ? "Resend" : "重新发送"}</button>
        </div>
      </div>}
      {error && <div role="alert">{error}</div>}
      <button type="submit" className="ui-setting-action ui-setting-action-primary"
        disabled={busy || !address.trim() || (sent && !code.trim())}>
        {t(busy ? "处理中" : sent ? "登录" : "发送验证码")}
      </button>
    </form>
  </>;
}

export function AccountDetails() {
  const { open } = useAccount();
  const profile = useProfile();
  const { t, locale } = useLanguage();
  return <>
    <div className="account-identity">
      <Avatar {...profile} />
      <strong>{profile.name}</strong>
      <button className="ui-setting-action" type="button" onClick={() => open("edit")}>
        {locale === "en" ? "Edit profile" : "编辑资料"}
      </button>
    </div>
    {profile.method && <div className="account-row account-method">
      <LoginMark method={profile.method} />
      {profile.sharedEmail ? `Google / ${t("邮箱")}`
        : profile.method === "email" ? t("邮箱") : providerName[profile.method]}
      <span>{profile.identifier}</span>
    </div>}
  </>;
}

async function thumbnail(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error();
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 144;
    const size = Math.min(image.naturalWidth, image.naturalHeight);
    const ctx = canvas.getContext("2d");
    if (!ctx || !size) throw new Error();
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 144, 144);
    ctx.drawImage(image, (image.naturalWidth - size) / 2, (image.naturalHeight - size) / 2, size, size, 0, 0, 144, 144);
    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function EditProfile() {
  const { user } = useAuth();
  const { open } = useAccount();
  const { locale } = useLanguage();
  const en = locale === "en";
  const current = useProfile();
  const [profile] = useState(current);
  const [name, setName] = useState(profile.nickname ?? "");
  const [photo, setPhoto] = useState(profile.photo);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const back = () => open(user ? "account" : "menu");
  async function select(file: File) {
    setBusy(true);
    setError("");
    try {
      setPhoto(await thumbnail(file));
    } catch {
      setError(en ? "Choose a JPG, PNG or WebP up to 5 MB." : "请选择不超过 5 MB 的 JPG、PNG 或 WebP 图片。");
    } finally {
      setBusy(false);
    }
  }
  return <form className="account-edit" onSubmit={event => {
    event.preventDefault();
    if (busy) return;
    if (profile.save({ nickname: name.trim(), photo })) back();
    else setError(en ? "Couldn't save. Reopen your profile and try again." : "未能保存，请重新打开资料后重试。");
  }}>
    <div className="account-identity">
      <Avatar photo={photo} initial={Array.from(name.trim())[0]?.toUpperCase() || profile.fallbackInitial} />
      <input type="file" hidden ref={fileRef} accept="image/jpeg,image/png,image/webp" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void select(file);
      }} />
      <button className="ui-setting-action" type="button" disabled={busy}
        onClick={() => fileRef.current?.click()}>{en ? "Change photo" : "更换头像"}</button>
      {photo && <button className="account-text" type="button" disabled={busy}
        onClick={() => setPhoto(undefined)}>{en ? "Remove" : "移除"}</button>}
    </div>
    <label className="settings-auth-field">
      <span>{en ? "LiFang nickname" : "立方昵称"}</span>
      <input maxLength={24} value={name} placeholder={profile.fallback} onChange={event => setName(event.target.value)} />
    </label>
    <p>{en ? "Your photo and nickname are saved in this browser only." : "头像和昵称仅保存在当前浏览器。"}</p>
    {error && <div role="alert">{error}</div>}
    <div className="ui-setting-actions">
      <button className="ui-setting-action" type="button" onClick={back}>{en ? "Cancel" : "取消"}</button>
      <button className="ui-setting-action ui-setting-action-primary" type="submit" disabled={busy}>{en ? "Save" : "保存"}</button>
    </div>
  </form>;
}
