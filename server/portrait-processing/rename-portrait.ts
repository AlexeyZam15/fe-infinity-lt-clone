// ============================================================================
// Переименование портрета (nid) сквозь всю систему.
//
// Раньше менеджер запрещал rename («delete and re-add»), а UI молча откатывал
// правку имени в JSON-табе. Теперь имя — полноценное редактируемое поле.
//
// Что переносится:
//   • assets/portraits/<old>.png → <new>.png (+ originals/<old>.png);
//   • мета: оверлей/TS-источник, checkpoint (ключ "<name>.png"), added-dates;
//   • векторы: runtime + seed-data. ID и embedding ПЕРЕИСПОЛЬЗУЮТСЯ, текст
//     пересобирается — чистое переименование не требует прокси на :5000;
//   • каждый *.ltproj: PNG в resources/portraits/, nid в portraits.json
//     (offsets сохраняются), portrait_nid в units.json и ссылки в событиях
//     (add_portrait / remove_portrait / move_portrait / bop_portrait /
//     expression / speak) во всех _source, _source_original, _translations.
//
// Совпадения только ТОЧНЫЕ: юнит с таким же nid не пострадает, потому что
// в событиях проверяется ровно аргумент-идентификатор портрета.
// Ошибка в одном проекте не отменяет остальные — собирается в warnings.
// ============================================================================
import { join } from "@std/path";
import { ensureDir } from "@std/fs";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import type { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import type { VectorType } from "@/vector-db/types/vector-type.ts";
import { getVectorStore } from "@/vector-db/init.ts";
import shortUuid from "@/lib/short-uuid.ts";
import { allPortraitOptions } from "./all-portrait-options.ts";
import {
  applyPortraitLibraryOverlay,
  removePortraitFromLibrary,
  upsertPortraitInLibrary,
} from "./portrait-library-store.ts";
import {
  deletePortraitMetadataFromCheckpoint,
  savePortraitMetadataToCheckpoint,
} from "./portrait-metadata-checkpoint.ts";
import { invalidatePortraitImageCache } from "./library-portrait-image.ts";
import buildPortraitEmbeddingText from "./build-portrait-embedding-text.ts";
import { syncPortraitToProjects } from "./sync-portrait-to-projects.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const ORIGINALS_DIR = join(PORTRAITS_DIR, "originals");
const SEED_DIR = getPathWithinServer("vector-db/seed-data");
const ADDED_DATES_FILE = getPathWithinServer("data/portrait-checkpoints/portrait-added-dates.json");
const PORTRAIT_VECTOR_TYPES: VectorType[] = ["portraits-male", "portraits-female"];

// Команды движка, у которых ПЕРВЫЙ аргумент — идентификатор портрета.
const PORTRAIT_ARG_COMMANDS = new Set([
  "add_portrait",
  "remove_portrait",
  "move_portrait",
  "bop_portrait",
  "expression",
  "change_portrait",
  "speak",
]);

export interface ProjectRenameResult {
  project: string;
  png: boolean;
  portraitsJson: boolean;
  units: number;
  events: number;
  error?: string;
}

export interface PortraitRenameReport {
  from: string;
  to: string;
  libraryPng: boolean;
  originalPng: boolean;
  vectors: number;
  projects: ProjectRenameResult[];
  warnings: string[];
}

function resolveLtMakerDir(): string {
  try {
    const p = getPathWithinLtMaker("");
    if (p && Deno.statSync(p).isDirectory) return p;
  } catch { /* fallback ниже */ }
  return join(Deno.cwd(), "..", "lt-maker-fork");
}
const LT_MAKER_DIR = resolveLtMakerDir();

export function cleanPortraitName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\.png$/i, "");
  if (!name || /[\/\\]|\.\.|\0/.test(name)) return null;
  return name;
}

async function fileExists(path: string): Promise<boolean> {
  try { await Deno.stat(path); return true; } catch { return false; }
}

async function moveFile(from: string, to: string): Promise<boolean> {
  if (!(await fileExists(from))) return false;
  await ensureDir(join(to, ".."));
  try {
    await Deno.rename(from, to);
    return true;
  } catch {
    // Windows: файл может держать индексатор/антивирус — копия + удаление
    await Deno.copyFile(from, to);
    await Deno.remove(from).catch(() => {});
    return true;
  }
}

async function readJsonArray<T>(path: string): Promise<T[] | null> {
  try {
    const parsed = JSON.parse(await Deno.readTextFile(path));
    return Array.isArray(parsed) ? parsed as T[] : null;
  } catch {
    return null;
  }
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await Deno.writeTextFile(path, JSON.stringify(value, null, 2));
}

async function readSeed(type: VectorType): Promise<Record<string, unknown>[]> {
  try { return JSON.parse(await Deno.readTextFile(join(SEED_DIR, `${type}.json`))); } catch { return []; }
}

async function writeSeed(type: VectorType, rows: Record<string, unknown>[]): Promise<void> {
  await Deno.writeTextFile(join(SEED_DIR, `${type}.json`), JSON.stringify(rows, null, 2));
}

