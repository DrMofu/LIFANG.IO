"use client";

import { Check, ChevronDown } from "lucide-react";
import { useLayoutEffect, useId, useRef, useState } from "react";
import { FormulaLearningTag } from "@/components/formulas/formula-learning-tag";
import { useLanguage } from "@/components/i18n/language-provider";
import type { FormulaVariantItem } from "@/lib/formulas/formula-case-model";
import { FORMULA_LEARNING_STATUSES, type FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";

export function FormulaMethodSelect({ active, methods, onChange }: {
  active: FormulaVariantItem;
  methods: FormulaVariantItem[];
  onChange(method: FormulaVariantItem): void;
}) {
  const { t } = useLanguage();
  return (
    <div className="formula-methods" role="group" aria-label={t("切换公式方法")}>
      {methods.map((method) => (
        <button key={method.key} type="button" aria-pressed={method.key === active.key}
          onClick={() => { if (method.key !== active.key) onChange(method); }}>
          {t(method.name)}
        </button>
      ))}
    </div>
  );
}

export function FormulaStatusSelect({ status, onChange }: {
  status: FormulaLearningStatus;
  onChange(status: FormulaLearningStatus): void;
}) {
  const { t } = useLanguage();
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const menu = panel.current!;
    const button = trigger.current!;
    const container = button.closest(".formula-main-section")!;
    function position() {
      const rect = button.getBoundingClientRect();
      const bounds = container.getBoundingClientRect();
      const width = Math.min(bounds.width, 152);
      const below = window.innerHeight - rect.bottom;
      const above = below < FORMULA_LEARNING_STATUSES.length * 44 + 24 && rect.top > below;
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
  }, [open]);

  return (
    <div className="formula-status-menu-wrap"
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
      <button type="button" popoverTarget={id} ref={trigger}
        className={`formula-hero-tag formula-status-select status-${status}`}
        aria-haspopup="menu" aria-expanded={open} data-tooltip={t("切换学习状态")}>
        <FormulaLearningTag status={status} />
        <ChevronDown size={14} aria-hidden />
      </button>
      <div id={id} popover="auto" onBeforeToggle={(event) => setOpen(event.newState === "open")}
        className="formula-status-menu" role="menu" aria-label={t("切换学习状态")} ref={panel}>
        {FORMULA_LEARNING_STATUSES.map(({ key }) => (
          <button key={key} type="button" role="menuitemradio" aria-checked={key === status}
            onClick={() => {
              panel.current?.hidePopover();
              if (key !== status) onChange(key);
            }}>
            <Check size={17} strokeWidth={2.5} aria-hidden />
            <FormulaLearningTag status={key} />
          </button>
        ))}
      </div>
    </div>
  );
}
