// ============================================================================
// ОКНО ПАТЧА ПО ФАКТИЧЕСКОЙ ПЕРЕКРАСКЕ — исходное поведение сборки.
// Движок клеит ОДИН патч 32×16 (PATCH_W/PATCH_H в portraits.py) в место
// blinkingOffset / smilingOffset. Окно = максимум покрытых изменённых
// пикселей; при равенстве — ближайшее к центроиду перекраски. Каждый кадр
// группы обрезается по своему окну, поэтому «вариант == main + патч»
// выполняется попиксельно и второй линии рта не остаётся.
// ============================================================================
export const PATCH_W = 32;
export const PATCH_H = 16;

export interface PatchWindow { x: number; y: number; w: number; h: number }
export interface WindowPick extends PatchWindow {
  covered: number;
  total: number;
  coverage: number;
}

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

/** Окно PATCH_W×PATCH_H с максимальным покрытием перекраски. Пустая маска → fallback. */
export function bestPatchWindow(
  mask: Uint8Array,
  w: number,
  h: number,
  fallback: [number, number],
): WindowPick {
  const pw = Math.min(PATCH_W, w), ph = Math.min(PATCH_H, h);
  const clampX = (v: number) => Math.max(0, Math.min(w - pw, Math.round(v)));
  const clampY = (v: number) => Math.max(0, Math.min(h - ph, Math.round(v)));

  let total = 0, sumX = 0, sumY = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (mask[y * w + x]) { total++; sumX += x + 0.5; sumY += y + 0.5; }
  }
  if (!total) {
    return { x: clampX(fallback[0]), y: clampY(fallback[1]), w: pw, h: ph, covered: 0, total: 0, coverage: 1 };
  }
  const cx = sumX / total, cy = sumY / total;

  const iw = w + 1;
  const integ = new Int32Array(iw * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += mask[y * w + x];
      integ[(y + 1) * iw + x + 1] = integ[y * iw + x + 1] + row;
    }
  }
  const rect = (x: number, y: number) =>
    integ[(y + ph) * iw + x + pw] - integ[y * iw + x + pw] - integ[(y + ph) * iw + x] + integ[y * iw + x];

  let best: WindowPick | null = null;
  let bestDist = Infinity;
  for (let y = 0; y <= h - ph; y++) for (let x = 0; x <= w - pw; x++) {
    const covered = rect(x, y);
    const dist = (x + pw / 2 - cx) ** 2 + (y + ph / 2 - cy) ** 2;
    if (!best || covered > best.covered || (covered === best.covered && dist < bestDist)) {
      best = { x, y, w: pw, h: ph, covered, total, coverage: covered / total };
      bestDist = dist;
    }
  }
  return best!;
}

/**
 * Кадр = базовый кадр + окно варианта. Вне окна пиксели базовые попиксельно,
 * внутри — ровно вариант. Патч, вырезанный по окну, при наложении на main в
 * начало окна воспроизводит вариант ТОЧНО.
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