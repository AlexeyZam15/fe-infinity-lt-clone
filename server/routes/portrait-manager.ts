// Portrait Manager: add / update / delete / assign / image / pick-file.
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
import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { getGameByNid, insertGame } from "@/db/games.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const SEED_DIR = getPathWithinServer("vector-db/seed-data");
const CHECKPOINT_FILE = getPathWithinServer("data/portrait-checkpoints/portrait-metadata.json");
const ADDED_DATES_FILE = getPathWithinServer("data/portrait-checkpoints/portrait-added-dates.json");
const PORTRAIT_VECTOR_TYPES: VectorType[] = ["portraits-male", "portraits-female"];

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
function bytesToBase64(buf: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}
function vectorTypeFor(gender: string): VectorType {
  return gender === "male" ? "portraits-male" : "portraits-female";
}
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

// GET /portrait-manager/list
export async function handlePortraitManagerList(): Promise<Response> {
  try {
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
        try {
          const st = await Deno.stat(join(PORTRAITS_DIR, `${name}.png`));
          if (st.isFile) { hasImage = true; mtimeMs = st.mtime?.getTime() ?? null; }
        } catch { /* no png */ }
        const addedAt = addedDates[name] ?? (mtimeMs !== null ? new Date(mtimeMs).toISOString() : null);
        return { ...e, hasImage, hasVector: vectorNames.has(name), addedAt };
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
    if (allPortraitOptions.some((m) => m.originalName === name)) return jsonResponse({ success: false, error: `Portrait "${name}" already exists — delete it first or use Edit` }, 409);
    const bytes = decodeBase64Image(body.imageBase64);
    if (!bytes) return jsonResponse({ success: false, error: "Missing or invalid imageBase64 (max 4 MB)" }, 400);
    let width = 0, height = 0;
    try { const img = await Image.decode(bytes); width = img.width; height = img.height; }
    catch { return jsonResponse({ success: false, error: "Cannot decode image — upload a valid PNG" }, 400); }
    const warnings: string[] = [];
    if (!(width === 128 && height === 112) && !(width === 96 && height === 80)) warnings.push(`Image is ${width}x${height}; expected 128x112 atlas or 96x80 single frame.`);
    const text = buildPortraitEmbeddingText(meta);
    let embedding: number[];
    try { embedding = await createEmbedding({ text }); }
    catch (err) { return jsonResponse({ success: false, error: `Embedding failed (is the local proxy running on :5000?): ${err instanceof Error ? err.message : String(err)}. Nothing was saved.` }, 502); }
    await ensureDir(PORTRAITS_DIR);
    await Deno.writeFile(join(PORTRAITS_DIR, `${name}.png`), bytes);
    const store = await getVectorStore();
    const type = vectorTypeFor(meta.gender);
    const id = shortUuid();
    const metadata = meta as unknown as Record<string, unknown>;
    await store.addVector(type, id, embedding, text, metadata);
    const seed = await readSeed(type);
    seed.push({ id, embedding, text, metadata });
    await writeSeed(type, seed);
    await savePortraitMetadataToCheckpoint(`${name}.png`, meta);
    allPortraitOptions.push(meta);
    try { const d = await readAddedDates(); d[name] = new Date().toISOString(); await writeAddedDates(d); } catch (e) { console.warn("[portrait-manager] addedAt:", e); }
    schedulePersist();
    return jsonResponse({ success: true, portrait: meta, vectorId: id, width, height, warnings, note: "Server reloads in ~1s." });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

// POST /portrait-manager/update
export async function handlePortraitManagerUpdate(req: Request): Promise<Response> {
  try {
    const body = await req.json().catch(() => null);
    if (!body) return jsonResponse({ success: false, error: "Invalid JSON body" }, 400);
    const name = cleanName(body.originalName);
    if (!name) return jsonResponse({ success: false, error: "Invalid originalName" }, 400);
    const parsed = PortraitMetadataSchema.safeParse(body.metadata);
    if (!parsed.success) return jsonResponse({ success: false, error: "Invalid metadata: " + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, 400);
    const meta = parsed.data;
    if (cleanName(meta.originalName) !== name) return jsonResponse({ success: false, error: "Renaming is not supported — delete and re-add" }, 400);
    meta.originalName = name;
    const idx = allPortraitOptions.findIndex((m) => m.originalName === name);
    const imagePath = join(PORTRAITS_DIR, `${name}.png`);
    const hadImage = await fileExists(imagePath);
    if (idx < 0 && !hadImage && !(await findLibraryMetadata(name))) return jsonResponse({ success: false, error: `Portrait "${name}" not found` }, 404);
    const warnings: string[] = [];
    let bytes: Uint8Array | null = null;
    let width = 0, height = 0;
    if (typeof body.imageBase64 === "string" && body.imageBase64.length > 0) {
      bytes = decodeBase64Image(body.imageBase64);
      if (!bytes) return jsonResponse({ success: false, error: "Invalid imageBase64 (max 4 MB)" }, 400);
      try { const img = await Image.decode(bytes); width = img.width; height = img.height; }
      catch { return jsonResponse({ success: false, error: "Cannot decode image" }, 400); }
      if (!(width === 128 && height === 112) && !(width === 96 && height === 80)) warnings.push(`Image is ${width}x${height}; expected 128x112 or 96x80.`);
    } else if (!hadImage) warnings.push("No PNG and no new image — saved metadata only.");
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
    if (bytes) { await ensureDir(PORTRAITS_DIR); await Deno.writeFile(imagePath, bytes); }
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
    if (idx >= 0) allPortraitOptions[idx] = meta; else allPortraitOptions.push(meta);
    schedulePersist();
    return jsonResponse({ success: true, portrait: meta, width: width || undefined, height: height || undefined, warnings, note: "Server reloads in ~1s. Game projects keep old copies." });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

// POST /portrait-manager/delete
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
    if (idx < 0 && !hadImage && !hadCheckpoint && removedVectors === 0) return jsonResponse({ success: false, error: `Portrait "${name}" not found` }, 404);
    if (idx >= 0) allPortraitOptions.splice(idx, 1);
    if (hadImage) await Deno.remove(imagePath).catch(() => {});
    try { const d = await readAddedDates(); if (d[name]) { delete d[name]; await writeAddedDates(d); } } catch (e) { console.warn("[portrait-manager] addedAt:", e); }
    schedulePersist();
    return jsonResponse({ success: true, removedVectors, note: "Copies inside *.ltproj NOT touched." });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

// POST /portrait-manager/auto-frame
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

// GET /portrait-manager/image?name=X — raw PNG (no crop)
export async function handlePortraitManagerImage(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const name = cleanName(url.searchParams.get("name"));
  if (!name) return jsonResponse({ success: false, error: "Invalid name" }, 400);
  try {
    const bytes = await Deno.readFile(join(PORTRAITS_DIR, `${name}.png`));
    return new Response(bytes, { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
  } catch {
    return jsonResponse({ success: false, error: `PNG for "${name}" not found` }, 404);
  }
}

// ============================================================================
// 🆕 POST /portrait-manager/pick-file
// Spawns the NATIVE Windows OpenFileDialog with InitialDirectory = the portraits
// folder, so the OS dialog starts THERE even from a plain browser (the server
// runs on the same machine). Returns { canceled, filePath, fileName, base64 }.
// Non-Windows → { unsupported:true } so the client falls back to the FS API.
// ============================================================================
export async function handlePortraitManagerPickFile(): Promise<Response> {
  if (Deno.build.os !== "windows") {
    return jsonResponse({ success: true, unsupported: true });
  }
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
      stdout: "piped",
      stderr: "piped",
    });
    const { stdout } = await cmd.output();
    const filePath = new TextDecoder().decode(stdout).trim();
    if (!filePath) return jsonResponse({ success: true, canceled: true });
    const bytes = await Deno.readFile(filePath);
    const fileName = filePath.split(/[\\/]/).pop() || "portrait.png";
    return jsonResponse({ success: true, canceled: false, filePath, fileName, base64: bytesToBase64(bytes) });
  } catch (err) {
    console.error("[portrait-manager] pick-file failed:", err);
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

// POST /portrait-manager/assign
interface UnitJsonRow { nid?: string; portrait_nid?: string; [k: string]: unknown }
interface PortraitJsonRow { nid: string; blinking_offset: [number, number]; smiling_offset: [number, number]; info_offset: number; [k: string]: unknown }
export async function handlePortraitManagerAssign(req: Request): Promise<Response> {
  try {
    const body = await req.json().catch(() => null);
    if (!body) return jsonResponse({ success: false, error: "Invalid JSON body" }, 400);
    const directory = typeof body.directory === "string" ? body.directory.trim() : "";
    if (!directory || !directory.endsWith(".ltproj") || directory.includes("..") || directory.includes("/") || directory.includes("\\")) return jsonResponse({ success: false, error: "Invalid directory" }, 400);
    const unitNid = typeof body.unitNid === "string" ? body.unitNid.trim() : "";
    if (!unitNid || /[\/\\]|\.\.|\0/.test(unitNid)) return jsonResponse({ success: false, error: "Invalid unitNid" }, 400);
    const name = cleanName(body.portraitName);
    if (!name) return jsonResponse({ success: false, error: "Invalid portraitName" }, 400);
    const projectPath = getPathWithinLtMaker(directory);
    try { const st = await Deno.stat(projectPath); if (!st.isDirectory) throw new Error(); } catch { return jsonResponse({ success: false, error: `Project "${directory}" not found` }, 404); }
    const libraryPng = join(PORTRAITS_DIR, `${name}.png`);
    if (!(await fileExists(libraryPng))) return jsonResponse({ success: false, error: `Portrait "${name}" has no PNG` }, 404);
    const meta = await findLibraryMetadata(name);
    const blinkingOffset: [number, number] = meta?.blinkingOffset ?? [0, 0];
    const smilingOffset: [number, number] = meta?.smilingOffset ?? [0, 0];
    const unitsPath = getPathWithinLtMaker(`${directory}/game_data/units.json`);
    let units: UnitJsonRow[];
    try { const p = JSON.parse(await Deno.readTextFile(unitsPath)); if (!Array.isArray(p)) throw new Error(); units = p; }
    catch (err) { return jsonResponse({ success: false, error: `Cannot read units.json: ${err}` }, 404); }
    const unit = units.find((u) => u?.nid === unitNid);
    if (!unit) return jsonResponse({ success: false, error: `Unit "${unitNid}" not found` }, 404);
    const previousPortraitNid = typeof unit.portrait_nid === "string" ? unit.portrait_nid : null;
    if (previousPortraitNid === name) return jsonResponse({ success: true, unchanged: true, portraitNid: name, metadata: meta ?? null, gameUpdated: false, previousPortraitNid });
    const destDir = getPathWithinLtMaker(`${directory}/resources/portraits`);
    await ensureDir(destDir);
    await Deno.copyFile(libraryPng, join(destDir, `${name}.png`));
    const portraitsJsonPath = join(destDir, "portraits.json");
    const entry: PortraitJsonRow = { nid: name, blinking_offset: blinkingOffset, smiling_offset: smilingOffset, info_offset: 0 };
    let rows: PortraitJsonRow[] = [];
    try { const p = JSON.parse(await Deno.readTextFile(portraitsJsonPath)); if (Array.isArray(p)) rows = p; } catch { /* create */ }
    const ri = rows.findIndex((p) => p?.nid === name);
    if (ri >= 0) rows[ri] = { ...rows[ri], ...entry }; else rows.push(entry);
    await Deno.writeTextFile(portraitsJsonPath, JSON.stringify(rows, null, 2));
    unit.portrait_nid = name;
    await Deno.writeTextFile(unitsPath, JSON.stringify(units, null, 2));
    let gameUpdated = false;
    const gameNid = typeof body.gameNid === "string" ? body.gameNid.trim() : "";
    if (gameNid) {
      try {
        const game = getGameByNid(gameNid);
        if (game) {
          for (const c of game.characters ?? []) {
            if (c?.unitData?.nid === unitNid || c?.characterIdea?.firstName === unitNid) {
              c.unitData = { ...c.unitData, portrait_nid: name };
              if (meta) c.portraitMetadata = meta;
            }
          }
          const used = new Set(game.usedPortraits ?? []);
          used.add(name);
          if (previousPortraitNid && previousPortraitNid !== name) {
            const still = (game.characters ?? []).some((c) => c?.unitData?.portrait_nid === previousPortraitNid || c?.portraitMetadata?.originalName === previousPortraitNid);
            if (!still) used.delete(previousPortraitNid);
          }
          game.usedPortraits = [...used];
          insertGame(game);
          gameUpdated = true;
        }
      } catch (err) { console.error("[portrait-manager] DB assign:", err); }
    }
    return jsonResponse({ success: true, portraitNid: name, metadata: meta ?? null, gameUpdated, previousPortraitNid });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}