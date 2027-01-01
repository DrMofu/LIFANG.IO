"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { matchesMethod, oauthRedirect, providerName, type LoginMethod } from "@/lib/account/oauth";
import { createEmailVerifier, isGoogleLoginReady } from "@/lib/account/supabase-client";
import { useAccount } from "./account-entry";
import { useAuth } from "./auth-provider";
import { LoginMark } from "./login-mark";

function redirectForProof(ticket: string, url: string) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = "lifang-link=" + ticket + "; Path=/auth/callback; Max-Age=600; SameSite=Lax" + secure;
  window.location.assign(url);
}

export function LoginMethods() {
  const { user, supabase, account, refreshAccount } = useAuth();
  const { finish } = useAccount();
  const { locale, t } = useLanguage();
  const en = locale === "en";
  const [step, setStep] = useState<"methods" | "email" | "unlink">("methods");
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [ticket, setTicket] = useState("");
  const [error, setError] = useState("");
  const [unlinkId, setUnlinkId] = useState("");
  const [busy, setBusy] = useState(false);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    const reset = () => setBusy(false);
    window.addEventListener("pageshow", reset);
    return () => { alive.current = false; window.removeEventListener("pageshow", reset); };
  }, []);
  if (!user || !supabase || account === undefined) return <span role="status">…</span>;
  const retry = <button type="button" className="account-text" onClick={refreshAccount}>{en ? "Retry" : "重试"}</button>;
  if (!account) return <><div role="alert">{en ? "Unable to load sign-in methods." : "无法读取登录方式。"}</div>{retry}</>;
  const current = account.members.find(m => m.current);
  const other = account.members.find(m => !m.current);
  if (!current?.method) return retry;
  const name = (method: LoginMethod) => method === "email" ? t("邮箱") : providerName[method];
  const recent = en ? "Sign out and sign back in before changing sign-in methods." : "请退出并重新登录，再修改绑定。";
  const failed = en ? "Unable to verify this sign-in. Try again." : "验证失败，请重试。";
  const cancel = en ? "Cancel" : "取消";

  async function act(run: () => Promise<void>) {
    if (busy || !supabase || !user) return;
    setBusy(true);
    setError("");
    try {
      const original = await supabase.auth.getUser();
      if (original.error || original.data.user?.id !== user.id || !alive.current) throw Error();
      await run();
    } catch (reason) {
      const message = (reason as { message?: string })?.message;
      setError(message === "lifang_login_again" ? recent
        : message === "lifang_peer_backup" ? en
          ? "The other account has a backup. Start there if this account is empty. Two backups require a manual review."
          : "待绑定账号已有备份。如果当前账号没有备份，请从另一个账号发起。两边都有备份时需人工核对。"
        : message === "lifang_link_conflict" ? en ? "Already linked or unavailable. Check both accounts." : "此登录方式已绑定或不可用，请核对两个账号。"
        : failed);
    } finally { if (alive.current) setBusy(false); }
  }

  const begin = async (method: LoginMethod) => {
    if (method === "google" && !await isGoogleLoginReady(AbortSignal.timeout(6000))) throw Error();
    const { data, error } = await supabase.rpc("lifang_begin_link", { p_method: method });
    if (error || !data) throw error;
    if (!alive.current) return;
    if (method === "email") {
      const sent = await supabase.auth.signInWithOtp({ email: address.trim(), options: { shouldCreateUser: true } });
      if (sent.error) throw sent.error;
      setTicket(data);
      setCode("");
      return;
    }
    const auth = await oauthRedirect(supabase, method, en);
    if (!auth.url || !alive.current) throw Error();
    redirectForProof(data, auth.url);
  };
  const verify = async () => {
    const isolated = createEmailVerifier();
    try {
      const { data, error } = await isolated.auth.verifyOtp({ email: address.trim(), token: code.trim(), type: "email" });
      if (error || !data.user || data.session?.user.id !== data.user.id ||
          data.user.email?.toLowerCase() !== address.trim().toLowerCase() || !matchesMethod(data.user, "email") || !alive.current) {
        setError(t("验证码无效或已过期。"));
        return;
      }
      const proof = await isolated.rpc("lifang_prove_link", { p_ticket: ticket, p_initiator: user.id });
      if (proof.error) throw proof.error;
      setStep("methods");
      setTicket("");
      refreshAccount();
    } finally {
      try { await isolated.auth.signOut({ scope: "local" }); } finally { isolated.auth.dispose(); }
    }
  };
  const commit = async (confirm: boolean) => {
    if (account.pending) {
      const result = await supabase.rpc("lifang_finish_link", { p_ticket: account.pending.ticket, p_confirm: confirm });
      if (result.error) throw result.error;
      if (confirm) finish(en ? "Sign-in method linked." : "已绑定登录方式。");
    } else if (step === "unlink" && confirm && other && other.membershipId === unlinkId) {
      const result = await supabase.rpc("lifang_unlink", { p_account_id: account.accountId, p_membership_id: other.membershipId });
      if (result.error) throw result.error;
      finish(en ? "Sign-in method unlinked." : "已解除绑定。");
    }
    setStep("methods");
    refreshAccount();
  };
  const choose = (event: MouseEvent<HTMLButtonElement>) => {
    const method = event.currentTarget.value as LoginMethod;
    if (!account.recent) return setError(recent);
    setError("");
    if (method === "email") setStep("email");
    else void act(() => begin(method));
  };
  const pending = account.pending;
  const removing = !pending && step === "unlink" && other && other.membershipId === unlinkId;
  const label = pending?.label ?? other?.label;
  return <>
    <div className="account-methods">
      {account.members.map(member => <div className="account-row account-method" key={member.method}>
        <LoginMark method={member.method} />
        {member.method === "google" ? "Google / " + t("邮箱") : name(member.method)}
        <span>{member.label}</span>
        {!member.owner && current.owner && !pending && step === "methods" &&
          <button type="button" className="account-text" disabled={busy} onClick={() => {
            setError(account.recent ? "" : recent);
            if (account.recent) { setUnlinkId(member.membershipId); setStep("unlink"); }
          }}>{en ? "Unlink" : "解绑"}</button>}
      </div>)}
      {!other && !pending && step === "methods" &&
        (current.method === "wca" ? ["email","google"] as const : ["wca"] as const).map(method =>
          <button key={method} type="button" className="account-row account-method" disabled={busy} value={method} onClick={choose}>
            <LoginMark method={method} />{name(method)}<span className="account-link">{en ? "Link" : "绑定"}</span>
          </button>)}
    </div>
    {other && !current.owner && <p>{en ? `Sign in with ${other.label} to unlink this method.` : `如需解绑，请使用 ${other.label} 登录。`}</p>}
    {(pending || removing) ? <>
      <p>{removing
        ? en ? `Unlink ${label}? The backup will stay with ${current.label}. The unlinked account will start without a backup.`
          : `解除与 ${label} 的绑定？云存档将保留在 ${current.label}，解绑的账号将没有云备份。`
        : en ? `Link ${label} to ${current.label}? Both sign-ins can view and replace this account’s photo and backup. Any photo on ${label} will be removed.`
          : `将 ${label} 绑定到 ${current.label}？两种登录方式都能查看和更换当前账号的头像及云存档。待绑定账号的原头像将被移除。`}</p>
      <div className="ui-setting-actions">
        <button className="ui-setting-action" type="button" disabled={busy} onClick={() => void act(() => commit(false))}>{cancel}</button>
        <button className={"ui-setting-action " + (removing ? "ui-setting-action-danger-primary" : "ui-setting-action-primary")}
          type="button" disabled={busy} onClick={() => void act(() => commit(true))}>
          {busy ? t("处理中") : removing ? en ? "Unlink" : "确认解绑" : en ? "Link accounts" : "确认绑定"}
        </button>
      </div>
    </> : step === "email" && <form className="settings-email-login" onSubmit={event => {
      event.preventDefault();
      void act(ticket ? verify : () => begin("email"));
    }}>
      <label className="settings-auth-field">
        <span>{en ? "Email address" : "邮箱地址"}</span>
        <input type="email" autoComplete="email" value={address} required disabled={busy}
          onChange={event => { setAddress(event.target.value); setTicket(""); setCode(""); }} />
      </label>
      {ticket && <label className="settings-auth-field">
        <span>{t("验证码")}</span>
        <input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} required disabled={busy}
          onChange={event => setCode(event.target.value)} />
      </label>}
      <div className="ui-setting-actions">
        <button type="button" className="ui-setting-action" disabled={busy}
          onClick={() => { setStep("methods"); setTicket(""); setError(""); }}>{cancel}</button>
        <button type="submit" className="ui-setting-action ui-setting-action-primary" disabled={busy}>
          {busy ? t("处理中") : ticket ? en ? "Verify" : "验证邮箱" : t("发送验证码")}
        </button>
      </div>
    </form>}
    {error && <div role="alert">{error}</div>}
  </>;
}
