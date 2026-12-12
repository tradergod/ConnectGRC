'use client';

export interface BleHrSession {
  deviceName: string;
  disconnect: () => void;
}

/** Parse standard Bluetooth GATT Heart Rate Measurement (0x2A37) payload */
export function parseBleHeartRateValue(dataView: DataView): number {
  const flags = dataView.getUint8(0);
  const is16Bit = (flags & 0x01) !== 0;
  return is16Bit ? dataView.getUint16(1, true) : dataView.getUint8(1);
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

/**
 * Connect to a Garmin / Samsung Watch (HR Broadcast mode) or chest strap via Web Bluetooth.
 * GATT Service: heart_rate (0x180D), Characteristic: heart_rate_measurement (0x2A37).
 */
export async function connectBleHeartRate(
  onHeartRate: (bpm: number) => void,
  onDisconnect?: () => void,
): Promise<BleHrSession> {
  if (!isWebBluetoothSupported()) {
    throw new Error('이 브라우저는 Web Bluetooth를 지원하지 않습니다. Chrome(Android) 또는 Bluefy(iOS)에서 사용해 주세요.');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nav = navigator as any;
  const device = await nav.bluetooth.requestDevice({
    filters: [{ services: ['heart_rate'] }],
    optionalServices: ['battery_service'],
  });

  const server = await device.gatt.connect();
  const service = await server.getPrimaryService('heart_rate');
  const characteristic = await service.getCharacteristic('heart_rate_measurement');

  const handleNotification = (event: Event) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const value: DataView | undefined = (event.target as any)?.value;
    if (value) {
      const bpm = parseBleHeartRateValue(value);
      if (bpm > 35 && bpm < 230) {
        onHeartRate(bpm);
      }
    }
  };

  await characteristic.startNotifications();
  characteristic.addEventListener('characteristicvaluechanged', handleNotification);
  device.addEventListener('gattserverdisconnected', () => {
    onDisconnect?.();
  });

  return {
    deviceName: device.name || 'BLE 심박 센서',
    disconnect: () => {
      try {
        characteristic.removeEventListener('characteristicvaluechanged', handleNotification);
        if (device.gatt?.connected) {
          device.gatt.disconnect();
        }
      } catch {
        // ignore cleanup errors
      }
    },
  };
}
