// ============================================================================
// Диагностика и починка ссылок на портреты во всех *.ltproj.
//
// Закрывает отказы «портрет подменился иконкой класса» и «мини-иконки нет».
// Каталог портретов в движке строится ПО МАНИФЕСТУ (portraits.json) и требует
// валидный PNG на диске: одна отсутствующая/битая запись ломает загрузку, и
// ВСЕ юниты начинают падать в ветку Generic class portrait.
//
// 🆕 Проверка больше НЕ зависит от units.json:
//   • units.json нечитаем (шаблон default.ltproj) → это NOTE, не error, и
//     проверка манифеста/PNG всё равно выполняется (раньше был early return,
//     из-за чего шаблон — источник всех новых игр — вообще не проверялся);
//   • валидность PNG проверяется по сигнатуре + IHDR + IEND, а не по факту
//     существования файла: 0-байтовый или обрезанный PNG тоже ломает каталог;
//   • «сироты» — PNG лежит в resources/portraits, но строки в манифесте нет —
//     регистрируются (движок такой файл не видит вообще);
//   • источник восстановления тоже валидируется: битый файл библиотеки не
//     раскатывается по проектам, берётся originals/ или другой проект.
//
//   deno run --allow-all portrait-processing/repair-portrait-refs.ts --dry-run
//   deno run --allow-all portrait-processing/repair-portrait-refs.ts
//   deno run --allow-all portrait-processing/repair-portrait-refs.ts _game.ltproj
//   deno run --allow-all portrait-processing/repair-portrait-refs.ts --no-register-orphans
// ============================================================================
import { join } from "@std/path";
import { ensureDir } from "@std/fs";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import type { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import { allPortraitOptions } from "./all-portrait-options.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const ORIGINALS_DIR = join(PORTRAITS_DIR, "originals");

function resolveLtMakerDir(): string {
  try {
    const p = getPathWithinLtMaker("");
    if (p && Deno.statSync(p).isDirectory) return p;
  } catch { /* fallback ниже */ }
  return join(Deno.cwd(), "..", "lt-maker-fork");
}
const LT_MAKER_DIR = resolveLtMakerDir();

const DRY_RUN = Deno.args.includes("--dry-run");
const REGISTER_ORPHANS = !Deno.args.includes("--no-register-orphans");
const ONLY_PROJECT = Deno.args.find((a) => a.endsWith(".ltproj")) ?? null;

interface PortraitRow {
  nid: string;
  blinking_offset?: [number, number];
  smiling_offset?: [number, number];
  info_offset?: number;
  [k: string]: unknown;
}

interface Integrity { ok: boolean; reason?: string; size: number }

async function isFile(path: string): Promise<boolean> {
  try { return (await Deno.stat(path)).isFile; } catch { return false; }
}

/** PNG цел? сигнатура + IHDR первым чанком + ненулевой размер + IEND в хвосте. */
async function pngIntegrity(path: string): Promise<Integrity> {
  let f: Deno.FsFile | null = null;
  try {
    f = await Deno.open(path, { read: true });
    const st = await f.stat();
    if (!st.isFile) return { ok: false, reason: "not a file", size: 0 };
    if (st.size < 33) return { ok: false, reason: `too small (${st.size} B)`, size: st.size };

    const head = new Uint8Array(24);
    if (await f.read(head) !== 24) return { ok: false, reason: "truncated header", size: st.size };
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (let i = 0; i < sig.length; i++) {
      if (head[i] !== sig[i]) return { ok: false, reason: "bad PNG signature", size: st.size };
    }
    if (String.fromCharCode(head[12], head[13], head[14], head[15]) !== "IHDR") {
      return { ok: false, reason: "first chunk is not IHDR", size: st.size };
    }
    const w = ((head[16] << 24) | (head[17] << 16) | (head[18] << 8) | head[19]) >>> 0;
    const h = ((head[20] << 24) | (head[21] << 16) | (head[22] << 8) | head[23]) >>> 0;
    if (!w || !h) return { ok: false, reason: "zero size in IHDR", size: st.size };

    const tailLen = Math.min(64, st.size);
    await f.seek(-tailLen, Deno.SeekMode.End);
    const tail = new Uint8Array(tailLen);
    const n = (await f.read(tail)) ?? 0;
    let found = false;
    for (let i = 0; i + 3 < n; i++) {
      if (tail[i] === 0x49 && tail[i + 1] === 0x45 && tail[i + 2] === 0x4e && tail[i + 3] === 0x44) {
        found = true;
        break;
      }
    }
    if (!found) return { ok: false, reason: "no IEND chunk (truncated)", size: st.size };
    return { ok: true, size: st.size };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err), size: 0 };
  } finally {
    try { f?.close(); } catch { /* already closed */ }
  }
}

