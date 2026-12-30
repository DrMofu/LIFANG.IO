"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createSnapshotStore, type SnapshotStore } from "@/lib/browser/snapshot-store";
import { createDeferredTask } from "@/lib/browser/deferred-task";
import type { Subscription } from "rxjs";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import {
  CONSOLE_LOGGING_SETTINGS_KEY,
  CONSOLE_LOGGING_SETTINGS_EVENT,
  loadConsoleLoggingSettings,
  type ConsoleLoggingSettings,
} from "@/lib/settings/console-logging";
import { mapMoveToOrientation } from "@/lib/cube/cube-appearance";
import type { CubeGyroPose, CubeQuaternion } from "@/lib/cube/smart-cube";
import { applyMoveToFacelets } from "@/lib/cube/facelets-pattern";
import {
  isCubeSerialAfter,
  isCubeSerialAtOrBefore,
  nextCubeSerial,
  normalizeCubeSerial,
} from "@/lib/connection/cube-serial";
import {
  settlePendingPractice,
  clearPendingPracticeSession,
  getActiveStatisticsArchiveId,
  getArchiveScopedStorageKey,
  loadPendingPracticeSession,
  savePendingPracticeSession,
  subscribeStatisticsArchiveChange,
  type PendingPracticeSession,
} from "@/lib/records/solve-history";
import { touchLocalUserDataPackageUpdatedAt } from "@/lib/account/user-data-package";
import { RollingTps } from "@/lib/records/tps";
import {
  SMART_CUBE_BRANDS,
  connectSmartCube,
  type CubeAddressRetry,
  type PairingPhase,
  type SmartCubeBrandId,
  type SmartCubeCommand,
  type SmartCubeConnection,
  type SmartCubeEvent,
  type SmartCubeMove,
} from "@/lib/connection/smart-cube-connection";

export type ConnectionState = "disconnected" | "connecting" | "connected" | "error";

export type ConnectionInfo = {
  deviceName: string;
  deviceMAC?: string;
  pairingPhase?: PairingPhase;
  addressRetry?: CubeAddressRetry;
  pairedDevice?: BluetoothDevice;
  canReset: boolean;
  hardwareName: string;
  hardwareVersion: string;
  softwareVersion: string;
  productDate: string;
  gyroSupported: string;
  batteryLevel: number | null;
  protocol: string;
  error: string | null;
};

export type Telemetry = {
  connectedAt: number;
  moveCount: number;
  clockSkew: string;
  gyroAvailable: boolean;
  quaternion: string;
  angularVelocity: string;
  lastMove: string;
  updatedAt: string;
};

export type CubeMoveRecord = {
  rawMove: string;
  move: string;
  t: number;
};

export type CubeVisualState = {
  baseFacelets: string | null;
  moves: CubeMoveRecord[];
};

export type CubeMoveSignal = {
  serial: number;
  cubeTimestamp?: number | null;
  localTimestamp?: number | null;
  receivedAt?: number;
  recovered?: "inferred" | "history";
  clockDiscontinuity?: true;
  clockOrigin?: number;
  receiptTimeOnly?: true;
  incomplete?: true;
};

export type CubeFaceletsSignal = {
  serial: number;
  source: "remote" | "local";
  stateReset?: true;
  incomplete?: true;
};

type MoveHandler = (move: string, signal: CubeMoveSignal) => boolean | void;
type GyroHandler = (quaternion: CubeGyroPose) => void;
type FaceletsHandler = (facelets: string, signal: CubeFaceletsSignal) => void;
type LocalFaceletsSnapshot = CubeFaceletsSignal & { facelets: string };
type PendingSerialMove = SmartCubeMove & {
  serial: number;
};
type RequestBatteryOptions = {
  force?: boolean;
  minIntervalMs?: number;
};

type CubeResetConfirmation = {
  deviceName: string;
  confirm(): Promise<"success" | "connection-changed" | "unverified">;
};

type CubeConnectionContextValue = {
  connectionState: ConnectionState;
  connectionInfo: ConnectionInfo;
  connectionPromptVisible: boolean;
  cubeBrands: typeof SMART_CUBE_BRANDS;
  selectedCubeBrand: SmartCubeBrandId;
  getFacelets(): string | null;
  getVisualState(): CubeVisualState;
  setSelectedCubeBrand(brandId: SmartCubeBrandId): void;
  openConnectionPrompt(): void;
  closeConnectionPrompt(): void;
  connectRealCube(brandId?: SmartCubeBrandId, retry?: CubeAddressRetry): Promise<boolean>;
  disconnectCube(): Promise<void>;
  requestBattery(options?: RequestBatteryOptions): Promise<void>;
  requestFacelets(): Promise<void>;
  prepareCubeReset(): CubeResetConfirmation | null;
  getLatestGyro(): CubeGyroPose | null;
  resetGyro(): boolean;
  getLiveTps(): number;
  subscribeMove(handler: MoveHandler): () => void;
  subscribeGyro(handler: GyroHandler): () => void;
  subscribeFacelets(handler: FaceletsHandler): () => void;
};

const EMPTY_INFO: ConnectionInfo = {
  deviceName: "—",
  canReset: false,
  hardwareName: "—",
  hardwareVersion: "—",
  softwareVersion: "—",
  productDate: "—",
  gyroSupported: "—",
  batteryLevel: null,
  protocol: "—",
  error: null,
};

