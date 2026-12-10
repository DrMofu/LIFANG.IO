
import { now, toKociembaFacelets } from './utils';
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
type GanCubeEvent = { timestamp: number } & GanCubeEventMessage;

/** Extention to the BluetoothDevice for storing and accessing device MAC address */
interface BluetoothDeviceWithMAC extends BluetoothDevice {
    mac?: string;
};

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

/** Calculate sum of all numbers in array */
const sum: (arr: Array<number>) => number = arr => arr.reduce((a, v) => a + v, 0);

const MOVE_RECOVERY_AUDIT_IDLE_MS = 100;
const FACELETS_TIMEOUT_MS = 1000;
const RESET_TIMEOUT_MS = 3000;
const SOLVED_FACELETS = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";

type GanFaceletsUse = (facelets: string) => "live" | "audit" | "stable-audit" | "reset" | "ignore";
type GanFaceletsRequest = { type: "live" | "reset" } | { type: "audit"; isStable: () => boolean };
type PendingFaceletsRead = {
    request: GanFaceletsRequest;
    afterNotification: number;
    finish: (error?: Error) => void;
};

type GanCubeMoveTransform = {
    CP: Array<number>;
    CO: Array<number>;
    EP: Array<number>;
    EO: Array<number>;
};

const GAN_CUBE_MOVE_TRANSFORMS: Array<GanCubeMoveTransform> = [
    { // U
        CP: [3, 0, 1, 2, 4, 5, 6, 7],
        CO: [0, 0, 0, 0, 0, 0, 0, 0],
        EP: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
        EO: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    },
    { // R
        CP: [4, 1, 2, 0, 7, 5, 6, 3],
        CO: [2, 0, 0, 1, 1, 0, 0, 2],
        EP: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
        EO: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    },
    { // F
        CP: [1, 5, 2, 3, 0, 4, 6, 7],
        CO: [1, 2, 0, 0, 2, 1, 0, 0],
        EP: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
        EO: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0]
    },
    { // D
        CP: [0, 1, 2, 3, 5, 6, 7, 4],
        CO: [0, 0, 0, 0, 0, 0, 0, 0],
        EP: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
        EO: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    },
    { // L
        CP: [0, 2, 6, 3, 4, 1, 5, 7],
        CO: [0, 1, 2, 0, 0, 2, 1, 0],
        EP: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
        EO: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    },
    { // B
        CP: [0, 1, 3, 7, 4, 5, 2, 6],
        CO: [0, 0, 1, 2, 0, 0, 2, 1],
        EP: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
        EO: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]
    }
];

function cloneCubeState(state: GanCubeState): GanCubeState {
    return {
        CP: state.CP.slice(),
        CO: state.CO.slice(),
        EP: state.EP.slice(),
        EO: state.EO.slice()
    };
}

function applyClockwiseMoveToCubeState(state: GanCubeState, face: number): GanCubeState {
    const move = GAN_CUBE_MOVE_TRANSFORMS[face];
    return {
        CP: move.CP.map(position => state.CP[position]),
        CO: move.CP.map((position, index) => (state.CO[position] + move.CO[index]) % 3),
        EP: move.EP.map(position => state.EP[position]),
        EO: move.EP.map((position, index) => (state.EO[position] + move.EO[index]) % 2)
    };
}

function applyMoveToCubeState(state: GanCubeState, face: number, direction: number): GanCubeState {
    let result = cloneCubeState(state);
    const turns = direction == 0 ? 1 : 3;
    for (let i = 0; i < turns; i++) {
        result = applyClockwiseMoveToCubeState(result, face);
    }
    return result;
}

function cubeStatesEqual(left: GanCubeState, right: GanCubeState): boolean {
    return left.CP.every((value, index) => value == right.CP[index])
        && left.CO.every((value, index) => value == right.CO[index])
        && left.EP.every((value, index) => value == right.EP[index])
        && left.EO.every((value, index) => value == right.EO[index]);
}

function inferSingleMissingMove(before: GanCubeState, after: GanCubeState): { face: number; direction: number; move: string } | null {
    var candidate: { face: number; direction: number; move: string } | null = null;
    for (let face = 0; face < 6; face++) {
        for (let direction = 0; direction < 2; direction++) {
            if (!cubeStatesEqual(applyMoveToCubeState(before, face, direction), after))
                continue;
            if (candidate)
                return null;
            candidate = {
                face: face,
                direction: direction,
                move: "URFDLB".charAt(face) + (direction == 1 ? "'" : "")
            };
        }
    }
    return candidate;
}

/** Trailing-edge facelets audit used to detect a missing final MOVE notification. */
class GanMoveRecoveryAuditor {

    private generation = 0;
    private idleTimer: ReturnType<typeof setTimeout> | null = null;
    private inFlight = false;
    private queuedRequest: ((isStable: () => boolean) => Promise<void>) | null = null;
    private queuedReady = false;

    noteMove(request: (isStable: () => boolean) => Promise<void>) {
        this.generation++;
        this.queuedRequest = request;
        this.queuedReady = false;
        if (this.idleTimer != null)
            clearTimeout(this.idleTimer);
        this.idleTimer = setTimeout(() => {
            this.idleTimer = null;
            this.queuedReady = true;
            this.beginAuditIfReady();
        }, MOVE_RECOVERY_AUDIT_IDLE_MS);
    }

    dispose() {
        if (this.idleTimer != null)
            clearTimeout(this.idleTimer);
        this.idleTimer = null;
        this.generation++;
        this.queuedRequest = null;
        this.queuedReady = false;
    }

    private beginAuditIfReady() {
        if (this.inFlight || !this.queuedReady || !this.queuedRequest)
            return;
        const request = this.queuedRequest;
        const generation = this.generation;
        this.queuedRequest = null;
        this.queuedReady = false;
        this.inFlight = true;
        void request(() => generation == this.generation).catch(() => { }).finally(() => {
            this.inFlight = false;
            this.beginAuditIfReady();
        });
    }

}

/**
 * Implementation of classic command/response connection with GAN Smart Cube device
 */
class GanCubeClassicConnection implements GanCubeConnection, GanCubeRawConnection {

    device: BluetoothDeviceWithMAC;
    commandCharacteristic: BluetoothRemoteGATTCharacteristic;
    stateCharacteristic: BluetoothRemoteGATTCharacteristic;

    encrypter: GanCubeEncrypter;
    driver: GanProtocolDriver;

    events$: Subject<GanCubeEvent>;

