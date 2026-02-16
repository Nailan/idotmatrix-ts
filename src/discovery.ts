import noble, { Peripheral } from "@abandonware/noble";
import { waitForPoweredOn } from "./ble-utils.js";
import { DeviceInfo } from "./types.js";

/**
 * Scan for nearby iDotMatrix devices.
 *
 * @param timeoutMs - How long to scan (default 5000ms)
 * @returns List of discovered devices with address, id, and name
 */
export async function discover(timeoutMs = 5_000): Promise<DeviceInfo[]> {
  await waitForPoweredOn();

  const found: DeviceInfo[] = [];

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      noble.stopScanning();
      noble.removeListener("discover", onDiscover);
      resolve(found);
    }, timeoutMs);

    function onDiscover(peripheral: Peripheral) {
      const name = peripheral.advertisement?.localName ?? "";
      if (name.startsWith("IDM-")) {
        found.push({
          address: peripheral.address,
          id: peripheral.id,
          name,
        });
      }
    }

    noble.on("discover", onDiscover);
    noble.startScanning([], false);
  });
}
