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
// ============================================================================
// Lex Talionis / Fire Emblem стандарт:
//   - Физический размер PNG-файла: 128x112 (атлас с несколькими фреймами)
//   - Видимая область в игре: 96x80 (левый верхний угол первого фрейма)
//   - Остальное пространство справа/снизу содержит другие фреймы (моргание, улыбка)
// ============================================================================
const PORTRAIT_CROP_WIDTH = 96;
const PORTRAIT_CROP_HEIGHT = 80;
const PORTRAIT_CROP_X = 0;
const PORTRAIT_CROP_Y = 0;

// ============================================================================
// CLASS ICONS (портреты дженериков)
// ============================================================================
// Движок (app/engine/icons.py::get_portrait) для generic-юнитов берёт НЕ
// portraits, а иконку класса из resources/icons80:
//   klass.icon_nid (напр. "Generic_Portrait_Soldier") + icon_index
//   кроп: (icon_index[0] * 80, icon_index[1] * 72, 80, 72)
// Повторяем это здесь, чтобы сайт показывал те же лица, что и игра.
// ============================================================================
const CLASS_ICON_WIDTH = 80;
const CLASS_ICON_HEIGHT = 72;

interface ClassIconInfo {
  icon_nid: string;
  icon_index: [number, number];
}

// Кэш classes.json по проекту с инвалидацией по mtime (редактор может менять)
const classIconCache = new Map<
  string,
  { mtime: number; icons: Map<string, ClassIconInfo> }
>();