    private commandQueue: Promise<void> = Promise.resolve();
    private stateEventQueue: Promise<void> = Promise.resolve();
    private faceletsQueue: Promise<void> = Promise.resolve();
    private notificationCount = 0;
    private faceletsRead: PendingFaceletsRead | null = null;
    private faceletsReplyMissing = false;
    private resetting = false;
    private disconnected = false;

    private constructor(
        device: BluetoothDeviceWithMAC,
        commandCharacteristic: BluetoothRemoteGATTCharacteristic,
        stateCharacteristic: BluetoothRemoteGATTCharacteristic,
        encrypter: GanCubeEncrypter,
        driver: GanProtocolDriver
    ) {
        this.device = device;
        this.commandCharacteristic = commandCharacteristic;
        this.stateCharacteristic = stateCharacteristic;
        this.encrypter = encrypter;
        this.driver = driver;
        this.events$ = new Subject<GanCubeEvent>();
    }

    public static async create(
        device: BluetoothDeviceWithMAC,
        commandCharacteristic: BluetoothRemoteGATTCharacteristic,
        stateCharacteristic: BluetoothRemoteGATTCharacteristic,
        encrypter: GanCubeEncrypter,
        driver: GanProtocolDriver
    ): Promise<GanCubeConnection> {
        var conn = new GanCubeClassicConnection(device, commandCharacteristic, stateCharacteristic, encrypter, driver);
        conn.device.addEventListener('gattserverdisconnected', conn.onDisconnect);
        conn.stateCharacteristic.addEventListener('characteristicvaluechanged', conn.onStateUpdate);
        await conn.stateCharacteristic.startNotifications();
        return conn;
    }

    get deviceName(): string {
        return this.device.name || "GAN-XXXX";
    }

    get deviceMAC(): string {
        return this.device.mac || "00:00:00:00:00:00";
    }

    async sendCommandMessage(message: Uint8Array, beforeWrite?: () => void): Promise<void> {
        var encryptedMessage = this.encrypter.encrypt(message);
        const operation = this.commandQueue.catch(() => { }).then(async () => {
            if (this.disconnected)
                throw new Error('Cube connection is closed');
            beforeWrite?.();
            await this.commandCharacteristic.writeValue(encryptedMessage);
        });
        this.commandQueue = operation.catch(() => { });
        return operation;
    }

    // GAN FACELETS replies have no request ID. Keep audits, ordinary reads, and reset
    // verification on the same queue while other commands can still be written.
    private enqueueFacelets(read: () => Promise<void>): Promise<void> {
        const operation = this.faceletsQueue.then(read);
        this.faceletsQueue = operation.catch(() => { });
        return operation;
    }

    private readFacelets(request: GanFaceletsRequest, onWritten?: () => void): Promise<void> {
        if (this.disconnected)
            return Promise.reject(new Error('Cube connection is closed'));

        return new Promise((resolve, reject) => {
            const read: PendingFaceletsRead = {
                request,
                afterNotification: Infinity,
                finish: (error) => {
                    if (this.faceletsRead !== read)
                        return;
                    this.faceletsRead = null;
                    clearTimeout(timeout);
                    if (error) reject(error);
                    else resolve();
                },
            };
            const failRead = (error: unknown) => {
                if (this.faceletsRead !== read)
                    return;
                if (Number.isFinite(read.afterNotification))
                    this.faceletsReplyMissing = true;
                read.finish(error instanceof Error ? error : new Error('Cube command write failed'));
            };
            const timeout = setTimeout(() => failRead(new Error('Cube did not reply to the facelets request')),
                request.type === 'reset' ? RESET_TIMEOUT_MS : FACELETS_TIMEOUT_MS);
            this.faceletsRead = read;

            const requireActiveRead = () => {
                if (this.faceletsRead !== read)
                    throw new Error('Cube facelets request expired');
            };
            const write = async () => {
                if (request.type === 'reset')
                    await this.writeCubeCommand({ type: 'REQUEST_RESET' }, requireActiveRead);
                await this.writeCubeCommand({ type: 'REQUEST_FACELETS' }, () => {
                    requireActiveRead();
                    read.afterNotification = this.notificationCount;
                });
                onWritten?.();
            };
            void write().catch(failRead);
        });
    }

    requestFaceletsAudit(isStable: () => boolean): Promise<void> {
        if (this.resetting)
            return Promise.resolve();
        return this.enqueueFacelets(() => this.readFacelets({ type: 'audit', isStable }));
    }

    async resetCubeState(): Promise<void> {
        if (this.resetting)
            throw new Error('Cube reset is already in progress');
        this.resetting = true;
        try {
            await this.enqueueFacelets(() => {
                if (this.faceletsReplyMissing)
                    throw new Error('Reconnect before resetting the cube after a missing facelets reply');
                return this.readFacelets({ type: 'reset' });
            });
        } finally {
            this.resetting = false;
        }
    }

    onStateUpdate = (evt: Event) => {
        var characteristic = evt.target as BluetoothRemoteGATTCharacteristic;
        var eventMessage = characteristic.value;
        if (eventMessage && eventMessage.byteLength >= 16) {
            var encryptedMessage = new Uint8Array(eventMessage.buffer, eventMessage.byteOffset, eventMessage.byteLength);
            var receivedAt = now();
            var decryptedMessage = this.encrypter.decrypt(encryptedMessage);
            const notification = ++this.notificationCount;
            this.stateEventQueue = this.stateEventQueue.then(async () => {
                if (this.disconnected)
                    return;
                const read = this.faceletsRead;
                let matched = false;
                let unsolvedReset = false;
                const faceletsUse: GanFaceletsUse = (facelets) => {
                    if (!read || notification <= read.afterNotification)
                        return this.resetting ? 'ignore' : 'live';
                    matched = true;
                    if (read.request.type === 'audit')
                        return read.request.isStable() ? 'stable-audit' : 'audit';
                    if (read.request.type !== 'reset')
                        return this.resetting ? 'ignore' : 'live';
                    unsolvedReset = facelets !== SOLVED_FACELETS;
                    return unsolvedReset ? 'ignore' : 'reset';
                };
                const cubeEvents = await this.driver.handleStateEvent(this, decryptedMessage, receivedAt, faceletsUse);
                if (!this.disconnected) {
                    cubeEvents.forEach(event => this.events$.next(event));
                    if (matched)
                        read?.finish(unsolvedReset ? new Error('Cube reset readback was not solved') : undefined);
                }
            }).catch(() => { });
        }
    }

