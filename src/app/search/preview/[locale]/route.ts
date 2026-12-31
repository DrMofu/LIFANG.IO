import { buildSearch } from "@/lib/search/build";

// Production serves the static files from public/search.
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string }> }) {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  const { locale } = await params;
  if (locale !== "zh" && locale !== "en") return new Response(null, { status: 404 });
  return Response.json(await buildSearch(locale), { headers: { "Cache-Control": "no-store" } });
}
