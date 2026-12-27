import { join } from "https://deno.land/std@0.224.0/path/mod.ts";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

// ============================================================================
// КОНФИГУРАЦИЯ ПУТЕЙ
// ============================================================================
const PROJECT_ROOT = Deno.cwd();
const PORTRAITS_DIR = join(PROJECT_ROOT, "assets", "portraits");
const LT_MAKER_DIR = join(PROJECT_ROOT, "..", "lt-maker-fork");

// ============================================================================
// КОНФИГУРАЦИЯ КРОПА ПОРТРЕТОВ
// 🆕 Кроп применяется ТОЛЬКО к атласу 128×112. Любой другой размер — статичный
// портрет: отдаётся целиком, как есть (движок делает то же самое).
// ============================================================================
const ATLAS_WIDTH = 128;
const ATLAS_HEIGHT = 112;
const PORTRAIT_CROP_WIDTH = 96;
const PORTRAIT_CROP_HEIGHT = 80;
const PORTRAIT_CROP_X = 0;
const PORTRAIT_CROP_Y = 0;

// ============================================================================
// CLASS ICONS (портреты дженериков)
// ============================================================================
const CLASS_ICON_WIDTH = 80;
const CLASS_ICON_HEIGHT = 72;

interface ClassIconInfo {
  icon_nid: string;
  icon_index: [number, number];
}

const classIconCache = new Map<
  string,
  { mtime: number; icons: Map<string, ClassIconInfo> }
>();

async function loadClassIcons(
  projectName: string,
): Promise<Map<string, ClassIconInfo> | null> {
  const classesPath = join(LT_MAKER_DIR, projectName, "game_data", "classes.json");
  try {
    const stat = await Deno.stat(classesPath);
    const mtime = stat.mtime?.getTime() ?? 0;
    const cached = classIconCache.get(projectName);
    if (cached && cached.mtime === mtime) return cached.icons;

    const parsed = JSON.parse(await Deno.readTextFile(classesPath));
    const icons = new Map<string, ClassIconInfo>();
    if (Array.isArray(parsed)) {
      for (const c of parsed) {
        if (c?.nid && c?.icon_nid) {
          icons.set(String(c.nid), {
            icon_nid: String(c.icon_nid),
            icon_index: Array.isArray(c.icon_index)
              ? [Number(c.icon_index[0]) || 0, Number(c.icon_index[1]) || 0]
              : [0, 0],
          });
        }
      }
    }
    classIconCache.set(projectName, { mtime, icons });
    return icons;
  } catch {
    return null;
  }
}

async function findClassIconFile(
  klass: string,
  projectHint: string | null,
): Promise<
  | { path: string; mtime: number; icon_index: [number, number]; projectName: string }
  | null
> {
  let projectNames: string[] = [];
  try {
    for await (const entry of Deno.readDir(LT_MAKER_DIR)) {
      if (entry.isDirectory && entry.name.endsWith(".ltproj")) {
        projectNames.push(entry.name);
      }
    }
  } catch {
    return null;
  }
  if (projectHint && projectNames.includes(projectHint)) {
    projectNames = [projectHint, ...projectNames.filter((n) => n !== projectHint)];
  }
  for (const projectName of projectNames) {
    const icons = await loadClassIcons(projectName);
    const info = icons?.get(klass);
    if (!info) continue;
    const sheetPath = join(
      LT_MAKER_DIR, projectName, "resources", "icons80", `${info.icon_nid}.png`,
    );
    try {
      const stat = await Deno.stat(sheetPath);
      if (stat.isFile) {
        return {
          path: sheetPath,
          mtime: stat.mtime?.getTime() ?? 0,
          icon_index: info.icon_index,
          projectName,
        };
      }
    } catch {
      // нет листа в этом проекте — пробуем следующий
    }
  }
  return null;
}

// ============================================================================
// FALLBACK PNG (прозрачный 1x1 пиксель)
// ============================================================================
const TRANSPARENT_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