    onDisconnect = async (): Promise<any> => {
        if (this.disconnected)
            return;
        this.disconnected = true;
        this.faceletsRead?.finish(new Error('Cube connection is closed'));
        this.driver.dispose?.();
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnect);
        this.stateCharacteristic.removeEventListener('characteristicvaluechanged', this.onStateUpdate);
        this.events$.next({ timestamp: now(), type: "DISCONNECT" });
        this.events$.unsubscribe();
        return this.stateCharacteristic.stopNotifications().catch(() => { });
    }

    private async writeCubeCommand(command: GanCubeCommand, beforeWrite?: () => void): Promise<void> {
        var commandMessage = this.driver.createCommandMessage(command);
        if (commandMessage) {
            return this.sendCommandMessage(commandMessage, beforeWrite);
        }
    }

    async sendCubeCommand(command: GanCubeCommand): Promise<void> {
        if (command.type === 'REQUEST_FACELETS') {
            // Preserve the public promise's write-completion semantics.
            return new Promise((resolve, reject) => {
                void this.enqueueFacelets(() => this.readFacelets({ type: 'live' }, resolve)).catch(reject);
            });
        }
        return this.writeCubeCommand(command);
    }

    async disconnect(): Promise<void> {
        await this.onDisconnect();
        if (this.device.gatt?.connected) {
            this.device.gatt?.disconnect();
        }
    }

}

/**
 * View for binary protocol messages allowing to retrieve from message arbitrary length bit words
 */
class GanProtocolMessageView {

    private bits: string;

    constructor(message: Uint8Array) {
        this.bits = Array.from(message).map(byte => (byte + 0x100).toString(2).slice(1)).join('');
    }

    getBitWord(startBit: number, bitLength: number, littleEndian = false): number {
        if (bitLength <= 8) {
            return parseInt(this.bits.slice(startBit, startBit + bitLength), 2);
        } else if (bitLength == 16 || bitLength == 32) {
            let buf = new Uint8Array(bitLength / 8);
            for (let i = 0; i < buf.length; i++) {
                buf[i] = parseInt(this.bits.slice(8 * i + startBit, 8 * i + startBit + 8), 2);
            }
            let dv = new DataView(buf.buffer);
            return bitLength == 16 ? dv.getUint16(0, littleEndian) : dv.getUint32(0, littleEndian);
        } else {
            throw new Error('Unsupproted bit word length');
        }
    }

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
class GanGen2ProtocolDriver implements GanProtocolDriver {

    private lastSerial: number = -1;
    private lastMoveTimestamp: number = 0;
    private cubeTimestamp: number = 0;

    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined {
        var msg: Uint8Array | undefined = new Uint8Array(20).fill(0);
        switch (command.type) {
            case 'REQUEST_FACELETS':
                msg[0] = 0x04;
                break;
            case 'REQUEST_HARDWARE':
                msg[0] = 0x05;
                break;
            case 'REQUEST_BATTERY':
                msg[0] = 0x09;
                break;
            case 'REQUEST_RESET':
                msg.set([0x0A, 0x05, 0x39, 0x77, 0x00, 0x00, 0x01, 0x23, 0x45, 0x67, 0x89, 0xAB, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
                break;
            default:
                msg = undefined;
        }
        return msg;
    }

    async handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, receivedAt: number, faceletsUse: GanFaceletsUse): Promise<GanCubeEvent[]> {

        var timestamp = receivedAt;

        var cubeEvents: GanCubeEvent[] = [];
        var msg = new GanProtocolMessageView(eventMessage);
        var eventType = msg.getBitWord(0, 4);

        if (eventType == 0x01) { // GYRO

            // Orientation Quaternion
            let qw = msg.getBitWord(4, 16);
            let qx = msg.getBitWord(20, 16);
            let qy = msg.getBitWord(36, 16);
            let qz = msg.getBitWord(52, 16);

            // Angular Velocity
            let vx = msg.getBitWord(68, 4);
            let vy = msg.getBitWord(72, 4);
            let vz = msg.getBitWord(76, 4);

            cubeEvents.push({
                type: "GYRO",
                timestamp: timestamp,
                quaternion: {
                    x: (1 - (qx >> 15) * 2) * (qx & 0x7FFF) / 0x7FFF,
                    y: (1 - (qy >> 15) * 2) * (qy & 0x7FFF) / 0x7FFF,
                    z: (1 - (qz >> 15) * 2) * (qz & 0x7FFF) / 0x7FFF,
                    w: (1 - (qw >> 15) * 2) * (qw & 0x7FFF) / 0x7FFF
                },
                velocity: {
                    x: (1 - (vx >> 3) * 2) * (vx & 0x7),
                    y: (1 - (vy >> 3) * 2) * (vy & 0x7),
                    z: (1 - (vz >> 3) * 2) * (vz & 0x7)
                }
            });

        } else if (eventType == 0x02) { // MOVE

            if (this.lastSerial != -1) { // Accept move events only after first facelets state event received

                let serial = msg.getBitWord(4, 8);
                let diff = Math.min((serial - this.lastSerial) & 0xFF, 7);
                this.lastSerial = serial;

                if (diff > 0) {
                    for (let i = diff - 1; i >= 0; i--) {
                        let face = msg.getBitWord(12 + 5 * i, 4);
                        let direction = msg.getBitWord(16 + 5 * i, 1);
                        let move = "URFDLB".charAt(face) + " '".charAt(direction);
                        let elapsed = msg.getBitWord(47 + 16 * i, 16);
                        if (elapsed == 0) { // In case of 16-bit cube timestamp register overflow
                            elapsed = timestamp - this.lastMoveTimestamp;
                        }
                        this.cubeTimestamp += elapsed;
                        cubeEvents.push({
                            type: "MOVE",
                            serial: (serial - i) & 0xFF,
                            timestamp: timestamp,
                            localTimestamp: i == 0 ? timestamp : null, // Missed and recovered events has no meaningfull local timestamps
                            cubeTimestamp: this.cubeTimestamp,
                            face: face,
                            direction: direction,
                            move: move.trim()
                        });
                    }
                    this.lastMoveTimestamp = timestamp;
                }
            }

        } else if (eventType == 0x04) { // FACELETS

            let serial = msg.getBitWord(4, 8);

            // Corner/Edge Permutation/Orientation
            let cp: Array<number> = [];
            let co: Array<number> = [];
            let ep: Array<number> = [];
            let eo: Array<number> = [];

            // Corners
            for (let i = 0; i < 7; i++) {
                cp.push(msg.getBitWord(12 + i * 3, 3));
                co.push(msg.getBitWord(33 + i * 2, 2));
            }
            cp.push(28 - sum(cp));
            co.push((3 - (sum(co) % 3)) % 3);

            // Edges
            for (let i = 0; i < 11; i++) {
                ep.push(msg.getBitWord(47 + i * 4, 4));
                eo.push(msg.getBitWord(91 + i, 1));
            }
            ep.push(66 - sum(ep));
            eo.push((2 - (sum(eo) % 2)) % 2);

            const facelets = toKociembaFacelets(cp, co, ep, eo);
            const use = faceletsUse(facelets);
            if (use === 'ignore')
                return cubeEvents;
            if (this.lastSerial == -1 || use === 'reset')
                this.lastSerial = serial;

            cubeEvents.push({
                type: "FACELETS",
                serial: serial,
                timestamp: timestamp,
                facelets,
                ...(use === 'reset' && { stateReset: true as const }),
                state: {
                    CP: cp,
                    CO: co,
                    EP: ep,
                    EO: eo
                },
            });

        } else if (eventType == 0x05) { // HARDWARE

            let hwMajor = msg.getBitWord(8, 8);
            let hwMinor = msg.getBitWord(16, 8);
            let swMajor = msg.getBitWord(24, 8);
            let swMinor = msg.getBitWord(32, 8);
            let gyroSupported = msg.getBitWord(104, 1);

            let hardwareName = '';
            for (var i = 0; i < 8; i++) {
                hardwareName += String.fromCharCode(msg.getBitWord(i * 8 + 40, 8));
            }

            cubeEvents.push({
                type: "HARDWARE",
                timestamp: timestamp,
                hardwareName: hardwareName,
                hardwareVersion: `${hwMajor}.${hwMinor}`,
                softwareVersion: `${swMajor}.${swMinor}`,
                gyroSupported: !!gyroSupported
            });

        } else if (eventType == 0x09) { // BATTERY

            let batteryLevel = msg.getBitWord(8, 8);

            cubeEvents.push({
                type: "BATTERY",
                timestamp: timestamp,
                batteryLevel: Math.min(batteryLevel, 100)
            });

        } else if (eventType == 0x0D) { // DISCONNECT
            conn.disconnect();
        }

        return cubeEvents;

    }

}

/**
 * Driver implementation for GAN Gen3 protocol, supported cubes:
 *  - GAN356 i Carry 2
 */
class GanGen3ProtocolDriver implements GanProtocolDriver {

