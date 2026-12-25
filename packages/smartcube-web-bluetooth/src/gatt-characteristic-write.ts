import { GattWriteQueue } from './gan-write-queue';

/**
 * Reads and writes on different characteristics can still share a single
 * GATT connection. Queue them per device to avoid overlapping operations.
 */
const writeQueuesByDevice = new WeakMap<BluetoothDevice, GattWriteQueue>();

export function gattQueueForCharacteristic(characteristic: BluetoothRemoteGATTCharacteristic): GattWriteQueue {
    const device = characteristic.service.device;
    let q = writeQueuesByDevice.get(device);
    if (!q) {
        q = new GattWriteQueue();
        writeQueuesByDevice.set(device, q);
    }
    return q;
}

/**
 * Prefer acknowledged writes. Some Web Bluetooth implementations still expose
 * only writeValue. Select the API before sending so a failed write is never repeated.
 */
function writeGattCharacteristicValueNow(
    characteristic: BluetoothRemoteGATTCharacteristic,
    value: BufferSource
): Promise<void> {
    const write = characteristic.properties?.write;
    const writeWithoutResponse = characteristic.properties?.writeWithoutResponse;
    if (write && typeof characteristic.writeValueWithResponse === 'function') {
        return characteristic.writeValueWithResponse(value);
    }
    if (writeWithoutResponse && typeof characteristic.writeValueWithoutResponse === 'function') {
        return characteristic.writeValueWithoutResponse(value);
    }
    if ((write || writeWithoutResponse || (write == null && writeWithoutResponse == null)) &&
        typeof characteristic.writeValue === 'function') {
        return characteristic.writeValue(value);
    }
    return Promise.reject(new Error('Characteristic is not writable'));
}

export function writeGattCharacteristicValue(
    characteristic: BluetoothRemoteGATTCharacteristic,
    value: BufferSource
): Promise<void> {
    return gattQueueForCharacteristic(characteristic).enqueue(() =>
        writeGattCharacteristicValueNow(characteristic, value)
    );
}
