"use client";
import { useCubeConnection,type CubeMoveSignal } from "@/components/connection/cube-connection-provider";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { FormulaCubeImage,FormulaTopViewImage } from "@/components/cube/formula-cube-image";
import { TurnSpeed } from "@/components/cube/turn-speed";
import { FormulaPanel, FormulaSteps } from "@/components/formulas/formula-panel";
import { FormulaPracticeStats } from "@/components/formulas/formula-practice-stats";
import { PracticeMobilePanels } from "@/components/practice/practice-mobile-panels";
import { useLanguage } from "@/components/i18n/language-provider";
import { useNotification } from "@/components/notifications/notification-provider";
import { AlgorithmStepToken } from "@/components/ui/algorithm-step-token";
import { LiveTime } from "@/components/ui/live-time";
import { createSnapshotStore } from "@/lib/browser/snapshot-store";
import { FormulaKeypad } from "@/components/ui/formula-keypad";
import { isFormulaTextEntryTarget } from "@/lib/browser/keyboard-shortcuts";
import { advanceFormulaRotationSteps,appendNormalizedMoveLogMove,createMoveCoordinateState,expandMoveNotation,hintMoveForDoubleTurnProgress,invertMoveNotation,isRotationMoveNotation,movePartiallyMatchesExpectedDoubleTurn,normalizeMoveCoordinate,parseAlgorithm,parseMoveNotation,planFormulaMoveAnimation,updateMoveCoordinateStateAfterMatch,updateMoveCoordinateStateAfterMove,type MoveCoordinateState,} from "@/lib/cube/algorithms";
import { getFaceHexColors } from "@/lib/cube/cube-appearance";
import { CUBE_CAMERA_PRESETS, matchesDisplayState, type CubeCameraPreset } from "@/lib/cube/cube-camera-presets";
import { mountSmartCube,type SmartCubeApi } from "@/lib/cube/smart-cube";
import { formulaPracticeStatsKey,getTodayPracticeCount,usesTopViewFormulaImage,type FormulaStats,type FormulaVariantItem,} from "@/lib/formulas/formula-case-model";
import type { FormulaLearningStatus as LearningStatus } from "@/lib/formulas/formula-learning-status";
import { readFocusModeEnabled,saveFocusModeEnabled,saveFormulaCompletion } from "@/lib/formulas/formula-preferences";
import { normalizeFormulaRotationOffset,rotateAlgorithmByYOffset,rotateFaceletsByYOffset,type FormulaRotationOffset,} from "@/lib/formulas/formula-rotation";
import type { AverageTimeSettings } from "@/lib/records/average-time";
import { fmtShort, fmtTime } from "@/lib/utils/format";
import { FormulaPracticeClock } from "@/lib/formulas/formula-practice-clock";
import Image from "next/image";
import { Hand } from "lucide-react";
import { FingertrickStage } from "@/components/formulas/fingertrick-stage";
import { useEffect,useEffectEvent,useMemo,useRef,useState,useSyncExternalStore,type ReactElement,type ReactNode } from "react";

const SMALL_FORMULA_QUERY = "(width <= 700px)";

const isSmallFormulaLayout = () => window.matchMedia(SMALL_FORMULA_QUERY).matches;

const serverSmallFormulaLayout = () => false;

