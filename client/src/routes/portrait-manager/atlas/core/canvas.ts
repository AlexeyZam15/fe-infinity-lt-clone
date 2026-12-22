// @ts-nocheck — порт выверенного движка.
import { clamp } from "./num";
export interface WorkingSource { canvas: HTMLCanvasElement; w: number; h: number; pixelArt: boolean }
export function loadImgFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
    im.src = url;
  });
}
export function renderFlippedCanvas(drawable, flipped, maxDim) {
  const iw = drawable.naturalWidth || drawable.width, ih = drawable.naturalHeight || drawable.height;
  const pixelArt = Math.max(iw, ih) <= 200;
  let s = 1;
  if (maxDim) s = pixelArt ? Math.max(1, Math.floor(maxDim / Math.max(iw, ih))) : Math.min(1, maxDim / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * s)), h = Math.max(1, Math.round(ih * s));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = pixelArt ? false : true;
  if (flipped) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(drawable, 0, 0, w, h);
  return c;
}
export function canvasToBlobPromise(c, type) { return new Promise((res) => { c.toBlob((b) => res(b), type || "image/png"); }); }
export async function flipBlobOnce(blob) { const im = await loadImgFromBlob(blob); return await canvasToBlobPromise(renderFlippedCanvas(im, true, null), "image/png"); }
export function putPixels137(ctx, arr, w, h) { const id = ctx.createImageData(w, h); id.data.set(arr); ctx.putImageData(id, 0, 0); }
export function downscaleArea137(drawable, dw, dh) {
  const sw = drawable.naturalWidth || drawable.width, sh = drawable.naturalHeight || drawable.height;
  let srcC = drawable;
  if (!drawable.getContext || drawable.width !== sw || drawable.height !== sh) {
    srcC = document.createElement("canvas"); srcC.width = sw; srcC.height = sh;
    srcC.getContext("2d").drawImage(drawable, 0, 0);
  }
  const out = document.createElement("canvas"); out.width = dw; out.height = dh;
  const octx = out.getContext("2d");
  if (sw === dw && sh === dh) { octx.drawImage(srcC, 0, 0); return out; }
  const sd = srcC.getContext("2d").getImageData(0, 0, sw, sh).data;
  const od = octx.createImageData(dw, dh).data;
  const xRatio = sw / dw, yRatio = sh / dh;
  for (let dy = 0; dy < dh; dy++) {
    const y0 = dy * yRatio, y1 = (dy + 1) * yRatio;
    const sy0 = Math.floor(y0), sy1 = Math.min(sh, Math.ceil(y1));
    for (let dx = 0; dx < dw; dx++) {
      const x0 = dx * xRatio, x1 = (dx + 1) * xRatio;
      const sx0 = Math.floor(x0), sx1 = Math.min(sw, Math.ceil(x1));
      let rSum = 0, gSum = 0, bSum = 0, aSum = 0, wSum = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        const wy = Math.min(y1, sy + 1) - Math.max(y0, sy); if (wy <= 0) continue;
        const rowOff = sy * sw;
        for (let sx = sx0; sx < sx1; sx++) {
          const wx = Math.min(x1, sx + 1) - Math.max(x0, sx); if (wx <= 0) continue;
          const wgt = wx * wy, i = (rowOff + sx) * 4;
          const af = sd[i + 3] / 255; if (!af) { wSum += wgt; continue; }
          const wa = wgt * af;
          rSum += sd[i] * wa; gSum += sd[i + 1] * wa; bSum += sd[i + 2] * wa; aSum += wa; wSum += wgt;
        }
      }
      const oi = (dy * dw + dx) * 4;
      if (aSum > 0 && wSum > 0) { od[oi] = rSum / aSum; od[oi + 1] = gSum / aSum; od[oi + 2] = bSum / aSum; od[oi + 3] = aSum / wSum * 255; }
    }
  }
  putPixels137(octx, od, dw, dh);
  return out;
}
/** Точный整数 box-average: только когда оба отношения целые (иначе — area). */
export function downscaleExact(srcC, dw, dh) {
  const sw = srcC.width, sh = srcC.height;
  if (sw % dw !== 0 || sh % dh !== 0) return downscaleArea137(srcC, dw, dh);
  const kx = sw / dw, ky = sh / dh;
  if (kx === 1 && ky === 1) return srcC;
  const sd = srcC.getContext("2d").getImageData(0, 0, sw, sh).data;
  const out = document.createElement("canvas"); out.width = dw; out.height = dh;
  const octx = out.getContext("2d");
  const od = octx.createImageData(dw, dh).data;
  const n = kx * ky;
  for (let dy = 0; dy < dh; dy++) for (let dx = 0; dx < dw; dx++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let yy = 0; yy < ky; yy++) {
      const row = (dy * ky + yy) * sw;
      for (let xx = 0; xx < kx; xx++) { const i = (row + dx * kx + xx) * 4; r += sd[i]; g += sd[i + 1]; b += sd[i + 2]; a += sd[i + 3]; }
    }
    const o = (dy * dw + dx) * 4;
    od[o] = Math.round(r / n); od[o + 1] = Math.round(g / n); od[o + 2] = Math.round(b / n); od[o + 3] = Math.round(a / n);
  }
  putPixels137(octx, od, dw, dh);
  return out;
}
export function normalizeSource(img): WorkingSource {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const maxDim = Math.max(iw, ih);
  const pixelArt = maxDim <= 200;
  let w, h;
  if (pixelArt) { const k = clamp(Math.round(400 / maxDim), 1, 10); w = iw * k; h = ih * k; }
  else { const s = maxDim > 480 ? 480 / maxDim : 1; w = Math.max(1, Math.round(iw * s)); h = Math.max(1, Math.round(ih * s)); }
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  if (!pixelArt && (w < iw || h < ih)) ctx.drawImage(downscaleArea137(img, w, h), 0, 0);
  else { ctx.imageSmoothingEnabled = !pixelArt; ctx.drawImage(img, 0, 0, w, h); }
  return { canvas: c, w, h, pixelArt };
}
const smallCache = (typeof WeakMap !== "undefined") ? new WeakMap() : null;
export function smallFrame164(cv) {
  if (!cv) return cv;
  if (cv.width === 96 && cv.height === 80) return cv;
  if (smallCache) { const hit = smallCache.get(cv); if (hit) return hit; }
  const out = downscaleArea137(cv, 96, 80);
  if (smallCache) smallCache.set(cv, out);
  return out;
}
export function cloneWorking(src: WorkingSource) {
  const c = document.createElement("canvas"); c.width = src.w; c.height = src.h;
  c.getContext("2d").drawImage(src.canvas, 0, 0);
  return c;
}
export function mapBox(box, src: WorkingSource) {
  if (!box) return null;
  const x = clamp(Math.round(box.x / 1000 * src.w), 0, src.w - 4);
  const y = clamp(Math.round(box.y / 1000 * src.h), 0, src.h - 4);
  const w = clamp(Math.round(box.w / 1000 * src.w), 4, src.w - x);
  const h = clamp(Math.round(box.h / 1000 * src.h), 4, src.h - y);
  return { x, y, w, h };
}