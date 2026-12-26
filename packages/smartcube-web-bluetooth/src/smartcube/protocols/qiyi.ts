import { Subject } from 'rxjs';
import { ModeOfOperation } from 'aes-js';
import { SmartCubeConnection, SmartCubeEvent, SmartCubeCommand, SmartCubeCapabilities, SmartCubeProtocolInfo, MacAddressProvider } from '../types';
import type { AttachmentContext } from '../attachment/types';
import { normalizeUuid } from '../attachment/normalize-uuid';
import { getCachedMacForDevice, normalizeMacAddress, waitForManufacturerData } from '../attachment/address-hints';
import { buildQiYiMacCandidatesFromName } from '../attachment/mac-candidates';
import { probeQiYiMac } from '../attachment/mac-probe-qiyi';
import { SmartCubeProtocol, registerProtocol } from '../protocol';
import { CubieCube, SOLVED_FACELET } from '../cubie-cube';
import { inferSingleMissingMove, PendingSnapshot, readCube } from '../recovery';
import { now, findCharacteristic, extractMacFromManufacturerData } from '../ble-utils';
import { writeGattCharacteristicValue } from '../../gatt-characteristic-write';

const UUID_SUFFIX = '-0000-1000-8000-00805f9b34fb';
const SERVICE_UUID = '0000fff0' + UUID_SUFFIX;
const CHRCT_UUID_CUBE = '0000fff6' + UUID_SUFFIX;

const QIYI_CIC_LIST = [0x0504];
const QIYI_KEY = [87, 177, 249, 171, 205, 90, 232, 167, 156, 185, 140, 231, 87, 140, 81, 8];

type QiYiSnapshot = { facelets: string; ticks: number; timestamp: number; cube: CubieCube };

function crc16modbus(data: number[]): number {
    let crc = 0xFFFF;
    for (let i = 0; i < data.length; i++) {
        crc ^= data[i];
        for (let j = 0; j < 8; j++) {
            crc = (crc & 0x1) > 0 ? (crc >> 1) ^ 0xa001 : crc >> 1;
        }
    }
    return crc;
}

class QiYiEncrypter {
    private cipher: any;

    constructor() {
        this.cipher = new ModeOfOperation.ecb(new Uint8Array(QIYI_KEY));
    }

    encrypt(data: number[]): number[] {
        const result: number[] = [];
        for (let i = 0; i < data.length; i += 16) {
            const block = data.slice(i, i + 16);
            const encrypted = this.cipher.encrypt(new Uint8Array(block));
            for (let j = 0; j < 16; j++) {
                result[i + j] = encrypted[j];
            }
        }
        return result;
    }

    decrypt(data: number[]): number[] {
        const result: number[] = [];
        for (let i = 0; i < data.length; i += 16) {
            const block = data.slice(i, i + 16);
            const decrypted = this.cipher.decrypt(new Uint8Array(block));
            for (let j = 0; j < 16; j++) {
                result[i + j] = decrypted[j];
            }
        }
        return result;
    }
}

function parseFacelet(faceMsg: number[]): string {
    const ret: string[] = [];
    for (let i = 0; i < 54; i++) {
        ret.push("LRDUFB".charAt((faceMsg[i >> 1] >> ((i % 2) << 2)) & 0xf));
    }
    return ret.join("");
}

/** Device timestamps in bytes 3–6 and history slots: big-endian uint32 */
function readQiYiTimestampBE(msg: number[], offset: number, reference?: number): number {
    const raw = ((msg[offset]! << 24) | (msg[offset + 1]! << 16) | (msg[offset + 2]! << 8) | msg[offset + 3]!) >>> 0;
    // The signed modular distance keeps late packets behind the last accepted
    // turn even when either the high bit or the full device clock rolls over.
    return reference === undefined ? raw : reference + ((raw - reference) | 0);
}