async function readArray<T>(path: string): Promise<T[] | null> {
  try {
    const parsed = JSON.parse(await Deno.readTextFile(path));
    return Array.isArray(parsed) ? parsed as T[] : null;
  } catch {
    return null;
  }
}

async function writeJson(path: string, value: unknown): Promise<void> {
  if (DRY_RUN) return;
  await ensureDir(join(path, ".."));
  const tmp = `${path}.tmp`;
  await Deno.writeTextFile(tmp, JSON.stringify(value, null, 2));
  try { await Deno.rename(tmp, path); } catch { await Deno.copyFile(tmp, path); await Deno.remove(tmp).catch(() => {}); }
}

async function listProjects(): Promise<string[]> {
  const out: string[] = [];
  try {
    for await (const e of Deno.readDir(LT_MAKER_DIR)) {
      if (e.isDirectory && e.name.endsWith(".ltproj")) out.push(e.name);
    }
  } catch (err) {
    console.error(`[portrait-repair] cannot read ${LT_MAKER_DIR}:`, err);
  }
  return out.sort();
}

function portraitsDirOf(project: string): string {
  return join(LT_MAKER_DIR, project, "resources", "portraits");
}

function metaFor(nid: string): PortraitMetadata | null {
  return allPortraitOptions.find((m) => m.originalName === nid) ?? null;
}

function offsetsFor(nid: string): { blink: [number, number]; smile: [number, number] } {
  const meta = metaFor(nid);
  const isStatic = meta?.staticPortrait === true;
  return {
    blink: isStatic ? [0, 0] : (meta?.blinkingOffset ?? [0, 0]),
    smile: isStatic ? [0, 0] : (meta?.smilingOffset ?? [0, 0]),
  };
}

/** Первый ЦЕЛЫЙ источник PNG для nid. */
async function findPngSource(
  nid: string,
  projects: string[],
  excludeProject: string,
): Promise<{ path: string; label: string } | null> {
  const candidates: Array<{ path: string; label: string }> = [
    { path: join(PORTRAITS_DIR, `${nid}.png`), label: "library" },
    { path: join(ORIGINALS_DIR, `${nid}.png`), label: "library/originals" },
  ];
  for (const project of projects) {
    if (project === excludeProject) continue;
    candidates.push({ path: join(portraitsDirOf(project), `${nid}.png`), label: project });
  }
  for (const c of candidates) {
    if (!(await isFile(c.path))) continue;
    const check = await pngIntegrity(c.path);
    if (check.ok) return c;
  }
  return null;
}

interface ProjectReport {
  project: string;
  unitsChecked: number;
  pngRestored: string[];
  pngReplaced: string[];
  manifestAdded: string[];
  orphansRegistered: string[];
  unfixable: string[];
  notes: string[];
  errors: string[];
}

