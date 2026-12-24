"use client";
import { memo } from "react";
import { Check } from "lucide-react";
import { PracticeSettingsCard } from "@/components/practice/practice-settings-card";
import { MetricText } from "@/components/ui/metric-text";
import type { ConnectionState } from "@/components/connection/cube-connection-provider";
import { FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { useLanguage } from "@/components/i18n/language-provider";
import { SettingChoice,SettingToggle } from "@/components/ui/setting-controls";
import { type CubeFace } from "@/lib/cube/smart-cube";
import { FORMULA_LEARNING_STATUSES,getFormulaLearningStatus,type FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";
import type { FormulaRecognitionResult } from "@/lib/formulas/formula-recognition";
import { getLocalDateKey, type DailyLevelEntry, type DailyLevelSolve } from "@/lib/records/solve-history";
import { calculateTps,formatTps } from "@/lib/records/tps";
import { DAILY_TEST_TARGET,type DailyTestRun,type SmartSolveStatus } from "@/lib/training/practice-model";
import { type PracticeMode,type TimingMode } from "@/lib/training/practice-preferences";
import { fmtSeconds, fmtShort } from "@/lib/utils/format";

type PracticeSettingsPanelProps = {
  isSmallScreen: boolean;
  dailyTest: DailyTestRun | null;
  practiceMode: PracticeMode;
  changePracticeMode: (nextMode: PracticeMode) => void;
  canSwitchMode: boolean;
  isManualTimer: boolean;
  changeTimingMode: (nextMode: TimingMode) => void;
  canSwitchTimingMode: boolean;
  connectionState: ConnectionState;
  gyroDisabled: boolean;
  toggleGyroDisabled: () => void;
  formulaRecognitionEnabled: boolean;
  toggleFormulaRecognition: () => void;
  resetDisplayOrientation: () => void;
  canResetDisplayOrientation: boolean;
  onSmartSolve(): void;
  smartSolveStatus: SmartSolveStatus;
};

export function PracticeSettingsPanel({
  isSmallScreen,
  dailyTest,
  practiceMode,
  changePracticeMode,
  canSwitchMode,
  isManualTimer,
  changeTimingMode,
  canSwitchTimingMode,
  connectionState,
  gyroDisabled,
  toggleGyroDisabled,
  formulaRecognitionEnabled,
  toggleFormulaRecognition,
  resetDisplayOrientation,
  canResetDisplayOrientation,
  onSmartSolve,
  smartSolveStatus, }: PracticeSettingsPanelProps) {
  const { t } = useLanguage();
  return (
    <PracticeSettingsCard
      page="practice"
      isSmallScreen={isSmallScreen}
      inert={!!dailyTest}
      summary={[t(practiceMode === "scramble" ? "打乱练习" : "自由练习"), t(isManualTimer ? "纯计时器" : "智能魔方")]}
    >
      <SettingChoice label={t("练习模式")}><div className="ui-setting-segments" role="group" aria-label={t("练习模式")}>
        <button
          type="button"
          aria-pressed={practiceMode === "scramble"} className={practiceMode === "scramble" ? "active" : ""}
          onClick={() => changePracticeMode("scramble")}
          disabled={!canSwitchMode}
        >{t("打乱练习")}</button>
        <button
          type="button"
          aria-pressed={practiceMode === "free"} className={practiceMode === "free" ? "active" : ""}
          onClick={() => changePracticeMode("free")}
          disabled={!canSwitchMode}
        >{t("自由练习")}</button>
      </div></SettingChoice>

      <SettingChoice label={t("计时方式")}><div className="ui-setting-segments" role="group" aria-label={t("计时方式")}>
        <button
          type="button"
          aria-pressed={!isManualTimer} className={!isManualTimer ? "active" : ""}
          onClick={() => changeTimingMode("smart-cube")}
          disabled={!!dailyTest}
          aria-disabled={!canSwitchTimingMode}
        >{connectionState === "connecting" ? t("连接中") : t("智能魔方")}</button>
        <button
          type="button"
          aria-pressed={isManualTimer} className={isManualTimer ? "active" : ""}
          onClick={() => changeTimingMode("timer")}
          disabled={!!dailyTest}
          aria-disabled={!canSwitchTimingMode}
        >{t("纯计时器")}</button>
      </div></SettingChoice>

      {!isManualTimer && <>
        <div className="ui-setting-stack ui-setting-divider">
          <SettingToggle label={t("connection.field.gyro")} checked={!gyroDisabled} onChange={toggleGyroDisabled} shortcut="L" />
          <SettingToggle label={t("公式识别")} checked={formulaRecognitionEnabled} onChange={toggleFormulaRecognition} shortcut="F" />
        </div>
        <div className="ui-setting-actions practice-settings-actions ui-setting-divider">
          <button type="button" className="ui-setting-action" onClick={resetDisplayOrientation} disabled={!canResetDisplayOrientation} aria-keyshortcuts="R">{t("视角归位")}</button>
          <button type="button" className="ui-setting-action" onClick={onSmartSolve} disabled={smartSolveStatus === "loading"} aria-keyshortcuts="Q">{smartSolveStatus === "loading" ? t("求解中") : t("智能求解")}</button>
        </div>
      </>}
    </PracticeSettingsCard>
  );
}

const DailyTestWeek = memo(function DailyTestWeek({ today, levels, onShowDailyResult }: {
  today: string;
  levels: DailyLevelEntry[];
  onShowDailyResult(entry: DailyLevelEntry): void;
}) {
  const { locale, t } = useLanguage();
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const anchor = new Date(`${today}T12:00:00`);
  return (
    <div className="dt-week">
      {Array.from({ length: 7 }, (_, index) => {
        const date = new Date(anchor);
        date.setDate(anchor.getDate() - 6 + index);
        const key = getLocalDateKey(date);
        const entry = levels.find((level) => level.localDate === key);
        const day = (
          <time key={key} dateTime={key} aria-current={key === today ? "date" : undefined}
            aria-label={`${key} ${t(entry ? "dailyTest.completed" : "dailyTest.incomplete")}`}>
            {weekday.format(date)}
            <span>{date.getDate()}{entry && <Check size={12} strokeWidth={3} aria-hidden />}</span>
          </time>
        );
        if (!entry) return day;
        return (
          <button key={key} type="button" aria-haspopup="dialog"
            aria-label={`${key} ${t("dailyResult.title")} ${fmtShort(entry.averageMs)}`}
            onClick={() => onShowDailyResult(entry)}
            onKeyDown={(event) => { if (event.key === " ") event.stopPropagation(); }}
            onKeyUp={(event) => { if (event.key === " ") event.stopPropagation(); }}>
            {day}
          </button>
        );
      })}
    </div>
  );
});

type PracticeDailyTestPanelProps = {
  isSmallScreen: boolean;
  dailyLevels: DailyLevelEntry[];
  dailyTest: DailyTestRun | null;
  showYesterdayMakeupTest: boolean;
  startDailyLevelTest: (localDate: string) => void;
  yesterdayLocalDate: string;
  todayLocalDate: string;
  canStartDailyTestSession: boolean;
  todayDailyLevel: DailyLevelEntry | null;
  onShowDailyResult(entry: DailyLevelEntry): void;
  onShowSolve(solve: DailyLevelSolve, index: number): void;
  cancelCurrentAttempt: () => void;
};

export function PracticeDailyTestPanel({
  isSmallScreen,
  dailyLevels,
  dailyTest,
  showYesterdayMakeupTest,
  startDailyLevelTest,
  yesterdayLocalDate,
  todayLocalDate,
  canStartDailyTestSession,
  todayDailyLevel,
  onShowDailyResult,
  onShowSolve,
  cancelCurrentAttempt,
}: PracticeDailyTestPanelProps) {
  const { t } = useLanguage();
  const displayDate = dailyTest?.localDate ?? todayLocalDate;
  return (
    <div className={`practice-card daily-test-card${isSmallScreen ? " ui-info-panel" : ""}`}>
      <div className="practice-card-head">
        <div className="practice-title-line">
          <div className="practice-card-title">{t("每日测试")}</div>
          <span className="practice-kicker" aria-hidden="true">DAILY TEST</span>
        </div>
        <div className="dt-date" tabIndex={0} aria-label={t(`${displayDate}，每日 00:00 更新`)}>
          {displayDate}
        </div>
      </div>
      {isSmallScreen && !dailyTest && <DailyTestWeek today={todayLocalDate} levels={dailyLevels} onShowDailyResult={onShowDailyResult} />}
      {!dailyTest ? (
        <div className="dt-actions">
          {showYesterdayMakeupTest && (
            <button
              type="button"
              className="practice-btn practice-btn-ghost"
              onClick={() => startDailyLevelTest(yesterdayLocalDate)}
              disabled={!canStartDailyTestSession}
            >{t("补测昨日成绩")}</button>
          )}
          <button
            type="button"
            className="practice-btn practice-btn-primary"
            onClick={() => todayDailyLevel ? onShowDailyResult(todayDailyLevel) : startDailyLevelTest(todayLocalDate)}
            disabled={!todayDailyLevel && !canStartDailyTestSession}
            aria-haspopup={todayDailyLevel ? "dialog" : undefined}
          >
            {todayDailyLevel
              ? <span><MetricText>{t(`今日平均用时 ${fmtShort(todayDailyLevel.averageMs)}`)}</MetricText></span>
              : t("开始今日测试")}
          </button>
        </div>
      ) : (
        <>
          <div className="dt-status">
            <div className="dt-count" role="progressbar" aria-label={t("每日五次测试进度")}
              aria-valuemin={0} aria-valuemax={DAILY_TEST_TARGET} aria-valuenow={dailyTest.solves.length}>
              <strong>{dailyTest.solves.length}</strong> / {DAILY_TEST_TARGET}
            </div>
            <div className="dt-progress">
              {Array.from({ length: DAILY_TEST_TARGET }, (_, index) => {
                const solve = dailyTest.solves[index];
                if (isSmallScreen && solve) return (
                  <button key={index} type="button" className="dt-step done"
                    aria-label={`${t("单次成绩")} #${index + 1}，${fmtShort(solve.ms)}`}
                    aria-haspopup="dialog" onClick={() => onShowSolve(solve, index)}>
                    {fmtShort(solve.ms)}
                  </button>
                );
                return <span key={index} className={`dt-step${solve ? " done" : ""}`} aria-hidden="true" />;
              })}
            </div>
            <button type="button" className="dt-cancel" onClick={cancelCurrentAttempt}>{t("取消测试")}</button>
          </div>
          {!isSmallScreen && dailyTest.solves.length > 0 && (
            <ol className="dt-records" aria-label={t("每日测试")} aria-live="polite">
              {dailyTest.solves.toReversed().map((solve, index) => (
                <li key={solve.ts}>
                  <span className="hr-i">#{dailyTest.solves.length - index}</span>
                  {solve.source !== "timer" && (
                    <>
                      <span className="hr-m"><MetricText>{solve.moves == null ? "—" : t(`${solve.moves}步`)}</MetricText></span>
                      <span className="hr-tps">{formatTps(calculateTps(solve.moves, solve.ms))} <small>TPS</small></span>
                    </>
                  )}
                  <span className="hr-t">{fmtSeconds(solve.ms)}<small>s</small></span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}

type PracticeRecognitionPanelProps = {
  dailyTest: DailyTestRun | null;
  recognizedFormula: FormulaRecognitionResult | null;
  formulaTopViewFaceColors: Record<CubeFace, string>;
  formulaLearningStatuses: Record<string, FormulaLearningStatus>;
  connectionState: ConnectionState;
};

export function PracticeRecognitionPanel({ dailyTest, recognizedFormula, formulaTopViewFaceColors, formulaLearningStatuses, connectionState }: PracticeRecognitionPanelProps) {
  const { t } = useLanguage();
  return (
    <div className="practice-card formula-recognition-panel ui-info-panel" aria-live="polite" inert={!!dailyTest}>
      <div className="practice-card-head">
        <div className="practice-title-line">
          <div className="practice-card-title">{t("公式识别")}</div>
          <span className="practice-kicker" aria-hidden="true">RECOGNITION</span>
        </div>
      </div>
      {recognizedFormula ? (
        <div className="formula-recognition-result">
          <div className="formula-recognition-summary">
            <FormulaTopViewImage
              facelets={recognizedFormula.facelets}
              faceColors={formulaTopViewFaceColors}
              arrows={recognizedFormula.arrows}
              className="formula-recognition-image"
              title={t(recognizedFormula.name)}
            />
            <div className="formula-recognition-info">
              <div className="formula-recognition-name">
                <strong>{t(recognizedFormula.name)}</strong>
              </div>
              <div className="formula-recognition-meta">
                <span>{recognizedFormula.phase.toUpperCase()}</span>
                <div className="formula-recognition-count">
                  {recognizedFormula.formulas.length} {t("个公式")}
                </div>
              </div>
            </div>
          </div>
          <div className="formula-recognition-list">
            {recognizedFormula.formulas.map((formula) => {
              const status = getFormulaLearningStatus(
                formulaLearningStatuses,
                `${recognizedFormula.id}:${formula.id}`,
              );
              const statusLabel = FORMULA_LEARNING_STATUSES.find((item) => item.key === status)?.shortLabel ?? "未学习";
              return (
                <div className="formula-recognition-formula-row" key={formula.id}>
                  <div className="formula-recognition-formula-name">
                    <span>{t(formula.name)}</span>
                    <span className={`formula-status-badge status-${status}`}>{t(statusLabel)}</span>
                  </div>
                  <div className="formula-recognition-algorithm">{formula.algorithm}</div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className={`formula-recognition-empty${connectionState === "connected" ? "" : " disconnected"}`}>
          {connectionState === "connected" ? t("等待 OLL 或 PLL 状态") : t("连接智能魔方后开始识别")}
        </div>
      )}
    </div>
  );
}
