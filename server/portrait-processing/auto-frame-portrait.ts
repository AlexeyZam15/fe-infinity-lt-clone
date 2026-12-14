import { Image } from "https://deno.land/x/imagescript@1.2.15/mod.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
export interface AutoFrameResult {
  blinkingOffset: [number, number];
  smilingOffset: [number, number];
}

/**
 * Canonical 128x112 GBA Fire Emblem / Lex Talionis atlas:
 *   main (0,0,96,80) · mini (96,0,32,32)
 *   eyes half-closed (96,32,32,16) · eyes closed (96,48,32,16)
 *   default mouth (96,64,32,16)
 *   smile talk row (0,80)/(32,80)/(64,80) · neutral talk row (0,96)/(32,96)/(64,96)
 *   unused (96,80,32,32)
 *
 * Detects where the eye/mouth patches belong on the main frame by scanning
 * 32x16 sub-frames (step 8) and measuring XOR similarity (as BigInt):
 *   blinkingOffset ← closed-eyes patch (96,48)
 *   smilingOffset  ← default-mouth patch (96,64)
 *
 * 🆕 FIX: the mouth source used to be (96,80), which in the canonical atlas is
 * the UNUSED flat-background block — matching it locked onto background instead
 * of the mouth. The default mouth lives at (96,64). Legacy atlases that keep a
 * mouth patch at (96,80) are still handled via a flat-patch fallback.
 */
export default async function autoFramePortrait(
  filePath: string
): Promise<AutoFrameResult> {
  const data = await Deno.readFile(filePath);
  const image = await Image.decode(data);

  if (image.width !== 128 || image.height !== 112) {
    throw new Error(
      `Image must be 128x112, but received ${image.width}x${image.height}`
    );
  }

  const mainFrame = image.clone().crop(0, 0, 96, 80);
  const blinkFrame = image.clone().crop(96, 48, 32, 16);
  let mouthFrame = image.clone().crop(96, 64, 32, 16);
  // Legacy fallback: if the canonical default-mouth slot is flat/empty, try (96,80).
  if (isFlatPatch(mouthFrame)) {
    mouthFrame = image.clone().crop(96, 80, 32, 16);
  }

  function testSimilarity(imgA: Image, imgB: Image): bigint {
    let diff = 0n;
    for (let xLocal = 0; xLocal < 32; xLocal++) {
      for (let yLocal = 0; yLocal < 16; yLocal++) {
        // getPixelAt is 1-based in imagescript
        const colA = imgA.getPixelAt(xLocal + 1, yLocal + 1) >>> 0;
        const colB = imgB.getPixelAt(xLocal + 1, yLocal + 1) >>> 0;
        // XOR 32-bit, then convert to BigInt before summation
        const xorVal = BigInt((colA ^ colB) >>> 0);
        diff += xorVal;
      }
    }
    return diff;
  }

  // A patch is "flat" when every pixel is identical (unused background block).
  function isFlatPatch(img: Image): boolean {
    const first = img.getPixelAt(1, 1) >>> 0;
    for (let x = 1; x <= 32; x++) {
      for (let y = 1; y <= 16; y++) {
        if ((img.getPixelAt(x, y) >>> 0) !== first) return false;
      }
    }
    return true;
  }

  // We'll store best similarities as BigInt. Use an arbitrarily large initial value.
  const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
  let bestBlinkSimilarity = MAX_SAFE_BIGINT;
  let bestMouthSimilarity = MAX_SAFE_BIGINT;
  let bestBlinkPos: [number, number] = [0, 0];
  let bestMouthPos: [number, number] = [0, 0];

  for (let x = 0; x <= 64; x += 8) {
    for (let y = 0; y <= 64; y += 8) {
      const subFrame = mainFrame.clone().crop(x, y, 32, 16);
      const blinkSim = testSimilarity(blinkFrame, subFrame);
      const mouthSim = testSimilarity(mouthFrame, subFrame);

      if (blinkSim < bestBlinkSimilarity) {
        bestBlinkSimilarity = blinkSim;
        bestBlinkPos = [x, y];
      }
      if (mouthSim < bestMouthSimilarity) {
        bestMouthSimilarity = mouthSim;
        bestMouthPos = [x, y];
      }
    }
  }

  return {
    blinkingOffset: bestBlinkPos,
    smilingOffset: bestMouthPos,
  };
}
if (import.meta.main) {
  const result = await autoFramePortrait(
    getPathWithinServer("assets/test/portraitGarcia.png")
  );
  console.log("Final result:", result);
}