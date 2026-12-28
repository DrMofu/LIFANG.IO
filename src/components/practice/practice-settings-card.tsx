"use client";

import { ChevronDown } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useLanguage } from "@/components/i18n/language-provider";

type PracticeSettingsCardProps = {
  page: "practice" | "trainer";
  isSmallScreen: boolean;
  summary: [string, string];
  inert?: boolean;
  children: ReactNode;
};

function keepToggleKeysLocal(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.key === " " || event.key === "Enter") event.stopPropagation();
}

export function PracticeSettingsCard({ page, isSmallScreen, summary, inert, children }: PracticeSettingsCardProps) {
  const { t } = useLanguage();
  return (
    <PracticeCollapsibleCard
      className={`${page}-settings-panel`}
      title={t(page === "practice" ? "练习设置" : "专项设置")}
      kicker="SETTINGS"
      storageKey={`cube-${page}-settings-collapsed`}
      hideToggle={isSmallScreen}
      summary={summary}
      inert={inert}
    >
      {children}
    </PracticeCollapsibleCard>
  );
}

export function PracticeCollapsibleCard({
  className, title, kicker, storageKey, hideToggle, summary, inert, children,
}: {
  className: string;
  title: string;
  kicker: string;
  storageKey: string;
  hideToggle?: boolean;
  summary?: [string, string];
  inert?: boolean;
  children: ReactNode;
}) {
  const bodyId = useId();
  const body = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return !hideToggle && window.localStorage.getItem(storageKey) === "1";
    } catch {
      return false;
    }
  });

  function toggle() {
    const invalid = body.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
    if (invalid) {
      invalid.focus();
      return;
    }
    setCollapsed(!collapsed);
    try {
      window.localStorage.setItem(storageKey, collapsed ? "0" : "1");
    } catch {
      // The card still works when browser storage is unavailable.
    }
  }

  return (
    <div className={`practice-control-panel ${className} ui-info-panel`} inert={inert}>
      {!hideToggle && (
        <button
          type="button"
          className="practice-settings-toggle"
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          aria-labelledby={`${bodyId}-title`}
          aria-describedby={collapsed && summary ? `${bodyId}-summary` : undefined}
          onKeyDown={keepToggleKeysLocal}
          onKeyUp={keepToggleKeysLocal}
          onClick={(event) => {
            // A pointer click should leave Space available to the timer.
            if (event.detail > 0) event.currentTarget.blur();
            toggle();
          }}
        >
          <span className="practice-title-line">
            <span className="practice-card-title" id={`${bodyId}-title`}>{title}</span>
            <span className="practice-kicker" aria-hidden="true">{kicker}</span>
          </span>
          <ChevronDown size={20} strokeWidth={2.5} aria-hidden="true" />
          {summary && <span className="practice-settings-summary" id={`${bodyId}-summary`} aria-hidden={!collapsed}>
            <span>{summary[0]}</span>
            <span>{summary[1]}</span>
          </span>}
        </button>
      )}
      <div id={bodyId} ref={body} className="practice-settings-body" inert={collapsed}>
        <div className="practice-settings-fields">{children}</div>
      </div>
    </div>
  );
}