const subscribeSmallFormulaLayout = (onChange: () => void) => {
  const query = window.matchMedia(SMALL_FORMULA_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

const EMPTY_STATS: FormulaStats = { count: 0, times: [] };

type PracticeStatus = "pending" | "partial" | "correct" | "wrong";

const FORMULA_PLAY_START_DELAY_MS = 0;

const FORMULA_PLAY_STEP_INTERVAL_MS = 1000;

const FORMULA_PLAY_MOVE_DURATION_MS = 600;

const FORMULA_PLAY_FINISH_DELAY_MS = 2000;

function fmtLiveSeconds(ms: number) {
  if (!Number.isFinite(ms)) return "—";
  return fmtTime(ms).replace(/^0/, "");
}

function freshPracticeStatus(length: number) {
  return Array.from({ length }, () => "pending" as PracticeStatus);
}

function FormulaIconButton({ label, shortcut, pressed, onClick, children }: {
  label: string;
  shortcut: string;
  pressed?: boolean;
  onClick(): void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="ui-setting-action formula-icon-button"
      aria-label={label}
      aria-keyshortcuts={shortcut}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </button>
  );
}

const rotationArrow = <path d="M20 10a8 8 0 1 1-8-6h3m-3-3 3 3-3 3" />;

export function FormulaStage({
  active,
  compactLayout,
  fingerMode,
  onFingerModeChange,
  methods,
  onMethodChange,
  favorite,
  onToggleFavorite,
  shouldSolveToReset,
  stats,
  onStatsChange,
  learningStatus,
  onLearningStatusChange,
  averageSettings,
  formulaPickerOpen,
  onChooseFormula,
}: {
  active: FormulaVariantItem;
  compactLayout: boolean;
  fingerMode: boolean;
  onFingerModeChange(enabled: boolean): void;
  methods: FormulaVariantItem[];
  onMethodChange(method: FormulaVariantItem): void;
  favorite: boolean;
  onToggleFavorite(): void;
  shouldSolveToReset: boolean;
  stats: Record<string, FormulaStats>;
  onStatsChange(id: string, stats: FormulaStats): void;
  learningStatus: LearningStatus;
  onLearningStatusChange(status: LearningStatus): void;
  averageSettings: AverageTimeSettings;
  formulaPickerOpen: boolean;
  onChooseFormula(): void;
}) {
  const { t } = useLanguage();
  const { notify, dismiss } = useNotification();
  const smallScreen = useSyncExternalStore(subscribeSmallFormulaLayout, isSmallFormulaLayout, serverSmallFormulaLayout);
  const cubeMountRef = useRef<HTMLDivElement | null>(null);
  const algorithmScrollRef = useRef<HTMLDivElement | null>(null);
  const cubeApiRef = useRef<SmartCubeApi | null>(null);
  const playingRef = useRef(false);
  const playRunRef = useRef(0);
  const practiceActiveRef = useRef(false);
  const researchModeRef = useRef(false);
  const transparentDisplayRef = useRef(false);
  const [lowerLayerHidden, setLowerLayerHidden] = useState(readFocusModeEnabled);
  const lowerLayerHiddenRef = useRef(lowerLayerHidden);
  const inRoundRef = useRef(false);
  const practiceIndexRef = useRef(0);
  const practiceStatusRef = useRef<PracticeStatus[]>([]);
  const pendingPracticeMovesRef = useRef<string[]>([]);
  const pendingPracticeAnimatedCountRef = useRef(0);
  const pendingPracticeAnimatedPartialRef = useRef<string | null>(null);
  const researchMovesRef = useRef<string[]>([]);
  const moveCoordinateRef = useRef<MoveCoordinateState>(createMoveCoordinateState());
  const wrongWaitRef = useRef(false);
  const roundClockRef = useRef(new FormulaPracticeClock());
  const nextRoundTimerRef = useRef<number | null>(null);
  const practiceTimerRef = useRef<number | null>(null);
  const playTimerRefs = useRef<number[]>([]);
  const [rotationOffset, setRotationOffset] = useState<FormulaRotationOffset>(0);
  const canRotateF2lVariant = active.sourceCat === "f2l" && !fingerMode;
  const displayAlgo = useMemo(
    () => rotateAlgorithmByYOffset(active.algo, canRotateF2lVariant ? rotationOffset : 0),
    [active.algo, canRotateF2lVariant, rotationOffset],
  );
  const displayFacelets = useMemo(
    () => rotateFaceletsByYOffset(active.facelets, canRotateF2lVariant ? rotationOffset : 0),
    [active.facelets, canRotateF2lVariant, rotationOffset],
  );
  const displayStatsKey = useMemo(
    () => formulaPracticeStatsKey(active.key, active.sourceCat, canRotateF2lVariant ? rotationOffset : 0),
    [active.key, active.sourceCat, canRotateF2lVariant, rotationOffset],
  );
  const algoMoves = useMemo(() => parseAlgorithm(displayAlgo), [displayAlgo]);
  const setupMoves = useMemo(
    () => algoMoves.toReversed().map(invertMoveNotation),
    [algoMoves],
  );
  const [practiceActive, setPracticeActive] = useState(false);
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [practiceStatus, setPracticeStatus] = useState<PracticeStatus[]>(() => freshPracticeStatus(algoMoves.length));
  const [playbackStatus, setPlaybackStatus] = useState<PracticeStatus[]>(() => freshPracticeStatus(algoMoves.length));
  const practiceStats = stats[displayStatsKey] ?? EMPTY_STATS;
  const [practiceTime] = useState(() => createSnapshotStore(0));
  const setPracticeMs = practiceTime.setSnapshot;
  const [practiceTiming, setPracticeTiming] = useState(false);
  const [researchMode, setResearchMode] = useState(false);
  const [transparentDisplay, setTransparentDisplay] = useState(false);
  const [researchMoves, setResearchMoves] = useState<string[]>([]);
  const [playbackActive, setPlaybackActive] = useState(false);
  const [viewResetEnabled, setViewResetEnabled] = useState(false);

  useEffect(() => {
    if (!smallScreen || researchMode) return;
    const index = playbackActive
      ? playbackStatus.findIndex((status) => status !== "correct")
      : practiceActive ? practiceIndex : -1;
    if (index < 0) return;
    const container = algorithmScrollRef.current;
    const token = container?.querySelectorAll<HTMLElement>(".algo-tok").item(index);
    if (!container || !token) return;
    const bounds = container.getBoundingClientRect();
    const target = token.getBoundingClientRect();
    if (target.top >= bounds.top + 8 && target.bottom <= bounds.bottom - 8) return;
    container.scrollTo({
      top: container.scrollTop + target.top - bounds.top - (container.clientHeight - target.height) / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }, [smallScreen, researchMode, practiceActive, practiceIndex, playbackActive, playbackStatus]);

  const { connectionState, subscribeMove, subscribeFacelets } = useCubeConnection();
  const { orientation, faceColors, cubeStyle, renderMaxFps, backFaceProjectionEnabled, backFaceProjectionDistance } = useCubeAppearance();
  const formulaTopViewFaceColors = useMemo(() => getFaceHexColors(orientation, "cubing-js"), [orientation]);

  const connected = connectionState === "connected";
  const canUseFocusMode = active.sourceCat === "oll" || active.sourceCat === "pll";
  const canUseTransparentDisplay = active.sourceCat === "cross";
  const todayPracticeCount = getTodayPracticeCount(practiceStats);

  function setPracticeStatuses(next: PracticeStatus[]) {
    practiceStatusRef.current = next;
    setPracticeStatus(next);
  }

  function advancePastVirtualRotations(startIndex: number, statuses: PracticeStatus[], durationMs: number) {
    const advanced = advanceFormulaRotationSteps(algoMoves, startIndex, moveCoordinateRef.current);
    const nextStatuses = [...statuses];
    advanced.rotations.forEach((move, index) => {
      nextStatuses[startIndex + index] = "correct";
      cubeApiRef.current?.applyMoves(expandMoveNotation(move), durationMs);
    });
    moveCoordinateRef.current = advanced.coordinate;
    const nextIndex = advanced.nextIndex;
    return { nextIndex, statuses: nextStatuses };
  }

  function nextInteractiveMoveIndex(startIndex: number) {
    let nextIndex = startIndex;
    while (nextIndex < algoMoves.length && isRotationMoveNotation(algoMoves[nextIndex])) {
      nextIndex += 1;
    }
    return nextIndex;
  }

  function setPreviewStartState() {
    const cube = cubeApiRef.current;
    if (!cube) return;
    if (displayFacelets) {
      cube.setFormulaFacelets(displayFacelets);
      return;
    }
    cube.reset();
    if (!shouldSolveToReset) return;
    setupMoves.forEach((move) => {
      cube.applyMoves(expandMoveNotation(move), 0);
    });
  }

  function clearNextRoundTimer() {
    if (nextRoundTimerRef.current !== null) {
      window.clearTimeout(nextRoundTimerRef.current);
      nextRoundTimerRef.current = null;
    }
  }

  function clearPracticeTimer() {
    if (practiceTimerRef.current !== null) {
      window.clearInterval(practiceTimerRef.current);
      practiceTimerRef.current = null;
    }
    setPracticeTiming(false);
  }

  function notifyFormulaError(message: string | ReactElement) {
    notify("error", message, "formula-error");
  }

  function notifyFormulaSuccess(message: string | ReactElement) {
    notify("success", message, "formula-success");
  }

  function clearPlayTimers() {
    playTimerRefs.current.forEach((timer) => window.clearTimeout(timer));
    playTimerRefs.current = [];
  }

  function setResearchMoveLog(next: string[]) {
    researchMovesRef.current = next;
    setResearchMoves(next);
  }

  function appendResearchMove(move: string) {
    const normalizedMove = normalizeMoveCoordinate(move, moveCoordinateRef.current);
    const next = appendNormalizedMoveLogMove(
      researchMovesRef.current,
      move,
      moveCoordinateRef.current,
    );
    moveCoordinateRef.current = next.coordinateState;
    setResearchMoveLog(next.history);
    return normalizedMove;
  }

  function applyResearchMove(move: string) {
    const parsed = parseMoveNotation(move);
    if (!parsed) return;
    const normalizedMove = appendResearchMove(parsed.notation);
    cubeApiRef.current?.applyMoves(expandMoveNotation(normalizedMove), 180);
  }

  function deleteResearchMove() {
    const lastMove = researchMovesRef.current.at(-1);
    if (!lastMove) return;
    const remainingMoves = researchMovesRef.current.slice(0, -1);
    moveCoordinateRef.current = remainingMoves.reduce(
      (state, move) => updateMoveCoordinateStateAfterMove(state, move),
      createMoveCoordinateState(),
    );
    setResearchMoveLog(remainingMoves);
    cubeApiRef.current?.applyMoves(expandMoveNotation(invertMoveNotation(lastMove)), 180);
  }

  function clearResearchMoves() {
    if (researchMovesRef.current.length === 0) return;
    moveCoordinateRef.current = createMoveCoordinateState();
    setResearchMoveLog([]);
    setPreviewStartState();
    cubeApiRef.current?.setHintMove(null);
  }

  function resetPracticeFlow(resetMs = true) {
    clearNextRoundTimer();
    clearPracticeTimer();
    dismiss("formula-error");
    wrongWaitRef.current = false;
    pendingPracticeMovesRef.current = [];
    pendingPracticeAnimatedCountRef.current = 0;
    pendingPracticeAnimatedPartialRef.current = null;
    moveCoordinateRef.current = createMoveCoordinateState();
    practiceIndexRef.current = 0;
    inRoundRef.current = false;
    roundClockRef.current.reset();
    if (resetMs) {
      setPracticeMs(0);
    }
  }

  function getCurrentPracticeHintMove() {
    if (!practiceActiveRef.current) return null;
    const index = wrongWaitRef.current ? nextInteractiveMoveIndex(0) : practiceIndexRef.current;
    const expected = algoMoves[index];
    return expected ? hintMoveForDoubleTurnProgress(pendingPracticeMovesRef.current, expected) : null;
  }

  function stopPlayback() {
    playRunRef.current += 1;
    playingRef.current = false;
    setPlaybackActive(false);
    setPlaybackStatus(freshPracticeStatus(algoMoves.length));
    clearPlayTimers();
    cubeApiRef.current?.setHintMove(researchModeRef.current ? null : getCurrentPracticeHintMove());
  }

  function prepareRound(resetMs = true) {
    resetPracticeFlow(resetMs);
    setPreviewStartState();
    const freshStatus = freshPracticeStatus(algoMoves.length);
    const advanced = advancePastVirtualRotations(0, freshStatus, 0);
    practiceIndexRef.current = advanced.nextIndex;
    setPracticeIndex(advanced.nextIndex);
    setPracticeStatuses(advanced.statuses);
  }

  function beginPractice() {
    if (researchModeRef.current) exitResearchMode();
    if (playingRef.current) stopPlayback();
    practiceActiveRef.current = true;
    setPracticeActive(true);
    prepareRound();
  }

  function startRound() {
    // A quick retry can arrive before the next preview has been prepared.
    if (wrongWaitRef.current || nextRoundTimerRef.current !== null) prepareRound();
    else setPracticeMs(0);
    inRoundRef.current = true;
    practiceTimerRef.current = window.setInterval(() => {
      setPracticeMs(roundClockRef.current.displayElapsed(performance.now()));
    }, 33);
    setPracticeTiming(true);
  }

  function resetPractice() {
    resetPracticeFlow();
    dismiss("formula-success");
    practiceActiveRef.current = false;
    setPracticeActive(false);
    setPracticeIndex(0);
    setPracticeStatuses(freshPracticeStatus(algoMoves.length));
    cubeApiRef.current?.setHintMove(null);
  }

  function endPractice() {
    resetPractice();
    setPreviewStartState();
  }

  function togglePractice() {
    if (practiceActiveRef.current) endPractice();
    else if (connected) beginPractice();
  }

  function toggleFingering() {
    if (!fingerMode) {
      stopPlayback();
      if (practiceActiveRef.current) resetPractice();
      notify("warning", t("指法数据还在校对中，部分动作可能有误，请见谅"), "formula-fingertricks");
    }
    onFingerModeChange(!fingerMode);
  }

  function resetDisplayOrientation() {
    cubeApiRef.current?.resetDisplayOrientation();
    setViewResetEnabled(false);
  }

  function setLowerLayerHiddenState(hidden: boolean) {
    lowerLayerHiddenRef.current = hidden;
    setLowerLayerHidden(hidden);
    saveFocusModeEnabled(hidden);
    cubeApiRef.current?.setLowerLayerDimmed(canUseFocusMode && hidden);
  }

  function toggleLowerLayerHidden() {
    if (!canUseFocusMode) return;
    setLowerLayerHiddenState(!lowerLayerHiddenRef.current);
  }

  function toggleTransparentDisplay() {
    if (!canUseTransparentDisplay) return;
    const nextEnabled = !transparentDisplayRef.current;
    transparentDisplayRef.current = nextEnabled;
    setTransparentDisplay(nextEnabled);
    cubeApiRef.current?.setTransparentFormulaFacelets(nextEnabled);
  }

  function enterResearchMode() {
    stopPlayback();
    resetPracticeFlow();
    practiceActiveRef.current = false;
    setPracticeActive(false);
    setPracticeIndex(0);
    setPracticeStatuses(freshPracticeStatus(algoMoves.length));
    setResearchMoveLog([]);
    researchModeRef.current = true;
    setResearchMode(true);
    cubeApiRef.current?.setHintMove(null);
    setPreviewStartState();
  }

  function exitResearchMode() {
    researchModeRef.current = false;
    setResearchMode(false);
    setResearchMoveLog([]);
    resetPracticeFlow();
    practiceActiveRef.current = false;
    setPracticeActive(false);
    setPracticeIndex(0);
    setPracticeStatuses(freshPracticeStatus(algoMoves.length));
    cubeApiRef.current?.setHintMove(null);
    setPreviewStartState();
  }

  function toggleResearchMode() {
    if (researchModeRef.current) {
      exitResearchMode();
      return;
    }
    enterResearchMode();
  }

  function changeFormulaRotation(delta: -1 | 1) {
    if (!canRotateF2lVariant || researchModeRef.current) return;
    const nextOffset = normalizeFormulaRotationOffset(rotationOffset + delta);
    stopPlayback();
    resetPractice();
    dismiss("formula-success");
    setRotationOffset(nextOffset);
  }

  function rotateFormulaClockwise() {
    changeFormulaRotation(-1);
  }

  function rotateFormulaCounterClockwise() {
    changeFormulaRotation(1);
  }

  const stopPlaybackEffect = useEffectEvent(stopPlayback);
  const setPreviewStartStateEffect = useEffectEvent(setPreviewStartState);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if (key !== "q" && key !== "p" && key !== "r" && key !== "h" && key !== "t" && event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (isFormulaTextEntryTarget(event.target)) return;
      if (fingerMode && key !== "h") return;
      if (key === "h" && !canUseFocusMode) return;
      if (key === "t" && !canUseTransparentDisplay) return;
      if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && (!canRotateF2lVariant || researchModeRef.current)) return;

      event.preventDefault();
      if (event.key === "ArrowLeft") {
        rotateFormulaClockwise();
        return;
      }
      if (event.key === "ArrowRight") {
        rotateFormulaCounterClockwise();
        return;
      }
      if (key === "h") {
        toggleLowerLayerHidden();
        return;
      }
      if (key === "t") {
        toggleTransparentDisplay();
        return;
      }
      if (key === "q") {
        toggleResearchMode();
        return;
      }
      if (key === "p") {
        togglePlayback();
        return;
      }
      resetDisplayOrientation();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const getInitialProjectionDistance = useEffectEvent(() => backFaceProjectionDistance);

  useEffect(() => {
    if (fingerMode) return;
    if (!cubeMountRef.current) return;
    setViewResetEnabled(false);
    const { displayState, distanceRange, sceneOffset }: CubeCameraPreset = compactLayout ? CUBE_CAMERA_PRESETS.practice : CUBE_CAMERA_PRESETS.formulas;
    const api = mountSmartCube(cubeMountRef.current, {
      cubeStyle,
      faceColors,
      orientation,
      maxFps: renderMaxFps,
      compactGestureRegion: true,
      fitToViewport: true,
      transparentFormulaFacelets: transparentDisplayRef.current,
      showBackFaceProjection: backFaceProjectionEnabled,
      backFaceProjectionDistance: getInitialProjectionDistance(),
      defaultDisplayState: displayState,
      cameraDistanceRange: distanceRange,
      sceneOffset,
      onDisplayOrientationChange: () => {
        setViewResetEnabled(!matchesDisplayState(api.getDisplayState(), displayState));
      },
    });
    cubeApiRef.current = api;
    if (!researchModeRef.current) setPreviewStartStateEffect();
    api.setLowerLayerDimmed(canUseFocusMode && lowerLayerHiddenRef.current);
    if (practiceActiveRef.current) {
      const inWrongWait = wrongWaitRef.current;
      const idx = practiceIndexRef.current;
      const expected = inWrongWait ? algoMoves[0] : algoMoves[idx];
      const hintMove = expected ? hintMoveForDoubleTurnProgress(pendingPracticeMovesRef.current, expected) : null;
      api.setHintMove(hintMove);
    }
    return () => {
      stopPlaybackEffect();
      clearNextRoundTimer();
      clearPracticeTimer();
      api.dispose();
      if (cubeApiRef.current === api) cubeApiRef.current = null;
    };
  }, [fingerMode, cubeStyle, algoMoves, backFaceProjectionEnabled, canUseFocusMode, compactLayout, displayFacelets, faceColors, orientation, renderMaxFps, setupMoves, shouldSolveToReset]);

  useEffect(() => {
    cubeApiRef.current?.setBackFaceProjectionDistance(backFaceProjectionDistance);
  }, [backFaceProjectionDistance]);

  useEffect(() => {
    cubeApiRef.current?.setLowerLayerDimmed(canUseFocusMode && lowerLayerHiddenRef.current);
  }, [canUseFocusMode]);

  useEffect(() => {
    practiceActiveRef.current = practiceActive;
  }, [practiceActive]);

  useEffect(() => {
    practiceIndexRef.current = practiceIndex;
  }, [practiceIndex]);

  function animatePracticeMoves(moves: string[]) {
    moves.forEach((move) => {
      cubeApiRef.current?.applyMoves(expandMoveNotation(move), 180);
    });
  }

  function handlePracticeMove(move: string, signal: CubeMoveSignal) {
    const parsed = parseMoveNotation(move);
    if (!parsed) return;

    if (researchModeRef.current) {
      const normalizedMove = appendResearchMove(parsed.notation);
      cubeApiRef.current?.applyMoves(expandMoveNotation(normalizedMove), 180);
      return;
    }

    if (!practiceActiveRef.current) beginPractice();
    if (!inRoundRef.current) startRound();

    const normalizedMove = normalizeMoveCoordinate(parsed.notation, moveCoordinateRef.current);

    if (!inRoundRef.current) return;
    roundClockRef.current.record(signal, performance.now());

    const currentIndex = practiceIndexRef.current;
    const expected = algoMoves[currentIndex];
    if (!expected) return;
    pendingPracticeMovesRef.current = [...pendingPracticeMovesRef.current, normalizedMove];

    const animation = planFormulaMoveAnimation(pendingPracticeMovesRef.current, expected, {
      animatedCount: pendingPracticeAnimatedCountRef.current,
      animatedPartialMove: pendingPracticeAnimatedPartialRef.current,
    });
    animatePracticeMoves(animation.moves);
    pendingPracticeAnimatedCountRef.current = animation.animatedCount;
    pendingPracticeAnimatedPartialRef.current = animation.animatedPartialMove;

    if (animation.match === "matched") {
      moveCoordinateRef.current = updateMoveCoordinateStateAfterMatch(
        moveCoordinateRef.current,
        pendingPracticeMovesRef.current,
        expected,
      );
      pendingPracticeMovesRef.current = [];
      pendingPracticeAnimatedPartialRef.current = null;
      const markedStatus = [...(practiceStatusRef.current.length ? practiceStatusRef.current : practiceStatus)];
      markedStatus[currentIndex] = "correct";
      const advanced = advancePastVirtualRotations(currentIndex + 1, markedStatus, 180);
      practiceIndexRef.current = advanced.nextIndex;
      setPracticeIndex(advanced.nextIndex);
      setPracticeStatuses(advanced.statuses);
      if (advanced.nextIndex >= algoMoves.length) {
        const elapsed = roundClockRef.current.finish();
        clearPracticeTimer();
        inRoundRef.current = false;
        setPracticeMs(elapsed ?? roundClockRef.current.displayElapsed(performance.now()));
        if (elapsed !== null) {
          const { previousBest, ...newStats } = saveFormulaCompletion(displayStatsKey, elapsed);
          onStatsChange(displayStatsKey, newStats);
          if (typeof previousBest === "number" && elapsed < previousBest) {
            notifyFormulaSuccess(<><span className="metric-value">{fmtShort(elapsed)}</span>{t(" 打破最佳成绩！")}</>);
          }
        } else {
          notify("warning", t("本次计时数据异常，成绩未保存，请重新练习"), "formula-timing");
        }
        nextRoundTimerRef.current = window.setTimeout(() => {
          nextRoundTimerRef.current = null;
          if (practiceActiveRef.current) prepareRound(false);
        }, 900);
      }
    } else if (animation.match === "partial") {
      const partialStatus = [...(practiceStatusRef.current.length ? practiceStatusRef.current : practiceStatus)];
      const hasCompletedFirstHalf = movePartiallyMatchesExpectedDoubleTurn(
        pendingPracticeMovesRef.current,
        expected,
      );
      // While a double turn can still match, never regress its token from half-complete to pending.
      // The first face event of the second emulated slice turn may precede its recovered pair.
      partialStatus[currentIndex] = hasCompletedFirstHalf || partialStatus[currentIndex] === "partial"
        ? "partial"
        : "pending";
      setPracticeStatuses(partialStatus);
      return;
    } else {
      const detected = pendingPracticeMovesRef.current.join(" ") || normalizedMove;
      pendingPracticeMovesRef.current = [];
      pendingPracticeAnimatedCountRef.current = 0;
      pendingPracticeAnimatedPartialRef.current = null;
      moveCoordinateRef.current = createMoveCoordinateState();
      const wrongStatus = [...(practiceStatusRef.current.length ? practiceStatusRef.current : practiceStatus)];
      wrongStatus[currentIndex] = "wrong";
      setPracticeStatuses(wrongStatus);
      wrongWaitRef.current = true;
      inRoundRef.current = false;
      clearPracticeTimer();
      setPracticeMs(0);
      setPreviewStartState();
      cubeApiRef.current?.setHintMove(algoMoves[nextInteractiveMoveIndex(0)] ?? null);
      notifyFormulaError(<>
        {t("转动错误，检测到")}<span className="formula-notation">{detected}</span>
        {t("，应该为")}<span className="formula-notation">{expected}</span>{t("，请重新开始")}
      </>);
    }
  }

  const resetDisconnectedPractice = useEffectEvent(() => {
    if (practiceActiveRef.current) endPractice();
  });
  useEffect(() => {
    if (!connected) resetDisconnectedPractice();
  }, [connected]);

  const handlePracticeMoveEffect = useEffectEvent(handlePracticeMove);

  async function copyResearchMoves() {
    if (researchMovesRef.current.length === 0) return;
    try {
      await navigator.clipboard.writeText(researchMovesRef.current.join(" "));
      notifyFormulaSuccess(t("研究记录已复制"));
    } catch {
      notifyFormulaError(t("复制失败，请重试"));
    }
  }

  useEffect(() => fingerMode ? undefined : subscribeMove(handlePracticeMoveEffect), [fingerMode, subscribeMove]);
  useEffect(() => subscribeFacelets((_, signal) => {
    if (inRoundRef.current && (signal.incomplete || signal.stateReset)) roundClockRef.current.invalidate();
  }), [subscribeFacelets]);

  useEffect(() => {
    const cube = cubeApiRef.current;
    if (!cube) return;
    if (researchMode || !practiceActive) {
      cube.setHintMove(null);
      return;
    }
    const inWrongWait = practiceStatus.some((status) => status === "wrong");
    const expected = inWrongWait ? algoMoves[0] : algoMoves[practiceIndex];
    cube.setHintMove(expected ? hintMoveForDoubleTurnProgress(pendingPracticeMovesRef.current, expected) : null);
  }, [researchMode, practiceActive, practiceIndex, practiceStatus, algoMoves]);

  function togglePlayback() {
    if (!cubeApiRef.current) return;
    if (playingRef.current) {
      stopPlayback();
      setPreviewStartState();
      return;
    }
    if (researchModeRef.current) exitResearchMode();
    if (practiceActiveRef.current) resetPractice();
    clearPlayTimers();
    playingRef.current = true;
    setPlaybackActive(true);
    setPlaybackStatus(freshPracticeStatus(algoMoves.length));
    const playRun = playRunRef.current + 1;
    playRunRef.current = playRun;
    setPreviewStartState();
    algoMoves.forEach((move, index) => {
      const timer = window.setTimeout(() => {
        if (playRunRef.current !== playRun) return;
        cubeApiRef.current?.setHintMove(move);
        cubeApiRef.current?.applyMoves(expandMoveNotation(move), FORMULA_PLAY_MOVE_DURATION_MS);
        setPlaybackStatus((prev) => {
          const next = prev.length === algoMoves.length ? [...prev] : freshPracticeStatus(algoMoves.length);
          next[index] = "correct";
          return next;
        });
        if (index === algoMoves.length - 1) {
          const resetTimer = window.setTimeout(() => {
            if (playRunRef.current !== playRun) return;
            stopPlayback();
            if (shouldSolveToReset) setPreviewStartState();
          }, FORMULA_PLAY_FINISH_DELAY_MS);
          playTimerRefs.current.push(resetTimer);
        }
      }, FORMULA_PLAY_START_DELAY_MS + index * FORMULA_PLAY_STEP_INTERVAL_MS);
      playTimerRefs.current.push(timer);
    });
  }

  const chooseFormulaButton = compactLayout && (
    <button
      type="button"
      className="ghost-link fm-mobile-choose"
      aria-haspopup="dialog"
      aria-controls="fm-mobile-library"
      aria-expanded={formulaPickerOpen}
      onClick={onChooseFormula}
    >{t("切换公式")}</button>
  );

  function formulaPanel(fingerIndex?: number, onPlayStep?: (index: number) => void) {
    return (
      <FormulaPanel active={active} methods={methods} onMethodChange={onMethodChange}
        rotationOffset={fingerMode ? 0 : rotationOffset} learningStatus={learningStatus} onLearningStatusChange={onLearningStatusChange}
        favorite={favorite} onToggleFavorite={onToggleFavorite}
        image={
          usesTopViewFormulaImage(active.sourceCat) && displayFacelets ? (
            <FormulaTopViewImage
              facelets={displayFacelets}
              faceColors={formulaTopViewFaceColors}
              arrows={active.caseArrows}
            />
          ) : active.caseImage ? (
            <Image src={active.caseImage} alt="" width={96} height={96} />
          ) : displayFacelets ? (
            <FormulaCubeImage
              facelets={displayFacelets}
              faceColors={faceColors}
            />
          ) : (
            <span>{t(active.triggerGroup ?? active.caseName)}</span>
          )
        }
      >
        {researchMode ? (
          <div className="algo-display" aria-label={t("研究模式转动记录")}>
            {researchMoves.length > 0 ? (
              <div className="algo-row">
                {researchMoves.map((move, index) => (
                  <AlgorithmStepToken
                    key={`${move}-${index}`}
                    move={move}
                    index={index}
                  />
                ))}
              </div>
            ) : (
              <div className="formula-research-empty">{t("转动魔方开始记录")}</div>
            )}
          </div>
        ) : (
          <FormulaSteps algo={displayAlgo} scrollRef={algorithmScrollRef} showTriggers={active.sourceCat !== "triggers"}
            onPlayStep={onPlayStep} status={playbackActive ? playbackStatus : practiceStatus}
            activeIndex={fingerIndex ?? (!playbackActive && practiceActive ? practiceIndex : undefined)} />
        )}
        {researchMode && (
          <button type="button" className="ui-setting-action ui-setting-action-primary" onClick={() => void copyResearchMoves()} disabled={researchMoves.length === 0}>{t("复制记录")}</button>
        )}
      </FormulaPanel>
    );
  }
  function viewResetButton(onClick: () => void) {
    return (
      <FormulaIconButton label={t("视角归位")} shortcut="R" onClick={onClick}>
        <path d="M21 6a10 10 0 1 0 0 12M21 2.5V6h-3.5" />
        <path d="m12 6.5 5 2.75v5.5l-5 2.75-5-2.75v-5.5zM7 9.25 12 12l5-2.75M12 12v5.5" strokeWidth="1.5" />
      </FormulaIconButton>
    );
  }

  const focusButton = canUseFocusMode && (
    <FormulaIconButton label={t("专注模式")} shortcut="H" pressed={lowerLayerHidden} onClick={toggleLowerLayerHidden}>
      <path d="M3 8V4a1 1 0 0 1 1-1h4m8 0h4a1 1 0 0 1 1 1v4m0 8v4a1 1 0 0 1-1 1h-4m-8 0H4a1 1 0 0 1-1-1v-4" strokeWidth="2.3" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </FormulaIconButton>
  );
  const topControls = <>
    {chooseFormulaButton}
    {!researchMode && (
      <label className="ui-setting-row ui-toggle-row finger-switch">
        <Hand size={18} aria-hidden />
        {t("指法")}
        <span className="formula-hero-tag finger-beta">{t("测试")}</span>
        <input type="checkbox" role="switch" className="ui-setting-switch" checked={fingerMode}
          disabled={connectionState === "connecting"} onChange={toggleFingering} />
      </label>
    )}
  </>;

  if (fingerMode) {
    return <FingertrickStage active={active} moves={algoMoves} focus={canUseFocusMode && lowerLayerHidden}
      smallScreen={smallScreen} topControls={topControls} viewResetButton={viewResetButton}
      focusButton={focusButton} formulaPanel={formulaPanel} />;
  }

  const practiceButton = connected && (
    <button
      className="practice-btn practice-btn-primary"
      onClick={togglePractice}
      type="button"
    >
      {t(practiceActive ? "结束练习" : "开始练习")}
    </button>
  );

  const secondaryPanel = (
        <div className={`fm-side-bottom practice-card ui-info-panel${researchMode ? "" : " fm-side-bottom-stats"}`}>
          {researchMode ? (
            <div className="formula-keypad-section">
              <div className="formula-stats-head">
                <div className="practice-title-line">
                  <div className="practice-card-title">{t("公式键盘")}</div>
                  <span className="practice-kicker" aria-hidden="true">KEYPAD</span>
                </div>
              </div>
              <FormulaKeypad
                ariaLabel={t("研究模式公式键盘")}
                hasMoves={researchMoves.length > 0}
                onMove={applyResearchMove}
                onDelete={deleteResearchMove}
                onClear={clearResearchMoves}
                deleteLabel={t("删除")}
                clearLabel={t("清空")}
                moveLabel={t("转动")}
              />
            </div>
          ) : (
            <div className="formula-stats-section">
              <FormulaPracticeStats
                key={displayStatsKey}
                times={practiceStats.times}
                count={practiceStats.count}
                moves={algoMoves.length}
                bestMs={practiceStats.bestMs}
                averageSettings={averageSettings}
                todayPracticeCount={todayPracticeCount}
                compact={smallScreen}
                t={t}
              />
            </div>
          )}

        </div>
  );

  return (
    <>
      <div className={connected ? "fm-stage" : "fm-stage is-preview"}>
        {topControls}
        <div className="cube-mount" ref={cubeMountRef}></div>
        <div className="stage-timer-stack formula-stage-timer-stack">
          {connected && !researchMode && (
            <div className={`timer practice-timer${practiceTiming ? " timer-solving" : ""}`} aria-label={t("实时计时")}>
              <LiveTime store={practiceTime} format={fmtLiveSeconds} />
              <TurnSpeed />
            </div>
          )}
          <div className="timer-controls formula-timer-controls" role="group" aria-label={t("公式显示控制")}>
            <div className="formula-playback-controls">
              {viewResetEnabled && viewResetButton(resetDisplayOrientation)}
              <FormulaIconButton label={t(playbackActive ? "停止播放" : "播放公式")} shortcut="P" onClick={togglePlayback}>
                {playbackActive
                  ? <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none" />
                  : <path d="M6 5a1.5 1.5 0 0 1 2.25-1.3l12 7a1.5 1.5 0 0 1 0 2.6l-12 7A1.5 1.5 0 0 1 6 19Z" fill="currentColor" stroke="none" />}
              </FormulaIconButton>
            </div>
            {practiceButton}
            <div className="formula-display-controls">
              {canUseTransparentDisplay && (
                <FormulaIconButton label={t("透明显示")} shortcut="T" pressed={transparentDisplay} onClick={toggleTransparentDisplay}>
                  <path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10" />
                </FormulaIconButton>
              )}
              {canRotateF2lVariant && !researchMode && (
                <div className="formula-rotation-controls">
                  <FormulaIconButton label={t("顺时针旋转")} shortcut="ArrowLeft" onClick={rotateFormulaClockwise}>
                    {rotationArrow}
                  </FormulaIconButton>
                  <FormulaIconButton label={t("逆时针旋转")} shortcut="ArrowRight" onClick={rotateFormulaCounterClockwise}>
                    <g transform="translate(24 0) scale(-1 1)">{rotationArrow}</g>
                  </FormulaIconButton>
                </div>
              )}
              {focusButton}
              <FormulaIconButton label={t("研究模式")} shortcut="Q" pressed={researchMode} onClick={toggleResearchMode}>
                <path d="M8 2h8M10 2v7L3 19a2 2 0 0 0 1.7 3h14.6a2 2 0 0 0 1.7-3L14 9V2" />
                <path d="M6 15c4-2.5 8 2.5 12 0" />
              </FormulaIconButton>
            </div>
          </div>
        </div>
      </div>
      <div className={`fm-side${researchMode ? " is-research" : ""}`}>
        {smallScreen ? (
          <PracticeMobilePanels key={researchMode ? "research" : "practice"} panels={[formulaPanel(), secondaryPanel]} />
        ) : (
          <>
            {formulaPanel()}
            {secondaryPanel}
          </>
        )}
      </div>
    </>
  );
}
