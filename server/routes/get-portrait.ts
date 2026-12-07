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
//   - Остальное пространство справа/снизу содержит другие фреймы (моргание, улыбка и т.д.)
// ============================================================================
const PORTRAIT_CROP_WIDTH = 96;   // Ширина видимой области
const PORTRAIT_CROP_HEIGHT = 80;  // Высота видимой области
const PORTRAIT_CROP_X = 0;        // X-координата начала кропа (левый край)
const PORTRAIT_CROP_Y = 0;        // Y-координата начала кропа (верхний край)

// Порог для определения атласа (если ширина / высота > этого значения — это атлас)
const ATLAS_RATIO_THRESHOLD = 1.3;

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
 * PNG format: 8 bytes signature + IHDR chunk (4 len + 4 type + 4 width + 4 height)
 */
function readPngDimensions(
  buffer: Uint8Array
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
 * 🔧 Кропает PNG-атлас до видимой области (96x80) с левого верхнего угла.
 *
 * Логика:
 * 1. Если изображение уже маленькое (≤ 96x80) — возвращаем как есть
 * 2. Если изображение большое (128x112 и больше) — кропаем прямоугольник 96x80 с (0,0)
 * 3. При ошибке — возвращаем оригинал (graceful fallback)
 */
async function cropToFirstFrame(pngBytes: Uint8Array): Promise<Uint8Array> {
  try {
    // Быстрая проверка размеров через header (без декодирования)
    const dimensions = readPngDimensions(pngBytes);
    if (
      dimensions &&
      dimensions.width <= PORTRAIT_CROP_WIDTH &&
      dimensions.height <= PORTRAIT_CROP_HEIGHT
    ) {
      // Портрет уже нужный размер — не трогаем
      return pngBytes;
    }

    // Декодируем изображение для кропа
    const image = await Image.decode(pngBytes);

    // Безопасные границы кропа (на случай нестандартных размеров)
    const cropW = Math.min(PORTRAIT_CROP_WIDTH, image.width);
    const cropH = Math.min(PORTRAIT_CROP_HEIGHT, image.height);

    // Кропаем с левого верхнего угла (как в Lex Talionis)
    const cropped = image.crop(PORTRAIT_CROP_X, PORTRAIT_CROP_Y, cropW, cropH);
    const croppedPng = await cropped.encode(0); // 0 = без сжатия для скорости

    console.log(
      `[get-portrait] ✂️  Cropped ${image.width}x${image.height} → ${cropW}x${cropH} (from ${PORTRAIT_CROP_X},${PORTRAIT_CROP_Y})`
    );
    return croppedPng;
  } catch (err) {
    console.error(`[get-portrait] Failed to crop image, returning original:`, err);
    return pngBytes;
  }
}

/**
 * Читает units.json проекта и возвращает portrait_nid для юнита.
 * Это ТО ЖЕ имя файла, которое использует Lex Talionis и LT Maker.
 */
async function getPortraitNidFromUnitsJson(
  projectName: string,
  unitNid: string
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
 * Возвращает { path, mtime, projectName } если найден, null — если нет.
 */
async function findPortraitFile(
  filename: string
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
        filename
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

// ============================================================================
// ГЛАВНЫЙ ОБРАБОТЧИК
// ============================================================================

/**
 * GET /portraits/:name?unitNid=X
 *
 * Логика работы:
 *
 * 1. РЕЗОЛВ ИМЕНИ:
 *    - Если передан unitNid → читаем units.json из проектов LT Maker
 *    - Находим РЕАЛЬНОЕ имя файла портрета (portrait_nid)
 *    - Иначе используем переданное имя как есть
 *
 * 2. ПОИСК ФАЙЛА (приоритет):
 *    a) lt-maker-fork/<project>.ltproj/resources/portraits/<name>.png (актуальные)
 *    b) server/assets/portraits/<name>.png (общий пул от AI)
 *    c) 404 → прозрачный PNG
 *
 * 3. ОБРАБОТКА:
 *    - Если PNG большой (атлас) → обрезаем до 96x80 (видимая область в игре)
 *    - Если PNG маленький → возвращаем как есть
 *
 * 4. КЭШИРОВАНИЕ:
 *    - ETag на основе mtime + размера обрезанного файла
 *    - 304 Not Modified при совпадении If-None-Match
 *    - no-cache + must-revalidate для актуальных данных
 */
export default async function handleGetPortrait(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const rawName = decodeURIComponent(
    url.pathname.split("/").pop()?.split("?")[0] || ""
  );
  const unitNid = url.searchParams.get("unitNid");

  // === Защита от directory traversal ===
  if (
    !rawName ||
    rawName.includes("..") ||
    rawName.includes("/") ||
    rawName.includes("\\")
  ) {
    return new Response(TRANSPARENT_PNG, {
      status: 404,
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    });
  }

  // === Шаг 1: Резолв имени через units.json (если передан unitNid) ===
  let actualPortraitName = rawName;

  if (unitNid) {
    try {
      for await (const entry of Deno.readDir(LT_MAKER_DIR)) {
        if (!entry.isDirectory || !entry.name.endsWith(".ltproj")) continue;
        const resolvedNid = await getPortraitNidFromUnitsJson(
          entry.name,
          unitNid
        );
        if (resolvedNid) {
          actualPortraitName = resolvedNid;
          console.log(
            `[get-portrait] 🎯 ${unitNid} → ${resolvedNid} (from ${entry.name})`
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
    // Fallback: ищем в общей папке server/assets/portraits/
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
    return new Response(TRANSPARENT_PNG, {
      status: 404,
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    });
  }

  // === Шаг 3: Читаем файл и обрезаем если это атлас ===
  try {
    const fileBytes = await Deno.readFile(filePath);

    // 🔧 Кропаем до видимой области (96x80) — так же как делает Lex Talionis
    const responseBytes = await cropToFirstFrame(fileBytes);

    // === Шаг 4: ETag для эффективного кэширования ===
    const etag = `"${mtime}-${responseBytes.length}"`;

    // 304 Not Modified — если клиент уже имеет актуальную версию
    if (req.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304 });
    }

    console.log(
      `[get-portrait] ✓ Serving: ${filename} (${responseBytes.length} bytes)`
    );

    return new Response(responseBytes, {
      headers: {
        "Content-Type": "image/png",
        // no-cache + must-revalidate: браузер ОБЯЗАН проверять ETag
        // перед использованием кэшированной версии
        "Cache-Control": "no-cache, must-revalidate, max-age=0",
        "Pragma": "no-cache",
        "Expires": "0",
        "ETag": etag,
        "Last-Modified": new Date(mtime).toUTCString(),
      },
    });
  } catch (err) {
    console.error(`[get-portrait] Error reading ${filePath}:`, err);
    return new Response(TRANSPARENT_PNG, {
      status: 500,
      headers: { "Content-Type": "image/png" },
    });
  }
}

export { handleGetPortrait };