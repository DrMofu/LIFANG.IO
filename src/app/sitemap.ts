import type { MetadataRoute } from "next";
import { localizedPath, SUPPORTED_LOCALES } from "@/lib/i18n/i18n";
import { publicPaths, siteUrl } from "@/lib/seo";
import { getTutorials } from "@/lib/tutorials/tutorials";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = await Promise.all(SUPPORTED_LOCALES.map(async (locale) => {
    const tutorials = await getTutorials(locale);
    return [
      ...publicPaths.map((path) => ({ url: siteUrl(localizedPath(path, locale)) })),
      ...tutorials.filter((item) => !item.noIndex).map((item) => ({ url: siteUrl(item.href) })),
    ];
  }));
  return entries.flat();
}
