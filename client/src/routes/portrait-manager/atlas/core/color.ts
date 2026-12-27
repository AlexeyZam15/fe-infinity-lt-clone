// @ts-nocheck — порт выверенного движка.
import { clamp } from "./num";
export function parseColorToRgb(c) {
  if (!c) return null;
  if (typeof c === "object" && isFinite(c.r)) return { r: c.r, g: c.g, b: c.b };
  const m = String(c).match(/^#([0-9a-fA-F]{6})$/);
  if (m) { const n = parseInt(m[1], 16); return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }; }
  const m2 = String(c).match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (m2) return { r: +m2[1], g: +m2[2], b: +m2[3] };
  return null;
}
export function rgbStr(c, mul?) {
  mul = mul || 1;
  return "rgb(" + Math.round(clamp(c.r * mul, 0, 255)) + "," + Math.round(clamp(c.g * mul, 0, 255)) + "," + Math.round(clamp(c.b * mul, 0, 255)) + ")";
}
export function domChannel(c2) { return c2.g >= c2.r && c2.g >= c2.b ? "g" : (c2.b >= c2.r ? "b" : "r"); }
export function chValOf(c2, ch2) { return ch2 === "g" ? c2.g : (ch2 === "b" ? c2.b : c2.r); }
export function isSkinLike(r, g, b, ref) {
  if (!ref) return false;
  const nl = Math.sqrt(r * r + g * g + b * b), nr = Math.sqrt(ref.r * ref.r + ref.g * ref.g + ref.b * ref.b);
  if (!nl || !nr) return false;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b, lumRef = 0.299 * ref.r + 0.587 * ref.g + 0.114 * ref.b;
  const satP = Math.max(r, g, b) - Math.min(r, g, b), satR = Math.max(ref.r, ref.g, ref.b) - Math.min(ref.r, ref.g, ref.b);
  return (r * ref.r + g * ref.g + b * ref.b) / (nl * nr) > 0.97 && lum > lumRef * 0.5 && lum < lumRef * 1.7 && satP <= satR * 1.25 + 12;
}
export function isSkinLikeWide(r, g, b, ref) {
  if (!ref) return false;
  const nl = Math.sqrt(r * r + g * g + b * b), nr = Math.sqrt(ref.r * ref.r + ref.g * ref.g + ref.b * ref.b);
  if (!nl || !nr) return false;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b, lumRef = 0.299 * ref.r + 0.587 * ref.g + 0.114 * ref.b;
  const satP = Math.max(r, g, b) - Math.min(r, g, b), satR = Math.max(ref.r, ref.g, ref.b) - Math.min(ref.r, ref.g, ref.b);
  return (r * ref.r + g * ref.g + b * ref.b) / (nl * nr) > 0.985 && lum > lumRef * 0.45 && lum < lumRef * 2.3 && satP <= satR * 1.25 + 12;
}
function boxRect(srcCanvas, boxWorking) {
  const x = clamp(Math.round(boxWorking.x), 0, srcCanvas.width - 1);
  const y = clamp(Math.round(boxWorking.y), 0, srcCanvas.height - 1);
  const w = clamp(Math.round(boxWorking.w), 1, srcCanvas.width - x);
  const h = clamp(Math.round(boxWorking.h), 1, srcCanvas.height - y);
  return { x, y, w, h };
}
export function sampleDarkColor(srcCanvas, box, fraction) {
  try {
    const { x, y, w, h } = boxRect(srcCanvas, box);
    const data = srcCanvas.getContext("2d").getImageData(x, y, w, h).data;
    const px = []; const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 4000)) || 1);
    for (let yy = 0; yy < h; yy += step) for (let xx = 0; xx < w; xx += step) {
      const idx = (yy * w + xx) * 4; if (data[idx + 3] < 10) continue;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      px.push({ lum: 0.299 * r + 0.587 * g + 0.114 * b, r, g, b });
    }
    if (!px.length) return { r: 40, g: 25, b: 25 };
    px.sort((a, b2) => a.lum - b2.lum);
    const n = Math.max(1, Math.floor(px.length * (fraction || 0.25)));
    let R = 0, G = 0, B = 0;
    for (let i = 0; i < n; i++) { R += px[i].r; G += px[i].g; B += px[i].b; }
    return { r: Math.round(R / n), g: Math.round(G / n), b: Math.round(B / n) };
  } catch (e) { return { r: 40, g: 25, b: 25 }; }
}
export function sampleBrightColor(srcCanvas, boxWorking) {
  try {
    const { x, y, w, h } = boxRect(srcCanvas, boxWorking);
    const data = srcCanvas.getContext("2d").getImageData(x, y, w, h).data;
    const px = []; const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 4000)) || 1);
    for (let yy = 0; yy < h; yy += step) for (let xx = 0; xx < w; xx += step) {
      const idx = (yy * w + xx) * 4; if (data[idx + 3] < 10) continue;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      px.push({ lum: 0.299 * r + 0.587 * g + 0.114 * b, r, g, b });
    }
    if (!px.length) return { r: 235, g: 230, b: 215 };
    px.sort((a, b) => b.lum - a.lum);
    const n = Math.max(1, Math.floor(px.length * 0.15));
    let R = 0, G = 0, B = 0;
    for (let i = 0; i < n; i++) { R += px[i].r; G += px[i].g; B += px[i].b; }
    return { r: Math.round(R / n), g: Math.round(G / n), b: Math.round(B / n) };
  } catch (e) { return { r: 235, g: 230, b: 215 }; }
}
export function sampleAvgColor(srcCanvas, boxWorking) {
  try {
    const { x, y, w, h } = boxRect(srcCanvas, boxWorking);
    const data = srcCanvas.getContext("2d").getImageData(x, y, w, h).data;
    let R = 0, G = 0, B = 0, N = 0;
    for (let i = 0; i < data.length; i += 4) { if (data[i + 3] > 10) { R += data[i]; G += data[i + 1]; B += data[i + 2]; N++; } }
    if (!N) return "#808080";
    return "rgb(" + Math.round(R / N) + "," + Math.round(G / N) + "," + Math.round(B / N) + ")";
  } catch (e) { return "#808080"; }
}
export function sampleMidColor(srcCanvas, boxWorking, skinOnly?) {
  try {
    const { x, y, w, h } = boxRect(srcCanvas, boxWorking);
    const data = srcCanvas.getContext("2d").getImageData(x, y, w, h).data;
    const px = [], skinPx = []; const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 3000)) || 1);
    for (let yy = 0; yy < h; yy += step) for (let xx = 0; xx < w; xx += step) {
      const idx = (yy * w + xx) * 4; if (data[idx + 3] < 10) continue;
      const pr = data[idx], pg = data[idx + 1], pb = data[idx + 2];
      const plum = 0.299 * pr + 0.587 * pg + 0.114 * pb;
      px.push({ lum: plum, r: pr, g: pg, b: pb });
      if (skinOnly) {
        const psat = Math.max(pr, pg, pb) - Math.min(pr, pg, pb);
        const pGlow = (plum > 110 && psat > 50 && !(pg > pr + 12 && pg > pb)) || plum > 205;
        const pNeutral = psat < 16 && plum > 70;
        if (!pGlow && !pNeutral && plum >= 40) skinPx.push({ lum: plum, r: pr, g: pg, b: pb });
      }
    }
    if (!px.length) return null;
    if (skinOnly && skinPx.length >= 20 && skinPx.length >= px.length * 0.25) px.splice(0, px.length, ...skinPx);
    px.sort((a, b) => a.lum - b.lum);
    const a = Math.floor(px.length * 0.35), b2 = Math.max(a + 1, Math.floor(px.length * 0.75));
    let R = 0, G = 0, B = 0, N = 0;
    for (let i = a; i < b2; i++) { R += px[i].r; G += px[i].g; B += px[i].b; N++; }
    return "rgb(" + Math.round(R / N) + "," + Math.round(G / N) + "," + Math.round(B / N) + ")";
  } catch (e) { return null; }
}