// ============================================================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ============================================================================
function readPngDimensions(
  buffer: Uint8Array,
): { width: number; height: number } | null {
  try {
    if (buffer.length < 24) return null;
    const width = (buffer[16] << 24) | (buffer[17] << 16) | (buffer[18] << 8) | buffer[19];
    const height = (buffer[20] << 24) | (buffer[21] << 16) | (buffer[22] << 8) | buffer[23];
    return { width, height };
  } catch {
    return null;
  }
}

/**
 * 🆕 Кроп только для атласа 128×112 → 96×80.
 * Статичный портрет (любой другой размер) отдаётся КАК ЕСТЬ — целиком.
 */
async function cropToFirstFrame(pngBytes: Uint8Array): Promise<Uint8Array> {
  const dimensions = readPngDimensions(pngBytes);
  if (!dimensions || dimensions.width !== ATLAS_WIDTH || dimensions.height !== ATLAS_HEIGHT) {
    if (dimensions) {
      console.log(
        `[get-portrait] 🖼️  Static portrait ${dimensions.width}x${dimensions.height} — served as-is`,
      );
    }
    return pngBytes;
  }
  try {
    const image = await Image.decode(pngBytes);
    const cropW = Math.min(PORTRAIT_CROP_WIDTH, image.width);
    const cropH = Math.min(PORTRAIT_CROP_HEIGHT, image.height);
    const cropped = image.crop(PORTRAIT_CROP_X, PORTRAIT_CROP_Y, cropW, cropH);
    const croppedPng = await cropped.encode(0);
    console.log(
      `[get-portrait] ✂️  Cropped ${image.width}x${image.height} → ${cropW}x${cropH} (from ${PORTRAIT_CROP_X},${PORTRAIT_CROP_Y})`,
    );
    return croppedPng;
  } catch (err) {
    console.error(`[get-portrait] Failed to crop image, returning original:`, err);
    return pngBytes;
  }
}

async function getPortraitNidFromUnitsJson(
  projectName: string,
  unitNid: string,
): Promise<string | null> {
  const unitsPath = join(LT_MAKER_DIR, projectName, "game_data", "units.json");
  try {
    const content = await Deno.readTextFile(unitsPath);
    const units = JSON.parse(content) as Array<{ nid?: string; portrait_nid?: string }>;
    const unit = units.find((u) => u.nid === unitNid);
    return unit?.portrait_nid ?? null;
  } catch {
    return null;
  }
}

/** Валидное имя проекта (*.ltproj, без traversal). */
function safeProjectName(raw: string | null): string | null {
  if (
    raw && raw.endsWith(".ltproj") &&
    !raw.includes("..") && !raw.includes("/") && !raw.includes("\\")
  ) {
    return raw;
  }
  return null;
}

interface FoundPortrait {
  path: string;
  mtime: number;
  projectName: string;
}

async function statPortraitInProject(
  projectName: string,
  filename: string,
): Promise<FoundPortrait | null> {
  const candidatePath = join(
    LT_MAKER_DIR, projectName, "resources", "portraits", filename,
  );
  try {
    const stat = await Deno.stat(candidatePath);
    if (stat.isFile) {
      return {
        path: candidatePath,
        mtime: stat.mtime?.getTime() ?? 0,
        projectName,
      };
    }
  } catch {
    // нет файла в этом проекте
  }
  return null;
}

/**
 * 🆕 Поиск PNG с привязкой к проекту.
 * Порядок: запрошенный проект → библиотека → остальные проекты.
 * Раньше сканировались ВСЕ проекты и бралось первое совпадение — чужая
 * старая копия того же имени могла перекрыть свежую копию нужной игры.
 */
