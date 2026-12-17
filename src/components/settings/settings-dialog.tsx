"use client";

import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/components/i18n/language-provider";

type DialogOptions = {
  title: string;
  detail?: string;
  message?: string;
  confirmLabel: string;
  inputLabel?: string;
  initialValue?: string;
  danger?: boolean | "primary";
};

export function useSettingsDialog() {
  const [options, setOptions] = useState<DialogOptions | null>(null);
  const pending = useRef<((value: string | null) => void) | null>(null);
  const completed = useRef<{ resolve: (value: string | null) => void; value: string | null } | null>(null);
  const request = useCallback((next: DialogOptions) => new Promise<string | null>((resolve) => {
    pending.current?.(null);
    pending.current = resolve;
    setOptions(next);
  }), []);
  const finish = useCallback((value: string | null) => {
    if (pending.current) completed.current = { resolve: pending.current, value };
    pending.current = null;
    setOptions(null);
  }, []);
  // Resume the operation after the modal has left the DOM, so its result can be announced.
  useEffect(() => {
    if (options || !completed.current) return;
    const result = completed.current;
    completed.current = null;
    result.resolve(result.value);
  }, [options]);
  useEffect(() => () => {
    pending.current?.(null);
    completed.current?.resolve(null);
  }, []);
  return {
    request,
    dialog: options ? <SettingsDialog options={options} onFinish={finish} /> : null,
  };
}

function SettingsDialog({ options, onFinish }: { options: DialogOptions; onFinish: (value: string | null) => void }) {
  const [name, setName] = useState(options.initialValue ?? "");
  return (
    <SettingsFormDialog {...options} disabled={!!options.inputLabel && !name.trim()}
      onCancel={() => onFinish(null)} onSubmit={() => onFinish(name.trim())}>
      {options.inputLabel && <label className="settings-auth-field"><span>{options.inputLabel}</span>
        <input value={name} maxLength={80} required onChange={(event) => setName(event.target.value)} />
      </label>}
    </SettingsFormDialog>
  );
}

type SettingsFormDialogProps = Omit<DialogOptions, "inputLabel" | "initialValue"> & {
  children: ReactNode;
  disabled?: boolean;
  onCancel(): void;
  onSubmit(form: HTMLFormElement): void;
};

export function SettingsFormDialog({ children, disabled, onCancel, onSubmit, ...options }: SettingsFormDialogProps) {
  const { t } = useLanguage();
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement;
    const overflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = overflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);
  return createPortal(
    <dialog ref={ref} className="ui-settings-dialog" aria-labelledby={`${id}-title`}
      aria-describedby={[options.detail && `${id}-detail`, options.message && `${id}-message`].filter(Boolean).join(" ") || undefined}
      onCancel={(event) => { event.preventDefault(); onCancel(); }}>
      <form onSubmit={(event) => { event.preventDefault(); if (!disabled) onSubmit(event.currentTarget); }}>
        <div className="ui-settings-dialog-heading">
          <h2 id={`${id}-title`} className="ui-section-title">{options.title}</h2>
          {options.detail && <p className="ui-settings-dialog-detail" id={`${id}-detail`}>{options.detail}</p>}
        </div>
        {options.message && <p id={`${id}-message`}>{options.message}</p>}
        {children}
        <div className="ui-setting-actions">
          <button type="button" className="ui-setting-action" onClick={onCancel}>{t("取消")}</button>
          <button type="submit" className={`ui-setting-action ${options.danger ? "ui-setting-action-danger" : "ui-setting-action-primary"}${options.danger === "primary" ? " ui-setting-action-danger-primary" : ""}`}
            disabled={disabled}>{options.confirmLabel}</button>
        </div>
      </form>
    </dialog>, document.body,
  );
}