    private serial: number = -1;
    private lastSerial: number = -1;
    private lastLocalTimestamp: number | null = null;
    private moveBuffer: GanCubeEvent[] = [];
    private historyRequestPending = false;
    private predictedState: GanCubeState | null = null;
    private recoveryAuditor = new GanMoveRecoveryAuditor();

    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined {
        var msg: Uint8Array | undefined = new Uint8Array(16).fill(0);
        switch (command.type) {
            case 'REQUEST_FACELETS':
                msg.set([0x68, 0x01]);
                break;
            case 'REQUEST_HARDWARE':
                msg.set([0x68, 0x04]);
                break;
            case 'REQUEST_BATTERY':
                msg.set([0x68, 0x07]);
                break;
            case 'REQUEST_RESET':
                msg.set([0x68, 0x05, 0x05, 0x39, 0x77, 0x00, 0x00, 0x01, 0x23, 0x45, 0x67, 0x89, 0xAB, 0x00, 0x00, 0x00]);
                break;
            default:
                msg = undefined;
        }
        return msg;
    }

    /** Private cube command for requesting move history */
    private async requestMoveHistory(conn: GanCubeRawConnection, serial: number, count: number): Promise<void> {
        if (this.historyRequestPending) return;
        this.historyRequestPending = true;
        var msg = new Uint8Array(16).fill(0);
        // Move history response data is byte-aligned, and moves always starting with near-ceil odd serial number, regardless of requested.
        // Adjust serial and count to get odd serial aligned history window with even number of moves inside.
        if (serial % 2 == 0)
            serial = (serial - 1) & 0xFF;
        if (count % 2 == 1)
            count++;
        // Never overflow requested history window beyond the serial number cycle edge 255 -> 0.
        // Because due to iCarry2 firmware bug the moves beyond the edge will be spoofed with 'D' (just zero bytes).
        count = Math.min(count, serial + 1);
        msg.set([0x68, 0x03, serial, 0, count, 0]);
        return conn.sendCommandMessage(msg).catch(() => {
            // Retry on a later move or facelets audit, without blocking notifications.
        }).finally(() => { this.historyRequestPending = false; });
    }

    /**
     * Evict move events from FIFO buffer until missing move event detected
     * In case of missing move, and if connection is provided, submit request for move history to fill gap in buffer
     */
    private async evictMoveBuffer(conn?: GanCubeRawConnection): Promise<Array<GanCubeEvent>> {
        var evictedEvents: GanCubeEvent[] = [];
        while (this.moveBuffer.length > 0) {
            let bufferHead = this.moveBuffer[0] as GanCubeMoveEvent;
            let diff = this.lastSerial == -1 ? 1 : (bufferHead.serial - this.lastSerial) & 0xFF;
            if (diff > 1) {
                if (conn) {
                    // Never hold the notification queue while waiting for a GATT write.
                    void this.requestMoveHistory(conn, bufferHead.serial, diff);
                }
                break;
            } else {
                const evictedEvent = this.moveBuffer.shift()!;
                evictedEvents.push(evictedEvent);
                this.lastSerial = bufferHead.serial;
                if (evictedEvent.type == "MOVE" && this.predictedState) {
                    this.predictedState = applyMoveToCubeState(this.predictedState, evictedEvent.face, evictedEvent.direction);
                }
            }
        }
        // Probably something went wrong and buffer is no longer evicted, so forcibly disconnect the cube
        if (conn && this.moveBuffer.length > 16) {
            conn.disconnect();
        }
        return evictedEvents;
    }

    /**
     * Check if circular serial number (modulo 256) fits into (start,end) serial number range.
     * By default range is open, set closedStart / closedEnd to make it closed.
     */
    private isSerialInRange(start: number, end: number, serial: number, closedStart = false, closedEnd = false) {
        return ((end - start) & 0xFF) >= ((serial - start) & 0xFF)
            && (closedStart || ((start - serial) & 0xFF) > 0)
            && (closedEnd || ((end - serial) & 0xFF) > 0);
    }