async function findPortraitFile(
  filename: string,
  projectHint: string | null,
): Promise<FoundPortrait | null> {
  // 1) Свой проект игры — источник правды (как в LT Maker / движке)
  if (projectHint) {
    const own = await statPortraitInProject(projectHint, filename);
    if (own) return own;
  }
  // 2) Общая библиотека (всегда актуальная версия из менеджера)
  try {
    const libPath = join(PORTRAITS_DIR, filename);
    const stat = await Deno.stat(libPath);
    if (stat.isFile) {
      return { path: libPath, mtime: stat.mtime?.getTime() ?? 0, projectName: "(library)" };
    }
  } catch {
    // нет в библиотеке
  }
  // 3) Крайний фоллбэк — копии в других проектах
  try {
    for await (const entry of Deno.readDir(LT_MAKER_DIR)) {
      if (!entry.isDirectory || !entry.name.endsWith(".ltproj")) continue;
      if (projectHint && entry.name === projectHint) continue;
      const found = await statPortraitInProject(entry.name, filename);
      if (found) return found;
    }
  } catch (err) {
    console.warn(`[get-portrait] Error scanning lt-maker-fork:`, err);
  }
  return null;
}

/** Короткий хэш пути — чтобы ETag не совпадал у разных файлов с одинаковыми mtime/size. */
function pathTag(p: string): string {
  let h = 5381;
  for (let i = 0; i < p.length; i++) h = ((h * 33) ^ p.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function servePng(
  req: Request,
  responseBytes: Uint8Array,
  mtime: number,
  logLabel: string,
  sourcePath: string,
): Response {
  const etag = `"${mtime}-${responseBytes.length}-${pathTag(sourcePath)}"`;
  if (req.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304 });
  }
  console.log(`[get-portrait] ✓ Serving: ${logLabel} (${responseBytes.length} bytes)`);
  // 🆕 TS 5.7+: imagescript encode() возвращает Uint8Array<ArrayBufferLike>,
  // а BodyInit нового DOM-либа требует буфер строго типа ArrayBuffer.
  // Копия в свежий ArrayBuffer-backed массив удовлетворяет оба мира
  // (портреты — единицы КБ, накладные расходы пренебрежимы).
  return new Response(new Uint8Array(responseBytes), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-cache, must-revalidate, max-age=0",
      "Pragma": "no-cache",
      "Expires": "0",
      "ETag": etag,
      "Last-Modified": new Date(mtime).toUTCString(),
    },
  });
}

