"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { enabledProviders } from "./oauth";

const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const SUPABASE_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && supabaseKey,
);

export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !supabaseKey) return null;
  return createBrowserClient(url, supabaseKey, { auth: { detectSessionInUrl: false } });
}

let verifierId = 0;
export function createEmailVerifier() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !supabaseKey) throw new Error("Auth is unavailable");
  return createClient(url, supabaseKey, {
    auth: {
      storageKey: `lifang-otp-verifier-${++verifierId}`, persistSession: false,
      autoRefreshToken: false, detectSessionInUrl: false,
    },
  });
}

// Only request public configuration when the sign-in panel opens. Don't
// enable additional providers before the database protects WCA identities.
export async function loadProviders(signal: AbortSignal) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const fallback = enabledProviders(null);
  if (!url || !supabaseKey) return fallback;
  const options: RequestInit = {
    headers: { apikey: supabaseKey }, credentials: "omit", redirect: "error", cache: "no-store", signal,
  };
  const response = await fetch(new URL("/auth/v1/settings", url), options);
  if (!response.ok) return fallback;
  const available = enabledProviders(await response.json());
  if (available.length === fallback.length) return fallback;
  const ready = await fetch(new URL("/rest/v1/rpc/lifang_login_ready", url), options);
  return ready.ok && await ready.json() === true ? available : fallback;
}
