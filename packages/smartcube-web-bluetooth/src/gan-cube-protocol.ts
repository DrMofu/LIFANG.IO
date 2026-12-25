
import { now, toKociembaFacelets, to2x2Facelets } from './utils';
import { applyTurn, inferSingleMissingMove, IdleAudit, PendingSnapshot } from './smartcube/recovery';
import { GanCubeEncrypter } from './gan-cube-encrypter';
import { GattWriteQueue } from './gan-write-queue';
import { writeGattCharacteristicValue } from './gatt-characteristic-write';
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

/** Calculate sum of all numbers in array */
const sum: (arr: Array<number>) => number = arr => arr.reduce((a, v) => a + v, 0);

const MOVE_RECOVERY_AUDIT_IDLE_MS = 100;
const MOVE_NOTIFICATION_GRACE_MS = 60;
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

/** Optional hooks for {@link GanCubeClassicConnection.create}. */
export type GanClassicConnectionOptions = {
    /** If set, decrypted payloads that fail this check are dropped (wrong MAC / noise). */
    validateDecrypted?: (plaintext: Uint8Array) => boolean;
};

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

    private readonly validateDecrypted?: (plaintext: Uint8Array) => boolean;
    private readonly writeQueue = new GattWriteQueue();
    private readonly stateEventQueue: { bytes: Uint8Array; receivedAt: number; notification: number }[] = [];
    private processingEvents = false;
    private faceletsQueue: Promise<void> = Promise.resolve();
    private notificationCount = 0;
    private faceletsRead: PendingFaceletsRead | null = null;
    private faceletsReplyMissing = false;
    private resetting = false;
    private readonly resetEvents: GanCubeEvent[] = [];
    private disconnected = false;
    private queuedLiveRead: Promise<void> | null = null;

    private constructor(
        device: BluetoothDeviceWithMAC,
        commandCharacteristic: BluetoothRemoteGATTCharacteristic,
        stateCharacteristic: BluetoothRemoteGATTCharacteristic,
        encrypter: GanCubeEncrypter,
        driver: GanProtocolDriver,
        validateDecrypted?: (plaintext: Uint8Array) => boolean
    ) {
        this.device = device;
        this.commandCharacteristic = commandCharacteristic;
        this.stateCharacteristic = stateCharacteristic;
        this.encrypter = encrypter;
        this.driver = driver;
        this.validateDecrypted = validateDecrypted;
        this.events$ = new Subject<GanCubeEvent>();
    }

    public static async create(
        device: BluetoothDeviceWithMAC,
        commandCharacteristic: BluetoothRemoteGATTCharacteristic,
        stateCharacteristic: BluetoothRemoteGATTCharacteristic,
        encrypter: GanCubeEncrypter,
        driver: GanProtocolDriver,
        options?: GanClassicConnectionOptions
    ): Promise<GanCubeConnection> {
        var conn = new GanCubeClassicConnection(
            device,
            commandCharacteristic,
            stateCharacteristic,
            encrypter,
            driver,
            options?.validateDecrypted
        );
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
        const encryptedMessage = this.encrypter.encrypt(message);
        return this.writeQueue.enqueue(() => {
            if (this.disconnected) throw new Error('Cube connection is closed');
            beforeWrite?.();
            return writeGattCharacteristicValue(this.commandCharacteristic, encryptedMessage as BufferSource);
        });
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
        if (this.resetting || !isStable())
            return Promise.resolve();
        return this.enqueueFacelets(() => isStable() ? this.readFacelets({ type: 'audit', isStable }) : Promise.resolve());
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
            // Failed verification must not leave subscribers behind the driver's
            // cursor. After success only turns *after* the solved readback remain.
            this.publishEvents(this.resetEvents.splice(0));
        }
    }

    publishEvents(events: GanCubeEvent[]): void {
        for (const event of events) {
            if (this.disconnected) return;
            if (this.resetting && (event.type === 'MOVE' || event.type === 'FACELETS')) {
                if (event.type === 'FACELETS' && event.stateReset) this.resetEvents.length = 0;
                else {
                    this.resetEvents.push(event);
                    continue;
                }
            }
            this.events$.next(event);
        }
    }

    onStateUpdate = (evt: Event) => {
        const receivedAt = now();
        const value = (evt.target as BluetoothRemoteGATTCharacteristic).value;
        if (this.disconnected || !value || value.byteLength < 16) return;

        // Copy at receipt: some BLE implementations reuse their notification buffer.
        const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice();
        const notification = ++this.notificationCount;
        this.stateEventQueue.push({ bytes, receivedAt, notification });
        if (!this.processingEvents) void this.drainNotifications();
    };

    // Synchronous GAN decoders dispatch immediately, including multi-turn bursts.
    // A driver that returns a promise holds later notifications in arrival order.
    private async drainNotifications(): Promise<void> {
        this.processingEvents = true;
        while (this.stateEventQueue.length) {
            const { bytes, receivedAt, notification } = this.stateEventQueue.shift()!;
            try {
                const message = this.encrypter.decrypt(bytes);
                if (this.validateDecrypted && !this.validateDecrypted(message)) continue;
                const read = this.faceletsRead;
                let matched = false;
                let unsolvedReset = false;
                const faceletsUse: GanFaceletsUse = (facelets) => {
                    if (!read || notification <= read.afterNotification)
                        return this.resetting ? 'ignore' : 'live';
                    matched = true;
                    if (read.request.type === 'reset') {
                        unsolvedReset = facelets !== SOLVED_FACELETS && facelets !== "UUUURRRRFFFFDDDDLLLLBBBB";
                        return unsolvedReset ? 'ignore' : 'reset';
                    }
                    if (this.resetting) return 'ignore';
                    if (read.request.type === 'audit')
                        return read.request.isStable() ? 'stable-audit' : 'audit';
                    return 'live';
                };
                const result = this.driver.handleStateEvent(this, message, receivedAt, faceletsUse);
                const events = Array.isArray(result) ? result : await result;
                if (this.disconnected) break;
                this.publishEvents(events);
                if (matched) {
                    read?.finish(unsolvedReset ? new Error('Cube reset readback was not solved') : undefined);
                }
            } catch {
                // One corrupt notification must not prevent the next one from being processed.
            }
        }
        this.processingEvents = false;
    }

    onDisconnect = async (): Promise<void> => {
        if (this.disconnected) return;
        this.disconnected = true;
        this.stateEventQueue.length = 0;
        this.faceletsRead?.finish(new Error('Cube connection is closed'));
        this.driver.dispose?.();
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnect);
        this.stateCharacteristic.removeEventListener('characteristicvaluechanged', this.onStateUpdate);
        this.events$.next({ timestamp: now(), type: "DISCONNECT" });
        this.events$.complete();
        await this.stateCharacteristic.stopNotifications().catch(() => { });
    };

    private async writeCubeCommand(command: GanCubeCommand, beforeWrite?: () => void): Promise<void> {
        const message = this.driver.createCommandMessage(command);
        if (message) await this.sendCommandMessage(message, beforeWrite);
    }

    async sendCubeCommand(command: GanCubeCommand): Promise<void> {
        if (command.type === 'REQUEST_RESET') return this.resetCubeState();
        if (command.type !== 'REQUEST_FACELETS') return this.writeCubeCommand(command);
        if (this.resetting) return;
        // Allow at most one waiting live request in addition to a read already on the wire.
        // Keep the public API's write-completion semantics while serializing actual replies.
        if (!this.queuedLiveRead) {
            this.queuedLiveRead = new Promise<void>((resolve, reject) => {
                void this.enqueueFacelets(() => {
                    this.queuedLiveRead = null;
                    return this.readFacelets({ type: 'live' }, resolve);
                }).catch(reject);
            });
        }
        return this.queuedLiveRead;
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
            throw new Error('Unsupported bit word length');
        }
    }

}

