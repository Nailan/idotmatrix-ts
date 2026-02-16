/** Application-level chunk size (bytes per BLE "large packet") */
export const CHUNK_SIZE = 4096;

/** BLE MTU used to split large packets into write-sized pieces */
export const BLE_MTU = 509;

/**
 * Returns the command buffer that enables DIY image mode on the device.
 * Format: [length_lo, length_hi, cmd, subcmd, mode]
 */
export function enableDiyModeCommand(): Buffer {
  return Buffer.from([5, 0, 4, 1, 1]);
}

/**
 * Builds the two-level chunked packet structure for a DIY image upload.
 *
 * Level 1: Split RGB data into 4096-byte application chunks, each prefixed
 *          with a 9-byte header.
 * Level 2: Split each (header + chunk) into BLE-MTU-sized packets (~509 bytes).
 *
 * Header format (9 bytes):
 *   [0..1] int16 LE  - total packet length (header + chunk data)
 *   [2]    0x00      - command type
 *   [3]    0x00      - sub-command
 *   [4]    0x00/0x02 - 0 for first chunk, 2 for continuation
 *   [5..8] int32 LE  - total image data length
 */
export function buildImagePackets(imageData: Buffer): Buffer[][] {
  const totalLength = imageData.length;
  const result: Buffer[][] = [];

  for (
    let offset = 0, chunkIndex = 0;
    offset < totalLength;
    offset += CHUNK_SIZE, chunkIndex++
  ) {
    const chunk = imageData.subarray(
      offset,
      Math.min(offset + CHUNK_SIZE, totalLength)
    );

    // 9-byte header
    const header = Buffer.alloc(9);
    header.writeInt16LE(chunk.length + 9, 0);
    header[2] = 0;
    header[3] = 0;
    header[4] = chunkIndex === 0 ? 0 : 2;
    header.writeInt32LE(totalLength, 5);

    const largePacket = Buffer.concat([header, chunk]);

    // Split into BLE-MTU-sized packets
    const blePackets: Buffer[] = [];
    for (let i = 0; i < largePacket.length; i += BLE_MTU) {
      blePackets.push(
        largePacket.subarray(i, Math.min(i + BLE_MTU, largePacket.length))
      );
    }

    result.push(blePackets);
  }

  return result;
}
