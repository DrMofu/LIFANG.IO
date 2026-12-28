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

const VISITOR_ID_KEY = "lifang-site-visitor-id";
const VISIT_KEY = "lifang-site-visit";
const COUNTS_KEY = "lifang-site-visitor-counts";
const CACHE_MS = 5 * 60_000;
const ACTIVITY_WINDOW_MS = 5 * 60_000;
const BEIJING_OFFSET = 8 * 60 * 60_000;
let pendingRead: Promise<VisitorCounts | null> | undefined;
let confirmedDay: string | undefined;
let attemptDay: string | undefined;
let pending: Promise<VisitorCounts | null> | undefined;
const RETRY_DELAYS = [5_000, 30_000, 120_000, 300_000];
let retryIndex = 0;
let retryAfter = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
const memory = new Map<string, string>();

// Accessing storage itself can throw, and a readable store may be full.
function readVisit(key: string) {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      const value = globalThis[name].getItem(key);
      if ((key === VISIT_KEY && value === visitDay()) || isVisitToken(value)) return value;
    } catch { /* Try the next store. */ }
  }
  return memory.get(key) ?? null;
}

function saveVisit(key: string, value: string) {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      globalThis[name].setItem(key, value);
      return;
    } catch { /* Try the next store. */ }
  }
  memory.set(key, value);
}

// Shanghai uses UTC+8. The database determines the actual day of the visit.
export function visitDay(now = Date.now()) {
  return new Date(now + BEIJING_OFFSET).toISOString().slice(0, 10);
}

export function notifySolveTimerActivity() {
  window.dispatchEvent(new Event("lifang-solve-timer"));
}

// Keep one Beijing-midnight timer. An idle tab waits for input instead of
// treating a timer wake-up or a network change as a new visit.
export function watchVisitDay(
  refresh: (reconnected?: boolean) => void,
  subscribeMove: (handler: () => void) => () => void,
  lastActivity: { current: number },
) {
  const inputs = ["pointerdown", "keydown", "wheel", "touchstart", "lifang-solve-timer"];
  const dayMs = 86_400_000;
  const untilMidnight = (now: number) => dayMs - ((now + BEIJING_OFFSET) % dayMs);
  let eligibleUntil = 0;
  let timer: ReturnType<typeof setTimeout>;

  function enterDay(now: number) {
    eligibleUntil = now + untilMidnight(now);
    refresh();
  }

  function schedule() {
    const now = Date.now();
    timer = setTimeout(() => {
      const time = Date.now();
      if (document.visibilityState === "visible" && time >= eligibleUntil
        && time - lastActivity.current <= ACTIVITY_WINDOW_MS) enterDay(time);
      schedule();
    }, untilMidnight(now));
  }

  function activity() {
    if (document.visibilityState !== "visible") return;
    const now = Date.now();
    lastActivity.current = now;
    // Also handles the first input after sleep, before a delayed timer fires.
    if (now >= eligibleUntil) enterDay(now);
  }

  function visible() {
    if (document.visibilityState === "visible") enterDay(Date.now());
  }

  function online() {
    if (document.visibilityState === "visible" && Date.now() < eligibleUntil) refresh(true);
  }

  visible();
  schedule();
  const unsubscribe = subscribeMove(activity);
  for (const input of inputs) window.addEventListener(input, activity, { capture: true, passive: true });
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("online", online);
  return () => {
    clearTimeout(timer);
    unsubscribe();
    for (const input of inputs) window.removeEventListener(input, activity, { capture: true });
    document.removeEventListener("visibilitychange", visible);
    window.removeEventListener("online", online);
  };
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
  const stored = readVisit(VISIT_KEY);
  // Older clients kept an unconfirmed token in the day marker until the POST succeeded.
  const visitorId = readVisit(VISITOR_ID_KEY);
  const token = visitorId ?? (isVisitToken(stored) ? stored : crypto.randomUUID());
  if (!visitorId) saveVisit(VISITOR_ID_KEY, token);

  if (stored === visitDay()) {
    confirmedDay = stored;
    return null;
  }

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
  if (confirmedDay === visitDay()) saveVisit(VISIT_KEY, confirmedDay);
  cacheCounts(data);
  return data;
}

async function submitWithLock() {
  let started = false;
  try {
    if (navigator.locks) {
      return await navigator.locks.request(VISIT_KEY, () => {
        started = true;
        return submitVisit();
      });
    }
  } catch (error) {
    // A storage policy can also block Web Locks. Never replay a failed fetch here.
    if (started) throw error;
  }
  return submitVisit();
}

export async function recordDailyVisit(reconnected = false): Promise<VisitorCounts | null> {
  const day = visitDay();
  if (!isSiteHost(location.host) || confirmedDay === day) return null;
  if (pending) {
    const previousDay = attemptDay;
    const result = await pending;
    if (previousDay !== day && confirmedDay !== day) return recordDailyVisit(reconnected);
    // An online event can arrive before the offline request has rejected.
    if (reconnected && !result && retryAfter && !pending) return recordDailyVisit(true);
    return result;
  }
  if (!reconnected && attemptDay === day && Date.now() < retryAfter) return null;
  clearTimeout(retryTimer);
  if (reconnected || attemptDay !== day) retryIndex = 0;
  attemptDay = day;

  // Serialize the first visit across tabs, including creation of the persistent browser ID.
  pending = (async () => {
    try {
      const result = await submitWithLock();
      retryIndex = retryAfter = 0;
      return result;
    } catch {
      const delay = RETRY_DELAYS[retryIndex];
      retryAfter = Date.now() + (delay ?? 300_000);
      if (delay !== undefined) {
        retryIndex++;
        retryTimer = setTimeout(() => {
          retryAfter = 0;
          if (document.visibilityState === "visible" && visitDay() === day) return recordDailyVisit();
        }, delay);
      }
      return null;
    }
  })().finally(() => { pending = undefined; });
  return pending;
}