    /** Used to inject missed moves to FIFO buffer */
    private injectMissedMoveToBuffer(move: GanCubeEvent) {
        if (move.type == "MOVE") {
            if (this.moveBuffer.length > 0) {
                var bufferHead = this.moveBuffer[0] as GanCubeMoveEvent;
                // Skip if move event with the same serial already in the buffer
                if (this.moveBuffer.some(e => e.type == "MOVE" && e.serial == move.serial))
                    return;
                // Skip if move serial does not fit in range between last evicted event and event on buffer head, i.e. event must be one of missed
                if (!this.isSerialInRange(this.lastSerial, bufferHead.serial, move.serial))
                    return;
                // Move history events should be injected in reverse order, so just put suitable event on buffer head
                if (move.serial == ((bufferHead.serial - 1) & 0xFF)) {
                    this.moveBuffer.unshift(move);
                }
            } else {
                // This case happens when lost move is recovered using periodic 
                // facelets state event, and being inserted into the empty buffer.
                if (this.isSerialInRange(this.lastSerial, this.serial, move.serial, false, true)) {
                    this.moveBuffer.unshift(move);
                }
            }
        }
    }

    /** Used in response to periodic facelets event to check if any moves missed */
    private async checkIfMoveMissed(conn: GanCubeRawConnection) {
        let diff = (this.serial - this.lastSerial) & 0xFF;
        if (diff > 0) {
            if (this.serial != 0) { // Constraint to avoid iCarry2 firmware bug with facelets state event at 255 move counter
                let bufferHead = this.moveBuffer[0] as GanCubeMoveEvent;
                let startSerial = bufferHead ? bufferHead.serial : (this.serial + 1) & 0xFF;
                await this.requestMoveHistory(conn, startSerial, diff + 1);
            }
        }
    }

    /** Recover a single missed move directly from the authoritative cube state when possible. */
    private async recoverMissedMoves(conn: GanCubeRawConnection, state: GanCubeState, timestamp: number): Promise<GanCubeEvent[]> {
        const diff = (this.serial - this.lastSerial) & 0xFF;
        if (diff == 0)
            return [];
        if (diff == 1 && this.predictedState) {
            const inferred = inferSingleMissingMove(this.predictedState, state);
            if (inferred) {
                this.moveBuffer.push({
                    type: "MOVE",
                    serial: this.serial,
                    timestamp: timestamp,
                    localTimestamp: null,
                    cubeTimestamp: null,
                    face: inferred.face,
                    direction: inferred.direction,
                    move: inferred.move
                });
                const recoveredEvents = await this.evictMoveBuffer();
                this.predictedState = cloneCubeState(state);
                return recoveredEvents;
            }
        }
        void this.checkIfMoveMissed(conn);
        return [];
    }

    dispose() {
        this.recoveryAuditor.dispose();
    }

    async handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, receivedAt: number, faceletsUse: GanFaceletsUse): Promise<GanCubeEvent[]> {

        var timestamp = receivedAt;

        var cubeEvents: GanCubeEvent[] = [];
        var msg = new GanProtocolMessageView(eventMessage);

        var magic = msg.getBitWord(0, 8);
        var eventType = msg.getBitWord(8, 8);
        var dataLength = msg.getBitWord(16, 8);

        if (magic == 0x55 && dataLength > 0) {

            if (eventType == 0x01) { // MOVE

                if (this.lastSerial != -1) { // Accept move events only after first facelets state event received

                    this.lastLocalTimestamp = timestamp;
                    let cubeTimestamp = msg.getBitWord(24, 32, true);
                    let serial = this.serial = msg.getBitWord(56, 16, true);

                    let direction = msg.getBitWord(72, 2);
                    let face = [2, 32, 8, 1, 16, 4].indexOf(msg.getBitWord(74, 6));
                    let move = "URFDLB".charAt(face) + " '".charAt(direction);

                    // put move event into FIFO buffer
                    if (face >= 0) {
                        this.moveBuffer.push({
                            type: "MOVE",
                            serial: serial,
                            timestamp: timestamp,
                            localTimestamp: timestamp,
                            cubeTimestamp: cubeTimestamp,
                            face: face,
                            direction: direction,
                            move: move.trim()
                        });
                    }

                    // evict move events from FIFO buffer
                    cubeEvents = await this.evictMoveBuffer(conn);
                    if (face >= 0) {
                        this.recoveryAuditor.noteMove(isStable => conn.requestFaceletsAudit(isStable));
                    }

                }

            } else if (eventType == 0x06) { // MOVE_HISTORY

                let startSerial = msg.getBitWord(24, 8);
                let count = (dataLength - 1) * 2;

                // inject missed moves into FIFO buffer
                for (let i = 0; i < count; i++) {
                    let face = [1, 5, 3, 0, 4, 2].indexOf(msg.getBitWord(32 + 4 * i, 3));
                    let direction = msg.getBitWord(35 + 4 * i, 1);
                    if (face >= 0) {
                        let move = "URFDLB".charAt(face) + " '".charAt(direction);
                        this.injectMissedMoveToBuffer({
                            type: "MOVE",
                            serial: (startSerial - i) & 0xFF,
                            timestamp: timestamp,
                            localTimestamp: null, // Missed and recovered events has no meaningfull local timestamps
                            cubeTimestamp: null,  // Cube hardware timestamp for missed move you should interpolate using cubeTimestampLinearFit
                            face: face,
                            direction: direction,
                            move: move.trim()
                        });
                    }
                }

                // evict move events from FIFO buffer
                cubeEvents = await this.evictMoveBuffer();

            } else if (eventType == 0x02) { // FACELETS

                const serial = msg.getBitWord(24, 16, true);

                // Corner/Edge Permutation/Orientation
                let cp: Array<number> = [];
                let co: Array<number> = [];
                let ep: Array<number> = [];
                let eo: Array<number> = [];

                // Corners
                for (let i = 0; i < 7; i++) {
                    cp.push(msg.getBitWord(40 + i * 3, 3));
                    co.push(msg.getBitWord(61 + i * 2, 2));
                }
                cp.push(28 - sum(cp));
                co.push((3 - (sum(co) % 3)) % 3);

                // Edges
                for (let i = 0; i < 11; i++) {
                    ep.push(msg.getBitWord(77 + i * 4, 4));
                    eo.push(msg.getBitWord(121 + i, 1));
                }
                ep.push(66 - sum(ep));
                eo.push((2 - (sum(eo) % 2)) % 2);

                const state = { CP: cp, CO: co, EP: ep, EO: eo };
                const facelets = toKociembaFacelets(cp, co, ep, eo);
                const use = faceletsUse(facelets);
                if (use === 'ignore')
                    return cubeEvents;
                this.serial = serial;

                if (use === 'reset') {
                    this.moveBuffer = [];
                    this.lastLocalTimestamp = null;
                    this.recoveryAuditor.dispose();
                }
                if (this.lastSerial == -1 || use === 'reset') {
                    this.lastSerial = serial;
                    this.predictedState = cloneCubeState(state);
                } else {
                    const diff = (serial - this.lastSerial) & 0xFF;
                    const shouldRecover = use === 'stable-audit'
                        || (use === 'live' && this.lastLocalTimestamp != null && (timestamp - this.lastLocalTimestamp) > 500);
                    if (shouldRecover && diff > 0) {
                        cubeEvents = await this.recoverMissedMoves(conn, state, timestamp);
                        // Do not expose a state watermark ahead of the MOVE stream. Recovered moves must be emitted first.
                        return cubeEvents;
                    }
                    if (diff > 0) {
                        // A facelets state that is ahead of the emitted MOVE stream would make consumers apply recovered moves twice.
                        return cubeEvents;
                    }
                    if (diff == 0) {
                        this.predictedState = cloneCubeState(state);
                    }
                }

                // Facelets requested by the recovery auditor are internal watermarks, not UI state resets.
                if (use === 'audit' || use === 'stable-audit')
                    return cubeEvents;

                cubeEvents.push({
                    type: "FACELETS",
                    serial: serial,
                    timestamp: timestamp,
                    facelets,
                    ...(use === 'reset' && { stateReset: true as const }),
                    state: state,
                });

            } else if (eventType == 0x07) { // HARDWARE

                let swMajor = msg.getBitWord(72, 4);
                let swMinor = msg.getBitWord(76, 4);
                let hwMajor = msg.getBitWord(80, 4);
                let hwMinor = msg.getBitWord(84, 4);

                let hardwareName = '';
                for (var i = 0; i < 5; i++) {
                    hardwareName += String.fromCharCode(msg.getBitWord(i * 8 + 32, 8));
                }

                cubeEvents.push({
                    type: "HARDWARE",
                    timestamp: timestamp,
                    hardwareName: hardwareName,
                    hardwareVersion: `${hwMajor}.${hwMinor}`,
                    softwareVersion: `${swMajor}.${swMinor}`,
                    gyroSupported: false
                });

            } else if (eventType == 0x10) { // BATTERY

                let batteryLevel = msg.getBitWord(24, 8);

                cubeEvents.push({
                    type: "BATTERY",
                    timestamp: timestamp,
                    batteryLevel: Math.min(batteryLevel, 100)
                });

            } else if (eventType == 0x11) { // DISCONNECT
                conn.disconnect();
            }

        }

        return cubeEvents;

    }

}

/**
 * Driver implementation for GAN Gen4 protocol, supported cubes:
 *  - GAN12 ui Maglev
 *  - GAN14 ui FreePlay
 */
class GanGen4ProtocolDriver implements GanProtocolDriver {

