"use client";

import { useEffect, useRef } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { fmtShort } from "@/lib/utils/format";
import { getDailyLevelExcludedSolveIndexes, type DailyLevelEntry } from "@/lib/records/solve-history";

type DailyTestResultDialogProps = {
  entry: DailyLevelEntry;
  onRetry?: () => void;
  onClose: () => void;
};

export function DailyTestResultDialog({ entry, onRetry, onClose }: DailyTestResultDialogProps) {
  const { t } = useLanguage();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const excluded = getDailyLevelExcludedSolveIndexes(entry.solves);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    continueRef.current?.focus();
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
      className="daily-result-dialog ui-info-panel"
      aria-labelledby="daily-result-title"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom
        ) onClose();
      }}
    >
      <header className="ui-section-head daily-result-head">
        <div className="ui-section-title-line"><h2 id="daily-result-title" className="ui-section-title">{t("dailyResult.title")}</h2><span className="ui-section-kicker" aria-hidden="true">DAILY TEST</span></div>
        <div className="daily-result-actions">
          <button type="button" className="ui-setting-action" disabled={!onRetry} onClick={onRetry}>{t("dailyResult.retry")}</button>
          <time dateTime={entry.localDate}>{entry.localDate}</time>
        </div>
      </header>
      <div className="daily-result-score">
        <span>{t("dailyResult.average")} <span className="daily-result-ao5">Ao5</span></span>
        <strong>{(entry.averageMs / 1000).toFixed(2)}<small>s</small></strong>
      </div>
      <ol className="daily-result-solves" aria-label={t("dailyResult.details")}>
        {entry.solves.map((solve, index) => (
          <li key={index} className={excluded.has(index) ? "is-excluded" : undefined}>
            {excluded.has(index) ? <s>{fmtShort(solve.ms)}</s> : fmtShort(solve.ms)}
          </li>
        ))}
      </ol>
      <button ref={continueRef} type="button" className="practice-btn practice-btn-primary" onClick={onClose}>{t("dailyResult.continue")}</button>
    </dialog>
  );
}
