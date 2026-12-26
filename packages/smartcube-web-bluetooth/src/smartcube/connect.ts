import { withIdleReads } from './idle-reads';
import { Observable, Subscription, TimeoutError } from 'rxjs';
import { buildRequestDeviceOptions } from './attachment/build-picker-options';
import { collectPrimaryServiceUuids } from './attachment/gatt-snapshot';
import { resolveProtocolByGatt } from './attachment/profile-rank';
import {
    getCachedMacForDevice,
    hasGanName,
    macFromGanManufacturerData,
    normalizeMacAddress,
    removeCachedMacForDevice,
    setCachedMacForDevice,
    waitForManufacturerData,
} from './attachment/address-hints';
import type { ConnectSmartCubeOptions, DeviceSelectionMode } from './attachment/types';
import type { MacAddressProvider, SmartCubeConnection, SmartCubeEvent } from './types';
import { CubieCube } from './cubie-cube';
import { parse2x2Facelets } from './facelets-2x2';
import { getRegisteredProtocols } from './protocol';

/**
 * MoYu-style payloads always yield 54-char FACELETS from {U,F,R,B,L,D} even when AES decrypt is wrong;
 * event-type checks are insufficient. Validate sticker counts and geometry for the reported size.
 */
function isMacCacheProofEvent(e: SmartCubeEvent): boolean {
    if (e.type !== 'FACELETS' || e.source === 'moves' || e.source === 'cache') {
        return false;
    }
    return e.facelets.length === 24
        ? parse2x2Facelets(e.facelets) !== null
        : e.facelets.length === 54 && new CubieCube().fromFacelet(e.facelets) !== -1;
}

const MAC_VERIFY_TIMEOUT_MS = 10_000;

/**
 * After we subscribe for MAC proof, ask the cube for a fresh report. Init often emits
 * FACELETS before this subscription exists (Subject does not replay), so without this
 * we can time out even with a correct MAC. Fire-and-forget so a stuck write cannot
 * block verification or leave the UI on "Verifying…" indefinitely.
 */
function requestFreshStateForMacVerify(conn: SmartCubeConnection): void {
    const c = conn.capabilities;
    const p: Promise<void> = c.facelets
        ? conn.sendCommand({ type: 'REQUEST_FACELETS' })
        : c.hardware
          ? conn.sendCommand({ type: 'REQUEST_HARDWARE' })
          : c.battery
            ? conn.sendCommand({ type: 'REQUEST_BATTERY' })
            : Promise.resolve();
    p.catch(() => {});
}

/**
 * Retain the verified snapshot through the caller's first synchronous subscription.
 * The drivers use hot streams, so consuming it only for MAC verification would
 * leave the UI without a baseline until a second read succeeds.
 */
function waitForVerifiedCubeEvent(
    conn: SmartCubeConnection,
    timeoutMs: number,
    signal?: AbortSignal
): Promise<() => SmartCubeEvent | null> {
    return new Promise((resolve, reject) => {
        const monitor = new Subscription();
        let initial: SmartCubeEvent | null = null;
        let verified = false;
        const takeInitial = () => {
            const snapshot = initial;
            initial = null;
            monitor.unsubscribe();
            return snapshot;
        };
        const fail = (error: unknown) => {
            takeInitial();
            reject(error);
        };
        const disconnected = () => fail(new Error('GATT disconnected during cube verification'));
        if (signal) {
            const onAbort = () => fail(new DOMException('Aborted', 'AbortError'));
            if (signal.aborted) return onAbort();
            signal.addEventListener('abort', onAbort, { once: true });
            monitor.add(() => signal.removeEventListener('abort', onAbort));
        }

        let timer = setTimeout(() => fail(new TimeoutError()), timeoutMs);
        monitor.add(() => clearTimeout(timer));
        monitor.add(conn.events$.subscribe({
            next(event) {
                if (event.type === 'DISCONNECT') return disconnected();
                if (event.type === 'MOVE') initial = null;
                if (event.type !== 'FACELETS') return;
                initial = isMacCacheProofEvent(event) ? event : null;
                if (initial && !verified) {
                    verified = true;
                    clearTimeout(timer);
                    // Release the temporary observer if no one consumes the connection.
                    timer = setTimeout(takeInitial, 0);
                    resolve(takeInitial);
                }
            },
            error: fail,
            complete: disconnected,
        }));
    });
}

function withInitialState(conn: SmartCubeConnection, takeInitial: () => SmartCubeEvent | null): SmartCubeConnection {
    const { deviceName, deviceMAC, protocol, capabilities } = conn;
    return {
        deviceName, deviceMAC, protocol, capabilities,
        events$: new Observable(subscriber => {
            const initial = takeInitial();
            const sub = conn.events$.subscribe(subscriber);
            if (initial && !sub.closed) subscriber.next(initial);
            return sub;
        }),
        sendCommand: command => conn.sendCommand(command),
        resetCubeState: conn.resetCubeState?.bind(conn),
        disconnect: () => {
            takeInitial();
            return conn.disconnect();
        },
    };
}

function isMacAddressProvider(x: unknown): x is MacAddressProvider {
    return typeof x === 'function';
}