    private serial: number = -1;
    private lastSerial: number = -1;
    private lastLocalTimestamp: number | null = null;
    private moveBuffer: GanCubeEvent[] = [];
    private historyRequestPending = false;
    private predictedState: GanCubeState | null = null;
    private recoveryAuditor = new GanMoveRecoveryAuditor();

    // Used to store partial result acquired from hardware info events
    private hwInfo: { [key: number]: string } = {};

    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined {
        var msg: Uint8Array | undefined = new Uint8Array(20).fill(0);
        switch (command.type) {
            case 'REQUEST_FACELETS':
                msg.set([0xDD, 0x04, 0x00, 0xED, 0x00, 0x00]);
                break;
            case 'REQUEST_HARDWARE':
                this.hwInfo = {};
                msg.set([0xDF, 0x03, 0x00, 0x00, 0x00]);
                break;
            case 'REQUEST_BATTERY':
                msg.set([0xDD, 0x04, 0x00, 0xEF, 0x00, 0x00]);
                break;
            case 'REQUEST_RESET':
                msg.set([0xD2, 0x0D, 0x05, 0x39, 0x77, 0x00, 0x00, 0x01, 0x23, 0x45, 0x67, 0x89, 0xAB, 0x00, 0x00, 0x00]);
                break;
            default:
                msg = undefined;
        }
        return msg;
    }

    /** Private cube command for requesting move history */
    private async requestMoveHistory(conn: GanCubeRawConnection, serial: number, count: number): Promise<void> {
        if (this.historyRequestPending) return;
        this.historyRequestPending = true;
        var msg = new Uint8Array(20).fill(0);
        // Move history response data is byte-aligned, and moves always starting with near-ceil odd serial number, regardless of requested.
        // Adjust serial and count to get odd serial aligned history window with even number of moves inside.
        if (serial % 2 == 0)
            serial = (serial - 1) & 0xFF;
        if (count % 2 == 1)
            count++;
        // Never overflow requested history window beyond the serial number cycle edge 255 -> 0.
        // Because due to firmware bug the moves beyond the edge will be spoofed with 'D' (just zero bytes).
        count = Math.min(count, serial + 1);
        msg.set([0xD1, 0x04, serial, 0, count, 0]);
        return conn.sendCommandMessage(msg).catch(() => {
            // Retry on a later move or facelets audit, without blocking notifications.
        }).finally(() => { this.historyRequestPending = false; });
    }

