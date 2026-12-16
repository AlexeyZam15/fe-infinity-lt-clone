// ============================================================================
// ПОДГОТОВКА ПОРТРЕТА ДЛЯ БИБЛИОТЕКИ.
//
// АТЛАС 128×112 → lossless-перекод БЕЗ изменения пикселей и размера.
// СТАТИК (любой другой размер) → ЗАПЕКАНИЕ ИГРОВОГО КАДРА 96×80.
//
// КЕЙИНГ (двухуровневый, не выедает зеленокожих):
//   1. ЗАТРАВКА — только краевые пиксели в УЗКОМ допуске от доминирующего цвета
//      кромки (seedTol 6…16). Кожа/броня в затравку не попадают никогда.
//   2. Всё, что не «фон в точку», принимается ТОЛЬКО через плавный переход от
//      уже принятого соседа (шаг ≤ GROW_STEP=5) и в пределах GROW_GLOBAL=45.
//   3. БАРЬЕР: пиксель заметно темнее фона (тёмный контур, волосы) не кеится.
//   4. Sanity: съели >92% или ink-bbox схлопнулся → повтор без градиентного роста.
//   5. Водяной знак генератора (мелкий изолированный остров в правом нижнем
//      углу) удаляется до кадрирования.
//   6. MATTING каймы: a = d(px,bg)/d(F,body), F = (C − (1−a)·bg)/a.
//
// 🆕 КАДРИРОВАНИЕ И ПРИЖАТИЕ К НИЗУ:
//   • GRID — арт заполняет кадр: кроп 6:5 от верха, затем ПОДРЕЗКА пустых
//     нижних строк (если генератор оставил полосу фона под бюстом);
//   • FIT — legacy-картинка с полями: ink-bbox;
//   • вписывание единое для обоих режимов: только вниз, якорь НИЗ-ЦЕНТР;
//   • финальная гарантия: если после area-average нижние строки кадра оказались
//     фоном, арт сдвигается вниз ровно на зазор (сверху доливается точный KEY).
//     В игре портрет прижат к нижней границе бокса — зазора быть не должно.
//
//   7. area-average в premultiplied → un-premultiply → жёсткий порог a ≥ 0.5;
//   8. PALETTE SNAP к палитре исходника (≤256), снап в цвет фона запрещён;
//   9. фон кадра = точный движковый #80A080 независимо от цвета ключа исходника.
//
// В библиотеке лежит ГОТОВЫЙ кадр; полный оригинал — только в originals/.
// 🆕 originals/ хранит ТОЛЬКО статики (≠128×112): атлас проходит lossless as-is,
//    его «оригинал» избыточен — библиотечный файл и есть нетронутые пиксели.
//    Legacy-оригинал атласа (или устаревший статик под тем же именем) снимается.
//
// CLI:
//   deno run --allow-all portrait-processing/optimize-portrait-png.ts
//   deno run --allow-all portrait-processing/optimize-portrait-png.ts Krivach
//   deno run --allow-all portrait-processing/optimize-portrait-png.ts --no-key
//   deno run --allow-all portrait-processing/optimize-portrait-png.ts --no-bake
// ============================================================================
import { Image } from "imagescript";
import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";

export const ATLAS_W = 128;
export const ATLAS_H = 112;
export const FRAME_W = 96;
export const FRAME_H = 80;

const KEY_R = 128, KEY_G = 160, KEY_B = 128;
const SEED_TOL_MIN = 6;
const SEED_TOL_MAX = 16;
const BG_TOL_MIN = 10;
const BG_TOL_MAX = 48;
const GROW_GLOBAL = 45;
const GROW_STEP = 5;
const BARRIER_LUM = 0.62;
const PANIC_MASKED = 0.92;
const PANIC_INK_BOX = 0.18;
const BAND_MIN = 2;
const BAND_MAX = 8;
const SOLID_MIN_DIST = 24;
const ALPHA_CUT = 0.5;
const PROTECT_TOL = 20;
const PALETTE_MAX = 256;
const PALETTE_DEDUP = 2;
const BG_SNAP_DIST = 48;
const MAX_PIXELS = 20_000_000;
const WM_BOX_X = 0.70;
const WM_BOX_Y = 0.82;
const WM_MAX_AREA = 0.03;

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const ORIGINALS_DIR = join(PORTRAITS_DIR, "originals");

interface Rgba { data: Uint8Array; w: number; h: number }
interface RGB { r: number; g: number; b: number }
interface Box { x: number; y: number; w: number; h: number }

export interface OptimizeResult {
  bytes: Uint8Array;
  width: number;
  height: number;
  beforeBytes: number;
  afterBytes: number;
  format: string;
  paletteSize: number | null;
  keyedPixels: number;
  protectedPixels: number;
  background: RGB | null;
  pixelsChanged: boolean;
  baked: boolean;
  sourceWidth: number;
  sourceHeight: number;
  mattePixels: number;
  snappedPixels: number;
  framing: "grid" | "fit" | "none";
  watermarkPixels: number;
  strictRetry: boolean;
  /** 🆕 На сколько строк арт прижат к нижней границе кадра */
  bottomTrimRows: number;
}

// ---------------------------------------------------------------- PNG basics
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

async function zlibDeflate(data: Uint8Array): Promise<Uint8Array> {
  // 🆕 TS 5.7+: Uint8Array<ArrayBufferLike> не входит в BodyInit напрямую.
  // Копия с собственным ArrayBuffer даёт Uint8Array<ArrayBuffer> — байты те же.
  const body = new Response(new Uint8Array(data)).body;
  if (!body) throw new Error("Cannot stream PNG data");
  const stream = body.pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function readRgba(img: Image): Rgba {
  const w = img.width, h = img.height;
  // deno-lint-ignore no-explicit-any
  const bm = (img as any).bitmap;
  if (bm instanceof Uint8Array && bm.length === w * h * 4) return { data: bm, w, h };
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = img.getPixelAt(x + 1, y + 1) >>> 0; // imagescript 1-based
      const i = (y * w + x) * 4;
      data[i] = (c >>> 24) & 255;
      data[i + 1] = (c >>> 16) & 255;
      data[i + 2] = (c >>> 8) & 255;
      data[i + 3] = c & 255;
    }
  }
  return { data, w, h };
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function distBg(r: number, g: number, b: number, bg: RGB): number {
  return Math.max(Math.abs(r - bg.r), Math.abs(g - bg.g), Math.abs(b - bg.b));
}

