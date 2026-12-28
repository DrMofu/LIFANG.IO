export const LANGUAGE_COOKIE = "cube-language";
export const SUPPORTED_LOCALES = ["zh", "en"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const LANGUAGE_TAGS = { zh: "zh-CN", en: "en" } as const;

export function pathLocale(pathname: string): Locale {
  return pathname === "/en" || pathname.startsWith("/en/") ? "en" : "zh";
}

export function withoutLocale(pathname: string) {
  return pathLocale(pathname) === "en" ? pathname.slice(3) || "/" : pathname;
}

export function localizedPath(path: string, locale: Locale) {
  if (locale === "zh") return path;
  return path === "/" ? "/en" : `/en${path}`;
}
