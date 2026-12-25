import { GanCubeEncrypter } from './gan-cube-encrypter';
import { Observable, Subject } from 'rxjs';
/** Command for requesting information about GAN Smart Cube hardware  */
type GanCubeReqHardwareCommand = {
    type: "REQUEST_HARDWARE";
};
/** Command for requesting information about current facelets state  */
type GanCubeReqFaceletsCommand = {
    type: "REQUEST_FACELETS";
};
/** Command for requesting information about current battery level  */
type GanCubeReqBatteryCommand = {
    type: "REQUEST_BATTERY";
};
/** Command for resetting GAN Smart Cube internal facelets state to solved state */
type GanCubeReqResetCommand = {
    type: "REQUEST_RESET";
};
/** Command message */
type GanCubeCommand = GanCubeReqHardwareCommand | GanCubeReqFaceletsCommand | GanCubeReqBatteryCommand | GanCubeReqResetCommand;
/**
 * Representation of GAN Smart Cube move
 */
type GanCubeMove = {
    /** Face: 0 - U, 1 - R, 2 - F, 3 - D, 4 - L, 5 - B */
    face: number;
    /** Face direction: 0 - CW, 1 - CCW */
    direction: number;
    /** Cube move in common string notation, like R' or U */
    move: string;
    /** Timestamp according to host device clock, null in case if bluetooth event was missed and recovered */
    localTimestamp: number | null;
    /** Timestamp according to cube internal clock, for some cube models may be null in case if bluetooth event was missed and recovered */
    cubeTimestamp: number | null;
};
/**
 * Move event
 */
type GanCubeMoveEvent = {
    type: "MOVE";
    recovered?: 'history' | 'inferred';
    incomplete?: true;
    clockDiscontinuity?: true;
    /** Relative counter at a lost interval, usable only as the start of a new span. */
    clockOrigin?: number;
    /** Serial number, value range 0-255, increased in a circle on each facelets state change */
    serial: number;
} & GanCubeMove;
/**
 * Representation of GAN Smart Cube facelets state
 */
type GanCubeState = {
    /** Corner Permutation: 8 elements, values from 0 to 7 */
    CP: Array<number>;
    /** Corner Orientation: 8 elements, values from 0 to 2 */
    CO: Array<number>;
    /** Edge Permutation: 12 elements, values from 0 to 11; empty for 2x2 */
    EP: Array<number>;
    /** Edge Orientation: 12 elements, values from 0 to 1; empty for 2x2 */
    EO: Array<number>;
};
/**
 * Facelets event
 */
type GanCubeFaceletsEvent = {
    type: "FACELETS";
    stateReset?: true;
    incomplete?: true;
    /** Serial number, value range 0-255, increased in a circle on each facelets state change */
    serial: number;
    /** Cube facelets state (24 characters for 2x2) in the Kociemba notation like "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB" */
    facelets: string;
    /** Cube state representing corners and edges orientation and permutation */
    state: GanCubeState;
};
/**
 * Quaternion to represent orientation
 */
type GanCubeOrientationQuaternion = {
    x: number;
    y: number;
    z: number;
    w: number;
};
/**
 * Representation of angular velocity by axes
 */
type GanCubeAngularVelocity = {
    x: number;
    y: number;
    z: number;
};
/**
 * Gyroscope event
 */
type GanCubeGyroEvent = {
    type: "GYRO";
    /** Cube orientation quaternion, uses Right-Handed coordinate system, +X - Red, +Y - Blue, +Z - White */
    quaternion: GanCubeOrientationQuaternion;
    /** Cube angular velocity over current ODR time frame */
    velocity?: GanCubeAngularVelocity;
};
/**
 * Battery event
 */
type GanCubeBatteryEvent = {
    type: "BATTERY";
    /** Current battery level in percent */
    batteryLevel: number;
};
/**
 * Hardware event
 */
type GanCubeHardwareEvent = {
    type: "HARDWARE";
    /** Internal cube hardware device model name */
    hardwareName?: string;
    /** Software/Firmware version of the cube */
    softwareVersion?: string;
    /** Hardware version of the cube */
    hardwareVersion?: string;
    /** Production Date of the cube */
    productDate?: string;
    /** Is gyroscope supported by this cube model */
    gyroSupported?: boolean;
};
/**
 * Disconnect event
 */
