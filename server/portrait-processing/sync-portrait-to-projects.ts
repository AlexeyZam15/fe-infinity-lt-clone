// ============================================================================
// Синхронизация библиотеки портретов с копиями внутри *.ltproj.
//
// Библиотека:  server/assets/portraits/<name>.png
// Копия игры:  lt-maker-fork/<project>.ltproj/resources/portraits/<name>.png
//            + <project>.ltproj/resources/portraits/portraits.json (offsets)
//
// get-portrait.ts отдаёт КОПИЮ из проекта (приоритет над библиотекой), а движок
// читает её же — поэтому замена картинки в Portrait Manager обязана раскатываться
// в проекты, иначе игра и страница игры продолжают показывать старый арт.
//
// Ручной прогон: deno task portraits:sync-projects
// ============================================================================
import { join } from "@std/path";
import { ensureDir } from "@std/fs";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import type { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import { allPortraitOptions } from "./all-portrait-options.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");

function resolveLtMakerDir(): string {
  try {
    const p = getPathWithinLtMaker("");
    if (p && Deno.statSync(p).isDirectory) return p;
  } catch { /* fallback ниже */ }
  return join(Deno.cwd(), "..", "lt-maker-fork");
}
const LT_MAKER_DIR = resolveLtMakerDir();

export interface PortraitSyncResult {
  project: string;
  copied: boolean;
  offsetsUpdated: boolean;
  error?: string;
}

interface PortraitJsonRow {
  nid: string;
  blinking_offset?: [number, number];
  smiling_offset?: [number, number];
  info_offset?: number;
  [k: string]: unknown;
}

async function statOrNull(path: string): Promise<Deno.FileInfo | null> {
  try { return await Deno.stat(path); } catch { return null; }
}

async function listProjects(): Promise<string[]> {
  const out: string[] = [];
  try {
    for await (const entry of Deno.readDir(LT_MAKER_DIR)) {
      // каталоги-бэкапы (*.ltproj.bak.*) намеренно не трогаем
      if (entry.isDirectory && entry.name.endsWith(".ltproj")) out.push(entry.name);
    }
  } catch (err) {
    console.warn(`[portrait-sync] lt-maker dir unavailable (${LT_MAKER_DIR}):`, err);
  }
  return out.sort();
}

// Кэш portraits.json / units.json по mtime — bulk-синк не перечитывает их 300 раз
const rowsCache = new Map<string, { mtime: number; rows: Record<string, unknown>[] }>();

async function readRows(path: string): Promise<Record<string, unknown>[] | null> {
  const st = await statOrNull(path);
  if (!st?.isFile) return null;
  const mtime = st.mtime?.getTime() ?? 0;
  const hit = rowsCache.get(path);
  if (hit && hit.mtime === mtime) return hit.rows;
  try {
    const parsed = JSON.parse(await Deno.readTextFile(path));
    const rows = Array.isArray(parsed) ? parsed as Record<string, unknown>[] : [];
    rowsCache.set(path, { mtime, rows });
    return rows;
  } catch {
    return null;
  }
}

function portraitsDirOf(project: string): string {
  return join(LT_MAKER_DIR, project, "resources", "portraits");
}

/** Используется ли портрет в проекте: PNG / portraits.json / units.json. */
async function projectUsesPortrait(
  project: string,
  name: string,
): Promise<{ hasPng: boolean; registered: boolean }> {
  const png = await statOrNull(join(portraitsDirOf(project), `${name}.png`));
  if (png?.isFile) return { hasPng: true, registered: true };

  const rows = await readRows(join(portraitsDirOf(project), "portraits.json"));
  if (rows?.some((r) => r?.nid === name)) return { hasPng: false, registered: true };

  const units = await readRows(join(LT_MAKER_DIR, project, "game_data", "units.json"));
  if (units?.some((u) => u?.portrait_nid === name)) return { hasPng: false, registered: true };

  return { hasPng: false, registered: false };
}

/** Апсерт offsets в portraits.json проекта. Возвращает true, если файл изменён. */
async function upsertOffsets(
  project: string,
  name: string,
  meta: PortraitMetadata,
  createIfMissing: boolean,
): Promise<boolean> {
  const path = join(portraitsDirOf(project), "portraits.json");
  const rows = (await readRows(path)) ?? [];
  const idx = rows.findIndex((r) => r?.nid === name);
  if (idx < 0 && !createIfMissing) return false;

  const blink: [number, number] = meta.blinkingOffset ?? [0, 0];
  const smile: [number, number] = meta.smilingOffset ?? [0, 0];

  const next = rows.map((r) => ({ ...r })) as PortraitJsonRow[];
  if (idx >= 0) {
    const cur = next[idx];
    const same = JSON.stringify(cur.blinking_offset ?? null) === JSON.stringify(blink) &&
      JSON.stringify(cur.smiling_offset ?? null) === JSON.stringify(smile);
    if (same) return false;
    next[idx] = { ...cur, nid: name, blinking_offset: blink, smiling_offset: smile };
  } else {
    next.push({ nid: name, blinking_offset: blink, smiling_offset: smile, info_offset: 0 });
  }

  await ensureDir(portraitsDirOf(project));
  await Deno.writeTextFile(path, JSON.stringify(next, null, 2));
  rowsCache.delete(path);
  return true;
}

