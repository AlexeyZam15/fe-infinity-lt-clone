// Диафрагма глаза: пара «зрачок + белок» → построчная маска → веко.
// R225: осколки белка по другую сторону зрачка мержатся в пару; бокс осколков
// (fragBox225) возвращается caller'у для extra193-клипа.
// @ts-nocheck
import { clamp } from "../core/num";
import { sampleMidColor, sampleAvgColor, parseColorToRgb, isSkinLikeWide } from "../core/color";
export function findEyeAperture(src, box, skinRef114?) {
const ctx = src.canvas.getContext("2d");
const x0 = Math.max(0, Math.floor(box.x - box.w * 0.85)), y0 = Math.max(0, Math.floor(box.y - box.h * 0.35));
const w = Math.min(src.canvas.width, Math.ceil(box.x + box.w * 1.85)) - x0;
const h = Math.min(src.canvas.height, Math.ceil(box.y + box.h * 1.50)) - y0;
if (w < 8 || h < 6) return null;
const img = ctx.getImageData(x0, y0, w, h), d = img.data;
const labels = new Uint8Array(w * h), seen = new Uint8Array(w * h);
for (let i = 0; i < labels.length; i++) {
const j = i * 4, r = d[j], g = d[j + 1], b = d[j + 2];
const lum = r * 0.299 + g * 0.587 + b * 0.114;
const sat = Math.max(r, g, b) - Math.min(r, g, b);
if (d[j + 3] < 240) continue;
if (lum >= 15 && lum <= 72 && sat <= 14) labels[i] = 1;
else if (lum >= 196 && sat <= 26) labels[i] = 2;
else if (lum >= 128 && r >= g && r - g <= 32 && g >= b - 3 && sat <= 68) labels[i] = 3;
}
const groups = [[], [], []];
for (let i = 0; i < labels.length; i++) {
const kind = labels[i];
if (!kind || kind > 2 || seen[i]) continue;
const queue = [i];
let l = w, r = 0, t = h, b = 0, sx = 0, sy = 0;
seen[i] = 1;
for (let k = 0; k < queue.length; k++) {
const p = queue[k], px = p % w, py = Math.floor(p / w);
l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py);
sx += px; sy += py;
for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
if (px + dx < 0 || px + dx >= w || py + dy < 0 || py + dy >= h) continue;
const n = p + dy * w + dx;
if (labels[n] === kind && !seen[n]) { seen[n] = 1; queue.push(n); }
}
}
if (queue.length >= Math.max(5, box.w * box.h * (kind === 1 ? 0.075 : 0.018)))
groups[kind].push({ pix: queue, l, r, t, b, x: sx / queue.length, y: sy / queue.length });
}
let best = null, bestScore = 0;
groups[1].forEach((pupil) => {
const pw = pupil.r - pupil.l + 1, ph = pupil.b - pupil.t + 1;
if (pw < 4 || ph < 4 || pupil.pix.length < pw * ph * 0.4 || pw > box.w * 1.85 || ph > box.h * 1.35) return;
groups[2].forEach((white) => {
const overlap = Math.min(pupil.b, white.b) - Math.max(pupil.t, white.t) + 1;
const gap = Math.max(0, white.l - pupil.r, pupil.l - white.r);
const l = Math.min(pupil.l, white.l), r = Math.max(pupil.r, white.r);
if (overlap < ph * 0.24 || gap > Math.max(2, pw * 0.20) || r - l > box.w * 2.35) return;
const centerX = x0 + (l + r) / 2, centerY = y0 + (pupil.y + white.y) / 2;
const dist = Math.hypot((centerX - box.x - box.w / 2) / box.w, (centerY - box.y - box.h / 2) / box.h);
if (dist > 0.90) return;
const score = Math.sqrt(pupil.pix.length * white.pix.length) / (1 + 4 * dist * dist);
if (score > bestScore) { bestScore = score; best = { pupil, white }; }
});
});
if (!best) return null;
const pupil = best.pupil, white = best.white;
// R225: глаз смотрит вбок — белок виден по обе стороны зрачка двумя компонентами;
// пара брала только главную, осколок по другую сторону оставался белым в closed/half.
// Мержим прочие белые компоненты того же глаза: центр по высоте в полосе пары,
// вертикальное перекрытие ≥40%, зазор до объединения ≤ max(3, 0.35×ширины зрачка).
const bandT225 = Math.min(pupil.t, white.t), bandB225 = Math.max(pupil.b, white.b);
let uL225 = Math.min(pupil.l, white.l), uR225 = Math.max(pupil.r, white.r);
let fragBox225 = null;
groups[2].forEach((extra225) => {
if (extra225 === white) return;
if (extra225.y < bandT225 - 1 || extra225.y > bandB225 + 1) return;
const ov225 = Math.min(extra225.b, bandB225) - Math.max(extra225.t, bandT225) + 1;
if (ov225 < Math.min(extra225.b - extra225.t + 1, bandB225 - bandT225 + 1) * 0.4) return;
const gap225 = extra225.l > uR225 ? extra225.l - uR225 - 1 : (uL225 > extra225.r ? uL225 - extra225.r - 1 : 0);
if (gap225 > Math.max(3, (pupil.r - pupil.l + 1) * 0.35)) return;
white.pix = white.pix.concat(extra225.pix);
if (!fragBox225) fragBox225 = { x0: x0 + extra225.l - 2, y0: y0 + extra225.t - 2, x1: x0 + extra225.r + 2, y1: y0 + extra225.b + 3 };
else {
fragBox225.x0 = Math.min(fragBox225.x0, x0 + extra225.l - 2);
fragBox225.y0 = Math.min(fragBox225.y0, y0 + extra225.t - 2);
fragBox225.x1 = Math.max(fragBox225.x1, x0 + extra225.r + 2);
fragBox225.y1 = Math.max(fragBox225.y1, y0 + extra225.b + 3);
}
white.l = Math.min(white.l, extra225.l); white.r = Math.max(white.r, extra225.r);
white.t = Math.min(white.t, extra225.t); white.b = Math.max(white.b, extra225.b);
uL225 = Math.min(uL225, extra225.l); uR225 = Math.max(uR225, extra225.r);
});
const rows = Array.from({ length: h }, () => [w, -1]);
pupil.pix.concat(white.pix).forEach((p) => {
const x = p % w, y = Math.floor(p / w);
rows[y][0] = Math.min(rows[y][0], x); rows[y][1] = Math.max(rows[y][1], x);
});
const top = Math.min(pupil.t, white.t), bottom = Math.max(pupil.b, white.b);
const shadeMax = Math.max(2, Math.ceil((bottom - top) * 0.65));
const sclera = new Uint8Array(w * h), light = white.pix.slice();
white.pix.forEach((p) => { sclera[p] = 1; });
const lightL = white.l - (white.x < pupil.x ? shadeMax : 2);
const lightR = white.r + (white.x > pupil.x ? shadeMax : 2);
for (let k = 0; k < light.length; k++) {
const p = light[k], px = p % w, py = Math.floor(p / w);
for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
const x = px + dx, y = py + dy, n = y * w + x;
if (x < 0 || x >= w || x < lightL || x > lightR || y < top || y > bottom) continue;
if (labels[n] !== 3 || sclera[n]) continue;
if (skinRef114 && isSkinLikeWide(d[n * 4], d[n * 4 + 1], d[n * 4 + 2], skinRef114)) continue;
sclera[n] = 1;
rows[y][0] = Math.min(rows[y][0], x); rows[y][1] = Math.max(rows[y][1], x);
light.push(n);
}
}
return { img, rows, x: x0, y: y0, w, h, top, bottom, fragBox225 };
}
export function paintEyeAperture(ctx, src, eye, mode, lash) {
let x0 = eye.w, x1 = 0;
for (let y = eye.top; y <= eye.bottom; y++) { x0 = Math.min(x0, eye.rows[y][0]); x1 = Math.max(x1, eye.rows[y][1]); }
const cx = (x0 + x1) / 2, rx = Math.max(1, (x1 - x0) / 2);
const h = eye.bottom - eye.top + 1;
const skinBox = { x: eye.x + x0, y: eye.y + eye.bottom + h * 0.20, w: x1 - x0 + 1, h: Math.max(2, h * 0.55) };
const skin = parseColorToRgb(sampleMidColor(src.canvas, skinBox, true) || sampleAvgColor(src.canvas, skinBox));
if (!skin) return false;
const ink = parseColorToRgb(lash) || { r: 28, g: 28, b: 28 };
const d = eye.img.data, half = mode !== "closed";
const edge = Math.max(0.75, h * 0.075);
for (let y = eye.top; y <= eye.bottom; y++) {
const row = eye.rows[y];
for (let x = row[0]; x <= row[1]; x++) {
const u = (x - cx) / rx;
const line = eye.top + h * (0.50 + 0.22 * (1 - u * u));
if (half && y > line + edge * 0.45) continue;
const p = (y * eye.w + x) * 4;
const tone = 1.10 - 0.22 * (y - eye.top) / h;
const lineMix = clamp(1 - Math.abs(y - line) / edge, 0, 1) * 0.86;
d[p] = skin.r * tone * (1 - lineMix) + ink.r * lineMix;
d[p + 1] = skin.g * tone * (1 - lineMix) + ink.g * lineMix;
d[p + 2] = skin.b * tone * (1 - lineMix) + ink.b * lineMix;
}
}
for (let y = eye.top; y <= eye.bottom; y++) {
const row = eye.rows[y];
if (row[0] <= row[1]) ctx.putImageData(eye.img, eye.x, eye.y, row[0], y, row[1] - row[0] + 1, 1);
}
return true;
}