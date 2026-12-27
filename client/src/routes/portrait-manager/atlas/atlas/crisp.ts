// ============================================================================
// АНТИ-МЫЛО + подготовка кадров.
//  1) main = ОДИН area-average прямо из ИСХОДНИКА по кропу целого множителя;
//  2) палитра ≤256 с ИСХОДНИКА (плоские цвета арта);
//  3) 🆕 reserveKey: ближайший к COLORKEY вход палитры снимается, снап в ключ
//     запрещён — иначе в игре появляются прозрачные «дырки» в теле;
//  4) жёсткая альфа (порог 0.5) на точный ключ и nearest мини-иконка.
// ============================================================================
import { downscaleExact } from "../core/canvas";
import { reserveKeyInPalette, isKeyPx, KEY_RGB } from "./key-background";

export const FRAME_W = 96;
export const FRAME_H = 80;

export interface Palette { colors: Array<[number, number, number]> }
export interface SourcePixels { data: Uint8ClampedArray; w: number; h: number }
export interface Rect { x: number; y: number; w: number; h: number }

const srcCache = (typeof WeakMap !== "undefined") ? new WeakMap<object, SourcePixels>() : null;

export function sourcePixels(src: HTMLImageElement | HTMLCanvasElement): SourcePixels {
  const hit = srcCache?.get(src as unknown as object);
  if (hit) return hit;
  const w = (src as HTMLImageElement).naturalWidth || src.width;
  const h = (src as HTMLImageElement).naturalHeight || src.height;
  let out: SourcePixels;
  const asCanvas = src as HTMLCanvasElement;
  if (asCanvas.getContext && asCanvas.width === w && asCanvas.height === h) {
    out = { data: asCanvas.getContext("2d")!.getImageData(0, 0, w, h).data, w, h };
  } else {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const cx = c.getContext("2d")!;
    cx.imageSmoothingEnabled = false;
    cx.drawImage(src, 0, 0, w, h);
    out = { data: cx.getImageData(0, 0, w, h).data, w, h };
  }
  srcCache?.set(src as unknown as object, out);
  return out;
}

export function frameCrop(w: number, h: number): { x: number; y: number; w: number; h: number; k: number } {
  const k = Math.max(1, Math.floor(Math.min(w / FRAME_W, h / FRAME_H)));
  const cw = Math.min(w, FRAME_W * k), ch = Math.min(h, FRAME_H * k);
  return { x: Math.max(0, Math.round((w - cw) / 2)), y: 0, w: cw, h: ch, k };
}

export function toFrame(srcC: HTMLCanvasElement, pixelArt: boolean): HTMLCanvasElement {
  if (srcC.width === FRAME_W && srcC.height === FRAME_H) return srcC;
  const c = frameCrop(srcC.width, srcC.height);
  let cropped: HTMLCanvasElement = srcC;
  if (c.x !== 0 || c.y !== 0 || c.w !== srcC.width || c.h !== srcC.height) {
    cropped = document.createElement("canvas");
    cropped.width = c.w; cropped.height = c.h;
    const cx = cropped.getContext("2d")!;
    cx.imageSmoothingEnabled = false;
    cx.drawImage(srcC, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h);
  }
  if (pixelArt) {
    const out = document.createElement("canvas");
    out.width = FRAME_W; out.height = FRAME_H;
    const ox = out.getContext("2d")!;
    ox.imageSmoothingEnabled = false;
    ox.drawImage(cropped, 0, 0, FRAME_W, FRAME_H);
    return out;
  }
  return downscaleExact(cropped, FRAME_W, FRAME_H);
}

function axisWeights(off: number, len: number, dst: number): Array<Array<[number, number]>> {
  const out: Array<Array<[number, number]>> = [];
  for (let i = 0; i < dst; i++) {
    const s0 = off + i * len / dst, s1 = off + (i + 1) * len / dst;
    const a = Math.floor(s0), b = Math.ceil(s1);
    const list: Array<[number, number]> = [];
    let tot = 0;
    for (let k = a; k < b; k++) {
      const wgt = Math.min(s1, k + 1) - Math.max(s0, k);
      if (wgt > 1e-9) { list.push([k, wgt]); tot += wgt; }
    }
    if (tot <= 0) { list.push([a, 1]); tot = 1; }
    for (const e of list) e[1] /= tot;
    out.push(list);
  }
  return out;
}