const EMPTY_TELEMETRY: Telemetry = {
  connectedAt: 0,
  moveCount: 0,
  clockSkew: "—",
  gyroAvailable: false,
  quaternion: "—",
  angularVelocity: "—",
  lastMove: "—",
  updatedAt: "—",
};

const CubeConnectionContext = createContext<CubeConnectionContextValue | null>(null);
const CubeTelemetryContext = createContext<SnapshotStore<Telemetry> | null>(null);
const CubeFaceletsContext = createContext<SnapshotStore<string | null> | null>(null);
const noSubscription = () => () => {};
const BATTERY_AUTO_MIN_INTERVAL_MS = 60_000;
const BATTERY_POLL_INTERVAL_MS = 5 * 60_000;
const BATTERY_RETRY_DELAY_MS = 1200;
const GYRO_TELEMETRY_MIN_INTERVAL_MS = 250;
const GYRO_STALE_MS = 3000;
const PRACTICE_IDLE_STOP_MS = 60_000;
const CUBE_VISUAL_STATE_KEY = "cube-visual-state";
const MAX_VISUAL_RECOVERY_MOVES = 256;
const VISUAL_STATE_SAVE_INTERVAL_MS = 500;

function formatNumber(value: number) {
  return value.toFixed(3);
}

function formatTimestamp() {
  return new Date().toLocaleTimeString("zh-CN", { hour12: false });
}

function errorMessage(error: unknown) {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  if (typeof error === "string") return error;
  return "无法连接魔方";
}

function isValidStoredFacelets(facelets: unknown): facelets is string {
  if (typeof facelets !== "string" || facelets.length !== 54) return false;
  const counts: Record<string, number> = {};
  for (const facelet of facelets) {
    if (!"UDLRFB".includes(facelet)) return false;
    counts[facelet] = (counts[facelet] ?? 0) + 1;
  }
  return ["U", "D", "L", "R", "F", "B"].every((face) => counts[face] === 9);
}

function normalizeStoredMoves(value: unknown): Array<{ rawMove: string; t: number }> {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is { rawMove: string; t: number } => {
      if (!entry || typeof entry !== "object") return false;
      const item = entry as Record<string, unknown>;
      return typeof item.rawMove === "string" && typeof item.t === "number" && Number.isFinite(item.t);
    })
    .slice(-MAX_VISUAL_RECOVERY_MOVES);
}

function loadStoredVisualState(): { baseFacelets: string | null; moves: Array<{ rawMove: string; t: number }> } {
  if (typeof window === "undefined") return { baseFacelets: null, moves: [] };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(getArchiveScopedStorageKey(CUBE_VISUAL_STATE_KEY)) || "null");
    if (!parsed || typeof parsed !== "object") return { baseFacelets: null, moves: [] };
    const payload = parsed as Record<string, unknown>;
    const baseFacelets = isValidStoredFacelets(payload.baseFacelets) ? payload.baseFacelets : null;
    return { baseFacelets, moves: normalizeStoredMoves(payload.moves) };
  } catch {
    return { baseFacelets: null, moves: [] };
  }
}

function saveStoredVisualState(baseFacelets: string | null, moves: Array<{ rawMove: string; t: number }>) {
  if (typeof window === "undefined" || !baseFacelets) return;
  try {
    window.localStorage.setItem(
      getArchiveScopedStorageKey(CUBE_VISUAL_STATE_KEY),
      JSON.stringify({ baseFacelets, moves: moves.slice(-MAX_VISUAL_RECOVERY_MOVES) }),
    );
  } catch {
    // localStorage can be unavailable in restricted browsing modes.
  }
}

function shouldLogEvent(settings: ConsoleLoggingSettings, event: SmartCubeEvent) {
  if (!settings.enabled) return false;
  if (event.type === "MOVE") return settings.logMove;
  if (event.type === "GYRO") return settings.logGyro;
  if (event.type === "FACELETS") return settings.logFacelets;
  if (event.type === "BATTERY") return settings.logBattery;
  if (event.type === "HARDWARE") return settings.logHardware;
  if (event.type === "DISCONNECT") return settings.logDisconnect;
  return false;
}

function formatSentCommandForConsole(command: SmartCubeCommand, sentAt: string) {
  return {
    ...command,
    direction: "SEND",
    sentAt,
  };
}

