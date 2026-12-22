// ============================================================================
// 🆕 ОКНО ПАТЧА ПО ФАКТИЧЕСКОЙ ПЕРЕКРАСКЕ.
//
// Движок клеит ОДИН патч 32×16 (PATCH_W/PATCH_H в portraits.py) в место
// blinkingOffset / smilingOffset. Раньше окно вырезалось по фиксированному
// канону (24,24) / (24,40): если рот конкретного портрета лежит ниже/правее,
// часть нарисованного рта оставалась ВНЕ патча (её никто не перекрывал), а
// часть родной линии губ не попадала в патч → на экране ДВЕ линии рта.
//
// Теперь:
//   1. маска = пиксели, которые реально изменились хоть в одном кадре группы
//      (глаза: half+closed; рот: talk small/wide + smile closed/small/wide);
//   2. окно 32×16 скользит по всему кадру и берёт МАКСИМУМ покрытых изменённых
//      пикселей (интегральное изображение, O(1) на позицию), при равенстве —
//      ближайшее к центроиду перекраски;
//   3. каждый кадр группы ОБРЕЗАЕТСЯ по окну: вне окна — базовый кадр
//      попиксельно. Значит вся краска лежит внутри патча, и патч перекрывает
//      ровно её → инвариант «вариант == main + патч» выполняется точно;
//   4. offsets = начало окна.
// ============================================================================
export const PATCH_W = 32;
export const PATCH_H = 16;

export interface PatchWindow { x: number; y: number; w: number; h: number }
export interface WindowPick extends PatchWindow { covered: number; total: number; coverage: number }

/** Пиксели, изменившиеся хотя бы в одном варианте относительно базы. */
export function buildChangedMask(
  baseData: Uint8ClampedArray,
  variants: Uint8ClampedArray[],
  w: number,
  h: number,
  threshold = 6,
): Uint8Array {
  const mask = new Uint8Array(w * h);
  for (const vd of variants) {
    for (let p = 0; p < mask.length; p++) {
      if (mask[p]) continue;
      const i = p * 4;
      const d = Math.abs(vd[i] - baseData[i]) +
        Math.abs(vd[i + 1] - baseData[i + 1]) +
        Math.abs(vd[i + 2] - baseData[i + 2]);
      if (d > threshold) mask[p] = 1;
    }
  }
  return mask;
}

function integral(mask: Uint8Array, w: number, h: number): { I: Int32Array; iw: number } {
  const iw = w + 1;
  const I = new Int32Array(iw * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += mask[y * w + x];
      I[(y + 1) * iw + x + 1] = I[y * iw + x + 1] + row;
    }
  }
  return { I, iw };
}

function rectSum(I: Int32Array, iw: number, x: number, y: number, w: number, h: number): number {
  return I[(y + h) * iw + x + w] - I[y * iw + x + w] - I[(y + h) * iw + x] + I[y * iw + x];
}

/**
 * Лучшее окно PATCH_W×PATCH_H: максимум покрытых изменённых пикселей,
 * при равенстве — ближе к центроиду перекраски. Пустая маска → fallback.
 */
export function bestPatchWindow(
  mask: Uint8Array,
  w: number,
  h: number,
  fallback: [number, number],
): WindowPick {
  const pw = Math.min(PATCH_W, w), ph = Math.min(PATCH_H, h);
  let total = 0, cx = 0, cy = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      total++; cx += x + 0.5; cy += y + 0.5;
    }
  }
  const clampX = (v: number) => Math.max(0, Math.min(w - pw, Math.round(v)));
  const clampY = (v: number) => Math.max(0, Math.min(h - ph, Math.round(v)));
  if (!total) {
    return { x: clampX(fallback[0]), y: clampY(fallback[1]), w: pw, h: ph, covered: 0, total: 0, coverage: 1 };
  }
  cx /= total; cy /= total;
  const { I, iw } = integral(mask, w, h);
  let best: WindowPick | null = null;
  let bestDist = Infinity;
  for (let y = 0; y <= h - ph; y++) {
    for (let x = 0; x <= w - pw; x++) {
      const covered = rectSum(I, iw, x, y, pw, ph);
      const dist = (x + pw / 2 - cx) ** 2 + (y + ph / 2 - cy) ** 2;
      if (!best || covered > best.covered || (covered === best.covered && dist < bestDist)) {
        best = { x, y, w: pw, h: ph, covered, total, coverage: covered / total };
        bestDist = dist;
      }
    }
  }
  return best!;
}

/**
 * Кадр = базовый кадр + окно варианта. Вне окна пиксели базовые попиксельно,
 * внутри — ровно вариант. Патч, вырезанный из этого кадра по окну, при
 * наложении на main в начало окна воспроизводит вариант ТОЧНО.
 */
export function confineFrameToWindow(
  base: HTMLCanvasElement,
  variant: HTMLCanvasElement,
  win: PatchWindow,
): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = base.width; out.height = base.height;
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0);
  ctx.drawImage(variant, win.x, win.y, win.w, win.h, win.x, win.y, win.w, win.h);
  return out;
}