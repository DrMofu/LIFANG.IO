import { NextResponse, type NextRequest } from "next/server";
import { trainerRoutes } from "@/lib/training/trainer-routes";
import { LANGUAGE_COOKIE, localizedPath, withoutLocale } from "@/lib/i18n/i18n";

const englishTutorials = new Set(process.env.ENGLISH_TUTORIALS?.split(","));

function prefersEnglish(header: string | null) {
  let best = 0;
  let english = false;
  for (const entry of header?.split(",") ?? []) {
    const match = /^\s*([a-z]+)(?:-[a-z0-9]+)*(?:\s*;\s*q=([01](?:\.\d+)?))?\s*$/i.exec(entry);
    if (!match) continue;
    const weight = Number(match[2] ?? 1);
    if (weight > best && weight <= 1) {
      best = weight;
      english = match[1].toLowerCase() !== "zh";
    }
  }
  return english;
}

export function proxy(request: NextRequest) {
  const { headers, nextUrl } = request;
  const phase = nextUrl.searchParams.get("phase");
  if (phase && withoutLocale(nextUrl.pathname) === "/trainer" && trainerRoutes.has(`/trainer/${phase}`)) {
    const target = nextUrl.clone();
    target.pathname += `/${phase}`;
    target.searchParams.delete("phase");
    return NextResponse.redirect(target, 308);
  }
  // Only negotiate top-level browser visits. Keep raw HTML, prefetches and
  // client-side route requests tied to their canonical URL.
  if (request.method !== "GET" || headers.get("sec-fetch-mode") !== "navigate" ||
      headers.get("sec-fetch-dest") !== "document" || headers.has("rsc") ||
      headers.has("next-router-prefetch") || headers.get("purpose") === "prefetch" ||
      headers.get("sec-purpose")?.includes("prefetch")) return;

  const path = nextUrl.pathname;
  if (path === "/en/trainer") return;
  if (path.startsWith("/articles/") && !englishTutorials.has(path.split("/")[2])) return;

  const saved = request.cookies.get(LANGUAGE_COOKIE)?.value;
  if (saved === "zh" || (saved !== "en" && !prefersEnglish(headers.get("accept-language")))) return;

  const target = nextUrl.clone();
  target.pathname = localizedPath(path, "en");
  return NextResponse.redirect(target, {
    status: 307,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export const config = {
  matcher: ["/", "/practice", "/trainer/:path*", "/en/trainer", "/stats", "/settings", "/formulas/:path*", "/articles/:path*"],
};
