import type { SupabaseClient } from "@supabase/supabase-js";

export type VisitorCounts = { day: string; today: number; total: number };

export function isSiteHost(host: string | null) {
  return host === "www.lifang.io" || host === "lifang.io";
}

export function isVisitToken(value: string | null): value is string {
  return !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function isVisitorCounts(value: unknown): value is VisitorCounts {
  if (!value || typeof value !== "object") return false;
  const { day, today, total } = value as VisitorCounts;
  return typeof day === "string" && Number.isSafeInteger(today) && today >= 0
    && Number.isSafeInteger(total) && total >= today;
}

const VISIT_KEY = "lifang-site-visit";
const COUNTS_KEY = "lifang-site-visitor-counts";
const CACHE_MS = 5 * 60_000;
let pendingRead: Promise<VisitorCounts | null> | undefined;
let confirmedDay: string | undefined;
let pending: Promise<VisitorCounts | null> | undefined;
let retryAfter = 0;

// Shanghai uses UTC+8. The database determines the actual day of the visit.
export function visitDay(now = Date.now()) {
  return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function cacheCounts(counts: VisitorCounts) {
  try {
    localStorage.setItem(COUNTS_KEY, JSON.stringify({ counts, savedAt: Date.now() }));
  } catch {
    // The current result is still usable if storage is disabled or full.
  }
}

async function readCounts(supabase: SupabaseClient) {
  try {
    const { counts, savedAt } = JSON.parse(localStorage.getItem(COUNTS_KEY) ?? "{}");
    const age = Date.now() - savedAt;
    if (isVisitorCounts(counts) && counts.day === visitDay() && age >= 0 && age < CACHE_MS) return counts;
  } catch {
    // Ignore corrupt or inaccessible cache entries.
  }

  const { data } = await supabase.rpc("site_visitor_counts").abortSignal(AbortSignal.timeout(8000));
  if (!isVisitorCounts(data)) return null;
  cacheCounts(data);
  return data;
}

export function loadSettingsVisitorCounts(supabase: SupabaseClient) {
  pendingRead ??= readCounts(supabase).catch(() => null).finally(() => { pendingRead = undefined; });
  return pendingRead;
}

async function submitVisit() {
  const stored = localStorage.getItem(VISIT_KEY);
  if (stored === visitDay()) {
    confirmedDay = stored;
    return null;
  }

  // Persist the token before sending. A lost response can then be retried safely.
  const token = isVisitToken(stored) ? stored : crypto.randomUUID();
  localStorage.setItem(VISIT_KEY, token);
  const response = await fetch("/api/visitors", {
    method: "POST",
    headers: { "X-Visit-Token": token },
    credentials: "omit",
    referrerPolicy: "origin",
    keepalive: true,
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Visit unavailable");
  const data: unknown = await response.json();
  if (!isVisitorCounts(data)) throw new Error("Invalid visitor counts");
  confirmedDay = data.day;
  if (confirmedDay === visitDay()) localStorage.setItem(VISIT_KEY, confirmedDay);
  cacheCounts(data);
  return data;
}

export async function recordDailyVisit() {
  if (!isSiteHost(location.host) || confirmedDay === visitDay()) return null;
  if (pending) return pending;
  if (Date.now() < retryAfter) return null;

  // Serialize the first visit across tabs, including generation of the retry token.
  pending = (async () => {
    try {
      return await (navigator.locks ? navigator.locks.request(VISIT_KEY, submitVisit) : submitVisit());
    } catch {
      // Unavailable storage or network must never block practice or cause a request per route.
      retryAfter = Date.now() + 60_000;
      return null;
    }
  })().finally(() => { pending = undefined; });
  return pending;
}
