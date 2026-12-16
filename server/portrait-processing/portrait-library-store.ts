// ============================================================================
// Runtime-библиотека портретов поверх all-portrait-options.ts.
//
// Базовый (git) источник — portrait-processing/all-portrait-options.ts.
// Правки из Portrait Manager пишутся в data/portrait-library.json (оверлей):
// этот файл НЕ входит в граф модулей, поэтому `deno run --watch` его не видит
// и сервер НЕ перезапускается посреди раздачи картинок.
//
// При старте сервера оверлей накатывается на импортированный массив IN PLACE,
// поэтому все потребители (скоринг, LLM-выбор, /game-roster) видят одну и ту же
// актуальную библиотеку без рестарта.
//
// 🆕 АВТОЭКСПОРТ: после каждой мутации (upsert/remove) оверлей сворачивается в
// TS-источник отложенно (дебаунс ~800 мс). Это безопасно, потому что в deno.json
// у task `server` стоит --watch-exclude=portrait-processing/all-portrait-options.ts
// — запись TS больше НЕ перезапускает сервер. Оверлей после успешного экспорта
// обнуляется (TS снова содержит всё). Ручной экспорт остаётся: deno task portraits:export-ts.
// ============================================================================
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import type { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import { allPortraitOptions } from "./all-portrait-options.ts";
import writeAllPortraitOptions from "./write-all-portrait-options.ts";

const STORE_DIR = getPathWithinServer("data");
const STORE_PATH = getPathWithinServer("data/portrait-library.json");

interface PortraitLibraryOverlay {
  version: number;
  updatedAt: string;
  upserts: PortraitMetadata[];
  deleted: string[];
}

function emptyOverlay(): PortraitLibraryOverlay {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    upserts: [],
    deleted: [],
  };
}

let overlay: PortraitLibraryOverlay = emptyOverlay();
let applied = false;

// 🆕 Дебаунс автоэкспорта в TS (коалесит серию мутаций в одну запись).
// ReturnType<typeof setTimeout> — number (DOM-типы) или NodeJS.Timeout
// (node-совместимость в графе): фикс TS2322 «Timeout is not assignable to number».
let exportTimer: ReturnType<typeof setTimeout> | undefined;

function readOverlayFile(): PortraitLibraryOverlay {
  try {
    const parsed = JSON.parse(Deno.readTextFileSync(STORE_PATH));
    if (!parsed || typeof parsed !== "object") return emptyOverlay();
    const upserts: PortraitMetadata[] = Array.isArray(parsed.upserts)
      ? parsed.upserts.filter((m: unknown) =>
        !!m && typeof (m as PortraitMetadata).originalName === "string"
      )
      : [];
    const deleted: string[] = Array.isArray(parsed.deleted)
      ? parsed.deleted.filter((n: unknown) => typeof n === "string")
      : [];
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === "string"
        ? parsed.updatedAt
        : new Date().toISOString(),
      upserts,
      deleted,
    };
  } catch {
    return emptyOverlay();
  }
}

