"use client";

import { useLanguage } from "@/components/i18n/language-provider";
import { PracticeMobileDialog } from "@/components/practice/practice-mobile-panels";
import { useHistoryPreview } from "@/components/practice/use-history-preview";
import { useHistoryDeleteConfirmation } from "@/components/records/use-history-delete-confirmation";
import type { TurnRecognitionResult } from "@/lib/training/turn-recognition-history";
import { fmtShort } from "@/lib/utils/format";
import { useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

export function TrainerRecognitionHistory({ history, isSmallScreen, onDelete }: { history: TurnRecognitionResult[]; isSmallScreen: boolean; onDelete(id: string): void }) {
  const { t, locale } = useLanguage();
  const empty = t(locale === "en" ? "暂无记录" : "尚无记录");
  const { historyListRef, historyRows, historyRowSize } = useHistoryPreview(history.length, isSmallScreen);
  const [expanded, setExpanded] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const { requestDelete, deleteConfirmation } = useHistoryDeleteConfirmation();

  function rows(entries: TurnRecognitionResult[], deletable = false) {
    const fastest = Math.min(...entries.map((entry) => entry.responseTotalMs / (entry.correct + entry.wrong)));
    return entries.map((entry, index) => {
      const attempts = entry.correct + entry.wrong;
      const responseMs = entry.responseTotalMs / attempts;
      const barWidth = responseMs === 0 ? 100 : fastest / responseMs * 100;
      const counts = `${t("正确")} ${entry.correct} / ${t("错误")} ${entry.wrong}`;
      return (
        <div className="hist-row" key={entry.id} data-tooltip={counts}>
          <span className="hr-i">#{history.length - index}</span>
          <span className="hr-track" aria-hidden="true">{barWidth > 0 && <span className="hr-bar" style={{ width: `${barWidth}%` }} />}</span>
          <span className="hr-t" aria-label={t("平均反应")}>{fmtShort(responseMs)}</span>
          <span className="hr-m metric-value" aria-label={counts}>{entry.correct}/{entry.wrong}</span>
          {deletable && <button type="button" className="solve-history-delete" aria-label={locale === "en" ? `Delete attempt #${history.length - index}` : `删除历史记录 #${history.length - index}`} onClick={() => {
            setDeleteError(false);
            requestDelete(() => {
              try { onDelete(entry.id); }
              catch { setDeleteError(true); }
            });
          }}>×</button>}
        </div>
      );
    });
  }

  return (
    <div className="practice-summary-history" aria-label={t("trainer.history")}>
      {history.length === 0 ? <div className="hist-empty">{empty}</div> : (
        <div className="hist-list hist-list-no-moves trainer-recognition-history" ref={historyListRef} style={{ "--history-row-size": `${historyRowSize}px` } as CSSProperties}>
          {rows(history.slice(0, historyRows))}
        </div>
      )}
      <button className="hist-more-btn" type="button" aria-label={t("查看更多")} aria-haspopup="dialog" aria-expanded={expanded} onClick={() => setExpanded(true)}>{t("更多")}</button>
      {expanded && createPortal(<PracticeMobileDialog title={t("trainer.history")} restoreFocus={false} onClose={() => { setExpanded(false); setDeleteError(false); }}>
        {deleteError && <div className="sh-notice error" role="alert">{t("删除失败，请重试")}</div>}
        {history.length === 0 ? <div className="hist-empty">{empty}</div> : <div className="hist-list hist-list-no-moves trainer-recognition-history trainer-recognition-history-dialog">{rows(history, true)}</div>}
        {deleteConfirmation}
      </PracticeMobileDialog>, document.querySelector(".lf-trainer-app") ?? document.body)}
    </div>
  );
}
