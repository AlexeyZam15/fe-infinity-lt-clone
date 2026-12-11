// 🆕 Portrait Manager: добавление/удаление портретов для новых генераций.
// Пайплайн добавления повторяет ручной путь orc_portrait:
//   PNG -> assets/portraits | meta -> all-portrait-options.ts + checkpoint
//   embedding -> vector-db/data + seed-data (чтобы пережить рестарт/упаковку)
import { Image } from "imagescript";
import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import { PortraitMetadataSchema, type PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import { allPortraitOptions } from "@/portrait-processing/all-portrait-options.ts";
import writeAllPortraitOptions from "@/portrait-processing/write-all-portrait-options.ts";
import { savePortraitMetadataToCheckpoint, deletePortraitMetadataFromCheckpoint } from "@/portrait-processing/portrait-metadata-checkpoint.ts";
import buildPortraitEmbeddingText from "@/portrait-processing/build-portrait-embedding-text.ts";
import autoFramePortrait from "@/portrait-processing/auto-frame-portrait.ts";
import createEmbedding from "@/vector-db/create-embedding.ts";
import { getVectorStore } from "@/vector-db/init.ts";
import type { VectorType } from "@/vector-db/types/vector-type.ts";
import shortUuid from "@/lib/short-uuid.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const SEED_DIR = getPathWithinServer("vector-db/seed-data");
const CHECKPOINT_FILE = getPathWithinServer("data/portrait-checkpoints/portrait-metadata.json");

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\.png$/i, "");
  if (!name || /[\/\\]|\.\.|\0/.test(name)) return null;
  return name;
}

function decodeBase64Image(b64: unknown): Uint8Array | null {
  if (typeof b64 !== "string" || b64.length === 0) return null;
  const raw = b64.startsWith("data:") && b64.includes(",") ? b64.split(",")[1] : b64;
  if (!raw || raw.length > 4 * 1024 * 1024) return null;
  try { return Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)); } catch { return null; }
}

function vectorTypeFor(gender: string): VectorType {
  return gender === "male" ? "portraits-male" : "portraits-female";
}

// ⚠️ --watch: запись TS-источника перезапускает сервер. Пишем отложенно,
// уже ПОСЛЕ отправки ответа; в памяти текущего процесса запись видна сразу.
let persistTimer: number | undefined;
function schedulePersist(): void {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      writeAllPortraitOptions(allPortraitOptions);
      console.log("[portrait-manager] all-portrait-options.ts persisted — --watch will reload the server");
    } catch (err) {
      console.error("[portrait-manager] Failed to persist all-portrait-options.ts:", err);
    }
  }, 1000);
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