function lum(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function isKey(data: Uint8Array, i: number): boolean {
  return data[i] === KEY_R && data[i + 1] === KEY_G && data[i + 2] === KEY_B;
}

/** 🆕 Размеры из IHDR без декодирования (для правила «атлас ≠ нужен оригинал»). */
function pngSizeFromBytes(buf: Uint8Array): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  const width = ((buf[16] << 24) | (buf[17] << 16) | (buf[18] << 8) | buf[19]) >>> 0;
  const height = ((buf[20] << 24) | (buf[21] << 16) | (buf[22] << 8) | buf[23]) >>> 0;
  if (!width || !height) return null;
  return { width, height };
}

function isAtlasBytes(buf: Uint8Array): boolean {
  const s = pngSizeFromBytes(buf);
  return !!s && s.width === ATLAS_W && s.height === ATLAS_H;
}

// ------------------------------------------------------- background detection
function detectBackground(src: Rgba): { bg: RGB | null; seedTol: number; bgTol: number; spread: number } {
  const { data, w, h } = src;
  const pts: Array<[number, number]> = [];
  const stepX = Math.max(1, Math.floor(w / 256));
  const stepY = Math.max(1, Math.floor(h / 256));
  for (let x = 0; x < w; x += stepX) { pts.push([x, 0]); pts.push([x, h - 1]); }
  for (let y = 0; y < h; y += stepY) { pts.push([0, y]); pts.push([w - 1, y]); }
  pts.push([0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]);
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  let transparent = 0;
  for (const [x, y] of pts) {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 128) { transparent++; continue; }
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const cur = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    cur.n++; cur.r += r; cur.g += g; cur.b += b;
    buckets.set(key, cur);
  }
  if (transparent * 2 >= pts.length) return { bg: null, seedTol: 0, bgTol: 0, spread: 0 };
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const v of buckets.values()) if (!best || v.n > best.n) best = v;
  if (!best) return { bg: null, seedTol: 0, bgTol: 0, spread: 0 };
  const bg: RGB = {
    r: Math.round(best.r / best.n),
    g: Math.round(best.g / best.n),
    b: Math.round(best.b / best.n),
  };
  let spread = 0;
  for (const [x, y] of pts) {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 128) continue;
    const d = distBg(data[i], data[i + 1], data[i + 2], bg);
    if (d <= 90 && d > spread) spread = d;
  }
  const seedTol = Math.max(SEED_TOL_MIN, Math.min(SEED_TOL_MAX, Math.round(spread * 0.35 + 4)));
  const bgTol = Math.max(BG_TOL_MIN, Math.min(BG_TOL_MAX, Math.round(spread + 8)));
  return { bg, seedTol, bgTol, spread };
}

// ------------------------------------------------------------- background mask
function flood(src: Rgba, bg: RGB, seedTol: number, bgTol: number, grow: boolean): Uint8Array {
  const { data, w, h } = src;
  const total = w * h;
  const mask = new Uint8Array(total);
  const stack = new Int32Array(total);
  let top = 0;
  const barrier = lum(bg.r, bg.g, bg.b) * BARRIER_LUM;
  const growCap = Math.min(bgTol, GROW_GLOBAL);
  const push = (n: number, ref: number): void => {
    if (mask[n]) return;
    const i = n * 4;
    if (data[i + 3] < 128) { mask[n] = 1; stack[top++] = n; return; }
    if (lum(data[i], data[i + 1], data[i + 2]) < barrier) return;
    const d = distBg(data[i], data[i + 1], data[i + 2], bg);
    let ok = d <= seedTol;
    if (!ok && grow && ref >= 0 && d <= growCap) {
      const j = ref * 4;
      const step = Math.max(
        Math.abs(data[i] - data[j]),
        Math.abs(data[i + 1] - data[j + 1]),
        Math.abs(data[i + 2] - data[j + 2]),
      );
      ok = step <= GROW_STEP;
    }
    if (ok) { mask[n] = 1; stack[top++] = n; }
  };
  for (let x = 0; x < w; x++) { push(x, -1); push((h - 1) * w + x, -1); }
  for (let y = 0; y < h; y++) { push(y * w, -1); push(y * w + w - 1, -1); }
  while (top > 0) {
    const p = stack[--top];
    const x = p % w, y = (p - x) / w;
    if (x > 0) push(p - 1, p);
    if (x < w - 1) push(p + 1, p);
    if (y > 0) push(p - w, p);
    if (y < h - 1) push(p + w, p);
  }
  return mask;
}

function maskStats(mask: Uint8Array, w: number, h: number): { count: number; box: Box } {
  let count = 0, minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[row + x]) { count++; continue; }
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const box = maxX < minX || maxY < minY
    ? { x: 0, y: 0, w: 0, h: 0 }
    : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  return { count, box };
}

function buildMask(src: Rgba, bg: RGB | null, seedTol: number, bgTol: number): { mask: Uint8Array; strict: boolean } {
  const total = src.w * src.h;
  if (!bg) {
    const mask = new Uint8Array(total);
    for (let p = 0; p < total; p++) if (src.data[p * 4 + 3] < 128) mask[p] = 1;
    return { mask, strict: false };
  }
  let mask = flood(src, bg, seedTol, bgTol, true);
  let st = maskStats(mask, src.w, src.h);
  const boxShare = (st.box.w * st.box.h) / total;
  if (st.count / total > PANIC_MASKED || boxShare < PANIC_INK_BOX) {
    console.warn(
      `[portrait-optimize] keying looked destructive (keyed ${(100 * st.count / total).toFixed(1)}%, ` +
      `ink box ${(100 * boxShare).toFixed(1)}%) — retrying strict`,
    );
    mask = flood(src, bg, seedTol, bgTol, false);
    st = maskStats(mask, src.w, src.h);
    if (st.count / total > PANIC_MASKED) {
      console.warn("[portrait-optimize] still destructive — keeping background untouched");
      mask = new Uint8Array(total);
      for (let p = 0; p < total; p++) if (src.data[p * 4 + 3] < 128) mask[p] = 1;
    }
    return { mask, strict: true };
  }
  return { mask, strict: false };
}

