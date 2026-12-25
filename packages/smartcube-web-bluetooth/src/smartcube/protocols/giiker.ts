
import { Subject } from 'rxjs';
import { SmartCubeConnection, SmartCubeEvent, SmartCubeCommand, SmartCubeCapabilities, SmartCubeProtocolInfo, MacAddressProvider } from '../types';
import type { AttachmentContext } from '../attachment/types';
import { normalizeUuid } from '../attachment/normalize-uuid';
import { SmartCubeProtocol, registerProtocol } from '../protocol';
import { CubieCube } from '../cubie-cube';
import { PendingSnapshot, applyTurn, inferSingleMissingMove, isCubeSnapshot } from '../recovery';
import { now, findCharacteristic } from '../ble-utils';
import { gattQueueForCharacteristic, writeGattCharacteristicValue } from '../../gatt-characteristic-write';

const UUID_SUFFIX = '-0000-1000-8000-00805f9b34fb';
const SERVICE_UUID_DATA = '0000aadb' + UUID_SUFFIX;
const CHRCT_UUID_DATA = '0000aadc' + UUID_SUFFIX;
const SERVICE_UUID_RW = '0000aaaa' + UUID_SUFFIX;
const CHRCT_UUID_READ = '0000aaab' + UUID_SUFFIX;
const CHRCT_UUID_WRITE = '0000aaac' + UUID_SUFFIX;

const GIIKER_CFACELET = [
    [26, 15, 29], [20, 8, 9], [18, 38, 6], [24, 27, 44],
    [51, 35, 17], [45, 11, 2], [47, 0, 36], [53, 42, 33]
];

const GIIKER_EFACELET = [
    [25, 28], [23, 12], [19, 7], [21, 41],
    [32, 16], [5, 10], [3, 37], [30, 43],
    [52, 34], [48, 14], [46, 1], [50, 39]
];

const DECRYPT_KEY = [176, 81, 104, 224, 86, 137, 237, 119, 38, 26, 193, 161, 210, 126, 150, 81, 93, 13, 236, 249, 89, 235, 88, 24, 113, 81, 214, 131, 130, 199, 2, 169, 39, 165, 171, 41];
const CO_MASK = [-1, 1, -1, 1, 1, -1, 1, -1];

type GiikerHexPayload = {
    valhex: number[];
    logicalBytes: number;
};

function giikerHexPayload(value: DataView): GiikerHexPayload {
    const raw: number[] = [];
    for (let i = 0; i < 20; i++) {
        raw.push(value.getUint8(i));
    }

    let logicalBytes = raw.length;
    if (raw[18] === 0xa7) {
        const k1 = (raw[19] >> 4) & 0xf;
        const k2 = raw[19] & 0xf;
        for (let i = 0; i < 18; i++) {
            raw[i] = (raw[i] + DECRYPT_KEY[i + k1] + DECRYPT_KEY[i + k2]) & 0xFF;
        }
        logicalBytes = 18;
    }

    const valhex: number[] = [];
    for (let i = 0; i < logicalBytes; i++) {
        valhex.push((raw[i] >> 4) & 0xf);
        valhex.push(raw[i] & 0xf);
    }
    return { valhex, logicalBytes };
}

function giikerMoveString(faceNibble: number, dirNibble: number): string | null {
    const face = ["?", "B", "D", "L", "U", "R", "F"][faceNibble];
    if (!face || face === "?") return null;

    // Only accept explicit turn codes. A differing firmware convention
    // can still be recovered by comparing the full physical snapshots.
    const suffix = dirNibble === 1 ? "" : dirNibble === 2 || dirNibble === 9 ? "2" : dirNibble === 3 ? "'" : null;
    if (suffix === null) return null;
    return `${face}${suffix}`;
}

