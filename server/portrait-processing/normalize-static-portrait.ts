// ============================================================================
// Нормализация СТАТИЧНОГО портрета в игровой кадр 96×80.
//
// Проблема, которую это решает:
//   • AI-фон лишь приблизительно #80A080 → set_colorkey не срабатывает и в игре
//     остаётся шалфейный прямоугольник;
//   • nearest-даунскейл 1024→80 (коэффициент 12.8×) выбрасывает 92% пикселей →
//     рваный, «всратый» арт;
//   • редактор режет (0,0,96,80) из сырого 1024² и показывает чистый фон.
//
// Пайплайн:
//   1. определить цвет фона по углам/краям (или alpha-фон);
//   2. найти ink-bbox (непустые пиксели) и обрезать пустые поля;
//   3. уменьшить BOX-фильтром (усреднение площадей, alpha-взвешенно) до 96×80
//      с сохранением пропорций — только вниз, без апскейла;
//   4. положить низ-центр на канву 96×80 цвета COLORKEY;
//   5. flood-fill ОТ КРАЕВ: фон → точный #80A080 (внутренняя зелёная кожа не
//      задевается — заливается только связная с краем область);
//   6. два прохода по кайме с более широким допуском — убирает ореол.
//
// Атласы 128×112 НЕ трогаются. Идемпотентно: повторный прогон ничего не меняет.
// Оригинал сохраняется в assets/portraits/originals/<name>.png.
//
//Bulk-фикс уже добавленных портретов:
//   deno run --allow-all portrait-processing/normalize-static-portrait.ts
// ============================================================================
import { Image } from "imagescript";
import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";

export const MAIN_W = 96;
export const MAIN_H = 80;
export const ATLAS_W = 128;
export const ATLAS_H = 112;

const KEY_R = 128, KEY_G = 160, KEY_B = 128;
const KEY_COLOR = (((KEY_R << 24) | (KEY_G << 16) | (KEY_B << 8)) | 255) >>> 0;
const BG_TOL = 30;    // допуск фона при flood-fill
const HALO_TOL = 62;  // допуск каймы (ореол после усреднения)
const HALO_PASSES = 2;

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const ORIGINALS_DIR = join(PORTRAITS_DIR, "originals");

export interface NormalizeResult {
  bytes: Uint8Array;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  inkWidth: number;
  inkHeight: number;
  scaled: boolean;
  background: { r: number; g: number; b: number } | null;
}

interface Rgba { data: Uint8Array; w: number; h: number }

function near(r: number, g: number, b: number, bg: { r: number; g: number; b: number }, tol: number): boolean {
  return Math.abs(r - bg.r) <= tol && Math.abs(g - bg.g) <= tol && Math.abs(b - bg.b) <= tol;
}

/** Быстрый доступ к сырому.bitmap, с безопасным фоллбэком на getPixelAt. */
function readRgba(img: Image): Rgba {
  const w = img.width, h = img.height;
  // deno-lint-ignore no-explicit-any
  const bm = (img as any).bitmap;
  if (bm instanceof Uint8Array && bm.length === w * h * 4) {
    return { data: bm, w, h };
  }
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

/** Цвет фона: углы + середины краёв, группировка шума по корзинам. */
function detectBackground(src: Rgba): { r: number; g: number; b: number } | null {
  const { data, w, h } = src;
  const pts: Array<[number, number]> = [
    [0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1],
    [w >> 1, 0], [w >> 1, h - 1], [0, h >> 1], [w - 1, h >> 1],
  ];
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
  if (transparent * 2 >= pts.length) return null; // фон прозрачный
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const v of buckets.values()) if (!best || v.n > best.n) best = v;
  if (!best) return null;
  return { r: Math.round(best.r / best.n), g: Math.round(best.g / best.n), b: Math.round(best.b / best.n) };
}

/** Bounding box непустых пикселей. */
function inkBounds(src: Rgba, bg: { r: number; g: number; b: number } | null) {
  const { data, w, h } = src;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 128) continue;
      if (bg && near(data[i], data[i + 1], data[i + 2], bg, BG_TOL)) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * BOX-фильтр: каждый пиксель результата = среднее по своей площади источника.
 * Alpha-взвешенно, чтобы прозрачность не тянула цвет в чёрный.
 * Никакого мыла (в отличие от bilinear) и никакой рванины (в отличие от nearest).
 */
function boxResize(src: Rgba, sx: number, sy: number, cw: number, ch: number, dw: number, dh: number): Rgba {
  const out = new Uint8Array(dw * dh * 4);
  const { data, w } = src;
  for (let dy = 0; dy < dh; dy++) {
    const y0 = sy + Math.floor(dy * ch / dh);
    const y1 = sy + Math.max(Math.floor((dy + 1) * ch / dh), Math.floor(dy * ch / dh) + 1);
    for (let dx = 0; dx < dw; dx++) {
      const x0 = sx + Math.floor(dx * cw / dw);
      const x1 = sx + Math.max(Math.floor((dx + 1) * cw / dw), Math.floor(dx * cw / dw) + 1);
      let sr = 0, sg = 0, sb = 0, sa = 0, n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4;
          const a = data[i + 3];
          sr += data[i] * a; sg += data[i + 1] * a; sb += data[i + 2] * a;
          sa += a; n++;
        }
      }
      const o = (dy * dw + dx) * 4;
      const alpha = n ? sa / n : 0;
      out[o] = sa > 0 ? Math.round(sr / sa) : KEY_R;
      out[o + 1] = sa > 0 ? Math.round(sg / sa) : KEY_G;
      out[o + 2] = sa > 0 ? Math.round(sb / sa) : KEY_B;
      out[o + 3] = Math.round(alpha);
    }
  }
  return { data: out, w: dw, h: dh };
}

