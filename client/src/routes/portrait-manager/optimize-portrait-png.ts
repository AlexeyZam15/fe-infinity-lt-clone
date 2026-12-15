// ============================================================================
// Подготовка PNG перед загрузкой. НИКАКОГО РЕСАЙЗА, НИКАКОГО CANVAS.
//
// Прежние версии жали картинку canvas'ом (мыло) и сервер потом резал её в
// 96×80 (необратимо). 96×80 = 7680 пикселей — детализированный арт туда не
// влезает физически, поэтому ресайз убран полностью.
//
// Теперь модуль только:
//   • читает размеры из IHDR (24 байта, без декодирования);
//   • проверяет сигнатуру PNG и лимит загрузки;
//   • отдаёт ИСХОДНЫЕ БАЙТЫ файла — байт в байт.
//
// Вес снимает сервер lossless-перекодом (indexed palette / RGB без альфы /
// adaptive PNG filters / zlib, метаданные отбрасываются) — размеры не меняются.
// ============================================================================
import { bytesToBase64 } from "./helpers";

export const ATLAS_W = 128;
export const ATLAS_H = 112;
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
      `Your art is never resized — export it at 8-bit depth or fewer pixels ` +
      `(2048 px is plenty: the dialog frame shows 96×80).`,
    );
  }

  const base64 = bytesToBase64(raw);
  const isAtlas = width === ATLAS_W && height === ATLAS_H;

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
    note: isAtlas
      ? `Atlas ${width}×${height} uploaded byte-for-byte (${fmtBytes(raw.length)}). The server compresses it losslessly.`
      : `Original pixels preserved: ${width}×${height}, ${fmtBytes(raw.length)}. No resizing — the server only reduces file weight losslessly and keys the background to #80A080.`,
  };
}