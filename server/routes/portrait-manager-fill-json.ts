// ============================================================================
// 🆕 POST /portrait-manager/fill-json { imageBase64, originalName? }
//
// Уже загруженная картинка + промпт → vision-LLM → метаданные портрета.
// Ничего НЕ сохраняется: это чистое «заполни форму», решение принимает человек.
//
// АТЛАС 128×112:
//   • модель описывает MAIN-фрейм (0,0,96,80) — карта атласа уходит в промпт,
//     отдельным изображением летит кроп main ×4 nearest;
//   • blinkingOffset / smilingOffset считаются ДЕТЕРМИНИРОВАННО auto-frame-portrait.ts.
//     Модель их НЕ отдаёт by design (пиксели она не считает) — поэтому в её
//     сыром JSON этих ключей нет, и это нормально.
//
// 🆕 OFFSETS ГАРАНТИРОВАНЫ И ВИДНЫ:
//   • offsets лежат и внутри metadata, и НА ВЕРХНЕМ УРОВНЕ ответа;
//   • `offsetsSource`: "auto-frame" | "fallback" | "static" — откуда числа;
//   • note содержит сами числа → клиент показывает их в плашке без доп. правок;
//   • 🆕 при провале auto-frame атлас получает КАНОНИЧЕСКИЕ (24,24)/(16,40),
//     а не [0,0]: нули клеили патчи глаз/рта в левый верхний угол кадра.
//
// СТАТИК (любой другой размер): offsets = [0,0], staticPortrait = true.
//
// PNG-хелперы намеренно локальные (те же правила, что в portrait-manager.ts),
// чтобы роут не тянул за собой весь CRUD-модуль библиотеки.
// ============================================================================
import autoFramePortrait from "@/portrait-processing/auto-frame-portrait.ts";
import genPortraitMetadataFromImage from "@/ai/gen-portrait-metadata-from-image.ts";
import type { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";

const ATLAS_WIDTH = 128;
const ATLAS_HEIGHT = 112;
const MAX_IMAGE_BASE64_CHARS = 32 * 1024 * 1024;

// 🆕 Канонические offsets GBA-атласа (самые частые в библиотеке / EMPTY_FORM).
// Используются ТОЛЬКО если автодетект упал — лучше рабочая середина, чем нули.
const CANONICAL_BLINK: [number, number] = [24, 24];
const CANONICAL_SMILE: [number, number] = [16, 40];

type OffsetsSource = "auto-frame" | "fallback" | "static";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const name = raw.trim().replace(/\.png$/i, "");
  if (!name || /[\/\\]|\.\.|\0/.test(name)) return "";
  return name;
}

function fmtMb(chars: number): string {
  return `${(chars * 3 / 4 / 1024 / 1024).toFixed(1)} MB`;
}

function imagePayloadError(b64: unknown): string | null {
  if (typeof b64 !== "string" || b64.length === 0) {
    return "No image was sent (imageBase64 is empty). Choose or drop a PNG first.";
  }
  const raw = b64.startsWith("data:") && b64.includes(",") ? b64.split(",")[1] : b64;
  if (!raw) return "The image payload is empty (data URL without data).";
  if (raw.length > MAX_IMAGE_BASE64_CHARS) {
    return `Image is too large: ~${fmtMb(raw.length)} (limit ~${fmtMb(MAX_IMAGE_BASE64_CHARS)}).`;
  }
  return null;
}

function decodeBase64Image(b64: unknown): Uint8Array | null {
  if (imagePayloadError(b64)) return null;
  const raw = (b64 as string).startsWith("data:") ? (b64 as string).split(",")[1] : (b64 as string);
  try { return Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)); } catch { return null; }
}

function pngSizeFromBytes(buf: Uint8Array): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  const width = ((buf[16] << 24) | (buf[17] << 16) | (buf[18] << 8) | buf[19]) >>> 0;
  const height = ((buf[20] << 24) | (buf[21] << 16) | (buf[22] << 8) | buf[23]) >>> 0;
  if (!width || !height) return null;
  return { width, height };
}

function validatePngBytes(buf: Uint8Array): string | null {
  if (buf.length < 33) return "File is too small to be a PNG.";
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) {
    if (buf[i] !== sig[i]) return "Not a PNG (bad file signature). Re-export the image as PNG.";
  }
  if (String.fromCharCode(buf[12], buf[13], buf[14], buf[15]) !== "IHDR") {
    return "PNG is malformed: the first chunk is not IHDR.";
  }
  if (!pngSizeFromBytes(buf)) return "PNG header reports a zero size.";
  return null;
}