/** Канва 96×80 цвета COLORKEY + низ-центр. */
function compose(fitted: Rgba): Rgba {
  const data = new Uint8Array(MAIN_W * MAIN_H * 4);
  for (let i = 0; i < MAIN_W * MAIN_H; i++) {
    const o = i * 4;
    data[o] = KEY_R; data[o + 1] = KEY_G; data[o + 2] = KEY_B; data[o + 3] = 255;
  }
  const ox = Math.floor((MAIN_W - fitted.w) / 2);
  const oy = MAIN_H - fitted.h;
  for (let y = 0; y < fitted.h; y++) {
    for (let x = 0; x < fitted.w; x++) {
      const s = (y * fitted.w + x) * 4;
      const a = fitted.data[s + 3];
      if (a === 0) continue;
      const d = ((y + oy) * MAIN_W + (x + ox)) * 4;
      if (a === 255) {
        data[d] = fitted.data[s]; data[d + 1] = fitted.data[s + 1]; data[d + 2] = fitted.data[s + 2];
      } else {
        const k = a / 255;
        data[d] = Math.round(fitted.data[s] * k + data[d] * (1 - k));
        data[d + 1] = Math.round(fitted.data[s + 1] * k + data[d + 1] * (1 - k));
        data[d + 2] = Math.round(fitted.data[s + 2] * k + data[d + 2] * (1 - k));
      }
      data[d + 3] = 255;
    }
  }
  return { data, w: MAIN_W, h: MAIN_H };
}

/**
 * Фон → точный COLORKEY. Заливка ТОЛЬКО связной с краем области:
 * зелёная кожа орка внутри персонажа не задевается, даже если совпала по цвету.
 */
function keyBackground(img: Rgba, bg: { r: number; g: number; b: number }): void {
  const { data, w, h } = img;
  const keyed = new Uint8Array(w * h);
  const queue: number[] = [];
  const push = (x: number, y: number) => {
    const p = y * w + x;
    if (keyed[p]) return;
    const i = p * 4;
    if (!near(data[i], data[i + 1], data[i + 2], bg, BG_TOL)) return;
    keyed[p] = 1;
    queue.push(p);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }

  while (queue.length) {
    const p = queue.pop()!;
    const x = p % w, y = (p - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }

  // Кайма: усреднение оставило промежуточные оттенки вокруг лица — добираем их.
  for (let pass = 0; pass < HALO_PASSES; pass++) {
    const extra: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (keyed[p]) continue;
        const touching = (x > 0 && keyed[p - 1]) || (x < w - 1 && keyed[p + 1]) ||
          (y > 0 && keyed[p - w]) || (y < h - 1 && keyed[p + w]);
        if (!touching) continue;
        const i = p * 4;
        if (near(data[i], data[i + 1], data[i + 2], bg, HALO_TOL)) extra.push(p);
      }
    }
    if (!extra.length) break;
    for (const p of extra) keyed[p] = 1;
  }

  for (let p = 0; p < w * h; p++) {
    if (!keyed[p]) continue;
    const i = p * 4;
    data[i] = KEY_R; data[i + 1] = KEY_G; data[i + 2] = KEY_B; data[i + 3] = 255;
  }
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Приводит статичный PNG к игровому кадру 96×80.
 * null = это атлас 128×112, либо картинка уже в нужном виде, либо не декодируется.
 */
