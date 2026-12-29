"use client";
import { LiveTime } from "@/components/ui/live-time";
import { createSnapshotStore } from "@/lib/browser/snapshot-store";
import { useCubeConnection, type CubeMoveSignal } from "@/components/connection/cube-connection-provider";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { TurnSpeed } from "@/components/cube/turn-speed";
import { useLanguage } from "@/components/i18n/language-provider";
import { useGyroPowerNotice } from "@/components/notifications/gyro-power-notice";
import { useNotification } from "@/components/notifications/notification-provider";
import { useInspectionAudio } from "@/components/practice/use-inspection-audio";
import { PracticeMobileDialog,PracticeMobilePanels,PracticeSettingsButton } from "@/components/practice/practice-mobile-panels";
import { useActiveArchiveId } from "@/components/records/use-active-archive-id";
import { LocalDataPage } from "@/components/shell/app-shell";
import { FormulaLibraryDialog } from "@/components/trainer/formula-library-dialog";
import { TrainerCatalogPanel,TrainerHintPanel,TrainerRecognitionPanel,TrainerScorePanel,TrainerSettingsPanel } from "@/components/trainer/trainer-panels";
import { TrainerRecognitionHistory } from "@/components/trainer/trainer-recognition-history";
import { FORMULAS } from "@/lib/formulas/formulas-data";
import { readTrainerHintMethods,saveTrainerHintMethods } from "@/lib/training/trainer-preferences";
import type { CfopTrainerScenario } from "@/lib/training/cfop-trainer";
import { type AlgorithmStepStatus } from "@/components/ui/algorithm-step-token";
import { isTextEntryTarget, useKeyboardHints } from "@/lib/browser/keyboard-shortcuts";
import { CubePracticeClock } from "@/lib/connection/cube-practice-clock";
import { advanceFormulaRotationSteps,compressMoveSequence,createMoveCoordinateState,expandMoveNotation,flushFormulaMoveAnimation,groupAlgorithmMoves,hintMoveForDoubleTurnProgress,moveCanStillMatchExpected,movePartiallyMatchesExpectedDoubleTurn,movesMatchExpected,normalizeMoveCoordinate,parseAlgorithm,parseMoveNotation,planFormulaMoveAnimation,updateMoveCoordinateStateAfterMatch,updateMoveCoordinateStateAfterMove,type FormulaMoveAnimationState,type MoveCoordinateState,} from "@/lib/cube/algorithms";
import { displayFaceletsToHardwareFacelets,loadPracticeGyroDisabled,savePracticeGyroDisabled } from "@/lib/cube/cube-appearance";
import { CUBE_CAMERA_PRESETS, matchesDisplayState } from "@/lib/cube/cube-camera-presets";
import { CubeIdleFaceletsSync } from "@/lib/cube/cube-idle-facelets-sync";
import { getInitialCubeVisualState } from "@/lib/cube/cube-visual-state";
import { applyMoveToFacelets,applyMoveToFormulaFacelets,applyMovesToFormulaFacelets } from "@/lib/cube/facelets-pattern";
import { appendUndoStackMoves,buildUndoStack,getRemainingUndoStack,normalizeMove,splitInvalidPendingMoves,} from "@/lib/cube/move-sequence";
import { PendingMoveQueue } from "@/lib/cube/pending-move-queue";
import { mountSmartCube,type CubeDisplayState,type CubeQuaternion,type SmartCubeApi } from "@/lib/cube/smart-cube";
import { getArchiveScopedStorageKey } from "@/lib/records/solve-history";
import { TurnCounter,calculateTps,formatTps } from "@/lib/records/tps";
import { F2L_FOCUS_SOLVED_FACELETS,SOLVED_FACELETS,canUseFocusModeForPhase,createFormulaTrainerScenario,focusSolvedFaceletsForPhase,phaseComplete,type CfopTrainerPhase } from "@/lib/training/cfop-trainer";
import { TRAINER_F2L_EDGE_ONLY_KEY,TRAINER_FORMULA_HINT_KEY,TRAINER_RECOGNITION_HINT_KEY,TRAINER_RECOGNITION_SLICES_KEY,TRAINER_RECOGNITION_WIDE_KEY,TRAINER_ROTATION_ARROW_KEY,isFormulaTrainerPhase,normalizeTrainerSessionRounds,readF2lFocusModeEnabled,readStoredFormulaCases,readStoredTrainerBoolean,readStoredTrainerPhase,readStoredTrainerRotationVariants,readStoredTrainerSessionRounds,saveF2lFocusModeEnabled,saveStoredTrainerBoolean,saveStoredTrainerPhase,saveStoredTrainerSessionRounds,trainerLibraryKey,trainerRotationVariantsKey,} from "@/lib/training/trainer-preferences";
import {
  createTurnRecognitionSequence, summarizeTrainerSession, type FormulaHintStepStatus,
  type TrainerRoundResult, type TrainerSpecialty, type TrainerState,
} from "@/lib/training/trainer-session-model";
import { appendTurnRecognitionResult, deleteTurnRecognitionResult, loadTurnRecognitionHistory, TURN_RECOGNITION_HISTORY_KEY } from "@/lib/training/turn-recognition-history";
import { fmtShort, fmtTime } from "@/lib/utils/format";
import { useCallback,useEffect,useEffectEvent,useMemo,useRef,useState } from "react";

const TRAINER_MOVE_ANIMATION_MS = 100;

const TRAINER_CUBE_CAMERA_PRESET = CUBE_CAMERA_PRESETS.trainer;

function isDefaultDisplayState(state: CubeDisplayState) {
  return matchesDisplayState(state, TRAINER_CUBE_CAMERA_PRESET.displayState);
}

function freshFormulaHintStatus(moves: string[]) {
  return moves.map(() => "pending" as FormulaHintStepStatus);
}