function writeOverlayFile(): void {
  overlay.updatedAt = new Date().toISOString();
  Deno.mkdirSync(STORE_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  Deno.writeTextFileSync(tmpPath, JSON.stringify(overlay, null, 2));
  try {
    Deno.renameSync(tmpPath, STORE_PATH);
  } catch {
    Deno.copyFileSync(tmpPath, STORE_PATH);
    try {
      Deno.removeSync(tmpPath);
    } catch { /* ignore */ }
  }
}

function applyToMemory(): { upserts: number; deleted: number } {
  let removed = 0;
  for (const name of overlay.deleted) {
    const idx = allPortraitOptions.findIndex((m) => m.originalName === name);
    if (idx >= 0) {
      allPortraitOptions.splice(idx, 1);
      removed++;
    }
  }
  let upserted = 0;
  for (const meta of overlay.upserts) {
    const idx = allPortraitOptions.findIndex((m) =>
      m.originalName === meta.originalName
    );
    if (idx >= 0) allPortraitOptions[idx] = meta;
    else allPortraitOptions.push(meta);
    upserted++;
  }
  return { upserts: upserted, deleted: removed };
}

/** Идемпотентно накатывает оверлей на allPortraitOptions (in place). */
export function applyPortraitLibraryOverlay(
  force = false,
): { upserts: number; deleted: number } {
  if (applied && !force) {
    return { upserts: overlay.upserts.length, deleted: overlay.deleted.length };
  }
  overlay = readOverlayFile();
  applied = true;
  const res = applyToMemory();
  if (res.upserts || res.deleted) {
    console.log(
      `[portrait-library] overlay applied: ${res.upserts} upsert(s), ${res.deleted} deletion(s)`,
    );
  }
  return res;
}

/**
 * 🆕 Отложенный автоэкспорт живой библиотеки в TS-источник.
 * Вызывается ТОЛЬКО из мутаций (upsert/remove), НЕ из writeOverlayFile —
 * иначе export→writeOverlayFile→export дал бы рекурсию.
 * Безопасно при --watch-exclude=all-portrait-options.ts (см. deno.json).
 */
function scheduleAutoExport(): void {
  if (exportTimer !== undefined) clearTimeout(exportTimer);
  exportTimer = setTimeout(() => {
    exportTimer = undefined;
    try {
      const changed = exportPortraitLibraryToTsSource();
      if (changed) {
        console.log(
          `[portrait-library] auto-exported all-portrait-options.ts (${allPortraitOptions.length} portraits)`,
        );
      }
    } catch (e) {
      console.warn("[portrait-library] auto-export failed:", e);
    }
  }, 800);
}

/** Добавить/заменить портрет в библиотеке и сохранить оверлей на диск. */
export function upsertPortraitInLibrary(meta: PortraitMetadata): void {
  applyPortraitLibraryOverlay();
  const idx = allPortraitOptions.findIndex((m) =>
    m.originalName === meta.originalName
  );
  if (idx >= 0) allPortraitOptions[idx] = meta;
  else allPortraitOptions.push(meta);

  const oi = overlay.upserts.findIndex((m) =>
    m.originalName === meta.originalName
  );
  if (oi >= 0) overlay.upserts[oi] = meta;
  else overlay.upserts.push(meta);
  overlay.deleted = overlay.deleted.filter((n) => n !== meta.originalName);

  writeOverlayFile();
  scheduleAutoExport();
}

/** Удалить портрет из библиотеки. false — его там не было. */
export function removePortraitFromLibrary(name: string): boolean {
  applyPortraitLibraryOverlay();
  const idx = allPortraitOptions.findIndex((m) => m.originalName === name);
  const oi = overlay.upserts.findIndex((m) => m.originalName === name);
  if (idx < 0 && oi < 0) return false;

  if (idx >= 0) allPortraitOptions.splice(idx, 1);
  if (oi >= 0) overlay.upserts.splice(oi, 1);
  if (!overlay.deleted.includes(name)) overlay.deleted.push(name);

  writeOverlayFile();
  scheduleAutoExport();
  return true;
}

/** Ручной/авто экспорт живой библиотеки в TS-источник (для git). */
export function exportPortraitLibraryToTsSource(): boolean {
  applyPortraitLibraryOverlay();
  const changed = writeAllPortraitOptions(allPortraitOptions);
  if (changed) {
    // TS теперь содержит всё — оверлей обнуляем (повторное применение идемпотентно).
    // writeOverlayFile здесь НЕ планирует автоэкспорт → рекурсии нет.
    overlay = emptyOverlay();
    writeOverlayFile();
  }
  return changed;
}

export function getPortraitLibraryStats(): {
  total: number;
  pendingUpserts: number;
  pendingDeletions: number;
} {
  applyPortraitLibraryOverlay();
  return {
    total: allPortraitOptions.length,
    pendingUpserts: overlay.upserts.length,
    pendingDeletions: overlay.deleted.length,
  };
}

if (import.meta.main) {
  if (Deno.args[0] === "export-ts") {
    const changed = exportPortraitLibraryToTsSource();
    console.log(
      changed
        ? `[portrait-library] all-portrait-options.ts refreshed (${allPortraitOptions.length} portraits)`
        : "[portrait-library] all-portrait-options.ts already up to date",
    );
  } else {
    const stats = getPortraitLibraryStats();
    console.log(
      `[portrait-library] ${stats.total} portraits (${stats.pendingUpserts} upsert(s), ${stats.pendingDeletions} deletion(s) pending export)`,
    );
    console.log("Run: deno task portraits:export-ts");
  }
}