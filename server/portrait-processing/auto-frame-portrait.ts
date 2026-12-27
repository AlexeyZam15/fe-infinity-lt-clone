import { Image } from "https://deno.land/x/imagescript@1.2.15/mod.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";

export type OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical";

export interface AutoFrameResult {
  blinkingOffset: [number, number];
  smilingOffset: [number, number];
  blinkSource?: OffsetSource;
  mouthSource?: OffsetSource;
  notes?: string[];
}

/**
 * Детект destinations глаз/рта на main-фрейме 96×80 атласа 128×112.
 *
 * 🆕 FIX 2026-12-24 (по требованию пользователя): последний ротовой слот
 *   (64,96) и слот рта по умолчанию (96,80) — ПОСТРОЕНИЕМ точная копия
 *   куска main. Они берутся как ШАБЛОН первыми: их лучшая позиция и есть
 *   верный smilingOffset. Точное совпадение НЕ корректируется ничем
 *   (прежний refineCentered сдвигал даже идеальное совпадение — offset
 *   «почти правильный», рот мимо). Никакого до-центрирования больше нет.
 *
 * ГЛАЗА точной копией не бывают (закрытые ≠ открытые): резкий глобальный
 * минимум «глазного» слота в полосе над ртом → band-mask → канон.
 */
const MAIN_W = 96;
const MAIN_H = 80;
const PW = 32;
const PH = 16;
const COARSE_STEP = 4;
const REFINE_RADIUS = 4;
const EXACT_EPS = 2.0;
const DARK_LUMA = 0.42;
const MIN_FACE_GAP = 6;
const MAX_FACE_GAP = 34;
const EYE_DX = 14;
const UNIQUENESS = 2.5;
const CANONICAL_BLINK: [number, number] = [24, 24];
const CANONICAL_SMILE: [number, number] = [16, 40];
const MAX_OX = MAIN_W - PW;
const MAX_OY = MAIN_H - PH;
/** Слоты-шаблоны: кроп main по построению сборщика атласа. */
const MOUTH_TEMPLATE_SLOTS: Array<[number, number]> = [[64, 96], [96, 80]];

