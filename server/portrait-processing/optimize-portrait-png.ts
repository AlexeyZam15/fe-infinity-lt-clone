// ============================================================================
// LOSSLESS-оптимизация PNG портрета. РАЗМЕР НЕ МЕНЯЕТСЯ НИКОГДА.
//
// Зачем: 96×80 = 7680 пикселей. Уменьшать до них детализированный арт —
// необратимая потеря качества, которую не лечит ни один алгоритм ресайза.
// Поэтому картинка остаётся как есть, а вес снимается форматами и энтропией:
//
//   1. анализ: сколько уникальных цветов, есть ли альфа, серый ли арт;
//   2. минимальное представление:
//        ≤2 цвета   → indexed 1 бит
//        ≤4         → indexed 2 бита
//        ≤16        → indexed 4 бита
//        ≤256       → indexed 8 бита   (пиксель-арт почти всегда здесь)
//        серый      → gray / gray+alpha
//        без альфы  → RGB (3 байта вместо 4)
//        иначе      → RGBA
//      полностью прозрачные пиксели нормализуются в (0,0,0,0) — это резко
//      сокращает палитру у артов с прозрачным фоном;
//   3. адаптивная фильтрация строк (None/Sub/Up/Average/Paeth, эвристика libpng);
//   4. zlib через нативный CompressionStream("deflate");
//   5. сборка PNG вручную (IHDR/PLTE/tRNS/IDAT/IEND + CRC32) — заодно
//      отбрасываются iCCP/gAMA/tEXt/eXIf и прочий балласт.
//
// Единственная правка пикселей — фон в точный COLORKEY #80A080 (иначе в игре
// остаётся шалфейный прямоугольник). Делается В ПОЛНОМ разрешении, поэтому
// края остаются чёткими, а не размываются ресайзом.
//
// 🆕 COLOR-KEY SAFETY (фикс «дыр в теле»): допуск flood-fill снижен до 6…14
// (прежние 24…60 протекали сквозь лаймовые хайлайты кожи и оливковую одежду,
// лежащие рядом с шалфейным фоном, и выедали куски персонажа). Кайма = 1 проход
// с tol 26. После заливки каждый НЕ-фоновый пиксель в пределах ±PROTECT_TOL от
// точного KEY сдвигается от него, чтобы ни exact-colorkey, ни flood движка не
// сделали в персонаже прозрачную дыру.
//
// Если результат не меньше исходника и пиксели не менялись — возвращаем null
// (файл не переписываем). Оригинал аплоада хранится в assets/portraits/originals/.
//
// CLI (чинит всю библиотеку, восстанавливая полное разрешение из originals):
//   deno run --allow-all portrait-processing/optimize-portrait-png.ts
//   deno run --allow-all portrait-processing/optimize-portrait-png.ts Krivach
//   deno run --allow-all portrait-processing/optimize-portrait-png.ts --no-key
// ============================================================================
import { Image } from "imagescript";
import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";

export const ATLAS_W = 128;
export const ATLAS_H = 112;

const KEY_R = 128, KEY_G = 160, KEY_B = 128;
// 🆕 Кайма добирает только настоящий антиалиасинг-ореол, а не тона персонажа.
const HALO_TOL = 26;
// 🆕 Не-фоновые пиксель ближе этого к KEY сдвигаются от него (защита от дыр).
const PROTECT_TOL = 20;
const MAX_PIXELS = 20_000_000; // выше — не трогаем, чтобы не съесть память

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const ORIGINALS_DIR = join(PORTRAITS_DIR, "originals");

interface Rgba { data: Uint8Array; w: number; h: number }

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
  background: { r: number; g: number; b: number } | null;
  pixelsChanged: boolean;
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
  const body = new Response(data).body;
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

// ------------------------------------------------------- background keying
function near(r: number, g: number, b: number, bg: { r: number; g: number; b: number }, tol: number): boolean {
  return Math.abs(r - bg.r) <= tol && Math.abs(g - bg.g) <= tol && Math.abs(b - bg.b) <= tol;
}

