// ============================================================================
// Отдача PNG БИБЛИОТЕКИ (server/assets/portraits) для менеджера портретов.
//   GET /portrait-manager/image?name=X        — сырой файл (Edit-превью)
//   GET /portrait-manager/image?name=X&crop=1 — первый фрейм 96×80 (сетка/досье)
// Копии внутри *.ltproj здесь НЕ участвуют — менеджер всегда показывает библиотеку.
// ETag + 304 + in-memory LRU-кэш по (name, crop, mtime, size).
//
// 🆕 crop=1 кропит ТОЛЬКО атлас 128×112. Статичный портрет (любой другой
// размер) отдаётся целиком — ровно то, что покажет игра.
// ============================================================================
import { Image } from "imagescript";
import { join } from "@std/path";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const ATLAS_W = 128;
const ATLAS_H = 112;
const CROP_W = 96;
const CROP_H = 80;
const CACHE_MAX = 512;

const cache = new Map<string, Uint8Array>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\.png$/i, "");
  if (!name || /[\/\\]|\.\.|\0/.test(name)) return null;
  return name;
}

function cacheKey(name: string, crop: boolean, mtimeMs: number, size: number): string {
  return `${name}|${crop ? 1 : 0}|${mtimeMs}|${size}`;
}

function cacheGet(key: string): Uint8Array | null {
  const hit = cache.get(key);
  if (!hit) return null;
  cache.delete(key);
  cache.set(key, hit);
  return hit;
}

function cacheSet(key: string, bytes: Uint8Array): void {
  cache.set(key, bytes);
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** Сбросить кэш портрета после add / update / delete. */
export function invalidatePortraitImageCache(name: string): void {
  for (const key of [...cache.keys()]) {
    if (key.startsWith(`${name}|`)) cache.delete(key);
  }
}

function pngDimensions(buf: Uint8Array): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  const width = (buf[16] << 24) | (buf[17] << 16) | (buf[18] << 8) | buf[19];
  const height = (buf[20] << 24) | (buf[21] << 16) | (buf[22] << 8) | buf[23];
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

async function cropToFirstFrame(buf: Uint8Array): Promise<Uint8Array> {
  const dims = pngDimensions(buf);
  // 🆕 Не атлас → статичный портрет, отдаём как есть.
  if (!dims || dims.width !== ATLAS_W || dims.height !== ATLAS_H) return buf;
  try {
    const img = await Image.decode(buf);
    // ⚠️ imagescript.crop() мутирует изображение — размеры снимаем ДО кропа
    const srcW = img.width;
    const srcH = img.height;
    const w = Math.min(CROP_W, srcW);
    const h = Math.min(CROP_H, srcH);
    if (w <= 0 || h <= 0) return buf;
    if (w === srcW && h === srcH) return buf;
    const cropped = img.crop(0, 0, w, h);
    return await cropped.encode(6);
  } catch (err) {
    console.warn("[portrait-manager] crop failed, serving raw PNG:", err);
    return buf;
  }
}

export async function handlePortraitManagerImage(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const name = cleanName(url.searchParams.get("name"));
  if (!name) return jsonResponse({ success: false, error: "Invalid name" }, 400);

  const crop = url.searchParams.get("crop") === "1";
  const path = join(PORTRAITS_DIR, `${name}.png`);

  let st: Deno.FileInfo;
  try {
    st = await Deno.stat(path);
  } catch {
    return jsonResponse({ success: false, error: `PNG for "${name}" not found` }, 404);
  }
  if (!st.isFile) return jsonResponse({ success: false, error: `PNG for "${name}" not found` }, 404);

  const mtimeMs = st.mtime?.getTime() ?? 0;
  const etag = `"${mtimeMs}-${st.size}-${crop ? "c" : "r"}"`;
  const headers: Record<string, string> = {
    "Content-Type": "image/png",
    "Cache-Control": "no-cache, must-revalidate, max-age=0",
    "ETag": etag,
    "Last-Modified": new Date(mtimeMs).toUTCString(),
    "X-Portrait-Mtime": String(mtimeMs),
  };

  if (req.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers });
  }

  const key = cacheKey(name, crop, mtimeMs, st.size);
  let bytes = cacheGet(key);
  if (!bytes) {
    try {
      const raw = await Deno.readFile(path);
      bytes = crop ? await cropToFirstFrame(raw) : raw;
      cacheSet(key, bytes);
    } catch (err) {
      console.error(`[portrait-manager] image read failed for "${name}":`, err);
      return jsonResponse({ success: false, error: String(err) }, 500);
    }
  }

  // 🆕 TS 5.7+: Uint8Array<ArrayBufferLike> не входит в BodyInit напрямую.
  // Копия с собственным ArrayBuffer даёт Uint8Array<ArrayBuffer> — байты те же
  // (кэшированные PNG — килобайты, накладные расходы пренебрежимы).
  return new Response(new Uint8Array(bytes), { headers });
}