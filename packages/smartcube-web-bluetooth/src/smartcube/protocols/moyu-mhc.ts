
import { Subject } from 'rxjs';
import { SmartCubeConnection, SmartCubeEvent, SmartCubeCommand, SmartCubeCapabilities, SmartCubeProtocolInfo, MacAddressProvider } from '../types';
import type { AttachmentContext } from '../attachment/types';
import { normalizeUuid } from '../attachment/normalize-uuid';
import { SmartCubeProtocol, registerProtocol } from '../protocol';
import { CubieCube, SOLVED_FACELET } from '../cubie-cube';
import { inferSingleMissingMove, PendingSnapshot, readCube } from '../recovery';
import { now, findCharacteristic } from '../ble-utils';
import {
    MoyuV1Client,
    type MoyuV1CubeStatePayload,
    moyuStickersToFaceletString,
    MOYU_V1_SOLVED_STICKERS,
} from './moyu-v1';

const UUID_SUFFIX = '-0000-1000-8000-00805f9b34fb';
const SERVICE_UUID = '00001000' + UUID_SUFFIX;
const CHRCT_UUID_WRITE = '00001001' + UUID_SUFFIX;
const CHRCT_UUID_READ = '00001002' + UUID_SUFFIX;
const CHRCT_UUID_TURN = '00001003' + UUID_SUFFIX;
const CHRCT_UUID_GYRO = '00001004' + UUID_SUFFIX;

const FACE_ORDER_LEN = 6;
const DEVICE_FACE_TO_AXIS = [3, 4, 5, 1, 2, 0] as const;

function normalizeQuaternion(q: { w: number; x: number; y: number; z: number }): {
    w: number;
    x: number;
    y: number;
    z: number;
} {
    const n = Math.hypot(q.w, q.x, q.y, q.z) || 1;
    return { w: q.w / n, x: q.x / n, y: q.y / n, z: q.z / n };
}

const MOYU_MHC_PROTOCOL: SmartCubeProtocolInfo = { id: 'moyu-mhc', name: 'MoYu MHC' };

class MoyuMhcConnection implements SmartCubeConnection {
    readonly deviceName: string;
    readonly deviceMAC: string;
    readonly protocol: SmartCubeProtocolInfo = MOYU_MHC_PROTOCOL;
    readonly capabilities: SmartCubeCapabilities;
    events$: Subject<SmartCubeEvent>;

    private device: BluetoothDevice;
    private writeChrct: BluetoothRemoteGATTCharacteristic | null = null;
    private readChrct: BluetoothRemoteGATTCharacteristic | null = null;
    private turnChrct: BluetoothRemoteGATTCharacteristic | null = null;
    private gyroChrct: BluetoothRemoteGATTCharacteristic | null = null;
    private v1: MoyuV1Client | null = null;
    private faceStatus = [0, 0, 0, 0, 0, 0];
    private curCubie = new CubieCube();
    private prevCubie = new CubieCube();
    private turnRevision = 0;
    private lastPacket?: Uint8Array;
    private ticks?: number;
    private initialized = false;
    private resetting = false;
    private readonly ahead = new PendingSnapshot<MoyuV1CubeStatePayload>();
    private lastBatteryLevel: number | null = null;
    private batteryInterval: ReturnType<typeof setInterval> | null = null;

    constructor(device: BluetoothDevice) {
        this.device = device;
        this.deviceName = device.name || 'MHC';
        this.deviceMAC = '';
        this.events$ = new Subject<SmartCubeEvent>();
        this.capabilities = {
            gyroscope: false,
            battery: false,
            facelets: false,
            reportsFaceletsWithMoves: true,
            hardware: false,
            reset: false,
        };
    }

    private onTurnEvent = (event: Event): void => {
        const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
        if (!value) return;
        this.parseTurn(value);
    };

    private onReadEvent = (event: Event): void => {
        const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
        if (!value || !this.v1) return;
        this.v1.onReadNotification(value);
    };