    /**
     * Evict move events from FIFO buffer until missing move event detected
     * In case of missing move, and if connection is provided, submit request for move history to fill gap in buffer
     */
    private async evictMoveBuffer(conn?: GanCubeRawConnection): Promise<Array<GanCubeEvent>> {
        var evictedEvents: GanCubeEvent[] = [];
        while (this.moveBuffer.length > 0) {
            let bufferHead = this.moveBuffer[0] as GanCubeMoveEvent;
            let diff = this.lastSerial == -1 ? 1 : (bufferHead.serial - this.lastSerial) & 0xFF;
            if (diff > 1) {
                if (conn) {
                    // Never hold the notification queue while waiting for a GATT write.
                    void this.requestMoveHistory(conn, bufferHead.serial, diff);
                }
                break;
            } else {
                const evictedEvent = this.moveBuffer.shift()!;
                evictedEvents.push(evictedEvent);
                this.lastSerial = bufferHead.serial;
                if (evictedEvent.type == "MOVE" && this.predictedState) {
                    this.predictedState = applyMoveToCubeState(this.predictedState, evictedEvent.face, evictedEvent.direction);
                }
            }
        }
        // Probably something went wrong and buffer is no longer evicted, so forcibly disconnect the cube
        if (conn && this.moveBuffer.length > 16) {
            conn.disconnect();
        }
        return evictedEvents;
    }

    /**
     * Check if circular serial number (modulo 256) fits into (start,end) serial number range.
     * By default range is open, set closedStart / closedEnd to make it closed.
     */
    private isSerialInRange(start: number, end: number, serial: number, closedStart = false, closedEnd = false) {
        return ((end - start) & 0xFF) >= ((serial - start) & 0xFF)
            && (closedStart || ((start - serial) & 0xFF) > 0)
            && (closedEnd || ((end - serial) & 0xFF) > 0);
    }

    /** Used to inject missed moves to FIFO buffer */
    private injectMissedMoveToBuffer(move: GanCubeEvent) {
        if (move.type == "MOVE") {
            if (this.moveBuffer.length > 0) {
                var bufferHead = this.moveBuffer[0] as GanCubeMoveEvent;
                // Skip if move event with the same serial already in the buffer
                if (this.moveBuffer.some(e => e.type == "MOVE" && e.serial == move.serial))
                    return;
                // Skip if move serial does not fit in range between last evicted event and event on buffer head, i.e. event must be one of missed
                if (!this.isSerialInRange(this.lastSerial, bufferHead.serial, move.serial))
                    return;
                // Move history events should be injected in reverse order, so just put suitable event on buffer head
                if (move.serial == ((bufferHead.serial - 1) & 0xFF)) {
                    this.moveBuffer.unshift(move);
                }
            } else {
                // This case happens when lost move is recovered using periodic 
                // facelets state event, and being inserted into the empty buffer.
                if (this.isSerialInRange(this.lastSerial, this.serial, move.serial, false, true)) {
                    this.moveBuffer.unshift(move);
                }
            }
        }
    }

    /** Used in response to periodic facelets event to check if any moves missed */
    private async checkIfMoveMissed(conn: GanCubeRawConnection) {
        let diff = (this.serial - this.lastSerial) & 0xFF;
        if (diff > 0) {
            if (this.serial != 0) { // Constraint to avoid firmware bug with facelets state event at 255 move counter
                let bufferHead = this.moveBuffer[0] as GanCubeMoveEvent;
                let startSerial = bufferHead ? bufferHead.serial : (this.serial + 1) & 0xFF;
                await this.requestMoveHistory(conn, startSerial, diff + 1);
            }
        }
    }

    /** Recover a single missed move directly from the authoritative cube state when possible. */
    private async recoverMissedMoves(conn: GanCubeRawConnection, state: GanCubeState, timestamp: number): Promise<GanCubeEvent[]> {
        const diff = (this.serial - this.lastSerial) & 0xFF;
        if (diff == 0)
            return [];
        if (diff == 1 && this.predictedState) {
            const inferred = inferSingleMissingMove(this.predictedState, state);
            if (inferred) {
                this.moveBuffer.push({
                    type: "MOVE",
                    serial: this.serial,
                    timestamp: timestamp,
                    localTimestamp: null,
                    cubeTimestamp: null,
                    face: inferred.face,
                    direction: inferred.direction,
                    move: inferred.move
                });
                const recoveredEvents = await this.evictMoveBuffer();
                this.predictedState = cloneCubeState(state);
                return recoveredEvents;
            }
        }
        void this.checkIfMoveMissed(conn);
        return [];
    }

    dispose() {
        this.recoveryAuditor.dispose();
    }

