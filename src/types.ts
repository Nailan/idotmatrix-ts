export enum ScreenSize {
  S16 = 16,
  S32 = 32,
  S64 = 64,
}

export interface ClientOptions {
  /** Device address — MAC on Linux, CoreBluetooth UUID on macOS */
  address: string;
  /** Pixel dimensions of the display (default: S64) */
  screenSize?: ScreenSize;
  /** How long to scan before giving up, in ms (default: 10000) */
  scanTimeoutMs?: number;
}

export interface SendResult {
  success: boolean;
  error?: string;
}

export interface DeviceInfo {
  address: string;
  id: string;
  name: string;
}
