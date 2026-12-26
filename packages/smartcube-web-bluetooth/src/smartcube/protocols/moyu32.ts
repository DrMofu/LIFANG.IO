
import { Subject } from 'rxjs';
import { ModeOfOperation } from 'aes-js';
import { SmartCubeConnection, SmartCubeEvent, SmartCubeCommand, SmartCubeCapabilities, SmartCubeProtocolInfo, MacAddressProvider } from '../types';
import type { AttachmentContext } from '../attachment/types';
import { normalizeUuid } from '../attachment/normalize-uuid';
import { getCachedMacForDevice, normalizeMacAddress, waitForManufacturerData } from '../attachment/address-hints';
import { buildMoyu32MacCandidatesFromName } from '../attachment/mac-candidates';
import { probeMoyu32Mac } from '../attachment/mac-probe-moyu32';
import { SmartCubeProtocol, registerProtocol } from '../protocol';
import { CubieCube } from '../cubie-cube';
import { inferSingleMissingMove, PendingSnapshot, readCube } from '../recovery';
import { parse2x2Facelets, to2x2Facelets } from '../facelets-2x2';
import { decodeMoyuMoveHistory } from './moyu32-move-history';
import { now, findCharacteristic, extractMacFromManufacturerData } from '../ble-utils';
import { writeGattCharacteristicValue } from '../../gatt-characteristic-write';

const SERVICE_UUID = '0783b03e-7735-b5a0-1760-a305d2795cb0';
const CHRT_UUID_READ = '0783b03e-7735-b5a0-1760-a305d2795cb1';
const CHRT_UUID_WRITE = '0783b03e-7735-b5a0-1760-a305d2795cb2';

/** Opcode 172 + payload to enable gyro notifications (MoYu WCU). */
const ENABLE_GYRO_PAYLOAD = Object.freeze([
    172, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
]) as readonly number[];

const BASE_KEY = [21, 119, 58, 92, 103, 14, 45, 31, 23, 103, 42, 19, 155, 103, 82, 87];
const BASE_IV = [17, 35, 38, 37, 134, 42, 44, 59, 85, 6, 127, 49, 126, 103, 33, 87];

// WCU broadcasts use 0x0000 for unbound cubes and 0xXX00 for common
// account prefixes. Chromium before 130 could not deserialize ID zero.
// https://github.com/cs0x7f/cstimer/blob/master/src/js/hardware/moyu32cube.js
function moyuCompanyIds(): number[] {
    const version = typeof navigator !== 'undefined' && /Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent);
    const start = version && Number(version[1]) < 130 ? 1 : 0;
    return Array.from({ length: 256 - start }, (_, i) => (i + start) << 8);
}

const MOYU_COMPANY_IDS = moyuCompanyIds();

function parseMoyu32MacFromMf(data: BluetoothManufacturerData | null): string | null {
    // The account prefix may vary on Bluefy. Prefer known IDs, then try
    // any other entries supplied by the browser for this selected device.
    if (!data) return null;
    const ids = Array.from(data.keys()).sort((x, y) => Number(MOYU_COMPANY_IDS.includes(y)) - Number(MOYU_COMPANY_IDS.includes(x)));
    for (const id of ids) {
        const mac = normalizeMacAddress(extractMacFromManufacturerData(data, [id], false) ?? '');
        if (mac) return mac;
    }
    return null;
}

class Moyu32Encrypter {
    private key: number[];
    private iv: number[];

    constructor(macBytes: number[]) {
        this.key = BASE_KEY.slice();
        this.iv = BASE_IV.slice();
        for (let i = 0; i < 6; i++) {
            this.key[i] = (this.key[i] + macBytes[5 - i]) % 255;
            this.iv[i] = (this.iv[i] + macBytes[5 - i]) % 255;
        }
    }

    decrypt(data: number[]): number[] {
        const ret = data.slice();
        const cipher = new ModeOfOperation.ecb(new Uint8Array(this.key));
        if (ret.length > 16) {
            const offset = ret.length - 16;
            const block = cipher.decrypt(new Uint8Array(ret.slice(offset)));
            for (let i = 0; i < 16; i++) {
                ret[i + offset] = block[i] ^ (~~this.iv[i]);
            }
        }
        const block = cipher.decrypt(new Uint8Array(ret.slice(0, 16)));
        for (let i = 0; i < 16; i++) {
            ret[i] = block[i] ^ (~~this.iv[i]);
        }
        return ret;
    }

