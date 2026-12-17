"use client";

import { Check, ChevronDown } from "lucide-react";
import { useLayoutEffect, useId, useRef, useState, type ReactNode } from "react";
import { FormulaLearningTag } from "@/components/formulas/formula-learning-tag";
import { useLanguage } from "@/components/i18n/language-provider";
import type { FormulaVariantItem } from "@/lib/formulas/formula-case-model";
import { FORMULA_LEARNING_STATUSES, getFormulaLearningStatus, type FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";

function FormulaMenu({ kind, label, selected, triggerContent, triggerLabel, options }: {
  kind: "method" | "status";
  label: string;
  selected: string;
  triggerContent: ReactNode;
  triggerLabel?: string;
  options: { key: string; content: ReactNode; select(): void }[];
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const menuWidth = kind === "method" ? 268 : 152;

  useLayoutEffect(() => {
    if (!open) return;
    const menu = panel.current!;
    const button = trigger.current!;
    const container = button.closest(".formula-main-section")!;
    function position() {
      const rect = button.getBoundingClientRect();
      const bounds = container.getBoundingClientRect();
      const width = Math.min(bounds.width, menuWidth);
      const below = window.innerHeight - rect.bottom;
      const above = below < options.length * 44 + 24 && rect.top > below;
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
  }, [options.length, menuWidth, open]);

  return (
    <div className={kind === "method" ? "formula-method-wrap" : "formula-status-menu-wrap"}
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
        className={kind === "method" ? "formula-method-select" : `formula-hero-tag formula-status-select status-${selected}`}
        aria-haspopup="menu" aria-expanded={open} aria-label={triggerLabel} title={triggerLabel}>
        {triggerContent}
        <ChevronDown size={14} aria-hidden />
      </button>
      <div id={id} popover="auto" onBeforeToggle={(event) => setOpen(event.newState === "open")}
        className={`formula-${kind}-menu`} role="menu" aria-label={label} ref={panel}>
        {options.map((option) => (
          <button key={option.key} type="button" role="menuitemradio" aria-checked={option.key === selected}
            onClick={() => {
              panel.current?.hidePopover();
              if (option.key !== selected) option.select();
            }}>
            <Check size={17} strokeWidth={2.5} aria-hidden />
            {option.content}
          </button>
        ))}
      </div>
    </div>
  );
}

export function FormulaMethodSelect({ active, methods, learningStatuses, onChange }: {
  active: FormulaVariantItem;
  methods: FormulaVariantItem[];
  learningStatuses: Record<string, FormulaLearningStatus>;
  onChange(method: FormulaVariantItem): void;
}) {
  const { t } = useLanguage();
  const label = t("切换公式方法");
  return (
    <FormulaMenu kind="method" label={label} selected={active.key}
      triggerLabel={`${label} · ${t(active.name)}`} triggerContent={<span>{t(active.name)}</span>}
      options={methods.map((method) => ({
        key: method.key,
        content: <>
          <span>{t(method.name)}</span>
          <FormulaLearningTag status={getFormulaLearningStatus(learningStatuses, method.key)} />
        </>,
        select: () => onChange(method),
      }))} />
  );
}

export function FormulaStatusSelect({ status, onChange }: {
  status: FormulaLearningStatus;
  onChange(status: FormulaLearningStatus): void;
}) {
  const { t } = useLanguage();
  return (
    <FormulaMenu kind="status" label={t("切换学习状态")} selected={status}
      triggerContent={<FormulaLearningTag status={status} />}
      options={FORMULA_LEARNING_STATUSES.map(({ key }) => ({
        key,
        content: <FormulaLearningTag status={key} />,
        select: () => onChange(key),
      }))} />
  );
}