type TimedTurn = GanCubeMoveEvent & { timestamp: number };
type DeviceState = GanCubeFaceletsEvent & { timestamp: number };

/** GAN state reports and turns share a counter. Never advance the published
 * turn cursor on a snapshot until overlapping turns have had a chance to arrive. */
abstract class GanTurnTracker {
    protected lastSerial = -1;
    protected predicted: string | null = null;
    private readonly audit = new IdleAudit(MOVE_RECOVERY_AUDIT_IDLE_MS);
    private readonly ahead = new PendingSnapshot<DeviceState>();
    private readonly buffered = new Map<number, TimedTurn>();
    private latest = -1;
    private requesting: { cursor: number; retryAfter: number } | null = null;
    private unresolved = 0;

    constructor(private readonly generation: 2 | 3 | 4) {}

    dispose(): void {
        this.audit.dispose();
        this.ahead.clear();
        this.buffered.clear();
    }

    resetMoveTracking(): void {
        this.dispose();
        this.latest = this.lastSerial = -1;
        this.requesting = null;
        this.predicted = null;
        this.unresolved = 0;
    }

    protected checkAfterIdle(conn: GanCubeRawConnection): void {
        const audit = conn.requestFaceletsAudit?.bind(conn);
        if (audit) this.audit.noteMove(audit);
    }