function notFoundPng(): Response {
  return new Response(TRANSPARENT_PNG, {
    status: 404,
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}

// ============================================================================
// CLASS ICON HANDLER
// ============================================================================
async function handleClassPortrait(
  req: Request,
  klass: string,
  projectHint: string | null,
): Promise<Response> {
  if (!klass || klass.includes("..") || klass.includes("/") || klass.includes("\\")) {
    return notFoundPng();
  }
  const safeHint = safeProjectName(projectHint);
  const found = await findClassIconFile(klass, safeHint);
  if (!found) {
    console.log(`[get-portrait] ✗ Class icon NOT FOUND: ${klass}`);
    return notFoundPng();
  }
  try {
    const fileBytes = await Deno.readFile(found.path);
    // 🆕 Явная аннотация Uint8Array (= Uint8Array<ArrayBufferLike> в TS 5.7+):
    // ниже переменная может получить и результат imagescript encode().
    let responseBytes: Uint8Array = fileBytes;
    try {
      const dims = readPngDimensions(fileBytes);
      const x = found.icon_index[0] * CLASS_ICON_WIDTH;
      const y = found.icon_index[1] * CLASS_ICON_HEIGHT;
      if (
        dims &&
        (dims.width > CLASS_ICON_WIDTH || dims.height > CLASS_ICON_HEIGHT || x > 0 || y > 0)
      ) {
        const image = await Image.decode(fileBytes);
        const w = Math.min(CLASS_ICON_WIDTH, image.width - x);
        const h = Math.min(CLASS_ICON_HEIGHT, image.height - y);
        if (w > 0 && h > 0) {
          responseBytes = await image.crop(x, y, w, h).encode(0);
          console.log(
            `[get-portrait] 🛡️  Class icon ${klass}: cropped ${image.width}x${image.height} → ${w}x${h} (from ${x},${y})`,
          );
        }
      }
    } catch (cropErr) {
      console.error(`[get-portrait] Class icon crop failed for ${klass}, returning original:`, cropErr);
    }
    return servePng(
      req, responseBytes, found.mtime,
      `class ${klass} (from ${found.projectName})`, found.path,
    );
  } catch (err) {
    console.error(`[get-portrait] Error reading class icon ${found.path}:`, err);
    return new Response(TRANSPARENT_PNG, {
      status: 500,
      headers: { "Content-Type": "image/png" },
    });
  }
}

// ============================================================================
// ГЛАВНЫЙ ОБРАБОТЧИК
// ============================================================================
/**
 * GET /portraits/:name?unitNid=X&project=_game.ltproj
 * GET /portraits/_class.png?klass=Soldier&project=_x.ltproj
 *
 * 🆕 project scopes BOTH the units.json resolve and the PNG search to the
 * game being viewed — a stale same-named copy in another project can no
 * longer shadow the fresh copy of this game.
 *
 * 🆕 Статичные портреты (размер ≠ 128×112) отдаются без кропа, целиком.
 */
export default async function handleGetPortrait(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const klassParam = url.searchParams.get("klass");
  if (klassParam) {
    return await handleClassPortrait(req, klassParam, url.searchParams.get("project"));
  }

  const rawName = decodeURIComponent(url.pathname.split("/").pop()?.split("?")[0] || "");
  const unitNid = url.searchParams.get("unitNid");
  const projectHint = safeProjectName(url.searchParams.get("project"));

  if (!rawName || rawName.includes("..") || rawName.includes("/") || rawName.includes("\\")) {
    return notFoundPng();
  }

  // === Шаг 1: Резолв имени через units.json (сначала в своём проекте) ===
  let actualPortraitName = rawName;
  if (unitNid) {
    let resolved = false;
    if (projectHint) {
      const nid = await getPortraitNidFromUnitsJson(projectHint, unitNid);
      if (nid) {
        actualPortraitName = nid;
        resolved = true;
        console.log(`[get-portrait] 🎯 ${unitNid} → ${nid} (from ${projectHint})`);
      }
    }
    if (!resolved) {
      try {
        for await (const entry of Deno.readDir(LT_MAKER_DIR)) {
          if (!entry.isDirectory || !entry.name.endsWith(".ltproj")) continue;
          if (projectHint && entry.name === projectHint) continue;
          const resolvedNid = await getPortraitNidFromUnitsJson(entry.name, unitNid);
          if (resolvedNid) {
            actualPortraitName = resolvedNid;
            console.log(`[get-portrait] 🎯 ${unitNid} → ${resolvedNid} (from ${entry.name})`);
            break;
          }
        }
      } catch {
        // идём с оригинальным именем
      }
    }
  }

  const filename = actualPortraitName.endsWith(".png")
    ? actualPortraitName
    : `${actualPortraitName}.png`;

  // === Шаг 2: Поиск PNG (свой проект → библиотека → остальные) ===
  const found = await findPortraitFile(filename, projectHint);
  if (!found) {
    console.log(`[get-portrait] ✗ NOT FOUND: ${filename}`);
    return notFoundPng();
  }

  // === Шаг 3: Читаем файл; кроп ТОЛЬКО если это атлас 128×112 ===
  try {
    const fileBytes = await Deno.readFile(found.path);
    const responseBytes = await cropToFirstFrame(fileBytes);

    // === Шаг 4: ETag + 304 ===
    return servePng(
      req, responseBytes, found.mtime,
      `${filename} (from ${found.projectName})`, found.path,
    );
  } catch (err) {
    console.error(`[get-portrait] Error reading ${found.path}:`, err);
    return new Response(TRANSPARENT_PNG, {
      status: 500,
      headers: { "Content-Type": "image/png" },
    });
  }
}

export { handleGetPortrait };