    encrypt(data: number[]): number[] {
        const ret = data.slice();
        const cipher = new ModeOfOperation.ecb(new Uint8Array(this.key));
        for (let i = 0; i < 16; i++) {
            ret[i] ^= ~~this.iv[i];
        }
        const block = cipher.encrypt(new Uint8Array(ret.slice(0, 16)));
        for (let i = 0; i < 16; i++) {
            ret[i] = block[i];
        }
        if (ret.length > 16) {
            const offset = ret.length - 16;
            for (let i = 0; i < 16; i++) {
                ret[i + offset] ^= ~~this.iv[i];
            }
            const block2 = cipher.encrypt(new Uint8Array(ret.slice(offset, offset + 16)));
            for (let i = 0; i < 16; i++) {
                ret[i + offset] = block2[i];
            }
        }
        return ret;
    }
}

function parseFacelet(faceletBits: string, cubeSize: 2 | 3 = 3): string {
    const state: string[] = [];
    const faces = [2, 5, 0, 3, 4, 1]; // parse in order URFDLB instead of FBUDLR
    for (let i = 0; i < 6; i++) {
        const stickersPerFace = cubeSize === 2 ? 4 : 8;
        const faceBits = stickersPerFace * 3;
        const face = faceletBits.slice(faces[i] * faceBits, (faces[i] + 1) * faceBits);
        for (let j = 0; j < stickersPerFace; j++) {
            state.push("FBUDLR".charAt(parseInt(face.slice(j * 3, 3 + j * 3), 2)));
            if (cubeSize === 3 && j === 3) {
                state.push("FBUDLR".charAt(faces[i]));
            }
        }
    }
    return state.join('');
}

type MoyuSnapshot = { serial: number; timestamp: number; facelets: string; cube: CubieCube };

const MOYU32_PROTOCOL: SmartCubeProtocolInfo = { id: 'moyu32', name: 'MoYu32' };

class Moyu32Connection implements SmartCubeConnection {
    readonly deviceName: string;
    readonly deviceMAC: string;
    readonly protocol: SmartCubeProtocolInfo = MOYU32_PROTOCOL;
    readonly capabilities: SmartCubeCapabilities = {
        gyroscope: false,
        battery: true,
        facelets: true,
        hardware: true,
        reportsFaceletsWithMoves: true,
        reset: false
    };
    events$: Subject<SmartCubeEvent>;

    private device: BluetoothDevice;
    private readChrct: BluetoothRemoteGATTCharacteristic | null = null;
    private writeChrct: BluetoothRemoteGATTCharacteristic | null = null;
    private encrypter: Moyu32Encrypter | null = null;
    private prevCubie = new CubieCube();
    private curCubie = new CubieCube();
    private deviceTime = 0;
    private missingIntervals = 0;
    private prevMoveCnt = -1;
    private stateKnown = false;
    private readonly ahead = new PendingSnapshot<MoyuSnapshot>();
    private lastBatteryLevel: number | null = null;
    private forceNextBatteryEmission = false;
    private readonly cubeSize: 2 | 3;
    private batteryInterval: ReturnType<typeof setInterval> | null = null;

    constructor(device: BluetoothDevice, mac: string) {
        this.device = device;
        this.deviceName = device.name || 'WCU_MY3';
        this.cubeSize = this.deviceName.startsWith('WCU_MY22_') ? 2 : 3;
        if (this.cubeSize === 3) this.capabilities.auditMs = 150;
        this.deviceMAC = mac;
        this.events$ = new Subject<SmartCubeEvent>();
    }

    private sendRequest(req: number[]): Promise<void> {
        if (!this.writeChrct) return Promise.resolve();
        const encoded = this.encrypter ? this.encrypter.encrypt(req.slice()) : req;
        return writeGattCharacteristicValue(this.writeChrct, new Uint8Array(encoded).buffer).then(() => {});
    }

    private sendSimpleRequest(opcode: number): Promise<void> {
        const req = new Array(20).fill(0);
        req[0] = opcode;
        return this.sendRequest(req);
    }

    private onStateChanged = (event: Event): void => {
        const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
        if (!value || !this.encrypter) return;
        this.parseData(value);
    };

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

    private pollBattery = (): void => {
        void this.sendSimpleRequest(164).catch(() => {});
    };

