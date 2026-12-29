"use client";
import { MetricText } from "@/components/ui/metric-text";
import { FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { useLanguage } from "@/components/i18n/language-provider";
import { renderScoreValue, SolveMetrics } from "@/components/practice/solve-metrics";
import { SolveTimeline } from "@/components/practice/solve-timeline";
import { useLiveTime } from "@/components/ui/live-time";
import type { SnapshotStore } from "@/lib/browser/snapshot-store";
import { SolveRecordDetails } from "@/components/records/solve-record-details";
import { type CubeFace } from "@/lib/cube/smart-cube";
import type { FormulaRecognitionResult } from "@/lib/formulas/formula-recognition";
import { f2lSubphaseMetricDelta } from "@/lib/records/phase-metrics";
import { type SolveHistoryEntry } from "@/lib/records/solve-history";
import { calculateTps,formatTps } from "@/lib/records/tps";
import type { SolveTimelineRecord } from "@/lib/training/practice-model";
import {
  F2L_SUBPHASES, fmtSolveDate, formatCurrentSolveTps, formatF2lSubphaseMoveDelta,
  formatPhaseMoveDelta, formatPhaseTimeDelta, toHistoryCfopMetrics, toHistoryF2lSubphaseMetrics,
  type DailyTestRun, type LiveCfopMetrics, type LiveF2lSubphaseMetrics, type Phase,
} from "@/lib/training/practice-model";
import { fmtSeconds, fmtShort } from "@/lib/utils/format";
import { type CSSProperties, type RefObject, useRef } from "react";
import { createPortal } from "react-dom";

type PracticeHistoryPanelProps = {
  dailyTest: DailyTestRun | null;
  stats: { best: number | null; avg5: number | null; stableScore: number | null; count: number };
  stableScoreDescription: string;
  history: SolveHistoryEntry[];
  historyListRef: RefObject<HTMLDivElement | null>;
  historyRowSize: number;
  recentHistory: SolveHistoryEntry[];
  recentFastest: number;
  onCloseHistoryTip(): void;
  showHistoryCfopTip: (target: HTMLElement, entry: SolveHistoryEntry, historyNumber: number, pointer?: { x: number; y: number; }) => void;
  historyDialogOpen: boolean;
  onOpenHistory(): void;
  historyCfopTip: HistoryCfopTip | null;
};

function statTime(ms: number | null) {
  return ms == null ? "—" : <>{fmtSeconds(ms)}<small>s</small></>;
}

export function PracticeHistoryPanel({
  dailyTest,
  stats,
  stableScoreDescription,
  history,
  historyListRef,
  historyRowSize,
  recentHistory,
  recentFastest,
  onCloseHistoryTip,
  showHistoryCfopTip,
  historyDialogOpen,
  onOpenHistory,
  historyCfopTip, }: PracticeHistoryPanelProps) {
  const { t, locale } = useLanguage();
  const historyTipRef = useRef<HTMLDivElement>(null);

  function moveHistoryArrow(x: number, y: number) {
    const tip = historyTipRef.current;
    if (!tip || !historyCfopTip) return;
    const sideways = historyCfopTip.placement === "right";
    const offset = sideways ? y - historyCfopTip.top : x - historyCfopTip.left;
    const size = sideways ? tip.offsetHeight : tip.offsetWidth;
    tip.style.setProperty(sideways ? "--tip-arrow-top" : "--tip-arrow-left",
      `${Math.min(size - 22, Math.max(22, offset))}px`);
  }

  return (
    <div className="stats practice-stats ui-info-panel" inert={!!dailyTest}>
      <div className="practice-card-head">
        <div className="practice-title-line">
          <div className="practice-card-title">{t("数据统计")}</div>
          <span className="practice-kicker" aria-hidden="true">STATISTICS</span>
        </div>
      </div>
      <div className="stat-grid">
        <div className="st"><div className="st-l">{t("总次数")}</div><div className="st-v">{stats.count}</div></div>
        <div className="st"><div className="st-l">{t("最佳")}</div><div className="st-v">{statTime(stats.best)}</div></div>
        <div className="st"><div className="st-l">{locale === "en" ? "Ao5" : "AO5"}</div><div className="st-v">{statTime(stats.avg5)}</div></div>
        <div className="st st-stable-score" tabIndex={0}>
          <div className="st-l">{t("稳定成绩")}</div>
          <div className="st-v">{statTime(stats.stableScore)}</div>
          <span className="stable-score-popover" role="tooltip">
            {stableScoreDescription}
          </span>
        </div>
      </div>
      <div className="practice-summary-history" aria-label={t("历史成绩")}>
        {history.length === 0 ? (
          <div className="hist-empty">{t("尚无记录")}</div>
        ) : (
          <div
            className="hist-list"
            ref={historyListRef}
            style={{ "--history-row-size": `${historyRowSize}px` } as CSSProperties}
          >
            {recentHistory.map((entry, index) => {
              const barWidth = recentFastest > 0 ? `${Math.max(12, (recentFastest / entry.ms) * 100)}%` : "0%";
              const historyNumber = stats.count - index;
              return (
                <div
                  key={`${entry.ts}-${index}`}
                  className="hist-row"
                  tabIndex={0}
                  aria-label={[
                    locale === "en" ? `Solve #${historyNumber}` : `历史记录 #${historyNumber}`,
                    fmtShort(entry.ms),
                    entry.source === "timer" ? t("纯计时器") : entry.moves == null ? t("步数未知") : t(`${entry.moves}步`),
                  ].join(locale === "en" ? ", " : "，")}
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) onCloseHistoryTip();
                  }}
                  onFocus={(event) => {
                    if (event.target === event.currentTarget) showHistoryCfopTip(event.currentTarget, entry, historyNumber);
                  }}
                  onMouseEnter={(event) => showHistoryCfopTip(event.currentTarget, entry, historyNumber, { x: event.clientX, y: event.clientY })}
                  onMouseMove={(event) => moveHistoryArrow(event.clientX, event.clientY)}
                  onMouseLeave={() => onCloseHistoryTip()}
                >
                  <span className="hr-i">#{String(historyNumber).padStart(3, "0")}</span>
                  <span className="hr-track" aria-hidden="true">
                    <span className="hr-bar" style={{ width: barWidth }}></span>
                  </span>
                  <span className={`hr-m${entry.source === "timer" ? " source-timer" : ""}`}>
                    {entry.source === "timer" ? t("计时") : <MetricText>{entry.moves == null ? "—" : t(`${entry.moves}步`)}</MetricText>}
                  </span>
                  {entry.source !== "timer" && <span className="hr-tps">{formatTps(calculateTps(entry.moves, entry.ms))} <small>TPS</small></span>}
                  <span className="hr-t">{statTime(entry.ms)}</span>
                </div>
              );
            })}
          </div>
        )}
        <button
          className="hist-more-btn"
          type="button"
          aria-label={t("查看更多")}
          aria-haspopup="dialog"
          aria-expanded={historyDialogOpen}
          onClick={(event) => {
            // Only keyboard activation needs the dialog to restore button focus.
            if (event.detail > 0) event.currentTarget.blur();
            onCloseHistoryTip();
            onOpenHistory();
          }}
        >
          {t("更多")}
        </button>
        {historyCfopTip && createPortal((
          <div
            ref={historyTipRef}
            className={`stats-cfop-floating-tip practice-cfop-floating-tip tip-${historyCfopTip.placement}`}
            role="tooltip"
            style={{
              left: historyCfopTip.left,
              top: historyCfopTip.top,
              "--tip-arrow-left": `${historyCfopTip.arrowLeft}px`,
              "--tip-arrow-top": `${historyCfopTip.arrowTop ?? 22}px`,
            } as CSSProperties}
          >
            <div className="hcf-head">
              <span>#{String(historyCfopTip.historyNumber).padStart(3, "0")}</span>
              <b>{fmtSolveDate(historyCfopTip.entry.ts)}</b>
            </div>
            <SolveRecordDetails entry={historyCfopTip.entry} />
          </div>
        ), document.body)}

      </div>
    </div>
  );
}