export function frameFromSourceRect(px: SourcePixels, rect: Rect, pixelArt: boolean): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = FRAME_W; out.height = FRAME_H;
  const octx = out.getContext("2d")!;
  const id = octx.createImageData(FRAME_W, FRAME_H);
  const od = id.data;
  const { data, w, h } = px;

  if (pixelArt) {
    for (let dy = 0; dy < FRAME_H; dy++) {
      const sy = Math.max(0, Math.min(h - 1, Math.floor(rect.y + (dy + 0.5) * rect.h / FRAME_H)));
      for (let dx = 0; dx < FRAME_W; dx++) {
        const sx = Math.max(0, Math.min(w - 1, Math.floor(rect.x + (dx + 0.5) * rect.w / FRAME_W)));
        const i = (sy * w + sx) * 4, o = (dy * FRAME_W + dx) * 4;
        od[o] = data[i]; od[o + 1] = data[i + 1]; od[o + 2] = data[i + 2]; od[o + 3] = data[i + 3];
      }
    }
    octx.putImageData(id, 0, 0);
    return out;
  }

  const wx = axisWeights(rect.x, rect.w, FRAME_W);
  const wy = axisWeights(rect.y, rect.h, FRAME_H);
  for (let dy = 0; dy < FRAME_H; dy++) {
    const rows = wy[dy];
    for (let dx = 0; dx < FRAME_W; dx++) {
      const cols = wx[dx];
      let ar = 0, ag = 0, ab = 0, aa = 0, wsum = 0;
      for (const [syRaw, wyv] of rows) {
        const sy = Math.max(0, Math.min(h - 1, syRaw));
        const rowOff = sy * w;
        for (const [sxRaw, wxv] of cols) {
          const sx = Math.max(0, Math.min(w - 1, sxRaw));
          const i = (rowOff + sx) * 4;
          const wgt = wyv * wxv;
          wsum += wgt;
          const a = data[i + 3] / 255;
          if (!a) continue;
          const pa = wgt * a;
          ar += pa * data[i]; ag += pa * data[i + 1]; ab += pa * data[i + 2]; aa += pa;
        }
      }
      const o = (dy * FRAME_W + dx) * 4;
      if (aa > 0 && wsum > 0) {
        od[o] = Math.round(ar / aa);
        od[o + 1] = Math.round(ag / aa);
        od[o + 2] = Math.round(ab / aa);
        od[o + 3] = Math.round(aa / wsum * 255);
      }
    }
  }
  octx.putImageData(id, 0, 0);
  return out;
}

/** Альфа режется порогом 0.5 на ТОЧНЫЙ ключ движка (не на цвет исходника). */
export function flattenFrame(cv: HTMLCanvasElement, bg: [number, number, number] = KEY_RGB): HTMLCanvasElement {
  const ctx = cv.getContext("2d")!;
  const id = ctx.getImageData(0, 0, cv.width, cv.height);
  const d = id.data;
  let hasAlpha = false;
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) { hasAlpha = true; break; }
  if (!hasAlpha) return cv;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    if (a >= 0.5) { d[i + 3] = 255; continue; }
    d[i] = bg[0]; d[i + 1] = bg[1]; d[i + 2] = bg[2]; d[i + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  return cv;
}

function paletteFromCounts(counts: Map<number, number>, max: number, reserveKey: boolean): Palette {
  const ordered = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  let colors: Array<[number, number, number]> = [];
  for (const [k] of ordered) {
    const r = (k >> 16) & 255, g = (k >> 8) & 255, b = k & 255;
    let dup = false;
    for (const c of colors) {
      if (Math.abs(c[0] - r) <= 2 && Math.abs(c[1] - g) <= 2 && Math.abs(c[2] - b) <= 2) { dup = true; break; }
    }
    if (dup) continue;
    colors.push([r, g, b]);
    if (colors.length >= max) break;
  }
  if (!colors.length) colors.push([90, 110, 90]);
  if (reserveKey) colors = reserveKeyInPalette(colors);
  if (!colors.length) colors.push([90, 110, 90]);
  return { colors };
}

export function buildPaletteFromPixels(px: SourcePixels, max = 256, reserveKey = false): Palette {
  const counts = new Map<number, number>();
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return paletteFromCounts(counts, max, reserveKey);
}

export function buildPaletteFromDrawable(
  drawable: HTMLImageElement | HTMLCanvasElement,
  max = 256,
  reserveKey = false,
): Palette {
  return buildPaletteFromPixels(sourcePixels(drawable), max, reserveKey);
}

export function buildSharedPalette(frames: HTMLCanvasElement[], max = 256, reserveKey = false): Palette {
  const counts = new Map<number, number>();
  for (const cv of frames) {
    const d = cv.getContext("2d")!.getImageData(0, 0, cv.width, cv.height).data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return paletteFromCounts(counts, max, reserveKey);
}

/** Снап к палитре; точные пиксели ключа НЕ трогаются (фон остаётся прозрачным). */
export function snapFrameToPalette(cv: HTMLCanvasElement, pal: Palette, skipKey = false): HTMLCanvasElement {
  const ctx = cv.getContext("2d")!;
  const id = ctx.getImageData(0, 0, cv.width, cv.height);
  const d = id.data;
  const cache = new Map<number, [number, number, number]>();
  for (let i = 0; i < d.length; i += 4) {
    if (skipKey && isKeyPx(d, i)) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const key = (r << 16) | (g << 8) | b;
    let hit = cache.get(key);
    if (!hit) {
      let best = pal.colors[0], bestD = Infinity;
      for (const c of pal.colors) {
        const dr = c[0] - r, dg = c[1] - g, db = c[2] - b;
        const dd = dr * dr + dg * dg + db * db;
        if (dd < bestD) { bestD = dd; best = c; }
        if (dd === 0) break;
      }
      hit = best;
      cache.set(key, hit);
    }
    d[i] = hit[0]; d[i + 1] = hit[1]; d[i + 2] = hit[2]; d[i + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  return cv;
}

export function nearestScale(
  srcC: HTMLCanvasElement, sx: number, sy: number, side: number, dw: number, dh: number,
): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = dw; out.height = dh;
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(srcC, sx, sy, side, side, 0, 0, dw, dh);
  return out;
}