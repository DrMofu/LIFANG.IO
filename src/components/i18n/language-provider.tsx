"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { LANGUAGE_COOKIE, LANGUAGE_TAGS, localizedPath, pathLocale, withoutLocale, type Locale } from "@/lib/i18n/i18n";
import { messages, type MessageKey } from "@/lib/i18n/i18n-messages";
import { translateEnglishSource } from "@/lib/i18n/i18n-source-messages";
import { syncNightMode, themeInitScript, useNightMode } from "@/lib/settings/theme";

type LanguageContextValue = {
  locale: Locale;
  alternateHref: string;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey | string) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function rememberLanguage(locale: Locale) {
  document.cookie = `${LANGUAGE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function LanguageDocument({ children, untranslatedPaths }: {
  children: ReactNode;
  untranslatedPaths: string[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const nightMode = useNightMode();
  useEffect(syncNightMode, []);
  const locale = pathLocale(pathname);
  const path = withoutLocale(pathname);
  const alternateHref = localizedPath(untranslatedPaths.includes(path) ? "/articles" : path, locale === "zh" ? "en" : "zh");

  const value = useMemo<LanguageContextValue>(() => ({
    locale,
    alternateHref,
    setLocale(nextLocale) {
      rememberLanguage(nextLocale);
      if (nextLocale !== locale) {
        const suffix = withoutLocale(alternateHref) === withoutLocale(pathname) ? location.search + location.hash : "";
        router.push(alternateHref + suffix);
      }
    },
    t(key) {
      if (key in messages[locale]) return messages[locale][key as MessageKey];
      if (locale === "en") return translateEnglishSource(key);
      return key;
    },
  }), [locale, alternateHref, router, pathname]);

  return (
    <html lang={LANGUAGE_TAGS[locale]} data-theme={nightMode ? "dark" : undefined} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
      </body>
    </html>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within LanguageDocument");
  return context;
}
