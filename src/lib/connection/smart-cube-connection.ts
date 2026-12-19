import type { Observable } from "rxjs";
import type { GanCubeMove } from "gan-web-bluetooth";
import type { ClientEnvironment } from "./client-environment";

export const SMART_CUBE_BRANDS = [
  {
    id: "gan",
    name: "GAN",
    protocol: "GAN BLE",
  },
] as const;

export type SmartCubeBrandId = (typeof SMART_CUBE_BRANDS)[number]["id"];
export type SmartCubeBrand = (typeof SMART_CUBE_BRANDS)[number];

export type SmartCubeCommand =
  | { type: "REQUEST_HARDWARE" }
  | { type: "REQUEST_FACELETS" }
  | { type: "REQUEST_BATTERY" }
  | { type: "REQUEST_RESET" };

export type SmartCubeMove = {
  timestamp?: number;
  face: number;
  direction: number;
  move: string;
  localTimestamp: number | null;
  cubeTimestamp: number | null;
};

export type SmartCubeEvent =
  | ({ type: "MOVE"; serial: number } & SmartCubeMove)
  | { type: "FACELETS"; serial: number; facelets: string; stateReset?: true }
  | {
      type: "GYRO";
      quaternion: { x: number; y: number; z: number; w: number };
      velocity?: { x: number; y: number; z: number };
    }
  | { type: "BATTERY"; batteryLevel: number }
  | {
      type: "HARDWARE";
      hardwareName?: string;
      softwareVersion?: string;
      hardwareVersion?: string;
      productDate?: string;
      gyroSupported?: boolean;
    }
  | { type: "DISCONNECT" };

export type SmartCubeConnection = {
  readonly brand: SmartCubeBrand;
  readonly deviceName: string;
  readonly deviceId: string;
  readonly events$: Observable<SmartCubeEvent>;
  sendCommand(command: SmartCubeCommand): Promise<void>;
  resetCubeState(): Promise<void>;
  calculateClockSkew(moves: SmartCubeMove[]): number | null;
  disconnect(): Promise<void>;
};

type SmartCubeProtocolAdapter = {
  readonly brand: SmartCubeBrand;
  connect(): Promise<SmartCubeConnection>;
};

const ganAdapter: SmartCubeProtocolAdapter = {
  brand: SMART_CUBE_BRANDS[0],
  async connect() {
    const { connectGanCube, cubeTimestampCalcSkew } = await import("gan-web-bluetooth");
    const connection = await connectGanCube();

    return {
      brand: this.brand,
      deviceName: connection.deviceName,
      deviceId: connection.deviceMAC,
      events$: connection.events$ as Observable<SmartCubeEvent>,
      sendCommand(command) {
        return connection.sendCubeCommand(command);
      },
      resetCubeState() {
        return connection.resetCubeState();
      },
      calculateClockSkew(moves) {
        if (moves.length <= 10) return null;
        return cubeTimestampCalcSkew(moves as GanCubeMove[]);
      },
      disconnect() {
        return connection.disconnect();
      },
    };
  },
};

const SMART_CUBE_ADAPTERS: Record<SmartCubeBrandId, SmartCubeProtocolAdapter> = {
  gan: ganAdapter,
};

export function isSmartCubeBrandId(value: string): value is SmartCubeBrandId {
  return value in SMART_CUBE_ADAPTERS;
}

export function getSmartCubeBrand(brandId: SmartCubeBrandId): SmartCubeBrand {
  return SMART_CUBE_ADAPTERS[brandId].brand;
}

export function connectSmartCube(brandId: SmartCubeBrandId): Promise<SmartCubeConnection> {
  return SMART_CUBE_ADAPTERS[brandId].connect();
}

export function classifyCubeConnectionError(message: string, environment?: ClientEnvironment | null) {
  if (environment?.status === "insecure" || /安全上下文|secure context/i.test(message)) return "insecure";
  if (environment?.status === "unsupported" || /不支持 Web Bluetooth/.test(message)) {
    if (environment && /^(iOS|iPadOS)$/.test(environment.os) && !/^Bluefy\b/i.test(environment.browser)) {
      return "bluefy";
    }
    return "unsupported";
  }
  if (/SecurityError|NotAllowedError|permission|access denied/i.test(message)) return "permission";
  if (environment?.status === "unavailable" || /Bluetooth (?:adapter )?(?:is )?not available|Bluetooth is turned off/i.test(message)) return "unavailable";
  if (/Unable to determine cube MAC address/i.test(message)) return "mac";
  if (/unsupported cube|wrong or unsupported|Can't find target BLE services|no (?:characteristics?|services?) matching/i.test(message)) return "device";
  if (/NetworkError|GATT|startNotifications|Bluetooth.*(connect|service)|connection is closed/i.test(message)) return "bluetooth";
  if (/NotFoundError|User cancel+ed|No device selected/i.test(message)) return "selection";
  return "unknown";
}