type GanCubeDisconnectEvent = {
    type: "DISCONNECT";
};
/** All possible event message types */
type GanCubeEventMessage = GanCubeMoveEvent | GanCubeFaceletsEvent | GanCubeGyroEvent | GanCubeBatteryEvent | GanCubeHardwareEvent | GanCubeDisconnectEvent;
/** Cube event / response to command */
type GanCubeEvent = {
    timestamp: number;
} & GanCubeEventMessage;
/** Extention to the BluetoothDevice for storing and accessing device MAC address */
interface BluetoothDeviceWithMAC extends BluetoothDevice {
    mac?: string;
}
/**
 * Connection object representing connection API and state
 */
interface GanCubeConnection {
    /** Connected Bluetooth cube device name */
    readonly deviceName: string;
    /** Connected Bluetoooth cube device MAC address */
    readonly deviceMAC: string;
    /** RxJS Subject to subscribe for cube event messages */
    events$: Observable<GanCubeEvent>;
    /** Method to send command to the cube */
    sendCubeCommand(command: GanCubeCommand): Promise<void>;
    resetCubeState?(): Promise<void>;
    /** Close this connection */
    disconnect(): Promise<void>;
}
/** Raw connection interface for internal use */
interface GanCubeRawConnection {
    sendCommandMessage(message: Uint8Array): Promise<void>;
    requestFaceletsAudit?(isStable: () => boolean): Promise<void>;
    publishEvents?(events: GanCubeEvent[]): void;
    disconnect(): Promise<void>;
}
/** Protocol Driver interface */
interface GanProtocolDriver {
    /** After an explicit hardware reset, take the next snapshot as the new counter baseline. */
    resetMoveTracking(): void;
    /** Create binary command message for cube device */
    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined;
    /** Handle binary event messages from cube device */
    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, receivedAt?: number, faceletsUse?: GanFaceletsUse): GanCubeEvent[] | Promise<GanCubeEvent[]>;
    dispose?(): void;
}
type GanFaceletsUse = (facelets: string) => "live" | "audit" | "stable-audit" | "reset" | "ignore";
/** Optional hooks for {@link GanCubeClassicConnection.create}. */
export type GanClassicConnectionOptions = {
    /** If set, decrypted payloads that fail this check are dropped (wrong MAC / noise). */
    validateDecrypted?: (plaintext: Uint8Array) => boolean;
};
/**
 * Implementation of classic command/response connection with GAN Smart Cube device
 */
declare class GanCubeClassicConnection implements GanCubeConnection, GanCubeRawConnection {
    device: BluetoothDeviceWithMAC;
    commandCharacteristic: BluetoothRemoteGATTCharacteristic;
    stateCharacteristic: BluetoothRemoteGATTCharacteristic;
    encrypter: GanCubeEncrypter;
    driver: GanProtocolDriver;
    events$: Subject<GanCubeEvent>;
    private readonly validateDecrypted?;
    private readonly writeQueue;
    private readonly stateEventQueue;
    private processingEvents;
    private faceletsQueue;
    private notificationCount;
    private faceletsRead;
    private faceletsReplyMissing;
    private resetting;
    private readonly resetEvents;
    private disconnected;
    private queuedLiveRead;
    private constructor();
    static create(device: BluetoothDeviceWithMAC, commandCharacteristic: BluetoothRemoteGATTCharacteristic, stateCharacteristic: BluetoothRemoteGATTCharacteristic, encrypter: GanCubeEncrypter, driver: GanProtocolDriver, options?: GanClassicConnectionOptions): Promise<GanCubeConnection>;
    get deviceName(): string;
    get deviceMAC(): string;
    sendCommandMessage(message: Uint8Array, beforeWrite?: () => void): Promise<void>;
    private enqueueFacelets;
    private readFacelets;
    requestFaceletsAudit(isStable: () => boolean): Promise<void>;
    resetCubeState(): Promise<void>;
    publishEvents(events: GanCubeEvent[]): void;
    onStateUpdate: (evt: Event) => void;
    private drainNotifications;
    onDisconnect: () => Promise<void>;
    private writeCubeCommand;
    sendCubeCommand(command: GanCubeCommand): Promise<void>;
    disconnect(): Promise<void>;
}
/**
 * View for binary protocol messages allowing to retrieve from message arbitrary length bit words
 */