async function repairProject(project: string, projects: string[]): Promise<ProjectReport> {
  const report: ProjectReport = {
    project,
    unitsChecked: 0,
    pngRestored: [],
    pngReplaced: [],
    manifestAdded: [],
    orphansRegistered: [],
    unfixable: [],
    notes: [],
    errors: [],
  };

  const dir = portraitsDirOf(project);
  const manifestPath = join(dir, "portraits.json");
  const unitsPath = join(LT_MAKER_DIR, project, "game_data", "units.json");

  // 🆕 units.json не читается — НЕ выходим: манифест и PNG всё равно проверяем.
  const units = await readArray<{ nid?: string; portrait_nid?: string }>(unitsPath);
  if (!units) {
    report.notes.push("units.json missing / not an array (template project?) — verifying manifest and PNG files only");
  }

  const manifestExists = await isFile(manifestPath);
  let rows = (await readArray<PortraitRow>(manifestPath)) ?? [];
  if (!manifestExists) report.notes.push("portraits.json missing — will be created");
  else if (!(await readArray<PortraitRow>(manifestPath))) report.errors.push("portraits.json is not an array — treated as empty");
  let manifestDirty = false;

  const needed = new Set<string>();
  for (const u of units ?? []) {
    const nid = typeof u?.portrait_nid === "string" ? u.portrait_nid.trim() : "";
    if (!nid || /[\/\\]|\.\.|\0/.test(nid)) continue;
    report.unitsChecked++;
    needed.add(nid);
  }
  for (const r of rows) {
    if (typeof r?.nid === "string" && r.nid) needed.add(r.nid);
  }

  // 🆕 PNG на диске без строки манифеста движок не видит вообще.
  if (REGISTER_ORPHANS) {
    try {
      for await (const e of Deno.readDir(dir)) {
        if (!e.isFile || !e.name.toLowerCase().endsWith(".png")) continue;
        const nid = e.name.replace(/\.png$/i, "");
        if (!nid || needed.has(nid)) continue;
        const check = await pngIntegrity(join(dir, e.name));
        if (!check.ok) {
          report.errors.push(`orphan PNG "${nid}" is broken (${check.reason}) — left untouched`);
          continue;
        }
        needed.add(nid);
        report.orphansRegistered.push(nid);
      }
    } catch {
      report.notes.push("resources/portraits directory absent — nothing to scan for orphans");
    }
  }

  for (const nid of [...needed].sort()) {
    try {
      const pngPath = join(dir, `${nid}.png`);
      const exists = await isFile(pngPath);
      const check = exists ? await pngIntegrity(pngPath) : { ok: false, reason: "missing", size: 0 };
      const rowIdx = rows.findIndex((r) => r?.nid === nid);

      if (!check.ok) {
        const src = await findPngSource(nid, projects, project);
        if (!src) {
          report.unfixable.push(`${nid} (${check.reason})`);
          continue;
        }
        if (!DRY_RUN) {
          await ensureDir(dir);
          await Deno.copyFile(src.path, pngPath);
        }
        if (exists) report.pngReplaced.push(`${nid} (${check.reason}) ← ${src.label}`);
        else report.pngRestored.push(`${nid} ← ${src.label}`);
      }

      if (rowIdx < 0) {
        const { blink, smile } = offsetsFor(nid);
        rows = [...rows, { nid, blinking_offset: blink, smiling_offset: smile, info_offset: 0 }];
        manifestDirty = true;
        report.manifestAdded.push(nid);
      }
    } catch (err) {
      report.errors.push(`${nid}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (manifestDirty || (!manifestExists && rows.length)) {
    try {
      await writeJson(manifestPath, rows);
    } catch (err) {
      report.errors.push(`portraits.json write failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return report;
}

// ---------------------------------------------------------------------------
try {
  const { applyPortraitLibraryOverlay } = await import("./portrait-library-store.ts");
  applyPortraitLibraryOverlay();
} catch { /* работаем по TS-источнику */ }

const projects = await listProjects();
const targets = ONLY_PROJECT ? projects.filter((p) => p === ONLY_PROJECT) : projects;

if (ONLY_PROJECT && targets.length === 0) {
  console.error(`[portrait-repair] project "${ONLY_PROJECT}" not found in ${LT_MAKER_DIR}`);
  Deno.exit(1);
}

console.log(
  `[portrait-repair] ${targets.length} project(s)` +
  `${DRY_RUN ? " — DRY RUN (nothing written)" : ""}` +
  `${REGISTER_ORPHANS ? "" : " — orphan registration disabled"}`,
);

let restored = 0, replaced = 0, added = 0, orphans = 0, broken = 0, failed = 0;
const unfixableAll: string[] = [];

for (const project of targets) {
  const r = await repairProject(project, projects);
  const touched = r.pngRestored.length + r.pngReplaced.length + r.manifestAdded.length;
  console.log(`\n── ${project}  (${r.unitsChecked} unit reference(s))`);
  if (!touched && !r.unfixable.length && !r.errors.length) {
    console.log("   OK — every portrait_nid has a valid PNG and a manifest entry");
  }
  for (const s of r.pngRestored) console.log(`   + PNG restored: ${s}`);
  for (const s of r.pngReplaced) console.log(`   ~ broken PNG replaced: ${s}`);
  for (const s of r.manifestAdded) console.log(`   + portraits.json entry added: ${s}`);
  for (const s of r.orphansRegistered) console.log(`   • orphan PNG registered: ${s}`);
  for (const s of r.notes) console.log(`   i ${s}`);
  for (const s of r.unfixable) console.log(`   ✗ NO VALID SOURCE PNG: ${s} — assign a portrait in the manager`);
  for (const s of r.errors) console.log(`   ! ${s}`);

  restored += r.pngRestored.length;
  replaced += r.pngReplaced.length;
  added += r.manifestAdded.length;
  orphans += r.orphansRegistered.length;
  broken += r.unfixable.length;
  failed += r.errors.length;
  for (const s of r.unfixable) unfixableAll.push(`${project}: ${s}`);
}

const verb = DRY_RUN ? "would " : "";
console.log(
  `\n[portrait-repair] ${verb}restored ${restored} PNG, ${verb}replaced ${replaced} broken PNG, ` +
  `${verb}added ${added} manifest entry(ies), ${verb}registered ${orphans} orphan(s); ` +
  `${broken} unfixable, ${failed} error(s)`,
);
if (unfixableAll.length) {
  console.log("[portrait-repair] unfixable references:");
  for (const s of unfixableAll) console.log("   " + s);
}
console.log("[portrait-repair] restart the game/editor afterwards — portrait catalogs are cached at load.");
if (broken > 0 || failed > 0) Deno.exit(1);