    private onGyroEvent = (event: Event): void => {
        const e = (event.target as BluetoothRemoteGATTCharacteristic).value;
        if (!e || e.byteLength < 20) return;
        const fw = e.getFloat32(4, true);
        const fx = e.getFloat32(8, true);
        const fy = e.getFloat32(12, true);
        const fz = e.getFloat32(16, true);
        const quaternion = normalizeQuaternion({
            w: fw,
            x: fx,
            y: -fy,
            z: fz,
        });
        const timestamp = now();
        this.events$.next({
            timestamp,
            type: 'GYRO',
            quaternion,
        });
    };

    private commitSnapshot({ stickers, angles }: MoyuV1CubeStatePayload, timestamp: number, reset = false): void {
        const facelets = moyuStickersToFaceletString(stickers);
        const cube = readCube(facelets);
        if (!cube) return;
        const before = this.prevCubie.toFaceCube();
        const diff = this.initialized && !reset && before !== facelets;
        const inferred = diff ? inferSingleMissingMove(before, facelets) : null;
        this.initialized = true;
        this.prevCubie = cube;
        for (let i = 0; i < FACE_ORDER_LEN; i++) this.faceStatus[i] = (angles[i] ?? 0) % 9;
        if (inferred) {
            this.events$.next({ type: 'MOVE', ...inferred, timestamp,
                recovered: 'inferred', cubeTimestamp: null, localTimestamp: null });
        }
        this.events$.next({ timestamp, type: 'FACELETS', source: 'device', facelets,
            ...(reset && { stateReset: true as const }),
            ...(diff && !inferred && { incomplete: true as const }) });
    }

    private async readState(): Promise<void> {
        if (!this.v1) return;
        const revision = this.turnRevision;
        const state = await this.v1.getCubeState();
        const timestamp = now();
        // Angle reports have no turn serial. Never apply a read from before
        // intervening motion, including partial rotations of a single face.
        if (revision !== this.turnRevision) return;
        if (this.initialized && moyuStickersToFaceletString(state.stickers) !== this.prevCubie.toFaceCube()) {
            this.ahead.defer(state, s => this.commitSnapshot(s, timestamp));
        } else {
            this.ahead.clear();
            this.commitSnapshot(state, timestamp);
        }
    }

    private parseTurn(data: DataView): void {
        const timestamp = now();
        if (data.byteLength < 1) return;
        const nMoves = data.getUint8(0);
        if (!nMoves || data.byteLength < 1 + nMoves * 6) return;
        const packet = new Uint8Array(data.buffer, data.byteOffset, 1 + 6 * nMoves);
        if (data.getUint32(1) !== 0 && this.lastPacket?.length === packet.length &&
            this.lastPacket.every((v, i) => v === packet[i])) return;
        this.lastPacket = packet.slice();
        this.turnRevision++;
        this.ahead.clear();

        for (let i = 0; i < nMoves; i++) {
            const offset = 1 + i * 6;
            const rawTicks = data.getUint16(offset, true) * 65536 + data.getUint16(offset + 2, true);
            const step = this.ticks === undefined ? 0 : (rawTicks - this.ticks) | 0;
            // A zero register is meaningful when it follows a genuine wrap.
            // Otherwise keep the turn without manufacturing a hardware time.
            const timed = rawTicks !== 0 || step > 0;
            if (timed) this.ticks = this.ticks === undefined || step < 0 ? rawTicks : this.ticks + step;
            const ts = timed ? Math.round(this.ticks! / 65536 * 1000) : null;

            const face = data.getUint8(offset + 4);
            if (face >= FACE_ORDER_LEN) continue;

            const dir = Math.round(data.getInt8(offset + 5) / 36);
            const prevRot = this.faceStatus[face]!;
            const curRot = this.faceStatus[face]! + dir;
            this.faceStatus[face] = (curRot + 9) % 9;

            const axis = DEVICE_FACE_TO_AXIS[face]!;
            let pow: number;
            if (prevRot >= 5 && curRot <= 4) {
                pow = 2;
            } else if (prevRot <= 4 && curRot >= 5) {
                pow = 0;
            } else {
                continue;
            }

            const m = axis * 3 + pow;
            const moveStr = ("URFDLB".charAt(axis) + " 2'".charAt(pow)).trim();

            CubieCube.CubeMult(this.prevCubie, CubieCube.moveCube[m]!, this.curCubie);
            const faceletStr = this.curCubie.toFaceCube();

            this.events$.next({
                timestamp,
                type: "MOVE",
                face: axis,
                direction: pow === 0 ? 0 : 1,
                move: moveStr,
                localTimestamp: timestamp,
                cubeTimestamp: ts,
                ...(step < 0 && { clockDiscontinuity: true as const }),
            });

            this.events$.next({
                timestamp,
                type: "FACELETS",
                source: "moves",
                facelets: faceletStr
            });

            const tmp = this.curCubie;
            this.curCubie = this.prevCubie;
            this.prevCubie = tmp;
        }
    }

