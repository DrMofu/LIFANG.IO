import { GattWriteQueue } from './gan-write-queue';
export declare function gattQueueForCharacteristic(characteristic: BluetoothRemoteGATTCharacteristic): GattWriteQueue;
export declare function writeGattCharacteristicValue(characteristic: BluetoothRemoteGATTCharacteristic, value: BufferSource): Promise<void>;
//# sourceMappingURL=gatt-characteristic-write.d.ts.map