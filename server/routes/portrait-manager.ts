// ============================================================================
// Portrait Manager: list / add / update / delete / auto-frame / pick-file.
// assign и image вынесены в отдельные модули и реэкспортируются ниже.
//
// 🆕 ИСХОДНИК АТЛАСА: у сгенерированного портрета «оригинал» — это НЕ атлас,
// а дорисованный прокси кадр 1024×768 (атлас — производный артефакт: даунскейл,
// снап палитры, кейинг, painted blink/talk). Он кладётся в
//   assets/portraits/originals/<name>.source.png
// (явный body.originalImageBase64, иначе сырой PNG из кэша генерации).
// Почему не <name>.png: этот путь занят нетронутым аплоадом СТАТИКА, и его
// целенаправленно удаляют CLI optimize-portrait-png («redundant original» у
// атласа) и saveOriginalPortrait; repair подставляет его как портрет.
// .source.png не трогает ни один из этих механизмов.
//
// 🆕 FIX имён: кэш генерации санитайзит стем ("Sergeant Vexx" → "Sergeant_Vexx"),
// а поиск исходника сравнивал сырое имя → не находил НИКОГДА для имён с
// пробелом/точкой/кириллицей. Обе стороны приводятся к одному виду.
//
// 🆕 ИДЕМПОТЕНТНЫЙ ADD: если под этим именем уже лежит ТОТ ЖЕ САМЫЙ PNG
// (повторное авто-сохранение той же генерации: другая вкладка, залипший кэш),
// отвечаем успехом на существующем имени, а не 409. Клиентский перебор
// кандидатов не уходит в «_ai» — дубль библиотеки не рождается.
//
// 🆕 CONSUME: после успешного add помечаем кэш генерации consumed.
// ============================================================================

import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import { PortraitMetadataSchema, type PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import { allPortraitOptions } from "@/portrait-processing/all-portrait-options.ts";
import {
  applyPortraitLibraryOverlay,
  removePortraitFromLibrary,
  upsertPortraitInLibrary,
} from "@/portrait-processing/portrait-library-store.ts";
import { syncPortraitToProjects, type PortraitSyncResult } from "@/portrait-processing/sync-portrait-to-projects.ts";
import { invalidatePortraitImageCache } from "@/portrait-processing/library-portrait-image.ts";
import {
  optimizePortraitPng,
  optimizeNote,
  saveOriginalPortrait,
  readOriginalPortrait,
  removeOriginalPortrait,
} from "@/portrait-processing/optimize-portrait-png.ts";
import {
  renamePortrait,
  renameReportLines,
  cleanPortraitName,
} from "@/portrait-processing/rename-portrait.ts";
import { savePortraitMetadataToCheckpoint, deletePortraitMetadataFromCheckpoint } from "@/portrait-processing/portrait-metadata-checkpoint.ts";
import buildPortraitEmbeddingText from "@/portrait-processing/build-portrait-embedding-text.ts";
import autoFramePortrait from "@/portrait-processing/auto-frame-portrait.ts";
import createEmbedding from "@/vector-db/create-embedding.ts";
import { getVectorStore } from "@/vector-db/init.ts";
import type { VectorType } from "@/vector-db/types/vector-type.ts";
import shortUuid from "@/lib/short-uuid.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { markPortraitGenerationConsumed } from "./portrait-manager-generate.ts";

export { handlePortraitManagerAssign } from "./portrait-manager-assign.ts";
export { handlePortraitManagerImage } from "@/portrait-processing/library-portrait-image.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const ORIGINALS_DIR = join(PORTRAITS_DIR, "originals");
const GENERATED_DIR = getPathWithinServer("data/generated-portraits");
const SEED_DIR = getPathWithinServer("vector-db/seed-data");
const CHECKPOINT_FILE = getPathWithinServer("data/portrait-checkpoints/portrait-metadata.json");
const ADDED_DATES_FILE = getPathWithinServer("data/portrait-checkpoints/portrait-added-dates.json");
const PORTRAIT_VECTOR_TYPES: VectorType[] = ["portraits-male", "portraits-female"];
const ATLAS_WIDTH = 128;
const ATLAS_HEIGHT = 112;
const MAX_IMAGE_BASE64_CHARS = 32 * 1024 * 1024;
const MAX_IMAGE_BYTES = Math.floor(MAX_IMAGE_BASE64_CHARS * 3 / 4);
/** 🆕 Суффикс дорисованного исходника атласа (не путать с аплоадом статика). */
const SOURCE_SUFFIX = ".source.png";

applyPortraitLibraryOverlay();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function cleanName(raw: unknown): string | null { return cleanPortraitName(raw); }

function fmtMb(chars: number): string { return `${(chars * 3 / 4 / 1024 / 1024).toFixed(1)} MB`; }

function imagePayloadError(b64: unknown): string | null {
  if (typeof b64 !== "string" || b64.length === 0) {
    return "No image was sent (imageBase64 is empty). Choose or drop a PNG first.";
  }
  const raw = b64.startsWith("data:") && b64.includes(",") ? b64.split(",")[1] : b64;
  if (!raw) return "The image payload is empty (data URL without data).";
  if (raw.length > MAX_IMAGE_BASE64_CHARS) {
    return `Image is too large: ~${fmtMb(raw.length)} (limit ~${fmtMb(MAX_IMAGE_BASE64_CHARS)}). ` +
      `The manager never resizes your art — export the PNG at 8-bit depth or fewer pixels ` +
      `(2048 px is plenty: the dialog frame shows 96×80).`;
  }
  return null;
}

function decodeBase64Image(b64: unknown): Uint8Array | null {
  if (imagePayloadError(b64)) return null;
  const raw = (b64 as string).startsWith("data:") ? (b64 as string).split(",")[1] : (b64 as string);
  try { return Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)); } catch { return null; }
}

