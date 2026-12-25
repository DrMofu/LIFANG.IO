import { Observable } from 'rxjs';
type SmartCubeMoveEvent = {
    type: "MOVE";
    /** Device move counter, when available. */
    serial?: number;
    face: number;
    direction: number;
    move: string;
    localTimestamp: number | null;
    cubeTimestamp: number | null;
    /** The protocol supplies no turn clock, even for live moves. */
    receiptTimeOnly?: true;
    /** A real device history entry or a uniquely inferred missing quarter turn. */
    recovered?: 'history' | 'inferred';
    /** A relative hardware clock lost an interval. Do not span this boundary. */
    clockDiscontinuity?: true;
    /** Relative counter after a lost interval. Only valid for measuring later turns. */
    clockOrigin?: number;
    /** Earlier turns could not be reconstructed reliably. */
    incomplete?: true;
};
type SmartCubeFaceletsEvent = {
    type: "FACELETS";
    /** Device snapshot versus a state computed from move aliases. */
    source?: "device" | "moves" | "cache";
    incomplete?: true;
    stateReset?: true;
    serial?: number;
    /** URFDLB face order, row-major: 24 characters for 2x2, 54 for 3x3. */
    facelets: string;
};
type SmartCubeGyroEvent = {
    type: "GYRO";
    quaternion: {
        x: number;
        y: number;
        z: number;
        w: number;
    };
    velocity?: {
        x: number;
        y: number;
        z: number;
    };
};
type SmartCubeBatteryEvent = {
    type: "BATTERY";
    batteryLevel: number;
};
type SmartCubeProtocolInfo = {
    id: string;
    name: string;
};
type SmartCubeHardwareEvent = {
    type: "HARDWARE";
    hardwareName?: string;
    softwareVersion?: string;
    hardwareVersion?: string;
    productDate?: string;
    gyroSupported?: boolean;
};
type SmartCubeDisconnectEvent = {
    type: "DISCONNECT";
};
type SmartCubeEventMessage = SmartCubeMoveEvent | SmartCubeFaceletsEvent | SmartCubeGyroEvent | SmartCubeBatteryEvent | SmartCubeHardwareEvent | SmartCubeDisconnectEvent;
type SmartCubeEvent = {
    timestamp: number;
} & SmartCubeEventMessage;
type SmartCubeCommand = {
    type: "REQUEST_FACELETS";
} | {
    type: "REQUEST_BATTERY";
} | {
    type: "REQUEST_HARDWARE";
} | {
    type: "REQUEST_RESET";
};
interface SmartCubeCapabilities {
    gyroscope: boolean;
    battery: boolean;
    facelets: boolean;
    hardware: boolean;
    reset: boolean;
    /** Emit a snapshot with every turn without requiring host-side prediction. */
    reportsFaceletsWithMoves?: boolean;
    /** Opt in to a real device read after this many quiet milliseconds. */
    auditMs?: number;
    /** Optional state check during long bursts without idle gaps. */
    auditEveryMoves?: number;
}
interface SmartCubeConnection {
    readonly deviceName: string;
    readonly deviceMAC: string;
    readonly protocol: SmartCubeProtocolInfo;
    readonly capabilities: SmartCubeCapabilities;
    events$: Observable<SmartCubeEvent>;
    sendCommand(command: SmartCubeCommand): Promise<void>;
    /** Only implemented when an isolated, verified readback is available. */
    resetCubeState?(): Promise<void>;
    disconnect(): Promise<void>;
}
type MacAddressProvider = (device: BluetoothDevice, isFallbackCall?: boolean) => Promise<string | null>;
export type { SmartCubeEvent, SmartCubeEventMessage, SmartCubeMoveEvent, SmartCubeFaceletsEvent, SmartCubeGyroEvent, SmartCubeBatteryEvent, SmartCubeProtocolInfo, SmartCubeHardwareEvent, SmartCubeDisconnectEvent, SmartCubeCommand, SmartCubeCapabilities, SmartCubeConnection, MacAddressProvider };
//# sourceMappingURL=types.d.ts.map