    protected acceptTurn(turn: TimedTurn): void {
        this.lastSerial = turn.serial;
        const pending = this.ahead.pending;
        if (pending && ((turn.serial - pending.serial) & 255) < 128) this.ahead.clear();
        if (this.predicted) this.predicted = applyTurn(this.predicted, turn.move);
        this.unresolved = 0;
        this.requesting = null;
    }

    protected acceptSnapshot(conn: GanCubeRawConnection, state: DeviceState, faceletsUse: GanFaceletsUse): GanCubeEvent[] {
        const { serial, facelets } = state;
        const use = faceletsUse(facelets);
        if (use === 'ignore' || use === 'audit') return [];
        if (use === 'reset') this.resetMoveTracking();
        if (this.lastSerial === -1) {
            this.latest = this.lastSerial = serial;
            this.predicted = facelets;
            if (use === 'reset') state.stateReset = true;
            return [state];
        }
        const gap = (serial - this.lastSerial) & 255;
        if (gap >= 128) return []; // stale reply
        if (this.buffered.size && gap < ((this.latest - this.lastSerial) & 255)) return [];
        if (gap === 0) {
            const changed = this.predicted !== facelets;
            this.predicted = facelets;
            if (use === 'stable-audit' && !changed) return [];
            if (changed && facelets.length === 54) state.incomplete = true;
            return [state];
        }
        // A FACELETS reply can overtake an actual MOVE even after a long pause
        // or during a stable audit. Only hold the evidence, never the MOVE queue.
        const publish = conn.publishEvents?.bind(conn);
        if (!publish) return this.recoverSnapshot(conn, state);
        const pending = this.ahead.pending;
        if (pending && ((pending.serial - this.lastSerial) & 255) >= gap) return [];
        this.ahead.defer(state, snapshot => {
            publish(this.recoverSnapshot(conn, snapshot));
        }, MOVE_NOTIFICATION_GRACE_MS);
        return [];
    }

    private recoverSnapshot(conn: GanCubeRawConnection, state: DeviceState): GanCubeEvent[] {
        const { serial, facelets, timestamp } = state;
        // A partial history reply may have reduced the gap during the grace period.
        const gap = (serial - this.lastSerial) & 255;
        if (!gap || gap >= 128 || (this.buffered.size && gap < ((this.latest - this.lastSerial) & 255))) return [];

        // Infer only one known missing quarter turn. Never assign it an invented hardware time.
        if (gap === 1 && this.predicted) {
            const move = inferSingleMissingMove(this.predicted, facelets);
            if (move) {
                const turn: TimedTurn = { type: 'MOVE', ...move, serial, timestamp,
                    recovered: 'inferred', localTimestamp: null, cubeTimestamp: null };
                this.acceptTurn(turn);
                return [turn, ...this.drain(conn)];
            }
        }
        if (this.generation !== 2 && this.unresolved++ < 2) {
            // A lost history response gets a bounded retry after another quiet interval.
            this.latest = serial;
            this.requesting = null;
            this.requestHistory(conn);
            this.checkAfterIdle(conn);
            return [];
        }
        // Gen2 has no explicit history query. For an unrecoverable gap, publish the
        // actual device state, invalidate the record and start from a clean cursor.
        this.resetMoveTracking();
        this.latest = this.lastSerial = serial;
        this.predicted = facelets;
        return [{ ...state, incomplete: true }];
    }

