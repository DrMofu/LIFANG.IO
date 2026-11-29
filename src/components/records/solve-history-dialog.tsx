"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/components/i18n/language-provider";
import { fmtShort } from "@/lib/utils/format";
import { calculateTps, formatTps } from "@/lib/records/tps";
import type { SolveHistoryEntry } from "@/lib/records/solve-history";

const PAGE_SIZE = 20;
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
const PHASES = ["cross", "f2l", "oll", "pll"] as const;
const PHASE_LABELS = ["Cross", "F2L", "OLL", "PLL"];

function phaseTimes(entry: SolveHistoryEntry) {
  return PHASES.map((phase, index) => {
    const end = entry.cfop?.[phase];
    const start = index === 0 ? 0 : entry.cfop?.[PHASES[index - 1]];
    return entry.source !== "timer" && typeof end === "number" && typeof start === "number"
      && Number.isFinite(end) && Number.isFinite(start) && start >= 0 && end >= start
      ? fmtShort(end - start) : "—";
  });
}

export function SolveHistoryDialog({ history, onClose, onDelete }: {
  history: SolveHistoryEntry[];
  onClose: () => void;
  onDelete: (index: number, entry: SolveHistoryEntry) => void;
}) {
  const { locale, t } = useLanguage();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [pendingDelete, setPendingDelete] = useState<{ index: number; entry: SolveHistoryEntry } | null>(null);
  const skipDate = useRef<string | null>(null);

  function requestDelete(index: number, entry: SolveHistoryEntry) {
    const today = localDate();
    let savedDate = skipDate.current;
    try { savedDate = localStorage.getItem(DELETE_REMINDER_KEY) ?? savedDate; } catch { /* Storage may be unavailable. */ }
    if (savedDate === today) onDelete(index, entry);
    else setPendingDelete({ index, entry });
  }

  function confirmDelete(skipToday: boolean) {
    if (!pendingDelete) return;
    if (skipToday) {
      skipDate.current = localDate();
      try { localStorage.setItem(DELETE_REMINDER_KEY, skipDate.current); } catch { /* Keep the preference for this dialog session. */ }
    }
    onDelete(pendingDelete.index, pendingDelete.entry);
    setPendingDelete(null);
  }
  // Omit timeZone so both formatters use the user's current device time zone.
  const { dateFormat, timeFormat } = useMemo(() => ({
    dateFormat: new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-GB", {
      year: "numeric", month: "2-digit", day: "2-digit",
    }),
    timeFormat: new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-GB", {
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
    }),
  }), [locale]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="dl-history-dialog solve-history-dialog ui-info-panel"
      aria-labelledby="solve-history-title"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
      }}
    >
      <div className="dl-history-dialog-head">
        <div className="ui-section-title-line"><h2 className="ui-section-title" id="solve-history-title">{t("历史成绩")}</h2><span className="ui-section-kicker" aria-hidden="true">HISTORY</span></div>
        <button type="button" className="dl-history-close" aria-label={t("关闭")} onClick={onClose}>×</button>
      </div>
      {history.length === 0 ? <div className="dl-history-empty">{t("尚无记录")}</div> : (
        <div className="dl-history-table-wrap">
          <table className="dl-history-table solve-history-table">
            <thead>
              <tr>
                <th scope="col">{t("编号")}</th>
                <th scope="col">{t("日期")}</th>
                <th scope="col">{t("步数")}</th>
                <th scope="col">TPS</th>
                <th scope="col" className="solve-history-cfop-column">CFOP</th>
                {PHASE_LABELS.map((label) => <th scope="col" className="solve-history-phase-column" key={label}>{label}</th>)}
                <th scope="col">{t("用时")}</th>
                <th scope="col" aria-label={t("删除")}></th>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, visibleCount).map((entry, index) => {
                const number = history.length - index;
                const times = phaseTimes(entry);
                const moves = entry.source === "timer" ? null : entry.moves;
                const speed = calculateTps(moves, entry.ms);
                return (
                  <tr key={`${entry.ts}-${index}`}>
                    <td className="solve-history-number">#{number}</td>
                    <td className="dl-history-date"><time dateTime={new Date(entry.ts).toISOString()}>{dateFormat.format(entry.ts)}<small>{timeFormat.format(entry.ts)}</small></time></td>
                    <td className="solve-history-moves" data-missing={moves == null}>{moves ?? "—"}</td>
                    <td className="solve-history-tps" data-missing={speed === null}>{formatTps(speed)}</td>
                    <td className="solve-history-cfop-column">
                      <div className="solve-history-cfop-grid">
                        {times.map((time, phaseIndex) => <span key={PHASES[phaseIndex]}><span>{PHASE_LABELS[phaseIndex]}</span><b className="solve-history-phase-value" data-missing={time === "—"}>{time}</b></span>)}
                      </div>
                    </td>
                    {times.map((time, phaseIndex) => <td className="solve-history-phase-column" key={PHASES[phaseIndex]}><span className="solve-history-phase-value" data-missing={time === "—"}>{time}</span></td>)}
                    <td className="dl-history-score">{fmtShort(entry.ms)}</td>
                    <td><button type="button" className="solve-history-delete" aria-label={t(`删除历史记录 #${number}`)} onClick={() => requestDelete(index, entry)}>×</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {visibleCount < history.length && (
            <div className="solve-history-load-more">
              <button type="button" className="ui-setting-action dl-history-open" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>
                {t("显示更多")}
              </button>
            </div>
          )}
        </div>
      )}
      {pendingDelete && <DeleteConfirmation onCancel={() => setPendingDelete(null)} onConfirm={confirmDelete} />}
    </dialog>
  );
}