function parseState(value: DataView): { facelet: string; prevMoves: string[] } | null {
    if (value.byteLength < 20) return null;
    const { valhex, logicalBytes } = giikerHexPayload(value);
    if (valhex.slice(0, 8).some(id => !id || id > 8) ||
        valhex.slice(16, 28).some(id => !id || id > 12)) return null;

    const eo: number[] = [];
    for (let i = 0; i < 3; i++) {
        for (let mask = 8; mask !== 0; mask >>= 1) {
            eo.push((valhex[i + 28] & mask) ? 1 : 0);
        }
    }

    const cc = new CubieCube();
    for (let i = 0; i < 8; i++) {
        cc.ca[i] = (valhex[i] - 1) | (((3 + valhex[i + 8] * CO_MASK[i]) % 3) << 3);
    }
    for (let i = 0; i < 12; i++) {
        cc.ea[i] = ((valhex[i + 16] - 1) << 1) | eo[i];
    }
    const facelet = cc.toFaceCube(GIIKER_CFACELET, GIIKER_EFACELET);

    const prevMoves: string[] = [];
    // Newest first. Bytes after the logical payload are not moves.
    for (let i = 16; i < logicalBytes; i++) {
        const mv = giikerMoveString(valhex[i * 2], valhex[i * 2 + 1]);
        if (!mv) break;
        prevMoves.push(mv);
    }
    return { facelet, prevMoves };
}

const GIIKER_PROTOCOL: SmartCubeProtocolInfo = { id: 'giiker', name: 'Giiker' };

class GiikerConnection implements SmartCubeConnection {
    readonly deviceName: string;
    readonly deviceMAC: string;
    readonly protocol: SmartCubeProtocolInfo = GIIKER_PROTOCOL;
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
    private gatt: BluetoothRemoteGATTServer | null = null;
    private dataChrct: BluetoothRemoteGATTCharacteristic | null = null;
    private lastFacelet: string = '';
    private isReady = false;
    private revision = 0;
    private reading = false;
    private duringRead = new PendingSnapshot<{ value: DataView; timestamp: number }>();
    private rwReadChrct: BluetoothRemoteGATTCharacteristic | null = null;
    private rwWriteChrct: BluetoothRemoteGATTCharacteristic | null = null;
    private batteryInterval: ReturnType<typeof setInterval> | null = null;
    private onBatteryChanged: ((evt: Event) => void) | null = null;
    private lastBatteryLevel: number | null = null;
    private forceNextBatteryEmission = false;

    constructor(device: BluetoothDevice, name: string) {
        this.device = device;
        this.deviceName = name;
        this.deviceMAC = '';
        this.events$ = new Subject<SmartCubeEvent>();
    }

    private onStateChanged = (event: Event): void => {
        const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
        if (!value || value.byteLength < 20) return;
        const timestamp = now();
        if (this.reading) {
            // Some browsers fire this event as part of readValue(). Wait one
            // task for its promise so that a read is never timed as a live turn.
            this.flushNotification();
            this.duringRead.defer({ value, timestamp }, e => this.notify(e.value, e.timestamp), 0);
            return;
        }
        this.notify(value, timestamp);
    };

    private flushNotification(read?: DataView): void {
        const pending = this.duringRead.pending;
        if (!pending) return;
        this.duringRead.clear();
        const { value, timestamp } = pending;
        if (read && value.byteLength === read.byteLength &&
            new Uint8Array(value.buffer, value.byteOffset, value.byteLength).every((b, i) => b === read.getUint8(i))) return;
        this.notify(value, timestamp);
    }

    private notify(value: DataView, timestamp: number): void {
        this.revision++;
        this.acceptState(value, timestamp, false);
    }

    private acceptState(value: DataView, timestamp: number, read: boolean): void {
        const state = parseState(value);
        if (!state || !isCubeSnapshot(state.facelet)) return;
        const { facelet, prevMoves } = state;
        const before = this.lastFacelet;
        this.lastFacelet = facelet;
        if (!this.isReady || (before === facelet && !read)) return;

        let incomplete = false;
        if (before && before !== facelet) {
            // A suffix of recent turns is evidence only if replay exactly
            // matches the physical state. Do not replay stale history slots.
            let turns: string[] = [];
            for (let n = 1; n <= prevMoves.length; n++) {
                const candidate = prevMoves.slice(0, n).reverse();
                const result = candidate.reduce<string | null>((state, move) =>
                    state && applyTurn(state, move), before);
                if (result === facelet) {
                    turns = candidate;
                    break;
                }
            }
            const inferred = !turns.length && inferSingleMissingMove(before, facelet);
            if (inferred) turns = [inferred.move];
            incomplete = !turns.length;
            let intermediate = before;
            for (let i = 0; i < turns.length; i++) {
                const move = turns[i];
                const recovered = inferred ? 'inferred' : read || i < turns.length - 1 ? 'history' : undefined;
                this.events$.next({
                    timestamp, type: "MOVE", move, face: "URFDLB".indexOf(move[0]),
                    direction: move[1] === '2' ? 2 : move[1] === "'" ? 1 : 0,
                    localTimestamp: recovered ? null : timestamp, cubeTimestamp: null, receiptTimeOnly: true,
                    ...(recovered && { recovered })
                });
                if (i < turns.length - 1) {
                    intermediate = applyTurn(intermediate, move)!;
                    this.events$.next({ timestamp, type: "FACELETS", source: "moves", facelets: intermediate });
                }
            }
        }
        this.events$.next({
            timestamp, type: "FACELETS", source: "device", facelets: facelet,
            ...(incomplete && { incomplete: true })
        });
    }

