"use client";
import { useSearchGuard, useSearchParam, clearSearchParam } from "@/lib/search/client";
import { notifySolveTimerActivity } from "@/lib/site-visitors";
import { useCubeConnection,type CubeFaceletsSignal,type CubeMoveSignal,} from "@/components/connection/cube-connection-provider";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { CubeColorLegend } from "@/components/cube/cube-color-legend";
import { TurnSpeed } from "@/components/cube/turn-speed";
import { useLanguage } from "@/components/i18n/language-provider";
import { typicalTimeDescription } from "@/lib/i18n/english-copy";
import { useGyroPowerNotice } from "@/components/notifications/gyro-power-notice";
import { useNotification } from "@/components/notifications/notification-provider";
import { DailyTestResultDialog } from "@/components/practice/daily-test-result-dialog";
import { PracticeMobileDialog,PracticeMobilePanels,PracticeSettingsButton } from "@/components/practice/practice-mobile-panels";
import { PracticeDailyTestPanel,PracticeRecognitionPanel,PracticeSettingsPanel } from "@/components/practice/practice-panels";
import { PracticeHistoryPanel,PracticeScorePanel,type HistoryCfopTip } from "@/components/practice/practice-results";
import { PracticeScramblePreview } from "@/components/practice/practice-scramble-preview";
import { PracticeScramblePanel } from "@/components/practice/practice-scramble-panel";
import { useHistoryPreview } from "@/components/practice/use-history-preview";
import { useInspectionAudio } from "@/components/practice/use-inspection-audio";
import { SolveHistoryDialog } from "@/components/records/solve-history-dialog";
import { SolveRecordDetails,SOLVE_RECORD_TIP_HEIGHT as HISTORY_CFOP_TIP_HEIGHT,SOLVE_RECORD_TIP_WIDTH as HISTORY_CFOP_TIP_WIDTH,} from "@/components/records/solve-record-details";
import { AppFooter,AppTopbar } from "@/components/shell/app-shell";
import { appendSolve, deleteSolve, expandHistory } from "@/lib/records/indexed-archives";
import { touchLocalUserDataPackageUpdatedAt } from "@/lib/account/user-data-package";
import { LiveTime } from "@/components/ui/live-time";
import { createDeferredTask } from "@/lib/browser/deferred-task";
import { createSnapshotStore } from "@/lib/browser/snapshot-store";
import { ArchivePanelBoundary } from "@/components/records/archive-startup";
import { useActiveArchiveId } from "@/components/records/use-active-archive-id";
import { isTextEntryTarget, useKeyboardHints } from "@/lib/browser/keyboard-shortcuts";
import { CubePracticeClock, type TimedTurn } from "@/lib/connection/cube-practice-clock";
import { isCubeSerialAfter,normalizeCubeSerial } from "@/lib/connection/cube-serial";
import { expandMoveNotation, parseMoveNotation } from "@/lib/cube/algorithms";
import { getFaceHexColors,hardwareFaceletsToDisplayFacelets,loadPracticeGyroDisabled,savePracticeGyroDisabled } from "@/lib/cube/cube-appearance";
import { detectCfopMilestones,isSolvedFacelets,type CfopMilestones } from "@/lib/cube/cube-state";
import { getInitialCubeVisualState } from "@/lib/cube/cube-visual-state";
import { isFreeScrambleReady } from "@/lib/cube/free-scramble";
import { solveFacelets } from "@/lib/cube/cubing-solver";
import { PendingMoveQueue } from "@/lib/cube/pending-move-queue";
import { mountSmartCube,type CubeGyroPose,type SmartCubeApi } from "@/lib/cube/smart-cube";
import { readFormulaLearningStatuses,type FormulaLearningStatus } from "@/lib/formulas/formula-learning-status";
import type { FormulaRecognitionResult } from "@/lib/formulas/formula-recognition";
import { calculateAverageTime,describeAverageTimeSettings,loadAverageTimeSettings,trimmedMean,type AverageTimeSettings,} from "@/lib/records/average-time";
import {
  archiveView, calculateDailyLevelAverage, getActiveStatisticsArchiveId, getLocalDateKey,
  loadDailyLevels, loadSolveHistory,
  subscribeStatisticsArchiveChange, type DailyLevelEntry, type SolveHistoryEntry, type SolveSource,
} from "@/lib/records/solve-history";
import { TurnCounter } from "@/lib/records/tps";
import { createFreePracticeClock, type FreePracticeDisplay } from "@/lib/training/free-practice";
import { getPracticeInspectionDurationMs,loadPracticeInspectionSettings,type PracticeInspectionSettings,} from "@/lib/training/practice-inspection";
import { formatCurrentSolveTps, type SolveTimelineRecord } from "@/lib/training/practice-model";
import { DAILY_TEST_TARGET,F2L_SUBPHASES,toHistoryCfopMetrics,toHistoryF2lSubphaseMetrics,type CfopPhaseKey,type CurrentPracticeResult,type DailyTestRun,type LiveCfopMetrics,type LiveF2lSubphaseMetrics,type ManualTimerArmState,type Phase,type SmartSolveStatus } from "@/lib/training/practice-model";
import { PRACTICE_CUBE_CAMERA_PRESET,isDefaultDisplayState,loadPracticeDisplayState,loadPracticeFormulaRecognitionEnabled,loadPracticeUiPreferences,savePracticeDisplayState,savePracticeFormulaRecognitionEnabled,savePracticeUiPreferences,type PracticeMode,type TimingMode,} from "@/lib/training/practice-preferences";
import { generateScramble } from "@/lib/training/random-scramble";
import { generateDailyScrambles } from "@/lib/training/daily-scramble";
import { initialProgress, nextScrambleMove } from "@/lib/training/scramble-guide";
import { startScrambleSession } from "@/lib/training/scramble-session";
import { fmtTime } from "@/lib/utils/format";
import { useCallback,useEffect,useEffectEvent,useMemo,useRef,useState,type PointerEvent as ReactPointerEvent } from "react";

const AUTO_NEXT_SCRAMBLE_DELAY_MS = 350;

const SOLVED_TRAILING_MOVE_SUPPRESS_MS = 900;

const CUBE_MOVE_ANIMATION_MS = 150;


const HISTORY_CFOP_TIP_GAP = 12;

const HISTORY_CFOP_TIP_MARGIN = 14;

const INSPECTION_END_CUE_PRESERVE_MS = 320;

const SMART_SOLVE_FACELETS_TIMEOUT_MS = 1300;

const MANUAL_TIMER_ARM_MS = 350;

const FREE_PROMPTS = ["shuffle", "continue", "stop", "armed"] as const;

let lastCompletedPracticeResult: CurrentPracticeResult | null = null;

type FormulaRecognitionModule = typeof import("@/lib/formulas/formula-recognition");

const CFOP_PHASE_KEYS: CfopPhaseKey[] = ["cross", "f2l", "oll", "pll"];

const EMPTY_CFOP: LiveCfopMetrics = {
  cross: null,
  f2l: null,
  oll: null,
  pll: null,
};

const EMPTY_F2L_SUBPHASES: LiveF2lSubphaseMetrics = {
  one: null,
  two: null,
  three: null,
  four: null,
};

function getYesterdayDailyTestDateKey() {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return getLocalDateKey(date);
}

export function CubePracticeApp() {
  // The app shell itself changes with timing mode.
  const archiveId = useActiveArchiveId(true);
  if (!archiveId) return <div className="app lf-practice-app practice-focus-app"><AppTopbar /></div>;
  return <PracticeClient key={archiveId} archiveId={archiveId} />;
}