// ------------------------------------------------------------------- matting
function matte(src: Rgba, mask: Uint8Array, bg: RGB | null): { lay: Rgba; mattePixels: number } {
  const { data, w, h } = src;
  const total = w * h;
  const lay = new Uint8Array(total * 4);
  lay.set(data);
  for (let p = 0; p < total; p++) {
    if (mask[p]) {
      const i = p * 4;
      lay[i] = bg ? bg.r : 0; lay[i + 1] = bg ? bg.g : 0; lay[i + 2] = bg ? bg.b : 0;
      lay[i + 3] = 0;
    }
  }
  if (!bg) return { lay: { data: lay, w, h }, mattePixels: 0 };
  const band = Math.max(BAND_MIN, Math.min(BAND_MAX, Math.round(Math.max(w, h) / 256)));
  const dist = new Uint8Array(total).fill(255);
  const queue = new Int32Array(total);
  let qh = 0, qt = 0;
  for (let p = 0; p < total; p++) if (mask[p]) { dist[p] = 0; queue[qt++] = p; }
  while (qh < qt) {
    const p = queue[qh++];
    const d = dist[p];
    if (d >= band) continue;
    const x = p % w, y = (p - x) / w;
    if (x > 0 && !mask[p - 1] && dist[p - 1] > d + 1) { dist[p - 1] = d + 1; queue[qt++] = p - 1; }
    if (x < w - 1 && !mask[p + 1] && dist[p + 1] > d + 1) { dist[p + 1] = d + 1; queue[qt++] = p + 1; }
    if (y > 0 && !mask[p - w] && dist[p - w] > d + 1) { dist[p - w] = d + 1; queue[qt++] = p - w; }
    if (y < h - 1 && !mask[p + w] && dist[p + w] > d + 1) { dist[p + w] = d + 1; queue[qt++] = p + w; }
  }
  const solid = (p: number): boolean => !mask[p] && dist[p] > band;
  const refR = band + 3;
  let mattePixels = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (mask[p] || dist[p] === 0 || dist[p] > band) continue;
      const i = p * 4;
      if (data[i + 3] < 128) { lay[i + 3] = 0; continue; }
      let ref = -1;
      for (let r = 1; r <= refR && ref < 0; r++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
        const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
        for (let sx = x0; sx <= x1; sx++) {
          const t = y0 * w + sx, b = y1 * w + sx;
          if (solid(t)) { ref = t; break; }
          if (solid(b)) { ref = b; break; }
        }
        if (ref < 0) {
          for (let sy = y0 + 1; sy < y1; sy++) {
            const l = sy * w + x0, rr = sy * w + x1;
            if (solid(l)) { ref = l; break; }
            if (solid(rr)) { ref = rr; break; }
          }
        }
      }
      if (ref < 0) { lay[i + 3] = 0; mattePixels++; continue; }
      const j = ref * 4;
      const dF = distBg(data[j], data[j + 1], data[j + 2], bg);
      if (dF < SOLID_MIN_DIST) { lay[i + 3] = 0; mattePixels++; continue; }
      const d = distBg(data[i], data[i + 1], data[i + 2], bg);
      const a = Math.max(0, Math.min(1, d / dF));
      if (a < 0.08) { lay[i + 3] = 0; mattePixels++; continue; }
      lay[i] = clamp255(Math.round((data[i] - (1 - a) * bg.r) / a));
      lay[i + 1] = clamp255(Math.round((data[i + 1] - (1 - a) * bg.g) / a));
      lay[i + 2] = clamp255(Math.round((data[i + 2] - (1 - a) * bg.b) / a));
      lay[i + 3] = Math.round(a * 255);
      mattePixels++;
    }
  }
  return { lay: { data: lay, w, h }, mattePixels };
}

// ------------------------------------------------------------- watermark drop
function dropCornerIslands(lay: Rgba): number {
  const { data, w, h } = lay;
  const x0 = Math.floor(w * WM_BOX_X), y0 = Math.floor(h * WM_BOX_Y);
  const bw = w - x0, bh = h - y0;
  if (bw < 4 || bh < 4) return 0;
  const seen = new Uint8Array(bw * bh);
  const stack = new Int32Array(bw * bh);
  const comp: number[] = [];
  let dropped = 0;
  for (let sy = 0; sy < bh; sy++) {
    for (let sx = 0; sx < bw; sx++) {
      const sp = sy * bw + sx;
      if (seen[sp]) continue;
      const gp = (y0 + sy) * w + (x0 + sx);
      if (data[gp * 4 + 3] < 128) { seen[sp] = 1; continue; }
      let top = 0, area = 0, touchesEdge = false;
      comp.length = 0;
      seen[sp] = 1; stack[top++] = sp;
      while (top > 0) {
        const p = stack[--top];
        const px = p % bw, py = (p - px) / bw;
        area++; comp.push(p);
        if (px === 0 || py === 0) touchesEdge = true;
        const nb = [
          px > 0 ? p - 1 : -1, px < bw - 1 ? p + 1 : -1,
          py > 0 ? p - bw : -1, py < bh - 1 ? p + bw : -1,
        ];
        for (const n of nb) {
          if (n < 0 || seen[n]) continue;
          const nx = n % bw, ny = (n - nx) / bw;
          if (data[((y0 + ny) * w + (x0 + nx)) * 4 + 3] < 128) { seen[n] = 1; continue; }
          seen[n] = 1; stack[top++] = n;
        }
      }
      if (touchesEdge || area > w * h * WM_MAX_AREA) continue;
      for (const p of comp) {
        const px = p % bw, py = (p - px) / bw;
        data[((y0 + py) * w + (x0 + px)) * 4 + 3] = 0;
        dropped++;
      }
    }
  }
  return dropped;
}