function bytesToBase64(buf: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** 🆕 Побайтовое сравнение — для идемпотентного add. */
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * 🆕 Единый санитайзер стема кэша генерации (portrait-manager-generate.ts:
 * safeFile). Имя портрета хранит пробелы, файл кэша — нет; сравнивать можно
 * только приведёнными к одному виду.
 */
function cacheStem(v: string): string { return v.replace(/[^a-zA-Z0-9_-]/g, "_"); }

function vectorTypeFor(gender: string): VectorType {
  return gender === "male" ? "portraits-male" : "portraits-female";
}

interface PngSize { width: number; height: number }

function isAtlasSize(width: number, height: number): boolean {
  return width === ATLAS_WIDTH && height === ATLAS_HEIGHT;
}

function pngSizeFromBytes(buf: Uint8Array): PngSize | null {
  if (buf.length < 24) return null;
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  const width = ((buf[16] << 24) | (buf[17] << 16) | (buf[18] << 8) | buf[19]) >>> 0;
  const height = ((buf[20] << 24) | (buf[21] << 16) | (buf[22] << 8) | buf[23]) >>> 0;
  if (!width || !height) return null;
  return { width, height };
}

function validatePngBytes(buf: Uint8Array): string | null {
  if (buf.length < 33) return "File is too small to be a PNG.";
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) {
    if (buf[i] !== sig[i]) return "Not a PNG (bad file signature). Re-export the image as PNG.";
  }
  if (String.fromCharCode(buf[12], buf[13], buf[14], buf[15]) !== "IHDR") {
    return "PNG is malformed: the first chunk is not IHDR.";
  }
  const tail = buf.subarray(Math.max(0, buf.length - 64));
  let found = false;
  for (let i = 0; i + 3 < tail.length; i++) {
    if (tail[i] === 0x49 && tail[i + 1] === 0x45 && tail[i + 2] === 0x4e && tail[i + 3] === 0x44) { found = true; break; }
  }
  if (!found) return "PNG looks truncated (no IEND chunk at the end). Re-export the image.";
  if (!pngSizeFromBytes(buf)) return "PNG header reports a zero size.";
  return null;
}

async function readPngSize(path: string): Promise<PngSize | null> {
  let file: Deno.FsFile | null = null;
  try {
    file = await Deno.open(path, { read: true });
    const head = new Uint8Array(24);
    const n = await file.read(head);
    if (n !== 24) return null;
    return pngSizeFromBytes(head);
  } catch { return null; }
  finally { try { file?.close(); } catch { /* already closed */ } }
}

function applyStaticPortraitRule(meta: PortraitMetadata, width: number, height: number): boolean {
  if (isAtlasSize(width, height)) { delete meta.staticPortrait; return false; }
  meta.staticPortrait = true;
  meta.blinkingOffset = [0, 0];
  meta.smilingOffset = [0, 0];
  return true;
}

function staticNote(width: number, height: number): string {
  return `Static portrait ${width}x${height} — baked into a 96×80 game frame on save; no blink/talk frames, offsets stored as 0,0. The untouched upload is kept in originals/.`;
}

function originalPayloadBytes(b64: unknown): Uint8Array | null {
  if (typeof b64 !== "string" || !b64) return null;
  const raw = b64.startsWith("data:") && b64.includes(",") ? b64.split(",")[1] : b64;
  if (!raw || raw.length > MAX_IMAGE_BASE64_CHARS) return null;
  try {
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    if (validatePngBytes(bytes)) return null;
    return bytes;
  } catch { return null; }
}

// ---------------------------------------------------------------------------
// 🆕 Дорисованный исходник атласа: originals/<name>.source.png
// ---------------------------------------------------------------------------

