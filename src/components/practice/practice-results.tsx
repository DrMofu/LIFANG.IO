"use client";
import { FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { useLanguage } from "@/components/i18n/language-provider";
import { SolveTimeline } from "@/components/practice/solve-timeline";
import { useLiveTime } from "@/components/ui/live-time";
import type { SnapshotStore } from "@/lib/browser/snapshot-store";
import { SolveRecordDetails } from "@/components/records/solve-record-details";
import { type CubeFace } from "@/lib/cube/smart-cube";
import type { FormulaRecognitionResult } from "@/lib/formulas/formula-recognition";
import { type SolveHistoryEntry } from "@/lib/records/solve-history";
import { calculateTps,formatTps } from "@/lib/records/tps";
import type { SolveTimelineRecord } from "@/lib/training/practice-model";
import {
  F2L_SUBPHASES, fmtSolveDate, formatCurrentSolveTps, formatF2lSubphaseMoveDelta, formatF2lSubphaseTimeDelta,
  formatPhaseMoveDelta, formatPhaseTimeDelta, toHistoryCfopMetrics, toHistoryF2lSubphaseMetrics,
  type DailyTestRun, type LiveCfopMetrics, type LiveF2lSubphaseMetrics, type Phase,
} from "@/lib/training/practice-model";
import { fmtSeconds, fmtShort } from "@/lib/utils/format";
import type { RefObject } from "react";
import { type CSSProperties } from "react";
import { createPortal } from "react-dom";

type PracticeHistoryPanelProps = {
  dailyTest: DailyTestRun | null;
  stats: { best: null; avg5: null; avg20: null; count: number; } | { best: number; avg5: number | null; avg20: number | null; count: number; };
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
  portalReady: boolean;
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
  portalReady,
  historyCfopTip, }: PracticeHistoryPanelProps) {
  const { t } = useLanguage();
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
        <div className="st"><div className="st-l">AO5</div><div className="st-v">{statTime(stats.avg5)}</div></div>
        <div className="st st-stable-score" tabIndex={0}>
          <div className="st-l">{t("稳定成绩")}</div>
          <div className="st-v">{statTime(stats.avg20)}</div>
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
              const historyNumber = history.length - index;
              return (
                <div
                  key={`${entry.ts}-${index}`}
                  className="hist-row"
                  tabIndex={0}
                  aria-label={t(`历史记录 #${historyNumber}，${fmtShort(entry.ms)
                    }，${entry.source === "timer" ? t("纯计时器") : entry.moves == null ? t("步数未知") : t(`${entry.moves}步`)}`)}
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) onCloseHistoryTip();
                  }}
                  onFocus={(event) => {
                    if (event.target === event.currentTarget) showHistoryCfopTip(event.currentTarget, entry, historyNumber);
                  }}
                  onMouseEnter={(event) => showHistoryCfopTip(event.currentTarget, entry, historyNumber, { x: event.clientX, y: event.clientY })}
                  onMouseLeave={() => onCloseHistoryTip()}
                >
                  <span className="hr-i">#{String(historyNumber).padStart(3, "0")}</span>
                  <span className="hr-track" aria-hidden="true">
                    <span className="hr-bar" style={{ width: barWidth }}></span>
                  </span>
                  <span className={`hr-m${entry.source === "timer" ? " source-timer" : ""}`}>
                    {entry.source === "timer" ? t("计时") : entry.moves == null ? "—" : t(`${entry.moves}步`)}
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
          onClick={() => {
            onCloseHistoryTip();
            onOpenHistory();
          }}
        >
          {t("更多")}
        </button>
        {portalReady && historyCfopTip && createPortal((
          <div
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
  const time = fmtShort(solveMs);
  const moves = solveMoveCount ?? "—";
  const averageTps = formatCurrentSolveTps(solveMoveCount, solveMs);
  return (
    <div className="solve-metric-main" aria-label={`${time}, ${moves} ${t("步")}, ${averageTps} TPS`}>
      <span
        className="solve-timeline-trigger"
        tabIndex={currentSolveTimeline ? 0 : undefined}
        aria-describedby={currentSolveTimeline ? "current-solve-timeline" : undefined}
      >
        <em style={{ "--score-length": time.length } as CSSProperties}>{time}</em>
        {currentSolveTimeline && (
          <SolveTimeline record={currentSolveTimeline} label={t("CFOP 阶段用时")} moveUnit={t("步")} placementKey={`${phase}:${stageGuidanceVisible}`} />
        )}
      </span>
      <div className="solve-metric-secondary">
        <b className="score-moves">{moves}<small>{t("步")}</small></b>
        <b className="score-tps">{averageTps}<small>TPS</small></b>
      </div>
    </div>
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
  const { t } = useLanguage();
  const times = toHistoryCfopMetrics(cfopTimes);
  const moves = toHistoryCfopMetrics(cfopMoves);
  const f2lTimes = toHistoryF2lSubphaseMetrics(f2lSubTimes);
  const f2lMoves = toHistoryF2lSubphaseMetrics(f2lSubMoves);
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
                {formatPhaseTimeDelta(times, key)}
                <small className="solve-phase-moves"> / {t(formatPhaseMoveDelta(moves, key))}</small>
              </b>
              {key === "f2l" && (
                <div id={tooltipId} className="f2l-subphase-popover" role="tooltip" aria-label={t("F2L 子阶段用时和步数")}>
                  {F2L_SUBPHASES.map(({ key: subphase }, index) => (
                    <span key={subphase}>
                      <strong>{index + 1}/4</strong>
                      <em>{formatF2lSubphaseTimeDelta(times, f2lTimes, subphase)}</em>
                      <b>{t(formatF2lSubphaseMoveDelta(moves, f2lMoves, subphase))}</b>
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
