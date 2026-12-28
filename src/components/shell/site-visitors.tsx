"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { useCubeConnection } from "@/components/connection/cube-connection-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { withoutLocale } from "@/lib/i18n/i18n";
import { loadSettingsVisitorCounts, recordDailyVisit, watchVisitDay, type VisitorCounts } from "@/lib/site-visitors";

const CountsContext = createContext<VisitorCounts | null | undefined>(undefined);

export function SiteVisitors({ children }: { children: ReactNode }) {
  const { supabase } = useAuth();
  const { subscribeMove } = useCubeConnection();
  const lastActivity = useRef(0);
  const pathname = usePathname();
  const [counts, setCounts] = useState<VisitorCounts | null>();

  useEffect(() => {
    let active = true;
    const isSettings = withoutLocale(pathname) === "/settings";
    let entered = false;
    async function refresh(reconnected = false) {
      if (document.visibilityState !== "visible") return;
      const visit = await recordDailyVisit(reconnected);
      if (!active || !isSettings) return;
      // Visibility and connectivity changes may record a new day, but never poll counts.
      if (entered && !visit) return;
      entered = true;
      const data = visit ?? (supabase && await loadSettingsVisitorCounts(supabase));
      if (active) setCounts(data);
    }

    const stop = watchVisitDay(refresh, subscribeMove, lastActivity);
    return () => {
      active = false;
      stop();
    };
  }, [pathname, supabase, subscribeMove]);

  return <CountsContext.Provider value={counts}>{children}</CountsContext.Provider>;
}

export function SettingsVisitorCounts() {
  const counts = useContext(CountsContext);
  const { locale, t } = useLanguage();
  const format = (value?: number) => value?.toLocaleString(locale) ?? (counts === null ? "—" : "…");
  return (
    <span className="settings-visitors" aria-live="polite" aria-busy={counts === undefined}>
      <span>{t("settings.visitors.today")} {format(counts?.today)}</span>
      <span>{t("settings.visitors.total")} {format(counts?.total)}</span>
    </span>
  );
}