    private commitSnapshot({ timestamp, serial, facelets, cube }: MoyuSnapshot): void {
        this.ahead.clear();
        const delta = this.prevMoveCnt < 0 ? 0 : (serial - this.prevMoveCnt) & 255;
        const inferred = delta === 1 && this.stateKnown && this.cubeSize === 3
            ? inferSingleMissingMove(this.prevCubie.toFaceCube(), facelets) : null;
        const incomplete = this.prevMoveCnt >= 0 && !inferred && (!this.stateKnown || delta > 0 ||
            (this.cubeSize === 3 && facelets !== this.prevCubie.toFaceCube()));
        this.missingIntervals += delta;
        this.prevMoveCnt = serial;
        this.prevCubie = cube;
        this.stateKnown = true;
        if (inferred) {
            this.events$.next({ type: 'MOVE', ...inferred, timestamp, serial,
                recovered: 'inferred', cubeTimestamp: null, localTimestamp: null });
        }
        this.events$.next({ type: 'FACELETS', timestamp, serial, facelets, source: 'device',
            ...(incomplete && { incomplete: true as const }) });
    }

    private parseData(value: DataView): void {
        const timestamp = now();
        if (value.byteLength < 16) return;
        const raw: number[] = [];
        for (let i = 0; i < value.byteLength; i++) {
            raw[i] = value.getUint8(i);
        }
        const decoded = this.encrypter ? this.encrypter.decrypt(raw) : raw;

        if ((decoded[0] | 0) === 171) {
            if (decoded.length < 17) return;
            if (!this.capabilities.gyroscope) {
                this.capabilities.gyroscope = true;
            }
            this.parseGyroData(decoded, timestamp);
            return;
        }

        const bits = decoded.map(b => ((b + 256) & 0xFF).toString(2).padStart(8, '0')).join('');
        const msgType = parseInt(bits.slice(0, 8), 2);

        if (msgType === 161) { // Hardware info
            let devName = '';
            for (let i = 0; i < 8; i++) {
                devName += String.fromCharCode(parseInt(bits.slice(8 + i * 8, 16 + i * 8), 2));
            }
            const hardwareVersion = parseInt(bits.slice(88, 96), 2) + "." + parseInt(bits.slice(96, 104), 2);
            const softwareVersion = parseInt(bits.slice(72, 80), 2) + "." + parseInt(bits.slice(80, 88), 2);

            this.events$.next({
                timestamp,
                type: "HARDWARE",
                hardwareName: devName.trim(),
                softwareVersion,
                hardwareVersion,
                gyroSupported: this.capabilities.gyroscope
            });
        } else if (msgType === 163) { // Facelets state
            // MY22 packs four stickers per face (72 bits), followed by the move counter.
            const stateEnd = this.cubeSize === 2 ? 80 : 152;
            if (bits.length < stateEnd + 8) return;
            const serial = parseInt(bits.slice(stateEnd, stateEnd + 8), 2);
            const facelets = parseFacelet(bits.slice(8, stateEnd), this.cubeSize);
            const cube = this.cubeSize === 2 ? parse2x2Facelets(facelets) : readCube(facelets);
            if (!cube) return;
            const snapshot = { serial, timestamp, facelets, cube };
            // Do not consume a move counter from a state response until the
            // matching notification has had a chance to supply its history.
            const delta = this.prevMoveCnt < 0 ? 0 : (serial - this.prevMoveCnt) & 255;
            if (delta >= 128) return;
            if (delta > 0) {
                const pending = this.ahead.pending;
                if (!pending || delta > ((pending.serial - this.prevMoveCnt) & 255)) {
                    this.ahead.defer(snapshot, s => this.commitSnapshot(s));
                }
            } else if (!this.ahead.pending) {
                this.commitSnapshot(snapshot);
            }
        } else if (msgType === 164) { // Battery
            this.emitBatteryLevel(parseInt(bits.slice(8, 16), 2), timestamp);
        } else if (msgType === 165) { // Move
            const history = decodeMoyuMoveHistory(bits, this.cubeSize);
            if (!history || this.prevMoveCnt === -1) return;
            let delta = (history.sequence - this.prevMoveCnt) & 255;
            if (delta >= 128 || (!delta && !this.missingIntervals)) return;

            // Both MY22 and MY3 carry a newest-first window. Ignore unused
            // startup slots without accepting invalid codes in actual turns.
            const faces = this.cubeSize === 2 ? 'FUR' : 'FBUDLR';
            const count = Math.min(delta, history.codes.length);
            if (history.codes.slice(0, count).some(code => code >= faces.length * 2)) return;
            const pending = this.ahead.pending;
            if (pending && ((pending.serial - this.prevMoveCnt) & 255) <= delta - count) {
                // Do not let an older pending state overwrite a newer burst.
                this.commitSnapshot(pending);
                delta = (history.sequence - this.prevMoveCnt) & 255;
            }
            const lost = delta > count;
            // A snapshot can restore turns but not the device clock. Look
            // for the missing intervals in the overlapping history window.
            const missing = history.timeOffsets.slice(count, count + this.missingIntervals);
            let clockGap = lost || missing.length < this.missingIntervals || missing.some(t => !t || t === 0xffff);
            if (!count && clockGap) return;
            if (!clockGap) {
                for (const elapsed of missing) this.deviceTime += elapsed;
            }
            this.missingIntervals = 0;
            if (lost) this.stateKnown = false;
            for (let i = count - 1; i >= 0; i--) {
                const code = history.codes[i];
                const face = "URFDLB".indexOf(faces.charAt(code >> 1));
                const direction = (code & 1) ? 2 : 0;
                const serial = (history.sequence - i) & 255;
                this.prevMoveCnt = serial;
                const offset = history.timeOffsets[i];
                const timed = !!offset && offset !== 0xffff;
                if (timed) this.deviceTime += offset;
                const matching = this.ahead.pending?.serial === serial ? this.ahead.pending : null;
                if (this.stateKnown) {
                    CubieCube.CubeMult(this.prevCubie, CubieCube.moveCube[face * 3 + direction], this.curCubie);
                    [this.prevCubie, this.curCubie] = [this.curCubie, this.prevCubie];
                }
                // Never publish a predicted solved state before reading a
                // contradictory hardware snapshot for the very same turn.
                const mismatch = matching && this.cubeSize === 3 && matching.facelets !== this.prevCubie.toFaceCube();
                this.events$.next({
                    type: 'MOVE', timestamp, serial, face, direction,
                    move: "URFDLB".charAt(face) + (direction ? "'" : ""),
                    localTimestamp: i === 0 ? timestamp : null,
                    cubeTimestamp: timed ? this.deviceTime : null,
                    ...(!timed && { clockOrigin: this.deviceTime }),
                    ...((!timed || clockGap) && { clockDiscontinuity: true as const }),
                    ...(i > 0 && { recovered: 'history' as const }),
                    ...((mismatch || (lost && i === count - 1)) && { incomplete: true as const }),
                });
                clockGap = false;

                if (matching) this.commitSnapshot(matching);
                // MY22 has separate physical-state and turn-alias streams.
                // Preserve its one 24-sticker projection per reported turn.
                if (this.stateKnown && (!matching || this.cubeSize === 2)) {
                    this.events$.next({
                        type: 'FACELETS', timestamp, serial, source: 'moves',
                        facelets: this.cubeSize === 2 ? to2x2Facelets(this.prevCubie) : this.prevCubie.toFaceCube()
                    });
                }
            }
            if (lost && !this.stateKnown) void this.sendSimpleRequest(163).catch(() => {});
        }
    }

