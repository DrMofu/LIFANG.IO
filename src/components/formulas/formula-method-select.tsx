"use client";

import { Check, ChevronDown } from "lucide-react";
import { useLayoutEffect, useId, useRef, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import type { FormulaVariantItem } from "@/lib/formulas/formula-case-model";
import { FORMULA_LEARNING_STATUSES, getFormulaLearningStatus, type FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";

export function FormulaMethodSelect({ active, methods, learningStatuses, onChange }: {
  active: FormulaVariantItem;
  methods: FormulaVariantItem[];
  learningStatuses: Record<string, FormulaLearningStatus>;
  onChange(method: FormulaVariantItem): void;
}) {
  const { t } = useLanguage();
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const label = t("切换公式方法");

  useLayoutEffect(() => {
    if (!open) return;
    const menu = panel.current!;
    const button = trigger.current!;
    const container = button.closest(".formula-main-section")!;
    function position() {
      const rect = button.getBoundingClientRect();
      const bounds = container.getBoundingClientRect();
      const width = Math.min(bounds.width, 268);
      const below = window.innerHeight - rect.bottom;
      const above = below < methods.length * 44 + 24 && rect.top > below;
      Object.assign(menu.style, {
        left: `${Math.min(rect.left, bounds.right - width)}px`,
        width: `${width}px`,
        top: above ? "auto" : `${rect.bottom + 6}px`,
        bottom: above ? `${window.innerHeight - rect.top + 6}px` : "auto",
        maxHeight: `${Math.max(60, (above ? rect.top : below) - 18)}px`,
      });
    }

    position();
    window.addEventListener("resize", position);
    document.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      document.removeEventListener("scroll", position, true);
    };
  }, [methods.length, open]);

  return (
    <div className="formula-method-wrap"
      onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) panel.current?.hidePopover(); }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const menu = panel.current!;
        menu.showPopover();
        const options = Array.from(menu.querySelectorAll("button"));
        const current = options.findIndex((option) => option === document.activeElement);
        const last = options.length - 1;
        const index = event.key === "Home" ? 0 : event.key === "End" ? last :
          event.key === "ArrowUp" ? (current <= 0 ? last : current - 1) : (current + 1) % options.length;
        options[index].focus();
      }}>
      <button type="button" className="formula-method-select" popoverTarget={id} ref={trigger}
        aria-haspopup="menu" aria-expanded={open} aria-label={`${label} · ${t(active.name)}`} title={t(active.name)}>
        <span>{t(active.name)}</span>
        <ChevronDown size={14} aria-hidden />
      </button>
      <div id={id} popover="auto" onBeforeToggle={(event) => setOpen(event.newState === "open")} className="formula-method-menu" role="menu" aria-label={label} ref={panel}>
        {methods.map((method) => {
          const status = getFormulaLearningStatus(learningStatuses, method.key);
          const selected = method.key === active.key;
          return (
            <button key={method.key} type="button" role="menuitemradio" aria-checked={selected}
              onClick={() => {
                panel.current?.hidePopover();
                if (!selected) onChange(method);
              }}>
              <Check size={17} strokeWidth={2.5} aria-hidden />
              <span>{t(method.name)}</span>
              <span className={`formula-progress status-${status}`}>{t(FORMULA_LEARNING_STATUSES.find((entry) => entry.key === status)!.label)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