function CfopTrainerClient() {
  const { t } = useLanguage();
  const { notify } = useNotification();
  const keyboardHints = useKeyboardHints();
  const [isSmallScreen, setIsSmallScreen] = useState(() => window.matchMedia("(width <= 700px)").matches);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const showKeyboardHints = keyboardHints && !isSmallScreen;
  useEffect(() => {
    const query = window.matchMedia("(width <= 700px)");
    const update = () => {
      setIsSmallScreen(query.matches);
      if (!query.matches) setMobileSettingsOpen(false);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const cubeMountRef = useRef<HTMLDivElement | null>(null);
  const cubeApiRef = useRef<SmartCubeApi | null>(null);
  const stateRef = useRef<TrainerState>("idle");
  const { playInspectionBeep, cancelInspectionAudio } = useInspectionAudio(stateRef, "countdown");
  const [selectedPhase, setSelectedPhase] = useState<TrainerSpecialty>(readStoredTrainerPhase);
  const selectedPhaseRef = useRef(selectedPhase);
  const scenarioRotationRef = useRef(0);
  const currentFaceletsRef = useRef(SOLVED_FACELETS);
  const focusFaceletsRef = useRef<string | null>(null);
  const [f2lFocusMode, setF2lFocusMode] = useState(readF2lFocusModeEnabled);
  const f2lFocusModeRef = useRef(f2lFocusMode);
  const observeStartRef = useRef(0);
  const solveStartRef = useRef(0);
  const solveClockRef = useRef(new CubePracticeClock());
  const solveMoveCountRef = useRef(0);
  const turnCounterRef = useRef(new TurnCounter());
  const formulaHintMovesRef = useRef<string[]>([]);
  const formulaHintIndexRef = useRef(0);
  const formulaHintPendingMovesRef = useRef<string[]>([]);
  const formulaHintUndoStackRef = useRef<string[]>([]);
  const formulaHintPendingUndoMovesRef = useRef<string[]>([]);
  const formulaHintCoordinateRef = useRef<MoveCoordinateState>(createMoveCoordinateState());
  const formulaHintAnimationRef = useRef<FormulaMoveAnimationState>({ animatedCount: 0, animatedPartialMove: null });
  const formulaHintUndoAnimationRef = useRef<FormulaMoveAnimationState>({ animatedCount: 0, animatedPartialMove: null });
  const [gyroDisabled, setGyroDisabled] = useState(loadPracticeGyroDisabled);
  const gyroDisabledRef = useRef(gyroDisabled);
  const autoNextTimerRef = useRef<number | null>(null);
  const moveQueueRef = useRef(Promise.resolve());
  const mountedRef = useRef(false);
  const runIdRef = useRef(0);
  const sessionResultsRef = useRef<TrainerRoundResult[]>([]);
  const recognitionExpectedMoveRef = useRef<string | null>(null);
  const recognitionPendingMovesRef = useRef<string[]>([]);
  const recognitionCoordinateRef = useRef<MoveCoordinateState>(createMoveCoordinateState());
  const recognitionPromptStartRef = useRef(0);
  const recognitionCorrectRef = useRef(0);
  const recognitionWrongRef = useRef(0);
  const recognitionResponseTotalRef = useRef(0);
  const recognitionMovesRef = useRef<string[]>([]);
  const recognitionStatusesRef = useRef<AlgorithmStepStatus[]>([]);
  const recognitionIndexRef = useRef(0);
  const recognitionHistorySavedRef = useRef(false);

  const [state, setState] = useState<TrainerState>("idle");
  const [trainerError, setTrainerError] = useState<string | null>(null);
  const [observeTime] = useState(() => createSnapshotStore(0));
  const [solveTime] = useState(() => createSnapshotStore(0));
  const setObserveMs = observeTime.setSnapshot;
  const setSolveMs = solveTime.setSnapshot;
  const [recognitionCountdown, setRecognitionCountdown] = useState(3);
  const [timerKind, setTimerKind] = useState<"observe" | "solve" | "untimed">("solve");
  const [sessionResults, setSessionResults] = useState<TrainerRoundResult[]>([]);
  const [selectedCaseIds, setSelectedCaseIds] = useState(() => ({
    f2l: readStoredFormulaCases("f2l"),
    oll: readStoredFormulaCases("oll"),
    pll: readStoredFormulaCases("pll"),
  }));
  const [formulaLibraryOpen, setFormulaLibraryOpen] = useState(false);
  const [formulaRotationVariants, setFormulaRotationVariants] = useState(() => ({
    f2l: readStoredTrainerRotationVariants("f2l"),
    oll: readStoredTrainerRotationVariants("oll"),
    pll: readStoredTrainerRotationVariants("pll"),
  }));
  const [formulaHintEnabled, setFormulaHintEnabled] = useState(() => readStoredTrainerBoolean(TRAINER_FORMULA_HINT_KEY));
  const [formulaArrowEnabled, setFormulaArrowEnabled] = useState(() => readStoredTrainerBoolean(TRAINER_ROTATION_ARROW_KEY));
  const [f2lEdgeOnly, setF2lEdgeOnly] = useState(() => readStoredTrainerBoolean(TRAINER_F2L_EDGE_ONLY_KEY));
  const formulaHintEnabledRef = useRef(formulaHintEnabled);
  const formulaArrowEnabledRef = useRef(formulaArrowEnabled);
  const f2lEdgeOnlyRef = useRef(f2lEdgeOnly);
  const [hintScenario, setHintScenario] = useState<CfopTrainerScenario | null>(null);
  const [initialHintMethods] = useState(readTrainerHintMethods);
  const hintMethodsRef = useRef(initialHintMethods);
  const [formulaHintMoves, setFormulaHintMoves] = useState<string[]>([]);
  const [formulaHintRows, setFormulaHintRows] = useState<ReturnType<typeof groupAlgorithmMoves>>([]);
  const [formulaHintIndex, setFormulaHintIndex] = useState(0);
  const [formulaHintStatus, setFormulaHintStatus] = useState<FormulaHintStepStatus[]>([]);
  const [formulaHintWrong, setFormulaHintWrong] = useState(false);
  const [formulaHintUndoDisplay, setFormulaHintUndoDisplay] = useState<string[]>([]);
  const { notifyGyroEnabled } = useGyroPowerNotice();
  const [sessionRoundLimit, setSessionRoundLimit] = useState(readStoredTrainerSessionRounds);
  const [sessionInProgress, setSessionInProgress] = useState(false);
  const [viewResetEnabled, setViewResetEnabled] = useState(false);
  const [recognitionIncludeSlices, setRecognitionIncludeSlices] = useState(() => readStoredTrainerBoolean(TRAINER_RECOGNITION_SLICES_KEY));
  const [recognitionIncludeWideMoves, setRecognitionIncludeWideMoves] = useState(() => readStoredTrainerBoolean(TRAINER_RECOGNITION_WIDE_KEY));
  const [recognitionHintEnabled, setRecognitionHintEnabled] = useState(() => readStoredTrainerBoolean(TRAINER_RECOGNITION_HINT_KEY));
  const [recognitionExpectedMove, setRecognitionExpectedMove] = useState<string | null>(null);
  const [recognitionMoves, setRecognitionMoves] = useState<string[]>([]);
  const [recognitionStatuses, setRecognitionStatuses] = useState<AlgorithmStepStatus[]>([]);
  const [recognitionIndex, setRecognitionIndex] = useState(0);
  const [recognitionCorrect, setRecognitionCorrect] = useState(0);
  const [recognitionWrong, setRecognitionWrong] = useState(0);
  const [recognitionAverageResponseMs, setRecognitionAverageResponseMs] = useState<number | null>(null);
  const [recognitionAverageTps, setRecognitionAverageTps] = useState<string>();
  const [recognitionHistory, setRecognitionHistory] = useState(loadTurnRecognitionHistory);
  useEffect(() => {
    function onFieldChange(event: Event) {
      if ((event as CustomEvent<string>).detail === TURN_RECOGNITION_HISTORY_KEY) {
        setRecognitionHistory(loadTurnRecognitionHistory());
      }
    }
    window.addEventListener("lifang-field-change", onFieldChange);
    return () => window.removeEventListener("lifang-field-change", onFieldChange);
  }, []);

  const { connectionState, openConnectionPrompt, getFacelets, getVisualState, getLatestGyro, subscribeMove, subscribeGyro, subscribeFacelets } = useCubeConnection();
  const idleFaceletsSyncRef = useRef(new CubeIdleFaceletsSync());
  const { orientation, faceColors, cubeStyle, renderMaxFps, backFaceProjectionEnabled, backFaceProjectionDistance } = useCubeAppearance();
  const connected = connectionState === "connected";
  const connecting = connectionState === "connecting";
  const isRecognitionSpecialty = selectedPhase === "turn-recognition";
  const recognitionSequenceVisible = isRecognitionSpecialty && state === "solving" && recognitionMoves.length > 0;
  const canResetDisplayOrientation = viewResetEnabled || !gyroDisabled;
  const canUseFocusMode = isFormulaTrainerPhase(selectedPhase) && canUseFocusModeForPhase(selectedPhase);
  const formulaHintVisible = formulaHintEnabled && formulaHintMoves.length > 0;
  const sessionRoundCount = sessionResults.length;
  const recognitionAttemptCount = recognitionCorrect + recognitionWrong;
  const recognitionAccuracy = recognitionAttemptCount > 0
    ? Math.round((recognitionCorrect / recognitionAttemptCount) * 100)
    : 0;
  const { sessionDnfCount, sessionSuccessRate, sessionAverageObserveMs, sessionAverageSolveMs, sessionTps } =
    useMemo(() => summarizeTrainerSession(sessionResults), [sessionResults]);
  const roundInProgress = state === "loading" || state === "observe" || state === "solving";
  const autoNextPending = !isRecognitionSpecialty && sessionInProgress && state === "done" && connected && sessionRoundCount > 0 && sessionRoundCount < sessionRoundLimit;
  const settingsLocked = sessionInProgress;

  const updateTrainerState = useCallback((next: TrainerState) => {
    if (next !== "error") setTrainerError(null);
    stateRef.current = next;
    setState(next);
  }, []);

  const renderFacelets = useCallback(
    (displayFacelets: string) => displayFaceletsToHardwareFacelets(displayFacelets, orientation),
    [orientation],
  );

  const renderTrainerCubeFacelets = useCallback(
    (displayFacelets: string) => {
      const cube = cubeApiRef.current;
      if (!cube) return;
      if (selectedPhaseRef.current === "turn-recognition") {
        const snapshot = { facelets: getFacelets(), visualState: getVisualState() };
        const initialState = getInitialCubeVisualState(snapshot.visualState, snapshot.facelets);
        if (initialState.facelets) {
          cube.setFacelets(initialState.facelets);
          initialState.moves.forEach(({ layer, dir }) => cube.applyMove(layer, dir, 0));
        }
        return;
      }
      if (
        isFormulaTrainerPhase(selectedPhaseRef.current) &&
        canUseFocusModeForPhase(selectedPhaseRef.current) &&
        f2lFocusModeRef.current
      ) {
        cube.setFormulaFacelets(focusFaceletsRef.current ?? focusSolvedFaceletsForPhase(selectedPhaseRef.current) ?? F2L_FOCUS_SOLVED_FACELETS);
        return;
      }
      cube.setFacelets(renderFacelets(displayFacelets));
    },
    [getFacelets, getVisualState, renderFacelets],
  );


  const animateCubeMoves = useCallback((moves: string[], durationMs = TRAINER_MOVE_ANIMATION_MS) => {
    moves.forEach((move) => {
      cubeApiRef.current?.applyMoves(expandMoveNotation(move), durationMs);
    });
  }, []);

  const visualMoveQueue = useMemo(() => new PendingMoveQueue(), []);
  const { flush: flushVisualPendingMove, discard: discardVisualPendingMoves, hasPending: hasPendingVisualMove } = visualMoveQueue;
  const queueVisualMove = useCallback((move: string) => {
    visualMoveQueue.push(move, (pending) => animateCubeMoves([pending]));
  }, [animateCubeMoves, visualMoveQueue]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (state !== "observe" && state !== "solving") return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (stateRef.current === "observe") setObserveMs(Math.max(0, now - observeStartRef.current));
      if (stateRef.current === "solving") {
        setSolveMs(selectedPhaseRef.current === "turn-recognition"
          ? Math.max(0, now - solveStartRef.current) : solveClockRef.current.displayElapsed(now));
      }
    }, 33);
    return () => window.clearInterval(timer);
  }, [setObserveMs, setSolveMs, state]);

  const getInitialProjectionDistance = useEffectEvent(() => backFaceProjectionDistance);

  useEffect(() => {
    const mount = cubeMountRef.current;
    if (!mount) return;
    setViewResetEnabled(false);
    const initialGyroQuaternion = gyroDisabledRef.current ? null : getLatestGyro();
    const snapshot = { facelets: getFacelets(), visualState: getVisualState() };
    const initialState = selectedPhaseRef.current === "turn-recognition"
      ? getInitialCubeVisualState(snapshot.visualState, snapshot.facelets)
      : null;
    if (initialState) {
      idleFaceletsSyncRef.current.reset();
      discardVisualPendingMoves();
    }
    const api = mountSmartCube(mount, {
      cubeStyle,
      orientation,
      faceColors,
      maxFps: renderMaxFps,
      compactGestureRegion: true,
      fitToViewport: true,
      showBackFaceProjection: backFaceProjectionEnabled,
      backFaceProjectionDistance: getInitialProjectionDistance(),
      cameraDistanceRange: TRAINER_CUBE_CAMERA_PRESET.distanceRange,
      compensateInitialGyroOffset: false,
      defaultDisplayState: TRAINER_CUBE_CAMERA_PRESET.displayState,
      sceneOffset: TRAINER_CUBE_CAMERA_PRESET.sceneOffset,
      initialGyroQuaternion,
      initialFacelets: initialState?.facelets,
      initialMoves: initialState?.moves,
      onDisplayOrientationChange: () => {
        if (api) setViewResetEnabled(!isDefaultDisplayState(api.getDisplayState()));
      },
    });
    if (!api) return;
    cubeApiRef.current = api;
    if (!initialState) renderTrainerCubeFacelets(currentFaceletsRef.current);
    return () => {
      api.dispose();
      if (cubeApiRef.current === api) cubeApiRef.current = null;
    };
  }, [cubeStyle, discardVisualPendingMoves, backFaceProjectionEnabled, faceColors, getFacelets, getVisualState, getLatestGyro, orientation, renderMaxFps, renderTrainerCubeFacelets]);

  useEffect(() => {
    cubeApiRef.current?.setBackFaceProjectionDistance(backFaceProjectionDistance);
  }, [backFaceProjectionDistance]);

  const resetDisplayOrientation = useCallback(() => {
    cubeApiRef.current?.resetDisplayOrientation();
    const displayState = cubeApiRef.current?.getDisplayState();
    setViewResetEnabled(displayState ? !isDefaultDisplayState(displayState) : false);
  }, []);

  const applyGyroOrientation = useCallback((quaternion: CubeQuaternion) => {
    if (gyroDisabledRef.current) return;
    cubeApiRef.current?.setGyroOrientation(quaternion);
  }, []);

  useEffect(() => {
    if (gyroDisabled) return;
    return subscribeGyro(applyGyroOrientation);
  }, [applyGyroOrientation, subscribeGyro, gyroDisabled]);

  const resetSessionResults = useCallback(() => {
    sessionResultsRef.current = [];
    setSessionResults([]);
  }, []);

  const resetRecognitionResults = useCallback(() => {
    recognitionHistorySavedRef.current = false;
    recognitionExpectedMoveRef.current = null;
    recognitionPendingMovesRef.current = [];
    recognitionCoordinateRef.current = createMoveCoordinateState();
    recognitionPromptStartRef.current = 0;
    recognitionCorrectRef.current = 0;
    recognitionWrongRef.current = 0;
    recognitionResponseTotalRef.current = 0;
    recognitionMovesRef.current = [];
    recognitionStatusesRef.current = [];
    recognitionIndexRef.current = 0;
    setRecognitionExpectedMove(null);
    setRecognitionMoves([]);
    setRecognitionStatuses([]);
    setRecognitionIndex(0);
    setRecognitionCorrect(0);
    setRecognitionWrong(0);
    setRecognitionAverageResponseMs(null);
  }, []);

  const clearAutoNextTimer = useCallback(() => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      discardVisualPendingMoves();
      clearAutoNextTimer();
    };
  }, [clearAutoNextTimer, discardVisualPendingMoves]);

  useEffect(() => {
    const sync = idleFaceletsSyncRef.current;
    sync.reset();
    if (!connected || !isRecognitionSpecialty) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      if (selectedPhaseRef.current !== "turn-recognition") return;
      const cube = cubeApiRef.current;
      if (!cube) return;
      const busy = hasPendingVisualMove() || cube.isAnimating();
      if (sync.flush(busy, (nextFacelets) => cube.setFacelets(nextFacelets))) {
        timer = setTimeout(flush, 50);
      }
    };
    const unsubscribe = subscribeFacelets((nextFacelets, signal) => {
      if (!signal || selectedPhaseRef.current !== "turn-recognition") return;
      if (signal.stateReset) {
        sync.reset();
        discardVisualPendingMoves();
        cubeApiRef.current?.setFacelets(nextFacelets);
        return;
      }
      sync.receive(nextFacelets, signal.serial);
      if (timer === null) flush();
    });
    return () => {
      unsubscribe();
      if (timer !== null) clearTimeout(timer);
      sync.reset();
    };
  }, [connected, discardVisualPendingMoves, hasPendingVisualMove, isRecognitionSpecialty, subscribeFacelets]);

  const resetFormulaHint = useCallback((source = "") => {
    const rows = groupAlgorithmMoves(source);
    const moves = parseAlgorithm(source);
    setFormulaHintRows(rows);
    formulaHintMovesRef.current = moves;
    formulaHintPendingMovesRef.current = [];
    formulaHintUndoStackRef.current = [];
    formulaHintPendingUndoMovesRef.current = [];
    formulaHintCoordinateRef.current = createMoveCoordinateState();
    formulaHintAnimationRef.current = { animatedCount: 0, animatedPartialMove: null };
    formulaHintUndoAnimationRef.current = { animatedCount: 0, animatedPartialMove: null };
    formulaHintIndexRef.current = 0;
    setFormulaHintMoves(moves);
    setFormulaHintIndex(0);
    setFormulaHintStatus(freshFormulaHintStatus(moves));
    setFormulaHintWrong(false);
    setFormulaHintUndoDisplay([]);
  }, []);

  const updateFormulaHintMove = useCallback((move: string) => {
    const moves = formulaHintMovesRef.current;
    let actual = normalizeMoveCoordinate(normalizeMove(move), formulaHintCoordinateRef.current);
    const undoStack = formulaHintUndoStackRef.current;

    if (undoStack.length > 0) {
      const expectedUndo = undoStack[undoStack.length - 1];
      formulaHintPendingUndoMovesRef.current = [...formulaHintPendingUndoMovesRef.current, actual];
      const animation = planFormulaMoveAnimation(formulaHintPendingUndoMovesRef.current, expectedUndo, formulaHintUndoAnimationRef.current);
      animateCubeMoves(animation.moves);
      formulaHintUndoAnimationRef.current = animation;
      if (movesMatchExpected(formulaHintPendingUndoMovesRef.current, expectedUndo)) {
        formulaHintCoordinateRef.current = updateMoveCoordinateStateAfterMatch(
          formulaHintCoordinateRef.current, formulaHintPendingUndoMovesRef.current, expectedUndo,
        );
        formulaHintPendingUndoMovesRef.current = [];
        formulaHintUndoStackRef.current = undoStack.slice(0, -1);
        setFormulaHintUndoDisplay(formulaHintUndoStackRef.current);
        if (formulaHintUndoStackRef.current.length === 0) setFormulaHintWrong(false);
      } else if (moveCanStillMatchExpected(formulaHintPendingUndoMovesRef.current, expectedUndo)) {
        const remainingUndoStack = getRemainingUndoStack(undoStack, formulaHintPendingUndoMovesRef.current);
        setFormulaHintUndoDisplay(remainingUndoStack);
      } else {
        const pendingUndo = formulaHintPendingUndoMovesRef.current;
        formulaHintPendingUndoMovesRef.current = [];
        formulaHintUndoStackRef.current = appendUndoStackMoves(undoStack, pendingUndo);
        setFormulaHintUndoDisplay(formulaHintUndoStackRef.current);
        if (formulaHintUndoStackRef.current.length === 0) setFormulaHintWrong(false);
      }
      return;
    }

    // Apply leading rotations only when the device turn can match the next formula step.
    const advanced = advanceFormulaRotationSteps(moves, formulaHintIndexRef.current, formulaHintCoordinateRef.current);
    const nextExpected = moves[advanced.nextIndex];
    const rotatedActual = normalizeMoveCoordinate(normalizeMove(move), advanced.coordinate);
    if (advanced.rotations.length > 0 && nextExpected && moveCanStillMatchExpected([rotatedActual], nextExpected)) {
      animateCubeMoves(advanced.rotations);
      formulaHintCoordinateRef.current = advanced.coordinate;
      formulaHintIndexRef.current = advanced.nextIndex;
      setFormulaHintIndex(advanced.nextIndex);
      setFormulaHintStatus((prev) => prev.map((status, index) => index < advanced.nextIndex ? "correct" : status));
      actual = rotatedActual;
    }

    const currentIndex = formulaHintIndexRef.current;
    const expected = moves[currentIndex];
    if (!expected) {
      animateCubeMoves([actual]);
      return;
    }
    formulaHintPendingMovesRef.current = [...formulaHintPendingMovesRef.current, actual];
    const previousAnimation = formulaHintAnimationRef.current;
    const animation = planFormulaMoveAnimation(formulaHintPendingMovesRef.current, expected, previousAnimation);
    // Undo instructions use the last confirmed frame, including after a half turn.
    animateCubeMoves(animation.match === "wrong"
      ? flushFormulaMoveAnimation(formulaHintPendingMovesRef.current, previousAnimation)
      : animation.moves);
    formulaHintAnimationRef.current = animation;
    if (movesMatchExpected(formulaHintPendingMovesRef.current, expected)) {
      formulaHintCoordinateRef.current = updateMoveCoordinateStateAfterMatch(
        formulaHintCoordinateRef.current,
        formulaHintPendingMovesRef.current,
        expected,
      );
      const advanced = advanceFormulaRotationSteps(moves, currentIndex + 1, formulaHintCoordinateRef.current);
      animateCubeMoves(advanced.rotations);
      formulaHintCoordinateRef.current = advanced.coordinate;
      const nextIndex = advanced.nextIndex;
      formulaHintPendingMovesRef.current = [];
      setFormulaHintStatus((prev) => prev.map((status, index) => (index >= currentIndex && index < nextIndex ? "correct" : status)));
      setFormulaHintWrong(false);
      formulaHintIndexRef.current = nextIndex;
      setFormulaHintIndex(nextIndex);
    } else if (moveCanStillMatchExpected(formulaHintPendingMovesRef.current, expected)) {
      setFormulaHintWrong(false);
      setFormulaHintStatus((prev) => prev.map((status, index) => (
        index === currentIndex
          ? movePartiallyMatchesExpectedDoubleTurn(formulaHintPendingMovesRef.current, expected)
            ? "partial"
            : "pending"
          : status
      )));
    } else {
      const pendingWrong = formulaHintPendingMovesRef.current;
      const { retainedMoves, wrongMoves } = splitInvalidPendingMoves(pendingWrong, expected);
      formulaHintPendingMovesRef.current = retainedMoves;
      formulaHintAnimationRef.current = { animatedCount: retainedMoves.length, animatedPartialMove: null };
      formulaHintPendingUndoMovesRef.current = [];
      formulaHintUndoAnimationRef.current = { animatedCount: 0, animatedPartialMove: null };
      setFormulaHintWrong(true);
      setFormulaHintStatus((prev) => prev.map((status, index) => (
        index === currentIndex
          ? movePartiallyMatchesExpectedDoubleTurn(retainedMoves, expected)
            ? "partial"
            : "pending"
          : status
      )));
      formulaHintUndoStackRef.current = buildUndoStack(wrongMoves);
      setFormulaHintUndoDisplay(formulaHintUndoStackRef.current);
      if (formulaHintUndoStackRef.current.length === 0) setFormulaHintWrong(false);
    }
  }, [animateCubeMoves]);

  const getFormulaHintMove = useCallback(() => {
    if (!formulaHintEnabled || !formulaArrowEnabled) return null;
    const undoNext = formulaHintUndoStackRef.current[formulaHintUndoStackRef.current.length - 1];
    if (undoNext) return hintMoveForDoubleTurnProgress(formulaHintPendingUndoMovesRef.current, undoNext);
    const expected = formulaHintMovesRef.current[formulaHintIndexRef.current];
    return expected ? hintMoveForDoubleTurnProgress(formulaHintPendingMovesRef.current, expected) : null;
  }, [formulaArrowEnabled, formulaHintEnabled]);

  useEffect(() => {
    cubeApiRef.current?.setHintMove(
      isRecognitionSpecialty
        ? recognitionHintEnabled ? recognitionExpectedMove : null
        : state === "observe" || state === "solving" ? getFormulaHintMove() : null,
    );
  }, [getFormulaHintMove, formulaHintIndex, formulaHintMoves, formulaHintStatus, formulaHintUndoDisplay, isRecognitionSpecialty, recognitionExpectedMove, recognitionHintEnabled, state]);

  const resetRun = useCallback(() => {
    runIdRef.current += 1;
    idleFaceletsSyncRef.current.reset();
    clearAutoNextTimer();
    resetSessionResults();
    discardVisualPendingMoves();
    scenarioRotationRef.current = 0;
    currentFaceletsRef.current = SOLVED_FACELETS;
    focusFaceletsRef.current = isFormulaTrainerPhase(selectedPhaseRef.current)
      ? focusSolvedFaceletsForPhase(selectedPhaseRef.current)
      : null;
    solveMoveCountRef.current = 0;
    turnCounterRef.current.reset();
    setObserveMs(0);
    setSolveMs(0);
    setTimerKind("solve");
    setHintScenario(null);
    resetFormulaHint();
    resetRecognitionResults();
    updateTrainerState("idle");
    renderTrainerCubeFacelets(SOLVED_FACELETS);
  }, [clearAutoNextTimer, discardVisualPendingMoves, renderTrainerCubeFacelets, resetFormulaHint, resetRecognitionResults, resetSessionResults, setObserveMs, setSolveMs, updateTrainerState]);

  const saveRecognitionResult = useCallback(() => {
    if (selectedPhaseRef.current !== "turn-recognition" || recognitionHistorySavedRef.current) return;
    if (recognitionCorrectRef.current + recognitionWrongRef.current === 0) return;
    recognitionHistorySavedRef.current = true;
    setRecognitionHistory(appendTurnRecognitionResult({
      correct: recognitionCorrectRef.current,
      wrong: recognitionWrongRef.current,
      responseTotalMs: recognitionResponseTotalRef.current,
      roundLimit: sessionRoundLimit,
    }));
  }, [sessionRoundLimit]);

  const cancelRun = useCallback(() => {
    saveRecognitionResult();
    runIdRef.current += 1;
    clearAutoNextTimer();
    resetSessionResults();
    flushVisualPendingMove();
    const now = performance.now();
    if (stateRef.current === "observe") {
      setObserveMs(Math.max(0, now - observeStartRef.current));
    }
    if (stateRef.current === "solving") {
      setSolveMs(Math.max(0, now - solveStartRef.current));
    }
    recognitionExpectedMoveRef.current = null;
    recognitionPendingMovesRef.current = [];
    setRecognitionExpectedMove(null);
    updateTrainerState("cancelled");
    setSessionInProgress(false);
  }, [clearAutoNextTimer, flushVisualPendingMove, resetSessionResults, saveRecognitionResult, setObserveMs, setSolveMs, updateTrainerState]);

  const handleDisconnect = useEffectEvent(() => {
    if (sessionInProgress) {
      cancelRun();
    }
  });
  useEffect(() => {
    if (connected) return;
    const timer = window.setTimeout(() => handleDisconnect(), 0);
    return () => window.clearTimeout(timer);
  }, [connected]);

  const completeRound = useCallback((result: TrainerRoundResult, facelets = currentFaceletsRef.current) => {
    const phase = selectedPhaseRef.current;
    if (!isFormulaTrainerPhase(phase)) return;
    const nextResults = [...sessionResultsRef.current, result];
    currentFaceletsRef.current = facelets;
    sessionResultsRef.current = nextResults;
    setSessionResults(nextResults);
    if (result.solveMs === null) setTimerKind("untimed");
    else setSolveMs(result.solveMs);
    setObserveMs(result.observeMs);
    updateTrainerState("done");
    if (nextResults.length >= sessionRoundLimit) {
      setSessionInProgress(false);
    }
  }, [sessionRoundLimit, setObserveMs, setSolveMs, updateTrainerState]);

  const endTraining = useCallback(() => {
    if (!sessionInProgress) return;
    runIdRef.current += 1;
    clearAutoNextTimer();
    flushVisualPendingMove();
    const now = performance.now();
    if (stateRef.current === "observe") setObserveMs(Math.max(0, now - observeStartRef.current));
    if (stateRef.current === "solving") setSolveMs(Math.max(0, now - solveStartRef.current));
    updateTrainerState("ended");
    setSessionInProgress(false);
  }, [clearAutoNextTimer, flushVisualPendingMove, sessionInProgress, setObserveMs, setSolveMs, updateTrainerState]);

  const invalidateRound = useCallback(() => {
    runIdRef.current += 1;
    const message = t("本次计时数据异常，成绩未保存，请重新练习");
    notify("warning", message, "trainer-timing");
    setTrainerError(message);
    updateTrainerState("error");
  }, [notify, t, updateTrainerState]);

  useEffect(() => subscribeFacelets((_, signal) => {
    if (selectedPhaseRef.current !== "turn-recognition" && stateRef.current === "solving" &&
        (signal.incomplete || signal.stateReset)) invalidateRound();
  }), [invalidateRound, subscribeFacelets]);

  const finishRun = useCallback((facelets: string) => {
    const clock = solveClockRef.current;
    const solveMs = clock.finish();
    // Two quarter turns may count as one HTM move. Only the first physical
    // turn can complete the edge target without a measurable interval.
    const singleEdgeTurn = selectedPhaseRef.current === "f2l" && f2lEdgeOnlyRef.current && clock.at()?.index === 0;
    if (solveMs === null && !singleEdgeTurn) return invalidateRound();
    completeRound({
      observeMs: Math.max(0, solveStartRef.current - observeStartRef.current - clock.firstReceiptOffset()),
      solveMs,
      moves: stateRef.current === "solving" ? solveMoveCountRef.current : 0,
      dnf: false,
    }, facelets);
  }, [completeRound, invalidateRound]);

  const abandonRound = useCallback(() => {
    if (!sessionInProgress || !roundInProgress) return;
    const now = performance.now();
    runIdRef.current += 1;
    discardVisualPendingMoves();
    completeRound({
      observeMs: stateRef.current === "solving"
        ? Math.max(0, solveStartRef.current - observeStartRef.current)
        : stateRef.current === "observe"
          ? Math.max(0, now - observeStartRef.current)
          : 0,
      solveMs: stateRef.current === "solving" ? Math.max(0, now - solveStartRef.current) : 0,
      moves: stateRef.current === "solving" ? solveMoveCountRef.current : 0,
      dnf: true,
    });
  }, [discardVisualPendingMoves, completeRound, roundInProgress, sessionInProgress]);

  const processSolveMove = useCallback(
    async (move: string, signal: CubeMoveSignal, receivedAt: number) => {
      const phase = selectedPhaseRef.current;
      if (!isFormulaTrainerPhase(phase)) return;
      if (signal.incomplete) return invalidateRound();
      solveMoveCountRef.current = turnCounterRef.current.push(move);
      solveClockRef.current.record(signal, receivedAt);
      if (formulaHintEnabledRef.current) updateFormulaHintMove(move);
      const nextFacelets = await applyMoveToFacelets(currentFaceletsRef.current, move);
      const nextFocusFacelets = focusFaceletsRef.current
        ? await applyMoveToFormulaFacelets(focusFaceletsRef.current, move)
        : null;
      if (stateRef.current !== "solving") return;
      currentFaceletsRef.current = nextFacelets;
      focusFaceletsRef.current = nextFocusFacelets;
      if (
        phaseComplete(phase, nextFacelets, {
          f2lEdgeOnly: f2lEdgeOnlyRef.current,
          f2lRotation: scenarioRotationRef.current,
        })
      ) {
        if (formulaHintEnabledRef.current) {
          const undoing = formulaHintUndoStackRef.current.length > 0;
          animateCubeMoves(flushFormulaMoveAnimation(
            undoing ? formulaHintPendingUndoMovesRef.current : formulaHintPendingMovesRef.current,
            undoing ? formulaHintUndoAnimationRef.current : formulaHintAnimationRef.current,
          ));
          setFormulaHintWrong(false);
          setFormulaHintUndoDisplay([]);
        }
        finishRun(nextFacelets);
      }
    },
    [animateCubeMoves, finishRun, invalidateRound, updateFormulaHintMove],
  );

  const prepareRecognitionSequence = useCallback(() => {
    const moves = createTurnRecognitionSequence(sessionRoundLimit, recognitionIncludeSlices, recognitionIncludeWideMoves);
    const statuses = moves.map(() => "pending" as AlgorithmStepStatus);
    recognitionMovesRef.current = moves;
    recognitionStatusesRef.current = statuses;
    recognitionIndexRef.current = 0;
    recognitionExpectedMoveRef.current = moves[0] ?? null;
    recognitionPendingMovesRef.current = [];
    recognitionPromptStartRef.current = performance.now();
    setRecognitionMoves(moves);
    setRecognitionStatuses(statuses);
    setRecognitionIndex(0);
    setRecognitionExpectedMove(moves[0] ?? null);
  }, [sessionRoundLimit, recognitionIncludeSlices, recognitionIncludeWideMoves]);

  const completeRecognitionPrompt = useCallback((expected: string, pendingMoves: string[], correct: boolean) => {
    const now = performance.now();
    const responseMs = Math.max(0, now - recognitionPromptStartRef.current);
    const compressedMoves = compressMoveSequence(pendingMoves);
    const nextCorrect = recognitionCorrectRef.current + (correct ? 1 : 0);
    const nextWrong = recognitionWrongRef.current + (correct ? 0 : 1);
    const nextAttemptCount = nextCorrect + nextWrong;

    recognitionCorrectRef.current = nextCorrect;
    recognitionWrongRef.current = nextWrong;
    recognitionResponseTotalRef.current += responseMs;
    if (correct) {
      recognitionCoordinateRef.current = updateMoveCoordinateStateAfterMatch(
        recognitionCoordinateRef.current,
        pendingMoves,
        expected,
      );
    } else {
      compressedMoves.forEach((move) => {
        recognitionCoordinateRef.current = updateMoveCoordinateStateAfterMove(recognitionCoordinateRef.current, move);
      });
    }

    setRecognitionCorrect(nextCorrect);
    setRecognitionWrong(nextWrong);
    setRecognitionAverageResponseMs(recognitionResponseTotalRef.current / nextAttemptCount);

    const currentIndex = recognitionIndexRef.current;
    const nextIndex = currentIndex + 1;
    const moves = recognitionMovesRef.current;
    const statuses = [...recognitionStatusesRef.current];
    statuses[currentIndex] = correct ? "correct" : "wrong";

    recognitionStatusesRef.current = statuses;
    recognitionIndexRef.current = nextIndex;
    recognitionExpectedMoveRef.current = moves[nextIndex] ?? null;
    recognitionPendingMovesRef.current = [];
    recognitionPromptStartRef.current = now;
    setRecognitionMoves(moves);
    setRecognitionStatuses(statuses);
    setRecognitionIndex(nextIndex);
    setRecognitionExpectedMove(moves[nextIndex] ?? null);
    if (nextAttemptCount >= sessionRoundLimit) {
      saveRecognitionResult();
      const durationMs = Math.max(0, now - solveStartRef.current);
      setSolveMs(durationMs);
      setRecognitionAverageTps(formatTps(calculateTps(turnCounterRef.current.count, durationMs)));
      updateTrainerState("done");
      setSessionInProgress(false);
    }
  }, [saveRecognitionResult, sessionRoundLimit, setSolveMs, updateTrainerState]);

  const processRecognitionMove = useCallback((move: string) => {
    if (stateRef.current !== "solving" || selectedPhaseRef.current !== "turn-recognition") return;
    const expected = recognitionExpectedMoveRef.current;
    if (!expected) return;

    turnCounterRef.current.push(move);
    const actual = normalizeMoveCoordinate(normalizeMove(move), recognitionCoordinateRef.current);
    const pendingMoves = [...recognitionPendingMovesRef.current, actual];
    recognitionPendingMovesRef.current = pendingMoves;
    if (movesMatchExpected(pendingMoves, expected)) {
      completeRecognitionPrompt(expected, pendingMoves, true);
      return;
    }
    if (moveCanStillMatchExpected(pendingMoves, expected)) return;
    completeRecognitionPrompt(expected, pendingMoves, false);
  }, [completeRecognitionPrompt]);

  const beginSolve = useCallback(
    async (firstMove: string, signal: CubeMoveSignal, receivedAt: number) => {
      const phase = selectedPhaseRef.current;
      if (!isFormulaTrainerPhase(phase)) return;
      const receipt = signal.receivedAt ?? signal.localTimestamp;
      solveStartRef.current = typeof receipt === "number" && Number.isFinite(receipt) ? Math.min(receipt, receivedAt) : receivedAt;
      solveClockRef.current.reset();
      solveMoveCountRef.current = 0;
      turnCounterRef.current.reset();
      setSolveMs(0);
      setTimerKind("solve");
      updateTrainerState("solving");
      await processSolveMove(firstMove, signal, receivedAt);
    },
    [processSolveMove, setSolveMs, updateTrainerState],
  );

  const enterObserve = useCallback(() => {
    observeStartRef.current = performance.now();
    setObserveMs(0);
    setSolveMs(0);
    setTimerKind("observe");
    updateTrainerState("observe");
  }, [setObserveMs, setSolveMs, updateTrainerState]);

  const beginFormulaScenario = useCallback(async (phase: CfopTrainerPhase, runId: number, caseId?: string, rotation?: CfopTrainerScenario["rotation"]) => {
    updateTrainerState("loading");
    try {
      const nextScenario = await createFormulaTrainerScenario(phase, { includeRotations: formulaRotationVariants[phase], selectedCaseIds: caseId ? [caseId] : selectedCaseIds[phase], methodPreferences: hintMethodsRef.current, rotation, useStandardAlgorithm: formulaHintEnabledRef.current });
      if (!mountedRef.current || runIdRef.current !== runId || selectedPhaseRef.current !== phase) return;
      const focusSolvedFacelets = focusSolvedFaceletsForPhase(phase);
      const nextFocusFacelets = focusSolvedFacelets
        ? await applyMovesToFormulaFacelets(focusSolvedFacelets, nextScenario.setupMoves)
        : null;
      if (!mountedRef.current || runIdRef.current !== runId || selectedPhaseRef.current !== phase) return;
      setHintScenario(nextScenario);
      scenarioRotationRef.current = nextScenario.rotation;
      currentFaceletsRef.current = nextScenario.startFacelets;
      focusFaceletsRef.current = nextFocusFacelets;
      renderTrainerCubeFacelets(nextScenario.startFacelets);
      resetFormulaHint(nextScenario.sourceAlgo);
      enterObserve();
    } catch (error) {
      if (!mountedRef.current || runIdRef.current !== runId) return;
      console.error("Failed to prepare trainer round", error);
      setTrainerError("本局加载失败，请重试本局");
      updateTrainerState("error");
    }
  }, [enterObserve, formulaRotationVariants, selectedCaseIds, renderTrainerCubeFacelets, resetFormulaHint, updateTrainerState]);

  const beginTrainerRound = useCallback(async (runId: number) => {
    const phase = selectedPhaseRef.current;
    if (!isFormulaTrainerPhase(phase)) return;
    await beginFormulaScenario(phase, runId);
  }, [beginFormulaScenario]);

  const retryTrainerRound = useCallback(() => {
    if (!sessionInProgress || !connected || stateRef.current !== "error") return;
    runIdRef.current += 1;
    discardVisualPendingMoves();
    void beginTrainerRound(runIdRef.current);
  }, [beginTrainerRound, discardVisualPendingMoves, connected, sessionInProgress]);

  useEffect(() => {
    if (!connected || state === "ended" || state === "cancelled") {
      cancelInspectionAudio();
      return;
    }
    if (state !== "countdown") return;
    const timer = window.setTimeout(() => {
      if (stateRef.current !== "countdown") return;
      if (recognitionCountdown > 1) {
        setRecognitionCountdown(recognitionCountdown - 1);
        playInspectionBeep("soft");
        return;
      }
      playInspectionBeep("bright");
      prepareRecognitionSequence();
      solveStartRef.current = recognitionPromptStartRef.current;
      updateTrainerState("solving");
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cancelInspectionAudio, connected, playInspectionBeep, prepareRecognitionSequence, recognitionCountdown, state, updateTrainerState]);

  const startTraining = useCallback(async () => {
    if (sessionInProgress) {
      endTraining();
      return;
    }
    if (!connected) {
      openConnectionPrompt();
      return;
    }
    resetRun();
    setSessionInProgress(true);
    if (selectedPhaseRef.current === "turn-recognition") {
      setRecognitionCountdown(3);
      updateTrainerState("countdown");
      playInspectionBeep("soft");
      return;
    }
    await beginTrainerRound(runIdRef.current);
  }, [beginTrainerRound, endTraining, openConnectionPrompt, connected, playInspectionBeep, resetRun, sessionInProgress, updateTrainerState]);

  useEffect(() => {
    if (!autoNextPending) return;
    autoNextTimerRef.current = window.setTimeout(() => {
      autoNextTimerRef.current = null;
      if (!mountedRef.current || stateRef.current !== "done") return;
      runIdRef.current += 1;
      void beginTrainerRound(runIdRef.current);
    }, 1000);
    return clearAutoNextTimer;
  }, [autoNextPending, beginTrainerRound, clearAutoNextTimer]);

  const toggleGyroDisabled = useCallback(() => {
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
  }, [notifyGyroEnabled]);

  const toggleF2lFocusMode = useCallback(() => {
    if (settingsLocked) return;
    if (!isFormulaTrainerPhase(selectedPhaseRef.current) || !canUseFocusModeForPhase(selectedPhaseRef.current)) return;
    const next = !f2lFocusModeRef.current;
    f2lFocusModeRef.current = next;
    setF2lFocusMode(next);
    if (next && !focusFaceletsRef.current) {
      focusFaceletsRef.current = focusSolvedFaceletsForPhase(selectedPhaseRef.current);
    }
    saveF2lFocusModeEnabled(next);
    renderTrainerCubeFacelets(currentFaceletsRef.current);
  }, [renderTrainerCubeFacelets, settingsLocked]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector("dialog[open]") || formulaLibraryOpen || isTextEntryTarget(event.target)) return;
      if (event.key === "Enter" && (isRecognitionSpecialty || !roundInProgress)) return;

      event.preventDefault();
      if (event.repeat || connecting) return;
      if (event.key === "Enter") {
        abandonRound();
      } else {
        void startTraining();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [abandonRound, connecting, formulaLibraryOpen, isRecognitionSpecialty, roundInProgress, startTraining]);

  const enqueueMove = useCallback(
    (move: string, signal: CubeMoveSignal) => {
      const parsed = parseMoveNotation(move);
      if (!parsed) return;
      if (!"xyz".includes(parsed.layer)) setRecognitionAverageTps(undefined);
      const actual = parsed.notation;
      if (selectedPhaseRef.current === "turn-recognition") {
        queueVisualMove(actual);
        processRecognitionMove(actual);
        return;
      }

      const runId = runIdRef.current;
      const receivedAt = performance.now();
      moveQueueRef.current = moveQueueRef.current
        .then(async () => {
          if (runIdRef.current !== runId) return;
          const currentState = stateRef.current;
          if (selectedPhaseRef.current === "turn-recognition") return;
          if (currentState === "observe") {
            if (!formulaHintEnabledRef.current) queueVisualMove(actual);
            await beginSolve(actual, signal, receivedAt);
            return;
          }
          if (currentState === "solving") {
            if (!formulaHintEnabledRef.current) queueVisualMove(actual);
            await processSolveMove(actual, signal, receivedAt);
          }
        })
        .catch((error) => {
          if (!mountedRef.current || runIdRef.current !== runId) return;
          console.error("Failed to process trainer move", error);
          setTrainerError("转动处理失败，请重试本局");
          updateTrainerState("error");
        });
    },
    [beginSolve, processRecognitionMove, processSolveMove, queueVisualMove, updateTrainerState],
  );

  useEffect(() => subscribeMove((move, signal) => {
    if (selectedPhaseRef.current === "turn-recognition" && signal) {
      idleFaceletsSyncRef.current.recordMove(signal.serial);
    }
    enqueueMove(move, signal);
  }), [enqueueMove, subscribeMove]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key !== "r" && key !== "l" && key !== "h") return;
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (document.querySelector("dialog[open]") || formulaLibraryOpen || isTextEntryTarget(event.target)) return;
      if (
        key === "h" &&
        (!isFormulaTrainerPhase(selectedPhaseRef.current) || !canUseFocusModeForPhase(selectedPhaseRef.current))
      ) return;

      event.preventDefault();
      if (key === "h") {
        toggleF2lFocusMode();
        return;
      }
      if (key === "l") {
        toggleGyroDisabled();
        return;
      }
      if (canResetDisplayOrientation) resetDisplayOrientation();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canResetDisplayOrientation, formulaLibraryOpen, resetDisplayOrientation, toggleF2lFocusMode, toggleGyroDisabled]);

  const selectPhase = (phase: TrainerSpecialty) => {
    if (settingsLocked) return;
    selectedPhaseRef.current = phase;
    saveStoredTrainerPhase(phase);
    setSelectedPhase(phase);
    resetRun();
  };

  const updateSessionRoundLimit = (value: string) => {
    if (settingsLocked) return;
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed)) return;
    const next = normalizeTrainerSessionRounds(parsed);
    setSessionRoundLimit(next);
    saveStoredTrainerSessionRounds(next);
    resetRun();
  };

  const recentHistory = sessionResults.slice(-5).toReversed();
  const fastestHistoryMs = Math.min(...recentHistory.flatMap(entry => entry.dnf || entry.solveMs === null ? [] : [entry.solveMs]));
  const historyList = isRecognitionSpecialty ? (
    <TrainerRecognitionHistory history={recognitionHistory} isSmallScreen={isSmallScreen}
      onDelete={(id) => setRecognitionHistory(deleteTurnRecognitionResult(id))} />
  ) : recentHistory.length > 0 ? (
    <ol className="hist-list hist-list-no-moves trainer-tps-history" aria-label={t("最近记录")}>
      {recentHistory.map((entry, index) => (
        <li key={sessionResults.length - index} className="hist-row">
          <span className="hr-i">#{sessionResults.length - index}</span>
          <span className="hr-track" aria-hidden="true">
            {!entry.dnf && entry.solveMs !== null && fastestHistoryMs > 0 && (
              <span className="hr-bar" style={{ width: `${Math.max(12, fastestHistoryMs / entry.solveMs * 100)}%` }} />
            )}
          </span>
          <span className="hr-tps">{formatTps(entry.dnf || entry.solveMs === null ? null : calculateTps(entry.moves, entry.solveMs))} <small>TPS</small></span>
          <span className="hr-t">{entry.dnf ? "DNF" : fmtShort(entry.solveMs)}</span>
        </li>
      ))}
    </ol>
  ) : null;

  const catalogPanel = (
    <TrainerCatalogPanel selectedPhase={selectedPhase} selectPhase={selectPhase} settingsLocked={settingsLocked} />
  );

  const changeRecognitionIncludeSlices = (next: boolean) => {
    setRecognitionIncludeSlices(next);
    saveStoredTrainerBoolean(TRAINER_RECOGNITION_SLICES_KEY, next);
  };

  const changeRecognitionIncludeWideMoves = (next: boolean) => {
    setRecognitionIncludeWideMoves(next);
    saveStoredTrainerBoolean(TRAINER_RECOGNITION_WIDE_KEY, next);
  };

  const changeRecognitionHintEnabled = (next: boolean) => {
    setRecognitionHintEnabled(next);
    saveStoredTrainerBoolean(TRAINER_RECOGNITION_HINT_KEY, next);
  };

  const changeF2lEdgeOnly = (next: boolean) => {
    f2lEdgeOnlyRef.current = next;
    setF2lEdgeOnly(next);
    saveStoredTrainerBoolean(TRAINER_F2L_EDGE_ONLY_KEY, next);
  };

  const changeFormulaHintEnabled = (next: boolean) => {
    formulaHintEnabledRef.current = next;
    setFormulaHintEnabled(next);
    saveStoredTrainerBoolean(TRAINER_FORMULA_HINT_KEY, next);
  };

  const changeFormulaArrowEnabled = (next: boolean) => {
    formulaArrowEnabledRef.current = next;
    setFormulaArrowEnabled(next);
    saveStoredTrainerBoolean(TRAINER_ROTATION_ARROW_KEY, next);
  };

  const settingsPanel = (
<TrainerSettingsPanel
    sessionRoundLimit={sessionRoundLimit}
    settingsLocked={settingsLocked}
    updateSessionRoundLimit={updateSessionRoundLimit}
    isRecognitionSpecialty={isRecognitionSpecialty}
    recognitionIncludeSlices={recognitionIncludeSlices}
    changeRecognitionIncludeSlices={changeRecognitionIncludeSlices}
    recognitionIncludeWideMoves={recognitionIncludeWideMoves}
    changeRecognitionIncludeWideMoves={changeRecognitionIncludeWideMoves}
    recognitionHintEnabled={recognitionHintEnabled}
    changeRecognitionHintEnabled={changeRecognitionHintEnabled}
    selectedPhase={selectedPhase}
    onSelectPhase={isSmallScreen ? selectPhase : undefined}
    onOpenFormulaLibrary={() => { setMobileSettingsOpen(false); setFormulaLibraryOpen(true); }}
    selectedCaseIds={selectedCaseIds}
    f2lEdgeOnly={f2lEdgeOnly}
    changeF2lEdgeOnly={changeF2lEdgeOnly}
    formulaHintEnabled={formulaHintEnabled}
    changeFormulaHintEnabled={changeFormulaHintEnabled}
    formulaArrowEnabled={formulaArrowEnabled}
    changeFormulaArrowEnabled={changeFormulaArrowEnabled}
    canUseFocusMode={canUseFocusMode}
    f2lFocusMode={f2lFocusMode}
    toggleF2lFocusMode={toggleF2lFocusMode}
    gyroDisabled={gyroDisabled}
    toggleGyroDisabled={toggleGyroDisabled}
    resetDisplayOrientation={resetDisplayOrientation}
    canResetDisplayOrientation={canResetDisplayOrientation}
  />
  );
  const sessionProgress = `${isRecognitionSpecialty ? recognitionAttemptCount : sessionRoundCount}/${sessionRoundLimit}`;
  const scorePanel = (
    <TrainerScorePanel
      summary={isRecognitionSpecialty
        ? { kind: "recognition", time: solveTime, progress: sessionProgress, recognitionCorrect, recognitionWrong, recognitionAccuracy, recognitionAverageResponseMs }
        : { kind: "cfop", lastRound: sessionResults.at(-1), sessionAverageObserveMs, sessionAverageSolveMs, sessionTps, sessionSuccessRate }}
      historyList={isSmallScreen ? null : historyList}
    />
  );
  const hintPanel = (
formulaHintVisible && (
            <TrainerHintPanel
    phase={isFormulaTrainerPhase(selectedPhase) ? selectedPhase : "f2l"}
    rotation={hintScenario?.rotation ?? 0}
    methods={hintScenario && isFormulaTrainerPhase(selectedPhase) ? (() => {
      const item = FORMULAS[selectedPhase].items.find((item) => item.id === hintScenario.caseId);
      return item?.algos?.map(method => ({ ...method, facelets: method.facelets ?? item.facelets })) ?? [];
    })() : []}
    selectedMethod={hintScenario?.variantId ?? "main"}
    methodLocked={state !== "observe"}
    onMethodChange={(id) => {
      if (!hintScenario || !isFormulaTrainerPhase(selectedPhase) || state !== "observe") return;
      hintMethodsRef.current = { ...hintMethodsRef.current, [hintScenario.caseId]: id };
      saveTrainerHintMethods(hintMethodsRef.current);
      const runId = ++runIdRef.current;
      void beginFormulaScenario(selectedPhase, runId, hintScenario.caseId, hintScenario.rotation);
    }}
    formulaHintMoves={formulaHintMoves}
    formulaHintUndoDisplay={formulaHintUndoDisplay}
    formulaHintRows={formulaHintRows}
    formulaHintIndex={formulaHintIndex}
    formulaHintWrong={formulaHintWrong}
    formulaHintStatus={formulaHintStatus}
  />
          )
  );
  const recognitionPanel = (
recognitionSequenceVisible ? (
                <TrainerRecognitionPanel recognitionIndex={recognitionIndex} recognitionMoves={recognitionMoves} recognitionStatuses={recognitionStatuses} />
              ) : null
  );
  const historyPanel = historyList && (!isRecognitionSpecialty || recognitionHistory.length > 0) ? (
    <div className="trainer-history-panel ui-info-panel">
      <div className="practice-card-head"><div className="practice-title-line">
        <div className="practice-card-title">{t("最近记录")}</div><span className="practice-kicker" aria-hidden="true">RECENT</span>
      </div></div>
      {historyList}
    </div>
  ) : null;
  const abandonButton = !isRecognitionSpecialty && roundInProgress ? (
    <button className="practice-btn practice-btn-ghost trainer-abandon-btn" type="button" onClick={abandonRound} aria-keyshortcuts={showKeyboardHints ? "Enter" : undefined}>
      <span>{t("跳过本局")}</span>
    </button>
  ) : null;
  return (
    <>
      <main className="practice-layout trainer-layout">
        <div className="practice-info">
        <section className="practice-left trainer-left">
          {!isSmallScreen && catalogPanel}
          {!isSmallScreen && settingsPanel}

        </section>

        <section className="practice-right trainer-right">
          {!isSmallScreen && scorePanel}
          {!isSmallScreen && hintPanel}
        </section>
        </div>

        {isSmallScreen && <PracticeMobilePanels panels={[scorePanel, ...(historyPanel ? [historyPanel] : [])]}
          overlay={recognitionPanel || hintPanel} />}

        <section className="practice-center">
          <div className="practice-stage trainer-stage">
            <div ref={cubeMountRef} className="cube-mount" />

            <div className={`stage-timer-stack${isRecognitionSpecialty && !isSmallScreen ? " trainer-recognition-timer-stack" : ""}`}>
              {!isSmallScreen && recognitionPanel}
              <div className={`timer practice-timer timer-${state}`}>
                {state === "countdown" ? (
                  <div className="t-display" aria-live="polite">{recognitionCountdown}</div>
                ) : (
                  <>
                    <div className="trainer-session-progress" aria-live="polite">
                      <span className="trainer-session-progress-label">{t("本组进度")}</span>
                      <span className="trainer-session-progress-value">{sessionProgress}</span>
                      {!isRecognitionSpecialty && sessionDnfCount > 0 && <span className="trainer-session-progress-label">DNF <span className="metric-value">{sessionDnfCount}</span></span>}
                    </div>
                    <LiveTime store={timerKind === "observe" ? observeTime : solveTime}
                      format={timerKind === "untimed" ? () => fmtTime(null) : undefined} />
                    <TurnSpeed average={isRecognitionSpecialty ? recognitionAverageTps : undefined} />
                  </>
                )}
              </div>

              <div className="timer-controls trainer-timer-controls">
                <button
                  className="practice-btn practice-btn-primary"
                  type="button"
                  onClick={startTraining}
                  disabled={connecting}
                  aria-keyshortcuts={showKeyboardHints ? "Space" : undefined}
                >
                  <span>{sessionInProgress
                    ? t(showKeyboardHints ? "结束测试 · 按 SPACE" : "结束测试")
                    : connected ? t(showKeyboardHints ? "开始 · 按 SPACE" : "开始") : t("连接智能魔方")}</span>
                </button>
                {!isRecognitionSpecialty && sessionInProgress && state === "error" && (
                  <button
                    className="practice-btn practice-btn-ghost trainer-retry-btn"
                    type="button"
                    onClick={retryTrainerRound}
                    disabled={!connected || connecting}
                    data-tooltip={trainerError ?? undefined}
                  >
                    <span>{t("重试本局")}</span>
                  </button>
                )}
                {abandonButton}
              </div>
            </div>
            <div className="practice-mobile-actions">
              <PracticeSettingsButton label="专项设置" expanded={mobileSettingsOpen} onClick={() => setMobileSettingsOpen(true)} disabled={settingsLocked} />
            </div>
          </div>
        </section>
      </main>
      {isSmallScreen && mobileSettingsOpen && <PracticeMobileDialog title={t("专项设置")} kicker="SETTINGS" onClose={() => setMobileSettingsOpen(false)}>
        {settingsPanel}
      </PracticeMobileDialog>}
      {formulaLibraryOpen && isFormulaTrainerPhase(selectedPhase) && (
        <FormulaLibraryDialog phase={selectedPhase} selectedIds={selectedCaseIds[selectedPhase]} includeRotations={formulaRotationVariants[selectedPhase]}
          onClose={() => setFormulaLibraryOpen(false)}
          onSave={(ids, rotations) => {
            setSelectedCaseIds((current) => ({ ...current, [selectedPhase]: ids }));
            setFormulaRotationVariants((current) => ({ ...current, [selectedPhase]: rotations }));
            saveStoredTrainerBoolean(trainerRotationVariantsKey(selectedPhase), rotations);
            try {
              window.localStorage.setItem(getArchiveScopedStorageKey(trainerLibraryKey(selectedPhase)), JSON.stringify(ids));
            } catch {
              // Keep the selection for this session when storage is unavailable.
            }
            setFormulaLibraryOpen(false);
          }} />
      )}
    </>
  );
}

export function CfopTrainerApp() {
  const archiveId = useActiveArchiveId();
  return (
    <LocalDataPage className="lf-practice-app lf-trainer-app practice-focus-app trainer-focus-app">
      <CfopTrainerClient key={archiveId} />
    </LocalDataPage>
  );
}
