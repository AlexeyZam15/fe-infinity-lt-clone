import { Image } from "https://deno.land/x/imagescript@1.2.15/mod.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";

export type OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical";

export interface AutoFrameResult {
  blinkingOffset: [number, number];
  smilingOffset: [number, number];
  /** 🆕 Откуда взялось каждое число (для UI/диагностики). */
  blinkSource?: OffsetSource;
  mouthSource?: OffsetSource;
  notes?: string[];
}

/**
 * Детект destinations глаз/рта на main-фрейме 96×80 атласа 128×112.
 *
 * 🆕 FIX 2026-12-19 (#3, по данным реальной таблицы слотов):
 *   • РОТ в реальных атласах лежит в (96,80), а НЕ в каноническом (96,64):
 *     (96,80) даёт score 0.00…1.03 (точная копия рта main), (96,64) — 3.1…14.8.
 *     Поэтому адреса больше не приоритетны: рот = САМАЯ НИЖНЯЯ точная копия,
 *     а при её отсутствии — ЛУЧШИЙ по score слот, а не «первый канонический».
 *   • ГЛАЗА точной копией не бывают (закрытые ≠ открытые, score 1.7…5.4), но
 *     слот закрытых глаз имеет РЕЗКИЙ глобальный минимум (1.7 против 19.1 у
 *     ближайшего соседа). Это и есть основной сигнал: лучший слот в полосе
 *     над ртом, чей минимум заметно ниже соседей и ниже собственного «ртового»
 *     минимума. Кандидат обязан иметь «чернила» в ВЕРХНЕЙ части патча —
 *     иначе ртовые патчи (тоже точные копии) выигрывали бы полосу по коже.
 *   • поиск точный: грубая сетка шага 4 + доводка шагом 1 (не кратно 8);
 *   • band-mask (кожная маска + покрытие чернил) — только третий эшелон;
 *   • если ничего не найдено — КАНОНИЧЕСКИЕ (24,24)/(16,40), а не нули:
 *     нули клеят патчи в левый верхний угол кадра.
 *
 * Детектор не бросает исключение из-за плохой картинки: только если размер
 * не 128×112.
 */