    private parseGyroData(decoded: number[], timestamp: number): void {
        const dv = new DataView(Uint8Array.from(decoded).buffer);
        const scale = 1073741824; // 2^30
        let w = dv.getInt32(1, true) / scale;
        let x = dv.getInt32(5, true) / scale;
        let y = dv.getInt32(9, true) / scale;
        let z = dv.getInt32(13, true) / scale;

        const len = Math.hypot(w, x, y, z);
        if (len > 0) {
            w /= len;
            x /= len;
            y /= len;
            z /= len;
        }

        this.events$.next({
            timestamp,
            type: "GYRO",
            quaternion: { x, y, z, w }
        });
    }

    private onDisconnect = (): void => {
        this.ahead.clear();
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnect);
        this.lastBatteryLevel = null;
        this.forceNextBatteryEmission = false;
        if (this.batteryInterval) {
            clearInterval(this.batteryInterval);
            this.batteryInterval = null;
        }
        this.events$.next({ timestamp: now(), type: "DISCONNECT" });
        this.events$.complete();
    };

    async init(): Promise<void> {
        this.device.addEventListener('gattserverdisconnected', this.onDisconnect);
        const gatt = await this.device.gatt!.connect();
        const service = await gatt.getPrimaryService(SERVICE_UUID);
        const chrcts = await service.getCharacteristics();
        this.readChrct = findCharacteristic(chrcts, CHRT_UUID_READ);
        this.writeChrct = findCharacteristic(chrcts, CHRT_UUID_WRITE);

        if (!this.readChrct || !this.writeChrct) {
            throw new Error(
                !this.readChrct
                    ? '[Moyu32] Cannot find required characteristics'
                    : '[Moyu32] Cannot find write characteristic'
            );
        }

        this.readChrct.addEventListener('characteristicvaluechanged', this.onStateChanged);
        await this.readChrct.startNotifications();

        // Initialize encryption with MAC
        const macBytes = this.deviceMAC.split(/[:-\s]+/).map(c => parseInt(c, 16));
        this.encrypter = new Moyu32Encrypter(macBytes);

        await this.sendSimpleRequest(161); // Request cube info
        await this.sendSimpleRequest(163); // Request cube status (facelets)
        await this.sendSimpleRequest(164); // Request battery level

        // Some MoYu32 variants require an extra request burst before
        // gyro enable + steady-state status updates begin.
        await this.sendSimpleRequest(161);
        await this.sendSimpleRequest(163);
        await this.sendSimpleRequest(164);

        this.batteryInterval = setInterval(this.pollBattery, 60_000);
        await this.sendRequest(Array.from(ENABLE_GYRO_PAYLOAD));
        await this.sendSimpleRequest(163); // Refresh cube status after enabling gyro notifications
    }

    async sendCommand(command: SmartCubeCommand): Promise<void> {
        switch (command.type) {
            case "REQUEST_HARDWARE":
                await this.sendSimpleRequest(161);
                break;
            case "REQUEST_FACELETS":
                await this.sendSimpleRequest(163);
                break;
            case "REQUEST_BATTERY":
                this.forceNextBatteryEmission = true;
                await this.sendSimpleRequest(164);
                break;
        }
    }

    async disconnect(): Promise<void> {
        this.ahead.clear();
        if (this.readChrct) {
            this.readChrct.removeEventListener('characteristicvaluechanged', this.onStateChanged);
            await this.readChrct.stopNotifications().catch(() => {});
            this.readChrct = null;
        }
        this.lastBatteryLevel = null;
        this.forceNextBatteryEmission = false;
        if (this.batteryInterval) {
            clearInterval(this.batteryInterval);
            this.batteryInterval = null;
        }
        this.writeChrct = null;
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnect);
        this.events$.next({ timestamp: now(), type: "DISCONNECT" });
        this.events$.complete();
        if (this.device.gatt?.connected) {
            this.device.gatt.disconnect();
        }
    }
}