function inkBox(lay: Rgba): Box {
  const { data, w, h } = lay;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (data[(row + x) * 4 + 3] < 128) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return { x: 0, y: 0, w, h };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/** 🆕 Последняя строка с чернилами внутри [y0, y1); −1 — строк с артом нет. */
function lastInkRow(lay: Rgba, y0: number, y1: number): number {
  const { data, w } = lay;
  for (let y = y1 - 1; y >= y0; y--) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (data[(row + x) * 4 + 3] >= 128) return y;
    }
  }
  return -1;
}

/**
 * GRID: арт заполняет кадр сверху донизу → кроп 6:5 от ВЕРХА на всю ширину,
 * 🆕 затем подрезка пустых нижних строк (генератор оставил полосу фона).
 * Иначе FIT: ink-bbox. Вписывание и якорь дальше одинаковые (низ-центр).
 */
function chooseCrop(lay: Rgba, box: Box): { crop: Box; mode: "grid" | "fit" } {
  const { w, h } = lay;
  const tol = Math.max(2, Math.round(h * 0.02));
  const fillsTop = box.y <= tol;
  const fillsBottom = box.y + box.h >= h - tol;
  const fillsWidth = box.w >= w * 0.8;
  if (w >= FRAME_W && h >= FRAME_H && fillsTop && fillsBottom && fillsWidth) {
    const ch = Math.max(1, Math.min(h, Math.round(w * FRAME_H / FRAME_W)));
    const last = lastInkRow(lay, 0, ch);
    const trimmed = last >= 0 ? Math.max(1, Math.min(ch, last + 1)) : ch;
    return { crop: { x: 0, y: 0, w, h: trimmed }, mode: "grid" };
  }
  return { crop: box, mode: "fit" };
}

function axisWeights(off: number, len: number, dst: number): Array<Array<[number, number]>> {
  const out: Array<Array<[number, number]>> = [];
  const last = off + len - 1;
  for (let i = 0; i < dst; i++) {
    const s0 = off + i * len / dst;
    const s1 = off + (i + 1) * len / dst;
    const a = Math.floor(s0), b = Math.ceil(s1);
    const list: Array<[number, number]> = [];
    let tot = 0;
    for (let k = a; k < b; k++) {
      const idx = Math.min(last, Math.max(off, k));
      const wgt = Math.min(s1, k + 1) - Math.max(s0, k);
      if (wgt > 1e-9) { list.push([idx, wgt]); tot += wgt; }
    }
    if (tot <= 0) { list.push([Math.min(last, Math.max(off, a)), 1]); tot = 1; }
    for (const e of list) e[1] /= tot;
    out.push(list);
  }
  return out;
}

/**
 * Area-усреднение в PREMULTIPLIED + un-premultiply + жёсткий порог.
 * 🆕 Геометрия единая: вписывание только вниз, якорь НИЗ-ЦЕНТР (для полного
 * 6:5-кропа это ровно 96×80 в (0,0), для подрезанного — арт прижат к низу).
 */
function bakeFrame(lay: Rgba, crop: Box): Rgba {
  const { data, w } = lay;
  const factor = Math.min(FRAME_W / crop.w, FRAME_H / crop.h, 1);
  const tw = Math.max(1, Math.min(FRAME_W, Math.round(crop.w * factor)));
  const th = Math.max(1, Math.min(FRAME_H, Math.round(crop.h * factor)));
  const wx = axisWeights(crop.x, crop.w, tw);
  const wy = axisWeights(crop.y, crop.h, th);
  const accR = new Float64Array(tw * th);
  const accG = new Float64Array(tw * th);
  const accB = new Float64Array(tw * th);
  const accA = new Float64Array(tw * th);
  for (let oy = 0; oy < th; oy++) {
    const rows = wy[oy];
    for (let ox = 0; ox < tw; ox++) {
      const cols = wx[ox];
      let ar = 0, ag = 0, ab = 0, aa = 0;
      for (const [sy, wyv] of rows) {
        const rowOff = sy * w;
        for (const [sx, wxv] of cols) {
          const i = (rowOff + sx) * 4;
          const a = data[i + 3] / 255;
          const wgt = wyv * wxv;
          const pa = wgt * a;
          ar += pa * data[i];
          ag += pa * data[i + 1];
          ab += pa * data[i + 2];
          aa += pa;
        }
      }
      const o = oy * tw + ox;
      accR[o] = ar; accG[o] = ag; accB[o] = ab; accA[o] = aa;
    }
  }
  const frame = new Uint8Array(FRAME_W * FRAME_H * 4);
  for (let p = 0; p < FRAME_W * FRAME_H; p++) {
    const i = p * 4;
    frame[i] = KEY_R; frame[i + 1] = KEY_G; frame[i + 2] = KEY_B; frame[i + 3] = 255;
  }
  const dx = Math.floor((FRAME_W - tw) / 2);
  const dy = FRAME_H - th;
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const o = y * tw + x;
      const a = accA[o];
      if (a < ALPHA_CUT) continue;
      const i = ((dy + y) * FRAME_W + dx + x) * 4;
      frame[i] = clamp255(Math.round(accR[o] / a));
      frame[i + 1] = clamp255(Math.round(accG[o] / a));
      frame[i + 2] = clamp255(Math.round(accB[o] / a));
      frame[i + 3] = 255;
    }
  }
  return { data: frame, w: FRAME_W, h: FRAME_H };
}

/**
 * 🆕 Финальная гарантия: если нижние строки кадра — чистый фон, арт сдвигается
 * вниз ровно на величину зазора, сверху доливается точный KEY. Возвращает
 * число строк сдвига. Пустой кадр не трогается.
 */