function normalizeOptions(
    arg?: MacAddressProvider | ConnectSmartCubeOptions
): ConnectSmartCubeOptions {
    if (arg === undefined) {
        return {};
    }
    if (isMacAddressProvider(arg)) {
        return { macAddressProvider: arg };
    }
    return arg;
}

export async function connectSmartCube(
    arg?: MacAddressProvider | ConnectSmartCubeOptions
): Promise<SmartCubeConnection> {
    const opts = normalizeOptions(arg);
    const prefixes = opts.namePrefixes;
    const protocols = getRegisteredProtocols().filter(p => !prefixes ||
        p.nameFilters.some(f => 'namePrefix' in f && prefixes.includes(f.namePrefix)));

    if (protocols.length === 0) {
        throw new Error('No smartcube protocols registered');
    }

    const mode: DeviceSelectionMode = opts.deviceSelection ?? 'filtered';
    const requestOptions = buildRequestDeviceOptions(protocols, prefixes ? 'filtered' : mode, {
        deviceName: opts.deviceName,
    });
    if (prefixes && 'filters' in requestOptions) {
        // Manufacturer filters are OR branches, so retaining them here would
        // leak other brands into a manually restricted device picker.
        requestOptions.filters = prefixes.map(namePrefix => ({ namePrefix }));
    }
    const macAddress = opts.macAddress === undefined ? undefined : normalizeMacAddress(opts.macAddress);
    if (macAddress === null || (macAddress && !opts.device)) {
        throw new Error('A valid MAC address and selected device are required for manual pairing');
    }
    if (!opts.device) opts.onStatus?.('Select your cube…');
    const device = opts.device ?? await navigator.bluetooth.requestDevice(requestOptions);
    if (prefixes && !prefixes.some(prefix => device.name?.startsWith(prefix))) {
        throw new Error("Unsupported cube for this brand");
    }

    opts.onDeviceSelected?.(device);
    const cached = getCachedMacForDevice(device);
    const hint = protocols.find(p => p.matchesDevice(device));
    const needsGanMac = hasGanName(device) && !opts.macAddressProvider && !cached;
    let scanUnavailable = typeof device.watchAdvertisements !== 'function';
    let advertisementManufacturerData: BluetoothManufacturerData | null = null;
    if (!macAddress && !scanUnavailable) {
        // Some cubes stop advertising after GATT connects. Only extend the
        // window for a first-time address lookup, never for unrelated brands.
        opts.onStatus?.('Reading advertisements…');
        const extended = opts.enableAddressSearch && !cached && !!hint?.hasAddressData;
        advertisementManufacturerData = await waitForManufacturerData(
            device,
            needsGanMac ? 10_000 : extended ? 8000 : 2500,
            needsGanMac ? data => !!macFromGanManufacturerData(data) : hint?.hasAddressData,
            () => { scanUnavailable = true; }
        );
    }

    opts.onStatus?.('Connecting…');
    const serviceUuids = await collectPrimaryServiceUuids(device);

    const protocol = resolveProtocolByGatt(protocols, serviceUuids, device);

    if (!protocol) {
        try {
            device.gatt?.disconnect();
        } catch {
            /* ignore */
        }
        throw new Error("Selected device doesn't match any registered smartcube protocol");
    }

    const context = {
        macAddress,
        serviceUuids,
        advertisementManufacturerData,
        enableAddressSearch: opts.enableAddressSearch === true,
        onStatus: opts.onStatus,
        signal: opts.signal,
    };

    let conn: SmartCubeConnection;
    try {
        conn = await protocol.connect(device, opts.macAddressProvider, context);
    } catch (e) {
        try {
            device.gatt?.disconnect();
        } catch {
            /* ignore */
        }
        if (scanUnavailable && e instanceof Error && /Unable to determine .*MAC address/.test(e.message)) {
            throw new Error(e.message + ' Bluetooth advertisement monitoring unavailable.');
        }
        throw e;
    }
    if (conn.deviceMAC) {
        opts.onStatus?.('Verifying connection…');
        let takeInitial: () => SmartCubeEvent | null;
        try {
            const verifyPromise = waitForVerifiedCubeEvent(
                conn,
                MAC_VERIFY_TIMEOUT_MS,
                opts.signal
            );
            if (!opts.signal?.aborted) requestFreshStateForMacVerify(conn);
            takeInitial = await verifyPromise;
        } catch (e) {
            if (e instanceof TimeoutError && !macAddress && cached && cached === normalizeMacAddress(conn.deviceMAC)) {
                removeCachedMacForDevice(device);
            }
            // Release the driver's notification listeners before reusing the
            // same BluetoothDevice. A link drop alone may leave old handlers.
            await conn.disconnect().catch(() => device.gatt?.disconnect());
            if (e instanceof TimeoutError) {
                throw new Error(
                    'Timed out waiting for a valid cube state during verification.'
                );
            }
            throw e;
        }
        setCachedMacForDevice(device, conn.deviceMAC);
        return withInitialState(withIdleReads(conn), takeInitial);
    }
    return withIdleReads(conn);
}
