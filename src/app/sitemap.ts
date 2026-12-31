import type { MetadataRoute } from "next";
import { trainerRoutes } from "@/lib/training/trainer-routes";
import { formulaRoutes } from "@/lib/formulas/formula-routes";
import { localizedPath, SUPPORTED_LOCALES } from "@/lib/i18n/i18n";
import { publicPaths, siteUrl } from "@/lib/seo";
import { index, pllCasePath, pllGuideSlug } from "@/lib/tutorials/pll-recognition";
import { getTutorials } from "@/lib/tutorials/tutorials";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = [...publicPaths, ...trainerRoutes.keys(), ...formulaRoutes.keys()];
  const entries = await Promise.all(SUPPORTED_LOCALES.map(async (locale) => {
    const tutorials = (await getTutorials(locale)).filter(item => !item.noIndex);
    return [
      ...paths.map((path) => ({ url: siteUrl(localizedPath(path, locale)) })),
      ...tutorials.map(item => ({ url: siteUrl(item.href) })),
      ...(tutorials.some(item => item.slug === pllGuideSlug)
        ? index.map(({ id }) => ({ url: siteUrl(localizedPath(pllCasePath(id), locale)) }))
        : []),
    ];
  }));
  return entries.flat();
}