function anchorFrameBottom(frame: Rgba): number {
  const { data, w, h } = frame;
  let last = -1;
  for (let y = h - 1; y >= 0 && last < 0; y--) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (!isKey(data, (row + x) * 4)) { last = y; break; }
    }
  }
  if (last < 0) return 0;
  const gap = h - 1 - last;
  if (gap <= 0) return 0;
  data.copyWithin(gap * w * 4, 0, (last + 1) * w * 4);
  const fill = gap * w * 4;
  for (let i = 0; i < fill; i += 4) {
    data[i] = KEY_R; data[i + 1] = KEY_G; data[i + 2] = KEY_B; data[i + 3] = 255;
  }
  return gap;
}

// ------------------------------------------------------------- palette snap
function buildPalette(src: Rgba, bg: RGB | null): { colors: RGB[]; bgIndex: number } {
  const { data } = src;
  const total = src.w * src.h;
  const counts = new Map<number, number>();
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    if (data[i + 3] < 128) continue;
    const k = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const ordered = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const colors: RGB[] = [];
  for (const [k] of ordered) {
    const r = (k >> 16) & 255, g = (k >> 8) & 255, b = k & 255;
    let dup = false;
    for (const c of colors) {
      if (Math.abs(c.r - r) <= PALETTE_DEDUP && Math.abs(c.g - g) <= PALETTE_DEDUP && Math.abs(c.b - b) <= PALETTE_DEDUP) {
        dup = true;
        break;
      }
    }
    if (dup) continue;
    colors.push({ r, g, b });
    if (colors.length >= PALETTE_MAX - 1) break;
  }
  let bgIndex = -1;
  if (bg) {
    let bestD = Infinity;
    colors.forEach((c, i) => {
      const d = distBg(c.r, c.g, c.b, bg);
      if (d < bestD) { bestD = d; bgIndex = i; }
    });
    if (bgIndex >= 0 && bestD <= BG_SNAP_DIST) {
      colors[bgIndex] = { r: KEY_R, g: KEY_G, b: KEY_B };
    } else {
      bgIndex = -1;
    }
  }
  if (bgIndex < 0) {
    colors.push({ r: KEY_R, g: KEY_G, b: KEY_B });
    bgIndex = colors.length - 1;
  }
  return { colors, bgIndex };
}

function snapToPalette(frame: Rgba, colors: RGB[], bgIndex: number): number {
  const { data } = frame;
  let changed = 0;
  for (let p = 0; p < frame.w * frame.h; p++) {
    const i = p * 4;
    if (isKey(data, i)) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    let best = -1, bestD = Infinity;
    for (let k = 0; k < colors.length; k++) {
      if (k === bgIndex) continue;
      const c = colors[k];
      const dr = c.r - r, dg = c.g - g, db = c.b - b;
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) { bestD = d; best = k; }
    }
    if (best < 0) continue;
    const c = colors[best];
    if (c.r !== r || c.g !== g || c.b !== b) changed++;
    data[i] = c.r; data[i + 1] = c.g; data[i + 2] = c.b; data[i + 3] = 255;
  }
  return changed;
}

function protectFrame(frame: Rgba): number {
  const { data } = frame;
  let n = 0;
  for (let p = 0; p < frame.w * frame.h; p++) {
    const i = p * 4;
    if (isKey(data, i)) continue;
    const dr = data[i] - KEY_R, dg = data[i + 1] - KEY_G, db = data[i + 2] - KEY_B;
    const dist = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db));
    if (dist > PROTECT_TOL) continue;
    const need = PROTECT_TOL + 8 - dist;
    data[i] = clamp255(data[i] + (dr > 0 ? need : -need));
    data[i + 1] = clamp255(data[i + 1] + (dg > 0 ? need : -need));
    data[i + 2] = clamp255(data[i + 2] + (db > 0 ? need : -need));
    n++;
  }
  return n;
}

// ------------------------------------------------------------- representation
type Rep =
  | { kind: "indexed"; depth: 1 | 2 | 4 | 8; palette: number[]; alphas: number[]; index: Map<number, number> }
  | { kind: "gray"; alpha: boolean }
  | { kind: "rgb" }
  | { kind: "rgba" };

function analyze(src: Rgba): { rep: Rep; opaque: boolean } {
  const { data, w, h } = src;
  const total = w * h;
  let opaque = true;
  let gray = true;
  let colors: Set<number> | null = new Set<number>();
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    const a = data[i + 3];
    let r = data[i], g = data[i + 1], b = data[i + 2];
    if (a === 0) { r = 0; g = 0; b = 0; }
    if (a !== 255) opaque = false;
    if (r !== g || g !== b) gray = false;
    if (colors) {
      colors.add(((r << 24) | (g << 16) | (b << 8) | a) >>> 0);
      if (colors.size > 256) colors = null;
    }
  }
  if (colors && colors.size <= 256) {
    const palette = [...colors];
    palette.sort((x, y) => (y & 255) - (x & 255));
    const index = new Map<number, number>();
    const alphas: number[] = [];
    palette.forEach((c, i) => { index.set(c, i); alphas.push(c & 255); });
    const n = palette.length;
    const depth: 1 | 2 | 4 | 8 = n <= 2 ? 1 : n <= 4 ? 2 : n <= 16 ? 4 : 8;
    return { rep: { kind: "indexed", depth, palette, alphas, index }, opaque };
  }
  if (gray) return { rep: { kind: "gray", alpha: !opaque }, opaque };
  if (opaque) return { rep: { kind: "rgb" }, opaque };
  return { rep: { kind: "rgba" }, opaque };
}

function pixelKey(data: Uint8Array, i: number): number {
  const a = data[i + 3];
  const r = a === 0 ? 0 : data[i];
  const g = a === 0 ? 0 : data[i + 1];
  const b = a === 0 ? 0 : data[i + 2];
  return ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
}

