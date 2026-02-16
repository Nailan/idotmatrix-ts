import { IDotMatrix, ScreenSize, discover } from "../src/index.js";

const SIZE = 64;

// --- Helpers ---

function setPixel(
  buf: Uint8Array,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number
) {
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return;
  const i = (y * SIZE + x) * 3;
  buf[i] = r;
  buf[i + 1] = g;
  buf[i + 2] = b;
}

// --- 5x7 bitmap font ---

const FONT: Record<string, string[]> = {
  I: ["#####", "  #  ", "  #  ", "  #  ", "  #  ", "  #  ", "#####"],
  L: ["#    ", "#    ", "#    ", "#    ", "#    ", "#    ", "#####"],
  O: [" ### ", "#   #", "#   #", "#   #", "#   #", "#   #", " ### "],
  V: ["#   #", "#   #", "#   #", " # # ", " # # ", "  #  ", "  #  "],
  E: ["#####", "#    ", "#    ", "#### ", "#    ", "#    ", "#####"],
  Y: ["#   #", "#   #", " # # ", "  #  ", "  #  ", "  #  ", "  #  "],
  U: ["#   #", "#   #", "#   #", "#   #", "#   #", "#   #", " ### "],
  " ": ["  ", "  ", "  ", "  ", "  ", "  ", "  "],
};

function drawText(
  buf: Uint8Array,
  text: string,
  startY: number,
  r: number,
  g: number,
  b: number
) {
  let totalWidth = 0;
  for (const ch of text) {
    const glyph = FONT[ch];
    if (glyph) totalWidth += glyph[0].length + 1;
  }
  totalWidth -= 1;

  let x = Math.floor((SIZE - totalWidth) / 2);
  for (const ch of text) {
    const glyph = FONT[ch];
    if (!glyph) continue;
    for (let row = 0; row < glyph.length; row++) {
      for (let col = 0; col < glyph[row].length; col++) {
        if (glyph[row][col] === "#") {
          setPixel(buf, x + col, startY + row, r, g, b);
        }
      }
    }
    x += glyph[0].length + 1;
  }
}

// --- Heart shape using implicit curve: (x²+y²-1)³ - x²y³ < 0 ---

function isInHeart(
  px: number,
  py: number,
  cx: number,
  cy: number,
  scale: number
): boolean {
  const x = (px - cx) / scale;
  const y = (cy - py) / scale;
  const x2 = x * x;
  const y2 = y * y;
  return Math.pow(x2 + y2 - 1, 3) - x2 * y2 * y < 0;
}

// --- Main ---

async function main() {
  console.log("Scanning for iDotMatrix devices (5s)...");
  const devices = await discover(5_000);

  if (devices.length === 0) {
    console.error("No iDotMatrix devices found. Is it powered on and nearby?");
    process.exit(1);
  }

  const device = devices[0];
  console.log(`Using device: ${device.name} [${device.id}]`);

  const matrix = new IDotMatrix({
    address: device.id,
    screenSize: ScreenSize.S64,
  });

  const rgbData = new Uint8Array(matrix.rgbDataLength);

  // "I" at the top in golden yellow
  drawText(rgbData, "I", 3, 255, 220, 0);

  // Heart in the middle in hot pink/red
  const heartCx = 32;
  const heartCy = 27;
  const heartScale = 11;

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (isInHeart(x, y, heartCx, heartCy, heartScale)) {
        const dx = Math.abs(x - heartCx) / heartScale;
        const dy = Math.abs(y - heartCy) / heartScale;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const brightness = Math.max(0.6, 1 - dist * 0.3);
        setPixel(
          rgbData,
          x,
          y,
          Math.round(255 * brightness),
          Math.round(20 * brightness),
          Math.round(60 * brightness)
        );
      }
    }
  }

  // "YOU" at the bottom in cyan
  drawText(rgbData, "YOU", 46, 0, 255, 255);

  console.log("Sending 'I <3 YOU' pattern...");
  const result = await matrix.sendPixelsOnce(rgbData);

  if (result.success) {
    console.log("Success! Check your display.");
  } else {
    console.error("Failed:", result.error);
  }

  process.exit(0);
}

main();
