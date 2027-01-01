"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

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

// Check authorization prerequisites independently of the visible button list.
export async function isGoogleLoginReady(signal: AbortSignal) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !supabaseKey) return false;
  const options: RequestInit = {
    headers: { apikey: supabaseKey }, credentials: "omit", redirect: "error", cache: "no-store", signal,
  };
  const [settings, guard] = await Promise.all([
    fetch(new URL("/auth/v1/settings", url), options),
    fetch(new URL("/rest/v1/rpc/lifang_login_ready", url), options),
  ]);
  if (!settings.ok || !guard.ok) return false;
  const [config, ready] = await Promise.all([settings.json(), guard.json()]);
  return config?.external?.google === true && ready === true;
}