    // Only Gen3/4 support history reads. Their replies use an odd starting
    // serial and even count, and crossing 255 -> 0 returns spurious D turns.
    private requestHistory(conn: GanCubeRawConnection): void {
        if (this.generation === 2 || this.latest === -1) return;
        const distance = (this.latest - this.lastSerial) & 255;
        if (!distance || distance >= 128 || (this.requesting && now() < this.requesting.retryAfter)) return;
        const attempt = this.requesting = { cursor: this.lastSerial, retryAfter: Infinity };
        const first = (attempt.cursor + 1) & 255;
        let missing = 1;
        while (missing < Math.min(distance, 20) && !this.buffered.has((first + missing) & 255)) missing++;
        const start = Math.min(255, first + missing - 1) | 1;
        const count = (start - first + 2) & ~1;
        const packet = new Uint8Array(this.generation === 3 ? 16 : 20);
        packet.set(this.generation === 3 ? [0x68, 3] : [0xd1, 4]);
        packet[2] = start;
        packet[4] = count;
        // A slow GATT write must never stall processing of its own reply.
        void conn.sendCommandMessage(packet).then(
            () => { attempt.retryAfter = now() + 250; },
            () => { if (this.requesting === attempt) this.requesting = null; }
        );
    }

    protected bufferTurn(turn: TimedTurn): boolean {
        const gap = (turn.serial - this.lastSerial) & 255;
        if (!gap || gap >= 128) return false;
        const end = (this.latest - this.lastSerial) & 255;
        if (turn.recovered) {
            if (this.latest === -1 || gap > end || end >= 128) return false;
        } else if (this.latest === -1 || gap > end || end >= 128) {
            this.latest = turn.serial;
        }
        const key = turn.serial & 255;
        const prior = this.buffered.get(key);
        if (prior && (!prior.recovered || turn.recovered)) return false;
        this.buffered.set(key, turn);
        return true;
    }

    protected drain(conn: GanCubeRawConnection): TimedTurn[] {
        const turns: TimedTurn[] = [];
        while (this.buffered.size) {
            const serial = (this.lastSerial + 1) & 255;
            const next = this.buffered.get(serial);
            if (!next) break;
            this.buffered.delete(serial);
            turns.push(next);
            this.acceptTurn(next);
        }
        // A contiguous turn may have exposed another missing interval.
        this.requestHistory(conn);
        return turns;
    }

