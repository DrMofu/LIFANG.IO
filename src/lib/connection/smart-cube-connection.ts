import { filter, map, share, type Observable } from "rxjs";
import {
  connectSmartCube as connectBluetoothCube,
  cubeTimestampCalcSkew,
  removeCachedMacForDevice,
  type SmartCubeConnection as BluetoothConnection,
} from "smartcube-web-bluetooth";
import type { ClientEnvironment } from "./client-environment";

export type SmartCubeCommand =
  | { type: "REQUEST_HARDWARE" }
  | { type: "REQUEST_FACELETS" }
  | { type: "REQUEST_BATTERY" };

export type SmartCubeMove = {
  timestamp?: number;
  face: number;
  direction: number;
  move: string;
  localTimestamp: number | null;
  cubeTimestamp: number | null;
  receiptTimeOnly?: true;
  recovered?: "inferred" | "history";
  clockDiscontinuity?: true;
  clockOrigin?: number;
  incomplete?: true;
};

export type SmartCubeEvent =
  | ({ type: "MOVE"; serial: number } & SmartCubeMove)
  | { type: "FACELETS"; serial: number; facelets: string; stateReset?: true; incomplete?: true; source?: "moves" | "device" | "cache" }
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

// Adapters emit URFDLB facelets (white up, green front) and chronological
// moves with a shared modulo-256 serial. Missing device time stays null.
export type SmartCubeConnection = {
  readonly deviceMAC?: string;
  readonly deviceName: string;
  readonly protocol: string;
  /** The protocol emits updated FACELETS alongside MOVE events. */
  readonly reportsFaceletsWithMoves?: boolean;
  readonly events$: Observable<SmartCubeEvent>;
  sendCommand(command: SmartCubeCommand): Promise<void>;
  resetCubeState?(): Promise<void>;
  calculateClockSkew?(moves: SmartCubeMove[]): number | null;
  disconnect(): Promise<void>;
};

// The automatic picker uses the library's entire registry. Manual choices only
// narrow discovery, leaving GATT matching and protocol negotiation to the library.
export const SMART_CUBE_BRANDS = [
  { id: "auto", label: "connection.autoDetect", prefixes: undefined },
  { id: "gan", label: "GAN", prefixes: ["GAN", "gan"] },
  { id: "moyu", label: "connection.moyu", prefixes: ["MHC", "WCU_", "^S", "AiCube"] },
  { id: "qiyi", label: "connection.qiyi", prefixes: ["QY-QYSC", "XMD-TornadoV4-i"] },
  { id: "xiaomi", label: "connection.xiaomi", prefixes: ["Mi Smart Magic Cube"] },
  { id: "giiker", label: "connection.giiker", prefixes: ["Gi", "Hi-"] },
  { id: "monster-go", label: "Monster Go", prefixes: ["MG"] },
  { id: "gocube", label: "GoCube", prefixes: ["GoCube"] },
  { id: "rubiks", label: "Rubik’s", prefixes: ["Rubiks"] },
] as const;

export type SmartCubeBrandId = (typeof SMART_CUBE_BRANDS)[number]["id"];

export function isSmartCubeBrandId(value: string): value is SmartCubeBrandId {
  return SMART_CUBE_BRANDS.some(brand => brand.id === value);
}

function createSession(connection: BluetoothConnection): SmartCubeConnection {
  const { deviceName, deviceMAC, protocol, capabilities } = connection;
  let serial = 0;
  const events$ = connection.events$.pipe(
    filter(event => event.type !== "FACELETS" || event.facelets.length === 54),
    map((event): SmartCubeEvent => {
      // Drivers without a device counter report the snapshot immediately after
      // the move. Count moves only, and reuse that serial for subsequent reads.
      if (event.type === "MOVE") {
        serial = event.serial ?? ((serial + 1) & 255);
        return { ...event, serial };
      }
      if (event.type !== "FACELETS") return event;
      serial = event.serial ?? serial;
      return { ...event, serial };
    }),
    share(),
  );

  return {
    deviceName,
    deviceMAC: deviceMAC || undefined,
    protocol: protocol.name,
    reportsFaceletsWithMoves: capabilities.reportsFaceletsWithMoves,
    events$,
    async sendCommand(command) {
      if (command.type === "REQUEST_BATTERY" && !capabilities.battery) return;
      if (command.type === "REQUEST_HARDWARE" && !capabilities.hardware) return;
      if (command.type === "REQUEST_FACELETS" && !capabilities.facelets) return;
      await connection.sendCommand(command);
    },
    resetCubeState: capabilities.reset ? connection.resetCubeState?.bind(connection) : undefined,
    calculateClockSkew(moves) {
      const timed = moves.filter(move => move.cubeTimestamp != null && move.localTimestamp != null);
      return timed.length > 10 ? cubeTimestampCalcSkew(timed) : null;
    },
    disconnect: () => connection.disconnect(),
  };
}

export { getCachedMacForDevice, normalizeMacAddress, removeCachedMacForDevice } from "smartcube-web-bluetooth";

export type CubeAddressRetry = { device: BluetoothDevice; macAddress?: string };
export type PairingPhase = "reading" | "connecting" | "testing" | "verifying";

export async function connectSmartCube(
  brandId: SmartCubeBrandId = "auto",
  options: {
    retry?: CubeAddressRetry;
    onDeviceSelected?: (device: BluetoothDevice) => void;
    onPhase?: (phase: PairingPhase) => void;
  } = {},
): Promise<SmartCubeConnection> {
  const brand = SMART_CUBE_BRANDS.find(option => option.id === brandId);
  if (!brand) throw new Error("Unsupported cube brand");
  const { retry, onDeviceSelected, onPhase } = options;
  const unsupportedSize = /^(gan(?:251ui|ic251)(?:[_-]|$)|WCU_MY22_)/i;
  if (retry && retry.macAddress === undefined) removeCachedMacForDevice(retry.device);
  const connection = await connectBluetoothCube({
    namePrefixes: brand.prefixes,
    device: retry?.device,
    macAddress: retry?.macAddress,
    onDeviceSelected(device) {
      if (unsupportedSize.test(device.name ?? "")) throw new Error("Unsupported cube size");
      onDeviceSelected?.(device);
    },
    enableAddressSearch: true,
    onStatus(message) {
      if (message.startsWith("Reading advertisements")) onPhase?.("reading");
      else if (message.startsWith("Connecting")) onPhase?.("connecting");
      else if (message.startsWith("Testing address")) onPhase?.("testing");
      else if (message.startsWith("Verifying connection")) onPhase?.("verifying");
    },
  });
  // LiFang's renderer and practice sessions require 54 stickers.
  if (unsupportedSize.test(connection.deviceName)) {
    await connection.disconnect();
    throw new Error("Unsupported cube size");
  }
  return createSession(connection);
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
  if (/advertisement monitoring unavailable/i.test(message)) return "advertisements";
  if (/Timed out waiting for (a valid cube state|cube data)|check the Bluetooth MAC address/i.test(message)) return "verification";
  if (/Unable to determine .*MAC address/i.test(message)) return "mac";
  if (/unsupported cube|wrong or unsupported|doesn't match any registered smartcube protocol|Can't find target BLE services|no (?:characteristics?|services?) matching/i.test(message)) return "device";
  if (/NetworkError|GATT|startNotifications|Bluetooth.*(connect|service)|connection is closed/i.test(message)) return "bluetooth";
  if (/NotFoundError|User cancel+ed|No device selected/i.test(message)) return "selection";
  return "unknown";
}