export async function normalizeStaticPortrait(bytes: Uint8Array): Promise<NormalizeResult | null> {
  let img: Image;
  try {
    img = await Image.decode(bytes);
  } catch {
    return null;
  }
  const sw = img.width, sh = img.height;
  if (sw === ATLAS_W && sh === ATLAS_H) return null; // атлас — не трогаем
  if (!sw || !sh) return null;

  try {
    const src = readRgba(img);
    const detected = detectBackground(src);
    const bounds = inkBounds(src, detected);
    if (!bounds) return null; // пустая картинка — нечего нормализовать

    const pad = Math.max(1, Math.round(Math.min(bounds.w, bounds.h) * 0.01));
    const cx = Math.max(0, bounds.x - pad);
    const cy = Math.max(0, bounds.y - pad);
    const cw = Math.min(sw - cx, bounds.w + pad * 2);
    const ch = Math.min(sh - cy, bounds.h + pad * 2);

    const factor = Math.min(MAIN_W / cw, MAIN_H / ch, 1);
    const dw = Math.max(1, Math.min(MAIN_W, Math.round(cw * factor)));
    const dh = Math.max(1, Math.min(MAIN_H, Math.round(ch * factor)));
    const scaled = dw !== cw || dh !== ch;

    const fitted = scaled
      ? boxResize(src, cx, cy, cw, ch, dw, dh)
      : boxResize(src, cx, cy, cw, ch, cw, ch);

    const canvas = compose(fitted);
    keyBackground(canvas, detected ?? { r: KEY_R, g: KEY_G, b: KEY_B });

    // Идемпотентность: уже 96×80 и ничего не поменялось → не переписываем файл.
    if (sw === MAIN_W && sh === MAIN_H && sameBytes(src.data, canvas.data)) return null;

    const out = new Image(MAIN_W, MAIN_H);
    for (let y = 0; y < MAIN_H; y++) {
      for (let x = 0; x < MAIN_W; x++) {
        const i = (y * MAIN_W + x) * 4;
        const color = (((canvas.data[i] << 24) | (canvas.data[i + 1] << 16) |
          (canvas.data[i + 2] << 8)) | 255) >>> 0;
        out.setPixelAt(x + 1, y + 1, color);
      }
    }
    const encoded = await out.encode(6);

    return {
      bytes: encoded,
      width: MAIN_W,
      height: MAIN_H,
      sourceWidth: sw,
      sourceHeight: sh,
      inkWidth: cw,
      inkHeight: ch,
      scaled,
      background: detected,
    };
  } catch (err) {
    console.warn("[portrait-normalize] failed, keeping original:", err);
    return null;
  }
}

/** Сохраняет нетронутый оригинал (для повторной нормализации в будущем). */
export async function saveOriginalPortrait(name: string, bytes: Uint8Array, overwrite = true): Promise<void> {
  try {
    await ensureDir(ORIGINALS_DIR);
    const path = join(ORIGINALS_DIR, `${name}.png`);
    if (!overwrite) {
      try { await Deno.stat(path); return; } catch { /* нет — пишем */ }
    }
    await Deno.writeFile(path, bytes);
  } catch (err) {
    console.warn(`[portrait-normalize] could not back up original "${name}":`, err);
  }
}

export function normalizeNote(r: NormalizeResult): string {
  const bg = r.background
    ? `background rgb(${r.background.r},${r.background.g},${r.background.b}) keyed to #80A080`
    : "alpha background flattened to #80A080";
  const size = r.scaled
    ? `art ${r.inkWidth}×${r.inkHeight} → box-filtered into 96×80`
    : `art ${r.inkWidth}×${r.inkHeight} placed 1:1 into 96×80`;
  return `Static portrait normalized from ${r.sourceWidth}×${r.sourceHeight}: ${size}, ${bg}. Original kept in assets/portraits/originals/.`;
}

// ============================================================================
// CLI: починить ВСЮ библиотеку разом (уже добавленные «сырые» статики).
//   deno run --allow-all portrait-processing/normalize-static-portrait.ts
//   deno run --allow-all portrait-processing/normalize-static-portrait.ts Krivach
// ============================================================================
if (import.meta.main) {
  const { allPortraitOptions } = await import("./all-portrait-options.ts");
  try {
    const { applyPortraitLibraryOverlay } = await import("./portrait-library-store.ts");
    applyPortraitLibraryOverlay();
  } catch { /* работаем по TS-источнику */ }
  const { syncPortraitToProjects } = await import("./sync-portrait-to-projects.ts");

  const arg = Deno.args[0]?.replace(/\.png$/i, "");
  const names: string[] = [];
  if (arg) {
    names.push(arg);
  } else {
    for await (const e of Deno.readDir(PORTRAITS_DIR)) {
      if (e.isFile && e.name.toLowerCase().endsWith(".png")) names.push(e.name.replace(/\.png$/i, ""));
    }
    names.sort();
  }

  let fixed = 0, skipped = 0, failed = 0;
  for (const name of names) {
    const path = join(PORTRAITS_DIR, `${name}.png`);
    let raw: Uint8Array;
    try { raw = await Deno.readFile(path); } catch { failed++; continue; }
    const res = await normalizeStaticPortrait(raw);
    if (!res) { skipped++; continue; }
    await saveOriginalPortrait(name, raw, false);
    await Deno.writeFile(path, res.bytes);
    const { invalidatePortraitImageCache } = await import("./library-portrait-image.ts");
    invalidatePortraitImageCache(name);
    const meta = allPortraitOptions.find((m) => m.originalName === name);
    const syncMeta = meta
      ? { ...meta, staticPortrait: true, blinkingOffset: [0, 0] as [number, number], smilingOffset: [0, 0] as [number, number] }
      : null;
    const synced = await syncPortraitToProjects(name, syncMeta, { force: true });
    fixed++;
    console.log(`[portrait-normalize] ${name}: ${res.sourceWidth}×${res.sourceHeight} → 96×80` +
      (synced.length ? ` (refreshed in ${synced.length} project(s))` : ""));
  }
  console.log(`[portrait-normalize] done: ${fixed} normalized, ${skipped} already fine/atlas, ${failed} unreadable`);
}