// GET /portrait-manager/list
export async function handlePortraitManagerList(): Promise<Response> {
  try {
    const store = await getVectorStore();
    const vectorNames = new Set<string>();
    for (const t of ["portraits-male", "portraits-female"] as VectorType[]) {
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

    const portraits = await Promise.all(
      [...merged.values()].map(async (e) => ({
        ...e,
        hasImage: await fileExists(join(PORTRAITS_DIR, `${e.metadata.originalName}.png`)),
        hasVector: vectorNames.has(e.metadata.originalName),
      })),
    );
    portraits.sort((a, b) => a.metadata.originalName.localeCompare(b.metadata.originalName));
    return jsonResponse({ success: true, portraits });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

// POST /portrait-manager/add { metadata, imageBase64 }
export async function handlePortraitManagerAdd(req: Request): Promise<Response> {
  try {
    const body = await req.json().catch(() => null);
    if (!body) return jsonResponse({ success: false, error: "Invalid JSON body" }, 400);

    const parsed = PortraitMetadataSchema.safeParse(body.metadata);
    if (!parsed.success) {
      return jsonResponse({ success: false, error: "Invalid metadata: " + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, 400);
    }
    const meta = parsed.data;
    const name = cleanName(meta.originalName);
    if (!name) return jsonResponse({ success: false, error: "Invalid originalName (no path separators / '..')" }, 400);
    meta.originalName = name;

    if (allPortraitOptions.some((m) => m.originalName === name)) {
      return jsonResponse({ success: false, error: `Portrait "${name}" already exists — delete it first` }, 409);
    }
    const bytes = decodeBase64Image(body.imageBase64);
    if (!bytes) return jsonResponse({ success: false, error: "Missing or invalid imageBase64 (max 4 MB)" }, 400);

    let width = 0, height = 0;
    try { const img = await Image.decode(bytes); width = img.width; height = img.height; }
    catch { return jsonResponse({ success: false, error: "Cannot decode image — upload a valid PNG" }, 400); }
    const warnings: string[] = [];
    if (!(width === 128 && height === 112) && !(width === 96 && height === 80)) {
      warnings.push(`Image is ${width}x${height}; expected 128x112 atlas (blink/smile frames) or 96x80 single frame. The engine may render it incorrectly.`);
    }

    // 1) Эмбеддинг ДО записей: прокси лежит -> чистый отказ, ничего не сохранено
    const text = buildPortraitEmbeddingText(meta);
    let embedding: number[];
    try { embedding = await createEmbedding({ text }); }
    catch (err) {
      return jsonResponse({ success: false, error: `Embedding failed (is the local proxy running on :5000?): ${err instanceof Error ? err.message : String(err)}. Nothing was saved.` }, 502);
    }

    // 2) PNG
    await ensureDir(PORTRAITS_DIR);
    await Deno.writeFile(join(PORTRAITS_DIR, `${name}.png`), bytes);

    // 3) Вектор: runtime (data/) + seed-data/
    const store = await getVectorStore();
    const type = vectorTypeFor(meta.gender);
    const id = shortUuid();
    const metadata = meta as unknown as Record<string, unknown>;
    await store.addVector(type, id, embedding, text, metadata);
    const seed = await readSeed(type);
    seed.push({ id, embedding, text, metadata });
    await writeSeed(type, seed);

    // 4) Checkpoint (для /game-roster) + память текущего процесса (для скоринга)
    await savePortraitMetadataToCheckpoint(`${name}.png`, meta);
    allPortraitOptions.push(meta);

    // 5) TS-источник — отложенно, после ответа (иначе --watch убьёт ответ)
    schedulePersist();

    return jsonResponse({ success: true, portrait: meta, vectorId: id, width, height, warnings, note: "Server reloads in ~1s to pick up the new source entry." });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

// POST /portrait-manager/delete { originalName }
export async function handlePortraitManagerDelete(req: Request): Promise<Response> {
  try {
    const body = await req.json().catch(() => null);
    const name = cleanName(body?.originalName);
    if (!name) return jsonResponse({ success: false, error: "Invalid originalName" }, 400);

    const idx = allPortraitOptions.findIndex((m) => m.originalName === name);
    const imagePath = join(PORTRAITS_DIR, `${name}.png`);
    const hadImage = await fileExists(imagePath);
    const store = await getVectorStore();
    let removedVectors = 0;
    for (const t of ["portraits-male", "portraits-female"] as VectorType[]) {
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
    if (idx < 0 && !hadImage && !hadCheckpoint && removedVectors === 0) {
      return jsonResponse({ success: false, error: `Portrait "${name}" not found anywhere` }, 404);
    }
    if (idx >= 0) allPortraitOptions.splice(idx, 1);
    if (hadImage) await Deno.remove(imagePath).catch(() => {});
    schedulePersist();
    return jsonResponse({ success: true, removedVectors, note: "Copies inside existing *.ltproj projects were NOT touched — running games keep working." });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

// POST /portrait-manager/auto-frame { imageBase64 } -> offsets (только 128x112)
export async function handlePortraitManagerAutoFrame(req: Request): Promise<Response> {
  const bytes = decodeBase64Image((await req.json().catch(() => null))?.imageBase64);
  if (!bytes) return jsonResponse({ success: false, error: "Missing or invalid imageBase64" }, 400);
  const tmp = await Deno.makeTempFile({ suffix: ".png" });
  try {
    await Deno.writeFile(tmp, bytes);
    const offsets = await autoFramePortrait(tmp);
    return jsonResponse({ success: true, ...offsets });
  } catch (err) {
    return jsonResponse({ success: false, error: err instanceof Error ? err.message : String(err) }, 400);
  } finally {
    await Deno.remove(tmp).catch(() => {});
  }
}