function sourcePath(name: string): string { return join(ORIGINALS_DIR, `${name}${SOURCE_SUFFIX}`); }

function sourceNote(name: string): string {
  return `Pre-atlas source kept untouched in assets/portraits/originals/${name}${SOURCE_SUFFIX} — rebuild or re-crop the atlas from it any time.`;
}

async function saveGeneratedSource(name: string, bytes: Uint8Array): Promise<void> {
  try {
    await ensureDir(ORIGINALS_DIR);
    await Deno.writeFile(sourcePath(name), bytes);
  } catch (e) { console.warn(`[portrait-manager] source backup failed for "${name}":`, e); }
}

async function readGeneratedSource(name: string): Promise<Uint8Array | null> {
  try { return await Deno.readFile(sourcePath(name)); } catch { return null; }
}

async function removeGeneratedSource(name: string): Promise<boolean> {
  try { await Deno.remove(sourcePath(name)); return true; } catch { return false; }
}

/**
 * 🆕 Сырой PNG генерации из кэша (data/generated-portraits/<game>__<unit>.png).
 * Сравнение имён приведено к стему кэша — иначе "Sergeant Vexx" никогда не
 * совпадёт с "Sergeant_Vexx" и оригинал не сохранится.
 */
async function findGeneratedOriginal(name: string): Promise<Uint8Array | null> {
  const base = name.replace(/_ai\d*$/i, "");
  const wanted = new Set([cacheStem(base).toLowerCase(), cacheStem(name).toLowerCase()]);
  try {
    let best: { path: string; mtime: number } | null = null;
    for await (const e of Deno.readDir(GENERATED_DIR)) {
      if (!e.isFile || !e.name.toLowerCase().endsWith(".png")) continue;
      const stem = e.name.replace(/\.png$/i, "");
      const unit = stem.includes("__") ? stem.split("__").pop()! : stem;
      if (!wanted.has(unit.toLowerCase())) continue;
      const p = join(GENERATED_DIR, e.name);
      const st = await Deno.stat(p);
      const m = st.mtime?.getTime() ?? 0;
      if (!best || m > best.mtime) best = { path: p, mtime: m };
    }
    if (best) {
      const bytes = await Deno.readFile(best.path);
      const s = pngSizeFromBytes(bytes);
      // в кэше должен лежать ИСХОДНИК; атлас исходником не является
      if (s && isAtlasSize(s.width, s.height)) return null;
      return bytes;
    }
  } catch { /* кэша нет — не фатально */ }
  return null;
}

/**
 * 🆕 Сохранить pre-atlas исходник: явный originalImageBase64 приоритетнее
 * кэша (кэш мог быть перезаписан более свежей генерацией).
 */
async function backupAtlasSource(name: string, explicitB64: unknown): Promise<boolean> {
  const explicit = originalPayloadBytes(explicitB64);
  const bytes = explicit ?? await findGeneratedOriginal(name);
  if (!bytes) return false;
  const s = pngSizeFromBytes(bytes);
  if (s && isAtlasSize(s.width, s.height)) return false; // это сам атлас — не исходник
  await saveGeneratedSource(name, bytes);
  console.log(
    `[portrait-manager] ${name}: pre-atlas source saved (${s ? `${s.width}×${s.height}` : "?"}, ` +
    `${(bytes.length / 1024).toFixed(0)} KB, ${explicit ? "explicit" : "generation cache"})`,
  );
  return true;
}

async function readSeed(type: VectorType): Promise<Record<string, unknown>[]> {
  try { return JSON.parse(await Deno.readTextFile(join(SEED_DIR, `${type}.json`))); } catch { return []; }
}

async function writeSeed(type: VectorType, vectors: Record<string, unknown>[]): Promise<void> {
  await Deno.writeTextFile(join(SEED_DIR, `${type}.json`), JSON.stringify(vectors, null, 2));
}

async function fileExists(path: string): Promise<boolean> {
  try { await Deno.stat(path); return true; } catch { return false; }
}

async function imageMtimeMs(path: string): Promise<number | null> {
  try {
    const st = await Deno.stat(path);
    return st.isFile ? (st.mtime?.getTime() ?? null) : null;
  } catch { return null; }
}

async function readAddedDates(): Promise<Record<string, string>> {
  try {
    const p = JSON.parse(await Deno.readTextFile(ADDED_DATES_FILE));
    return p && typeof p === "object" && !Array.isArray(p) ? p : {};
  } catch { return {}; }
}

async function writeAddedDates(d: Record<string, string>): Promise<void> {
  await ensureDir(getPathWithinServer("data/portrait-checkpoints"));
  await Deno.writeTextFile(ADDED_DATES_FILE, JSON.stringify(d, null, 2));
}

