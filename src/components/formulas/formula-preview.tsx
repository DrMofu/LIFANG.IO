"use client";

import { Circle, CircleCheck, Clock3 } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { renderAlgorithmWithGroups } from "@/components/formulas/formula-algorithm-display";
import { useLanguage } from "@/components/i18n/language-provider";
import type { FormulaCaseItem, FormulaStats, FormulaVariantItem } from "@/lib/formulas/formula-case-model";
import { FORMULA_LEARNING_STATUSES, getFormulaLearningStatus, type FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";
import { calculateAverageTime, type AverageTimeSettings } from "@/lib/records/average-time";
import { fmtShort } from "@/lib/utils/format";

export type FormulaPreviewData = {
  stats: Record<string, FormulaStats>;
  learning: Record<string, FormulaLearningStatus>;
  averageSettings: AverageTimeSettings;
  onSelect(method: FormulaVariantItem): void;
};

export function useFormulaPreview(enabled: boolean) {
  const [preview, setPreview] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const cancel = useCallback(() => window.clearTimeout(timer.current), []);

  const close = useCallback(() => {
    cancel();
    setPreview(null);
  }, [cancel]);

  function schedule(id: string | null, delay: number) {
    cancel();
    if (id !== preview) timer.current = window.setTimeout(() => setPreview(id), delay);
  }

  useEffect(() => {
    if (!enabled) return;
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      cancel();
      window.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [enabled, cancel, close]);

  return { preview, close, schedule };
}

export function FormulaPreview({ item, stats, learning, averageSettings, onSelect }: FormulaPreviewData & { item: FormulaCaseItem }) {
  const { t } = useLanguage();
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = panel.current!;
    const anchor = element.previousElementSibling!.getBoundingClientRect();
    const catalog = element.closest(".fm-left")!.getBoundingClientRect();
    element.style.maxHeight = `${catalog.height}px`;
    const center = anchor.top + anchor.height / 2;
    const height = element.offsetHeight;
    const top = Math.max(catalog.top, Math.min(center - height / 2, catalog.bottom - height));
    element.style.left = `${catalog.right + 10}px`;
    element.style.top = `${top}px`;
    element.style.setProperty("--pointer-y", `${Math.max(18, Math.min(center - top, height - 18))}px`);
  }, [item]);

  return (
    <div className="formula-floating-tip" role="group" ref={panel} aria-label={t(item.name)}>
      <strong className="fft-head">{t(item.name)}</strong>
      <div className="fft-list">
        {item.variants.map((variant) => {
          const status = getFormulaLearningStatus(learning, variant.key);
          const StatusIcon = status === "mastered" ? CircleCheck : status === "learning" ? Clock3 : Circle;
          const record = stats[variant.key];
          const average = record && calculateAverageTime(record.times, averageSettings);
          return (
            <button type="button" className="fft-row" key={variant.key} onClick={() => onSelect(variant)}>
              <span className="fft-name">
                <strong>{variant.id === "main" ? t(variant.description ?? variant.name) : t(variant.name)}</strong>
                <span className={`formula-progress status-${status}`}>
                  <StatusIcon size={15} aria-hidden />
                  {t(FORMULA_LEARNING_STATUSES.find((entry) => entry.key === status)!.label)}
                </span>
              </span>
              <span className="fft-algo">{renderAlgorithmWithGroups(variant.algo)}</span>
              <span className="fft-stats">
                <span>{t("formulaCatalog.practiced").replace("{count}", String(record?.count ?? 0))}</span>
                <span>{t("最佳")} {record?.bestMs ? fmtShort(record.bestMs) : "—"}</span>
                <span>{t("稳定")} {average ? fmtShort(average.valueMs) : "—"}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
