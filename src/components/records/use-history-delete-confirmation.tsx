"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/components/i18n/language-provider";

const DELETE_REMINDER_KEY = "lifang:history-delete-skip-date:v1";

function localDate() {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function DeleteConfirmation({ onCancel, onConfirm }: {
  onCancel: () => void;
  onConfirm: (skipToday: boolean) => void;
}) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const [skipToday, setSkipToday] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  return createPortal(
    <dialog ref={ref} className="ui-settings-dialog" aria-labelledby="solve-delete-title" aria-describedby="solve-delete-message"
      onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onCancel(); }}>
      <form onSubmit={(event) => { event.preventDefault(); onConfirm(skipToday); }}>
        <h2 id="solve-delete-title" className="ui-section-title">{t("删除确认")}</h2>
        <p id="solve-delete-message">{t("确定删除这条成绩吗？")}</p>
        <label className="settings-toggle-row">
          <input type="checkbox" checked={skipToday} onChange={(event) => setSkipToday(event.target.checked)} />
          <span className="settings-toggle-copy"><b>{t("本日不再提醒")}</b></span>
        </label>
        <div className="ui-setting-actions">
          <button type="button" className="ui-setting-action" autoFocus onClick={onCancel}>{t("取消")}</button>
          <button type="submit" className="ui-setting-action ui-setting-action-danger">{t("确认删除")}</button>
        </div>
      </form>
    </dialog>, document.body,
  );
}
export function useHistoryDeleteConfirmation() {
  const [pendingDelete, setPendingDelete] = useState<{ action(): void } | null>(null);
  const skipDate = useRef<string | null>(null);

  function requestDelete(action: () => void) {
    const today = localDate();
    let savedDate = skipDate.current;
    try { savedDate = localStorage.getItem(DELETE_REMINDER_KEY) ?? savedDate; } catch { /* Storage may be unavailable. */ }
    if (savedDate === today) action();
    else setPendingDelete({ action });
  }

  function confirmDelete(skipToday: boolean) {
    if (!pendingDelete) return;
    if (skipToday) {
      skipDate.current = localDate();
      try { localStorage.setItem(DELETE_REMINDER_KEY, skipDate.current); } catch { /* Keep the preference for this dialog session. */ }
    }
    pendingDelete.action();
    setPendingDelete(null);
  }

  return {
    requestDelete,
    deleteConfirmation: pendingDelete ? <DeleteConfirmation onCancel={() => setPendingDelete(null)} onConfirm={confirmDelete} /> : null,
  };
}
