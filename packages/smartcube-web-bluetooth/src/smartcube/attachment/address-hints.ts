import * as ganDef from '../../gan-cube-definitions';

const STORAGE_PREFIX = 'smartcube-ble-mac:';

/** Accept six complete octets, with consistent separators or none. */
export function normalizeMacAddress(input: string): string | null {
    const address = input.trim().replace(/：/g, ':');
    if (!/^[\da-f]{12}$/i.test(address) && !/^[\da-f]{2}([:-]|\s+)[\da-f]{2}(?:\1[\da-f]{2}){4}$/i.test(address)) {
        return null;
    }
    const hex = address.replace(/[:\s-]/g, '').toUpperCase();
    if (hex === '000000000000' || hex === 'FFFFFFFFFFFF') return null;
    return hex.match(/../g)!.join(':');
}

export function getCachedMacForDevice(device: BluetoothDevice): string | null {
    try {
        return normalizeMacAddress(localStorage.getItem(STORAGE_PREFIX + device.id) ?? '');
    } catch {
        return null;
    }
}

export function setCachedMacForDevice(device: BluetoothDevice, mac: string): void {
    try {
        localStorage.setItem(STORAGE_PREFIX + device.id, mac);
    } catch {
        /* ignore quota */
    }
}

export function removeCachedMacForDevice(device: BluetoothDevice): boolean {
    try {
        localStorage.removeItem(STORAGE_PREFIX + device.id);
        return true;
    } catch {
        return false;
    }
}

function mergeManufacturerDataInto(
    acc: Map<number, DataView>,
    mf: BluetoothManufacturerData | DataView | null | undefined
): void {
    // Bluefy exposes a single raw manufacturer field with a little-endian
    // company ID. Both raw fields and ordinary map entries may be subviews.
    if (mf instanceof DataView) {
        if (mf.byteLength > 2) {
            acc.set(mf.getUint16(0, true),
                new DataView(mf.buffer.slice(mf.byteOffset + 2, mf.byteOffset + mf.byteLength)));
        }
        return;
    }
    if (!mf || typeof mf.keys !== 'function') {
        return;
    }
    for (const id of mf.keys()) {
        const v = mf.get(id);
        if (v) {
            acc.set(
                id,
                new DataView(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength))
            );
        }
    }
}

export function hasGanName(device: BluetoothDevice): boolean {
    return /^(?:GAN|gan|MG|AiCube)/.test(device.name ?? '');
}

/**
 * Wait for manufacturer data from advertisements (single shared listener).
 * Merges all packets until timeout: the first BLE advertisement often has an empty
 * manufacturerData map; MAC-bearing data appears on later frames.
 */
export async function waitForManufacturerData(
    device: BluetoothDevice,
    timeoutMs = 5000,
    ready?: (data: BluetoothManufacturerData) => boolean,
    onUnavailable?: () => void
): Promise<BluetoothManufacturerData | null> {
    if (typeof device.watchAdvertisements !== 'function') {
        return null;
    }

    return new Promise<BluetoothManufacturerData | null>((resolve) => {
        const abortController = new AbortController();
        const merged = new Map<number, DataView>();
        let finished = false;

        const cleanup = (): void => {
            device.removeEventListener('advertisementreceived', onAdvEvent);
            abortController.abort();
            clearTimeout(maxTimer);
        };

        const finish = (value: BluetoothManufacturerData | null): void => {
            if (finished) {
                return;
            }
            finished = true;
            cleanup();
            resolve(value);
        };

        const onAdvEvent = (evt: Event): void => {
            const adv = evt as BluetoothAdvertisingEvent;
            mergeManufacturerDataInto(merged, adv.manufacturerData ?? null);

            const data = merged as unknown as BluetoothManufacturerData;
            if (merged.size > 0 && (!ready || ready(data))) {
                finish(data);
            }
        };

        const maxTimer = setTimeout(() => {
            finish(merged.size > 0 ? (merged as unknown as BluetoothManufacturerData) : null);
        }, timeoutMs);

        device.addEventListener('advertisementreceived', onAdvEvent);
        const unavailable = () => {
            if (!finished) onUnavailable?.();
            finish(null);
        };
        try {
            device.watchAdvertisements({ signal: abortController.signal }).catch(unavailable);
        } catch {
            unavailable();
        }
    });
}

/** GAN-style MAC from manufacturer data (last 6 bytes, reversed order in payload). */
export function macFromGanManufacturerData(mf: BluetoothManufacturerData | DataView): string | null {
    function getBytes(manufacturerData: BluetoothManufacturerData | DataView): DataView | undefined {
        if (manufacturerData instanceof DataView) {
            if (manufacturerData.byteLength <= 2) return undefined;
            return new DataView(manufacturerData.buffer, manufacturerData.byteOffset + 2,
                Math.min(9, manufacturerData.byteLength - 2));
        }
        for (const id of ganDef.GAN_CIC_LIST) {
            const data = manufacturerData.get(id);
            if (data && data.byteLength >= 6) {
                return new DataView(data.buffer, data.byteOffset, Math.min(9, data.byteLength));
            }
        }
        return undefined;
    }
    const dataView = getBytes(mf);
    if (!dataView || dataView.byteLength < 6) {
        return null;
    }
    const mac: string[] = [];
    for (let i = 1; i <= 6; i++) {
        mac.push(dataView.getUint8(dataView.byteLength - i).toString(16).toUpperCase().padStart(2, '0'));
    }
    return normalizeMacAddress(mac.join(':'));
}