    private async readState(data: BluetoothRemoteGATTCharacteristic): Promise<void> {
        if (!this.isReady || data !== this.dataChrct) return;
        const revision = this.revision;
        this.reading = true;
        try {
            const value = await data.readValue();
            this.flushNotification(value);
            // Some browsers dispatch the read as a notification too. Never
            // rewind the cube if an intervening turn already advanced it.
            if (!this.isReady || data !== this.dataChrct || revision !== this.revision) return;
            if (value.byteLength >= 20) this.acceptState(value, now(), true);
        } catch {
            this.flushNotification();
            if (this.isReady && this.lastFacelet && revision === this.revision) {
                this.events$.next({ timestamp: now(), type: "FACELETS", source: "cache", facelets: this.lastFacelet });
            }
        } finally {
            this.reading = false;
        }
    }

    private emitHardwareEvent(): void {
        this.events$.next({
            timestamp: now(),
            type: "HARDWARE",
            hardwareName: this.deviceName,
            gyroSupported: false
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

    private onDisconnect = (): void => {
        this.duringRead.clear();
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnect);
        this.isReady = false;
        this.revision++;
        this.lastBatteryLevel = null;
        this.forceNextBatteryEmission = false;
        if (this.batteryInterval) {
            clearInterval(this.batteryInterval);
            this.batteryInterval = null;
        }
        if (this.rwReadChrct && this.onBatteryChanged) {
            this.rwReadChrct.removeEventListener('characteristicvaluechanged', this.onBatteryChanged);
        }
        this.onBatteryChanged = null;
        this.events$.next({ timestamp: now(), type: "DISCONNECT" });
        this.events$.complete();
    };

    async init(): Promise<void> {
        this.device.addEventListener('gattserverdisconnected', this.onDisconnect);

        this.gatt = await this.device.gatt!.connect();
        const dataService = await this.gatt.getPrimaryService(SERVICE_UUID_DATA);
        this.dataChrct = await dataService.getCharacteristic(CHRCT_UUID_DATA);

        // Attach listener before notifications to reduce missed packets.
        this.dataChrct.addEventListener('characteristicvaluechanged', this.onStateChanged);
        await this.dataChrct.startNotifications();
        const revision = this.revision;
        const initialValue = await this.dataChrct.readValue();
        if (revision === this.revision || !this.lastFacelet) this.acceptState(initialValue, now(), true);
        if (!this.lastFacelet) throw new Error("Invalid initial cube state");

        // Setup periodic battery polling if the control service is available.
        try {
            const rwService = await this.gatt.getPrimaryService(SERVICE_UUID_RW);
            const chrcts = await rwService.getCharacteristics();
            this.rwReadChrct = findCharacteristic(chrcts, CHRCT_UUID_READ);
            this.rwWriteChrct = findCharacteristic(chrcts, CHRCT_UUID_WRITE);
            this.capabilities.reset = !!this.rwWriteChrct;
            if (this.rwReadChrct && this.rwWriteChrct) {
                this.onBatteryChanged = (evt: Event) => {
                    const val = (evt.target as BluetoothRemoteGATTCharacteristic).value;
                    if (!val) return;
                    this.emitBatteryLevel(val.getUint8(1));
                };
                this.rwReadChrct.addEventListener('characteristicvaluechanged', this.onBatteryChanged);
                await this.rwReadChrct.startNotifications();

                const tick = () => {
                    if (!this.rwWriteChrct) return;
                    writeGattCharacteristicValue(this.rwWriteChrct, new Uint8Array([0xb5]).buffer).catch(() => {});
                };
                tick();
                this.batteryInterval = setInterval(tick, 60_000);
            }
        } catch {
            // Battery service may not be available
        }

        this.isReady = true;
        this.events$.next({ timestamp: now(), type: "FACELETS", source: "device", facelets: this.lastFacelet });
    }

    async sendCommand(command: SmartCubeCommand): Promise<void> {
        if (command.type === "REQUEST_BATTERY") {
            // Periodic battery polling is set up in init when available.
            if (this.rwWriteChrct) {
                this.forceNextBatteryEmission = true;
                await writeGattCharacteristicValue(this.rwWriteChrct, new Uint8Array([0xb5]).buffer);
            }
        } else if (command.type === "REQUEST_FACELETS") {
            const data = this.dataChrct;
            if (data) await gattQueueForCharacteristic(data).enqueue(() => this.readState(data));
        } else if (command.type === "REQUEST_HARDWARE") {
            this.emitHardwareEvent();
        } else if (command.type === "REQUEST_RESET") {
            if (this.rwWriteChrct) {
                await writeGattCharacteristicValue(this.rwWriteChrct, new Uint8Array([0xa1]).buffer);
            }
        }
    }

    async disconnect(): Promise<void> {
        this.isReady = false;
        this.duringRead.clear();
        if (this.dataChrct) {
            this.dataChrct.removeEventListener('characteristicvaluechanged', this.onStateChanged);
            await this.dataChrct.stopNotifications().catch(() => {});
            this.dataChrct = null;
        }
        this.lastBatteryLevel = null;
        this.forceNextBatteryEmission = false;
        if (this.batteryInterval) {
            clearInterval(this.batteryInterval);
            this.batteryInterval = null;
        }
        if (this.rwReadChrct) {
            if (this.onBatteryChanged) {
                this.rwReadChrct.removeEventListener('characteristicvaluechanged', this.onBatteryChanged);
            }
            await this.rwReadChrct.stopNotifications().catch(() => {});
            this.rwReadChrct = null;
        }
        this.onBatteryChanged = null;
        this.rwWriteChrct = null;
        this.device.removeEventListener('gattserverdisconnected', this.onDisconnect);
        this.events$.next({ timestamp: now(), type: "DISCONNECT" });
        this.events$.complete();
        if (this.device.gatt?.connected) {
            this.device.gatt.disconnect();
        }
    }
}

const giikerProtocol: SmartCubeProtocol = {
    nameFilters: [
        { namePrefix: "Gi" },
        { namePrefix: "Mi Smart Magic Cube" },
        { namePrefix: "Hi-" }
    ],
    optionalServices: [SERVICE_UUID_DATA, SERVICE_UUID_RW],

    matchesDevice(device: BluetoothDevice): boolean {
        const name = device.name || '';
        return name.startsWith('Gi') || name.startsWith('Mi Smart Magic Cube') || name.startsWith('Hi-');
    },

    gattAffinity(serviceUuids: ReadonlySet<string>, _device: BluetoothDevice): number {
        return serviceUuids.has(normalizeUuid(SERVICE_UUID_DATA)) ? 115 : 0;
    },

    async connect(
        device: BluetoothDevice,
        _macProvider?: MacAddressProvider,
        _context?: AttachmentContext
    ): Promise<SmartCubeConnection> {
        const devName = device.name || '';
        const name =
            devName.startsWith('GiC') ? 'Giiker i3' :
                devName.startsWith('GiS') ? 'Giiker i3S' :
                    devName.startsWith('GiY') ? 'Giiker i3Y' :
                        devName.startsWith('Mi Smart') ? 'Mi Smart Magic Cube' :
                            devName.startsWith('Gi') ? 'Giiker i3SE' :
                                devName.startsWith('Hi-') ? 'Hi-' :
                                    devName || 'Unknown';
        const conn = new GiikerConnection(device, name);
        await conn.init();
        return conn;
    }
};

registerProtocol(giikerProtocol);

export { giikerProtocol };