    private emitBatteryLevel(rawLevel: number, timestamp = now(), forceEmission = false): void {
        if (!Number.isFinite(rawLevel)) {
            return;
        }
        const batteryLevel = Math.min(100, Math.max(0, Math.round(rawLevel)));
        if (!forceEmission && this.lastBatteryLevel === batteryLevel) {
            return;
        }
        this.lastBatteryLevel = batteryLevel;
        this.events$.next({
            timestamp,
            type: 'BATTERY',
            batteryLevel,
        });
    }

    private async pollBattery(): Promise<void> {
        if (!this.v1) {
            return;
        }
        try {
            const b = await this.v1.getBatteryInfo();
            this.emitBatteryLevel(b.value.percentage);
        } catch {
            /* ignore failed optional commands */
        }
    }

    private onDisconnect = (): void => {
        this.turnRevision++;
        this.ahead.clear();
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnect);
        this.lastBatteryLevel = null;
        if (this.batteryInterval) {
            clearInterval(this.batteryInterval);
            this.batteryInterval = null;
        }
        this.events$.next({ timestamp: now(), type: "DISCONNECT" });
        this.events$.complete();
    };

    private updateCapabilities(): void {
        const hasV1 = this.v1 !== null;
        this.capabilities.auditMs = hasV1 ? 240 : undefined;
        this.capabilities.gyroscope = this.gyroChrct !== null;
        this.capabilities.battery = hasV1;
        this.capabilities.facelets = hasV1;
        this.capabilities.hardware = hasV1;
        this.capabilities.reset = hasV1;
    }

    async init(): Promise<void> {
        this.device.addEventListener('gattserverdisconnected', this.onDisconnect);
        const gatt = await this.device.gatt!.connect();
        const service = await gatt.getPrimaryService(SERVICE_UUID);
        const chrcts = await service.getCharacteristics();

        this.writeChrct = findCharacteristic(chrcts, CHRCT_UUID_WRITE);
        this.readChrct = findCharacteristic(chrcts, CHRCT_UUID_READ);
        this.turnChrct = findCharacteristic(chrcts, CHRCT_UUID_TURN);
        this.gyroChrct = findCharacteristic(chrcts, CHRCT_UUID_GYRO);

        if (this.writeChrct && this.readChrct) {
            this.v1 = new MoyuV1Client(this.writeChrct);
        }

        if (this.readChrct) {
            this.readChrct.addEventListener('characteristicvaluechanged', this.onReadEvent);
            await this.readChrct.startNotifications();
        }

        if (this.turnChrct) {
            this.turnChrct.addEventListener('characteristicvaluechanged', this.onTurnEvent);
            await this.turnChrct.startNotifications();
        }

        if (this.gyroChrct) {
            this.gyroChrct.addEventListener('characteristicvaluechanged', this.onGyroEvent);
            await this.gyroChrct.startNotifications();
        }

        this.updateCapabilities();

        if (this.v1) {
            await this.pollBattery();
            this.batteryInterval = setInterval(() => {
                void this.pollBattery();
            }, 60_000);
            try {
                await this.readState();
            } catch {
                // Turn notifications can still be used independently of V1.
            }
        }
        if (!this.initialized) {
            this.events$.next({ timestamp: now(), type: 'FACELETS', source: 'moves',
                facelets: this.prevCubie.toFaceCube() });
        }
    }

    async sendCommand(command: SmartCubeCommand): Promise<void> {
        if (!this.v1) return;

        if (this.resetting) throw new Error('A MoYu reset is in progress');
        if (command.type === 'REQUEST_RESET') {
            // V1 identifies replies by command and request id. Only a new
            // solved device read following the write can confirm a reset.
            this.resetting = true;
            const revision = ++this.turnRevision;
            this.ahead.clear();
            try {
                await this.v1.setCubeState(MOYU_V1_SOLVED_STICKERS, [0, 0, 0, 0, 0, 0]);
                const state = await this.v1.getCubeState();
                if (revision !== this.turnRevision || moyuStickersToFaceletString(state.stickers) !== SOLVED_FACELET) {
                    throw new Error('MoYu reset not confirmed');
                }
                this.commitSnapshot(state, now(), true);
            } finally {
                this.resetting = false;
            }
            return;
        }
        const ts = now();
        try {
            if (command.type === 'REQUEST_FACELETS') {
                await this.readState();
            } else if (command.type === 'REQUEST_BATTERY') {
                const b = await this.v1.getBatteryInfo();
                this.emitBatteryLevel(b.value.percentage, ts, true);
            } else if (command.type === 'REQUEST_HARDWARE') {
                const h = await this.v1.getHardwareInfo();
                this.events$.next({
                    timestamp: ts,
                    type: 'HARDWARE',
                    softwareVersion: `${h.major}.${h.minor}.${h.patch}`,
                    hardwareVersion: `boot:${h.bootCount}`,
                    gyroSupported: this.capabilities.gyroscope,
                });
            }
        } catch {
            /* ignore failed optional commands */
        }
    }

    async disconnect(): Promise<void> {
        this.turnRevision++;
        this.ahead.clear();
        if (this.readChrct) {
            this.readChrct.removeEventListener('characteristicvaluechanged', this.onReadEvent);
            await this.readChrct.stopNotifications().catch(() => {});
        }
        if (this.turnChrct) {
            this.turnChrct.removeEventListener('characteristicvaluechanged', this.onTurnEvent);
            await this.turnChrct.stopNotifications().catch(() => {});
        }
        if (this.gyroChrct) {
            this.gyroChrct.removeEventListener('characteristicvaluechanged', this.onGyroEvent);
            await this.gyroChrct.stopNotifications().catch(() => {});
        }
        this.lastBatteryLevel = null;
        if (this.batteryInterval) {
            clearInterval(this.batteryInterval);
            this.batteryInterval = null;
        }
        this.readChrct = null;
        this.turnChrct = null;
        this.gyroChrct = null;
        this.writeChrct = null;
        this.v1 = null;
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnect);
        this.events$.next({ timestamp: now(), type: "DISCONNECT" });
        this.events$.complete();
        if (this.device.gatt?.connected) {
            this.device.gatt.disconnect();
        }
    }
}

const moyuMhcProtocol: SmartCubeProtocol = {
    nameFilters: [
        { namePrefix: "MHC" }
    ],
    optionalServices: [SERVICE_UUID],

    matchesDevice(device: BluetoothDevice): boolean {
        const name = device.name || '';
        return name.startsWith('MHC');
    },

    gattAffinity(serviceUuids: ReadonlySet<string>, _device: BluetoothDevice): number {
        return serviceUuids.has(normalizeUuid(SERVICE_UUID)) ? 110 : 0;
    },

    async connect(
        device: BluetoothDevice,
        _macProvider?: MacAddressProvider,
        _context?: AttachmentContext
    ): Promise<SmartCubeConnection> {
        const conn = new MoyuMhcConnection(device);
        await conn.init();
        return conn;
    }
};

registerProtocol(moyuMhcProtocol);

export { moyuMhcProtocol };