/** Цвет фона + разброс по краям (AI-фон часто с лёгким градиентом). */
function detectBackground(src: Rgba): { bg: { r: number; g: number; b: number } | null; tol: number } {
  const { data, w, h } = src;
  const pts: Array<[number, number]> = [];
  const stepX = Math.max(1, Math.floor(w / 24));
  const stepY = Math.max(1, Math.floor(h / 24));
  for (let x = 0; x < w; x += stepX) { pts.push([x, 0]); pts.push([x, h - 1]); }
  for (let y = 0; y < h; y += stepY) { pts.push([0, y]); pts.push([w - 1, y]); }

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
  if (transparent * 2 >= pts.length) return { bg: null, tol: 0 };

  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const v of buckets.values()) if (!best || v.n > best.n) best = v;
  if (!best) return { bg: null, tol: 0 };
  const bg = {
    r: Math.round(best.r / best.n),
    g: Math.round(best.g / best.n),
    b: Math.round(best.b / best.n),
  };

  let spread = 0;
  for (const [x, y] of pts) {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 128) continue;
    if (!near(data[i], data[i + 1], data[i + 2], bg, 90)) continue;
    spread = Math.max(spread, Math.abs(data[i] - bg.r), Math.abs(data[i + 1] - bg.g), Math.abs(data[i + 2] - bg.b));
  }
  // 🆕 Узкий допуск: фон плоский, а тона персонажа (лайм/олива) должны остаться
  // за пределами flood. Прежние 24…60 протекали сквозь них → дыры в теле.
  const tol = Math.max(6, Math.min(14, Math.round(spread + 4)));
  return { bg, tol };
}

/**
 * Фон → точный COLORKEY. Заливка ТОЛЬКО связной с краем области, поэтому
 * зелёная кожа орка внутри персонажа не исчезает. Кайма (1 проход, узкий tol)
 * добирает ореол от антиалиасинга. Затем — защита персонажа: не-фоновые
 * пиксели около KEY сдвигаются от него.
 */