export function CubeConnectionProvider({ children }: { children: ReactNode }) {
  const { orientation } = useCubeAppearance();
  const [storedVisualState] = useState(loadStoredVisualState);
  const [connectionState, setConnectionState] = useState<ConnectionState>("disconnected");
  const [connectionInfo, setConnectionInfo] = useState<ConnectionInfo>(EMPTY_INFO);
  const [connectionPromptVisible, setConnectionPromptVisible] = useState(false);
  const [selectedCubeBrand, selectBrand] = useState<SmartCubeBrandId>(SMART_CUBE_BRANDS[0].id);
  const [telemetryStore] = useState(() => createSnapshotStore<Telemetry>(EMPTY_TELEMETRY));
  const [faceletsStore] = useState(() => createSnapshotStore<string | null>(null));
  const setTelemetry = telemetryStore.setSnapshot;
  const setFacelets = faceletsStore.setSnapshot;
  const getFacelets = faceletsStore.getSnapshot;

  const connRef = useRef<SmartCubeConnection | null>(null);
  const liveTpsRef = useRef(new RollingTps());
  const orientationRef = useRef(orientation);
  const subscriptionRef = useRef<Subscription | null>(null);
  const batteryRetryTimerRef = useRef<number | null>(null);
  const batteryPollTimerRef = useRef<number | null>(null);
  const connectionPromptTimerRef = useRef<number | null>(null);
  const lastBatteryRequestAtRef = useRef(0);
  const lastGyroTelemetryAtRef = useRef(-Infinity);
  const lastGyroAtRef = useRef(-Infinity);
  const gyroTimerRef = useRef<number | null>(null);
  const latestGyroRef = useRef<CubeGyroPose | null>(null);
  const lastMovesRef = useRef<SmartCubeMove[]>([]);
  const localFaceletsRef = useRef<LocalFaceletsSnapshot | null>(null);
  const localFaceletsRevisionRef = useRef(0);
  const pendingMoveBySerialRef = useRef(new Map<number, PendingSerialMove>());
  const localFaceletsProcessingRef = useRef(false);
  const visualBaseFaceletsRef = useRef<string | null>(storedVisualState.baseFacelets);
  const rawVisualMovesSinceBaseRef = useRef<Array<{ rawMove: string; t: number }>>(storedVisualState.moves);
  const moveHandlersRef = useRef(new Set<MoveHandler>());
  const gyroHandlersRef = useRef(new Set<GyroHandler>());
  const faceletsHandlersRef = useRef(new Set<FaceletsHandler>());
  const [initialConsoleLogging] = useState(loadConsoleLoggingSettings);
  const consoleLoggingRef = useRef(initialConsoleLogging);
  const practiceSessionRef = useRef<PendingPracticeSession | null>(null);
  const [practiceSessionSave] = useState(() => createDeferredTask());
  const practiceIdleTimerRef = useRef<number | null>(null);
  const visualStateSaveTimerRef = useRef<number | null>(null);
  const pendingVisualStateSaveRef = useRef<{ baseFacelets: string | null; moves: Array<{ rawMove: string; t: number }> } | null>(null);

  const clearVisualStateSaveTimer = useCallback(() => {
    if (visualStateSaveTimerRef.current === null) return;
    window.clearTimeout(visualStateSaveTimerRef.current);
    visualStateSaveTimerRef.current = null;
  }, []);

  const flushStoredVisualState = useCallback(() => {
    clearVisualStateSaveTimer();
    const pending = pendingVisualStateSaveRef.current;
    if (!pending) return;
    pendingVisualStateSaveRef.current = null;
    saveStoredVisualState(pending.baseFacelets, pending.moves);
  }, [clearVisualStateSaveTimer]);

  const saveStoredVisualStateNow = useCallback(
    (baseFacelets: string | null, moves: Array<{ rawMove: string; t: number }>) => {
      pendingVisualStateSaveRef.current = null;
      clearVisualStateSaveTimer();
      saveStoredVisualState(baseFacelets, moves);
    },
    [clearVisualStateSaveTimer],
  );

  const scheduleStoredVisualStateSave = useCallback(
    (baseFacelets: string | null, moves: Array<{ rawMove: string; t: number }>) => {
      if (!baseFacelets) return;
      pendingVisualStateSaveRef.current = { baseFacelets, moves };
      if (visualStateSaveTimerRef.current !== null) return;
      visualStateSaveTimerRef.current = window.setTimeout(() => {
        visualStateSaveTimerRef.current = null;
        flushStoredVisualState();
      }, VISUAL_STATE_SAVE_INTERVAL_MS);
    },
    [flushStoredVisualState],
  );

  useEffect(() => {
    orientationRef.current = orientation;
  }, [orientation]);

  useEffect(() => {
    const refreshConsoleLoggingSettings = () => {
      consoleLoggingRef.current = loadConsoleLoggingSettings();
    };

    const handleConsoleLoggingSettingsChange = (event: Event) => {
      const customEvent = event as CustomEvent<ConsoleLoggingSettings>;
      consoleLoggingRef.current = customEvent.detail || loadConsoleLoggingSettings();
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === getArchiveScopedStorageKey(CONSOLE_LOGGING_SETTINGS_KEY)) {
        refreshConsoleLoggingSettings();
      }
    };

    const unsubscribeArchiveChange = subscribeStatisticsArchiveChange(() => {
      flushStoredVisualState();
      practiceSessionSave.flush();
      refreshConsoleLoggingSettings();
      const nextVisualState = loadStoredVisualState();
      visualBaseFaceletsRef.current = nextVisualState.baseFacelets;
      rawVisualMovesSinceBaseRef.current = nextVisualState.moves;
    });

    window.addEventListener(CONSOLE_LOGGING_SETTINGS_EVENT, handleConsoleLoggingSettingsChange);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      unsubscribeArchiveChange();
      window.removeEventListener(CONSOLE_LOGGING_SETTINGS_EVENT, handleConsoleLoggingSettingsChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [flushStoredVisualState, practiceSessionSave]);

  const publishMove = useCallback((move: string, signal: CubeMoveSignal) => {
    let accepted = true;
    moveHandlersRef.current.forEach((handler) => {
      if (handler(move, signal) === false) accepted = false;
    });
    return accepted;
  }, []);

  const publishGyro = useCallback((quaternion: CubeQuaternion, reference = latestGyroRef.current?.reference) => {
    const pose = reference ? { ...quaternion, reference } : quaternion;
    latestGyroRef.current = pose;
    gyroHandlersRef.current.forEach((handler) => handler(pose));
  }, []);

  const resetGyro = useCallback(() => {
    const current = latestGyroRef.current;
    if (!current || performance.now() - lastGyroAtRef.current >= GYRO_STALE_MS) return false;
    const { x, y, z, w } = current;
    // Always anchor to the device reading, even when replacing a previous calibration.
    publishGyro(current, { x, y, z, w });
    return true;
  }, [publishGyro]);

  const checkGyroStream = useCallback(function checkGyroStream() {
    const remaining = GYRO_STALE_MS - (performance.now() - lastGyroAtRef.current);
    if (remaining > 0) {
      gyroTimerRef.current = window.setTimeout(checkGyroStream, remaining);
      return;
    }
    gyroTimerRef.current = null;
    setTelemetry(prev => ({ ...prev, gyroAvailable: false }));
  }, [setTelemetry]);

  const clearGyroSession = useCallback(() => {
    if (gyroTimerRef.current !== null) window.clearTimeout(gyroTimerRef.current);
    gyroTimerRef.current = null;
    lastGyroAtRef.current = -Infinity;
    lastGyroTelemetryAtRef.current = -Infinity;
    latestGyroRef.current = null;
  }, []);

  const getLatestGyro = useCallback(() => latestGyroRef.current, []);
  const getLiveTps = useCallback(() => liveTpsRef.current.value(performance.now()), []);

  const publishFacelets = useCallback((nextFacelets: string, signal: CubeFaceletsSignal) => {
    faceletsHandlersRef.current.forEach((handler) => handler(nextFacelets, signal));
  }, []);

  const clearPracticeIdleTimer = useCallback(() => {
    if (practiceIdleTimerRef.current === null) return;
    window.clearTimeout(practiceIdleTimerRef.current);
    practiceIdleTimerRef.current = null;
  }, []);

  const settlePracticeSession = useCallback(
    (session: PendingPracticeSession | null = practiceSessionRef.current) => {
      if (!session) return;
      clearPracticeIdleTimer();
      practiceSessionSave.cancel();
      if (practiceSessionRef.current === session) savePendingPracticeSession(session);
      void settlePendingPractice(session).then(() => {
        touchLocalUserDataPackageUpdatedAt(new Date(), session.archiveId);
        const pending = loadPendingPracticeSession();
        if (pending?.archiveId === session.archiveId && pending.startAt === session.startAt &&
            pending.lastMoveAt === session.lastMoveAt) clearPendingPracticeSession();
      }).catch(() => { /* The recovery copy is retained until the transaction succeeds. */ });
      if (practiceSessionRef.current === session) {
        practiceSessionRef.current = null;
      }
    },
    [clearPracticeIdleTimer, practiceSessionSave],
  );

  const schedulePracticeIdleSettlement = useCallback(
    (session: PendingPracticeSession) => {
      clearPracticeIdleTimer();
      const delayMs = Math.max(0, session.lastMoveAt + PRACTICE_IDLE_STOP_MS - Date.now());
      practiceIdleTimerRef.current = window.setTimeout(() => {
        practiceIdleTimerRef.current = null;
        if (practiceSessionRef.current === session) {
          settlePracticeSession(session);
        }
      }, delayMs);
    },
    [clearPracticeIdleTimer, settlePracticeSession],
  );

  const trackPracticeMove = useCallback(
    (movedAt: number) => {
      const current = practiceSessionRef.current;
      if (!current || movedAt - current.lastMoveAt > PRACTICE_IDLE_STOP_MS) {
        if (current) settlePracticeSession(current);
        const next = {
          archiveId: getActiveStatisticsArchiveId(),
          startAt: movedAt,
          lastMoveAt: movedAt,
        };
        practiceSessionRef.current = next;
        practiceSessionSave.schedule(() => savePendingPracticeSession(next));
        schedulePracticeIdleSettlement(next);
        return;
      }

      const next = { ...current, lastMoveAt: movedAt };
      practiceSessionRef.current = next;
      practiceSessionSave.schedule(() => savePendingPracticeSession(next));
      schedulePracticeIdleSettlement(next);
    },
    [practiceSessionSave, schedulePracticeIdleSettlement, settlePracticeSession],
  );

  useEffect(() => {
    const pending = loadPendingPracticeSession();
    if (pending) {
      if (Date.now() - pending.lastMoveAt > PRACTICE_IDLE_STOP_MS) {
        settlePracticeSession(pending);
      } else {
        practiceSessionRef.current = pending;
        schedulePracticeIdleSettlement(pending);
      }
    }

    const settleIfIdle = () => {
      const session = practiceSessionRef.current;
      if (session && Date.now() - session.lastMoveAt > PRACTICE_IDLE_STOP_MS) {
        settlePracticeSession(session);
      } else {
        practiceSessionSave.flush();
      }
    };

    window.addEventListener("visibilitychange", settleIfIdle);
    window.addEventListener("pagehide", settleIfIdle);
    return () => {
      clearPracticeIdleTimer();
      practiceSessionSave.flush();
      window.removeEventListener("visibilitychange", settleIfIdle);
      window.removeEventListener("pagehide", settleIfIdle);
    };
  }, [clearPracticeIdleTimer, practiceSessionSave, schedulePracticeIdleSettlement, settlePracticeSession]);

  useEffect(() => {
    const flushWhenLeaving = () => {
      if (document.visibilityState === "hidden") flushStoredVisualState();
    };
    window.addEventListener("visibilitychange", flushWhenLeaving);
    window.addEventListener("pagehide", flushStoredVisualState);
    return () => {
      flushStoredVisualState();
      window.removeEventListener("visibilitychange", flushWhenLeaving);
      window.removeEventListener("pagehide", flushStoredVisualState);
    };
  }, [flushStoredVisualState]);

  const updateLocalFacelets = useCallback(
    (snapshot: LocalFaceletsSnapshot) => {
      const next = {
        ...snapshot,
        serial: normalizeCubeSerial(snapshot.serial),
      };
      localFaceletsRef.current = next;
      localFaceletsRevisionRef.current += 1;
      setFacelets(next.facelets);
      publishFacelets(next.facelets, {
        serial: next.serial,
        source: next.source,
        ...(next.stateReset && { stateReset: true }),
        ...(next.incomplete && { incomplete: true }),
      });
    },
    [publishFacelets, setFacelets],
  );

  const prunePendingMovesAtOrBefore = useCallback((serial: number) => {
    const normalizedSerial = normalizeCubeSerial(serial);
    for (const moveSerial of pendingMoveBySerialRef.current.keys()) {
      if (isCubeSerialAtOrBefore(normalizedSerial, moveSerial)) {
        pendingMoveBySerialRef.current.delete(moveSerial);
      }
    }
  }, []);

  const drainLocalFaceletsMoves = useCallback(async () => {
    if (localFaceletsProcessingRef.current) return;
    localFaceletsProcessingRef.current = true;

    try {
      while (localFaceletsRef.current) {
        const base = localFaceletsRef.current;
        const serial = nextCubeSerial(base.serial);
        const pendingMove = pendingMoveBySerialRef.current.get(serial);
        if (!pendingMove) return;

        const revision = localFaceletsRevisionRef.current;
        let nextFacelets: string;
        try {
          nextFacelets = await applyMoveToFacelets(base.facelets, pendingMove.move);
        } catch (error) {
          pendingMoveBySerialRef.current.delete(serial);
          console.warn("[LI-FANG Cube] Failed to apply MOVE to local facelets", {
            serial,
            move: pendingMove.move,
            error,
          });
          continue;
        }

        const current = localFaceletsRef.current;
        if (
          localFaceletsRevisionRef.current !== revision ||
          !current ||
          current.serial !== base.serial ||
          current.facelets !== base.facelets ||
          pendingMoveBySerialRef.current.get(serial) !== pendingMove
        ) {
          continue;
        }

        pendingMoveBySerialRef.current.delete(serial);
        updateLocalFacelets({ facelets: nextFacelets, serial, source: "local" });
      }
    } finally {
      localFaceletsProcessingRef.current = false;
    }
  }, [updateLocalFacelets]);

  const enqueueLocalFaceletsMove = useCallback(
    (event: PendingSerialMove) => {
      const base = localFaceletsRef.current;
      if (!base) return;

      const serial = normalizeCubeSerial(event.serial);
      if (!isCubeSerialAfter(base.serial, serial)) return;
      if (!pendingMoveBySerialRef.current.has(serial)) {
        pendingMoveBySerialRef.current.set(serial, { ...event, serial });
      }
      void drainLocalFaceletsMoves();
    },
    [drainLocalFaceletsMoves],
  );

  const acceptCubeFacelets = useCallback(
    (nextFacelets: string, serial: number, stateReset?: true, source: "local" | "remote" = "remote", incomplete?: true) => {
      const normalizedSerial = normalizeCubeSerial(serial);
      if (stateReset) {
        pendingMoveBySerialRef.current.clear();
        lastMovesRef.current = [];
        liveTpsRef.current.reset();
        updateLocalFacelets({ facelets: nextFacelets, serial: normalizedSerial, source: "remote", stateReset });
        return;
      }
      const local = localFaceletsRef.current;
      if (local?.source === "local" && local.serial === normalizedSerial && local.facelets !== nextFacelets) {
        console.warn("[LI-FANG Cube] Local facelets mismatch with remote FACELETS", {
          serial: normalizedSerial,
          localFacelets: local.facelets,
          remoteFacelets: nextFacelets,
        });
      }

      if (incomplete) {
        pendingMoveBySerialRef.current.clear();
        liveTpsRef.current.reset();
      }
      updateLocalFacelets({ facelets: nextFacelets, serial: normalizedSerial, source, incomplete });
      prunePendingMovesAtOrBefore(normalizedSerial);
      void drainLocalFaceletsMoves();
    },
    [drainLocalFaceletsMoves, prunePendingMovesAtOrBefore, updateLocalFacelets],
  );

  const clearBatteryRetryTimer = useCallback(() => {
    if (batteryRetryTimerRef.current === null) return;
    window.clearTimeout(batteryRetryTimerRef.current);
    batteryRetryTimerRef.current = null;
  }, []);

  const clearBatteryPollTimer = useCallback(() => {
    if (batteryPollTimerRef.current === null) return;
    window.clearInterval(batteryPollTimerRef.current);
    batteryPollTimerRef.current = null;
  }, []);

  const clearConnectionPromptTimer = useCallback(() => {
    if (connectionPromptTimerRef.current === null) return;
    window.clearTimeout(connectionPromptTimerRef.current);
    connectionPromptTimerRef.current = null;
  }, []);

  const showConnectionPrompt = useCallback(() => {
    clearConnectionPromptTimer();
    setConnectionPromptVisible(true);
  }, [clearConnectionPromptTimer]);

  const setSelectedCubeBrand = useCallback((id: SmartCubeBrandId) => {
    selectBrand(id);
    setConnectionState("disconnected");
    setConnectionInfo(EMPTY_INFO);
  }, []);

  const hideConnectionPrompt = useCallback(
    (delayMs = 0) => {
      clearConnectionPromptTimer();
      if (delayMs <= 0) {
        setConnectionPromptVisible(false);
        return;
      }

      setConnectionPromptVisible(true);
      connectionPromptTimerRef.current = window.setTimeout(() => {
        connectionPromptTimerRef.current = null;
        setConnectionPromptVisible(false);
      }, delayMs);
    },
    [clearConnectionPromptTimer],
  );

  const closeConnectionPrompt = useCallback(() => {
    if (connectionState === "connecting") return;
    setConnectionInfo(EMPTY_INFO);
    hideConnectionPrompt();
  }, [connectionState, hideConnectionPrompt]);

  const resetSessionState = useCallback(() => {
    clearGyroSession();
    flushStoredVisualState();
    practiceSessionSave.flush();
    clearBatteryRetryTimer();
    clearBatteryPollTimer();
    lastBatteryRequestAtRef.current = 0;
    lastMovesRef.current = [];
    localFaceletsRef.current = null;
    localFaceletsRevisionRef.current += 1;
    pendingMoveBySerialRef.current.clear();
    localFaceletsProcessingRef.current = false;
    setFacelets(null);
    setConnectionInfo(EMPTY_INFO);
    setTelemetry(EMPTY_TELEMETRY);
  }, [clearBatteryPollTimer, clearBatteryRetryTimer, clearGyroSession, flushStoredVisualState, practiceSessionSave, setFacelets, setTelemetry]);

  const logSentCommand = useCallback((command: SmartCubeCommand) => {
    const settings = consoleLoggingRef.current;
    if (!settings.enabled || !settings.logSentCommands) return;
    if (command.type === "REQUEST_FACELETS" && !settings.logFacelets) return;
    const timestamp = formatTimestamp();
    console.groupCollapsed(`[LI-FANG Cube] ${command.type} · ${timestamp}`);
    console.log("command", formatSentCommandForConsole(command, timestamp));
    console.groupEnd();
  }, []);

  const logReceivedEvent = useCallback((event: SmartCubeEvent) => {
    if (!shouldLogEvent(consoleLoggingRef.current, event)) return;
    const timestamp = formatTimestamp();
    console.groupCollapsed(`[LI-FANG Cube] ${event.type} · ${timestamp}`);
    console.log("event", event);
    console.groupEnd();
  }, []);

  const sendCubeCommand = useCallback(
    async (conn: SmartCubeConnection, command: SmartCubeCommand) => {
      logSentCommand(command);
      await conn.sendCommand(command).catch(() => undefined);
    },
    [logSentCommand],
  );

  const requestBattery = useCallback(
    async (options: RequestBatteryOptions = {}) => {
      const conn = connRef.current;
      if (!conn) return;

      const minIntervalMs = options.minIntervalMs ?? BATTERY_AUTO_MIN_INTERVAL_MS;
      const now = Date.now();
      if (!options.force && now - lastBatteryRequestAtRef.current < minIntervalMs) return;

      lastBatteryRequestAtRef.current = now;
      await sendCubeCommand(conn, { type: "REQUEST_BATTERY" });
    },
    [sendCubeCommand],
  );

  const handleDisconnectEvent = useCallback(() => {
    liveTpsRef.current.reset();
    connRef.current = null;
    subscriptionRef.current?.unsubscribe();
    subscriptionRef.current = null;
    resetSessionState();
    hideConnectionPrompt();
    setConnectionState("disconnected");
  }, [hideConnectionPrompt, resetSessionState]);

  const disconnectCube = useCallback(async () => {
    const conn = connRef.current;
    handleDisconnectEvent();
    if (conn) await conn.disconnect().catch(() => undefined);
  }, [handleDisconnectEvent]);

  const pairingRef = useRef(false);
  const connectRealCube = useCallback(async (
    brandId: SmartCubeBrandId = SMART_CUBE_BRANDS[0].id,
    retry?: CubeAddressRetry,
  ) => {
    if (pairingRef.current || connRef.current) return false;
    selectBrand(brandId);
    showConnectionPrompt();

    if (!window.isSecureContext || typeof navigator.bluetooth?.requestDevice !== "function") {
      setConnectionState("error");
      setConnectionInfo({
        ...EMPTY_INFO,
        error: !window.isSecureContext ? "Web Bluetooth 需要安全上下文" : "不支持 Web Bluetooth",
      });
      return false;
    }

    pairingRef.current = true;
    setConnectionState("connecting");
    liveTpsRef.current.reset();
    setConnectionInfo(EMPTY_INFO);
    setTelemetry(EMPTY_TELEMETRY);

    let selected = retry?.device;
    try {
      const conn = await connectSmartCube(brandId, {
        retry,
        onDeviceSelected: device => { selected = device; },
        onPhase: pairingPhase => setConnectionInfo(prev => ({ ...prev, pairingPhase })),
      });
      connRef.current = conn;
      lastMovesRef.current = [];
      setConnectionInfo({
        ...EMPTY_INFO,
        deviceName: conn.deviceName,
        deviceMAC: conn.deviceMAC,
        pairedDevice: selected,
        canReset: !!conn.resetCubeState,
        protocol: conn.protocol,
        error: null,
      });
      setTelemetry({ ...EMPTY_TELEMETRY, connectedAt: Date.now() });
      setConnectionState("connected");
      hideConnectionPrompt();

      subscriptionRef.current = conn.events$.subscribe((event: SmartCubeEvent) => {
        logReceivedEvent(event);

        if (event.type === "MOVE") {
          const receivedAt = event.timestamp ?? event.localTimestamp ?? performance.now();
          if (event.incomplete || event.clockDiscontinuity) {
            liveTpsRef.current.reset();
            lastMovesRef.current = [];
          }
          liveTpsRef.current.record(event.move, receivedAt, event.cubeTimestamp ?? event.clockOrigin, event.recovered);
          trackPracticeMove(Date.now());
          lastMovesRef.current = [...lastMovesRef.current, event].slice(-256);
          const rawMoveEntry = { rawMove: event.move, t: receivedAt };
          const clockSkew = conn.calculateClockSkew?.(lastMovesRef.current) ?? null;
          const skew = clockSkew === null ? "—" : `${clockSkew}%`;
          const mappedMove = mapMoveToOrientation(event.move, orientationRef.current);
          setTelemetry((prev) => ({
            ...prev,
            moveCount: prev.moveCount + 1,
            clockSkew: skew,
            lastMove: mappedMove,
            updatedAt: formatTimestamp(),
          }));
          const accepted = publishMove(mappedMove, {
            serial: event.serial,
            cubeTimestamp: event.cubeTimestamp,
            localTimestamp: event.localTimestamp,
            receivedAt,
            ...(event.recovered && { recovered: event.recovered }),
            ...(event.clockDiscontinuity && { clockDiscontinuity: true }),
            ...(event.clockOrigin != null && { clockOrigin: event.clockOrigin }),
            ...(event.receiptTimeOnly && { receiptTimeOnly: true }),
            ...(event.incomplete && { incomplete: true }),
          });
          if (accepted && !conn.reportsFaceletsWithMoves) {
            const nextVisualMoves = [...rawVisualMovesSinceBaseRef.current, rawMoveEntry].slice(-MAX_VISUAL_RECOVERY_MOVES);
            rawVisualMovesSinceBaseRef.current = nextVisualMoves;
            scheduleStoredVisualStateSave(visualBaseFaceletsRef.current, nextVisualMoves);
            enqueueLocalFaceletsMove(event);
          }
        } else if (event.type === "GYRO") {
          const { x, y, z, w } = event.quaternion;
          const normSq = x * x + y * y + z * z + w * w;
          if (!Number.isFinite(normSq) || normSq < 1e-12) return;
          const now = performance.now();
          lastGyroAtRef.current = now;
          if (gyroTimerRef.current === null) checkGyroStream();
          publishGyro(event.quaternion);
          if (now - lastGyroTelemetryAtRef.current < GYRO_TELEMETRY_MIN_INTERVAL_MS) return;
          lastGyroTelemetryAtRef.current = now;
          setTelemetry((prev) => ({
            ...prev,
            gyroAvailable: true,
            quaternion: `x: ${formatNumber(x)}, y: ${formatNumber(y)}, z: ${formatNumber(z)}, w: ${formatNumber(w)}`,
            angularVelocity: event.velocity
              ? `x: ${event.velocity.x}, y: ${event.velocity.y}, z: ${event.velocity.z}`
              : prev.angularVelocity,
            updatedAt: formatTimestamp(),
          }));
        } else if (event.type === "HARDWARE") {
          setConnectionInfo((prev) => ({
            ...prev,
            hardwareName: event.hardwareName || "—",
            hardwareVersion: event.hardwareVersion || "—",
            softwareVersion: event.softwareVersion || "—",
            productDate: event.productDate || "—",
            gyroSupported: event.gyroSupported ? "YES" : "NO",
          }));
        } else if (event.type === "BATTERY") {
          clearBatteryRetryTimer();
          setConnectionInfo((prev) => ({
            ...prev,
            batteryLevel: event.batteryLevel,
          }));
        } else if (event.type === "FACELETS") {
          visualBaseFaceletsRef.current = event.facelets;
          rawVisualMovesSinceBaseRef.current = [];
          if (conn.reportsFaceletsWithMoves && !event.stateReset) {
            scheduleStoredVisualStateSave(event.facelets, []);
          } else {
            saveStoredVisualStateNow(event.facelets, []);
          }
          acceptCubeFacelets(event.facelets, event.serial, event.stateReset, event.source === "moves" || event.source === "cache" ? "local" : "remote", event.incomplete);
          setTelemetry((prev) => ({
            ...prev,
            updatedAt: formatTimestamp(),
          }));
        } else if (event.type === "DISCONNECT") {
          handleDisconnectEvent();
        }
      });

      await sendCubeCommand(conn, { type: "REQUEST_HARDWARE" });
      if (connRef.current !== conn) return false;
      await requestBattery({ force: true });
      await sendCubeCommand(conn, { type: "REQUEST_FACELETS" });
      if (connRef.current !== conn) return false;
      clearBatteryRetryTimer();
      batteryRetryTimerRef.current = window.setTimeout(() => {
        batteryRetryTimerRef.current = null;
        void requestBattery({ force: true });
      }, BATTERY_RETRY_DELAY_MS);
      return true;
    } catch (error) {
      if (consoleLoggingRef.current.enabled) console.warn("[LI-FANG Cube] Connection failed", error);
      if (connRef.current) await disconnectCube();
      setConnectionState("error");
      setConnectionInfo({
        ...EMPTY_INFO,
        error: errorMessage(error),
        addressRetry: selected ? { device: selected, macAddress: retry?.macAddress } : undefined,
      });
      showConnectionPrompt();
      return false;
    } finally {
      pairingRef.current = false;
    }
  }, [
    acceptCubeFacelets,
    checkGyroStream,
    clearBatteryRetryTimer,
    disconnectCube,
    enqueueLocalFaceletsMove,
    handleDisconnectEvent,
    hideConnectionPrompt,
    logReceivedEvent,
    publishGyro,
    publishMove,
    requestBattery,
    saveStoredVisualStateNow,
    scheduleStoredVisualStateSave,
    sendCubeCommand,
    setTelemetry,
    showConnectionPrompt,
    trackPracticeMove,
  ]);

  // Keep the browser chooser in the original click's user activation. Retries
  // inside the dialog explicitly pass the selected brand instead.
  const openConnectionPrompt = useCallback(() => {
    void connectRealCube();
  }, [connectRealCube]);

  const requestFacelets = useCallback(async () => {
    const conn = connRef.current;
    if (conn) {
      await sendCubeCommand(conn, { type: "REQUEST_FACELETS" });
    }
  }, [sendCubeCommand]);

  const prepareCubeReset = useCallback((): CubeResetConfirmation | null => {
    const conn = connRef.current;
    if (!conn?.resetCubeState) return null;
    const reset = conn.resetCubeState.bind(conn);
    return {
      deviceName: conn.deviceName,
      async confirm() {
        if (connRef.current !== conn) return "connection-changed";
        try {
          await reset();
          return connRef.current === conn ? "success" : "unverified";
        } catch {
          return "unverified";
        }
      },
    };
  }, []);

  const subscribeMove = useCallback((handler: MoveHandler) => {
    moveHandlersRef.current.add(handler);
    return () => moveHandlersRef.current.delete(handler);
  }, []);

  const subscribeGyro = useCallback((handler: GyroHandler) => {
    gyroHandlersRef.current.add(handler);
    if (latestGyroRef.current) handler(latestGyroRef.current);
    return () => gyroHandlersRef.current.delete(handler);
  }, []);

  const subscribeFacelets = useCallback((handler: FaceletsHandler) => {
    faceletsHandlersRef.current.add(handler);
    return () => faceletsHandlersRef.current.delete(handler);
  }, []);

  const getVisualState = useCallback((): CubeVisualState => ({
    baseFacelets: visualBaseFaceletsRef.current,
    moves: rawVisualMovesSinceBaseRef.current.map((entry) => ({
      ...entry,
      move: mapMoveToOrientation(entry.rawMove, orientation),
    })),
  }), [orientation]);

  useEffect(() => {
    return () => {
      clearConnectionPromptTimer();
      void disconnectCube();
    };
  }, [clearConnectionPromptTimer, disconnectCube]);

  useEffect(() => {
    clearBatteryPollTimer();
    if (connectionState !== "connected") return;

    batteryPollTimerRef.current = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void requestBattery({ minIntervalMs: BATTERY_AUTO_MIN_INTERVAL_MS });
    }, BATTERY_POLL_INTERVAL_MS);

    return clearBatteryPollTimer;
  }, [clearBatteryPollTimer, connectionState, requestBattery]);

  const value = useMemo<CubeConnectionContextValue>(
    () => ({
      connectionState,
      connectionInfo,
      connectionPromptVisible,
      cubeBrands: SMART_CUBE_BRANDS,
      selectedCubeBrand,
      getFacelets,
      getVisualState,
      setSelectedCubeBrand,
      openConnectionPrompt,
      closeConnectionPrompt,
      connectRealCube,
      disconnectCube,
      requestBattery,
      requestFacelets,
      prepareCubeReset,
      resetGyro,
      getLatestGyro,
      getLiveTps,
      subscribeMove,
      subscribeGyro,
      subscribeFacelets,
    }),
    [
      connectionInfo,
      connectionPromptVisible,
      connectionState,
      selectedCubeBrand,
      setSelectedCubeBrand,
      openConnectionPrompt,
      closeConnectionPrompt,
      connectRealCube,
      disconnectCube,
      getFacelets,
      getLatestGyro,
      getLiveTps,
      requestFacelets,
      prepareCubeReset,
      resetGyro,
      requestBattery,
      subscribeFacelets,
      subscribeGyro,
      subscribeMove,
      getVisualState,
    ],
  );

  return (
    <CubeConnectionContext.Provider value={value}>
      <CubeTelemetryContext.Provider value={telemetryStore}>
        <CubeFaceletsContext.Provider value={faceletsStore}>{children}</CubeFaceletsContext.Provider>
      </CubeTelemetryContext.Provider>
    </CubeConnectionContext.Provider>
  );
}

export function useCubeConnection() {
  const value = useContext(CubeConnectionContext);
  if (!value) {
    throw new Error("useCubeConnection must be used inside CubeConnectionProvider");
  }
  return value;
}

export function useCubeTelemetry(enabled = true) {
  const store = useContext(CubeTelemetryContext);
  if (!store) throw new Error("useCubeTelemetry must be used inside CubeConnectionProvider");
  return useSyncExternalStore(enabled ? store.subscribe : noSubscription, store.getSnapshot, store.getServerSnapshot);
}

export function useCubeFacelets(enabled = true) {
  const store = useContext(CubeFaceletsContext);
  if (!store) throw new Error("useCubeFacelets must be used inside CubeConnectionProvider");
  return useSyncExternalStore(enabled ? store.subscribe : noSubscription, store.getSnapshot, store.getServerSnapshot);
}
