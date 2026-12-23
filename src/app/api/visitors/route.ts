import { createClient } from "@supabase/supabase-js";
import { type NextRequest, userAgent } from "next/server";
import { isSiteHost, isVisitToken, isVisitorCounts } from "@/lib/site-visitors";

export async function POST(request: NextRequest) {
  const host = request.headers.get("host");
  if (process.env.VERCEL_ENV !== "production" || !isSiteHost(host)
    || request.headers.get("origin") !== `https://${host}` || userAgent(request).isBot) {
    return new Response(null, { status: 403 });
  }
  const token = request.headers.get("x-visit-token");
  if (!isVisitToken(token)) return new Response(null, { status: 400 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return new Response(null, { status: 503 });

  // Keep this client separate from cookie-based cloud sync. Never forward the user's session.
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("record_site_visitor", { p_token: token })
    .abortSignal(AbortSignal.timeout(6000));
  if (error || !isVisitorCounts(data)) return new Response(null, { status: 503 });
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