async function detectAtlasOffsets(
  bytes: Uint8Array,
): Promise<{ blinkingOffset: [number, number]; smilingOffset: [number, number] } | null> {
  const tmp = await Deno.makeTempFile({ suffix: ".png" });
  try {
    await Deno.writeFile(tmp, bytes);
    const offsets = await autoFramePortrait(tmp);
    const b = offsets.blinkingOffset;
    const s = offsets.smilingOffset;
    // Sanity: детектор обязан вернуть пару чисел в пределах main-фрейма.
    const ok = Array.isArray(b) && Array.isArray(s) &&
      b.length === 2 && s.length === 2 &&
      b.every((n) => Number.isFinite(n)) && s.every((n) => Number.isFinite(n));
    if (!ok) {
      console.warn("[portrait-fill-json] auto-frame returned malformed offsets:", offsets);
      return null;
    }
    return { blinkingOffset: [b[0], b[1]], smilingOffset: [s[0], s[1]] };
  } catch (err) {
    console.warn("[portrait-fill-json] auto-frame failed:", err instanceof Error ? err.message : String(err));
    return null;
  } finally {
    await Deno.remove(tmp).catch(() => {});
  }
}

function fmtOffset(o: [number, number]): string {
  return `(${o[0]},${o[1]})`;
}

export async function handlePortraitManagerFillJson(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return jsonResponse({ success: false, error: "Method Not Allowed" }, 405);
  }

  const body = await req.json().catch(() => null);
  if (!body) return jsonResponse({ success: false, error: "Invalid JSON body" }, 400);

  const payloadErr = imagePayloadError(body.imageBase64);
  if (payloadErr) return jsonResponse({ success: false, error: payloadErr }, 413);

  const bytes = decodeBase64Image(body.imageBase64);
  if (!bytes) return jsonResponse({ success: false, error: "imageBase64 is not valid base64." }, 400);

  const pngErr = validatePngBytes(bytes);
  if (pngErr) return jsonResponse({ success: false, error: pngErr }, 400);

  const size = pngSizeFromBytes(bytes)!;
  const isAtlas = size.width === ATLAS_WIDTH && size.height === ATLAS_HEIGHT;
  const name = cleanName(body.originalName);

  try {
    const vision = await genPortraitMetadataFromImage({
      imageBytes: bytes,
      isAtlas,
      width: size.width,
      height: size.height,
    });

    const warnings = [...vision.warnings];

    // ========================================================================
    // 🆕 OFFSETS: сервер — единственный источник правды.
    // Модель их не отдаёт (и не должна): координаты патчей считаются по пикселям.
    // ========================================================================
    let blinkingOffset: [number, number] = [0, 0];
    let smilingOffset: [number, number] = [0, 0];
    let offsetsSource: OffsetsSource = "static";
    let offsetsNote: string;

    if (isAtlas) {
      const offsets = await detectAtlasOffsets(bytes);
      if (offsets) {
        blinkingOffset = offsets.blinkingOffset;
        smilingOffset = offsets.smilingOffset;
        offsetsSource = "auto-frame";
        offsetsNote =
          `Offsets auto-detected from the atlas: blink ${fmtOffset(blinkingOffset)}, ` +
          `smile ${fmtOffset(smilingOffset)}.`;
      } else {
        // 🆕 НЕ нули: [0,0] клеит патчи глаз/рта в левый верхний угол кадра.
        blinkingOffset = [...CANONICAL_BLINK] as [number, number];
        smilingOffset = [...CANONICAL_SMILE] as [number, number];
        offsetsSource = "fallback";
        offsetsNote =
          `Offsets could NOT be auto-detected — canonical defaults applied: ` +
          `blink ${fmtOffset(blinkingOffset)}, smile ${fmtOffset(smilingOffset)}.`;
        warnings.push(
          "Auto-detect offsets failed for this atlas, so the canonical GBA defaults " +
            `${24},${24} / ${16},${40} were applied instead of 0,0. ` +
            "Check them on the atlas map, press «Auto-detect offsets» or set them by hand.",
        );
      }
    } else {
      offsetsNote = "Static portrait: no blink/talk frames, offsets stored as (0,0).";
    }

    const metadata: PortraitMetadata = {
      originalName: name,
      ...vision.metadata,
      blinkingOffset,
      smilingOffset,
    };
    if (isAtlas) delete metadata.staticPortrait;
    else metadata.staticPortrait = true;

    const note = (isAtlas
      ? `Atlas ${size.width}×${size.height}: the model described the main 96×80 frame (the eye/mouth patches were ignored). `
      : `Static portrait ${size.width}×${size.height}: the file is baked into a 96×80 game frame on save. `) +
      offsetsNote +
      ` The model does not return offsets — the server computes them.`;

    console.log(
      `[portrait-fill-json] ${isAtlas ? "atlas" : "static"} ${size.width}x${size.height}: ` +
        `${vision.filled.length} field(s), blink=${fmtOffset(blinkingOffset)} ` +
        `smile=${fmtOffset(smilingOffset)} (source=${offsetsSource})`,
    );

    return jsonResponse({
      success: true,
      metadata,
      filled: vision.filled,
      atlas: isAtlas,
      staticPortrait: !isAtlas,
      width: size.width,
      height: size.height,
      imageCount: vision.imageCount,
      // 🆕 Дублируем на верхнем уровне: offsets видно прямо в ответе,
      // не только внутри metadata (и сразу понятно, откуда они взялись).
      blinkingOffset,
      smilingOffset,
      offsetsSource,
      note,
      warnings,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[portrait-fill-json] failed:", message);
    return jsonResponse({ success: false, error: message }, 502);
  }
}