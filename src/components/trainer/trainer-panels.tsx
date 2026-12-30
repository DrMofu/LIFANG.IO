"use client";
import { PracticeMobileDialog, PracticeMobilePanels, PracticeSettingsButton } from "@/components/practice/practice-mobile-panels";
import { PracticeSettingsCard } from "@/components/practice/practice-settings-card";
import { renderScoreValue, SolveMetrics } from "@/components/practice/solve-metrics";
import { LiveTime, useLiveTime } from "@/components/ui/live-time";
import type { SnapshotStore } from "@/lib/browser/snapshot-store";
import { calculateTps, formatTps } from "@/lib/records/tps";
import { fmtShort } from "@/lib/utils/format";
import { memo, type CSSProperties, type ReactNode } from "react";
import { Check, Redo, Undo } from "lucide-react";
import { FormulaCubeImage, FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { COLOR_HEX } from "@/lib/cube/cube-appearance";
import { TrainerMethodPicker,type TrainerMethod } from "@/components/trainer/trainer-method-picker";
import type { FormulaRotationOffset } from "@/lib/formulas/formula-rotation";
import { useLanguage } from "@/components/i18n/language-provider";
import { AlgorithmStepToken,type AlgorithmStepStatus } from "@/components/ui/algorithm-step-token";
import { MoveToken } from "@/components/ui/move-token";
import { SettingNumber,SettingToggle } from "@/components/ui/setting-controls";
import { FORMULAS } from "@/lib/formulas/formulas-data";
import { isFormulaTrainerPhase,MAX_TRAINER_SESSION_ROUNDS,MIN_TRAINER_SESSION_ROUNDS } from "@/lib/training/trainer-preferences";
import { TRAINER_SPECIALTIES, type FormulaHintStepStatus, type TrainerRoundResult, type TrainerSpecialty } from "@/lib/training/trainer-session-model";

type TrainerSettingsBase = {
  selectedPhase: TrainerSpecialty;
  onSelectPhase?: (phase: TrainerSpecialty) => void;
  sessionRoundLimit: number;
  settingsLocked: boolean;
  updateSessionRoundLimit: (value: string) => void;
};

type TrainerSettingsPanelProps = TrainerSettingsBase & {
  isRecognitionSpecialty: boolean;
  recognitionIncludeSlices: boolean;
  changeRecognitionIncludeSlices: (next: boolean) => void;
  recognitionIncludeWideMoves: boolean;
  changeRecognitionIncludeWideMoves: (next: boolean) => void;
  recognitionHintEnabled: boolean;
  changeRecognitionHintEnabled: (next: boolean) => void;
  onOpenFormulaLibrary(): void;
  selectedCaseIds: { f2l: string[]; oll: string[]; pll: string[]; };
  f2lEdgeOnly: boolean;
  changeF2lEdgeOnly: (next: boolean) => void;
  formulaHintEnabled: boolean;
  changeFormulaHintEnabled: (next: boolean) => void;
  formulaArrowEnabled: boolean;
  changeFormulaArrowEnabled: (next: boolean) => void;
  canUseFocusMode: boolean;
  f2lFocusMode: boolean;
  toggleF2lFocusMode: () => void;
  gyroDisabled: boolean;
  toggleGyroDisabled: () => void;
  resetDisplayOrientation: () => void;
  canResetDisplayOrientation: boolean;
};

export function TrainerSettingsCard({ sessionRoundLimit, settingsLocked, updateSessionRoundLimit, selectedPhase, onSelectPhase, hint, children }: TrainerSettingsBase & { hint: string; children: ReactNode }) {
  const { t, locale } = useLanguage();
  const rounds = locale === "en"
    ? `${sessionRoundLimit} ${sessionRoundLimit === 1 ? "round" : "rounds"} per set`
    : `每组 ${sessionRoundLimit} 轮`;
  return (
    <PracticeSettingsCard page="trainer" isSmallScreen={!!onSelectPhase} summary={[rounds, hint]}>
      {onSelectPhase && (
        <label className="ui-setting-row">
          <span>{t("练习内容")}</span>
          <select className="ui-setting-action" value={selectedPhase} disabled={settingsLocked}
            onChange={(event) => {
              const phase = TRAINER_SPECIALTIES.find((item) => item.key === event.target.value);
              if (phase && phase.key !== selectedPhase) onSelectPhase(phase.key);
            }}>
            {TRAINER_SPECIALTIES.map((phase) => <option key={phase.key} value={phase.key}>{t(phase.name)}</option>)}
          </select>
        </label>
      )}
      <label className="ui-setting-row trainer-round-setting">
        <span>
          <b>{t("每组测试轮数")}</b>
        </span>
        <SettingNumber data-testid="trainer-round-limit" min={MIN_TRAINER_SESSION_ROUNDS} max={MAX_TRAINER_SESSION_ROUNDS} value={sessionRoundLimit} disabled={settingsLocked} aria-label={t("每组测试轮数")} onCommit={(value) => updateSessionRoundLimit(String(value))} />
      </label>
      {children}
    </PracticeSettingsCard>
  );
}

export function TrainerSettingsPanel({ sessionRoundLimit, settingsLocked, updateSessionRoundLimit, isRecognitionSpecialty, recognitionIncludeSlices, changeRecognitionIncludeSlices, recognitionIncludeWideMoves, changeRecognitionIncludeWideMoves, recognitionHintEnabled, changeRecognitionHintEnabled, selectedPhase, onSelectPhase, onOpenFormulaLibrary, selectedCaseIds, f2lEdgeOnly, changeF2lEdgeOnly, formulaHintEnabled, changeFormulaHintEnabled, formulaArrowEnabled, changeFormulaArrowEnabled, canUseFocusMode, f2lFocusMode, toggleF2lFocusMode, gyroDisabled, toggleGyroDisabled, resetDisplayOrientation, canResetDisplayOrientation }: TrainerSettingsPanelProps) {
  const { t } = useLanguage();
  const hint = isRecognitionSpecialty
    ? t(recognitionHintEnabled ? "旋转箭头开" : "旋转箭头关")
    : t(formulaHintEnabled ? "公式提示开" : "公式提示关");

  return (
    <TrainerSettingsCard {...{ sessionRoundLimit, settingsLocked, updateSessionRoundLimit, selectedPhase, onSelectPhase, hint }}>
      {isRecognitionSpecialty ? (
        <div className="trainer-option-list">
          <SettingToggle label={t("加入中层转动")} checked={recognitionIncludeSlices} disabled={settingsLocked} onChange={changeRecognitionIncludeSlices} />
          <SettingToggle label={t("加入宽层转动")} checked={recognitionIncludeWideMoves} disabled={settingsLocked} onChange={changeRecognitionIncludeWideMoves} />
          <SettingToggle label={t("显示旋转箭头")} checked={recognitionHintEnabled} disabled={settingsLocked} onChange={changeRecognitionHintEnabled} />
        </div>
      ) : (
        <>
          <div className="trainer-option-list">
            {isFormulaTrainerPhase(selectedPhase) && (
              <button type="button" className="ui-setting-row trainer-library-button" disabled={settingsLocked} onClick={onOpenFormulaLibrary} aria-haspopup="dialog">
                <span><b>{t("formulaLibrary.title")}</b><small>{t("formulaLibrary.selected").replace("{count}", String(selectedCaseIds[selectedPhase].length)).replace("{total}", String(FORMULAS[selectedPhase].items.length))}</small></span>
                <span aria-hidden="true">›</span>
              </button>
            )}
            {selectedPhase === "f2l" && (
              <SettingToggle label={t("仅判定目标棱")} checked={f2lEdgeOnly} disabled={settingsLocked} onChange={changeF2lEdgeOnly} />
            )}
            <SettingToggle label={t("trainer.showAlgorithm")} checked={formulaHintEnabled} disabled={settingsLocked} onChange={changeFormulaHintEnabled} />
            <SettingToggle label={t("显示旋转箭头")} checked={formulaArrowEnabled} disabled={settingsLocked || !formulaHintEnabled} onChange={changeFormulaArrowEnabled} />
          </div>
        </>
      )}

      <div className="ui-setting-stack ui-setting-divider">
        {canUseFocusMode && <SettingToggle label={t("专注模式")} checked={f2lFocusMode} onChange={toggleF2lFocusMode} disabled={settingsLocked} shortcut="H" />}
        <SettingToggle label={t("connection.field.gyro")} checked={!gyroDisabled} onChange={toggleGyroDisabled} shortcut="L" />
      </div>
      <div className="ui-setting-actions ui-setting-divider">
        <button className="ui-setting-action trainer-reset-action" type="button" onClick={resetDisplayOrientation} disabled={!canResetDisplayOrientation} aria-keyshortcuts="R">{t("视角归位")}</button>
      </div>
    </TrainerSettingsCard>
  );
}

type TrainerCatalogPanelProps = {
  selectedPhase: TrainerSpecialty;
  selectPhase: (phase: TrainerSpecialty) => void;
  settingsLocked: boolean;
};

const iconColors = {
  U: "#f4f7ff", R: "#d6e1f4", F: "#e6edf9",
  D: COLOR_HEX.yellow, L: "#609eff", B: "#3678ea",
};

// In U/R/F order, color the FR edge and DFR corner on both visible sides.
const iconFacelets = {
  "color-reaction": "DDDDDDDDD" + "RRRRRRRRR" + "FFFFFFFFF",
  f2l: "UUUUUUUUU" + "RRRBRRBRR" + "FFFFFLFFL",
  oll: "UDUDDDUDU",
  pll: "DDDDDDDDD",
  "turn-recognition": "UUUUUUUUU" + "RRRRRRRRR" + "FFFFFFFFF",
};

const colorIcon = { ...iconColors, R: COLOR_HEX.orange, F: COLOR_HEX.green };

const TrainerPhaseIcon = memo(function TrainerPhaseIcon({ phase }: { phase: TrainerSpecialty }) {
  const facelets = iconFacelets[phase];
  return (
    <span className="trainer-phase-icon" aria-hidden="true">
      {phase === "oll" || phase === "pll" ? (
        <FormulaTopViewImage faceOnly transparentBackground cubeStyle="classic" facelets={facelets} faceColors={iconColors} />
      ) : (
        <FormulaCubeImage className="trainer-phase-cube" cubeStyle="classic" facelets={facelets} faceColors={phase === "color-reaction" ? colorIcon : iconColors} />
      )}
      {phase === "pll" && <>
        <Undo className="trainer-swap-top" size={16} strokeWidth={3} />
        <Undo className="trainer-swap-bottom" size={16} strokeWidth={3} />
      </>}
      {phase === "turn-recognition" && <Redo className="trainer-turn-arrow" size={40} strokeWidth={2} />}
    </span>
  );
});

export function TrainerCatalogPanel({ selectedPhase, selectPhase, settingsLocked }: TrainerCatalogPanelProps) {
  const { t } = useLanguage();
  return (
    <div className="practice-control-panel trainer-catalog-panel ui-info-panel">
      <div className="practice-title-line">
        <div className="practice-card-title">{t("trainer.content")}</div>
        <span className="practice-kicker" aria-hidden="true">TRAINING</span>
      </div>
      <div className="trainer-phase-list" role="group" aria-label={t("专项阶段选择")}>
        {TRAINER_SPECIALTIES.map(({ key, name }) => (
          <button
            key={key}
            type="button"
            className={key === "color-reaction" ? "trainer-color-option" : undefined}
            aria-label={t(name)}
            aria-pressed={selectedPhase === key}
            disabled={settingsLocked}
            onKeyDown={(event) => {
              if (event.key === " " || event.key === "Enter") event.stopPropagation();
            }}
            onClick={(event) => {
              if (event.detail > 0) event.currentTarget.blur();
              if (selectedPhase !== key) selectPhase(key);
            }}
          >
            <TrainerPhaseIcon phase={key} />
            {key === "turn-recognition" ? t("trainer.turns") : key === "color-reaction" ? t(name) : key.toUpperCase()}
            {selectedPhase === key && <Check size={16} strokeWidth={3} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}

type TrainerHintPanelProps = {
  methods: TrainerMethod[];
  phase: "f2l" | "oll" | "pll";
  rotation: FormulaRotationOffset;
  selectedMethod: string;
  methodLocked: boolean;
  onMethodChange(id: string): void;
  formulaHintMoves: string[];
  formulaHintUndoDisplay: string[];
  formulaHintRows: { moves: Array<{ move: string; index: number; }>; }[];
  formulaHintIndex: number;
  formulaHintWrong: boolean;
  formulaHintStatus: FormulaHintStepStatus[];
};

export function TrainerHintPanel({ phase, rotation, methods, selectedMethod, methodLocked, onMethodChange, formulaHintMoves, formulaHintUndoDisplay, formulaHintRows, formulaHintIndex, formulaHintWrong, formulaHintStatus }: TrainerHintPanelProps) {
  const { t } = useLanguage();
  return (
<div className="trainer-formula-panel ui-info-panel" role="status" aria-label={t("公式提示")}>
              <div className="ui-section-head trainer-method-header">
                <div className="ui-section-title-line"><div className="ui-section-title">{t("公式提示")}</div><span className="ui-section-kicker" aria-hidden="true">HINT</span></div>
                <div className="sh-actions">
                  {methods.length > 0 && <TrainerMethodPicker key={`${phase}:${methodLocked}`} methods={methods} value={selectedMethod} disabled={methodLocked} onChange={onMethodChange} phase={phase} rotation={rotation} />}
                </div>
              </div>
              {formulaHintUndoDisplay.length > 0 && (
                <div className="sh-notice error">
                  <span className="sh-notice-label">{t("撤销提示：请依次转")}</span>
                  <span className="sh-undo-list">
                    {[...formulaHintUndoDisplay].reverse().map((move, index) => (
                      <MoveToken key={`${move}-${index}`} move={move} />
                    ))}
                  </span>
                </div>
              )}
              <div className="algo-display">
                {formulaHintRows.map((row, rowIndex) => (
                  <div className="algo-row" key={rowIndex}>
                    {row.moves.map(({ move, index }) => {
                      const stepStatus: AlgorithmStepStatus =
                        index === formulaHintIndex && (formulaHintWrong || formulaHintUndoDisplay.length > 0)
                          ? "wrong"
                          : formulaHintStatus[index] === "correct"
                            ? "correct"
                            : formulaHintStatus[index] === "partial"
                              ? "partial"
                              : "pending";
                      return (
                        <AlgorithmStepToken
                          key={`${move}-${index}`}
                          move={move}
                          index={index}
                          status={stepStatus}
                          active={index === formulaHintIndex && formulaHintIndex < formulaHintMoves.length}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
  );
}

type TrainerRecognitionPanelProps = {
  recognitionIndex: number;
  recognitionMoves: string[];
  recognitionStatuses: AlgorithmStepStatus[];
};

export function TrainerRecognitionPanel({ recognitionIndex, recognitionMoves, recognitionStatuses }: TrainerRecognitionPanelProps) {
  const { t } = useLanguage();
  return (
<div className="stage-hint trainer-recognition-sequence ui-info-panel" role="status" aria-live="polite" aria-label={t("转动序列")}>
                  <div className="ui-section-head">
                    <div className="ui-section-title-line">
                      <div className="ui-section-title">{t("转动序列")}</div>
                      <span className="ui-section-kicker" aria-hidden="true">SEQUENCE</span>
                    </div>
                  </div>
                  <div className="sh-grid trainer-recognition-viewport">
                    <div
                      className="trainer-recognition-track"
                      style={{ transform: `translateX(calc(var(--recognition-token-size) / -2 - ${recognitionIndex} * (var(--recognition-token-size) + var(--recognition-token-gap))))` }}
                    >
                      {recognitionMoves.map((move, index) => (
                        <div className="trainer-recognition-step" key={`${move}-${index}`}>
                          <span className="trainer-recognition-step-index">{index + 1}</span>
                          <AlgorithmStepToken
                            move={move}
                            index={index}
                            status={recognitionStatuses[index] ?? "pending"}
                            active={index === recognitionIndex}
                            showIndex={false}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
  );
}

export type TrainerScoreSummary = {
  kind: "recognition";
  time: SnapshotStore<number>;
  progress: string;
} & RecognitionMetrics | ({ kind: "color" } & RecognitionMetrics) | {
  kind: "cfop";
  lastRound: TrainerRoundResult | undefined;
  sessionAverageObserveMs: number | null;
  sessionAverageSolveMs: number | null;
  sessionTps: number | null;
  sessionSuccessRate: number | null;
};

type RecognitionMetrics = {
  recognitionCorrect: number;
  recognitionWrong: number;
  recognitionAccuracy: number;
  recognitionAverageResponseMs: number | null;
};

function RecognitionScore({ time, progress }: { time: SnapshotStore<number>; progress: string }) {
  const elapsed = useLiveTime(time);
  return <SolveMetrics time={fmtShort(elapsed)} progress={progress} />;
}

function RoundScore({ round }: { round?: TrainerRoundResult }) {
  const { t } = useLanguage();
  const inspection = fmtShort(round?.observeMs ?? 0);
  const solve = round?.dnf ? "DNF" : fmtShort(round ? round.solveMs : 0);
  return (
    <div className="solve-metric-main trainer-round-score"
      style={{ "--score-length": Math.max(inspection.length, solve.length) } as CSSProperties}>
      <div>
        <span>{t("观察")}</span>
        <em>{inspection}</em>
      </div>
      <b aria-hidden="true">+</b>
      <div>
        <span>{t("完成")}</span>
        <em>{solve}</em>
      </div>
    </div>
  );
}

export function TrainerScorePanel({ summary, historyList }: { summary: TrainerScoreSummary; historyList: ReactNode }) {
  const { t } = useLanguage();
  const round = summary.kind === "cfop" ? summary.lastRound : undefined;
  const roundTps = round && !round.dnf && round.solveMs !== null ? calculateTps(round.moves, round.solveMs) : null;
  const metrics = summary.kind !== "cfop" ? [
    [t("正确"), summary.recognitionCorrect],
    [t("错误"), summary.recognitionWrong],
    [t("正确率"), `${summary.recognitionAccuracy}%`],
    [t("平均反应"), fmtShort(summary.recognitionAverageResponseMs)],
  ] : [
    [t("平均观察"), fmtShort(summary.sessionAverageObserveMs)],
    [t("平均复原"), fmtShort(summary.sessionAverageSolveMs)],
    [t("平均 TPS"), formatTps(summary.sessionTps)],
    [t("复原成功率"), summary.sessionSuccessRate === null ? "—" : `${summary.sessionSuccessRate}%`],
  ];

  return (
    <div className="practice-score-panel trainer-results-panel ui-info-panel" data-kind={summary.kind}>
      <div className="practice-card-head">
        <div className="practice-title-line">
          <div className="practice-card-title">{t("trainer.current")}</div>
          <span className="practice-kicker" aria-hidden="true">SCORE</span>
        </div>
        {summary.kind === "cfop" && (
          <div className="solve-metric-secondary">
            <b>{renderScoreValue(formatTps(roundTps))}<small>TPS</small></b>
          </div>
        )}
      </div>
      {summary.kind === "recognition"
        ? <RecognitionScore time={summary.time} progress={summary.progress} />
        : summary.kind === "cfop" && <RoundScore round={round} />}
      <div className="solve-phase-grid" aria-live="polite">
        {metrics.map(([label, value]) => (
          <div className="solve-phase-card" key={label}>
            <span>{label}</span>
            <b>{value}</b>
          </div>
        ))}
      </div>
      {historyList}
    </div>
  );
}

export function TrainerTimer({
  wide, prompt, state, countdown, progress, dnf = 0, time, format, secondary,
  active, onToggle, needsConnection, disabled, showKeyboardHints, children,
}: {
  wide: boolean;
  prompt?: ReactNode;
  state: string;
  countdown: number;
  progress: string;
  dnf?: number;
  time: SnapshotStore<number>;
  format?: (ms: number) => string;
  secondary: ReactNode;
  active: boolean;
  onToggle(): void;
  needsConnection?: boolean;
  disabled?: boolean;
  showKeyboardHints: boolean;
  children?: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <div className={`stage-timer-stack${wide ? " trainer-recognition-timer-stack" : ""}`}>
      {prompt}
      <div className={`timer practice-timer timer-${state}`}>
        {state === "countdown" ? (
          <div className="t-display" aria-live="polite">{countdown}</div>
        ) : (
          <>
            <div className="trainer-session-progress" aria-live="polite">
              <span className="trainer-session-progress-label">{t("本组进度")}</span>
              <span className="trainer-session-progress-value">{progress}</span>
              {dnf > 0 && <span className="trainer-session-progress-label">DNF <span className="metric-value">{dnf}</span></span>}
            </div>
            <LiveTime store={time} format={format} />
            {secondary}
          </>
        )}
      </div>
      <div className="timer-controls trainer-timer-controls">
        <button className="practice-btn practice-btn-primary" type="button" onClick={onToggle}
          disabled={disabled} aria-keyshortcuts={showKeyboardHints ? "Space" : undefined}>
          <span>{active
            ? t(showKeyboardHints ? "结束测试 · 按 SPACE" : "结束测试")
            : needsConnection ? t("连接智能魔方") : t(showKeyboardHints ? "开始 · 按 SPACE" : "开始")}</span>
        </button>
        {children}
      </div>
    </div>
  );
}

export type TrainerPageProps = {
  selectedPhase: TrainerSpecialty;
  setSelectedPhase(phase: TrainerSpecialty): void;
  isSmallScreen: boolean;
  mobileSettingsOpen: boolean;
  setMobileSettingsOpen(open: boolean): void;
  sessionRoundLimit: number;
  setSessionRoundLimit(value: string): void;
};

export function TrainerLayout({
  selectedPhase, selectPhase, settingsLocked, isSmallScreen, mobileSettingsOpen, setMobileSettingsOpen,
  settings, score, secondary, mobileHistory, overlay, children,
}: TrainerCatalogPanelProps & Pick<TrainerPageProps, "isSmallScreen" | "mobileSettingsOpen" | "setMobileSettingsOpen"> & {
  settings: ReactNode; score: ReactNode; secondary: ReactNode; mobileHistory: ReactNode;
  overlay?: ReactNode; children: ReactNode;
}) {
  const { t } = useLanguage();
  return <>
    <main className="practice-layout trainer-layout">
      {isSmallScreen ? (
        <PracticeMobilePanels panels={[score, ...(mobileHistory ? [mobileHistory] : [])]} overlay={overlay} />
      ) : (
        <div className="practice-info">
          <section className="practice-left trainer-left">
            <TrainerCatalogPanel {...{ selectedPhase, selectPhase, settingsLocked }} />
            {settings}
          </section>
          <section className="practice-right trainer-right">
            {score}
            {secondary}
          </section>
        </div>
      )}
      <section className="practice-center">
        <div className={selectedPhase === "color-reaction" ? "practice-stage color-stage" : "practice-stage trainer-stage"}>
          {children}
          <div className="practice-mobile-actions">
            <PracticeSettingsButton label="专项设置" expanded={mobileSettingsOpen} onClick={() => setMobileSettingsOpen(true)} disabled={settingsLocked} />
          </div>
        </div>
      </section>
    </main>
    {isSmallScreen && mobileSettingsOpen && <PracticeMobileDialog title={t("专项设置")} kicker="SETTINGS" onClose={() => setMobileSettingsOpen(false)}>
      {settings}
    </PracticeMobileDialog>}
  </>;
}