type PracticeScorePanelProps = {
  solveTime: SnapshotStore<number>;
  solveMoveCount: number | null;
  currentSolveTimeline: SolveTimelineRecord | null;
  phase: Phase;
  stageGuidanceVisible: boolean;
  cfopTimes: LiveCfopMetrics;
  cfopMoves: LiveCfopMetrics;
  f2lSubTimes: LiveF2lSubphaseMetrics;
  f2lSubMoves: LiveF2lSubphaseMetrics;
  solveFormulas: Partial<Record<"oll" | "pll", FormulaRecognitionResult>>;
  formulaTopViewFaceColors: Record<CubeFace, string>;
};

function PracticeLiveScore({ solveTime, solveMoveCount, currentSolveTimeline, phase, stageGuidanceVisible }: Pick<PracticeScorePanelProps,
  "solveTime" | "solveMoveCount" | "currentSolveTimeline" | "phase" | "stageGuidanceVisible">) {
  const { t } = useLanguage();
  const solveMs = useLiveTime(solveTime);
  return (
    <SolveMetrics
      time={fmtShort(solveMs)}
      moves={solveMoveCount}
      tps={formatCurrentSolveTps(solveMoveCount, solveMs)}
      timeline={currentSolveTimeline && (
        <SolveTimeline record={currentSolveTimeline} label={t("CFOP 阶段用时")} moveUnit={t("步")} placementKey={`${phase}:${stageGuidanceVisible}`} />
      )}
    />
  );
}

