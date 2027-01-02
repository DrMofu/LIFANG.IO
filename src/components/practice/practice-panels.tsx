"use client";
import { memo } from "react";
import { Check } from "lucide-react";
import { PracticeSettingsCard } from "@/components/practice/practice-settings-card";
import { MetricText } from "@/components/ui/metric-text";
import type { ConnectionState } from "@/components/connection/cube-connection-provider";
import { FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { FormulaLearningTag } from "@/components/formulas/formula-learning-tag";
import { useLanguage } from "@/components/i18n/language-provider";
import { SettingChoice,SettingToggle } from "@/components/ui/setting-controls";
import { type CubeFace } from "@/lib/cube/smart-cube";
import { getFormulaLearningStatus, type FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";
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
  preparing: boolean;
  isManualTimer: boolean;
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
  preparing,
  isManualTimer,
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
  const { t, locale } = useLanguage();
  const displayDate = dailyTest?.localDate ?? todayLocalDate;
  return (
    <div tabIndex={-1} className={`practice-card daily-test-card${isSmallScreen ? " ui-info-panel" : ""}`}>
      <div className="practice-card-head">
        <div className="practice-title-line">
          <div className="practice-card-title">{t("每日测试")}</div>
          <span className="practice-kicker" aria-hidden="true">DAILY TEST</span>
        </div>
        <div className="dt-date" tabIndex={0} aria-label={locale === "en" ? `${displayDate}, resets at midnight` : `${displayDate}，每日 00:00 更新`}>
          {displayDate}
        </div>
      </div>
      {isSmallScreen && (!dailyTest || preparing) && <DailyTestWeek today={todayLocalDate} levels={dailyLevels} onShowDailyResult={onShowDailyResult} />}
      {preparing ? (
        <div className="dt-actions">
          <button type="button" className="practice-btn practice-btn-ghost" onClick={cancelCurrentAttempt}>{t("取消")}</button>
          <button type="button" className="practice-btn practice-btn-primary" disabled aria-busy="true">{t("正在生成打乱…")}</button>
        </div>
      ) : !dailyTest ? (
        <div className="dt-actions">
          {showYesterdayMakeupTest && (
            <button
              type="button"
              className="practice-btn practice-btn-ghost"
              aria-label={t("补测昨日成绩")}
              onClick={() => startDailyLevelTest(yesterdayLocalDate)}
              disabled={!canStartDailyTestSession}
            >{t("dailyTest.yesterday")}</button>
          )}
          <button
            type="button"
            className="practice-btn practice-btn-primary"
            onClick={() => todayDailyLevel ? onShowDailyResult(todayDailyLevel) : startDailyLevelTest(todayLocalDate)}
            disabled={!todayDailyLevel && !canStartDailyTestSession}
            aria-label={showYesterdayMakeupTest ? t("开始今日测试") : undefined}
            aria-haspopup={todayDailyLevel ? "dialog" : undefined}
          >
            {todayDailyLevel
              ? <span><MetricText>{locale === "en" ? `Today’s Ao5 ${fmtShort(todayDailyLevel.averageMs)}` : `今日平均用时 ${fmtShort(todayDailyLevel.averageMs)}`}</MetricText></span>
              : t(showYesterdayMakeupTest ? "dailyTest.today" : "开始今日测试")}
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
              {Array.from({ length: DAILY_TEST_TARGET }, (_, index) => (
                <span key={index} className={`dt-step${dailyTest.solves[index] ? " done" : ""}`} aria-hidden="true" />
              ))}
            </div>
            <button type="button" className="dt-cancel" onClick={cancelCurrentAttempt}>{t("取消测试")}</button>
          </div>
          <table className="dt-records" aria-label={t("每日测试")}>
            <tbody aria-live="polite">
              {Array.from({ length: DAILY_TEST_TARGET }, (_, index) => {
                const solve = dailyTest.solves[index];
                const tps = solve ? calculateTps(solve.moves, solve.ms) : null;
                return (
                  <tr key={index} aria-current={index === dailyTest.solves.length ? "step" : undefined}>
                    <th scope="row">
                      #{index + 1}
                      {isSmallScreen && solve && (
                        <button type="button" aria-label={`${t("单次成绩")} #${index + 1}${locale === "en" ? ", " : "，"}${fmtShort(solve.ms)}`}
                          aria-haspopup="dialog" onClick={() => onShowSolve(solve, index)} />
                      )}
                    </th>
                    {!isManualTimer && <td>{solve?.moves != null && <>{solve.moves}<small>{t(solve.moves === 1 ? "moves.one" : "步")}</small></>}</td>}
                    {!isManualTimer && <td>{tps != null && <>{formatTps(tps)}<small>TPS</small></>}</td>}
                    <td>{solve?.ms != null && <>{fmtSeconds(solve.ms)}<small>s</small></>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
        <>
          <div className="formula-recognition-summary">
            <FormulaTopViewImage
              facelets={recognizedFormula.facelets}
              faceColors={formulaTopViewFaceColors}
              arrows={recognizedFormula.arrows}
              className="formula-recognition-image"
              title={t(recognizedFormula.name)}
              transparentBackground
            />
            <div className="formula-recognition-name">
              <strong>{t(recognizedFormula.name)}</strong>
              <span>{recognizedFormula.phase.toUpperCase()}</span>
            </div>
          </div>
          {recognizedFormula.formulas.map((formula) => (
            <div className="formula-recognition-row" key={formula.id}>
              <div className="formula-recognition-method">
                <strong>{t(formula.name)}</strong>
                <FormulaLearningTag status={getFormulaLearningStatus(
                  formulaLearningStatuses,
                  `${recognizedFormula.id}:${formula.id}`,
                )} />
              </div>
              <div className="formula-notation">
                {formula.algorithm.split(/\(([^()]+)\)/).map((part, index) => (
                  index % 2 === 0 ? part : (
                    <span key={index} className="formula-recognition-group">(<span>{part}</span>)</span>
                  )
                ))}
              </div>
            </div>
          ))}
        </>
      ) : (
        <div className={`formula-recognition-empty${connectionState === "connected" ? "" : " disconnected"}`}>
          {connectionState === "connected" ? t("等待 OLL 或 PLL 状态") : t("连接智能魔方后开始识别")}
        </div>
      )}
    </div>
  );
}