    protected parseHistory(conn: GanCubeRawConnection, msg: GanProtocolMessageView, dataLength: number, timestamp: number): GanCubeEvent[] {
        if (this.lastSerial === -1) return [];
        const offset = this.generation === 3 ? 24 : 16;
        const start = msg.getBitWord(offset, 8);
        const count = (dataLength - 1) * 2;
        for (let i = 0; i < count; i++) {
            const face = [1, 5, 3, 0, 4, 2].indexOf(msg.getBitWord(offset + 8 + 4 * i, 3));
            const direction = msg.getBitWord(offset + 11 + 4 * i, 1);
            if (face < 0 || (direction !== 0 && direction !== 1)) continue;
            this.bufferTurn({
                type: 'MOVE', serial: (start - i) & 255, timestamp,
                localTimestamp: null, cubeTimestamp: null, recovered: 'history',
                face, direction, move: 'URFDLB'[face] + (direction ? "'" : "")
            });
        }
        return this.drain(conn);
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
class GanGen2ProtocolDriver extends GanTurnTracker implements GanProtocolDriver {

    private cubeTimestamp = 0;
    private lastTimedSerial = -1;

    constructor() { super(2); }

    override resetMoveTracking(): void {
        super.resetMoveTracking();
        this.cubeTimestamp = 0;
        this.lastTimedSerial = -1;
    }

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

    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array,
        timestamp = now(), faceletsUse: GanFaceletsUse = () => 'live'): GanCubeEvent[] {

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
                const gap = (serial - this.lastSerial) & 255;
                if (gap >= 128) return []; // Old packets must not replay seven unrelated moves.
                const diff = Math.min(gap, 7);
                if (gap > 7) this.predicted = null;

                if (diff > 0) {
                    // An inferred turn advanced the move cursor only. Its actual delta is
                    // available in the next Gen2 packet, but the turn must not be emitted again.
                    const elapsedCount = this.lastTimedSerial < 0 ? gap : (serial - this.lastTimedSerial) & 255;
                    let discontinuity = elapsedCount > 7;
                    for (let i = Math.min(elapsedCount, 7) - 1; i >= diff; i--) {
                        const elapsed = msg.getBitWord(47 + 16 * i, 16);
                        if (!elapsed) discontinuity = true;
                        this.cubeTimestamp += elapsed;
                    }
                    for (let i = diff - 1; i >= 0; i--) {
                        let face = msg.getBitWord(12 + 5 * i, 4);
                        let direction = msg.getBitWord(16 + 5 * i, 1);
                        let move = "URFDLB".charAt(face) + " '".charAt(direction);
                        const elapsed = msg.getBitWord(47 + 16 * i, 16);
                        // A zero delta can signal a 16-bit overflow. Don't present a
                        // host-clock estimate as the hardware time of the turn.
                        this.cubeTimestamp += elapsed;
                        const turn: TimedTurn = {
                            type: "MOVE",
                            ...(i > 0 && { recovered: 'history' as const }),
                            ...(gap > 7 && i === diff - 1 && { incomplete: true as const }),
                            ...((discontinuity || !elapsed) && { clockDiscontinuity: true as const }),
                            serial: (serial - i) & 0xFF,
                            timestamp: timestamp,
                            localTimestamp: i == 0 ? timestamp : null, // Missed and recovered events has no meaningfull local timestamps
                            cubeTimestamp: elapsed ? this.cubeTimestamp : null,
                            ...(!elapsed && { clockOrigin: this.cubeTimestamp }),
                            face: face,
                            direction: direction,
                            move: move.trim()
                        };
                        cubeEvents.push(turn);
                        this.acceptTurn(turn);
                        discontinuity = false;
                    }
                    this.lastTimedSerial = serial;
                    this.checkAfterIdle(conn);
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

            return this.acceptSnapshot(conn, {
                type: "FACELETS",
                serial: serial,
                timestamp: timestamp,
                facelets: toKociembaFacelets(cp, co, ep, eo),
                state: {
                    CP: cp,
                    CO: co,
                    EP: ep,
                    EO: eo
                },
            }, faceletsUse);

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
class GanGen3ProtocolDriver extends GanTurnTracker implements GanProtocolDriver {

    constructor() { super(3); }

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

    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array,
        timestamp = now(), faceletsUse: GanFaceletsUse = () => 'live'): GanCubeEvent[] {

        var cubeEvents: GanCubeEvent[] = [];
        var msg = new GanProtocolMessageView(eventMessage);

        var magic = msg.getBitWord(0, 8);
        var eventType = msg.getBitWord(8, 8);
        var dataLength = msg.getBitWord(16, 8);

        if (magic == 0x55 && dataLength > 0) {

            if (eventType == 0x01) { // MOVE

                if (this.lastSerial != -1) { // Accept move events only after first facelets state event received

                    let cubeTimestamp = msg.getBitWord(24, 32, true);
                    let serial = msg.getBitWord(56, 16, true);

                    let direction = msg.getBitWord(72, 2);
                    let face = [2, 32, 8, 1, 16, 4].indexOf(msg.getBitWord(74, 6));
                    let move = "URFDLB".charAt(face) + " '".charAt(direction);

                    // put move event into FIFO buffer
                    if (face >= 0 && direction <= 1) {
                        if (this.bufferTurn({
                            type: "MOVE",
                            serial: serial,
                            timestamp: timestamp,
                            localTimestamp: timestamp,
                            cubeTimestamp: cubeTimestamp,
                            face: face,
                            direction: direction,
                            move: move.trim()
                        })) this.checkAfterIdle(conn);
                    }
                    cubeEvents = this.drain(conn);

                }

            } else if (eventType == 0x06) { // MOVE_HISTORY

                return this.parseHistory(conn, msg, dataLength, timestamp);

            } else if (eventType == 0x02) { // FACELETS

                let serial = msg.getBitWord(24, 16, true);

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

                return this.acceptSnapshot(conn, {
                    type: "FACELETS",
                    serial: serial,
                    timestamp: timestamp,
                    facelets: toKociembaFacelets(cp, co, ep, eo),
                    state: {
                        CP: cp,
                        CO: co,
                        EP: ep,
                        EO: eo
                    },
                }, faceletsUse);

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
 *  - GAN 251 UI (2x2)
 */
class GanGen4ProtocolDriver extends GanTurnTracker implements GanProtocolDriver {

    constructor(private readonly cubeSize: 2 | 3 = 3) { super(4); }

    // Used to store partial result acquired from hardware info events
    private hwInfo: { [key: number]: string } = {};

    /** Set when we have seen at least one 0xEC GYRO packet this connection (not cleared on REQUEST_HARDWARE). */
    private gyroObserved: boolean = false;

    /** Set when a full HARDWARE snapshot was emitted for the current hwInfo assembly; reset when REQUEST_HARDWARE clears hwInfo. */
    private hardwareInfoEmitted: boolean = false;

    createCommandMessage(command: GanCubeCommand): Uint8Array | undefined {
        var msg: Uint8Array | undefined = new Uint8Array(20).fill(0);
        switch (command.type) {
            case 'REQUEST_FACELETS':
                msg.set([0xDD, 0x04, 0x00, 0xED, 0x00, 0x00]);
                break;
            case 'REQUEST_HARDWARE':
                this.hwInfo = {};
                this.hardwareInfoEmitted = false;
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

    private buildHardwareEvent(timestamp: number): GanCubeEvent {
        return {
            type: "HARDWARE",
            timestamp: timestamp,
            hardwareName: this.hwInfo[0xFC],
            hardwareVersion: this.hwInfo[0xFE],
            softwareVersion: this.hwInfo[0xFD],
            productDate: this.hwInfo[0xFA],
            gyroSupported: this.gyroObserved
        };
    }

    handleStateEvent(conn: GanCubeRawConnection, eventMessage: Uint8Array,
        timestamp = now(), faceletsUse: GanFaceletsUse = () => 'live'): GanCubeEvent[] {

        var cubeEvents: GanCubeEvent[] = [];
        var msg = new GanProtocolMessageView(eventMessage);

        var eventType = msg.getBitWord(0, 8);
        var dataLength = msg.getBitWord(8, 8);

        if (eventType == 0x01) { // MOVE

            if (this.lastSerial != -1) { // Accept move events only after first facelets state event received

                // One BLE notification may contain multiple MOVE chunks (72 bits each). Only reading the first
                // chunk drops later face turns (common on slice moves) until MOVE_HISTORY catches up
                const msgBitLen = eventMessage.length * 8;
                let off = 0;
                let accepted = false;
                while (off + 72 <= msgBitLen && msg.getBitWord(off, 8) === 0x01) {
                    let cubeTimestamp = msg.getBitWord(off + 16, 32, true);
                    let serial = msg.getBitWord(off + 48, 16, true);

                    let direction = msg.getBitWord(off + 64, 2);
                    let face = [2, 32, 8, 1, 16, 4].indexOf(msg.getBitWord(off + 66, 6));
                    let move = "URFDLB".charAt(face) + " '".charAt(direction);

                    if (face < 0 || direction > 1) break;

                    if (this.bufferTurn({
                        type: "MOVE",
                        serial: serial,
                        timestamp: timestamp,
                        localTimestamp: timestamp,
                        cubeTimestamp: cubeTimestamp,
                        face: face,
                        direction: direction,
                        move: move.trim()
                    })) accepted = true;
                    off += 72;
                }
                if (accepted) this.checkAfterIdle(conn);
                cubeEvents = this.drain(conn);

            }

        } else if (eventType == 0xD1) { // MOVE_HISTORY

            return this.parseHistory(conn, msg, dataLength, timestamp);

        } else if (eventType == 0xED) { // FACELETS

            let serial = msg.getBitWord(16, 16, true);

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
            if (this.cubeSize === 3) {
                for (let i = 0; i < 11; i++) {
                    ep.push(msg.getBitWord(69 + i * 4, 4));
                    eo.push(msg.getBitWord(113 + i, 1));
                }
                ep.push(66 - sum(ep));
                eo.push((2 - (sum(eo) % 2)) % 2);
            }

            return this.acceptSnapshot(conn, {
                type: "FACELETS",
                serial: serial,
                timestamp: timestamp,
                facelets: this.cubeSize === 2 ? to2x2Facelets(cp, co) : toKociembaFacelets(cp, co, ep, eo),
                state: {
                    CP: cp,
                    CO: co,
                    EP: ep,
                    EO: eo
                },
            }, faceletsUse);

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
                this.hardwareInfoEmitted = true;
                cubeEvents.push(this.buildHardwareEvent(timestamp));
            }

        } else if (eventType == 0xEC) { // GYRO

            const firstGyroThisSession = !this.gyroObserved;
            this.gyroObserved = true;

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

            if (firstGyroThisSession && this.hardwareInfoEmitted && Object.keys(this.hwInfo).length == 4) {
                cubeEvents.push(this.buildHardwareEvent(timestamp));
            }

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