async function findLibraryMetadata(name: string): Promise<PortraitMetadata | null> {
  const fromTs = allPortraitOptions.find((m) => m.originalName === name);
  if (fromTs) return fromTs;
  try {
    const raw = JSON.parse(await Deno.readTextFile(CHECKPOINT_FILE));
    // deno-lint-ignore no-explicit-any
    const entries: any[] = Array.isArray(raw) ? raw : Object.values(raw ?? {});
    for (const m of entries) if (m?.originalName === name) return m as PortraitMetadata;
  } catch { /* optional */ }
  return null;
}

async function pushToProjects(
  name: string, meta: PortraitMetadata, force: boolean,
): Promise<{ results: PortraitSyncResult[]; warnings: string[] }> {
  const warnings: string[] = [];
  let results: PortraitSyncResult[] = [];
  try {
    results = await syncPortraitToProjects(name, meta, { force });
  } catch (err) {
    warnings.push(`⚠ Project sync failed: ${err instanceof Error ? err.message : String(err)}`);
    return { results, warnings };
  }
  const copied = results.filter((r) => r.copied && !r.error).map((r) => r.project);
  const offsetsOnly = results.filter((r) => r.offsetsUpdated && !r.copied && !r.error).map((r) => r.project);
  if (copied.length) warnings.push(`PNG refreshed in: ${copied.join(", ")}.`);
  if (offsetsOnly.length) warnings.push(`Offsets refreshed in: ${offsetsOnly.join(", ")}.`);
  for (const f of results.filter((r) => r.error)) warnings.push(`⚠ Could not refresh ${f.project}: ${f.error}`);
  return { results, warnings };
}