    async handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array, receivedAt: number, faceletsUse: GanFaceletsUse): Promise<GanCubeEvent[]> {

        var timestamp = receivedAt;

        var cubeEvents: GanCubeEvent[] = [];
        var msg = new GanProtocolMessageView(eventMessage);

        var eventType = msg.getBitWord(0, 8);
        var dataLength = msg.getBitWord(8, 8);

        if (eventType == 0x01) { // MOVE

            if (this.lastSerial != -1) { // Accept move events only after first facelets state event received

                this.lastLocalTimestamp = timestamp;
                let cubeTimestamp = msg.getBitWord(16, 32, true);
                let serial = this.serial = msg.getBitWord(48, 16, true);

                let direction = msg.getBitWord(64, 2);
                let face = [2, 32, 8, 1, 16, 4].indexOf(msg.getBitWord(66, 6));
                let move = "URFDLB".charAt(face) + " '".charAt(direction);

                // put move event into FIFO buffer
                if (face >= 0) {
                    this.moveBuffer.push({
                        type: "MOVE",
                        serial: serial,
                        timestamp: timestamp,
                        localTimestamp: timestamp,
                        cubeTimestamp: cubeTimestamp,
                        face: face,
                        direction: direction,
                        move: move.trim()
                    });
                }

                // evict move events from FIFO buffer
                cubeEvents = await this.evictMoveBuffer(conn);
                if (face >= 0) {
                    this.recoveryAuditor.noteMove(isStable => conn.requestFaceletsAudit(isStable));
                }

            }

        } else if (eventType == 0xD1) { // MOVE_HISTORY

            let startSerial = msg.getBitWord(16, 8);
            let count = (dataLength - 1) * 2;

            // inject missed moves into FIFO buffer
            for (let i = 0; i < count; i++) {
                let face = [1, 5, 3, 0, 4, 2].indexOf(msg.getBitWord(24 + 4 * i, 3));
                let direction = msg.getBitWord(27 + 4 * i, 1);
                if (face >= 0) {
                    let move = "URFDLB".charAt(face) + " '".charAt(direction);
                    this.injectMissedMoveToBuffer({
                        type: "MOVE",
                        serial: (startSerial - i) & 0xFF,
                        timestamp: timestamp,
                        localTimestamp: null, // Missed and recovered events has no meaningfull local timestamps
                        cubeTimestamp: null,  // Cube hardware timestamp for missed move you should interpolate using cubeTimestampLinearFit
                        face: face,
                        direction: direction,
                        move: move.trim()
                    });
                }
            }

            // evict move events from FIFO buffer
            cubeEvents = await this.evictMoveBuffer();

        } else if (eventType == 0xED) { // FACELETS

            const serial = msg.getBitWord(16, 16, true);

            // Corner/Edge Permutation/Orientation
            let cp: Array<number> = [];
            let co: Array<number> = [];
            let ep: Array<number> = [];
            let eo: Array<number> = [];

            // Corners
            for (let i = 0; i < 7; i++) {
                cp.push(msg.getBitWord(32 + i * 3, 3));
                co.push(msg.getBitWord(53 + i * 2, 2));
            }
            cp.push(28 - sum(cp));
            co.push((3 - (sum(co) % 3)) % 3);

            // Edges
            for (let i = 0; i < 11; i++) {
                ep.push(msg.getBitWord(69 + i * 4, 4));
                eo.push(msg.getBitWord(113 + i, 1));
            }
            ep.push(66 - sum(ep));
            eo.push((2 - (sum(eo) % 2)) % 2);

            const state = { CP: cp, CO: co, EP: ep, EO: eo };
            const facelets = toKociembaFacelets(cp, co, ep, eo);
            const use = faceletsUse(facelets);
            if (use === 'ignore')
                return cubeEvents;
            this.serial = serial;

            if (use === 'reset') {
                this.moveBuffer = [];
                this.lastLocalTimestamp = null;
                this.recoveryAuditor.dispose();
            }
            if (this.lastSerial == -1 || use === 'reset') {
                this.lastSerial = serial;
                this.predictedState = cloneCubeState(state);
            } else {
                const diff = (serial - this.lastSerial) & 0xFF;
                const shouldRecover = use === 'stable-audit'
                    || (use === 'live' && this.lastLocalTimestamp != null && (timestamp - this.lastLocalTimestamp) > 500);
                if (shouldRecover && diff > 0) {
                    cubeEvents = await this.recoverMissedMoves(conn, state, timestamp);
                    // Do not expose a state watermark ahead of the MOVE stream. Recovered moves must be emitted first.
                    return cubeEvents;
                }
                if (diff > 0) {
                    // A facelets state that is ahead of the emitted MOVE stream would make consumers apply recovered moves twice.
                    return cubeEvents;
                }
                if (diff == 0) {
                    this.predictedState = cloneCubeState(state);
                }
            }

            // Facelets requested by the recovery auditor are internal watermarks, not UI state resets.
            if (use === 'audit' || use === 'stable-audit')
                return cubeEvents;

            cubeEvents.push({
                type: "FACELETS",
                serial: serial,
                timestamp: timestamp,
                facelets,
                ...(use === 'reset' && { stateReset: true as const }),
                state: state,
            });

        } else if (eventType >= 0xFA && eventType <= 0xFE) { // HARDWARE

            switch (eventType) {
                case 0xFA: // Product Date
                    let year = msg.getBitWord(24, 16, true);
                    let month = msg.getBitWord(40, 8);
                    let day = msg.getBitWord(48, 8);
                    this.hwInfo[eventType] = `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
                    break;
                case 0xFC: // Hardware Name
                    this.hwInfo[eventType] = '';
                    for (var i = 0; i < dataLength - 1; i++) {
                        this.hwInfo[eventType] += String.fromCharCode(msg.getBitWord(i * 8 + 24, 8));
                    }
                    break;
                case 0xFD: // Software Version
                    let swMajor = msg.getBitWord(24, 4);
                    let swMinor = msg.getBitWord(28, 4);
                    this.hwInfo[eventType] = `${swMajor}.${swMinor}`;
                    break;
                case 0xFE: // Hardware Version
                    let hwMajor = msg.getBitWord(24, 4);
                    let hwMinor = msg.getBitWord(28, 4);
                    this.hwInfo[eventType] = `${hwMajor}.${hwMinor}`;
                    break;
            }

            if (Object.keys(this.hwInfo).length == 4) { // All fields are populated
                cubeEvents.push({
                    type: "HARDWARE",
                    timestamp: timestamp,
                    hardwareName: this.hwInfo[0xFC],
                    hardwareVersion: this.hwInfo[0xFE],
                    softwareVersion: this.hwInfo[0xFD],
                    productDate: this.hwInfo[0xFA],
                    gyroSupported: ['GAN12uiM'].indexOf(this.hwInfo[0xFC]) != -1
                });
            }

        } else if (eventType == 0xEC) { // GYRO

            // Orientation Quaternion
            let qw = msg.getBitWord(16, 16);
            let qx = msg.getBitWord(32, 16);
            let qy = msg.getBitWord(48, 16);
            let qz = msg.getBitWord(64, 16);

            // Angular Velocity
            let vx = msg.getBitWord(80, 4);
            let vy = msg.getBitWord(84, 4);
            let vz = msg.getBitWord(88, 4);

            cubeEvents.push({
                type: "GYRO",
                timestamp: timestamp,
                quaternion: {
                    x: (1 - (qx >> 15) * 2) * (qx & 0x7FFF) / 0x7FFF,
                    y: (1 - (qy >> 15) * 2) * (qy & 0x7FFF) / 0x7FFF,
                    z: (1 - (qz >> 15) * 2) * (qz & 0x7FFF) / 0x7FFF,
                    w: (1 - (qw >> 15) * 2) * (qw & 0x7FFF) / 0x7FFF
                },
                velocity: {
                    x: (1 - (vx >> 3) * 2) * (vx & 0x7),
                    y: (1 - (vy >> 3) * 2) * (vy & 0x7),
                    z: (1 - (vz >> 3) * 2) * (vz & 0x7)
                }
            });

        } else if (eventType == 0xEF) { // BATTERY

            let batteryLevel = msg.getBitWord(8 + dataLength * 8, 8);

            cubeEvents.push({
                type: "BATTERY",
                timestamp: timestamp,
                batteryLevel: Math.min(batteryLevel, 100)
            });

        } else if (eventType == 0xEA) { // DISCONNECT
            conn.disconnect();
        }

        return cubeEvents;

    }

}

export type {
    BluetoothDeviceWithMAC,
    GanCubeConnection,
    GanCubeEvent,
    GanCubeCommand,
    GanCubeMove,
    GanProtocolDriver
};

export {
    GanCubeClassicConnection,
    GanGen2ProtocolDriver,
    GanGen3ProtocolDriver,
    GanGen4ProtocolDriver
};