declare class GanProtocolMessageView {
    private bits;
    constructor(message: Uint8Array);
    getBitWord(startBit: number, bitLength: number, littleEndian?: boolean): number;
}
type TimedTurn = GanCubeMoveEvent & {
    timestamp: number;
};
type DeviceState = GanCubeFaceletsEvent & {
    timestamp: number;
};
/** GAN state reports and turns share a counter. Never advance the published
 * turn cursor on a snapshot until overlapping turns have had a chance to arrive. */
declare abstract class GanTurnTracker {
    private readonly generation;
    protected lastSerial: number;
    protected predicted: string | null;
    private readonly audit;
    private readonly ahead;
    private readonly buffered;
    private latest;
    private requesting;
    private unresolved;
    constructor(generation: 2 | 3 | 4);
    dispose(): void;
    resetMoveTracking(): void;
    protected checkAfterIdle(conn: GanCubeRawConnection): void;
    protected acceptTurn(turn: TimedTurn): void;
    protected acceptSnapshot(conn: GanCubeRawConnection, state: DeviceState, faceletsUse: GanFaceletsUse): GanCubeEvent[];
    private recoverSnapshot;
    private requestHistory;
    protected bufferTurn(turn: TimedTurn): boolean;
    protected drain(conn: GanCubeRawConnection): TimedTurn[];
    protected parseHistory(conn: GanCubeRawConnection, msg: GanProtocolMessageView, dataLength: number, timestamp: number): GanCubeEvent[];
}
/**
 * Driver implementation for GAN Gen2 protocol, supported cubes:
 *  - GAN Mini ui FreePlay
 *  - GAN12 ui FreePlay
 *  - GAN12 ui
 *  - GAN356 i Carry S
 *  - GAN356 i Carry
 *  - GAN356 i 3
 *  - Monster Go 3Ai
 */
declare class GanGen2ProtocolDriver extends GanTurnTracker implements GanProtocolDriver {
    private cubeTimestamp;
    private lastTimedSerial;
    constructor();
    resetMoveTracking(): void;
    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined;
    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, timestamp?: number, faceletsUse?: GanFaceletsUse): GanCubeEvent[];
}
/**
 * Driver implementation for GAN Gen3 protocol, supported cubes:
 *  - GAN356 i Carry 2
 */
declare class GanGen3ProtocolDriver extends GanTurnTracker implements GanProtocolDriver {
    constructor();
    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined;
    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, timestamp?: number, faceletsUse?: GanFaceletsUse): GanCubeEvent[];
}
/**
 * Driver implementation for GAN Gen4 protocol, supported cubes:
 *  - GAN12 ui Maglev
 *  - GAN14 ui FreePlay
 *  - GAN 251 UI (2x2)
 */
declare class GanGen4ProtocolDriver extends GanTurnTracker implements GanProtocolDriver {
    private readonly cubeSize;
    constructor(cubeSize?: 2 | 3);
    private hwInfo;
    /** Set when we have seen at least one 0xEC GYRO packet this connection (not cleared on REQUEST_HARDWARE). */
    private gyroObserved;
    /** Set when a full HARDWARE snapshot was emitted for the current hwInfo assembly; reset when REQUEST_HARDWARE clears hwInfo. */
    private hardwareInfoEmitted;
    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined;
    private buildHardwareEvent;
    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, timestamp?: number, faceletsUse?: GanFaceletsUse): GanCubeEvent[];
}
export type { BluetoothDeviceWithMAC, GanCubeConnection, GanCubeEvent, GanCubeCommand, GanCubeMove, GanProtocolDriver };
export { GanCubeClassicConnection, GanGen2ProtocolDriver, GanGen3ProtocolDriver, GanGen4ProtocolDriver };
//# sourceMappingURL=gan-cube-protocol.d.ts.map