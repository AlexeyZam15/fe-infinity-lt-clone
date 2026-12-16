// ============================================================================
// Подготовка PNG перед загрузкой. КЛИЕНТ НЕ РЕСАЙЗИТ И НЕ ИСПОЛЬЗУЕТ CANVAS.
//
// Прежние версии жали картинку canvas'ом (мыло) — это убрано полностью.
// Модуль только:
//   • читает размеры из IHDR (24 байта, без декодирования);
//   • проверяет сигнатуру PNG и лимит загрузки;
//   • отдаёт ИСХОДНЫЕ БАЙТЫ файла — байт в байт.
//
// Что делает сервер (optimize-portrait-png.ts) — зависит от размера:
//   • АТЛАС 128×112 → lossless-перекод (indexed palette / RGB без альфы /
//     adaptive PNG filters / zlib, метаданные отбрасываются). Размер и пиксели
//     не меняются.
//   • СТАТИК (любой другой размер) → ЗАПЕКАНИЕ игрового кадра 96×80:
//     кроп (6:5 сверху, если арт заполняет кадр, иначе ink-bbox) → area-average
//     → snap к палитре исходника → фон точный #80A080, кайма без цвета фона.
//     Именно этот кадр хранится в библиотеке и показывается сайтом и игрой.
//
// Нетронутый аплоад в любом случае уходит в assets/portraits/originals/<name>.png,
// поэтому полное качество не теряется — дублей полного размера в библиотеке нет.
// ============================================================================
import { bytesToBase64 } from "./helpers";

export const ATLAS_W = 128;
export const ATLAS_H = 112;
// 🆕 Игровой кадр, в который сервер запекает статичные портреты.
export const FRAME_W = 96;
export const FRAME_H = 80;
// Должно совпадать с серверным лимитом: 32 МБ base64 ≈ 24 МБ файла.
export const MAX_UPLOAD_BYTES = 24 * 1024 * 1024;

export interface PreparedPortraitPng {
  base64: string;
  dataUrl: string;
  bytes: number;
  width: number;
  height: number;
  originalBytes: number;
  originalWidth: number;
  originalHeight: number;
  changed: boolean;
  note?: string;
}

function fmtBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

export async function preparePortraitPng(file: File): Promise<PreparedPortraitPng> {
  const raw = new Uint8Array(await file.arrayBuffer());

  if (raw.length < 24) throw new Error("File is too small to be a PNG.");
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) {
    if (raw[i] !== sig[i]) throw new Error("Not a PNG — re-export the image as PNG.");
  }

  const width = ((raw[16] << 24) | (raw[17] << 16) | (raw[18] << 8) | raw[19]) >>> 0;
  const height = ((raw[20] << 24) | (raw[21] << 16) | (raw[22] << 8) | raw[23]) >>> 0;
  if (!width || !height) throw new Error("PNG header reports a zero size.");

  if (raw.length > MAX_UPLOAD_BYTES) {
    throw new Error(
      `PNG is ${fmtBytes(raw.length)}, above the ${fmtBytes(MAX_UPLOAD_BYTES)} upload limit. ` +
      `The upload itself is never resized, but the library keeps only the baked ` +
      `${FRAME_W}×${FRAME_H} game frame — export at 8-bit depth or fewer pixels ` +
      `(2048 px is plenty).`,
    );
  }

  const base64 = bytesToBase64(raw);
  const isAtlas = width === ATLAS_W && height === ATLAS_H;
  const isFrame = width === FRAME_W && height === FRAME_H;

  const note = isAtlas
    ? `Atlas ${width}×${height} uploaded byte-for-byte (${fmtBytes(raw.length)}). ` +
      `The server compresses it losslessly — size and pixels stay unchanged.`
    : isFrame
      ? `Already a ${FRAME_W}×${FRAME_H} game frame (${fmtBytes(raw.length)}), uploaded byte-for-byte. ` +
        `The server re-checks the flat #80A080 background and the palette; this upload is kept in originals/.`
      : `Uploaded byte-for-byte: ${width}×${height}, ${fmtBytes(raw.length)}. ` +
        `On save the server bakes the ${FRAME_W}×${FRAME_H} game frame ` +
        `(crop → area-average → snap to the source palette, flat #80A080 background, no color fringe). ` +
        `The library, the site and the game all show that frame; this full-resolution original ` +
        `is kept in assets/portraits/originals/.`;

  return {
    base64,
    dataUrl: `data:image/png;base64,${base64}`,
    bytes: raw.length,
    width,
    height,
    originalBytes: raw.length,
    originalWidth: width,
    originalHeight: height,
    changed: false,
    note,
  };
}