/** Collect primary + all 11 history slots (bytes 36..90) */
function collectQiYiStateChangeMoves(msg: number[], headerTs: number): [number, number][] {
    const out: [number, number][] = [[msg[34]!, headerTs]];
    for (let i = 0; i < 11; i++) {
        const off = 36 + 5 * i;
        if (off + 5 > msg.length) break;
        let allFf = true;
        for (let j = 0; j < 5; j++) {
            if (msg[off + j] !== 0xff) {
                allFf = false;
                break;
            }
        }
        if (allFf) continue;
        const slotTs = readQiYiTimestampBE(msg, off, headerTs);
        if (slotTs > headerTs) continue;
        const code = msg[off + 4]!;
        out.push([code, slotTs]);
    }
    out.sort((a, b) => a[1] - b[1]);
    const seen = new Set<string>();
    return out.filter(([code, t]) => {
        const k = `${code},${t}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
    });
}

const QIYI_PROTOCOL: SmartCubeProtocolInfo = { id: 'qiyi', name: 'QiYi' };

class QiYiConnection implements SmartCubeConnection {
    readonly deviceName: string;
    readonly deviceMAC: string;
    readonly protocol: SmartCubeProtocolInfo = QIYI_PROTOCOL;
    readonly capabilities: SmartCubeCapabilities = {
        gyroscope: false,
        battery: true,
        facelets: true,
        hardware: true,
        reportsFaceletsWithMoves: true,
        auditMs: 180,
        reset: false
    };
    events$: Subject<SmartCubeEvent>;

    private device: BluetoothDevice;
    private cubeChrct: BluetoothRemoteGATTCharacteristic | null = null;
    private encrypter: QiYiEncrypter;
    private curCubie = new CubieCube();
    private prevCubie = new CubieCube();
    private lastTs?: number;
    private readonly ahead = new PendingSnapshot<QiYiSnapshot>();
    private hello?: { sentAt: number; write: Promise<void> };
    private lastBatteryLevel: number | null = null;
    private forceNextBatteryEmission = false;
    private writeChain: Promise<void> = Promise.resolve();

    constructor(device: BluetoothDevice, mac: string) {
        this.device = device;
        this.deviceName = device.name || 'QiYi';
        this.deviceMAC = mac;
        this.events$ = new Subject<SmartCubeEvent>();
        this.encrypter = new QiYiEncrypter();
    }

    private sendMessage(content: number[]): Promise<void> {
        if (!this.cubeChrct) return Promise.reject(new Error('[QiYi] Not connected'));
        const ch = this.cubeChrct;
        const run = async (): Promise<void> => {
            const msg = [0xfe];
            msg.push(4 + content.length);
            for (let i = 0; i < content.length; i++) {
                msg.push(content[i]!);
            }
            const crc = crc16modbus(msg);
            msg.push(crc & 0xff, crc >> 8);
            const npad = (16 - msg.length % 16) % 16;
            for (let i = 0; i < npad; i++) {
                msg.push(0);
            }
            const encMsg = this.encrypter.encrypt(msg);
            await writeGattCharacteristicValue(ch, new Uint8Array(encMsg).buffer);
        };
        this.writeChain = this.writeChain.then(run, run);
        return this.writeChain;
    }

    private sendHello(): Promise<void> {
        // Battery and state are the same request. Do not let a lost reply
        // suppress an eventual retry.
        if (this.hello && now() - this.hello.sentAt < 500) return this.hello.write;
        const macBytes = this.deviceMAC.split(/[:-\s]+/).map(c => parseInt(c, 16));
        const content = [0x00, 0x6b, 0x01, 0x00, 0x00, 0x22, 0x06, 0x00, 0x02, 0x08, 0x00];
        for (let i = 5; i >= 0; i--) {
            content.push(macBytes[i] || 0);
        }
        const request = { sentAt: now(), write: this.sendMessage(content) };
        this.hello = request;
        void request.write.catch(() => { if (this.hello === request) this.hello = undefined; });
        return request.write;
    }

    private onCubeEvent = (event: Event): void => {
        const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
        if (!value) return;

        const timestamp = now();
        const encMsg: number[] = [];
        for (let i = 0; i < value.byteLength; i++) {
            encMsg[i] = value.getUint8(i);
        }

        const msg = this.encrypter.decrypt(encMsg);

        if (msg[0] === 0xCC && msg[1] === 0x10) {
            this.handleQuaternionPacket(msg);
            return;
        }

        const trimmed = msg.slice(0, msg[1]);
        if (trimmed.length < 3 || crc16modbus(trimmed) !== 0) {
            return;
        }

        this.parseCubeData(trimmed, timestamp);
    };

    private handleQuaternionPacket(msg: number[]): void {
        if (msg.length < 16) return;

        const expectedCrc = crc16modbus(msg.slice(0, 14));
        const actualCrc = msg[14] | (msg[15] << 8);
        if (expectedCrc !== actualCrc) return;

        if (!this.capabilities.gyroscope) {
            this.capabilities.gyroscope = true;
        }

        const dv = new DataView(Uint8Array.from(msg).buffer);
        const ax = dv.getInt16(6, false) / 1000;
        const ay = dv.getInt16(8, false) / 1000;
        const az = dv.getInt16(10, false) / 1000;
        const aw = dv.getInt16(12, false) / 1000;

        this.events$.next({
            timestamp: now(),
            type: "GYRO",
            quaternion: {
                x: ax,
                y: -az,
                z: ay,
                w: aw
            }
        });
    }

    private emitHardwareEvent(): void {
        this.events$.next({
            timestamp: now(),
            type: "HARDWARE",
            hardwareName: this.deviceName,
            gyroSupported: this.capabilities.gyroscope
        });
    }

    private emitBatteryLevel(rawLevel: number, timestamp = now()): void {
        if (!Number.isFinite(rawLevel)) {
            return;
        }
        const batteryLevel = Math.min(100, Math.max(0, Math.round(rawLevel)));
        const forceEmission = this.forceNextBatteryEmission;
        this.forceNextBatteryEmission = false;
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

    private commitSnapshot({ facelets, ticks, timestamp, cube }: QiYiSnapshot): void {
        this.ahead.clear();
        const diff = this.lastTs !== undefined && this.prevCubie.toFaceCube() !== facelets;
        const inferred = diff ? inferSingleMissingMove(this.prevCubie.toFaceCube(), facelets) : null;
        this.prevCubie = cube;
        // An unchanged state may also be two cancelling turns. A hello
        // timestamp alone is not evidence those turns were already delivered.
        if (diff || this.lastTs === undefined) this.lastTs = ticks;
        if (inferred) {
            this.events$.next({ type: 'MOVE', ...inferred, timestamp,
                recovered: 'inferred', cubeTimestamp: null, localTimestamp: null });
        }
        this.events$.next({ type: 'FACELETS', source: 'device', timestamp, facelets,
            ...(diff && !inferred && { incomplete: true as const }) });
    }

    private parseCubeData(msg: number[], timestamp = now()): void {
        if (msg[0] !== 0xfe || msg.length < 7) return;
        const opcode = msg[2]!;
        const ts = readQiYiTimestampBE(msg, 3, this.lastTs);

        if (opcode === 0x2) {
            this.hello = undefined;
            this.sendMessage(msg.slice(2, 7)).catch(() => {});
            this.emitBatteryLevel(msg[35]!, timestamp);
            if (ts < (this.ahead.pending?.ticks ?? this.lastTs ?? 0)) return;
            const facelets = parseFacelet(msg.slice(7, 34));
            const cube = readCube(facelets);
            if (!cube) return;
            const snapshot = { facelets, ticks: ts, timestamp, cube };
            // A hello response may already contain the turn in the next
            // notification. Give its hardware timestamp and history priority.
            if (this.lastTs !== undefined && facelets !== this.prevCubie.toFaceCube()) {
                this.ahead.defer(snapshot, s => this.commitSnapshot(s));
            } else {
                this.commitSnapshot(snapshot);
            }
            return;
        }

        if (opcode === 0x3) {
            const needsAck = msg.length > 91 && msg[91] !== 0;
            if (needsAck) {
                this.sendMessage(msg.slice(2, 7)).catch(() => {});
            }

            const candidates = collectQiYiStateChangeMoves(msg, ts);
            const newMoves = candidates.filter(
                ([code, moveTs]) => code >= 1 && code <= 12 && moveTs > (this.lastTs ?? 0),
            );

            // A capped history can silently lose turns. Compare its result
            // to the actual stickers before publishing intermediate states.
            const pending = this.ahead.pending;
            const device = readCube(parseFacelet(msg.slice(7, 34))) ?? (pending?.ticks === ts ? pending.cube : null);
            const reported = device?.toFaceCube();
            const steps = newMoves.map(([code, moveTs]) => {
                const axis = [4, 1, 3, 0, 2, 5][(code - 1) >> 1]!;
                const power = [0, 2][code & 1]!;
                CubieCube.CubeMult(this.prevCubie, CubieCube.moveCube[axis * 3 + power], this.curCubie);
                [this.prevCubie, this.curCubie] = [this.curCubie, this.prevCubie];
                return { axis, power, moveTs, facelet: this.prevCubie.toFaceCube() };
            });
            const incomplete = device && steps.length > 0 && reported !== steps[steps.length - 1].facelet;
            for (let k = 0; k < steps.length; k++) {
                const { axis, power, moveTs, facelet } = steps[k];
                const history = moveTs !== ts;
                this.lastTs = moveTs;
                this.events$.next({
                    timestamp, type: 'MOVE', face: axis,
                    direction: power === 0 ? 0 : 1,
                    move: "URFDLB".charAt(axis) + (power === 0 ? "" : "'"),
                    localTimestamp: history ? null : timestamp,
                    cubeTimestamp: Math.trunc(moveTs / 1.6),
                    ...(history && { recovered: 'history' as const }),
                    ...(incomplete && k === 0 && { incomplete: true as const }),
                });
                if (!incomplete) {
                    this.events$.next({ timestamp, type: 'FACELETS', facelets: facelet,
                        source: device && !history ? 'device' : 'moves' });
                }
            }
            if (incomplete && reported) {
                this.prevCubie = device;
                this.events$.next({ timestamp, type: 'FACELETS', source: 'device', facelets: reported, incomplete: true });
            }
            if (pending && this.lastTs !== undefined && this.lastTs >= pending.ticks) {
                this.ahead.clear();
            }
            this.emitBatteryLevel(msg[35]!, timestamp);
            return;
        }

        if (opcode === 0x4) {
            // Sync confirmation: emit solved state; no ACK for op 4 in reference protocol.
            if (msg[1] !== 38 || ts < (this.lastTs ?? 0)) return;
            this.ahead.clear();
            this.events$.next({
                timestamp,
                type: "FACELETS",
                source: "device",
                facelets: SOLVED_FACELET
            });
            this.prevCubie.fromFacelet(SOLVED_FACELET);
            this.lastTs = ts;
            return;
        }

        // Unknown opcode: do not advance lastTs (avoids skewing move history filters).
    }

    private onDisconnect = (): void => {
        this.ahead.clear();
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnect);
        this.lastBatteryLevel = null;
        this.forceNextBatteryEmission = false;
        this.events$.next({ timestamp: now(), type: "DISCONNECT" });
        this.events$.complete();
    };

    async init(): Promise<void> {
        this.device.addEventListener('gattserverdisconnected', this.onDisconnect);
        const gatt = await this.device.gatt!.connect();
        const service = await gatt.getPrimaryService(SERVICE_UUID);
        const chrcts = await service.getCharacteristics();
        this.cubeChrct = findCharacteristic(chrcts, CHRCT_UUID_CUBE);

        if (!this.cubeChrct) {
            throw new Error('[QiYi] Cannot find required characteristic');
        }

        this.cubeChrct.addEventListener('characteristicvaluechanged', this.onCubeEvent);
        await this.cubeChrct.startNotifications();
        await this.sendHello();
        // Verification subscribes after init and requires a fresh response.
        this.hello = undefined;
    }

    async sendCommand(command: SmartCubeCommand): Promise<void> {
        if (command.type === "REQUEST_FACELETS" || command.type === "REQUEST_BATTERY") {
            if (command.type === "REQUEST_BATTERY") {
                this.forceNextBatteryEmission = true;
            }
            await this.sendHello();
        } else if (command.type === "REQUEST_HARDWARE") {
            this.emitHardwareEvent();
        }
    }

    async disconnect(): Promise<void> {
        this.ahead.clear();
        if (this.cubeChrct) {
            this.cubeChrct.removeEventListener('characteristicvaluechanged', this.onCubeEvent);
            await this.cubeChrct.stopNotifications().catch(() => {});
            this.cubeChrct = null;
        }
        this.lastBatteryLevel = null;
        this.forceNextBatteryEmission = false;
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnect);
        this.events$.next({ timestamp: now(), type: "DISCONNECT" });
        this.events$.complete();
        if (this.device.gatt?.connected) {
            this.device.gatt.disconnect();
        }
    }
}

function parseQiYiMacFromMf(mfData: BluetoothManufacturerData | DataView | null): string | null {
    if (!mfData) {
        return null;
    }
    return normalizeMacAddress(extractMacFromManufacturerData(mfData, QIYI_CIC_LIST, true) ?? '');
}

async function connectQiYiDevice(
    device: BluetoothDevice,
    macProvider?: MacAddressProvider,
    context?: AttachmentContext
): Promise<SmartCubeConnection> {
    let mac = context?.macAddress ?? getCachedMacForDevice(device) ?? parseQiYiMacFromMf(context?.advertisementManufacturerData ?? null);
    if (!mac && macProvider) {
        const r = await macProvider(device, false);
        if (r) {
            mac = r;
        }
    }

    if (!mac) {
        const mfData = await waitForManufacturerData(device, context?.enableAddressSearch ? 8000 : 5000, data => !!parseQiYiMacFromMf(data));
        mac = parseQiYiMacFromMf(mfData);
    }

    if (!mac) {
        const c = buildQiYiMacCandidatesFromName(device.name);
        if (c.length === 1) {
            mac = c[0]!;
        }
    }

    if (!mac && context?.enableAddressSearch) {
        const candidates = buildQiYiMacCandidatesFromName(device.name);
        const timeoutMs = 3000;
        for (let i = 0; i < candidates.length; i++) {
            if (context.signal?.aborted) {
                break;
            }
            context.onStatus?.(`Testing address (${i + 1}/${candidates.length})…`);
            try {
                if (
                    await probeQiYiMac(device, candidates[i]!, {
                        timeoutMs,
                        signal: context.signal,
                    })
                ) {
                    mac = candidates[i]!;
                    break;
                }
            } catch {
                /* try next */
            }
        }
    }

    if (!mac && macProvider) {
        const r = await macProvider(device, true);
        if (r) {
            mac = r;
        }
    }

    if (!mac) {
        throw new Error('Unable to determine QiYi cube MAC address');
    }

    const conn = new QiYiConnection(device, mac);
    await conn.init();
    return conn;
}

const qiyiProtocol: SmartCubeProtocol = {
    nameFilters: [
        { namePrefix: "QY-QYSC" },
        { namePrefix: "XMD-TornadoV4-i" }
    ],
    optionalServices: [SERVICE_UUID],
    hasAddressData: data => !!parseQiYiMacFromMf(data),
    optionalManufacturerData: QIYI_CIC_LIST,

    matchesDevice(device: BluetoothDevice): boolean {
        const name = device.name || '';
        return name.startsWith('QY-QYSC') || name.startsWith('XMD-TornadoV4-i');
    },

    gattAffinity(serviceUuids: ReadonlySet<string>, _device: BluetoothDevice): number {
        return serviceUuids.has(normalizeUuid(SERVICE_UUID)) ? 110 : 0;
    },

    connect: connectQiYiDevice
};

registerProtocol(qiyiProtocol);

export { qiyiProtocol };