/**
 * Раскатывает библиотечный PNG (+ offsets) во все проекты, где портрет используется.
 * force=true — перезаписать копию безусловно (явная замена картинки пользователем).
 */
export async function syncPortraitToProjects(
  name: string,
  metadata?: PortraitMetadata | null,
  opts?: { force?: boolean },
): Promise<PortraitSyncResult[]> {
  const clean = name.trim().replace(/\.png$/i, "");
  if (!clean || /[\/\\]|\.\.|\0/.test(clean)) return [];

  const libPath = join(PORTRAITS_DIR, `${clean}.png`);
  const libStat = await statOrNull(libPath);
  if (!libStat?.isFile) return [];
  const libMtime = libStat.mtime?.getTime() ?? 0;

  const results: PortraitSyncResult[] = [];
  for (const project of await listProjects()) {
    const res: PortraitSyncResult = { project, copied: false, offsetsUpdated: false };
    try {
      const { hasPng, registered } = await projectUsesPortrait(project, clean);
      if (!hasPng && !registered) continue;

      const dest = join(portraitsDirOf(project), `${clean}.png`);
      const destStat = hasPng ? await statOrNull(dest) : null;
      const destMtime = destStat?.mtime?.getTime() ?? 0;
      const stale = !!opts?.force ||
        !destStat ||
        libMtime > destMtime ||
        (libMtime === destMtime && destStat.size !== libStat.size);

      if (stale) {
        await ensureDir(portraitsDirOf(project));
        await Deno.copyFile(libPath, dest);
        res.copied = true;
        console.log(`[portrait-sync] ${clean}.png → ${project}`);
      }
      if (metadata) {
        res.offsetsUpdated = await upsertOffsets(project, clean, metadata, res.copied);
        if (res.offsetsUpdated) console.log(`[portrait-sync] offsets → ${project}/portraits.json (${clean})`);
      }
      if (res.copied || res.offsetsUpdated) results.push(res);
    } catch (err) {
      res.error = err instanceof Error ? err.message : String(err);
      console.error(`[portrait-sync] ${project} failed for "${clean}":`, err);
      results.push(res);
    }
  }
  return results;
}

/** Разовая раскатка ВСЕЙ библиотеки (после накопленных расхождений). */
export async function syncAllPortraitsToProjects(): Promise<{
  portraits: number;
  projects: number;
  copied: string[];
  offsets: string[];
  errors: string[];
}> {
  const metaByName = new Map<string, PortraitMetadata>();
  for (const m of allPortraitOptions) metaByName.set(m.originalName, m);

  const names: string[] = [];
  try {
    for await (const e of Deno.readDir(PORTRAITS_DIR)) {
      if (e.isFile && e.name.toLowerCase().endsWith(".png")) names.push(e.name.replace(/\.png$/i, ""));
    }
  } catch (err) {
    console.error("[portrait-sync] cannot read library dir:", err);
  }

  const copied: string[] = [];
  const offsets: string[] = [];
  const errors: string[] = [];
  for (const name of names.sort()) {
    const results = await syncPortraitToProjects(name, metaByName.get(name) ?? null);
    for (const r of results) {
      if (r.error) errors.push(`${name} @ ${r.project}: ${r.error}`);
      if (r.copied) copied.push(`${name} → ${r.project}`);
      if (r.offsetsUpdated) offsets.push(`${name} → ${r.project}`);
    }
  }
  return { portraits: names.length, projects: (await listProjects()).length, copied, offsets, errors };
}

if (import.meta.main) {
  // CLI: подхватываем runtime-правки библиотеки перед раскаткой
  try {
    const { applyPortraitLibraryOverlay } = await import("./portrait-library-store.ts");
    applyPortraitLibraryOverlay();
  } catch { /* стор отсутствует — работаем по TS-источнику */ }

  const arg = Deno.args[0];
  if (arg && arg !== "all") {
    const name = arg.replace(/\.png$/i, "");
    const meta = allPortraitOptions.find((m) => m.originalName === name) ?? null;
    const results = await syncPortraitToProjects(name, meta, { force: true });
    if (results.length === 0) console.log(`[portrait-sync] "${name}" is not used by any project — nothing to do`);
    for (const r of results) {
      console.log(`[portrait-sync] ${r.project}: ${r.copied ? "PNG copied" : ""}${r.offsetsUpdated ? " offsets updated" : ""}${r.error ? " ERROR " + r.error : ""}`);
    }
  } else {
    const s = await syncAllPortraitsToProjects();
    console.log(`[portrait-sync] ${s.portraits} library portrait(s), ${s.projects} project(s)`);
    console.log(`[portrait-sync] PNG copied: ${s.copied.length}`);
    for (const c of s.copied) console.log("   " + c);
    console.log(`[portrait-sync] offsets updated: ${s.offsets.length}`);
    for (const o of s.offsets) console.log("   " + o);
    if (s.errors.length) {
      console.log(`[portrait-sync] ERRORS: ${s.errors.length}`);
      for (const e of s.errors) console.log("   " + e);
    }
  }
}