function packRows(src: Rgba, rep: Rep): { raw: Uint8Array; rowBytes: number; bpp: number } {
  const { data, w, h } = src;
  let rowBytes: number, bpp: number;
  if (rep.kind === "indexed") { rowBytes = Math.ceil(w * rep.depth / 8); bpp = 1; }
  else if (rep.kind === "gray") { rowBytes = rep.alpha ? w * 2 : w; bpp = rep.alpha ? 2 : 1; }
  else if (rep.kind === "rgb") { rowBytes = w * 3; bpp = 3; }
  else { rowBytes = w * 4; bpp = 4; }
  const raw = new Uint8Array(rowBytes * h);
  for (let y = 0; y < h; y++) {
    const rowOff = y * rowBytes;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (rep.kind === "indexed") {
        const idx = rep.index.get(pixelKey(data, i)) ?? 0;
        if (rep.depth === 8) {
          raw[rowOff + x] = idx;
        } else {
          const perByte = 8 / rep.depth;
          const bytePos = rowOff + Math.floor(x / perByte);
          const shift = 8 - rep.depth * ((x % perByte) + 1);
          raw[bytePos] |= (idx & ((1 << rep.depth) - 1)) << shift;
        }
      } else if (rep.kind === "gray") {
        if (rep.alpha) {
          raw[rowOff + x * 2] = data[i];
          raw[rowOff + x * 2 + 1] = data[i + 3];
        } else {
          raw[rowOff + x] = data[i];
        }
      } else if (rep.kind === "rgb") {
        raw[rowOff + x * 3] = data[i];
        raw[rowOff + x * 3 + 1] = data[i + 1];
        raw[rowOff + x * 3 + 2] = data[i + 2];
      } else {
        raw[rowOff + x * 4] = data[i];
        raw[rowOff + x * 4 + 1] = data[i + 1];
        raw[rowOff + x * 4 + 2] = data[i + 2];
        raw[rowOff + x * 4 + 3] = data[i + 3];
      }
    }
  }
  return { raw, rowBytes, bpp };
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
}

function filterRows(raw: Uint8Array, h: number, rowBytes: number, bpp: number): Uint8Array {
  const out = new Uint8Array(h * (rowBytes + 1));
  const cand = [
    new Uint8Array(rowBytes), new Uint8Array(rowBytes), new Uint8Array(rowBytes),
    new Uint8Array(rowBytes), new Uint8Array(rowBytes),
  ];
  const best = new Uint8Array(rowBytes);
  for (let y = 0; y < h; y++) {
    const rowOff = y * rowBytes;
    const prevOff = rowOff - rowBytes;
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
    for (let i = 0; i < rowBytes; i++) {
      const x = raw[rowOff + i];
      const a = i >= bpp ? raw[rowOff + i - bpp] : 0;
      const b = y > 0 ? raw[prevOff + i] : 0;
      const c = (y > 0 && i >= bpp) ? raw[prevOff + i - bpp] : 0;
      const v0 = x;
      const v1 = (x - a) & 255;
      const v2 = (x - b) & 255;
      const v3 = (x - ((a + b) >> 1)) & 255;
      const v4 = (x - paeth(a, b, c)) & 255;
      cand[0][i] = v0; cand[1][i] = v1; cand[2][i] = v2; cand[3][i] = v3; cand[4][i] = v4;
      s0 += v0 < 128 ? v0 : 256 - v0;
      s1 += v1 < 128 ? v1 : 256 - v1;
      s2 += v2 < 128 ? v2 : 256 - v2;
      s3 += v3 < 128 ? v3 : 256 - v3;
      s4 += v4 < 128 ? v4 : 256 - v4;
    }
    let type = 0, score = s0;
    if (s1 < score) { type = 1; score = s1; }
    if (s2 < score) { type = 2; score = s2; }
    if (s3 < score) { type = 3; score = s3; }
    if (s4 < score) { type = 4; }
    best.set(cand[type]);
    const o = y * (rowBytes + 1);
    out[o] = type;
    out.set(best, o + 1);
  }
  return out;
}

async function encodePng(src: Rgba, rep: Rep): Promise<Uint8Array> {
  const { w, h } = src;
  const { raw, rowBytes, bpp } = packRows(src, rep);
  const filtered = filterRows(raw, h, rowBytes, bpp);
  const idat = await zlibDeflate(filtered);
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  if (rep.kind === "indexed") { ihdr[8] = rep.depth; ihdr[9] = 3; }
  else if (rep.kind === "gray") { ihdr[8] = 8; ihdr[9] = rep.alpha ? 4 : 0; }
  else if (rep.kind === "rgb") { ihdr[8] = 8; ihdr[9] = 2; }
  else { ihdr[8] = 8; ihdr[9] = 6; }
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const parts: Uint8Array[] = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
  ];
  if (rep.kind === "indexed") {
    const plte = new Uint8Array(rep.palette.length * 3);
    rep.palette.forEach((c, i) => {
      plte[i * 3] = (c >>> 24) & 255;
      plte[i * 3 + 1] = (c >>> 16) & 255;
      plte[i * 3 + 2] = (c >>> 8) & 255;
    });
    parts.push(chunk("PLTE", plte));
    let lastAlpha = -1;
    rep.alphas.forEach((a, i) => { if (a !== 255) lastAlpha = i; });
    if (lastAlpha >= 0) parts.push(chunk("tRNS", Uint8Array.from(rep.alphas.slice(0, lastAlpha + 1))));
  }
  parts.push(chunk("IDAT", idat));
  parts.push(chunk("IEND", new Uint8Array(0)));
  let size = 0;
  for (const p of parts) size += p.length;
  const out = new Uint8Array(size);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