const MAIN_W = 96;
const MAIN_H = 80;
const PW = 32;
const PH = 16;
const COARSE_STEP = 4;
const REFINE_RADIUS = 4;
const EXACT_EPS = 2.0;
const DARK_LUMA = 0.42;
const MIN_FACE_GAP = 6;      // глаза минимум на 6 px выше рта
const MAX_FACE_GAP = 34;     // и не выше 34 px
const EYE_DX = 14;           // глаза по X недалеко от рта
const UNIQUENESS = 2.5;      // минимум должен быть в 2.5 раза лучше соседа
const CANONICAL_BLINK: [number, number] = [24, 24];
const CANONICAL_SMILE: [number, number] = [16, 40];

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
  x: number;
  y: number;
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
    for (let x = 0; x < MAIN_W; x++) {
      main[y * MAIN_W + x] = image.getPixelAt(x + 1, y + 1) >>> 0;
    }
  }

  const MAX_OX = MAIN_W - PW; // 64
  const MAX_OY = MAIN_H - PH; // 64

  const scoreAt = (px: Uint32Array, ox: number, oy: number): number => {
    let sum = 0;
    for (let y = 0; y < PH; y++) {
      const rowM = (oy + y) * MAIN_W + ox;
      const rowP = y * PW;
      for (let x = 0; x < PW; x++) sum += chanDiff(px[rowP + x], main[rowM + x]);
    }
    return sum / (PW * PH * 3);
  };

  /** Лучшая позиция + второй по качеству ЛОКАЛЬНЫЙ минимум (для оценки резкости). */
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
    // второй минимум: лучшая позиция вне окна ±3 вокруг найденной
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

  // ---------- слоты ВНЕ main-кадра ----------
  const slots: Slot[] = [];
  for (const sx of [0, 32, 64, 96]) {
    for (const sy of [0, 16, 32, 48, 64, 80, 96]) {
      if (sx + PW > 128 || sy + PH > 112) continue;
      if (sx + PW <= MAIN_W && sy + PH <= MAIN_H) continue; // внутри main — не патч
      const px = new Uint32Array(PW * PH);
      for (let y = 0; y < PH; y++) {
        for (let x = 0; x < PW; x++) {
          px[y * PW + x] = image.getPixelAt(sx + x + 1, sy + y + 1) >>> 0;
        }
      }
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
      // «глазной» патч: чернила в верхней половине, не слишком толстая полоса
      const inkUpper = darkIdx.length >= 6 && darkIdx.length <= 200 &&
        inkMeanY <= PH * 0.55 && inkHeight <= 9;

      const full = scan(px, 0, MAX_OX, 0, MAX_OY);
      slots.push({
        x: sx, y: sy, px, darkIdx, skinIdx, inkUpper,
        best: { ox: full.ox, oy: full.oy, score: full.score },
        runnerUp: full.runnerUp,
      });
    }
  }

  if (!slots.length) {
    return {
      blinkingOffset: [...CANONICAL_BLINK] as [number, number],
      smilingOffset: [...CANONICAL_SMILE] as [number, number],
      blinkSource: "canonical",
      mouthSource: "canonical",
      notes: ["Atlas has no usable patches outside the main frame — canonical offsets applied."],
    };
  }

  // ---------- РОТ: самая нижняя точная копия ----------
  let mouth: { ox: number; oy: number } | null = null;
  let mouthSource: OffsetSource = "canonical";
  const copies = slots.filter((s) => s.best.score <= EXACT_EPS);
  const lower = copies.filter((s) => s.best.oy >= 30);
  if (lower.length) {
    const win = lower.reduce((a, b) => (b.best.oy > a.best.oy ? b : a));
    mouth = { ox: win.best.ox, oy: win.best.oy };
    mouthSource = "exact-copy";
  } else {
    // 🆕 Никакого «первого канонического адреса»: берём ЛУЧШИЙ score,
    // при равенстве — тот, что ниже (рот внизу лица).
    let win: Slot | null = null;
    for (const s of slots) {
      if (s.best.oy < 24) continue;
      if (!win || s.best.score < win.best.score - 0.25 ||
        (Math.abs(s.best.score - win.best.score) <= 0.25 && s.best.oy > win.best.oy)) win = s;
    }
    if (win) {
      mouth = { ox: win.best.ox, oy: win.best.oy };
      mouthSource = "slot-minimum";
      notes.push(`Mouth had no pixel-exact copy; best slot (${win.x},${win.y}) score ${win.best.score.toFixed(2)}.`);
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

  // 1) точная копия строго над ртом (редко, но бывает: открытый глаз в слоте)
  const eyeCopies = copies.filter((s) =>
    s.best.oy >= bandTop && s.best.oy <= bandBottom &&
    Math.abs(s.best.ox - mouth!.ox) <= EYE_DX &&
    s.inkUpper
  );
  if (eyeCopies.length) {
    const win = eyeCopies.reduce((a, b) => (b.best.score < a.best.score ? b : a));
    eyes = { ox: win.best.ox, oy: win.best.oy };
    blinkSource = "exact-copy";
  }

  // 2) 🆕 ОСНОВНОЙ ПУТЬ: резкий глобальный минимум «глазного» слота в полосе
  if (!eyes) {
    let win: { slot: Slot; ox: number; oy: number; score: number; runnerUp: number } | null = null;
    for (const s of slots) {
      if (!s.inkUpper) continue;
      const minX = Math.max(0, mouth!.ox - EYE_DX);
      const maxX = Math.min(MAX_OX, mouth!.ox + EYE_DX);
      const r = scan(s.px, minX, maxX, bandTop, bandBottom);
      if (r.score > 14) continue;                       // не похоже на лицо вообще
      if (r.runnerUp < r.score * UNIQUENESS) continue;  // минимум не резкий
      if (r.score >= s.best.score * 1.6) continue;      // в полосе хуже собственного минимума
      if (!win || r.score < win.score) win = { slot: s, ...r };
    }
    if (win) {
      eyes = { ox: win.ox, oy: win.oy };
      blinkSource = "slot-minimum";
      notes.push(
        `Eyes from slot (${win.slot.x},${win.slot.y}): score ${win.score.toFixed(2)} ` +
        `vs runner-up ${win.runnerUp.toFixed(2)}.`,
      );
    }
  }

  // 3) кожная маска + покрытие чернил (последний эшелон)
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
          if (total < bestTotal - 0.5 || (total <= bestTotal + 0.5 && oy > bestY)) {
            bestTotal = total; bestY = oy; bestX = ox;
          }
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
    blinkSource,
    mouthSource,
    notes,
  };
}

if (import.meta.main) {
  const target = Deno.args[0] ?? getPathWithinServer("assets/test/portraitGarcia.png");
  const result = await autoFramePortrait(target);
  console.log("Final result:", result);
}