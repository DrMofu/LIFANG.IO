"use client";
import { useLanguage } from "@/components/i18n/language-provider";
import { AlgorithmStepToken } from "@/components/ui/algorithm-step-token";
import type { ScrambleProgress } from "@/lib/training/scramble-guide";
import { useLayoutEffect, useRef } from "react";

type PracticeScramblePanelProps = {
  mode: "guided";
  progress: ScrambleProgress;
} | {
  mode: "solve";
  progress: ScrambleProgress;
  done: boolean;
} | {
  mode: "manual";
  moves: string[];
  dailyProgress: number | null;
  dailyTarget: number;
  changeDisabled: boolean;
  onChange(): void;
};

export function PracticeScramblePanel(props: PracticeScramblePanelProps) {
  const { t } = useLanguage();
  const grid = useRef<HTMLDivElement>(null);
  const title = props.mode === "solve" ? t("智能求解") : t("打乱公式");
  const progress = props.mode === "manual" ? null : props.progress;
  const completed = progress?.completed ?? [];
  const corrections = progress?.corrections ?? [];
  const remaining = props.mode === "manual" ? props.moves : props.progress.remaining;
  const partialMove = progress?.status === "partial" && !corrections.length ? progress.originalDoubleMove : undefined;
  const total = completed.length + remaining.length;
  const finished = props.mode === "solve" && (props.done || progress?.status === "confirming");

  useLayoutEffect(() => {
    const container = grid.current;
    if (!progress || !container) return;
    const follow = () => {
      const token = container.querySelector(".next");
      if (!token) return;
      const bounds = container.getBoundingClientRect();
      const active = token.getBoundingClientRect();
      if (active.top < bounds.top + 3) container.scrollTop += active.top - bounds.top - 3;
      else if (active.bottom > bounds.bottom - 3) container.scrollTop += active.bottom - bounds.bottom + 3;
    };
    follow();
    const observer = new ResizeObserver(follow);
    observer.observe(container);
    return () => observer.disconnect();
  }, [progress]);

  return (
    <div className="stage-hint scramble-stage-hint ui-info-panel" role="status" aria-label={title}>
      <div className="ui-section-head sh-head-scramble">
        <div className="ui-section-title-line">
          <div className="ui-section-title">{title}</div>
          {props.mode !== "solve" && <span className="ui-section-kicker" aria-hidden="true">SCRAMBLE</span>}
        </div>
        <div className="sh-actions">
          {props.mode === "manual" ? (
            <>
              {props.dailyProgress !== null && <div className="sh-counter metric-value">
                <span className="sh-counter-num">{props.dailyProgress + 1}</span><span className="sh-counter-sep">/</span><span className="sh-counter-total">{props.dailyTarget}</span>
              </div>}
              <button className="sh-cancel" onClick={props.onChange} disabled={props.changeDisabled} aria-label={t("更换打乱公式")}>{t("换一条")}</button>
            </>
          ) : !remaining.length && !corrections.length && !finished ? (
            <span className="sh-counter">{t("状态同步")}</span>
          ) : total > 0 && (
            <div className="sh-counter metric-value">
              <span className="sh-counter-num">{Math.min(completed.length + 1, total)}</span><span className="sh-counter-sep">/</span><span className="sh-counter-total">{total}</span>
            </div>
          )}
        </div>
      </div>
      <div className="sh-grid" ref={grid}>
        {completed.map((move, index) => (
          <AlgorithmStepToken key={index} move={move} index={index} status="correct" />
        ))}
        {corrections.map((move, index) => (
          <AlgorithmStepToken key={index} move={move} index={index} showIndex={false}
            className="scramble-correction" active={index === 0} />
        ))}
        {remaining.map((move, index) => (
          <AlgorithmStepToken key={index} index={completed.length + index}
            move={index === 0 && partialMove ? partialMove : move}
            status={index === 0 && partialMove ? "partial" : "pending"}
            className={index === 0 && progress?.status === "correction" ? "scramble-correction" : undefined}
            active={!!progress && !corrections.length && index === 0} />
        ))}
      </div>
      {finished && (
        <div className="sh-notice">
          {props.done ? t("智能求解完成，真实魔方已复原。") : t("正在确认魔方是否复原…")}
        </div>
      )}
    </div>
  );
}
