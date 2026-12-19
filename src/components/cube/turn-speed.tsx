"use client";

import { useEffect, useState } from "react";
import { useCubeConnection } from "@/components/connection/cube-connection-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { formatTps } from "@/lib/records/tps";

export function TurnSpeed({ average }: { average?: string }) {
  const { t } = useLanguage();
  const { connectionState, getLiveTps, subscribeMove } = useCubeConnection();
  const [speed, setSpeed] = useState(0);

  useEffect(() => {
    if (connectionState !== "connected" || average !== undefined) return;
    const update = () => setSpeed(getLiveTps());
    const unsubscribe = subscribeMove(update);
    const initial = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 100);
    return () => {
      unsubscribe();
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [average, connectionState, getLiveTps, subscribeMove]);

  return (
    <div className="turn-speed" role="group" aria-label={t(average === undefined ? "实时转速" : "平均 TPS")}>
      <span className="turn-speed-value">
        {average ?? formatTps(connectionState === "connected" ? speed : null)} <small>TPS</small>
      </span>
    </div>
  );
}