// GET /portrait-manager/list
export async function handlePortraitManagerList(): Promise<Response> {
  try {
    applyPortraitLibraryOverlay();
    const store = await getVectorStore();
    const vectorNames = new Set<string>();
    for (const t of PORTRAIT_VECTOR_TYPES) {
      for (const v of store.getVectors(t)) {
        const n = v.metadata?.originalName;
        if (typeof n === "string") vectorNames.add(n);
      }
    }
    let checkpoint: Record<string, PortraitMetadata> = {};
    try { checkpoint = JSON.parse(await Deno.readTextFile(CHECKPOINT_FILE)); } catch { /* optional */ }
    const merged = new Map<string, { metadata: PortraitMetadata; inTsSource: boolean; inCheckpoint: boolean }>();
    for (const [key, m] of Object.entries(checkpoint)) {
      if (m?.originalName) merged.set(m.originalName, { metadata: m, inTsSource: false, inCheckpoint: true });
      else if (key) merged.set(key.replace(/\.png$/i, ""), { metadata: m, inTsSource: false, inCheckpoint: true });
    }
    for (const m of allPortraitOptions) {
      const prev = merged.get(m.originalName);
      merged.set(m.originalName, { metadata: m, inTsSource: true, inCheckpoint: !!prev?.inCheckpoint });
    }
    const addedDates = await readAddedDates();
    const portraits = await Promise.all(
      [...merged.values()].map(async (e) => {
        const name = e.metadata.originalName;
        let hasImage = false;
        let mtimeMs: number | null = null;
        const imagePath = join(PORTRAITS_DIR, `${name}.png`);
        try {
          const st = await Deno.stat(imagePath);
          if (st.isFile) { hasImage = true; mtimeMs = st.mtime?.getTime() ?? null; }
        } catch { /* no png */ }
        const metadata: PortraitMetadata = { ...e.metadata };
        if (hasImage) {
          const size = await readPngSize(imagePath);
          if (size) {
            if (isAtlasSize(size.width, size.height)) delete metadata.staticPortrait;
            else metadata.staticPortrait = true;
          }
        }
        const addedAt = addedDates[name] ?? (mtimeMs !== null ? new Date(mtimeMs).toISOString() : null);
        return {
          metadata,
          inTsSource: e.inTsSource,
          inCheckpoint: e.inCheckpoint,
          hasImage,
          hasVector: vectorNames.has(name),
          addedAt,
          imageMtimeMs: mtimeMs,
        };
      }),
    );
    portraits.sort((a, b) => a.metadata.originalName.localeCompare(b.metadata.originalName));
    return jsonResponse({ success: true, portraits });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

// POST /portrait-manager/add
export async function handlePortraitManagerAdd(req: Request): Promise<Response> {
  try {
    const body = await req.json().catch(() => null);
    if (!body) return jsonResponse({ success: false, error: "Invalid JSON body" }, 400);
    const parsed = PortraitMetadataSchema.safeParse(body.metadata);
    if (!parsed.success) return jsonResponse({ success: false, error: "Invalid metadata: " + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, 400);
    const meta = parsed.data;
    const name = cleanName(meta.originalName);
    if (!name) return jsonResponse({ success: false, error: "Invalid originalName" }, 400);
    meta.originalName = name;

    const payloadErr = imagePayloadError(body.imageBase64);
    if (payloadErr) return jsonResponse({ success: false, error: payloadErr }, 413);
    const uploaded = decodeBase64Image(body.imageBase64);
    if (!uploaded) return jsonResponse({ success: false, error: "imageBase64 is not valid base64." }, 400);
    const pngErr = validatePngBytes(uploaded);
    if (pngErr) return jsonResponse({ success: false, error: pngErr }, 400);
    const srcSize = pngSizeFromBytes(uploaded)!;
    const width = srcSize.width;
    const height = srcSize.height;
    const warnings: string[] = [];

    // 🆕 Подготовка ДО проверки коллизии: сравнивать нужно то, что реально
    // ляжет на диск (атлас — lossless as-is, статик — baked 96×80).
    let storedBytes = uploaded;
    const opt = await optimizePortraitPng(uploaded);
    if (opt) { storedBytes = opt.bytes; warnings.push(optimizeNote(opt)); }
    else warnings.push(`PNG already optimal — stored as uploaded (${(uploaded.length / 1024).toFixed(0)} KB, ${width}×${height}). No resizing.`);

    const existing = allPortraitOptions.find((m) => m.originalName === name);
    if (existing) {
      // 🆕 Идемпотентность: тот же самый PNG уже лежит под этим именем.
      // Это повторное сохранение той же генерации (вторая вкладка, залипший
      // кэш, повторный клик) — не плодим «_ai»-дубль, отдаём существующее имя.
      let identical = false;
      try { identical = sameBytes(await Deno.readFile(join(PORTRAITS_DIR, `${name}.png`)), storedBytes); }
      catch { /* PNG нет — считаем разными */ }
      if (identical) {
        await markPortraitGenerationConsumed(name);
        console.log(`[portrait-manager] add "${name}": identical PNG already in the library — reused, no duplicate`);
        return jsonResponse({
          success: true,
          unchanged: true,
          portrait: existing,
          width, height,
          staticPortrait: !isAtlasSize(width, height),
          warnings: [...warnings, "Identical PNG already stored under this name — the existing entry was reused instead of creating a duplicate."],
          imageMtimeMs: await imageMtimeMs(join(PORTRAITS_DIR, `${name}.png`)),
          note: "Library already contains this exact image — nothing duplicated.",
        });
      }
      return jsonResponse({ success: false, error: `Portrait "${name}" already exists — delete it first or use Edit` }, 409);
    }

    await saveOriginalPortrait(name, uploaded, true);
    // 🆕 Исходник нужен только атласу: у статика нетронутый аплоад уже лежит
    // в originals/<name>.png (saveOriginalPortrait выше).
    const backedUp = isAtlasSize(width, height)
      ? await backupAtlasSource(name, body.originalImageBase64)
      : false;

    const isStatic = applyStaticPortraitRule(meta, width, height);
    if (isStatic) warnings.push(staticNote(width, height));
    if (backedUp) warnings.push(sourceNote(name));

    const text = buildPortraitEmbeddingText(meta);
    let embedding: number[];
    try { embedding = await createEmbedding({ text }); }
    catch (err) { return jsonResponse({ success: false, error: `Embedding failed (is the local proxy running on :5000?): ${err instanceof Error ? err.message : String(err)}. Nothing was saved.` }, 502); }

    await ensureDir(PORTRAITS_DIR);
    const imagePath = join(PORTRAITS_DIR, `${name}.png`);
    await Deno.writeFile(imagePath, storedBytes);
    invalidatePortraitImageCache(name);

    const store = await getVectorStore();
    const type = vectorTypeFor(meta.gender);
    const id = shortUuid();
    const metadata = meta as unknown as Record<string, unknown>;
    await store.addVector(type, id, embedding, text, metadata);
    const seed = await readSeed(type);
    seed.push({ id, embedding, text, metadata });
    await writeSeed(type, seed);
    await savePortraitMetadataToCheckpoint(`${name}.png`, meta);
    upsertPortraitInLibrary(meta);
    try { const d = await readAddedDates(); d[name] = new Date().toISOString(); await writeAddedDates(d); } catch (e) { console.warn("[portrait-manager] addedAt:", e); }

    // 🆕 генерация этого юнита сохранена → кэш consumed (петля авто-сохранения закрыта)
    await markPortraitGenerationConsumed(name);

    const sync = await pushToProjects(name, meta, true);
    warnings.push(...sync.warnings);
    const mtimeMs = await imageMtimeMs(imagePath);
    console.log(`[portrait-manager] added "${name}" ${width}x${height}, ${(storedBytes.length / 1024).toFixed(0)} KB${isStatic ? " (static)" : " (atlas)"}${backedUp ? " +source" : ""}`);
    return jsonResponse({
      success: true, portrait: meta, vectorId: id, width, height,
      staticPortrait: isStatic, warnings, imageMtimeMs: mtimeMs,
      syncedProjects: sync.results.filter((r) => r.copied && !r.error).map((r) => r.project),
      note: "Library updated live — no server restart.",
    });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

// POST /portrait-manager/update
export async function handlePortraitManagerUpdate(req: Request): Promise<Response> {
  try {
    const body = await req.json().catch(() => null);
    if (!body) return jsonResponse({ success: false, error: "Invalid JSON body" }, 400);
    const requestedFrom = cleanName(body.originalName);
    if (!requestedFrom) return jsonResponse({ success: false, error: "Invalid originalName" }, 400);
    const parsed = PortraitMetadataSchema.safeParse(body.metadata);
    if (!parsed.success) return jsonResponse({ success: false, error: "Invalid metadata: " + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, 400);
    const meta = parsed.data;
    const warnings: string[] = [];
    let name = requestedFrom;
    let renamedFrom: string | null = null;
    const targetName = cleanName(meta.originalName);
    if (!targetName) return jsonResponse({ success: false, error: "Invalid new originalName (letters, digits, _ and - only; no path separators)" }, 400);
    const preIdx = allPortraitOptions.findIndex((m) => m.originalName === name);
    const preHadImage = await fileExists(join(PORTRAITS_DIR, `${name}.png`));
    const preMeta = await findLibraryMetadata(name);
    if (preIdx < 0 && !preHadImage && !preMeta) {
      return jsonResponse({ success: false, error: `Portrait "${name}" not found` }, 404);
    }
    if (targetName !== name) {
      if (body.rename !== true) {
        return jsonResponse({
          success: false,
          error: `Renaming "${name}" → "${targetName}" needs explicit confirmation (send rename:true). ` +
            `It moves the library PNG, metadata, vectors and every project reference.`,
        }, 400);
      }
      const report = await renamePortrait(name, targetName, preMeta ?? { ...meta, originalName: name });
      warnings.push(...renameReportLines(report));
      warnings.push(...report.warnings);
      // 🆕 исходник атласа переезжает вместе с именем (rename-portrait его не знает)
      const src = await readGeneratedSource(name);
      if (src) {
        await saveGeneratedSource(targetName, src);
        await removeGeneratedSource(name);
      }
      renamedFrom = name;
      name = targetName;
    }
    meta.originalName = name;
    const idx = allPortraitOptions.findIndex((m) => m.originalName === name);
    const imagePath = join(PORTRAITS_DIR, `${name}.png`);
    const hadImage = await fileExists(imagePath);
    if (idx < 0 && !hadImage && !(await findLibraryMetadata(name))) {
      return jsonResponse({ success: false, error: `Portrait "${name}" not found after rename` }, 500);
    }
    let storedBytes: Uint8Array | null = null;
    let width = 0, height = 0;
    let isStatic = false;
    let imageChanged = false;
    if (typeof body.imageBase64 === "string" && body.imageBase64.length > 0) {
      const payloadErr = imagePayloadError(body.imageBase64);
      if (payloadErr) return jsonResponse({ success: false, error: payloadErr }, 413);
      const uploaded = decodeBase64Image(body.imageBase64);
      if (!uploaded) return jsonResponse({ success: false, error: "imageBase64 is not valid base64." }, 400);
      const pngErr = validatePngBytes(uploaded);
      if (pngErr) return jsonResponse({ success: false, error: pngErr }, 400);
      const srcSize = pngSizeFromBytes(uploaded)!;
      width = srcSize.width; height = srcSize.height;
      storedBytes = uploaded;
      imageChanged = true;
      await saveOriginalPortrait(name, uploaded, true);
      // 🆕 новая картинка-атлас → новый исходник; статик хранится штатным originals/
      if (isAtlasSize(width, height)) {
        const backedUp = await backupAtlasSource(name, body.originalImageBase64);
        if (backedUp) warnings.push(sourceNote(name));
      } else {
        await removeGeneratedSource(name); // картинка больше не атлас — старый исходник неактуален
      }
      const opt = await optimizePortraitPng(uploaded);
      if (opt) { storedBytes = opt.bytes; warnings.push(optimizeNote(opt)); }
      else warnings.push(`PNG already optimal — stored as uploaded (${(uploaded.length / 1024).toFixed(0)} KB, ${width}×${height}). No resizing.`);
      isStatic = applyStaticPortraitRule(meta, width, height);
      if (isStatic) warnings.push(staticNote(width, height));
      await markPortraitGenerationConsumed(name);
    } else if (hadImage) {
      const current = await Deno.readFile(imagePath);
      const currentSize = pngSizeFromBytes(current);
      const currentIsAtlas = !!currentSize && isAtlasSize(currentSize.width, currentSize.height);
      const original = currentIsAtlas ? null : await readOriginalPortrait(name);
      // 🆕 у атласа без исходника добираем его из явного поля или кэша генерации
      if (currentIsAtlas && !(await readGeneratedSource(name))) {
        const backedUp = await backupAtlasSource(name, body.originalImageBase64);
        if (backedUp) warnings.push(sourceNote(name));
      }
      const source = original ?? current;
      const srcSize = pngSizeFromBytes(source);
      if (srcSize) { width = srcSize.width; height = srcSize.height; }
      const opt = await optimizePortraitPng(source);
      const nextBytes = opt?.bytes ?? source;
      const differs = nextBytes.length !== current.length || nextBytes.some((b, i) => b !== current[i]);
      if (differs) {
        if (!original && !currentIsAtlas) await saveOriginalPortrait(name, source, false);
        storedBytes = nextBytes;
        imageChanged = true;
        warnings.push(opt ? optimizeNote(opt) : `Restored full-resolution original (${width}×${height}) — it was already optimally compressed.`);
      }
      if (width && height) isStatic = applyStaticPortraitRule(meta, width, height);
    } else {
      warnings.push("No PNG and no new image — saved metadata only.");
    }
    const store = await getVectorStore();
    const text = buildPortraitEmbeddingText(meta);
    let embedding: number[] | null = null;
    let oldId: string | null = null;
    for (const t of PORTRAIT_VECTOR_TYPES) {
      const v = store.vectors[t].find((x) => x.metadata?.originalName === name);
      if (v) { oldId = typeof v.id === "string" ? v.id : null; if (v.text === text && Array.isArray(v.embedding)) embedding = v.embedding as number[]; break; }
    }
    if (!embedding) {
      try { embedding = await createEmbedding({ text }); }
      catch (err) { return jsonResponse({ success: false, error: `Embedding failed: ${err instanceof Error ? err.message : String(err)}. Nothing was saved.` }, 502); }
    }
    if (storedBytes) {
      await ensureDir(PORTRAITS_DIR);
      await Deno.writeFile(imagePath, storedBytes);
      invalidatePortraitImageCache(name);
    }
    for (const t of PORTRAIT_VECTOR_TYPES) {
      const before = store.vectors[t].length;
      store.vectors[t] = store.vectors[t].filter((v) => v.metadata?.originalName !== name);
      if (store.vectors[t].length !== before) {
        await store.saveVectors(t);
        const seed = await readSeed(t);
        const filtered = seed.filter((v) => (v.metadata as Record<string, unknown> | undefined)?.originalName !== name);
        if (filtered.length !== seed.length) await writeSeed(t, filtered);
      }
    }
    const type = vectorTypeFor(meta.gender);
    const id = oldId ?? shortUuid();
    const metadata = meta as unknown as Record<string, unknown>;
    await store.addVector(type, id, embedding, text, metadata);
    const seed = await readSeed(type);
    seed.push({ id, embedding, text, metadata });
    await writeSeed(type, seed);
    await savePortraitMetadataToCheckpoint(`${name}.png`, meta);
    upsertPortraitInLibrary(meta);
    const sync = await pushToProjects(name, meta, imageChanged || !!renamedFrom);
    warnings.push(...sync.warnings);
    const mtimeMs = await imageMtimeMs(imagePath);
    return jsonResponse({
      success: true, portrait: meta,
      renamedFrom: renamedFrom ?? undefined,
      width: width || undefined, height: height || undefined,
      staticPortrait: isStatic, warnings, imageMtimeMs: mtimeMs,
      syncedProjects: sync.results.filter((r) => r.copied && !r.error).map((r) => r.project),
      note: renamedFrom
        ? `Renamed "${renamedFrom}" → "${name}" across the library and game projects — no server restart.`
        : "Library and project copies updated — no server restart.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = /already exists/i.test(message) ? 409 : 400;
    return jsonResponse({ success: false, error: message }, status);
  }
}

// POST /portrait-manager/delete
export async function handlePortraitManagerDelete(req: Request): Promise<Response> {
  try {
    const body = await req.json().catch(() => null);
    const name = cleanName(body?.originalName);
    if (!name) return jsonResponse({ success: false, error: "Invalid originalName" }, 400);
    const inLibrary = allPortraitOptions.some((m) => m.originalName === name);
    const imagePath = join(PORTRAITS_DIR, `${name}.png`);
    const hadImage = await fileExists(imagePath);
    const store = await getVectorStore();
    let removedVectors = 0;
    for (const t of PORTRAIT_VECTOR_TYPES) {
      const before = store.vectors[t].length;
      store.vectors[t] = store.vectors[t].filter((v) => v.metadata?.originalName !== name);
      if (store.vectors[t].length !== before) {
        removedVectors += before - store.vectors[t].length;
        await store.saveVectors(t);
        const seed = await readSeed(t);
        const filtered = seed.filter((v) => (v.metadata as Record<string, unknown> | undefined)?.originalName !== name);
        if (filtered.length !== seed.length) await writeSeed(t, filtered);
      }
    }
    const hadCheckpoint = await deletePortraitMetadataFromCheckpoint(`${name}.png`);
    if (!inLibrary && !hadImage && !hadCheckpoint && removedVectors === 0) return jsonResponse({ success: false, error: `Portrait "${name}" not found` }, 404);
    removePortraitFromLibrary(name);
    invalidatePortraitImageCache(name);
    if (hadImage) await Deno.remove(imagePath).catch(() => {});
    await removeOriginalPortrait(name);
    await removeGeneratedSource(name); // 🆕 исходник атласа удаляется вместе с портретом
    try { const d = await readAddedDates(); if (d[name]) { delete d[name]; await writeAddedDates(d); } } catch (e) { console.warn("[portrait-manager] addedAt:", e); }
    return jsonResponse({ success: true, removedVectors, note: "Library updated live — no server restart. Copies inside *.ltproj NOT touched." });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

// POST /portrait-manager/auto-frame
export async function handlePortraitManagerAutoFrame(req: Request): Promise<Response> {
  const body = await req.json().catch(() => null);
  const payloadErr = imagePayloadError(body?.imageBase64);
  if (payloadErr) return jsonResponse({ success: false, error: payloadErr }, 413);
  const bytes = decodeBase64Image(body.imageBase64);
  if (!bytes) return jsonResponse({ success: false, error: "imageBase64 is not valid base64." }, 400);
  const size = pngSizeFromBytes(bytes);
  if (size && !isAtlasSize(size.width, size.height)) {
    return jsonResponse({
      success: false, staticPortrait: true,
      error: `This is a static portrait (${size.width}x${size.height}) — it is baked into a 96x80 game frame and has no blink/talk frames. Auto-detect applies only to 128x112 atlases.`,
    }, 400);
  }
  const tmp = await Deno.makeTempFile({ suffix: ".png" });
  try {
    await Deno.writeFile(tmp, bytes);
    const offsets = await autoFramePortrait(tmp);
    console.log(
      `[portrait-manager] auto-frame: blink=(${offsets.blinkingOffset.join(",")}) ` +
      `smile=(${offsets.smilingOffset.join(",")}) ` +
      `sources=${offsets.blinkSource ?? "?"}/${offsets.mouthSource ?? "?"}`,
    );
    return jsonResponse({ success: true, ...offsets });
  } catch (err) {
    return jsonResponse({ success: false, error: err instanceof Error ? err.message : String(err) }, 400);
  } finally {
    await Deno.remove(tmp).catch(() => {});
  }
}

// POST /portrait-manager/pick-file (legacy cold picker)
export async function handlePortraitManagerPickFile(): Promise<Response> {
  if (Deno.build.os !== "windows") return jsonResponse({ success: true, unsupported: true });
  const initial = PORTRAITS_DIR.replace(/'/g, "''");
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms | Out-Null
$d = New-Object System.Windows.Forms.OpenFileDialog
$d.Title = 'Select portrait PNG'
$d.InitialDirectory = '${initial}'
$d.Filter = 'PNG portrait (*.png)|*.png'
$d.Multiselect = $false
$d.CheckFileExists = $true
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$result = $d.ShowDialog($owner)
$owner.Dispose()
if ($result -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.FileName) } else { [Console]::Out.Write('') }
`;
  try {
    const cmd = new Deno.Command("powershell.exe", {
      args: ["-NoProfile", "-STA", "-Command", script],
      stdout: "piped", stderr: "piped",
    });
    const { stdout } = await cmd.output();
    const filePath = new TextDecoder().decode(stdout).trim();
    if (!filePath) return jsonResponse({ success: true, canceled: true });
    const bytes = await Deno.readFile(filePath);
    if (bytes.length > MAX_IMAGE_BYTES) {
      return jsonResponse({
        success: false,
        error: `The selected file is ~${(bytes.length / 1024 / 1024).toFixed(1)} MB, above the ~${(MAX_IMAGE_BYTES / 1024 / 1024).toFixed(0)} MB upload limit. The manager never resizes your art — export the PNG at 8-bit depth or fewer pixels.`,
      }, 413);
    }
    const fileName = filePath.split(/[\\/]/).pop() || "portrait.png";
    return jsonResponse({ success: true, canceled: false, filePath, fileName, base64: bytesToBase64(bytes) });
  } catch (err) {
    console.error("[portrait-manager] pick-file failed:", err);
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}