export function PracticeScorePanel({
  solveTime,
  solveMoveCount,
  currentSolveTimeline,
  phase,
  stageGuidanceVisible,
  cfopTimes,
  cfopMoves,
  f2lSubTimes,
  f2lSubMoves,
  solveFormulas,
  formulaTopViewFaceColors,
}: PracticeScorePanelProps) {
  const { t, locale } = useLanguage();
  const times = toHistoryCfopMetrics(cfopTimes);
  const moves = toHistoryCfopMetrics(cfopMoves);
  const f2lTimes = toHistoryF2lSubphaseMetrics(f2lSubTimes);
  const f2lMoves = toHistoryF2lSubphaseMetrics(f2lSubMoves);
  const pairTimes = F2L_SUBPHASES.map(({ key }) => f2lSubphaseMetricDelta(times, f2lTimes, key));
  const longest = pairTimes.every(time => time !== null) ? Math.max(...pairTimes) : 0;
  const stages = ["cross", "f2l", "oll", "pll"] as const;
  const activeStage = phase === "solving" ? stages.find((key) => cfopTimes[key] === null) : null;

  return (
    <div className="practice-score-panel ui-info-panel">
      <div className="practice-card-head">
        <div className="practice-title-line">
          <div className="practice-card-title">{t("当前成绩")}</div>
          <span className="practice-kicker" aria-hidden="true">SCORE</span>
        </div>
      </div>
      <PracticeLiveScore
        solveTime={solveTime}
        solveMoveCount={solveMoveCount}
        currentSolveTimeline={currentSolveTimeline}
        phase={phase}
        stageGuidanceVisible={stageGuidanceVisible}
      />
      <div className="solve-phase-grid" aria-label={t("CFOP 阶段用时")}>
        {stages.map((key) => {
          const formula = key === "oll" || key === "pll" ? solveFormulas[key] : undefined;
          const tooltipId = key === "f2l" ? "current-f2l-subphase-tooltip"
            : formula ? `current-${key}-formula-tooltip` : undefined;
          return (
            <div
              key={key}
              className={`solve-phase-card solve-phase-card-${key}`}
              aria-current={activeStage === key ? "step" : undefined}
              tabIndex={tooltipId ? 0 : undefined}
              aria-describedby={tooltipId}
            >
              <span>{key === "cross" ? "Cross" : key.toUpperCase()}</span>
              <b>
                {renderScoreValue(formatPhaseTimeDelta(times, key))}
                <small className="solve-phase-moves"> / <MetricText>{t(formatPhaseMoveDelta(moves, key))}</MetricText></small>
              </b>
              {key === "f2l" && (
                <div id={tooltipId} className="f2l-subphase-popover" role="tooltip" aria-label={t("F2L 子阶段用时和步数")}>
                  {F2L_SUBPHASES.map(({ key: subphase }, index) => (
                    <span key={subphase}>
                      <strong>{locale === "en" ? `Pair ${index + 1}` : `第${index + 1}对`}</strong>
                      <em className={longest > 0 && pairTimes[index] === longest ? "is-longest" : undefined}>
                        {fmtShort(pairTimes[index])}
                      </em>
                      <b><MetricText>{t(formatF2lSubphaseMoveDelta(moves, f2lMoves, subphase))}</MetricText></b>
                    </span>
                  ))}
                </div>
              )}
              {formula && (
                <div id={tooltipId} className="solve-formula-popover" role="tooltip">
                  <strong>{t(formula.name)}</strong>
                  <FormulaTopViewImage
                    facelets={formula.facelets}
                    faceColors={formulaTopViewFaceColors}
                    arrows={formula.arrows}
                    className="solve-formula-preview"
                    title={t(formula.name)}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type HistoryCfopTip = {
  entry: SolveHistoryEntry;
  historyNumber: number;
  left: number;
  top: number;
  arrowLeft: number;
  arrowTop?: number;
  placement: "above" | "below" | "right";
};
