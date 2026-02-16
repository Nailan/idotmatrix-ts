import { Peripheral, Characteristic } from "@abandonware/noble";
import { ScreenSize, ClientOptions, SendResult } from "./types.js";
import { waitForPoweredOn, scanForDevice, discoverChars } from "./ble-utils.js";
import { buildImagePackets, enableDiyModeCommand } from "./protocol.js";

export class IDotMatrix {
  private readonly address: string;
  private readonly screenSize: ScreenSize;
  private readonly scanTimeoutMs: number;

  private peripheral: Peripheral | undefined;
  private writeChar: Characteristic | undefined;
  private readChar: Characteristic | undefined;

  constructor(options: ClientOptions) {
    this.address = options.address;
    this.screenSize = options.screenSize ?? ScreenSize.S64;
    this.scanTimeoutMs = options.scanTimeoutMs ?? 10_000;
  }

  /** Whether the device is currently connected. */
  get connected(): boolean {
    return this.peripheral?.state === "connected";
  }

  /** Total bytes of RGB data expected for one frame. */
  get rgbDataLength(): number {
    return this.screenSize * this.screenSize * 3;
  }

  /** Connect to the device and hold the connection for reuse. */
  async connect(): Promise<void> {
    if (this.connected) return;

    await waitForPoweredOn();
    this.peripheral = await scanForDevice(this.address, this.scanTimeoutMs);
    await this.peripheral.connectAsync();
    const chars = await discoverChars(this.peripheral);
    this.writeChar = chars.writeChar;
    this.readChar = chars.readChar;
  }

  /** Disconnect from the device. */
  async disconnect(): Promise<void> {
    if (this.peripheral?.state === "connected") {
      await this.peripheral.disconnectAsync();
    }
    this.peripheral = undefined;
    this.writeChar = undefined;
    this.readChar = undefined;
  }

  /**
   * Send raw RGB pixel data. Auto-connects if needed, stays connected.
   *
   * @param rgbData - Raw RGB bytes (screenSize * screenSize * 3), row-major
   */
  async sendPixels(rgbData: Uint8Array): Promise<SendResult> {
    if (rgbData.length !== this.rgbDataLength) {
      return {
        success: false,
        error: `Expected ${this.rgbDataLength} bytes (${this.screenSize}x${this.screenSize}x3 RGB), got ${rgbData.length}`,
      };
    }

    try {
      await this.connect();
      await this.sendImageData(rgbData);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /**
   * Send raw RGB pixel data then disconnect.
   *
   * @param rgbData - Raw RGB bytes (screenSize * screenSize * 3), row-major
   */
  async sendPixelsOnce(rgbData: Uint8Array): Promise<SendResult> {
    try {
      const result = await this.sendPixels(rgbData);
      return result;
    } finally {
      await this.disconnect();
    }
  }

  private async sendImageData(rgbData: Uint8Array): Promise<void> {
    const writeChar = this.writeChar!;
    const readChar = this.readChar!;

    // Enable DIY image mode
    await writeChar.writeAsync(enableDiyModeCommand(), false);

    // Build chunked packets and send
    const chunks = buildImagePackets(Buffer.from(rgbData));

    for (const blePackets of chunks) {
      for (let i = 0; i < blePackets.length; i++) {
        const isLastInChunk = i === blePackets.length - 1;
        // noble write: 2nd arg is `withoutResponse` (inverted from "withResponse")
        await writeChar.writeAsync(blePackets[i], !isLastInChunk);

        // After the last BLE packet of each chunk, read device response
        if (isLastInChunk) {
          try {
            await readChar.readAsync();
          } catch {
            // Read may not be supported on all devices; the write-with-response
            // already confirms receipt
          }
        }
      }
    }
  }
}