/**
 * Меняет только аргумент-идентификатор портрета (индекс 1) и только при ТОЧНОМ
 * совпадении. Остальная часть строки склеивается обратно без изменений.
 */
function rewritePortraitLines(
  lines: unknown,
  oldNid: string,
  newNid: string,
): { lines: string[]; hits: number } | null {
  if (!Array.isArray(lines)) return null;
  let hits = 0;
  const out = lines.map((line) => {
    if (typeof line !== "string") return String(line ?? "");
    const parts = line.split(";");
    const cmd = parts[0]?.trim().toLowerCase();
    if (!cmd || !PORTRAIT_ARG_COMMANDS.has(cmd)) return line;
    if (parts.length < 2 || parts[1]?.trim() !== oldNid) return line;
    parts[1] = newNid;
    hits++;
    return parts.join(";");
  });
  return hits ? { lines: out, hits } : null;
}

interface EventRow {
  _source?: string[];
  _source_original?: string[];
  _translations?: Record<string, string[]>;
  [k: string]: unknown;
}

async function renameInProject(
  project: string,
  oldNid: string,
  newNid: string,
): Promise<ProjectRenameResult> {
  const res: ProjectRenameResult = { project, png: false, portraitsJson: false, units: 0, events: 0 };
  const portraitsDir = join(LT_MAKER_DIR, project, "resources", "portraits");

  // 1) PNG
  res.png = await moveFile(join(portraitsDir, `${oldNid}.png`), join(portraitsDir, `${newNid}.png`));

  // 2) portraits.json — nid меняем, offsets/info_offset сохраняем
  const manifestPath = join(portraitsDir, "portraits.json");
  const rows = await readJsonArray<Record<string, unknown>>(manifestPath);
  if (rows) {
    let touched = false;
    const next = rows.map((r) => {
      if (r?.nid !== oldNid) return r;
      touched = true;
      return { ...r, nid: newNid };
    });
    if (touched) {
      await writeJson(manifestPath, next);
      res.portraitsJson = true;
    }
  }

  // 3) units.json — portrait_nid
  const unitsPath = join(LT_MAKER_DIR, project, "game_data", "units.json");
  const units = await readJsonArray<Record<string, unknown>>(unitsPath);
  if (units) {
    let count = 0;
    const next = units.map((u) => {
      if (u?.portrait_nid !== oldNid) return u;
      count++;
      return { ...u, portrait_nid: newNid };
    });
    if (count) {
      await writeJson(unitsPath, next);
      res.units = count;
    }
  }

  // 4) events.json — ссылки на портрет в командах (канон, перевод, оригинал)
  const eventsPath = join(LT_MAKER_DIR, project, "game_data", "events.json");
  const events = await readJsonArray<EventRow>(eventsPath);
  if (events) {
    let changedEvents = 0;
    const next = events.map((ev) => {
      if (!ev || typeof ev !== "object") return ev;
      let touched = false;
      const copy: EventRow = { ...ev };

      const main = rewritePortraitLines(ev._source, oldNid, newNid);
      if (main) { copy._source = main.lines; touched = true; }

      const canon = rewritePortraitLines(ev._source_original, oldNid, newNid);
      if (canon) { copy._source_original = canon.lines; touched = true; }

      if (ev._translations && typeof ev._translations === "object") {
        const tr: Record<string, string[]> = { ...ev._translations };
        for (const [lang, lines] of Object.entries(ev._translations)) {
          const r = rewritePortraitLines(lines, oldNid, newNid);
          if (r) { tr[lang] = r.lines; touched = true; }
        }
        if (touched) copy._translations = tr;
      }

      if (!touched) return ev;
      changedEvents++;
      return copy;
    });
    if (changedEvents) {
      await writeJson(eventsPath, next);
      res.events = changedEvents;
    }
  }

  return res;
}

/**
 * Полное переименование. baseMeta — ТЕКУЩАЯ мета библиотеки (со старым именем).
 * Бросает только на невалидном вводе/коллизии; ошибки проектов — в warnings.
 */