async function loadClassIcons(
  projectName: string,
): Promise<Map<string, ClassIconInfo> | null> {
  const classesPath = join(
    LT_MAKER_DIR,
    projectName,
    "game_data",
    "classes.json",
  );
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

/**
 * Ищет лист иконки класса во всех проектах (запрошенный проект — первым).
 */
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
    projectNames = [
      projectHint,
      ...projectNames.filter((n) => n !== projectHint),
    ];
  }

  for (const projectName of projectNames) {
    const icons = await loadClassIcons(projectName);
    const info = icons?.get(klass);
    if (!info) continue;
    // icon_nid может содержать пробелы/скобки — имя файла как есть
    const sheetPath = join(
      LT_MAKER_DIR,
      projectName,
      "resources",
      "icons80",
      `${info.icon_nid}.png`,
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

/**
 * Читает PNG header и возвращает ширину/высоту (без декодирования всего изображения).
 */
function readPngDimensions(
  buffer: Uint8Array,
): { width: number; height: number } | null {
  try {
    if (buffer.length < 24) return null;
    const width =
      (buffer[16] << 24) | (buffer[17] << 16) | (buffer[18] << 8) | buffer[19];
    const height =
      (buffer[20] << 24) | (buffer[21] << 16) | (buffer[22] << 8) | buffer[23];
    return { width, height };
  } catch {
    return null;
  }
}

/**
 * Кропает PNG-атлас до видимой области (96x80) с левого верхнего угла.
 */
async function cropToFirstFrame(pngBytes: Uint8Array): Promise<Uint8Array> {
  try {
    const dimensions = readPngDimensions(pngBytes);
    if (
      dimensions &&
      dimensions.width <= PORTRAIT_CROP_WIDTH &&
      dimensions.height <= PORTRAIT_CROP_HEIGHT
    ) {
      return pngBytes;
    }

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

/**
 * Читает units.json проекта и возвращает portrait_nid для юнита.
 */
async function getPortraitNidFromUnitsJson(
  projectName: string,
  unitNid: string,
): Promise<string | null> {
  const unitsPath = join(LT_MAKER_DIR, projectName, "game_data", "units.json");
  try {
    const content = await Deno.readTextFile(unitsPath);
    const units = JSON.parse(content) as Array<{
      nid?: string;
      portrait_nid?: string;
    }>;
    const unit = units.find((u) => u.nid === unitNid);
    return unit?.portrait_nid ?? null;
  } catch {
    return null;
  }
}

/**
 * Ищет PNG-файл во ВСЕХ проектах lt-maker-fork.
 */
async function findPortraitFile(
  filename: string,
): Promise<{ path: string; mtime: number; projectName: string } | null> {
  try {
    await Deno.stat(LT_MAKER_DIR);
  } catch {
    return null;
  }

  try {
    for await (const entry of Deno.readDir(LT_MAKER_DIR)) {
      if (!entry.isDirectory || !entry.name.endsWith(".ltproj")) continue;
      const candidatePath = join(
        LT_MAKER_DIR,
        entry.name,
        "resources",
        "portraits",
        filename,
      );
      try {
        const stat = await Deno.stat(candidatePath);
        if (stat.isFile) {
          return {
            path: candidatePath,
            mtime: stat.mtime?.getTime() ?? 0,
            projectName: entry.name,
          };
        }
      } catch {
        // Не найден в этом проекте, продолжаем поиск
      }
    }
  } catch (err) {
    console.warn(`[get-portrait] Error scanning lt-maker-fork:`, err);
  }
  return null;
}

/**
 * Отдаёт PNG с ETag / 304 / no-cache (общая логика для портретов и class icons).
 */
function servePng(
  req: Request,
  responseBytes: Uint8Array,
  mtime: number,
  logLabel: string,
): Response {
  const etag = `"${mtime}-${responseBytes.length}"`;
  if (req.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304 });
  }
  console.log(
    `[get-portrait] ✓ Serving: ${logLabel} (${responseBytes.length} bytes)`,
  );
  return new Response(responseBytes, {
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
// CLASS ICON HANDLER: GET /portraits/_class.png?klass=Soldier&project=_x.ltproj
// ============================================================================
async function handleClassPortrait(
  req: Request,
  klass: string,
  projectHint: string | null,
): Promise<Response> {
  if (
    !klass ||
    klass.includes("..") ||
    klass.includes("/") ||
    klass.includes("\\")
  ) {
    return notFoundPng();
  }
  const safeHint =
    projectHint &&
    projectHint.endsWith(".ltproj") &&
    !projectHint.includes("..") &&
    !projectHint.includes("/") &&
    !projectHint.includes("\\")
      ? projectHint
      : null;

  const found = await findClassIconFile(klass, safeHint);
  if (!found) {
    console.log(`[get-portrait] ✗ Class icon NOT FOUND: ${klass}`);
    return notFoundPng();
  }

  try {
    const fileBytes = await Deno.readFile(found.path);
    let responseBytes = fileBytes;
    try {
      const dims = readPngDimensions(fileBytes);
      const x = found.icon_index[0] * CLASS_ICON_WIDTH;
      const y = found.icon_index[1] * CLASS_ICON_HEIGHT;
      // Единичная иконка 80x72 с индексом (0,0) — отдаём как есть
      if (
        dims &&
        (dims.width > CLASS_ICON_WIDTH ||
          dims.height > CLASS_ICON_HEIGHT ||
          x > 0 || y > 0)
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
      console.error(
        `[get-portrait] Class icon crop failed for ${klass}, returning original:`,
        cropErr,
      );
    }
    return servePng(
      req,
      responseBytes,
      found.mtime,
      `class ${klass} (from ${found.projectName})`,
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
 * GET /portraits/:name?unitNid=X
 * GET /portraits/_class.png?klass=Soldier&project=_x.ltproj   ← портрет дженерика
 *
 * Логика работы (именованные портреты):
 * 1. РЕЗОЛВ ИМЕНИ: unitNid → units.json → реальный portrait_nid
 * 2. ПОИСК ФАЙЛА: проекты LT Maker → server/assets/portraits → 404
 * 3. ОБРАБОТКА: атлас → кроп 96x80; маленький → как есть
 * 4. КЭШИРОВАНИЕ: ETag + 304 + no-cache
 */
export default async function handleGetPortrait(req: Request): Promise<Response> {
  const url = new URL(req.url);

  // === Ветка class icons (generic-юниты): лицо класса из icons80 ===
  const klassParam = url.searchParams.get("klass");
  if (klassParam) {
    return await handleClassPortrait(
      req,
      klassParam,
      url.searchParams.get("project"),
    );
  }

  const rawName = decodeURIComponent(
    url.pathname.split("/").pop()?.split("?")[0] || "",
  );
  const unitNid = url.searchParams.get("unitNid");

  // === Защита от directory traversal ===
  if (
    !rawName ||
    rawName.includes("..") ||
    rawName.includes("/") ||
    rawName.includes("\\")
  ) {
    return notFoundPng();
  }

  // === Шаг 1: Резолв имени через units.json (если передан unitNid) ===
  let actualPortraitName = rawName;
  if (unitNid) {
    try {
      for await (const entry of Deno.readDir(LT_MAKER_DIR)) {
        if (!entry.isDirectory || !entry.name.endsWith(".ltproj")) continue;
        const resolvedNid = await getPortraitNidFromUnitsJson(
          entry.name,
          unitNid,
        );
        if (resolvedNid) {
          actualPortraitName = resolvedNid;
          console.log(
            `[get-portrait] 🎯 ${unitNid} → ${resolvedNid} (from ${entry.name})`,
          );
          break;
        }
      }
    } catch {
      // Игнорируем ошибки чтения, идём с оригинальным именем
    }
  }

  const filename = actualPortraitName.endsWith(".png")
    ? actualPortraitName
    : `${actualPortraitName}.png`;

  // === Шаг 2: Поиск PNG-файла (приоритет: проекты LT Maker → общий пул) ===
  const projectResult = await findPortraitFile(filename);
  let filePath: string | null = null;
  let mtime = 0;

  if (projectResult) {
    filePath = projectResult.path;
    mtime = projectResult.mtime;
  } else {
    const primaryPath = join(PORTRAITS_DIR, filename);
    try {
      const stat = await Deno.stat(primaryPath);
      if (stat.isFile) {
        filePath = primaryPath;
        mtime = stat.mtime?.getTime() ?? 0;
      }
    } catch {
      // Не найден нигде
    }
  }

  if (!filePath) {
    console.log(`[get-portrait] ✗ NOT FOUND: ${filename}`);
    return notFoundPng();
  }

  // === Шаг 3: Читаем файл и обрезаем если это атлас ===
  try {
    const fileBytes = await Deno.readFile(filePath);
    const responseBytes = await cropToFirstFrame(fileBytes);
    // === Шаг 4: ETag + 304 ===
    return servePng(req, responseBytes, mtime, filename);
  } catch (err) {
    console.error(`[get-portrait] Error reading ${filePath}:`, err);
    return new Response(TRANSPARENT_PNG, {
      status: 500,
      headers: { "Content-Type": "image/png" },
    });
  }
}

export { handleGetPortrait };