function lumaOf(px: number): number {
  const r = (px >> 24) & 0xff;
  const g = (px >> 16) & 0xff;
  const b = (px >> 8) & 0xff;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
function chanDiff(a: number, b: number): number {
  let sum = 0;
  for (let sh = 24; sh >= 8; sh -= 8) {
    const d = ((a >> sh) & 0xff) - ((b >> sh) & 0xff);
    sum += d < 0 ? -d : d;
  }
  return sum;
}

interface Slot {
  x: number; y: number;
  px: Uint32Array;
  darkIdx: number[];
  skinIdx: number[];
  inkUpper: boolean;
  best: { ox: number; oy: number; score: number };
  runnerUp: number;
}

export default async function autoFramePortrait(filePath: string): Promise<AutoFrameResult> {
  const data = await Deno.readFile(filePath);
  const image = await Image.decode(data);
  if (image.width !== 128 || image.height !== 112) {
    throw new Error(`Image must be 128x112, but received ${image.width}x${image.height}`);
  }
  const notes: string[] = [];
  const main = new Uint32Array(MAIN_W * MAIN_H);
  for (let y = 0; y < MAIN_H; y++) {
    for (let x = 0; x < MAIN_W; x++) main[y * MAIN_W + x] = image.getPixelAt(x + 1, y + 1) >>> 0;
  }

  const scoreAt = (px: Uint32Array, ox: number, oy: number): number => {
    let sum = 0;
    for (let y = 0; y < PH; y++) {
      const rowM = (oy + y) * MAIN_W + ox;
      const rowP = y * PW;
      for (let x = 0; x < PW; x++) sum += chanDiff(px[rowP + x], main[rowM + x]);
    }
    return sum / (PW * PH * 3);
  };

  const scan = (px: Uint32Array, minX: number, maxX: number, minY: number, maxY: number) => {
    let bx = minX, by = minY, bs = Infinity;
    for (let oy = minY; oy <= maxY; oy += COARSE_STEP) {
      for (let ox = minX; ox <= maxX; ox += COARSE_STEP) {
        const s = scoreAt(px, ox, oy);
        if (s < bs) { bs = s; bx = ox; by = oy; }
      }
    }
    const rx0 = Math.max(minX, bx - REFINE_RADIUS), rx1 = Math.min(maxX, bx + REFINE_RADIUS);
    const ry0 = Math.max(minY, by - REFINE_RADIUS), ry1 = Math.min(maxY, by + REFINE_RADIUS);
    for (let oy = ry0; oy <= ry1; oy++) {
      for (let ox = rx0; ox <= rx1; ox++) {
        const s = scoreAt(px, ox, oy);
        if (s < bs) { bs = s; bx = ox; by = oy; }
      }
    }
    let second = Infinity;
    for (let oy = minY; oy <= maxY; oy += 2) {
      for (let ox = minX; ox <= maxX; ox += 2) {
        if (Math.abs(ox - bx) <= 3 && Math.abs(oy - by) <= 3) continue;
        const s = scoreAt(px, ox, oy);
        if (s < second) second = s;
      }
    }
    return { ox: bx, oy: by, score: bs, runnerUp: second };
  };

  /** Полный точный поиск шаблона по всему main (без разреженной сетки). */
  const scanFull = (px: Uint32Array) => {
    let bx = 0, by = 0, bs = Infinity;
    for (let oy = 0; oy <= MAX_OY; oy++) {
      for (let ox = 0; ox <= MAX_OX; ox++) {
        const s = scoreAt(px, ox, oy);
        if (s < bs) { bs = s; bx = ox; by = oy; }
      }
    }
    let second = Infinity;
    for (let oy = 0; oy <= MAX_OY; oy++) {
      for (let ox = 0; ox <= MAX_OX; ox++) {
        if (Math.abs(ox - bx) <= 2 && Math.abs(oy - by) <= 2) continue;
        const s = scoreAt(px, ox, oy);
        if (s < second) second = s;
      }
    }
    return { ox: bx, oy: by, score: bs, runnerUp: second };
  };

  // ---------- слоты ВНЕ main ----------
  const slots: Slot[] = [];
  for (const sx of [0, 32, 64, 96]) {
    for (const sy of [0, 16, 32, 48, 64, 80, 96]) {
      if (sx + PW > 128 || sy + PH > 112) continue;
      if (sx + PW <= MAIN_W && sy + PH <= MAIN_H) continue;
      const px = new Uint32Array(PW * PH);
      for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) px[y * PW + x] = image.getPixelAt(sx + x + 1, sy + y + 1) >>> 0;
      let flat = true;
      for (let i = 1; i < px.length; i++) if (px[i] !== px[0]) { flat = false; break; }
      if (flat) continue;
      const darkIdx: number[] = [];
      const skinIdx: number[] = [];
      let inkSumY = 0, inkMinY = PH, inkMaxY = -1;
      for (let i = 0; i < px.length; i++) {
        if (lumaOf(px[i]) < DARK_LUMA) {
          darkIdx.push(i);
          const yy = (i / PW) | 0;
          inkSumY += yy;
          if (yy < inkMinY) inkMinY = yy;
          if (yy > inkMaxY) inkMaxY = yy;
        } else skinIdx.push(i);
      }
      const inkMeanY = darkIdx.length ? inkSumY / darkIdx.length : PH;
      const inkHeight = inkMaxY - inkMinY;
      const inkUpper = darkIdx.length >= 6 && darkIdx.length <= 200 && inkMeanY <= PH * 0.55 && inkHeight <= 9;
      const full = scan(px, 0, MAX_OX, 0, MAX_OY);
      slots.push({ x: sx, y: sy, px, darkIdx, skinIdx, inkUpper, best: { ox: full.ox, oy: full.oy, score: full.score }, runnerUp: full.runnerUp });
    }
  }

  if (!slots.length) {
    return {
      blinkingOffset: [...CANONICAL_BLINK] as [number, number],
      smilingOffset: [...CANONICAL_SMILE] as [number, number],
      blinkSource: "canonical", mouthSource: "canonical",
      notes: ["Atlas has no usable patches outside the main frame — canonical offsets applied."],
    };
  }

  // ---------- РОТ: ШАБЛОН = ПОСЛЕДНИЙ РОТОВОЙ СЛОТ (ТОЧНАЯ КОПИЯ MAIN) ----------
  let mouth: { ox: number; oy: number } | null = null;
  let mouthSource: OffsetSource = "canonical";
  let mouthSlot: Slot | null = null;

  for (const [tx, ty] of MOUTH_TEMPLATE_SLOTS) {
    const tpl = slots.find((s) => s.x === tx && s.y === ty);
    if (!tpl) continue;
    const r = scanFull(tpl.px);
    if (r.score > EXACT_EPS) {
      notes.push(`Mouth template (${tx},${ty}) is not an exact copy of main (score ${r.score.toFixed(2)}) — trying the next signal.`);
      continue;
    }
    mouth = { ox: r.ox, oy: r.oy };
    mouthSlot = tpl;
    mouthSource = "exact-copy";
    notes.push(
      `Mouth offset taken from template slot (${tx},${ty}): pixel-exact match at (${r.ox},${r.oy}), ` +
      `score ${r.score.toFixed(2)}, next best ${r.runnerUp === Infinity ? "∞" : r.runnerUp.toFixed(2)}. Not adjusted.`,
    );
    break;
  }

  if (!mouth) {
    const copies = slots.filter((s) => s.best.score <= EXACT_EPS && s.best.oy >= 30);
    if (copies.length) {
      mouthSlot = copies.reduce((a, b) => (b.best.oy > a.best.oy ? b : a));
      mouth = { ox: mouthSlot.best.ox, oy: mouthSlot.best.oy };
      mouthSource = "exact-copy";
      notes.push(`Mouth from the lowest exact-copy slot (${mouthSlot.x},${mouthSlot.y}) → (${mouth.ox},${mouth.oy}).`);
    } else {
      let win: Slot | null = null;
      for (const s of slots) {
        if (s.best.oy < 24) continue;
        if (!win || s.best.score < win.best.score - 0.25 ||
          (Math.abs(s.best.score - win.best.score) <= 0.25 && s.best.oy > win.best.oy)) win = s;
      }
      if (win) {
        mouthSlot = win;
        mouth = { ox: win.best.ox, oy: win.best.oy };
        mouthSource = "slot-minimum";
        notes.push(`Mouth had no pixel-exact copy; best slot (${win.x},${win.y}) score ${win.best.score.toFixed(2)}.`);
      }
    }
  }
  if (!mouth) {
    mouth = { ox: CANONICAL_SMILE[0], oy: CANONICAL_SMILE[1] };
    notes.push("Mouth position not detected — canonical (16,40) applied.");
  }

  // ---------- ГЛАЗА ----------
  let eyes: { ox: number; oy: number } | null = null;
  let blinkSource: OffsetSource = "canonical";
  const bandTop = Math.max(0, mouth.oy - MAX_FACE_GAP);
  const bandBottom = Math.max(bandTop, mouth.oy - MIN_FACE_GAP);

  const eyeCopies = slots.filter((s) =>
    s.best.score <= EXACT_EPS &&
    s.best.oy >= bandTop && s.best.oy <= bandBottom &&
    Math.abs(s.best.ox - mouth!.ox) <= EYE_DX && s.inkUpper
  );
  if (eyeCopies.length) {
    const ec = eyeCopies.reduce((a, b) => (b.best.score < a.best.score ? b : a));
    eyes = { ox: ec.best.ox, oy: ec.best.oy };
    blinkSource = "exact-copy";
  }
  if (!eyes) {
    let win: { slot: Slot; ox: number; oy: number; score: number; runnerUp: number } | null = null;
    for (const s of slots) {
      if (!s.inkUpper) continue;
      if (MOUTH_TEMPLATE_SLOTS.some(([tx, ty]) => s.x === tx && s.y === ty)) continue;
      const minX = Math.max(0, mouth!.ox - EYE_DX);
      const maxX = Math.min(MAX_OX, mouth!.ox + EYE_DX);
      const r = scan(s.px, minX, maxX, bandTop, bandBottom);
      if (r.score > 14) continue;
      if (r.runnerUp < r.score * UNIQUENESS) continue;
      if (r.score >= s.best.score * 1.6) continue;
      if (!win || r.score < win.score) win = { slot: s, ...r };
    }
    if (win) {
      eyes = { ox: win.ox, oy: win.oy };
      blinkSource = "slot-minimum";
      notes.push(`Eyes from slot (${win.slot.x},${win.slot.y}): score ${win.score.toFixed(2)} vs runner-up ${win.runnerUp.toFixed(2)}.`);
    }
  }
  if (!eyes) {
    let bestTotal = Infinity, bestY = -1, bestX = 0;
    const minX = Math.max(0, mouth.ox - 10);
    const maxX = Math.min(MAX_OX, mouth.ox + 10);
    for (const s of slots) {
      if (!s.inkUpper || !s.skinIdx.length) continue;
      for (let oy = bandTop; oy <= bandBottom; oy++) {
        for (let ox = minX; ox <= maxX; ox++) {
          let skinSum = 0;
          for (const i of s.skinIdx) {
            const py = (i / PW) | 0, pxx = i % PW;
            skinSum += chanDiff(s.px[i], main[(oy + py) * MAIN_W + ox + pxx]);
          }
          const skinScore = skinSum / (s.skinIdx.length * 3);
          let hit = 0;
          for (const i of s.darkIdx) {
            const py = (i / PW) | 0, pxx = i % PW;
            if (lumaOf(main[(oy + py) * MAIN_W + ox + pxx]) < DARK_LUMA + 0.10) hit++;
          }
          const coverage = hit / s.darkIdx.length;
          if (coverage < 0.6) continue;
          const total = skinScore + (1 - coverage) * 40;
          if (total < bestTotal - 0.5 || (total <= bestTotal + 0.5 && oy > bestY)) { bestTotal = total; bestY = oy; bestX = ox; }
        }
      }
    }
    if (bestY >= 0) {
      eyes = { ox: bestX, oy: bestY };
      blinkSource = "band-mask";
      notes.push("Eyes resolved by skin-mask band search (no sharp slot minimum).");
    }
  }
  if (!eyes) {
    eyes = { ox: CANONICAL_BLINK[0], oy: CANONICAL_BLINK[1] };
    notes.push("Eyes position not detected — canonical (24,24) applied; check it on the atlas map.");
  }

  return {
    blinkingOffset: [eyes.ox, eyes.oy],
    smilingOffset: [mouth.ox, mouth.oy],
    blinkSource, mouthSource, notes,
  };
}

if (import.meta.main) {
  const target = Deno.args[0] ?? getPathWithinServer("assets/test/portraitGarcia.png");
  const result = await autoFramePortrait(target);
  console.log("Final result:", result);
}