async function connectMoyu32Device(
    device: BluetoothDevice,
    macProvider?: MacAddressProvider,
    context?: AttachmentContext
): Promise<SmartCubeConnection> {
    let mac = context?.macAddress ?? getCachedMacForDevice(device) ?? parseMoyu32MacFromMf(context?.advertisementManufacturerData ?? null);
    if (!mac && macProvider) {
        const r = await macProvider(device, false);
        if (r) {
            mac = r;
        }
    }

    if (!mac) {
        const mfData = await waitForManufacturerData(device, context?.enableAddressSearch ? 8000 : 5000, data => !!parseMoyu32MacFromMf(data));
        mac = parseMoyu32MacFromMf(mfData);
    }

    if (!mac && context?.enableAddressSearch) {
        const candidates = buildMoyu32MacCandidatesFromName(device.name);
        const timeoutMs = 2000;
        for (let i = 0; i < candidates.length; i++) {
            if (context.signal?.aborted) {
                break;
            }
            context.onStatus?.(`Testing address (${i + 1}/${candidates.length})…`);
            try {
                if (
                    await probeMoyu32Mac(device, candidates[i]!, {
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
        throw new Error('Unable to determine MoYu32 cube MAC address');
    }

    const conn = new Moyu32Connection(device, mac);
    await conn.init();
    return conn;
}

const moyu32Protocol: SmartCubeProtocol = {
    nameFilters: [{ namePrefix: '^S' }, { namePrefix: 'WCU_' }, { namePrefix: 'WCU_MY3' }],
    optionalServices: [SERVICE_UUID],
    optionalManufacturerData: MOYU_COMPANY_IDS,
    filterByManufacturer: false,
    hasAddressData: data => !!parseMoyu32MacFromMf(data),

    matchesDevice(device: BluetoothDevice): boolean {
        const name = device.name || '';
        return name.startsWith('^S') || name.startsWith('WCU_') || name.startsWith('WCU_MY3');
    },

    gattAffinity(serviceUuids: ReadonlySet<string>, _device: BluetoothDevice): number {
        return serviceUuids.has(normalizeUuid(SERVICE_UUID)) ? 110 : 0;
    },

    connect: connectMoyu32Device
};

registerProtocol(moyu32Protocol);

export { moyu32Protocol };
