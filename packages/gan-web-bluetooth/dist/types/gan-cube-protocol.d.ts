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
    /** Edge Permutation: 12 elements, values from 0 to 11 */
    EP: Array<number>;
    /** Edge Orientation: 12 elements, values from 0 to 1 */
    EO: Array<number>;
};
/**
 * Facelets event
 */
type GanCubeFaceletsEvent = {
    type: "FACELETS";
    /** This snapshot verified an explicit reset of the device state. */
    stateReset?: true;
    /** Serial number, value range 0-255, increased in a circle on each facelets state change */
    serial: number;
    /** Cube facelets state in the Kociemba notation like "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB" */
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
    /** Reset the device and verify its new state before publishing a FACELETS event. */
    resetCubeState(): Promise<void>;
    /** Close this connection */
    disconnect(): Promise<void>;
}
/** Raw connection interface for internal use */
interface GanCubeRawConnection {
    sendCommandMessage(message: Uint8Array): Promise<void>;
    requestFaceletsAudit(isStable: () => boolean): Promise<void>;
    disconnect(): Promise<void>;
}
/** Protocol Driver interface */
interface GanProtocolDriver {
    /** Create binary command message for cube device */
    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined;
    /** Handle binary event messages from cube device */
    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, receivedAt: number, faceletsUse: GanFaceletsUse): Promise<GanCubeEvent[]>;
    /** Stop driver-owned timers and pending recovery work */
    dispose?(): void;
}
type GanFaceletsUse = (facelets: string) => "live" | "audit" | "stable-audit" | "reset" | "ignore";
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
    private commandQueue;
    private stateEventQueue;
    private faceletsQueue;
    private notificationCount;
    private faceletsRead;
    private faceletsReplyMissing;
    private resetting;
    private disconnected;
    private constructor();
    static create(device: BluetoothDeviceWithMAC, commandCharacteristic: BluetoothRemoteGATTCharacteristic, stateCharacteristic: BluetoothRemoteGATTCharacteristic, encrypter: GanCubeEncrypter, driver: GanProtocolDriver): Promise<GanCubeConnection>;
    get deviceName(): string;
    get deviceMAC(): string;
    sendCommandMessage(message: Uint8Array, beforeWrite?: () => void): Promise<void>;
    private enqueueFacelets;
    private readFacelets;
    requestFaceletsAudit(isStable: () => boolean): Promise<void>;
    resetCubeState(): Promise<void>;
    onStateUpdate: (evt: Event) => void;
    onDisconnect: () => Promise<any>;
    private writeCubeCommand;
    sendCubeCommand(command: GanCubeCommand): Promise<void>;
    disconnect(): Promise<void>;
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
declare class GanGen2ProtocolDriver implements GanProtocolDriver {
    private lastSerial;
    private lastMoveTimestamp;
    private cubeTimestamp;
    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined;
    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, receivedAt: number, faceletsUse: GanFaceletsUse): Promise<GanCubeEvent[]>;
}
/**
 * Driver implementation for GAN Gen3 protocol, supported cubes:
 *  - GAN356 i Carry 2
 */
declare class GanGen3ProtocolDriver implements GanProtocolDriver {
    private serial;
    private lastSerial;
    private lastLocalTimestamp;
    private moveBuffer;
    private historyRequestPending;
    private predictedState;
    private recoveryAuditor;
    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined;
    /** Private cube command for requesting move history */
    private requestMoveHistory;
    /**
     * Evict move events from FIFO buffer until missing move event detected
     * In case of missing move, and if connection is provided, submit request for move history to fill gap in buffer
     */
    private evictMoveBuffer;
    /**
     * Check if circular serial number (modulo 256) fits into (start,end) serial number range.
     * By default range is open, set closedStart / closedEnd to make it closed.
     */
    private isSerialInRange;
    /** Used to inject missed moves to FIFO buffer */
    private injectMissedMoveToBuffer;
    /** Used in response to periodic facelets event to check if any moves missed */
    private checkIfMoveMissed;
    /** Recover a single missed move directly from the authoritative cube state when possible. */
    private recoverMissedMoves;
    dispose(): void;
    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, receivedAt: number, faceletsUse: GanFaceletsUse): Promise<GanCubeEvent[]>;
}
/**
 * Driver implementation for GAN Gen4 protocol, supported cubes:
 *  - GAN12 ui Maglev
 *  - GAN14 ui FreePlay
 */
declare class GanGen4ProtocolDriver implements GanProtocolDriver {
    private serial;
    private lastSerial;
    private lastLocalTimestamp;
    private moveBuffer;
    private historyRequestPending;
    private predictedState;
    private recoveryAuditor;
    private hwInfo;
    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined;
    /** Private cube command for requesting move history */
    private requestMoveHistory;
    /**
     * Evict move events from FIFO buffer until missing move event detected
     * In case of missing move, and if connection is provided, submit request for move history to fill gap in buffer
     */
    private evictMoveBuffer;
    /**
     * Check if circular serial number (modulo 256) fits into (start,end) serial number range.
     * By default range is open, set closedStart / closedEnd to make it closed.
     */
    private isSerialInRange;
    /** Used to inject missed moves to FIFO buffer */
    private injectMissedMoveToBuffer;
    /** Used in response to periodic facelets event to check if any moves missed */
    private checkIfMoveMissed;
    /** Recover a single missed move directly from the authoritative cube state when possible. */
    private recoverMissedMoves;
    dispose(): void;
    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, receivedAt: number, faceletsUse: GanFaceletsUse): Promise<GanCubeEvent[]>;
}
export type { BluetoothDeviceWithMAC, GanCubeConnection, GanCubeEvent, GanCubeCommand, GanCubeMove, GanProtocolDriver };
export { GanCubeClassicConnection, GanGen2ProtocolDriver, GanGen3ProtocolDriver, GanGen4ProtocolDriver };
//# sourceMappingURL=gan-cube-protocol.d.ts.map