import type { SupabaseClient, User } from "@supabase/supabase-js";

export const loginProviders = ["google", "wca"] as const;
export type LoginProvider = typeof loginProviders[number];
export type LoginMethod = LoginProvider | "email";
export const providerName = { google: "Google", wca: "WCA" };
const providerId = { google: "google", wca: "custom:wca", email: "email" } as const;

export function isProvider(value: string): value is LoginProvider {
  return loginProviders.some(provider => provider === value);
}

// The primary provider stays the same when Supabase links a Google identity.
export function loginMethod(user: User | null): LoginMethod | null {
  if (!user) return null;
  const identities = user.identities ?? [];
  const primary = user.app_metadata?.provider ?? (identities.length === 1 ? identities[0].provider : null);
  if (!primary || (identities.length && !identities.some(identity => identity.provider === primary))) return null;
  if (primary === "email") return "email";
  return loginProviders.find(provider => providerId[provider] === primary) ?? null;
}

export function loginIdentity(user: User | null, method: LoginMethod) {
  return user?.identities?.find(identity => identity.provider === providerId[method]);
}

function sameEmail(a: unknown, b: string | undefined) {
  return typeof a === "string" && !!b?.trim() && a.trim().toLowerCase() === b.trim().toLowerCase();
}

// The Auth service owns identity_data. Never link users by searching profiles
// or by reading user_metadata, which the user can edit.
export function matchesMethod(user: User | null, method: LoginMethod) {
  const primary = loginMethod(user);
  if (!user || !primary) return false;
  if (method === "wca") return primary === "wca" && !!loginIdentity(user, "wca");
  if (primary === "email" && method === "email") return true;
  if (primary === "wca" || loginIdentity(user, "wca")) return false;

  // Google-first users can receive a code without a separate email identity.
  const google = loginIdentity(user, "google");
  return !!user.email_confirmed_at && google?.identity_data?.email_verified === true
    && (!google.user_id || google.user_id === user.id)
    && sameEmail(google.identity_data.email, user.email);
}

export function oauthError(code: string | null) {
  switch (code) {
    case "identity_already_exists":
    case "email_exists":
    case "user_already_exists": return "conflict";
    case "provider_email_needs_verification": return "unverified";
    case "email_not_confirmed": return "email";
    case "access_denied": return "cancelled";
    case "provider_disabled":
    case "oauth_provider_not_supported": return "disabled";
    default: return "error";
  }
}

export function methodConflict(en: boolean) {
  return en ? "This account uses a different sign-in method. Use the original method."
    : "此账号使用其他登录方式，请按原方式登录。";
}

export function oauthMessage(provider: LoginProvider, reason: string, en: boolean) {
  const name = providerName[provider];
  switch (reason) {
    case "conflict": return methodConflict(en);
    case "unverified": return en ? `Could not verify your ${name} email.` : `无法验证 ${name} 账号的邮箱。`;
    case "email": return en ? "Confirm your email before signing in." : "请先查收确认邮件，验证邮箱后再登录。";
    case "cancelled": return en ? `${name} authorization cancelled.` : `已取消 ${name} 授权。`;
    case "disabled": return en ? `${name} is unavailable. Try again later.` : `${name} 暂不可用，请稍后重试。`;
    default: return en ? `Couldn’t sign in with ${name}. Use your original sign-in method.`
      : `${name} 登录失败，请确认使用了原登录方式。`;
  }
}

export async function startOAuth(supabase: SupabaseClient, provider: LoginProvider, english: boolean) {
  const current = await supabase.auth.getSession();
  if (current.error || current.data.session) return { reason: "conflict" } as const;
  if (typeof document !== "undefined") document.cookie = "lifang-link=; Max-Age=0; Path=/auth/callback; SameSite=Lax";
  return oauthRedirect(supabase, provider, english);
}

export async function oauthRedirect(supabase: SupabaseClient, provider: LoginProvider, english: boolean) {
  const redirectTo = new URL("/auth/callback", window.location.origin);
  redirectTo.searchParams.set("flow", provider);
  if (english) redirectTo.searchParams.set("next", "/en/settings");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: providerId[provider],
    options: {
      redirectTo: redirectTo.href,
      skipBrowserRedirect: true,
      ...(provider === "wca" && { scopes: "public openid profile" }),
      ...(provider === "google" && { queryParams: { prompt: "select_account" } }),
    },
  });
  if (error || !data.url) return { reason: oauthError(error?.code ?? null) };
  return { url: data.url };
}

// Both Supabase OTP templates use this request's RedirectTo to choose the language.
export function sendEmailCode(supabase: SupabaseClient, email: string, english: boolean) {
  const emailRedirectTo = window.location.origin + "/auth/callback" + (english ? "?next=/en/settings" : "");
  return supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo, shouldCreateUser: true } });
}

// Verify outside the persistent client. verifyOtp otherwise publishes the new
// session (including to other tabs) before we can reject a WCA session.
export async function verifyEmail(
  current: SupabaseClient, isolated: SupabaseClient, email: string, token: string,
  stillOpen: () => boolean,
) {
  const { data, error } = await isolated.auth.verifyOtp({ email, token, type: "email" });
  if (error?.message.includes("lifang_login_method_mismatch")) return "conflict";
  if (error || !data.session || !data.user || data.user.id !== data.session.user.id) return "invalid";
  const active = await current.auth.getSession();
  if (!stillOpen() || active.error || active.data.session
    || !sameEmail(email, data.user.email) || !matchesMethod(data.user, "email")) {
    await isolated.auth.signOut({ scope: "local" });
    return "conflict";
  }
  const { access_token, refresh_token } = data.session;
  const accepted = await current.auth.setSession({ access_token, refresh_token });
  return accepted.error ? "invalid" : "success";
}