export async function renamePortrait(
  oldName: string,
  newName: string,
  baseMeta: PortraitMetadata,
): Promise<PortraitRenameReport> {
  const from = cleanPortraitName(oldName);
  const to = cleanPortraitName(newName);
  if (!from || !to) throw new Error("Invalid portrait name.");
  if (from === to) throw new Error("The new name is identical to the current one.");

  applyPortraitLibraryOverlay();
  if (allPortraitOptions.some((m) => m.originalName === to)) {
    throw new Error(`Portrait "${to}" already exists in the library — pick another name.`);
  }
  if (await fileExists(join(PORTRAITS_DIR, `${to}.png`))) {
    throw new Error(`A PNG named "${to}.png" already exists in the library — pick another name.`);
  }

  const report: PortraitRenameReport = {
    from, to,
    libraryPng: false,
    originalPng: false,
    vectors: 0,
    projects: [],
    warnings: [],
  };

  const newMeta: PortraitMetadata = { ...baseMeta, originalName: to };

  // --- 1. Файлы библиотеки -------------------------------------------------
  report.libraryPng = await moveFile(
    join(PORTRAITS_DIR, `${from}.png`),
    join(PORTRAITS_DIR, `${to}.png`),
  );
  report.originalPng = await moveFile(
    join(ORIGINALS_DIR, `${from}.png`),
    join(ORIGINALS_DIR, `${to}.png`),
  );
  invalidatePortraitImageCache(from);
  invalidatePortraitImageCache(to);

  // --- 2. Векторы: id + embedding переиспользуем, текст пересобираем -------
  const text = buildPortraitEmbeddingText(newMeta);
  const store = await getVectorStore();
  for (const type of PORTRAIT_VECTOR_TYPES) {
    const idx = store.vectors[type].findIndex((v) => v.metadata?.originalName === from);
    if (idx < 0) continue;
    const vector = store.vectors[type][idx];
    const id = typeof vector.id === "string" ? vector.id : shortUuid();
    const embedding = Array.isArray(vector.embedding) ? vector.embedding as number[] : null;

    store.vectors[type].splice(idx, 1);
    await store.saveVectors(type);
    let seed = await readSeed(type);
    seed = seed.filter((v) => (v.metadata as Record<string, unknown> | undefined)?.originalName !== from);

    if (embedding) {
      const metadata = newMeta as unknown as Record<string, unknown>;
      await store.addVector(type, id, embedding, text, metadata);
      seed.push({ id, embedding, text, metadata });
      report.vectors++;
    } else {
      report.warnings.push(`⚠ Vector for "${from}" had no embedding — it will be re-created on save.`);
    }
    await writeSeed(type, seed);
  }

  // --- 3. Checkpoint + дата добавления ------------------------------------
  await savePortraitMetadataToCheckpoint(`${to}.png`, newMeta);
  await deletePortraitMetadataFromCheckpoint(`${from}.png`);
  try {
    const raw = JSON.parse(await Deno.readTextFile(ADDED_DATES_FILE));
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const dates = raw as Record<string, string>;
      if (dates[from] && !dates[to]) {
        dates[to] = dates[from];
        delete dates[from];
        await Deno.writeTextFile(ADDED_DATES_FILE, JSON.stringify(dates, null, 2));
      }
    }
  } catch { /* файла нет — не критично */ }

  // --- 4. Библиотека (оверлей + автоэкспорт TS) ---------------------------
  removePortraitFromLibrary(from);
  upsertPortraitInLibrary(newMeta);

  // --- 5. Проекты ---------------------------------------------------------
  let projects: string[] = [];
  try {
    for await (const entry of Deno.readDir(LT_MAKER_DIR)) {
      if (entry.isDirectory && entry.name.endsWith(".ltproj")) projects.push(entry.name);
    }
  } catch (err) {
    report.warnings.push(`⚠ Cannot scan lt-maker projects: ${err instanceof Error ? err.message : String(err)}`);
  }
  projects = projects.sort();

  for (const project of projects) {
    try {
      const r = await renameInProject(project, from, to);
      if (r.png || r.portraitsJson || r.units || r.events) {
        report.projects.push(r);
        console.log(
          `[portrait-rename] ${project}: ${r.png ? "PNG " : ""}${r.portraitsJson ? "manifest " : ""}` +
          `${r.units} unit(s), ${r.events} event(s) → "${to}"`,
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      report.projects.push({ project, png: false, portraitsJson: false, units: 0, events: 0, error: message });
      report.warnings.push(`⚠ ${project}: rename failed — ${message}`);
      console.error(`[portrait-rename] ${project} failed:`, err);
    }
  }

  // --- 6. Само-лечение: доставить PNG туда, где он числится, но отсутствовал
  try {
    await syncPortraitToProjects(to, newMeta, { force: true });
  } catch (err) {
    report.warnings.push(`⚠ Project sync after rename failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  console.log(`[portrait-rename] "${from}" → "${to}" (${report.vectors} vector(s), ${report.projects.length} project(s))`);
  return report;
}

/** Человекочитаемые строки для ответа менеджера. */
export function renameReportLines(report: PortraitRenameReport): string[] {
  const bits: string[] = [];
  if (report.libraryPng) bits.push("library PNG");
  if (report.originalPng) bits.push("original backup");
  if (report.vectors) bits.push(`${report.vectors} vector(s)`);
  bits.push("metadata + checkpoint");
  const lines = [`Renamed "${report.from}" → "${report.to}": ${bits.join(", ")}.`];
  for (const p of report.projects) {
    if (p.error) continue;
    const parts: string[] = [];
    if (p.png) parts.push("PNG");
    if (p.portraitsJson) parts.push("portraits.json");
    if (p.units) parts.push(`${p.units} unit(s)`);
    if (p.events) parts.push(`${p.events} event(s)`);
    if (parts.length) lines.push(`${p.project}: ${parts.join(", ")} re-pointed.`);
  }
  return lines;
}