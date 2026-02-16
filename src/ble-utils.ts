import noble, { Peripheral, Characteristic } from "@abandonware/noble";

// BLE UUIDs (full 128-bit form for discovery filters)
export const SERVICE_UUID = "000000fa00001000800000805f9b34fb";
export const WRITE_CHAR_UUID = "0000fa0200001000800000805f9b34fb";
export const READ_CHAR_UUID = "0000fa0300001000800000805f9b34fb";

/**
 * Expand a short BLE UUID (e.g. "fa02") to the full 128-bit form
 * by padding into the Bluetooth Base UUID.
 */
export function expandUuid(uuid: string): string {
  if (uuid.length <= 8) {
    return uuid.padStart(8, "0") + "00001000800000805f9b34fb";
  }
  return uuid.toLowerCase().replace(/-/g, "");
}

/** Wait for the Bluetooth adapter to reach "poweredOn" state. */
export function waitForPoweredOn(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (noble._state === "poweredOn") return resolve();

    const timeout = setTimeout(() => {
      reject(new Error("Bluetooth adapter did not power on"));
    }, 5_000);

    noble.once("stateChange", (state: string) => {
      clearTimeout(timeout);
      if (state === "poweredOn") resolve();
      else reject(new Error(`Unexpected bluetooth state: ${state}`));
    });
  });
}

/** Scan for a specific peripheral by address or CoreBluetooth UUID. */
export function scanForDevice(
  address: string,
  timeoutMs = 10_000
): Promise<Peripheral> {
  const normalized = address.toLowerCase().replace(/[:-]/g, "");

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      noble.stopScanning();
      noble.removeListener("discover", onDiscover);
      reject(
        new Error(`Device ${address} not found (timeout ${timeoutMs}ms)`)
      );
    }, timeoutMs);

    function onDiscover(peripheral: Peripheral) {
      const id = peripheral.id?.toLowerCase().replace(/[:-]/g, "");
      const addr = peripheral.address?.toLowerCase().replace(/[:-]/g, "");

      if (id === normalized || addr === normalized) {
        clearTimeout(timeout);
        noble.stopScanning();
        noble.removeListener("discover", onDiscover);
        resolve(peripheral);
      }
    }

    noble.on("discover", onDiscover);
    noble.startScanning([], false);
  });
}

/** Discover write and read characteristics on the iDotMatrix service. */
export async function discoverChars(
  peripheral: Peripheral
): Promise<{ writeChar: Characteristic; readChar: Characteristic }> {
  const { characteristics } =
    await peripheral.discoverSomeServicesAndCharacteristicsAsync(
      [SERVICE_UUID],
      []
    );

  const writeChar = characteristics.find(
    (c) => expandUuid(c.uuid) === WRITE_CHAR_UUID
  );
  const readChar = characteristics.find(
    (c) => expandUuid(c.uuid) === READ_CHAR_UUID
  );

  if (!writeChar || !readChar) {
    throw new Error(
      "Required BLE characteristics not found on device. " +
        `Found: [${characteristics.map((c) => c.uuid).join(", ")}]`
    );
  }

  return { writeChar, readChar };
}