function PracticeClient({ archiveId }: { archiveId: string }) {
  const { t, locale } = useLanguage();
  const keyboardHints = useKeyboardHints();
  const [isSmallScreen, setIsSmallScreen] = useState(() => window.matchMedia("(width <= 700px)").matches);
  const [mobileDialog, setMobileDialog] = useState<"settings" | null>(null);
  const showKeyboardHints = keyboardHints && !isSmallScreen;
  useEffect(() => {
    const query = window.matchMedia("(width <= 700px)");
    const update = () => {
      setIsSmallScreen(query.matches);
      if (!query.matches) setMobileDialog(null);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const cubeMountRef = useRef<HTMLDivElement | null>(null);
  const cubeApiRef = useRef<SmartCubeApi | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoNextScrambleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beginAutoNextScrambleRef = useRef<() => void>(() => undefined);
  const inspectionEndCueUntilRef = useRef(0);
  const manualTimerArmRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [result] = useState(() => lastCompletedPracticeResult?.archiveId === archiveId ? lastCompletedPracticeResult : null);
  const [phase, setPhase] = useState<Phase>(result ? "done" : "idle");
  const phaseRef = useRef<Phase>(phase);
  const solving = phase === "solving";
  const wasSolving = useRef(solving);
  useEffect(() => {
    if (wasSolving.current !== solving) notifySolveTimerActivity();
    wasSolving.current = solving;
  }, [solving]);
  const { warmInspectionAudio, cancelInspectionAudio, playInspectionBeep, scheduleInspectionAudio } = useInspectionAudio(phaseRef);
  const [dailyPanelRequest, setDailyPanelRequest] = useState(0);
  const [initialPreferences] = useState(loadPracticeUiPreferences);
  const [practiceMode, setPracticeMode] = useState<PracticeMode>(initialPreferences?.practiceMode ?? "scramble");
  const [timingMode, setTimingMode] = useState<TimingMode>(initialPreferences?.timingMode ?? "smart-cube");
  const [gyroDisabled, setGyroDisabled] = useState(loadPracticeGyroDisabled);
  const [formulaRecognitionEnabled, setFormulaRecognitionEnabled] = useState(loadPracticeFormulaRecognitionEnabled);
  const [history, setHistory] = useState<SolveHistoryEntry[]>(loadSolveHistory);
  const practiceModeRef = useRef(practiceMode);
  const timingModeRef = useRef(timingMode);
  const solveSourceRef = useRef<SolveSource>(result?.source ?? "timer");
  const manualTimerArmStateRef = useRef<ManualTimerArmState>("idle");
  const manualTimerOverrideRef = useRef(timingMode === "timer");
  const pendingSmartModeRef = useRef(false);
  const wasConnectedRef = useRef(false);
  const solveStartRef = useRef(0);
  const solveClockRef = useRef(new CubePracticeClock());
  const splitTurnsRef = useRef<Partial<Record<CfopPhaseKey | keyof LiveF2lSubphaseMetrics, TimedTurn>>>({});
  const solveMsRef = useRef(result?.ms ?? 0);
  const solveMoveCountRef = useRef(result?.moveCount ?? 0);
  const solveTimelineMovesRef = useRef<string[]>([]);
  const [completedSolveTimeline, setCompletedSolveTimeline] = useState<SolveTimelineRecord | null>(result?.timeline ?? null);
  const turnCounterRef = useRef(new TurnCounter());
  const gyroDisabledRef = useRef(gyroDisabled);
  const guideSessionRef = useRef<ReturnType<typeof startScrambleSession> | null>(null);
  const pendingAutoNextScrambleMovesRef = useRef<{ move: string; serial?: number }[]>([]);
  const autoNextStartRef = useRef<string | null>(null);
  const smartSolveStatusRef = useRef<SmartSolveStatus>("idle");
  const smartSolveFaceletsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const smartSolveFaceletsResolverRef = useRef<((facelets: string | null) => void) | null>(null);
  const [solveFormulas, setSolveFormulas] = useState<CurrentPracticeResult["formulas"]>(result?.formulas ?? {});
  const solveFormulasRef = useRef(solveFormulas);
  const [cfopTimes, setCfopTimes] = useState<LiveCfopMetrics>(result?.cfop ?? EMPTY_CFOP);
  const cfopTimesRef = useRef(cfopTimes);
  const cfopMovesRef = useRef<LiveCfopMetrics>(result?.cfopMoves ?? EMPTY_CFOP);
  const [f2lSubTimes, setF2lSubTimes] = useState<LiveF2lSubphaseMetrics>(result?.f2l ?? EMPTY_F2L_SUBPHASES);
  const f2lSubTimesRef = useRef(f2lSubTimes);
  const [f2lSubMoves, setF2lSubMoves] = useState<LiveF2lSubphaseMetrics>(result?.f2lMoves ?? EMPTY_F2L_SUBPHASES);
  const f2lSubMovesRef = useRef(f2lSubMoves);
  const highestF2lSolvedSlotCountRef = useRef(0);
  const historyRef = useRef(history);
  const dailyTestRef = useRef<DailyTestRun | null>(null);
  useEffect(() => () => { dailyTestRef.current = null; }, []);
  const lastFaceletsRequestRef = useRef(0);
  const faceletsRef = useRef<string | null>(null);
  const isConnectedRef = useRef(false);
  const lastAppliedFaceletsRef = useRef<string | null>(null);
  const forceNextVisualFaceletsSyncRef = useRef(false);
  const hasRealtimeMovesRef = useRef(false);
  const suppressSolvedTrailingMoveUntilRef = useRef(0);
  const postSolveMoveGateRef = useRef<{ faceletsSerial: number } | null>(null);
  const formulaRecognitionEnabledRef = useRef(formulaRecognitionEnabled);
  const formulaRecognitionModuleRef = useRef<FormulaRecognitionModule | null>(null);
  const formulaRecognitionLoadRef = useRef<Promise<FormulaRecognitionModule> | null>(null);

  const [manualTimerArmState, setManualTimerArmState] = useState<ManualTimerArmState>("idle");
  const [manualFallbackNotice, setManualFallbackNotice] = useState(false);
  const [freeDisplay, setFreeDisplay] = useState<FreePracticeDisplay>("shuffle");
  const { notifyGyroEnabled } = useGyroPowerNotice();
  const { notify, dismiss } = useNotification();
  const smartSolveRunRef = useRef(0);
  const [recognizedFormula, setRecognizedFormula] = useState<FormulaRecognitionResult | null>(null);
  const [formulaLearningStatuses, setFormulaLearningStatuses] = useState<Record<string, FormulaLearningStatus>>(readFormulaLearningStatuses);
  const [initialDisplayState] = useState(loadPracticeDisplayState);
  const displayStateRef = useRef(initialDisplayState);
  const [viewResetEnabled, setViewResetEnabled] = useState(() => Boolean(initialDisplayState && !isDefaultDisplayState(initialDisplayState)));
  const [inspectionSettings, setInspectionSettings] = useState<PracticeInspectionSettings>(loadPracticeInspectionSettings);
  const [inspectMs, setInspectMs] = useState(inspectionSettings.seconds * 1000);
  const [solveTime] = useState(() => createSnapshotStore(result?.ms ?? 0));
  const solveMs = solveTime.getSnapshot();
  const setSolveMs = solveTime.setSnapshot;
  const [solveMoveCount, setSolveMoveCount] = useState<number | null>(result?.source === "timer" ? null : result?.moveCount ?? 0);
  const [dailyTestResult, setDailyTestResult] = useState<DailyLevelEntry | null>(null);
  const [dailyLevels, setDailyLevels] = useState<DailyLevelEntry[]>(loadDailyLevels);
  const [dailyTest, setDailyTest] = useState<DailyTestRun | null>(null);
  const [averageSettings, setAverageSettings] = useState<AverageTimeSettings>(loadAverageTimeSettings);
  const [progress, setProgress] = useState(() => initialProgress([]));
  const [smartSolveStatus, setSmartSolveStatus] = useState<SmartSolveStatus>("idle");

  const [historyCfopTip, setHistoryCfopTip] = useState<HistoryCfopTip | null>(null);
  const canResetDisplayOrientation = viewResetEnabled || !gyroDisabled;
  const { historyListRef, historyRows, historyRowSize } = useHistoryPreview(history.length, isSmallScreen, timingMode === "smart-cube");
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [dailySolveDetails, setDailySolveDetails] = useState<{ entry: SolveHistoryEntry; index: number } | null>(null);

  const {
    connectionState,
    getFacelets,
    openConnectionPrompt,
    requestBattery,
    requestFacelets,
    getLatestGyro,
    subscribeMove,
    subscribeGyro,
    subscribeFacelets,
    getVisualState,
  } = useCubeConnection();
  const [practiceScramble, setPracticeScramble] = useState(generateScramble);
  const advanceScramble = useCallback(() => setPracticeScramble(generateScramble()), []);
  const scramble = dailyTest ? dailyTest.scrambles[dailyTest.solves.length] : practiceScramble;
  const freePracticeActive = practiceMode === "free" && timingMode === "smart-cube"
    && connectionState === "connected" && smartSolveStatus === "idle";
  const freeClock = useMemo(() => createFreePracticeClock(setFreeDisplay, requestFacelets, isFreeScrambleReady), [requestFacelets]);
  const clearFreeTimers = freeClock.reset;
  const { orientation, faceColors, cubeStyle, renderMaxFps, backFaceProjectionEnabled, backFaceProjectionDistance } = useCubeAppearance();
  const formulaTopViewFaceColors = useMemo(() => getFaceHexColors(orientation, "cubing-js"), [orientation]);
  isConnectedRef.current = connectionState === "connected";
  const inspectionDurationMs = useMemo(
    () => getPracticeInspectionDurationMs(inspectionSettings),
    [inspectionSettings],
  );
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    practiceModeRef.current = practiceMode;
  }, [practiceMode]);

  useEffect(() => {
    timingModeRef.current = timingMode;
  }, [timingMode]);

  useEffect(() => {
    manualTimerArmStateRef.current = manualTimerArmState;
  }, [manualTimerArmState]);

  useEffect(() => subscribeStatisticsArchiveChange(() => {
    if (getActiveStatisticsArchiveId() !== archiveId) {
      lastCompletedPracticeResult = null;
      return;
    }
    const disabled = loadPracticeGyroDisabled();
    const recognitionEnabled = loadPracticeFormulaRecognitionEnabled();
    // Saving each round also triggers this listener. Keep the active test's modes until it ends.
    // Storage updates must not override a mode explicitly opened from search.
    const entry = new URLSearchParams(window.location.search).get("entry");
    const uiPreferences = dailyTestRef.current || (entry && entry !== "daily") ? null : loadPracticeUiPreferences();
    const nextHistory = loadSolveHistory();
    gyroDisabledRef.current = disabled;
    formulaRecognitionEnabledRef.current = recognitionEnabled;
    historyRef.current = nextHistory;
    if (uiPreferences) {
      practiceModeRef.current = uiPreferences.practiceMode;
      timingModeRef.current = uiPreferences.timingMode;
      manualTimerOverrideRef.current = uiPreferences.timingMode === "timer";
      setPracticeMode(uiPreferences.practiceMode);
      setTimingMode(uiPreferences.timingMode);
    }
    setGyroDisabled(disabled);
    setFormulaRecognitionEnabled(recognitionEnabled);
    setFormulaLearningStatuses(readFormulaLearningStatuses());
    if (!recognitionEnabled) setRecognizedFormula(null);
    setHistory(nextHistory);
    setDailyLevels(loadDailyLevels());
    setAverageSettings(loadAverageTimeSettings());
    setInspectionSettings(loadPracticeInspectionSettings());
  }), [archiveId]);

  const clearSolveTick = useCallback(() => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }, []);

  const clearManualTimerArm = useCallback(() => {
    if (manualTimerArmRef.current) {
      clearTimeout(manualTimerArmRef.current);
      manualTimerArmRef.current = null;
    }
    manualTimerArmStateRef.current = "idle";
    setManualTimerArmState("idle");
  }, []);

  const updateSolveMs = useCallback((value: number) => {
    solveMsRef.current = value;
    setSolveMs(value);
  }, [setSolveMs]);

  const requestFaceletsThrottled = useCallback(() => {
    const now = performance.now();
    if (now - lastFaceletsRequestRef.current < 350) return;
    lastFaceletsRequestRef.current = now;
    void requestFacelets();
  }, [requestFacelets]);

  const loadFormulaRecognitionModule = useCallback(() => {
    if (formulaRecognitionModuleRef.current) return Promise.resolve(formulaRecognitionModuleRef.current);
    if (!formulaRecognitionLoadRef.current) {
      formulaRecognitionLoadRef.current = import("@/lib/formulas/formula-recognition").then((recognitionModule) => {
        formulaRecognitionModuleRef.current = recognitionModule;
        return recognitionModule;
      });
    }
    return formulaRecognitionLoadRef.current;
  }, []);

  const detectFormulaRecognition = useCallback(
    (nextFacelets: string) => {
      const recording = phaseRef.current === "solving" && solveSourceRef.current === "smart-cube";
      if (!formulaRecognitionEnabledRef.current && !recording) return;
      const recognitionModule = formulaRecognitionModuleRef.current;
      if (!recognitionModule) return;
      const match = recognitionModule.recognizeLastLayerFormula(nextFacelets, orientation);
      if (!match) return;
      if (recording && !solveFormulasRef.current[match.phase]
        && (match.phase !== "oll" || (!solveFormulasRef.current.pll && cfopTimesRef.current.oll === null))) {
        solveFormulasRef.current = { ...solveFormulasRef.current, [match.phase]: match };
        setSolveFormulas(solveFormulasRef.current);
      }
      if (!formulaRecognitionEnabledRef.current) return;
      setRecognizedFormula((current) => (
        current?.phase === match.phase && current.id === match.id ? current : match
      ));
    },
    [orientation],
  );

  useEffect(() => {
    if (!formulaRecognitionEnabled && connectionState !== "connected") return;
    let cancelled = false;
    void loadFormulaRecognitionModule().then(() => {
      if (cancelled || !faceletsRef.current) return;
      detectFormulaRecognition(faceletsRef.current);
    });
    return () => {
      cancelled = true;
    };
  }, [connectionState, detectFormulaRecognition, formulaRecognitionEnabled, loadFormulaRecognitionModule]);

  const armPostSolveMoveGate = useCallback((faceletsSerial: number) => {
    postSolveMoveGateRef.current = { faceletsSerial: normalizeCubeSerial(faceletsSerial) };
  }, []);

  const clearPostSolveMoveGate = useCallback(() => {
    postSolveMoveGateRef.current = null;
  }, []);

  const shouldIgnoreInitialPostSolveMove = useCallback((signal?: CubeMoveSignal) => {
    const gate = postSolveMoveGateRef.current;
    if (!gate) return false;

    if (!signal || !Number.isFinite(signal.serial)) {
      postSolveMoveGateRef.current = null;
      return false;
    }

    if (!isCubeSerialAfter(gate.faceletsSerial, signal.serial)) {
      return true;
    }

    postSolveMoveGateRef.current = null;
    return false;
  }, []);

  const clearAutoNextScrambleTimer = useCallback(() => {
    if (autoNextScrambleTimerRef.current === null) return;
    clearTimeout(autoNextScrambleTimerRef.current);
    autoNextScrambleTimerRef.current = null;
  }, []);

  const clearPendingAutoNextScrambleMoves = useCallback(() => {
    pendingAutoNextScrambleMovesRef.current = [];
  }, []);

  const beginSolveTimer = useCallback(
    (initialMove: string | null = null, signal?: CubeMoveSignal) => {
      solveSourceRef.current = timingModeRef.current;
      turnCounterRef.current.reset();
      suppressSolvedTrailingMoveUntilRef.current = 0;
      const start = performance.now();
      solveStartRef.current = start;
      solveMsRef.current = 0;
      solveMoveCountRef.current = initialMove ? turnCounterRef.current.push(initialMove) : 0;
      solveClockRef.current.reset(initialMove ? null : start);
      if (signal) solveClockRef.current.record(signal, start, solveMoveCountRef.current);
      splitTurnsRef.current = {};
      solveTimelineMovesRef.current = initialMove ? [initialMove] : [];
      solveFormulasRef.current = {};
      setSolveFormulas({});
      cfopTimesRef.current = EMPTY_CFOP;
      cfopMovesRef.current = EMPTY_CFOP;
      f2lSubTimesRef.current = EMPTY_F2L_SUBPHASES;
      f2lSubMovesRef.current = EMPTY_F2L_SUBPHASES;
      highestF2lSolvedSlotCountRef.current = 0;
      setCfopTimes(EMPTY_CFOP);
      setF2lSubTimes(EMPTY_F2L_SUBPHASES);
      setF2lSubMoves(EMPTY_F2L_SUBPHASES);
      setSolveMoveCount(solveMoveCountRef.current);
      updateSolveMs(0);
      clearSolveTick();
      tickRef.current = setInterval(() => {
        const now = performance.now();
        updateSolveMs(solveSourceRef.current === "smart-cube" ? solveClockRef.current.displayElapsed(now) : now - start);
      }, 17);
      phaseRef.current = "solving";
      setPhase("solving");
      if (timingModeRef.current === "smart-cube") {
        if (faceletsRef.current) detectFormulaRecognition(faceletsRef.current);
        requestFaceletsThrottled();
      }
    },
    [clearSolveTick, detectFormulaRecognition, requestFaceletsThrottled, updateSolveMs],
  );

  const recordSolveMove = useCallback((move: string, signal: CubeMoveSignal) => {
    solveMoveCountRef.current = turnCounterRef.current.push(move);
    solveClockRef.current.record(signal, performance.now(), solveMoveCountRef.current);
    solveTimelineMovesRef.current.push(move);
    setSolveMoveCount(solveMoveCountRef.current);
  }, []);

  const commitSolveHistory = useCallback((write: Promise<void>, completed?: DailyLevelEntry) => {
    void write.then(() => {
      touchLocalUserDataPackageUpdatedAt(new Date(), archiveId);
      if (completed) setDailyTestResult(completed);
    }).catch(() => {
      notify("warning", t("成绩变更未能保存到本地，请检查浏览器权限和剩余空间。"), "history-storage");
    });
  }, [archiveId, notify, t]);

  const appendAndCommitSolveHistory = useCallback((entry: SolveHistoryEntry, level?: DailyLevelEntry) => {
    commitSolveHistory(appendSolve(archiveId, entry, level), level);
  }, [archiveId, commitSolveHistory]);

  const markCfopTimes = useCallback((milestones: CfopMilestones, turn: TimedTurn) => {
    const elapsed = turn.hardwareMs ?? (turn.recovered ? null : turn.localMs);
    const moves = turn.moves;
    const times = cfopTimesRef.current;
    const reached = CFOP_PHASE_KEYS.filter((key) => milestones[key] && !splitTurnsRef.current[key]);
    if (reached.length) {
      const next = { ...times };
      const nextMoves = { ...cfopMovesRef.current };
      for (const key of reached) {
        splitTurnsRef.current[key] = turn;
        next[key] = elapsed;
        nextMoves[key] = moves;
      }
      cfopTimesRef.current = next;
      cfopMovesRef.current = nextMoves;
      setCfopTimes(next);
    }

    const previous = highestF2lSolvedSlotCountRef.current;
    if (milestones.solvedSlots <= previous) return;
    const subTimes = { ...f2lSubTimesRef.current };
    const subMoves = { ...f2lSubMovesRef.current };
    for (let index = previous; index < milestones.solvedSlots; index++) {
      const { key } = F2L_SUBPHASES[index];
      splitTurnsRef.current[key] = turn;
      subTimes[key] = elapsed;
      subMoves[key] = moves;
    }
    highestF2lSolvedSlotCountRef.current = milestones.solvedSlots;
    f2lSubTimesRef.current = subTimes;
    f2lSubMovesRef.current = subMoves;
    setF2lSubTimes(subTimes);
    setF2lSubMoves(subMoves);
  }, []);

  const endDailyTest = useCallback(() => {
    const run = dailyTestRef.current;
    if (!run) return;
    dailyTestRef.current = null;
    setDailyTest(null);
    practiceModeRef.current = run.previousPracticeMode;
    setPracticeMode(run.previousPracticeMode);
  }, []);

  const finishSolve = useCallback(
    (source: "auto" | "manual", end?: TimedTurn) => {
      if (phaseRef.current !== "solving") return;
      const recordingSource = solveSourceRef.current;
      const scored = recordingSource === "smart-cube"
        ? solveClockRef.current.finish(end)
        : Math.max(0, performance.now() - solveStartRef.current);
      const elapsed = scored ?? solveClockRef.current.displayElapsed(performance.now());
      if (scored === null) {
        notify("warning", t("本次计时数据异常，成绩未保存，请重新练习"), "solve-timing");
        setSolveMoveCount(null);
      }
      const replay = scored !== null && end ? solveClockRef.current.timeline(end) : null;
      if (replay && end) {
        solveMoveCountRef.current = end.moves;
        setSolveMoveCount(end.moves);
        // A missing hardware endpoint switches every cumulative time to the receipt clock.
        const splitTime = (turn?: TimedTurn) => {
          if (!turn || (turn.recovered && (turn.hardwareMs == null || end.hardwareMs == null))) return null;
          return replay[turn.index] ?? null;
        };
        const cfop = { ...EMPTY_CFOP };
        const f2l = { ...EMPTY_F2L_SUBPHASES };
        for (const key of CFOP_PHASE_KEYS) cfop[key] = splitTime(splitTurnsRef.current[key]);
        for (const { key } of F2L_SUBPHASES) f2l[key] = splitTime(splitTurnsRef.current[key]);
        cfopTimesRef.current = cfop;
        f2lSubTimesRef.current = f2l;
        setF2lSubTimes(f2l);
      }
      if (recordingSource === "timer") setSolveMoveCount(null);
      const activeDailyTest = dailyTestRef.current;
      const dailyIndex = activeDailyTest ? activeDailyTest.solves.length + 1 : null;
      const entryMode: PracticeMode = activeDailyTest ? "scramble" : practiceModeRef.current;
      const entryTs = Date.now();
      clearSolveTick();
      updateSolveMs(elapsed);
      phaseRef.current = "done";
      setPhase("done");
      if (recordingSource === "smart-cube") void requestBattery({ minIntervalMs: 60_000 });
      const finalCfop = source === "auto" && recordingSource === "smart-cube"
        ? { ...cfopTimesRef.current, pll: cfopTimesRef.current.pll ?? elapsed }
        : cfopTimesRef.current;
      const finalCfopMoves = source === "auto" && recordingSource === "smart-cube"
        ? { ...cfopMovesRef.current, pll: cfopMovesRef.current.pll ?? solveMoveCountRef.current }
        : cfopMovesRef.current;
      cfopTimesRef.current = finalCfop;
      cfopMovesRef.current = finalCfopMoves;
      setCfopTimes(finalCfop);
      const timeline: SolveTimelineRecord | null = replay ? {
        durationMs: Math.round(elapsed),
        moves: replay.map((ms, i) => ({ notation: solveTimelineMovesRef.current[i], elapsedMs: Math.round(ms) })),
        cfop: { ...finalCfop },
        cfopMoves: { ...finalCfopMoves },
        moveCount: solveMoveCountRef.current,
        f2l: { ...f2lSubTimesRef.current },
      } : null;
      setCompletedSolveTimeline(timeline);
      lastCompletedPracticeResult = scored === null ? null : {
        archiveId,
        ms: elapsed,
        source: recordingSource,
        moveCount: solveMoveCountRef.current,
        cfop: { ...finalCfop },
        cfopMoves: { ...finalCfopMoves },
        f2l: { ...f2lSubTimesRef.current },
        f2lMoves: { ...f2lSubMovesRef.current },
        formulas: { ...solveFormulasRef.current },
        timeline,
      };
      solveTimelineMovesRef.current = [];
      const historyEntry: SolveHistoryEntry = {
        ms: elapsed,
        ts: entryTs,
        mode: entryMode,
        source: recordingSource,
        ...(recordingSource === "smart-cube"
          ? {
              ollCase: solveFormulasRef.current.oll?.id,
              pllCase: solveFormulasRef.current.pll?.id,
              moves: solveMoveCountRef.current,
              moveMetric: "HTM",
              cfop: toHistoryCfopMetrics(finalCfop),
              cfopMoves: toHistoryCfopMetrics(finalCfopMoves),
              cfopF2l: toHistoryF2lSubphaseMetrics(f2lSubTimesRef.current),
              cfopF2lMoves: toHistoryF2lSubphaseMetrics(f2lSubMovesRef.current),
            }
          : {}),
        ...(activeDailyTest && dailyIndex
          ? {
              dailyTest: {
                id: activeDailyTest.id,
                localDate: activeDailyTest.localDate,
                index: dailyIndex,
                completed: false,
              },
            }
          : {}),
      };
      const nextDailySolves = activeDailyTest && scored !== null
        ? [
            ...activeDailyTest.solves,
            {
              ms: elapsed,
              ts: entryTs,
              source: recordingSource,
              ...(recordingSource === "smart-cube" ? { moves: solveMoveCountRef.current } : {}),
            },
          ]
        : activeDailyTest?.solves ?? [];
      const dailyTestComplete = Boolean(activeDailyTest && nextDailySolves.length >= DAILY_TEST_TARGET);

      if (scored !== null && !dailyTestComplete) appendAndCommitSolveHistory(historyEntry);
      if (dailyTestComplete) endDailyTest();
      if (!activeDailyTest && recordingSource === "timer" && practiceModeRef.current === "scramble") {
        advanceScramble();
      }
      if (source === "auto" && recordingSource === "smart-cube") {
        autoNextStartRef.current = faceletsRef.current;
        forceNextVisualFaceletsSyncRef.current = true;
        hasRealtimeMovesRef.current = false;
        void requestFacelets();
      }

      if (!activeDailyTest) {
        if (recordingSource === "smart-cube" && entryMode === "scramble" && practiceModeRef.current === "scramble") {
          clearAutoNextScrambleTimer();
          clearPendingAutoNextScrambleMoves();
          autoNextScrambleTimerRef.current = setTimeout(() => {
            autoNextScrambleTimerRef.current = null;
            if (dailyTestRef.current || practiceModeRef.current !== "scramble" || phaseRef.current !== "done") return;
            beginAutoNextScrambleRef.current();
          }, AUTO_NEXT_SCRAMBLE_DELAY_MS);
        }
        return;
      }

      if (dailyTestComplete) {
        const completedAt = entryTs;
        const averageMs = calculateDailyLevelAverage(nextDailySolves) ?? elapsed;
        const completedLevel: DailyLevelEntry = {
          id: activeDailyTest.id,
          localDate: activeDailyTest.localDate,
          completedAt,
          averageMs,
          solves: nextDailySolves,
        };
        appendAndCommitSolveHistory(historyEntry, completedLevel);
      } else {
        const nextRun = { ...activeDailyTest, solves: nextDailySolves };
        dailyTestRef.current = nextRun;
        setDailyTest(nextRun);
        if (recordingSource === "smart-cube") {
          clearAutoNextScrambleTimer();
          clearPendingAutoNextScrambleMoves();
          autoNextScrambleTimerRef.current = setTimeout(() => {
            autoNextScrambleTimerRef.current = null;
            const currentDailyTest = dailyTestRef.current;
            if (
              !currentDailyTest ||
              currentDailyTest.id !== activeDailyTest.id ||
              currentDailyTest.solves.length !== nextDailySolves.length ||
              phaseRef.current !== "done"
            ) {
              return;
            }
            beginAutoNextScrambleRef.current();
          }, AUTO_NEXT_SCRAMBLE_DELAY_MS);
        }
      }
    },
    [advanceScramble, appendAndCommitSolveHistory, archiveId, clearAutoNextScrambleTimer, clearPendingAutoNextScrambleMoves, clearSolveTick, endDailyTest, notify, requestBattery, requestFacelets, t, updateSolveMs],
  );

  const startSolving = useCallback(
    (initialMove: string | null = null, preserveActiveInspectionAudio = false, signal?: CubeMoveSignal) => {
      if (phaseRef.current !== "inspect") return;
      cancelInspectionAudio(preserveActiveInspectionAudio);
      beginSolveTimer(initialMove, signal);
    },
    [beginSolveTimer, cancelInspectionAudio],
  );

  const animateCubeMoves = useCallback((moves: string[]) => {
    moves.forEach((move) => {
      expandMoveNotation(move).forEach((turn) => {
        cubeApiRef.current?.applyMove(turn.layer, turn.dir, CUBE_MOVE_ANIMATION_MS);
      });
    });
  }, []);

  const visualMoveQueue = useMemo(() => new PendingMoveQueue(), []);
  const { flush: flushVisualPendingMove, discard: discardVisualPendingMoves } = visualMoveQueue;
  const queueVisualMove = useCallback((move: string) => {
    visualMoveQueue.push(move, (pending) => animateCubeMoves([pending]));
  }, [animateCubeMoves, visualMoveQueue]);

  const clearSmartSolveFaceletsWait = useCallback((value: string | null = null) => {
    if (smartSolveFaceletsTimerRef.current) {
      clearTimeout(smartSolveFaceletsTimerRef.current);
      smartSolveFaceletsTimerRef.current = null;
    }
    const resolver = smartSolveFaceletsResolverRef.current;
    smartSolveFaceletsResolverRef.current = null;
    resolver?.(value);
  }, []);

  const waitForSmartSolveFacelets = useCallback(() => {
    clearSmartSolveFaceletsWait();
    return new Promise<string | null>((resolve) => {
      smartSolveFaceletsResolverRef.current = resolve;
      smartSolveFaceletsTimerRef.current = setTimeout(() => {
        clearSmartSolveFaceletsWait(null);
      }, SMART_SOLVE_FACELETS_TIMEOUT_MS);
    });
  }, [clearSmartSolveFaceletsWait]);

  const resetMoveGuide = useCallback(() => {
    clearSmartSolveFaceletsWait();
    smartSolveRunRef.current += 1;
    smartSolveStatusRef.current = "idle";
    guideSessionRef.current?.stop();
    guideSessionRef.current = null;
    setSmartSolveStatus("idle");
  }, [clearSmartSolveFaceletsWait]);

  const resetAttempt = useCallback((
    nextScramble: string[] = [],
    options: { preservePostSolveMoveGate?: boolean; preserveAutoNextScrambleMoves?: boolean } = {},
  ) => {
    resetMoveGuide();
    clearManualTimerArm();
    cancelInspectionAudio();
    clearSolveTick();
    clearFreeTimers();
    clearAutoNextScrambleTimer();
    flushVisualPendingMove();
    if (!options.preservePostSolveMoveGate) clearPostSolveMoveGate();
    if (!options.preserveAutoNextScrambleMoves) clearPendingAutoNextScrambleMoves();
    phaseRef.current = "idle";
    forceNextVisualFaceletsSyncRef.current = false;
    suppressSolvedTrailingMoveUntilRef.current = 0;
    solveStartRef.current = 0;
    solveClockRef.current.reset();
    splitTurnsRef.current = {};
    solveTimelineMovesRef.current = [];
    setManualFallbackNotice(false);
    setPhase("idle");
    setProgress(initialProgress(nextScramble));
    setInspectMs(inspectionDurationMs ?? 0);
  }, [
    cancelInspectionAudio,
    clearManualTimerArm,
    clearAutoNextScrambleTimer,
    clearFreeTimers,
    clearPendingAutoNextScrambleMoves,
    clearPostSolveMoveGate,
    clearSolveTick,
    flushVisualPendingMove,
    inspectionDurationMs,
    resetMoveGuide,
  ]);

  const cancelCurrentAttempt = useCallback(() => {
    endDailyTest();
    resetAttempt();
  }, [endDailyTest, resetAttempt]);

  const failSmartSolve = useCallback((message: string) => {
    resetMoveGuide();
    cubeApiRef.current?.setHintMove(null);
    notify("error", message, "smart-solve");
  }, [resetMoveGuide, notify]);

  const syncVisualFacelets = useCallback(
    (nextFacelets: string) => {
      discardVisualPendingMoves();
      if (cubeApiRef.current?.setFacelets(nextFacelets)) {
        lastAppliedFaceletsRef.current = nextFacelets;
      }
    },
    [discardVisualPendingMoves],
  );

  const ingestMove = useCallback(
    (notation: string, signal: CubeMoveSignal) => {
      if (timingModeRef.current !== "smart-cube") return;
      const parsed = parseMoveNotation(notation);
      if (!parsed || !cubeApiRef.current) return;

      const free = isConnectedRef.current && practiceModeRef.current === "free" && smartSolveStatusRef.current === "idle";
      if (free && "xyz".includes(parsed.layer)) return;
      if (shouldIgnoreInitialPostSolveMove(signal)) return false;

      // Free practice accepts the next serial immediately, even on a fast restart.
      if (
        !free &&
        phaseRef.current === "done" &&
        autoNextScrambleTimerRef.current === null &&
        performance.now() < suppressSolvedTrailingMoveUntilRef.current &&
        isSolvedFacelets(faceletsRef.current)
      ) {
        requestFaceletsThrottled();
        return false;
      }

      hasRealtimeMovesRef.current = true;

      if (smartSolveStatusRef.current === "active" || phaseRef.current === "scrambling") {
        flushVisualPendingMove();
        const session = guideSessionRef.current;
        if (!session?.turn(parsed.notation, signal?.serial)) return false;
        if (session.needsSnapshot) requestFaceletsThrottled();
        animateCubeMoves([parsed.notation]);
        return;
      }

      if (smartSolveStatusRef.current === "loading") {
        queueVisualMove(parsed.notation);
        requestFaceletsThrottled();
        return;
      }

      if (
        phaseRef.current === "done" &&
        practiceModeRef.current === "scramble" &&
        autoNextScrambleTimerRef.current !== null
      ) {
        pendingAutoNextScrambleMovesRef.current.push({ move: parsed.notation, serial: signal?.serial });
        queueVisualMove(parsed.notation);
        requestFaceletsThrottled();
        return;
      }

      if (free && (phaseRef.current === "idle" || phaseRef.current === "done")) {
        const startSolve = freeClock.turn();
        if (startSolve) flushVisualPendingMove();
        queueVisualMove(parsed.notation);
        if (startSolve) {
          beginSolveTimer(parsed.notation, signal);
        } else {
          if (phaseRef.current === "done") {
            phaseRef.current = "idle";
            setPhase("idle");
          }
          requestFaceletsThrottled();
        }
        return;
      }

      if (phaseRef.current === "inspect") {
        flushVisualPendingMove();
        queueVisualMove(parsed.notation);
        startSolving(parsed.notation, false, signal);
      } else if (phaseRef.current === "solving") {
        queueVisualMove(parsed.notation);
        recordSolveMove(parsed.notation, signal);
        requestFaceletsThrottled();
      } else {
        queueVisualMove(parsed.notation);
      }
    },
    [
      flushVisualPendingMove,
      beginSolveTimer,
      freeClock,
      animateCubeMoves,
      queueVisualMove,
      requestFaceletsThrottled,
      recordSolveMove,
      shouldIgnoreInitialPostSolveMove,
      startSolving,
    ],
  );

  const handleFacelets = useCallback(
    (nextFacelets: string, signal?: CubeFaceletsSignal) => {
      faceletsRef.current = nextFacelets;
      if (signal?.stateReset) {
        if (timingModeRef.current === "smart-cube") resetAttempt();
        hasRealtimeMovesRef.current = false;
        syncVisualFacelets(nextFacelets);
      } else if (phaseRef.current !== "solving" && !hasRealtimeMovesRef.current && nextFacelets !== lastAppliedFaceletsRef.current
        && cubeApiRef.current?.setFacelets(nextFacelets)) {
        lastAppliedFaceletsRef.current = nextFacelets;
      }
      if (timingModeRef.current !== "smart-cube") return;
      detectFormulaRecognition(nextFacelets);
      if (signal?.source !== "local") {
        clearSmartSolveFaceletsWait(nextFacelets);
      }

      if ((phaseRef.current === "scrambling" || smartSolveStatusRef.current === "active") && signal?.source === "remote") {
        const displayed = hardwareFaceletsToDisplayFacelets(nextFacelets, orientation);
        if (guideSessionRef.current?.synchronize(displayed, signal.serial)) syncVisualFacelets(nextFacelets);
        return;
      }

      if (forceNextVisualFaceletsSyncRef.current) {
        forceNextVisualFaceletsSyncRef.current = false;
        syncVisualFacelets(nextFacelets);
      }

      if (smartSolveStatusRef.current !== "idle") return;

      if (practiceModeRef.current === "free" && phaseRef.current === "idle" && isConnectedRef.current) {
        freeClock.sync(isSolvedFacelets(nextFacelets) ? null : nextFacelets);
      }

      if (phaseRef.current !== "solving") return;
      if (signal?.incomplete) solveClockRef.current.invalidate();
      const turn = solveClockRef.current.at(signal?.serial);
      if (!turn && !signal?.incomplete) return;
      const milestones = detectCfopMilestones(nextFacelets);
      if (turn) markCfopTimes(milestones, turn);
      if (milestones.pll) {
        syncVisualFacelets(nextFacelets);
        suppressSolvedTrailingMoveUntilRef.current = performance.now() + SOLVED_TRAILING_MOVE_SUPPRESS_MS;
        if (signal && Number.isFinite(signal.serial)) armPostSolveMoveGate(signal.serial);
        finishSolve("auto", turn);
      }
    },
    [
      armPostSolveMoveGate,
      clearSmartSolveFaceletsWait,
      freeClock,
      detectFormulaRecognition,
      finishSolve,
      markCfopTimes,
      orientation,
      resetAttempt,
      syncVisualFacelets,
    ],
  );

  const applyGyroOrientation = useCallback((quaternion: CubeGyroPose) => {
    if (gyroDisabledRef.current) return;
    cubeApiRef.current?.setGyroOrientation(quaternion);
  }, []);

  const getInitialVisualCubeState = useCallback(() => {
    faceletsRef.current = getFacelets();
    const initialState = getInitialCubeVisualState(getVisualState(), faceletsRef.current);
    if (initialState.facelets) lastAppliedFaceletsRef.current = initialState.facelets;
    return initialState;
  }, [getFacelets, getVisualState]);

  const [displayStateSave] = useState(() => createDeferredTask());
  const getInitialProjectionDistance = useEffectEvent(() => backFaceProjectionDistance);
  const getGuideHintMove = useEffectEvent(() => nextScrambleMove(progress));

  useEffect(() => {
    const flush = () => displayStateSave.flush();
    const flushWhenHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", flushWhenHidden);
    window.addEventListener("pagehide", flush);
    const unsubscribe = subscribeStatisticsArchiveChange(flush);
    return () => {
      flush();
      unsubscribe();
      document.removeEventListener("visibilitychange", flushWhenHidden);
      window.removeEventListener("pagehide", flush);
    };
  }, [displayStateSave]);

  useEffect(() => {
    if (timingMode !== "smart-cube") return;
    if (!cubeMountRef.current) return;
    const initialVisualState = getInitialVisualCubeState();
    const initialGyroQuaternion = gyroDisabledRef.current ? null : getLatestGyro();
    const api = mountSmartCube(cubeMountRef.current, {
      cubeStyle,
      faceColors,
      orientation,
      maxFps: renderMaxFps,
      compactGestureRegion: true,
      fitToViewport: true,
      showBackFaceProjection: backFaceProjectionEnabled,
      backFaceProjectionDistance: getInitialProjectionDistance(),
      cameraDistanceRange: PRACTICE_CUBE_CAMERA_PRESET.distanceRange,
      compensateInitialGyroOffset: false,
      preserveDrawingBuffer: true,
      defaultDisplayState: PRACTICE_CUBE_CAMERA_PRESET.displayState,
      sceneOffset: PRACTICE_CUBE_CAMERA_PRESET.sceneOffset,
      initialFacelets: initialVisualState.facelets,
      initialMoves: initialVisualState.moves,
      initialGyroQuaternion,
      initialDisplayState: displayStateRef.current,
      onDisplayOrientationChange: () => {
        const displayState = cubeApiRef.current?.getDisplayState();
        displayStateRef.current = displayState ?? null;
        displayStateSave.schedule(() => savePracticeDisplayState(displayState ?? null, archiveId));
        setViewResetEnabled(displayState ? !isDefaultDisplayState(displayState) : false);
      },
    });
    if (!api) return;
    const container = cubeMountRef.current;
    const flushDisplayState = () => displayStateSave.flush();
    container.addEventListener("pointerup", flushDisplayState);
    container.addEventListener("pointercancel", flushDisplayState);
    cubeApiRef.current = api;
    if (smartSolveStatusRef.current === "active" || phaseRef.current === "scrambling") {
      api.setHintMove(getGuideHintMove());
    }

    return () => {
      container.removeEventListener("pointerup", flushDisplayState);
      container.removeEventListener("pointercancel", flushDisplayState);
      displayStateSave.flush();
      displayStateRef.current = api.getDisplayState();
      savePracticeDisplayState(displayStateRef.current, archiveId);
      api.dispose();
      if (cubeApiRef.current === api) cubeApiRef.current = null;
    };
  }, [archiveId, cubeStyle, faceColors, orientation, renderMaxFps, backFaceProjectionEnabled, displayStateSave, getInitialVisualCubeState, getLatestGyro, timingMode]);

  useEffect(() => {
    cubeApiRef.current?.setBackFaceProjectionDistance(backFaceProjectionDistance);
  }, [backFaceProjectionDistance]);

  useEffect(() => subscribeMove(ingestMove), [ingestMove, subscribeMove]);

  useEffect(() => {
    if (connectionState === "connected") {
      const justConnected = !wasConnectedRef.current;
      wasConnectedRef.current = true;
      if (justConnected && freePracticeActive && phaseRef.current === "done") {
        resetAttempt();
      }
      if (justConnected && timingModeRef.current === "timer" && !manualTimerOverrideRef.current) {
        if (phaseRef.current === "solving" || manualTimerArmStateRef.current !== "idle") {
          pendingSmartModeRef.current = true;
        } else {
          timingModeRef.current = "smart-cube";
          setTimingMode("smart-cube");
          setManualFallbackNotice(false);
          resetAttempt();
        }
      }
      return;
    }
    if (connectionState === "connecting") return;
    const lostConnection = wasConnectedRef.current;
    wasConnectedRef.current = false;
    if (smartSolveStatusRef.current === "loading" || smartSolveStatusRef.current === "active") {
      failSmartSolve(t("智能魔方连接已断开，智能求解已停止。"));
    }
    if (lostConnection && timingModeRef.current === "smart-cube") {
      timingModeRef.current = "timer";
      solveSourceRef.current = "timer";
      setTimingMode("timer");
      manualTimerOverrideRef.current = false;
      if (phaseRef.current === "solving") {
        setManualFallbackNotice(true);
      } else {
        resetAttempt();
      }
    }
  }, [connectionState, failSmartSolve, freePracticeActive, resetAttempt, t]);

  useEffect(() => {
    if (!pendingSmartModeRef.current || phase !== "done" || connectionState !== "connected") return;
    pendingSmartModeRef.current = false;
    timingModeRef.current = "smart-cube";
    setTimingMode("smart-cube");
    setManualFallbackNotice(false);
  }, [connectionState, phase]);

  useEffect(() => {
    if (gyroDisabled) return;
    return subscribeGyro(applyGyroOrientation);
  }, [applyGyroOrientation, subscribeGyro, gyroDisabled]);

  useEffect(() => subscribeFacelets(handleFacelets), [handleFacelets, subscribeFacelets]);

  useEffect(() => {
    if (!freePracticeActive || phase !== "idle") return;
    const current = getFacelets();
    if (current) freeClock.sync(isSolvedFacelets(current) ? null : current);
    void requestFacelets();
    return freeClock.reset;
  }, [freePracticeActive, freeClock, getFacelets, phase, requestFacelets]);

  useEffect(() => {
    if (phase !== "inspect") return;
    if (inspectionDurationMs === null) {
      cancelInspectionAudio();
      return () => cancelInspectionAudio();
    }
    const start = performance.now();
    scheduleInspectionAudio(start, inspectionDurationMs);
    const id = setInterval(() => {
      const left = inspectionDurationMs - (performance.now() - start);
      if (left <= 0) {
        clearInterval(id);
        setInspectMs(0);
        inspectionEndCueUntilRef.current = performance.now() + INSPECTION_END_CUE_PRESERVE_MS;
        playInspectionBeep("bright");
        startSolving(null, true);
      } else {
        setInspectMs(left);
      }
    }, 50);
    return () => {
      clearInterval(id);
      cancelInspectionAudio(performance.now() < inspectionEndCueUntilRef.current);
    };
  }, [cancelInspectionAudio, inspectionDurationMs, phase, playInspectionBeep, scheduleInspectionAudio, startSolving]);

  useEffect(() => {
    const guiding = smartSolveStatus === "active" || phase === "scrambling";
    cubeApiRef.current?.setHintMove(guiding ? nextScrambleMove(progress) : null);
  }, [phase, progress, smartSolveStatus]);

  useEffect(() => {
    if (smartSolveStatus !== "active" || progress.status !== "confirming") return;
    const retry = setTimeout(() => { void requestFacelets(); }, SMART_SOLVE_FACELETS_TIMEOUT_MS);
    return () => clearTimeout(retry);
  }, [progress, requestFacelets, smartSolveStatus]);

  const beginManualTimerHold = useCallback(() => {
    if (timingModeRef.current !== "timer") return;
    if (phaseRef.current === "solving") {
      clearManualTimerArm();
      finishSolve("manual");
      return;
    }
    if (
      (phaseRef.current !== "idle" && phaseRef.current !== "done") ||
      manualTimerArmStateRef.current !== "idle"
    ) {
      return;
    }
    if (practiceModeRef.current === "scramble" && !scramble) return;
    manualTimerArmStateRef.current = "holding";
    setManualTimerArmState("holding");
    manualTimerArmRef.current = setTimeout(() => {
      manualTimerArmRef.current = null;
      if (timingModeRef.current !== "timer" || manualTimerArmStateRef.current !== "holding") return;
      manualTimerArmStateRef.current = "ready";
      setManualTimerArmState("ready");
    }, MANUAL_TIMER_ARM_MS);
  }, [clearManualTimerArm, finishSolve, scramble]);

  const releaseManualTimerHold = useCallback(() => {
    if (timingModeRef.current !== "timer") return;
    if (manualTimerArmStateRef.current === "ready") {
      clearManualTimerArm();
      setManualFallbackNotice(false);
      beginSolveTimer();
      return;
    }
    if (manualTimerArmStateRef.current === "holding") clearManualTimerArm();
  }, [beginSolveTimer, clearManualTimerArm]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key !== " " && key !== "f" && key !== "q" && key !== "r" && key !== "l") return;
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector("dialog[open]") || dailyTestResult || historyDialogOpen || isTextEntryTarget(event.target)) return;

      event.preventDefault();
      if (event.repeat) return;
      if (key === " " && timingModeRef.current === "timer") {
        beginManualTimerHold();
        return;
      }
      if (timingModeRef.current !== "smart-cube") return;
      if (key === "r") {
        if (canResetDisplayOrientation) resetDisplayOrientation();
        return;
      }
      if (key === "l") {
        toggleGyroDisabled();
        return;
      }
      if (key === "f") {
        toggleFormulaRecognition();
        return;
      }
      if (key === "q") {
        if (smartSolveStatusRef.current !== "loading") void beginSmartSolve();
        return;
      }

      if (smartSolveStatusRef.current === "loading" || smartSolveStatusRef.current === "active") return;
      if (phase === "idle" || phase === "done") {
        if (practiceModeRef.current === "scramble") {
          beginScramble();
        } else {
          void requestFacelets();
        }
      } else if (phase === "scrambling" || phase === "inspect") {
        cancelCurrentAttempt();
      } else if (phase === "solving") {
        cancelCurrentAttempt();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") || dailyTestResult || historyDialogOpen || event.key !== " " || timingModeRef.current !== "timer" || isTextEntryTarget(event.target)) return;
      event.preventDefault();
      releaseManualTimerHold();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  });

  useEffect(() => {
    return () => {
      clearManualTimerArm();
      clearSolveTick();
      clearFreeTimers();
      discardVisualPendingMoves();
      clearAutoNextScrambleTimer();
      clearPendingAutoNextScrambleMoves();
      guideSessionRef.current?.stop();
      smartSolveRunRef.current += 1;
      clearSmartSolveFaceletsWait();
    };
  }, [
    cancelInspectionAudio,
    clearManualTimerArm,
    clearAutoNextScrambleTimer,
    clearPendingAutoNextScrambleMoves,
    clearFreeTimers,
    clearSolveTick,
    clearSmartSolveFaceletsWait,
    discardVisualPendingMoves,
  ]);

  function deleteHistoryEntry(historyIndex: number, entry: SolveHistoryEntry) {
    const currentHistory = historyRef.current;
    if (currentHistory[historyIndex] !== entry) return;
    setHistoryCfopTip(null);
    commitSolveHistory(deleteSolve(archiveId, entry));
  }

  function resetDisplayOrientation() {
    cubeApiRef.current?.resetDisplayOrientation();
    displayStateSave.flush();
    displayStateRef.current = null;
    savePracticeDisplayState(null, archiveId);
    setViewResetEnabled(false);
  }

  function toggleGyroDisabled() {
    const next = !gyroDisabledRef.current;
    gyroDisabledRef.current = next;
    setGyroDisabled(next);
    notifyGyroEnabled(!next);
    if (next) {
      const displayState = cubeApiRef.current?.getDisplayState();
      cubeApiRef.current?.resetGyroOrientation();
      setViewResetEnabled(displayState ? !isDefaultDisplayState(displayState) : false);
    }
    savePracticeGyroDisabled(next);
  }

  function toggleFormulaRecognition() {
    const next = !formulaRecognitionEnabledRef.current;
    formulaRecognitionEnabledRef.current = next;
    setFormulaRecognitionEnabled(next);
    savePracticeFormulaRecognitionEnabled(next);
    if (!next) {
      setRecognizedFormula(null);
    }
  }

  function beginMoveGuide(moves: string[], startFacelets: string | null, mode: "scramble" | "daily" | "solve") {
    const session = startScrambleSession(moves, startFacelets, {
      update(next) {
        setProgress(next);
        if (next.corrections.length === 1 || next.status === "correction") requestFaceletsThrottled();
      },
      requestConfirmation: mode === "solve" ? () => { void requestFacelets(); } : undefined,
      finish() {
        if (mode === "solve") {
          completeSmartSolve();
          return;
        }
        setInspectMs(inspectionDurationMs ?? 0);
        phaseRef.current = "inspect";
        setPhase("inspect");
        void requestFacelets();
      },
      syncError() {
        notify("warning", t("未能同步魔方状态，请转动一下面或重新连接。"), "guide-sync");
      },
    }, mode === "daily" ? "solved" : "current");
    guideSessionRef.current = session;
    return session;
  }

  function cancelSmartSolve() {
    resetMoveGuide();
    cubeApiRef.current?.setHintMove(null);
  }

  function completeSmartSolve() {
    cancelSmartSolve();
    notify("success", t("魔方已复原"), "smart-solve");
  }

  async function beginSmartSolve() {
    if (!isConnected) {
      notify("warning", t("请先连接智能魔方，再使用智能求解。"), "smart-solve");
      return;
    }

    cancelCurrentAttempt();
    dismiss("smart-solve");
    const run = ++smartSolveRunRef.current;
    smartSolveStatusRef.current = "loading";
    setSmartSolveStatus("loading");

    try {
      const faceletsPromise = waitForSmartSolveFacelets();
      await requestFacelets();
      const confirmedFacelets = await faceletsPromise;
      let latestFacelets = confirmedFacelets ?? faceletsRef.current;

      while (smartSolveRunRef.current === run && smartSolveStatusRef.current === "loading") {
        if (!latestFacelets) {
          failSmartSolve(t("未收到真实魔方状态，请确认连接稳定后再试。"));
          return;
        }

        const start = hardwareFaceletsToDisplayFacelets(latestFacelets, orientation);
        const solved = isSolvedFacelets(start);
        const steps = solved ? [] : await solveFacelets(start);
        if (smartSolveRunRef.current !== run || smartSolveStatusRef.current !== "loading") return;
        // The cube may have moved while the solver was running.
        if (faceletsRef.current && faceletsRef.current !== latestFacelets) {
          latestFacelets = faceletsRef.current;
          continue;
        }

        syncVisualFacelets(latestFacelets);
        hasRealtimeMovesRef.current = false;
        if (solved && latestFacelets === confirmedFacelets) {
          completeSmartSolve();
          return;
        }
        smartSolveStatusRef.current = "active";
        setSmartSolveStatus("active");
        setProgress(initialProgress(steps));
        beginMoveGuide(steps, start, "solve");
        if (steps.length) void requestFacelets();
        return;
      }
    } catch {
      if (smartSolveRunRef.current === run) failSmartSolve(t("求解失败，请重新同步魔方状态后再试。"));
    }
  }

  function startScrambleAttempt(afterSolve: boolean) {
    if (!isConnectedRef.current || timingModeRef.current !== "smart-cube") return;
    // The first daily guide can start before React renders the prepared run.
    const run = dailyTestRef.current;
    const moves = run ? run.scrambles[run.solves.length] : practiceScramble;
    if (!moves) return;
    warmInspectionAudio();
    if (!run) advanceScramble();
    const planFromDevice = !!run && !afterSolve;
    resetAttempt(planFromDevice ? [] : moves, {
      preservePostSolveMoveGate: afterSolve,
      preserveAutoNextScrambleMoves: afterSolve,
    });
    setPhase("scrambling");
    phaseRef.current = "scrambling";
    const start = afterSolve ? autoNextStartRef.current : getFacelets();
    const startFacelets = start ? hardwareFaceletsToDisplayFacelets(start, orientation) : null;
    const session = beginMoveGuide(moves, startFacelets, planFromDevice ? "daily" : "scramble");
    for (const { move, serial } of pendingAutoNextScrambleMovesRef.current) session.turn(move, serial);
    clearPendingAutoNextScrambleMoves();
    void requestFacelets();
  }

  function beginScramble() {
    // Starting early during the daily transition still uses the solved snapshot and queued turns.
    startScrambleAttempt(!!dailyTestRef.current && autoNextScrambleTimerRef.current !== null);
  }

  function beginAutoNextScramble() {
    startScrambleAttempt(true);
  }

  useEffect(() => {
    beginAutoNextScrambleRef.current = beginAutoNextScramble;
  });

  async function startDailyLevelTest(localDate = getLocalDateKey(), retryId?: string) {
    if (timingModeRef.current === "smart-cube" && !isConnected) return;
    const existing = dailyLevels.find((entry) => entry.localDate === localDate);
    if (retryId ? existing?.id !== retryId : !!existing) return;
    const canStartFromScramble =
      practiceModeRef.current === "scramble" &&
      (phaseRef.current === "idle" || phaseRef.current === "done" || phaseRef.current === "scrambling" || phaseRef.current === "inspect");
    const canStartFromFree = practiceModeRef.current === "free" && phaseRef.current !== "solving";
    if (dailyTestRef.current || smartSolveBusy || (!canStartFromScramble && !canStartFromFree)) return;
    const run: DailyTestRun = {
      id: `daily-${localDate}-${Date.now()}`,
      localDate,
      previousPracticeMode: practiceModeRef.current,
      scrambles: [],
      solves: [],
    };
    clearFreeTimers();
    lastCompletedPracticeResult = null;
    turnCounterRef.current.reset();
    updateSolveMs(0);
    solveMoveCountRef.current = 0;
    setSolveMoveCount(0);
    solveTimelineMovesRef.current = [];
    setCompletedSolveTimeline(null);
    cfopTimesRef.current = EMPTY_CFOP;
    cfopMovesRef.current = EMPTY_CFOP;
    f2lSubTimesRef.current = EMPTY_F2L_SUBPHASES;
    f2lSubMovesRef.current = EMPTY_F2L_SUBPHASES;
    highestF2lSolvedSlotCountRef.current = 0;
    setCfopTimes(EMPTY_CFOP);
    setF2lSubTimes(EMPTY_F2L_SUBPHASES);
    setF2lSubMoves(EMPTY_F2L_SUBPHASES);
    solveFormulasRef.current = {};
    setSolveFormulas({});
    practiceModeRef.current = "scramble";
    setPracticeMode("scramble");
    dailyTestRef.current = run;
    setDailyTest(run);
    if (retryId) setDailyTestResult(null);
    resetAttempt();
    if (timingModeRef.current === "smart-cube") warmInspectionAudio();
    let scrambles: string[][];
    try {
      scrambles = await generateDailyScrambles(run.localDate, DAILY_TEST_TARGET);
    } catch {
      if (dailyTestRef.current !== run) return;
      endDailyTest();
      notify("error", t("每日测试打乱生成失败，请重新开始。"), "daily-scramble");
      return;
    }
    if (dailyTestRef.current !== run) return;
    const ready = { ...run, scrambles };
    dailyTestRef.current = ready;
    setDailyTest(ready);
    if (timingModeRef.current === "smart-cube") beginScramble();
  }

  function changePracticeMode(nextMode: PracticeMode, persist = true) {
    if (practiceMode === nextMode || dailyTest || smartSolveBusy || phase === "solving") return;

    clearFreeTimers();
    if (timingModeRef.current === "timer" && nextMode === "free") advanceScramble();
    practiceModeRef.current = nextMode;
    setPracticeMode(nextMode);
    if (persist) {
      clearSearchParam("entry");
      savePracticeUiPreferences(nextMode, timingModeRef.current);
    }
    resetAttempt();
  }

  function changeTimingMode(nextMode: TimingMode, persist = true) {
    if (
      dailyTestRef.current ||
      timingModeRef.current === nextMode ||
      phaseRef.current === "solving" ||
      manualTimerArmStateRef.current !== "idle" ||
      smartSolveBusy
    ) {
      return;
    }

    if (persist) clearSearchParam("entry");
    pendingSmartModeRef.current = false;
    if (nextMode === "timer") {
      manualTimerOverrideRef.current = true;
      timingModeRef.current = "timer";
      setTimingMode("timer");
      if (persist) savePracticeUiPreferences(practiceModeRef.current, "timer");
      resetAttempt();
      return;
    }

    if (practiceModeRef.current === "scramble") advanceScramble();
    manualTimerOverrideRef.current = false;
    timingModeRef.current = "smart-cube";
    setTimingMode("smart-cube");
    if (persist) savePracticeUiPreferences(practiceModeRef.current, "smart-cube");
    resetAttempt();
  }

  function refreshManualScramble() {
    if (dailyTestRef.current) return;
    if (timingModeRef.current !== "timer" || phaseRef.current === "solving" || manualTimerArmStateRef.current !== "idle") return;
    advanceScramble();
    resetAttempt();
  }

  function handleManualTimerPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    beginManualTimerHold();
  }

  function handleManualTimerPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    releaseManualTimerHold();
  }

  function handleManualTimerPointerCancel(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    clearManualTimerArm();
  }

  function showHistoryCfopTip(
    target: HTMLElement,
    entry: SolveHistoryEntry,
    historyNumber: number,
    pointer?: { x: number; y: number },
  ) {
    const rect = target.getBoundingClientRect();
    const anchorX = pointer?.x ?? rect.left + rect.width / 2;
    const anchorY = pointer?.y ?? rect.top + rect.height / 2;
    const fixedRightLeft = Math.max(HISTORY_CFOP_TIP_MARGIN, window.innerWidth - HISTORY_CFOP_TIP_WIDTH - HISTORY_CFOP_TIP_MARGIN);
    const maxTop = Math.max(HISTORY_CFOP_TIP_MARGIN, window.innerHeight - HISTORY_CFOP_TIP_HEIGHT - HISTORY_CFOP_TIP_MARGIN);
    if (window.matchMedia("(width > 700px) and (width <= 1240px)").matches) {
      const panel = target.closest(".stats")?.getBoundingClientRect() ?? rect;
      const top = Math.min(maxTop, Math.max(HISTORY_CFOP_TIP_MARGIN, anchorY - HISTORY_CFOP_TIP_HEIGHT / 2));
      setHistoryCfopTip({
        entry,
        historyNumber,
        left: Math.min(fixedRightLeft, panel.right + HISTORY_CFOP_TIP_GAP),
        top,
        arrowLeft: 0,
        arrowTop: Math.min(HISTORY_CFOP_TIP_HEIGHT - 22, Math.max(22, anchorY - top)),
        placement: "right",
      });
      return;
    }
    const placement =
      anchorY > HISTORY_CFOP_TIP_HEIGHT + HISTORY_CFOP_TIP_GAP + HISTORY_CFOP_TIP_MARGIN ? "above" : "below";
    const left = fixedRightLeft;
    const idealTop = placement === "above"
      ? anchorY - HISTORY_CFOP_TIP_HEIGHT - HISTORY_CFOP_TIP_GAP
      : anchorY + HISTORY_CFOP_TIP_GAP;
    const top = Math.min(maxTop, Math.max(HISTORY_CFOP_TIP_MARGIN, idealTop));
    const arrowLeft = Math.min(HISTORY_CFOP_TIP_WIDTH - 22, Math.max(22, anchorX - left));
    setHistoryCfopTip({
      entry,
      historyNumber,
      left,
      top,
      arrowLeft,
      placement,
    });
  }

  const stats = useMemo(() => {
    const { sampleSize } = averageSettings;
    const recent = history.slice(0, Math.max(5, sampleSize)).map((entry) => entry.ms);
    return {
      best: archiveView(archiveId)?.best ?? null,
      avg5: history.length >= 5 ? trimmedMean(recent.slice(0, 5)) : null,
      stableScore: history.length >= sampleSize
        ? calculateAverageTime(recent.slice(0, sampleSize).reverse(), averageSettings)
        : null,
      count: archiveView(archiveId)?.count ?? history.length,
    };
  }, [archiveId, averageSettings, history]);
  const recentHistory = useMemo(() => history.slice(0, historyRows), [history, historyRows]);
  const recentFastest = useMemo(
    () => (recentHistory.length === 0 ? 0 : Math.min(...recentHistory.map((entry) => entry.ms))),
    [recentHistory],
  );
  const isConnected = connectionState === "connected";
  const isManualTimer = timingMode === "timer";
  const isManualTimerFocused = isManualTimer && (manualTimerArmState === "ready" || phase === "solving");
  const todayLocalDate = getLocalDateKey();
  const yesterdayLocalDate = getYesterdayDailyTestDateKey();
  const todayDailyLevel = useMemo(
    () => dailyLevels.find((entry) => entry.localDate === todayLocalDate) ?? null,
    [dailyLevels, todayLocalDate],
  );
  const yesterdayDailyLevel = useMemo(
    () => dailyLevels.find((entry) => entry.localDate === yesterdayLocalDate) ?? null,
    [dailyLevels, yesterdayLocalDate],
  );
  const dailyTestProgress = dailyTest?.solves.length ?? 0;
  const smartSolveVisible = smartSolveStatus === "active";
  const smartSolveBusy = smartSolveStatus === "loading" || smartSolveStatus === "active";
  const canInterruptScrambleAttempt = practiceMode === "scramble" && (phase === "scrambling" || phase === "inspect");
  const canStartDailyTestFromScramble = practiceMode === "scramble" && (phase === "idle" || phase === "done" || canInterruptScrambleAttempt);
  const canStartDailyTestFromFree = practiceMode === "free" && phase !== "solving";
  const canSwitchMode = !dailyTest && !smartSolveBusy && phase !== "solving";
  const canSwitchTimingMode = !dailyTest && !smartSolveBusy && phase !== "solving" && manualTimerArmState === "idle";
  const scrambleLoading = !scramble;
  const waitingForDailyGuide = !!dailyTest && phase === "scrambling" && !progress.completed.length && !nextScrambleMove(progress);
  const preparingDaily = !!dailyTest && !dailyTestProgress && (scrambleLoading || waitingForDailyGuide);
  // Keep the current practice view until the daily moves and counter can appear together.
  const manualScrambleVisible = isManualTimer && (preparingDaily ? dailyTest.previousPracticeMode : practiceMode) === "scramble";
  const displayedScramble = preparingDaily ? practiceScramble : scramble;
  useSearchGuard(
    !!dailyTest || !!dailyTestResult || smartSolveBusy || manualTimerArmState !== "idle" ||
    (phase !== "idle" && phase !== "done")
  );
  useSearchParam("entry", entry => {
    if (entry !== "daily") setDailyPanelRequest(0);
    if (entry === "daily") {
      setDailyPanelRequest(value => value + 1);
      requestAnimationFrame(() => document.querySelector<HTMLElement>(".daily-test-card")?.focus());
    } else if (entry === "timer" || entry === "smart-cube") {
      changeTimingMode(entry, false);
    } else if (entry === "free" || entry === "scramble") {
      changePracticeMode(entry, false);
    } else if (entry === null) {
      const saved = loadPracticeUiPreferences();
      changeTimingMode(saved?.timingMode ?? "smart-cube", false);
      changePracticeMode(saved?.practiceMode ?? "scramble", false);
    }
  });
  const canStartDailyTestSession = (isManualTimer || isConnected) && !dailyTest && !smartSolveBusy && (canStartDailyTestFromScramble || canStartDailyTestFromFree);
  const showYesterdayMakeupTest = !todayDailyLevel && !yesterdayDailyLevel;
  const manualTimerPhaseLabel = manualFallbackNotice && phase === "solving"
    ? t(showKeyboardHints ? "连接已断开 · 按空格或点击界面结束并仅保存总用时" : "连接已断开 · 点击界面结束并仅保存总用时")
    : phase === "solving"
      ? t(showKeyboardHints ? "按空格或点击界面结束" : "点击界面结束")
      : manualTimerArmState === "ready"
        ? t("松开开始")
        : manualTimerArmState === "holding"
          ? t("继续按住")
          : phase === "done"
            ? t(showKeyboardHints ? "长按空格或界面以开始下一次" : "长按界面以开始下一次")
            : t(showKeyboardHints ? "长按空格或界面以准备" : "长按界面以准备");
  const currentSolveTimeline = !isManualTimer && phase !== "solving" && completedSolveTimeline?.durationMs === Math.round(solveMs)
    ? completedSolveTimeline
    : null;

  const stableScoreDescription = locale === "en" ? typicalTimeDescription(averageSettings) : describeAverageTimeSettings(averageSettings);

  const recognitionPanel = !isManualTimer && formulaRecognitionEnabled ? (
<PracticeRecognitionPanel
    dailyTest={dailyTest}
    recognizedFormula={recognizedFormula}
    formulaTopViewFaceColors={formulaTopViewFaceColors}
    formulaLearningStatuses={formulaLearningStatuses}
    connectionState={connectionState}
  />
  ) : null;
  const settingsPanel = (
    <PracticeSettingsPanel
    isSmallScreen={isSmallScreen}
    dailyTest={dailyTest}
    practiceMode={practiceMode}
    changePracticeMode={changePracticeMode}
    canSwitchMode={canSwitchMode}
    isManualTimer={isManualTimer}
    changeTimingMode={changeTimingMode}
    canSwitchTimingMode={canSwitchTimingMode}
    connectionState={connectionState}
    gyroDisabled={gyroDisabled}
    toggleGyroDisabled={toggleGyroDisabled}
    formulaRecognitionEnabled={formulaRecognitionEnabled}
    toggleFormulaRecognition={toggleFormulaRecognition}
    resetDisplayOrientation={resetDisplayOrientation}
    canResetDisplayOrientation={canResetDisplayOrientation}
    onSmartSolve={() => { setMobileDialog(null); void beginSmartSolve(); }}
    smartSolveStatus={smartSolveStatus}
  />
  );
  const dailyPanel = (
    <ArchivePanelBoundary>
      <PracticeDailyTestPanel
        preparing={preparingDaily}
        isManualTimer={isManualTimer}
        isSmallScreen={isSmallScreen}
        dailyLevels={dailyLevels}
        dailyTest={dailyTest}
        showYesterdayMakeupTest={showYesterdayMakeupTest}
        startDailyLevelTest={startDailyLevelTest}
        yesterdayLocalDate={yesterdayLocalDate}
        todayLocalDate={todayLocalDate}
        canStartDailyTestSession={canStartDailyTestSession}
        todayDailyLevel={todayDailyLevel}
        onShowDailyResult={setDailyTestResult}
        onShowSolve={(solve, index) => setDailySolveDetails({
          entry: history.find((entry) => entry.ts === solve.ts && entry.dailyTest?.id === dailyTest?.id) ?? solve,
          index,
        })}
        cancelCurrentAttempt={cancelCurrentAttempt}
      />
    </ArchivePanelBoundary>
  );
  const statsPanel = (
    <ArchivePanelBoundary>
      <PracticeHistoryPanel
        dailyTest={dailyTest}
        stats={stats}
        stableScoreDescription={stableScoreDescription}
        history={history}
        historyListRef={historyListRef}
        historyRowSize={historyRowSize}
        recentHistory={recentHistory}
        recentFastest={recentFastest}
        onCloseHistoryTip={() => setHistoryCfopTip(null)}
        showHistoryCfopTip={showHistoryCfopTip}
        historyDialogOpen={historyDialogOpen}
        onOpenHistory={() => setHistoryDialogOpen(true)}
        historyCfopTip={historyCfopTip}
      />
    </ArchivePanelBoundary>
  );
  const scramblePreview = manualScrambleVisible && displayedScramble?.length ? (
    <PracticeScramblePreview moves={displayedScramble} faceColors={faceColors} isSmallScreen={isSmallScreen} />
  ) : null;
  const scorePanel = isManualTimer ? null : (
    <PracticeScorePanel
    solveTime={solveTime}
    solveMoveCount={solveMoveCount}
    currentSolveTimeline={currentSolveTimeline}
    phase={phase}
    stageGuidanceVisible={smartSolveVisible || phase === "scrambling"}
    cfopTimes={cfopTimes}
    cfopMoves={cfopMovesRef.current}
    f2lSubTimes={f2lSubTimes}
    f2lSubMoves={f2lSubMoves}
    solveFormulas={solveFormulas}
    formulaTopViewFaceColors={formulaTopViewFaceColors}
  />
  );
  const guidePanel = isManualTimer ? null : smartSolveVisible ? (
    <PracticeScramblePanel mode="solve" progress={progress} />
  ) : phase === "scrambling" && !waitingForDailyGuide ? (
    <PracticeScramblePanel mode="guided" progress={progress} />
  ) : null;
  return (
    <div className={`app lf-practice-app practice-focus-app${isManualTimer ? " manual-timer-mode" : ""}${isManualTimerFocused ? " manual-timer-focused" : ""}${dailyTest && !preparingDaily ? " daily-test-focused" : ""}`}>
      <AppTopbar />

      <main className="practice-layout">
        <div className="practice-info" inert={isManualTimerFocused}>
        <section className="practice-left">
          {!isSmallScreen && dailyPanel}

          {!isSmallScreen && settingsPanel}
          {!isSmallScreen && scramblePreview}

          {!isSmallScreen && recognitionPanel}

          {!isManualTimer && <div className="practice-card legend ui-info-panel" inert={!!dailyTest}>
            <div className="practice-card-head">
              <div className="practice-title-line">
                <div className="practice-card-title">{t("色彩对照")}</div>
                <span className="practice-kicker" aria-hidden="true">COLORS</span>
              </div>
            </div>
            <CubeColorLegend faceColors={faceColors} />
          </div>}

        </section>

        <section className="practice-right">
          {!isSmallScreen && statsPanel}

          {!isSmallScreen && scorePanel}

        </section>
        </div>

        {isSmallScreen && <PracticeMobilePanels key={`${timingMode}-${formulaRecognitionEnabled}-${dailyPanelRequest}`}
          initialIndex={dailyPanelRequest ? ((isManualTimer ? scramblePreview : recognitionPanel) ? 2 : 1) : 0}
          panels={isManualTimer ? [statsPanel, ...(scramblePreview ? [scramblePreview] : []), dailyPanel] : [...(recognitionPanel ? [recognitionPanel] : []), scorePanel, dailyPanel, statsPanel]}
          overlay={guidePanel} disabled={isManualTimerFocused}
          onChange={() => setHistoryCfopTip(null)} />}

        <section className="practice-center">
          <div className="practice-stage">

            {!isManualTimer && <div className="cube-mount" ref={cubeMountRef}></div>}

            {isManualTimer && (
              <div className={`manual-timer-stage${manualScrambleVisible ? " with-scramble" : ""}`}>
                <div
                  className={`manual-timer-surface arm-${manualTimerArmState} phase-${phase}${manualFallbackNotice ? " fallback" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-label={manualTimerPhaseLabel}
                  onPointerDown={handleManualTimerPointerDown}
                  onPointerUp={handleManualTimerPointerUp}
                  onPointerCancel={handleManualTimerPointerCancel}
                  onContextMenu={(event) => event.preventDefault()}
                >
                  <div className="manual-timer-content">
                    <div className="manual-timer-value">
                      {manualTimerArmState === "idle" && (phase === "solving" || phase === "done")
                        ? <LiveTime store={solveTime} />
                        : <div className="t-display">{fmtTime(0)}</div>}
                    </div>
                    <div className="manual-timer-status" aria-live="polite">{manualTimerPhaseLabel}</div>
                  </div>
                </div>
                {phase === "solving" && (
                  <button
                    type="button"
                    className="practice-btn practice-btn-ghost manual-timer-cancel"
                    onClick={() => resetAttempt()}
                    onKeyDown={(event) => event.stopPropagation()}
                    onKeyUp={(event) => event.stopPropagation()}
                  >{t("取消")}</button>
                )}
              </div>
            )}

            {!isManualTimer && (
              <div className="stage-timer-stack">
                {!isSmallScreen && guidePanel ? guidePanel : !smartSolveVisible && (
                  <div className={`timer practice-timer timer-${phase}${freePracticeActive ? " timer-free" : ""}`}>
                    {freePracticeActive && phase === "idle" && freeDisplay !== "solved" ? (
                      <div className="t-display free-readout" role="status" aria-atomic="true">
                        {typeof freeDisplay === "number" ? (
                          <>{freeDisplay}<span className="t-unit">s</span></>
                        ) : (
                          <span className="free-prompt">
                            {FREE_PROMPTS.map((state) => (
                              <span key={state} aria-hidden={state !== freeDisplay}>
                                {t(state === "armed" ? "freePractice.start" : `freePractice.${state}`)}
                              </span>
                            ))}
                          </span>
                        )}
                      </div>
                    ) : (phase === "idle" || phase === "scrambling") && <div className="t-display">{fmtTime(0)}</div>}
                    {phase === "inspect" && (
                      <div className="t-display t-warn">
                        {inspectionDurationMs === null ? (
                          <svg
                            className="practice-infinity-symbol"
                            viewBox="0 0 72 40"
                            role="img"
                            aria-label={t("无限观察")}
                          >
                            <path d="M36 20C29 10 24 6 17 6C9 6 4 12 4 20C4 28 9 34 17 34C24 34 29 30 36 20C43 10 48 6 55 6C63 6 68 12 68 20C68 28 63 34 55 34C48 34 43 30 36 20Z" />
                          </svg>
                        ) : Math.ceil(inspectMs / 1000)}
                        {inspectionDurationMs !== null && <span className="t-unit">s</span>}
                      </div>
                    )}
                    {(phase === "solving" || phase === "done") && <LiveTime store={solveTime} />}
                    <TurnSpeed average={freePracticeActive && phase === "done" ? formatCurrentSolveTps(solveMoveCount, solveMs) : undefined} />
                  </div>
                )}

                <div className="timer-controls">
                  {freePracticeActive && (phase === "done" || (phase === "idle" && freeDisplay === "solved")) && (
                    <span className="free-solved-prompt" role="status">{t("freePractice.solved")}</span>
                  )}
                  {!isConnected && phase !== "solving" && phase !== "scrambling" && (
                    <button className="practice-btn practice-btn-primary" onClick={openConnectionPrompt} disabled={connectionState === "connecting" || smartSolveBusy}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M6 6l11 11-5 5V2l5 5L6 18" />
                      </svg>
                      <span>
                        {connectionState === "connecting" ? t("等待浏览器选择器") : t("连接智能魔方")}
                      </span>
                    </button>
                  )}
                  {isConnected && !smartSolveVisible && practiceMode === "scramble" && (phase === "idle" || phase === "done") && (
                    <button className="practice-btn practice-btn-primary" onClick={beginScramble} disabled={smartSolveBusy || scrambleLoading}>
                      <span>
                        {scrambleLoading ? t("正在生成打乱…") : t(showKeyboardHints ? "开始打乱 · 按 SPACE" : "开始打乱")}
                      </span>
                    </button>
                  )}
                  {smartSolveVisible && (
                    <button className="practice-btn practice-btn-primary" onClick={cancelSmartSolve} aria-label={t("关闭智能求解")}>
                      <span>{t("取消")}</span>
                    </button>
                  )}
                  {phase === "scrambling" && (
                    <button className="practice-btn practice-btn-primary" onClick={cancelCurrentAttempt} aria-label={t("取消打乱")}>
                      <span>{t("取消")}</span>
                    </button>
                  )}
                  {practiceMode === "scramble" && phase === "inspect" && (
                    <button className="practice-btn practice-btn-primary" onClick={cancelCurrentAttempt}>
                      <span>{t(showKeyboardHints ? "取消本次复原 · 按 SPACE" : "取消本次复原")}</span>
                    </button>
                  )}
                  {phase === "solving" && (
                    <button className="practice-btn practice-btn-primary" onClick={cancelCurrentAttempt}>
                      <span>{t(showKeyboardHints ? "取消 · 按 SPACE" : "取消")}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="practice-mobile-actions">
              <PracticeSettingsButton onClick={() => setMobileDialog("settings")} expanded={mobileDialog === "settings"}
                disabled={!!dailyTest || isManualTimerFocused || phase === "solving"} />
            </div>

            {manualScrambleVisible && (
              <div className="stage-bottom-stack" inert={isManualTimerFocused || preparingDaily}>
                <PracticeScramblePanel
                  mode="manual"
                  moves={displayedScramble ?? []}
                  dailyProgress={dailyTest && !preparingDaily ? dailyTestProgress : null}
                  dailyTarget={DAILY_TEST_TARGET}
                  changeDisabled={scrambleLoading || manualTimerArmState !== "idle"}
                  onChange={refreshManualScramble}
                />
              </div>
            )}
          </div>
        </section>
      </main>

              {historyDialogOpen && (
                <ArchivePanelBoundary>
                  <SolveHistoryDialog
                    history={history}
                    total={stats.count}
                    onLoadMore={count => void expandHistory(archiveId, count)}
                    onClose={() => {
                      setHistoryDialogOpen(false);
                      void expandHistory(archiveId, 100);
                    }}
                    onDelete={deleteHistoryEntry}
                  />
                </ArchivePanelBoundary>
              )}
      {isSmallScreen && mobileDialog && (
        <PracticeMobileDialog title={t("练习设置")} kicker="SETTINGS" onClose={() => setMobileDialog(null)}>
          {settingsPanel}
        </PracticeMobileDialog>
      )}
      {dailyTestResult && (
        <DailyTestResultDialog
          entry={dailyTestResult}
          onRetry={canStartDailyTestSession ? () => startDailyLevelTest(dailyTestResult.localDate, dailyTestResult.id) : undefined}
          onClose={() => setDailyTestResult(null)}
        />
      )}
      {isSmallScreen && dailySolveDetails && (
        <PracticeMobileDialog title={`${t("单次成绩")} #${dailySolveDetails.index + 1}`} onClose={() => setDailySolveDetails(null)}>
          <div className="stats-cfop-floating-tip daily-solve-details">
            <SolveRecordDetails entry={dailySolveDetails.entry} />
          </div>
        </PracticeMobileDialog>
      )}
      <AppFooter />
    </div>
  );
}
