import { now } from '../utils';
declare function findCharacteristic(characteristics: BluetoothRemoteGATTCharacteristic[], uuid: string): BluetoothRemoteGATTCharacteristic | null;
declare function extractMacFromManufacturerData(mfData: BluetoothManufacturerData | DataView | null, cicList: number[], reversedByteOrder?: boolean): string | null;
export { now, findCharacteristic, extractMacFromManufacturerData };
//# sourceMappingURL=ble-utils.d.ts.map