function formatLabel(rep: Rep): string {
  if (rep.kind === "indexed") return `indexed ${rep.depth}-bit (${rep.palette.length} colors)`;
  if (rep.kind === "gray") return rep.alpha ? "grayscale + alpha" : "grayscale";
  if (rep.kind === "rgb") return "RGB (alpha dropped — fully opaque)";
  return "RGBA";
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

// ============================================================================
// PUBLIC API
// ============================================================================
export async function optimizePortraitPng(
  bytes: Uint8Array,
  opts?: { keyBackground?: boolean; bake?: boolean },
): Promise<OptimizeResult | null> {
  let img: Image;
  try {
    img = await Image.decode(bytes);
  } catch {
    return null;
  }
  const w = img.width, h = img.height;
  if (!w || !h || w * h > MAX_PIXELS) return null;
  const isAtlas = w === ATLAS_W && h === ATLAS_H;
  const doBake = !isAtlas && opts?.bake !== false;
  try {
    const src = readRgba(img);
    if (doBake) {
      const wantKey = opts?.keyBackground !== false;
      const det = wantKey ? detectBackground(src) : { bg: null, seedTol: 0, bgTol: 0, spread: 0 };
      const { mask, strict } = buildMask(src, det.bg, det.seedTol, det.bgTol);
      let keyedPixels = 0;
      for (let p = 0; p < mask.length; p++) if (mask[p]) keyedPixels++;
      const { lay, mattePixels } = matte(src, mask, det.bg);
      const watermarkPixels = dropCornerIslands(lay);
      const { crop, mode } = chooseCrop(lay, inkBox(lay));
      const frame = bakeFrame(lay, crop);
      const bottomTrimRows = anchorFrameBottom(frame);
      const { colors, bgIndex } = buildPalette(src, det.bg);
      const snappedPixels = snapToPalette(frame, colors, bgIndex);
      const protectedPixels = protectFrame(frame);
      const { rep } = analyze(frame);
      const encoded = await encodePng(frame, rep);
      if (sameBytes(encoded, bytes)) return null;
      return {
        bytes: encoded,
        width: FRAME_W,
        height: FRAME_H,
        beforeBytes: bytes.length,
        afterBytes: encoded.length,
        format: formatLabel(rep),
        paletteSize: rep.kind === "indexed" ? rep.palette.length : null,
        keyedPixels,
        protectedPixels,
        background: det.bg,
        pixelsChanged: true,
        baked: true,
        sourceWidth: w,
        sourceHeight: h,
        mattePixels,
        snappedPixels,
        framing: mode,
        watermarkPixels,
        strictRetry: strict,
        bottomTrimRows,
      };
    }
    const { rep } = analyze(src);
    const encoded = await encodePng(src, rep);
    if (encoded.length >= bytes.length) return null;
    return {
      bytes: encoded,
      width: w,
      height: h,
      beforeBytes: bytes.length,
      afterBytes: encoded.length,
      format: formatLabel(rep),
      paletteSize: rep.kind === "indexed" ? rep.palette.length : null,
      keyedPixels: 0,
      protectedPixels: 0,
      background: null,
      pixelsChanged: false,
      baked: false,
      sourceWidth: w,
      sourceHeight: h,
      mattePixels: 0,
      snappedPixels: 0,
      framing: "none",
      watermarkPixels: 0,
      strictRetry: false,
      bottomTrimRows: 0,
    };
  } catch (err) {
    console.warn("[portrait-optimize] failed, keeping original bytes:", err);
    return null;
  }
}

export function optimizeNote(r: OptimizeResult): string {
  const kb = (n: number) => n >= 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(2)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;
  const delta = r.beforeBytes > 0 ? Math.round((1 - r.afterBytes / r.beforeBytes) * 100) : 0;
  const size = `${kb(r.beforeBytes)} → ${kb(r.afterBytes)}${delta > 0 ? ` (−${delta}%)` : ""}`;
  if (r.baked) {
    const key = r.background
      ? ` Background rgb(${r.background.r},${r.background.g},${r.background.b}) keyed to #80A080.`
      : "";
    const matte = r.mattePixels > 0 ? ` ${r.mattePixels.toLocaleString("en-US")} edge px decontaminated.` : "";
    const snap = r.snappedPixels > 0 ? ` ${r.snappedPixels.toLocaleString("en-US")} px snapped to the source palette.` : "";
    const wm = r.watermarkPixels > 0 ? ` ${r.watermarkPixels.toLocaleString("en-US")} watermark px removed.` : "";
    const trim = r.bottomTrimRows > 0
      ? ` Trimmed ${r.bottomTrimRows} empty bottom row(s) — the bust sits flush on the frame's bottom edge.`
      : "";
    const strict = r.strictRetry ? " Strict keying fallback was used to protect the character." : "";
    const framing = r.framing === "grid" ? "6:5 top-anchored crop" : "ink-bbox fit";
    return `Game frame baked: ${r.sourceWidth}×${r.sourceHeight} → ${r.width}×${r.height} ` +
      `(${framing}, bottom-center, area-average, hard alpha cut). ${size}, ${r.format}.` +
      `${key}${matte}${snap}${wm}${trim}${strict} ` +
      `Full-resolution upload kept in assets/portraits/originals/.`;
  }
  // 🆕 Атлас lossless as-is — отдельный оригинал не хранится (он избыточен).
  const kept = r.width === ATLAS_W && r.height === ATLAS_H
    ? "Atlas pixels are untouched — the library file itself is the original; no separate backup is kept."
    : "Untouched upload kept in assets/portraits/originals/.";
  return `Weight optimized losslessly: ${size}, ${r.format}. ` +
    `Size ${r.width}×${r.height} preserved — no resizing, no quality loss. ` +
    kept;
}

/**
 * 🆕 Сохраняет нетронутый аплоад ТОЛЬКО для статиков (≠128×112).
 * Атлас проходит lossless as-is — отдельный оригинал ему не нужен; заодно
 * снимаем legacy-оригинал (в т.ч. устаревший статик, если картинку заменили
 * атласом), чтобы Save без новой картинки не воскресил старый арт.
 */
export async function saveOriginalPortrait(name: string, bytes: Uint8Array, overwrite = true): Promise<void> {
  try {
    if (isAtlasBytes(bytes)) {
      await removeOriginalPortrait(name);
      return;
    }
    await ensureDir(ORIGINALS_DIR);
    const path = join(ORIGINALS_DIR, `${name}.png`);
    if (!overwrite) {
      try { await Deno.stat(path); return; } catch { /* нет — пишем */ }
    }
    await Deno.writeFile(path, bytes);
  } catch (err) {
    console.warn(`[portrait-optimize] could not back up original "${name}":`, err);
  }
}

/** 🆕 Удаляет оригинал (если есть). Возвращает true, если файл был удалён. */
export async function removeOriginalPortrait(name: string): Promise<boolean> {
  try {
    await Deno.remove(join(ORIGINALS_DIR, `${name}.png`));
    return true;
  } catch {
    return false;
  }
}

export async function readOriginalPortrait(name: string): Promise<Uint8Array | null> {
  try {
    return await Deno.readFile(join(ORIGINALS_DIR, `${name}.png`));
  } catch {
    return null;
  }
}

// ============================================================================
// CLI
// ============================================================================
if (import.meta.main) {
  const args = Deno.args.filter((a) => !a.startsWith("--"));
  const noKey = Deno.args.includes("--no-key");
  const noBake = Deno.args.includes("--no-bake");
  const { allPortraitOptions } = await import("./all-portrait-options.ts");
  try {
    const { applyPortraitLibraryOverlay } = await import("./portrait-library-store.ts");
    applyPortraitLibraryOverlay();
  } catch { /* работаем по TS-источнику */ }
  const { syncPortraitToProjects } = await import("./sync-portrait-to-projects.ts");
  const { invalidatePortraitImageCache } = await import("./library-portrait-image.ts");
  const names: string[] = [];
  if (args[0]) {
    names.push(args[0].replace(/\.png$/i, ""));
  } else {
    for await (const e of Deno.readDir(PORTRAITS_DIR)) {
      if (e.isFile && e.name.toLowerCase().endsWith(".png")) names.push(e.name.replace(/\.png$/i, ""));
    }
    names.sort();
  }
  let optimized = 0, skipped = 0, failed = 0, restored = 0, baked = 0, strict = 0, wm = 0, trimmed = 0;
  let savedBytes = 0;
  for (const name of names) {
    const path = join(PORTRAITS_DIR, `${name}.png`);
    let current: Uint8Array;
    try { current = await Deno.readFile(path); } catch { failed++; continue; }
    const original = await readOriginalPortrait(name);
    // 🆕 Атлас = lossless as-is: оригинал не нужен и не используется. Legacy-оригинал
    // атласа (или устаревший статик под тем же именем) снимаем, чтобы он не воскрес.
    const currentIsAtlas = isAtlasBytes(current);
    if (currentIsAtlas && original) {
      await removeOriginalPortrait(name);
      console.log(`[portrait-optimize] ${name}: dropped redundant original (atlas is lossless as-is)`);
    }
    const useOriginal = !currentIsAtlas && !!original;
    const source = useOriginal ? original! : current;
    if (useOriginal) restored++;
    const res = await optimizePortraitPng(source, { keyBackground: !noKey, bake: !noBake });
    if (!res) {
      if (useOriginal && !sameBytes(original!, current) && noBake) {
        await Deno.writeFile(path, original!);
        invalidatePortraitImageCache(name);
        const meta = allPortraitOptions.find((m) => m.originalName === name);
        await syncPortraitToProjects(name, meta ?? null, { force: true });
        console.log(`[portrait-optimize] ${name}: restored original (already optimal)`);
        optimized++;
      } else {
        skipped++;
      }
      continue;
    }
    // guard внутри: атлас → skip/remove, статик → пишем только если оригинала нет
    await saveOriginalPortrait(name, source, false);
    await Deno.writeFile(path, res.bytes);
    invalidatePortraitImageCache(name);
    const meta = allPortraitOptions.find((m) => m.originalName === name);
    const syncMeta = meta && res.width !== ATLAS_W
      ? { ...meta, staticPortrait: true, blinkingOffset: [0, 0] as [number, number], smilingOffset: [0, 0] as [number, number] }
      : meta ?? null;
    const synced = await syncPortraitToProjects(name, syncMeta, { force: true });
    savedBytes += Math.max(0, res.beforeBytes - res.afterBytes);
    optimized++;
    if (res.baked) baked++;
    if (res.strictRetry) strict++;
    if (res.bottomTrimRows > 0) trimmed++;
    wm += res.watermarkPixels;
    console.log(
      `[portrait-optimize] ${name}: ` +
      (res.baked
        ? `${res.sourceWidth}×${res.sourceHeight} → ${res.width}×${res.height} frame (${res.framing}), `
        : `${res.width}×${res.height} `) +
      `${res.format}, ${(res.beforeBytes / 1024).toFixed(0)} KB → ${(res.afterBytes / 1024).toFixed(0)} KB` +
      (res.background ? `, bg rgb(${res.background.r},${res.background.g},${res.background.b})` : "") +
      (res.keyedPixels ? `, keyed ${res.keyedPixels} px` : "") +
      (res.mattePixels ? `, decontaminated ${res.mattePixels} px` : "") +
      (res.snappedPixels ? `, snapped ${res.snappedPixels} px` : "") +
      (res.watermarkPixels ? `, watermark ${res.watermarkPixels} px` : "") +
      (res.bottomTrimRows ? `, bottom-trim ${res.bottomTrimRows} row(s)` : "") +
      (res.strictRetry ? ", STRICT" : "") +
      (synced.length ? ` (refreshed in ${synced.length} project(s))` : ""),
    );
  }
  console.log(
    `[portrait-optimize] done: ${optimized} processed (${baked} baked to ${FRAME_W}×${FRAME_H}, ` +
    `${trimmed} bottom-trimmed, ${restored} from originals, ${strict} strict-keying fallback(s), ` +
    `${wm} watermark px removed), ${skipped} already optimal, ${failed} unreadable, ` +
    `${(savedBytes / 1024 / 1024).toFixed(2)} MB saved`,
  );
}