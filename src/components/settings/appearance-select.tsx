"use client";

import { Check, ChevronDown } from "lucide-react";
import type { KeyboardEvent } from "react";
import { useSettingsPopover } from "./use-settings-popover";
import { useLanguage } from "@/components/i18n/language-provider";
import { useClientReady } from "@/lib/browser/client-ready";

type Choice<T extends string> = {
  value: T;
  label: string;
  colors: string[];
  disabled?: boolean;
};

function ColorSample({ label, colors }: Pick<Choice<string>, "label" | "colors">) {
  return (
    <>
      <span className={colors.length === 1 ? "appearance-chip" : "appearance-sample"} aria-hidden="true">
        {colors.map((color) => <span key={color} style={{ backgroundColor: color }} />)}
      </span>
      <span>{label}</span>
    </>
  );
}

export function AppearanceSelect<T extends string>({ id, selected, options, onSelect, columns }: {
  id: string;
  selected: T;
  options: Choice<T>[];
  onSelect: (value: T) => void;
  columns: 1 | 2;
}) {
  const { locale } = useLanguage();
  const ready = useClientReady();
  const { open, setOpen, trigger, panel } = useSettingsPopover(locale === "en" ? 256 : 208);
  const current = options.find((option) => option.value === selected)!;

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const { key } = event;
    const menu = panel.current!;
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
    event.preventDefault();
    const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('[role="option"]:enabled'));
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = key === "ArrowDown" ? columns : key === "ArrowUp" ? -columns : key === "ArrowLeft" ? -1 : 1;
    const next = key === "Home" ? 0 : key === "End" ? items.length - 1 :
      index < 0 ? items.findIndex((item) => item.getAttribute("aria-selected") === "true") :
      (index + step + items.length) % items.length;
    menu.showPopover();
    items[Math.max(next, 0)].focus({ preventScroll: index < 0 });
  }

  return (
    <div className="appearance-select" onKeyDown={navigate}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) panel.current?.hidePopover();
      }}>
      <button type="button" id={id} ref={trigger} className="settings-color-trigger"
        popoverTarget={`${id}-menu`} aria-haspopup="listbox" aria-controls={`${id}-menu`}
        aria-busy={!ready} aria-expanded={open} aria-describedby={`${id}-value`}>
        {ready && <span className="appearance-value" id={`${id}-value`}><ColorSample {...current} /></span>}
        <ChevronDown size={18} strokeWidth={2.25} aria-hidden />
      </button>
      <div id={`${id}-menu`} ref={panel} popover="auto" role="listbox" aria-labelledby={id}
        className="settings-color-menu" data-columns={columns}
        onBeforeToggle={(event) => setOpen(event.newState === "open")}>
        {options.map((option) => (
          <button key={option.value} type="button" role="option" className="settings-color-option"
            aria-selected={option.value === selected} disabled={option.disabled}
            onClick={() => {
              panel.current?.hidePopover();
              trigger.current?.focus({ preventScroll: true });
              if (option.value !== selected) onSelect(option.value);
            }}>
            <ColorSample {...option} />
            <Check size={16} strokeWidth={2.75} aria-hidden />
          </button>
        ))}
      </div>
    </div>
  );
}
