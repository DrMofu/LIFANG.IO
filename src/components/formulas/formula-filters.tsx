"use client";

import { SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { SettingToggle } from "@/components/ui/setting-controls";
import { FORMULA_LEARNING_STATUSES } from "@/lib/formulas/formula-learning-status";
import { OLL_SHAPE_OPTIONS, type LearningStatusFilter, type OllShapeFilter } from "@/lib/formulas/formula-case-model";
import { OLL_SHAPE_LABELS } from "@/lib/formulas/formulas-data";
import type { FormulaPageState } from "@/lib/formulas/formula-preferences";

export const resetFilters = { showFavOnly: false, statusFilter: "all", ollShapeFilter: "all" } as const;

export function hasFormulaFilters(page: FormulaPageState) {
  return page.showFavOnly || page.statusFilter !== "all" || (page.cat === "oll" && page.ollShapeFilter !== "all");
}

export function FormulaFilters({ page, onChange, showStatus, onShowStatusChange }: {
  page: FormulaPageState;
  onChange(patch: Partial<FormulaPageState>): void;
  showStatus: boolean;
  onShowStatusChange(visible: boolean): void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const active = hasFormulaFilters(page);

  useEffect(() => {
    if (!open) return;
    // Clicking a label or padding can blur a control without moving focus outside.
    function dismissOutside(event: PointerEvent | FocusEvent) {
      if (event.target instanceof Node && !wrap.current?.contains(event.target)) setOpen(false);
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      wrap.current?.querySelector("button")?.focus();
    }
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("keydown", handleEscape, true);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("keydown", handleEscape, true);
    };
  }, [open]);

  return (
    <div className="fm-filters" ref={wrap}>
      <button type="button" className={`fm-tool${active ? " has-filters" : ""}`} aria-expanded={open}
        data-tooltip={t("formulaCatalog.filter")} aria-label={t("formulaCatalog.filter")} onClick={() => setOpen(!open)}>
        <SlidersHorizontal size={19} aria-hidden />
      </button>
      {open && (
        <div className="fm-filter-menu" tabIndex={-1}>
          <label>{t("学习状态筛选")}
            <select value={page.statusFilter} onChange={(event) => onChange({ statusFilter: event.target.value as LearningStatusFilter })}>
              <option value="all">{t("全部")}</option>
              {FORMULA_LEARNING_STATUSES.map(({ key, label }) => <option key={key} value={key}>{t(label)}</option>)}
            </select>
          </label>
          {page.cat === "oll" && (
            <label>{t("formula.shape.label")}
              <select value={page.ollShapeFilter} onChange={(event) => onChange({ ollShapeFilter: event.target.value as OllShapeFilter })}>
                {OLL_SHAPE_OPTIONS.map((shape) => (
                  <option value={shape} key={shape}>{t(shape === "all" ? "formula.shape.all" : OLL_SHAPE_LABELS[shape])}</option>
                ))}
              </select>
            </label>
          )}
          {page.cat !== "favorites" && <SettingToggle label={t("只看收藏")} checked={page.showFavOnly} onChange={(showFavOnly) => onChange({ showFavOnly })} />}
          <SettingToggle label={t("formulaCatalog.showStatus")} checked={showStatus} onChange={onShowStatusChange} />
          <button type="button" className="ui-setting-action" disabled={!active} onClick={() => onChange(resetFilters)}>
            {t("formulaCatalog.clear")}
          </button>
        </div>
      )}
    </div>
  );
}