function keyBackground(img: Rgba, bg: { r: number; g: number; b: number }, tol: number): { keyed: number; protected: number } {
  const { data, w, h } = img;
  const total = w * h;
  const keyed = new Uint8Array(total);
  const stack = new Int32Array(total);
  let top = 0;

  const push = (p: number) => {
    if (keyed[p]) return;
    const i = p * 4;
    if (data[i + 3] >= 128 && !near(data[i], data[i + 1], data[i + 2], bg, tol)) return;
    keyed[p] = 1;
    stack[top++] = p;
  };

  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }

  while (top > 0) {
    const p = stack[--top];
    const x = p % w, y = (p - x) / w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w);
    if (y < h - 1) push(p + w);
  }

  // 🆕 Один проход каймы с узким допуском — только настоящий ореол.
  const extra: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (keyed[p]) continue;
      const touching = (x > 0 && keyed[p - 1]) || (x < w - 1 && keyed[p + 1]) ||
        (y > 0 && keyed[p - w]) || (y < h - 1 && keyed[p + w]);
      if (!touching) continue;
      const i = p * 4;
      if (data[i + 3] < 128 || near(data[i], data[i + 1], data[i + 2], bg, HALO_TOL)) extra.push(p);
    }
  }
  for (const p of extra) keyed[p] = 1;

  let count = 0;
  for (let p = 0; p < total; p++) {
    if (!keyed[p]) continue;
    const i = p * 4;
    if (data[i] === KEY_R && data[i + 1] === KEY_G && data[i + 2] === KEY_B && data[i + 3] === 255) continue;
    data[i] = KEY_R; data[i + 1] = KEY_G; data[i + 2] = KEY_B; data[i + 3] = 255;
    count++;
  }

  // 🆕 Защита персонажа: любой не-фоновый пиксель, лежащий близко к точному
  // KEY, сдвигается ОТ него (≥ PROTECT_TOL+8). Иначе exact-colorkey движка или
  // его flood сделали бы в этом месте прозрачную дыру.
  let protectedCount = 0;
  for (let p = 0; p < total; p++) {
    if (keyed[p]) continue;
    const i = p * 4;
    if (data[i + 3] < 128) continue;
    const dr = data[i] - KEY_R, dg = data[i + 1] - KEY_G, db = data[i + 2] - KEY_B;
    const dist = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db));
    if (dist > PROTECT_TOL) continue;
    const need = PROTECT_TOL + 8 - dist;
    data[i] = clamp255(data[i] + (dr > 0 ? need : -need));
    data[i + 1] = clamp255(data[i + 1] + (dg > 0 ? need : -need));
    data[i + 2] = clamp255(data[i + 2] + (db > 0 ? need : -need));
    protectedCount++;
  }

  return { keyed: count, protected: protectedCount };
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
    if (a === 0) { r = 0; g = 0; b = 0; } // прозрачный = один цвет, а не тысячи
    if (a !== 255) opaque = false;
    if (r !== g || g !== b) gray = false;
    if (colors) {
      colors.add(((r << 24) | (g << 16) | (b << 8) | a) >>> 0);
      if (colors.size > 256) { colors = null; }
    }
  }

  if (colors && colors.size <= 256) {
    const palette = [...colors];
    // непрозрачные вперёд — tRNS получается короче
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
  if (rep.kind === "indexed") {
    rowBytes = Math.ceil(w * rep.depth / 8);
    bpp = 1;
  } else if (rep.kind === "gray") {
    rowBytes = rep.alpha ? w * 2 : w;
    bpp = rep.alpha ? 2 : 1;
  } else if (rep.kind === "rgb") {
    rowBytes = w * 3;
    bpp = 3;
  } else {
    rowBytes = w * 4;
    bpp = 4;
  }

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

/** Адаптивная фильтрация: на каждую строку выбирается лучший из 5 фильтров. */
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
/**
 * Сжимает PNG БЕЗ изменения размеров. null = трогать нечего (уже оптимально,
 * атлас без правок, не декодируется, или слишком большой).
 */
export async function optimizePortraitPng(
  bytes: Uint8Array,
  opts?: { keyBackground?: boolean },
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
  const wantKey = opts?.keyBackground !== false && !isAtlas;

  try {
    const src = readRgba(img);
    const before = new Uint8Array(src.data); // копия для сравнения пикселей

    let keyedPixels = 0;
    let protectedPixels = 0;
    let background: { r: number; g: number; b: number } | null = null;
    if (wantKey) {
      const det = detectBackground(src);
      const bg = det.bg ?? { r: KEY_R, g: KEY_G, b: KEY_B };
      background = det.bg;
      const kr = keyBackground(src, bg, det.bg ? det.tol : 8);
      keyedPixels = kr.keyed;
      protectedPixels = kr.protected;
    }
    const pixelsChanged = keyedPixels > 0 || protectedPixels > 0;

    const { rep } = analyze(src);
    const encoded = await encodePng(src, rep);

    if (!pixelsChanged && encoded.length >= bytes.length) return null;
    if (pixelsChanged && sameBytes(before, src.data) && encoded.length >= bytes.length) return null;

    return {
      bytes: encoded,
      width: w,
      height: h,
      beforeBytes: bytes.length,
      afterBytes: encoded.length,
      format: formatLabel(rep),
      paletteSize: rep.kind === "indexed" ? rep.palette.length : null,
      keyedPixels,
      protectedPixels,
      background,
      pixelsChanged,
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
  const delta = r.beforeBytes > 0
    ? Math.round((1 - r.afterBytes / r.beforeBytes) * 100)
    : 0;
  const size = `${kb(r.beforeBytes)} → ${kb(r.afterBytes)}${delta > 0 ? ` (−${delta}%)` : ""}`;
  const key = r.keyedPixels > 0
    ? ` Background ${r.background ? `rgb(${r.background.r},${r.background.g},${r.background.b})` : "alpha"} keyed to #80A080 (${r.keyedPixels.toLocaleString("en-US")} px).`
    : "";
  const prot = r.protectedPixels > 0
    ? ` ${r.protectedPixels.toLocaleString("en-US")} character pixel(s) nudged away from the key color (no transparent holes).`
    : "";
  return `Weight optimized losslessly: ${size}, ${r.format}. Size ${r.width}×${r.height} preserved — no resizing, no quality loss.${key}${prot} Untouched upload kept in assets/portraits/originals/.`;
}

/** Сохраняет нетронутый аплоад (для восстановления/повторной оптимизации). */
export async function saveOriginalPortrait(name: string, bytes: Uint8Array, overwrite = true): Promise<void> {
  try {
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

/** Возвращает нетронутый аплоад, если он есть. */
export async function readOriginalPortrait(name: string): Promise<Uint8Array | null> {
  try {
    return await Deno.readFile(join(ORIGINALS_DIR, `${name}.png`));
  } catch {
    return null;
  }
}

// ============================================================================
// CLI: привести всю библиотеку в порядок. Если в originals/ лежит аплоад —
// берём ЕГО (это отменяет прежний destructive-ресайз в 96×80) и сжимаем lossless.
// ============================================================================
if (import.meta.main) {
  const args = Deno.args.filter((a) => !a.startsWith("--"));
  const noKey = Deno.args.includes("--no-key");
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

  let optimized = 0, skipped = 0, failed = 0, restored = 0;
  let savedBytes = 0;
  for (const name of names) {
    const path = join(PORTRAITS_DIR, `${name}.png`);
    let current: Uint8Array;
    try { current = await Deno.readFile(path); } catch { failed++; continue; }

    const original = await readOriginalPortrait(name);
    const source = original ?? current;
    if (original) restored++;

    const res = await optimizePortraitPng(source, { keyBackground: !noKey });
    if (!res) {
      // нечего оптимизировать, но восстановить полное разрешение всё равно надо
      if (original && !sameBytes(original, current)) {
        await Deno.writeFile(path, original);
        invalidatePortraitImageCache(name);
        const meta = allPortraitOptions.find((m) => m.originalName === name);
        await syncPortraitToProjects(name, meta ?? null, { force: true });
        console.log(`[portrait-optimize] ${name}: restored full-resolution original (already optimal)`);
        optimized++;
      } else {
        skipped++;
      }
      continue;
    }

    if (!original) await saveOriginalPortrait(name, source, false);
    await Deno.writeFile(path, res.bytes);
    invalidatePortraitImageCache(name);

    const meta = allPortraitOptions.find((m) => m.originalName === name);
    const syncMeta = meta && res.width !== ATLAS_W
      ? { ...meta, staticPortrait: true, blinkingOffset: [0, 0] as [number, number], smilingOffset: [0, 0] as [number, number] }
      : meta ?? null;
    const synced = await syncPortraitToProjects(name, syncMeta, { force: true });

    savedBytes += Math.max(0, res.beforeBytes - res.afterBytes);
    optimized++;
    console.log(
      `[portrait-optimize] ${name}: ${res.width}×${res.height} ${res.format}, ` +
      `${(res.beforeBytes / 1024).toFixed(0)} KB → ${(res.afterBytes / 1024).toFixed(0)} KB` +
      (res.keyedPixels ? `, bg keyed ${res.keyedPixels} px` : "") +
      (res.protectedPixels ? `, protected ${res.protectedPixels} px` : "") +
      (synced.length ? ` (refreshed in ${synced.length} project(s))` : ""),
    );
  }

  console.log(
    `[portrait-optimize] done: ${optimized} processed (${restored} from originals), ` +
    `${skipped} already optimal, ${failed} unreadable, ` +
    `${(savedBytes / 1024 / 1024).toFixed(2)} MB saved`,
  );
}