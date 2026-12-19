// ============================================================================
// 🆕 Fill JSON: описание портрета ПО КАРТИНКЕ через vision-LLM.
//
// Картинка + промпт уходят в локальный прокси :5000 на ОТДЕЛЬНЫЙ эндпоинт
// /v1/vision/chat/completions (src/vision_chat.py): он прикрепляет файл к чату
// chat.qwen.ai и возвращает структурированный JSON. Текстовый /v1/chat/completions
// картинки не умеет — там content-парты схлопываются в текст.
//
// АТЛАС 128×112 — это НЕ одна картинка, а лист: main 96×80 + mini + патчи глаз/рта.
// Поэтому:
//   • в промпт уходит КАРТА атласа (модель не принимает патчи за других персонажей);
//   • кроме самого листа отправляется кроп main-фрейма 96×80, увеличенный ×4
//     nearest — модели банально легче читать лицо;
//   • offsets модель НЕ угадывает: их считает auto-frame-portrait.ts (роут).
//
// СТАТИК (любой другой размер) — один кадр; для аплоада он ужимается до 1024 px
// по длинной стороне (исходник в библиотеку/originals не трогается — это только
// копия для LLM).
//
// 🆕 ВОЗВРАТ ВСЕХ ПОЛЕЙ: модель обязана отдать species ("human" для людей),
// skinColor (реальный видимый тон), facialExpression (что делает лицо) и
// 🆕 hairstyle (стрижка ОТДЕЛЬНО от цвета; "bald"/"covered" по канону).
// 🆕 species дополнительно приводится к КАНОНИЧЕСКОМУ ключу (canonicalSpecies):
// "Ork"/"Ork (Warboss)"/"orc" → "orc", чтобы в фильтре не плодились дубли.
//
// Ответ нормализуется (синонимы пола/возраста, чистка "none"/"n/a", клампы) и
// валидируется Zod-схемой; при провале — ОДИН коррекционный ретрай с текстом ошибки.
// ============================================================================
import { Image } from "imagescript";
import { z } from "zod";
import { canonicalSpecies } from "@/portrait-processing/canonical-species.ts";

const PROXY_URL = Deno.env.get("VISION_PROXY_URL") ??
  "http://127.0.0.1:5000/v1/vision/chat/completions";
const FETCH_TIMEOUT_MS = 300_000;

const ATLAS_W = 128;
const ATLAS_H = 112;
const MAIN_W = 96;
const MAIN_H = 80;
const MAIN_UPSCALE = 4;
const MAX_LLM_SIDE = 1024;
const MAX_LLM_BYTES = 8 * 1024 * 1024;

// ============================================================================
// Схема ответа модели (без originalName / offsets / staticPortrait — их считает
// сервер). species / skinColor / facialExpression / hairstyle ОБЯЗАТЕЛЬНЫЕ КЛЮЧИ.
// ============================================================================
const PortraitVisionSchema = z.object({
  gender: z.enum(["male", "female"]),
  age: z.enum(["child", "young adult", "mature adult", "elderly"]),
  hairColor: z.string(),
  hairstyle: z.string(),
  eyeColor: z.string(),
  vibe: z.string(),
  clothing: z.string(),
  species: z.string(),
  skinColor: z.string(),
  facialExpression: z.string(),
  distinctiveFeatures: z.string().optional(),
  headgear: z.string().optional(),
  facialHair: z.string().optional(),
  accessories: z.string().optional(),
});

export type PortraitVisionMetadata = z.infer<typeof PortraitVisionSchema>;

const RESPONSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    gender: { type: "string", enum: ["male", "female"] },
    age: { type: "string", enum: ["child", "young adult", "mature adult", "elderly"] },
    hairColor: { type: "string", minLength: 1 },
    hairstyle: { type: "string" },
    eyeColor: { type: "string", minLength: 1 },
    vibe: { type: "string", minLength: 1 },
    clothing: { type: "string", minLength: 1 },
    species: { type: "string", minLength: 1 },
    skinColor: { type: "string" },
    facialExpression: { type: "string", minLength: 1 },
    distinctiveFeatures: { type: "string" },
    headgear: { type: "string" },
    facialHair: { type: "string" },
    accessories: { type: "string" },
  },
  required: [
    "gender", "age", "hairColor", "hairstyle", "eyeColor", "vibe", "clothing",
    "species", "skinColor", "facialExpression",
  ],
};

export interface PortraitVisionResult {
  metadata: PortraitVisionMetadata;
  filled: string[];
  warnings: string[];
  imageCount: number;
  promptChars: number;
}

interface VisionImage {
  name: string;
  dataUrl: string;
  description: string;
}

function bytesToBase64(buf: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

function dataUrl(bytes: Uint8Array): string {
  return `data:image/png;base64,${bytesToBase64(bytes)}`;
}

// ============================================================================
// Подготовка картинок для модели
// ============================================================================
async function buildVisionImages(
  bytes: Uint8Array,
  isAtlas: boolean,
  width: number,
  height: number,
): Promise<{ images: VisionImage[]; warnings: string[] }> {
  const warnings: string[] = [];

  if (isAtlas) {
    const images: VisionImage[] = [{
      name: "portrait_atlas.png",
      dataUrl: dataUrl(bytes),
      description: `the FULL sprite atlas, ${ATLAS_W}×${ATLAS_H} px, unmodified`,
    }];
    try {
      const img = await Image.decode(bytes);
      const main = img.clone().crop(0, 0, MAIN_W, MAIN_H);
      main.resize(MAIN_W * MAIN_UPSCALE, MAIN_H * MAIN_UPSCALE);
      const mainBytes = new Uint8Array(await main.encode());
      images.push({
        name: "portrait_main_frame.png",
        dataUrl: dataUrl(mainBytes),
        description:
          `the MAIN dialogue frame cropped from the atlas at (0,0) ${MAIN_W}×${MAIN_H} ` +
          `and upscaled ×${MAIN_UPSCALE} nearest-neighbour — THIS is the character to describe`,
      });
    } catch (err) {
      warnings.push(
        `Could not crop the main frame for the LLM (${err instanceof Error ? err.message : String(err)}); ` +
        `the full atlas was sent alone.`,
      );
    }
    return { images, warnings };
  }

  // Статик: один кадр. Большие исходники ужимаем ТОЛЬКО для модели.
  let payload = bytes;
  let note = `a single static portrait, ${width}×${height} px`;
  if (Math.max(width, height) > MAX_LLM_SIDE || bytes.length > MAX_LLM_BYTES) {
    try {
      const img = await Image.decode(bytes);
      const scale = MAX_LLM_SIDE / Math.max(img.width, img.height);
      const nw = Math.max(1, Math.round(img.width * scale));
      const nh = Math.max(1, Math.round(img.height * scale));
      img.resize(nw, nh);
      payload = new Uint8Array(await img.encode());
      note = `a single static portrait, original ${width}×${height} px, ` +
        `downscaled to ${nw}×${nh} for this upload only (the library keeps the full original)`;
    } catch (err) {
      warnings.push(
        `Could not downscale the portrait for the LLM (${err instanceof Error ? err.message : String(err)}); ` +
        `the full-size image was sent.`,
      );
    }
  }
  return {
    images: [{ name: "portrait.png", dataUrl: dataUrl(payload), description: note }],
    warnings,
  };
}

// ============================================================================
// Промпт
// ============================================================================
const SYSTEM_MESSAGE = `You are a pixel-art portrait analyst for the asset library of a 16-bit SNES/GBA-era tactical RPG (Fire Emblem / Lex Talionis engine).
You LOOK at the attached image and report ONLY what is actually visible in it. You never invent a character, a story, a name, props or colours.
You answer with ONE raw JSON object and nothing else. Every required key is ALWAYS present — an empty string is better than a missing key.`;

const ATLAS_LAYOUT = `ATLAS LAYOUT (GBA Fire Emblem / Lex Talionis, exactly ${ATLAS_W}×${ATLAS_H} px):
main frame        (0,0)    ${MAIN_W}×${MAIN_H}   <- THE CHARACTER you must describe
mini icon         (96,0)   32×32
eyes half-closed  (96,32)  32×16
eyes closed       (96,48)  32×16
default mouth     (96,64)  32×16
talk + smile row  (0,80), (32,80), (64,80)   32×16 each
talk neutral row  (0,96), (32,96), (64,96)   32×16 each
unused block      (96,80)  32×32  (flat background)
The small 32×16 / 32×32 blocks are crops of the SAME character's eyes and mouth pasted on flat background.
They are NOT other characters, NOT a cast sheet, NOT accessories, NOT extra faces.
Describe exactly ONE character: the MAIN frame at (0,0). Ignore the mini icon, the eye/mouth patches and the unused block.`;

const FIELD_RULES = `FIELDS (all values in English, lowercase, short noun phrases — no sentences, no hex codes, no franchise/brand names):
REQUIRED (always present, never null):
gender            "male" | "female" — the visual read of the face/body.
age               "child" | "young adult" | "mature adult" | "elderly".
hairColor         dominant hair colour, 1–3 words ("black", "silver", "dark green"). Use "bald" for a bare head.
                  If the hair is completely hidden under headgear, use "covered".
hairstyle         ALWAYS the visible haircut / style, 2–6 words ("short cropped", "long braided", "topknot",
                  "shoulder-length mane", "wild matted tangle", "oiled slick-back"). Bare head => "bald".
                  Hair completely hidden under headgear => "covered". NEVER the colour — that is hairColor.
eyeColor          iris colour, 1–2 words. Stylised solid dark pixel eyes with no iris => "dark".
                  Eyes shut / unreadable => "dark".
vibe              EXACTLY three adjectives, comma separated ("stern, confident, authoritative").
clothing          the visible garment or armour, 2–8 words, material + colour ("blue tunic with white scarf",
                  "dented steel pauldrons over oilcloth"). Bare torso => "bare-chested".
species           ALWAYS the race, ONE lowercase word, no subspecies in parentheses: "human" when the character
                  is human; otherwise the base race name (orc, goblin, grot, elf, dwarf, lizardman, dragon,
                  demon, beastkin, skeleton…). Write "orc" (not "Ork"/"Ork (Warboss)"); subspecies detail belongs
                  in distinctiveFeatures, not here. Never omit, never null.
skinColor         ALWAYS the visible skin tone, 1–3 words: "fair", "tan", "olive", "brown", "dark brown",
                  "green", "ashen grey", "blue"… Report normal human tones too — do NOT skip them.
facialExpression  ALWAYS what the face is doing, 2–6 words: "stern frown", "faint confident smirk",
                  "wide battle grin", "calm neutral stare", "grief-stricken frown". Brows + mouth + read;
                  NEVER the eye shape (eyes are locked by the art canon).
OPTIONAL — OMIT THE KEY ENTIRELY when it does not apply. Never write "none", "no", "n/a", "unknown", "not visible", "-":
distinctiveFeatures prominent traits: tusks, pointed ears, horns, scales, fangs, facial scar, eyepatch, war paint,
                  subspecies markers (warboss, nob, …).
headgear            ONLY what is worn ON the head: helmet, hood, bandana, crown, hat, goggles pushed up.
facialHair          beard / mustache / goatee / stubble / sideburns.
accessories         eyewear, earrings, jewellery, piercings, necklace — NOT headgear, NOT weapons.`;

const OUTPUT_RULES = `OUTPUT:
Return ONLY the raw JSON object with the keys above. No markdown, no code fences, no commentary.
Never output originalName, blinkingOffset, smilingOffset or staticPortrait — the server computes them.
Never mention the background colour, the pixel grid, the atlas layout or the image files inside the values.
Never mention weapons, tools, bags, banners or hands — the library describes a head-and-shoulders bust only.`;

const BACKGROUND_NOTE = `BACKGROUND: the flat sage-green RGB(128,160,128) / #80A080 (or transparency) is the engine colour key.
It is NOT clothing, NOT skin, NOT an object and NOT part of the character. Never describe it.`;

function buildPrompt(images: VisionImage[], isAtlas: boolean, width: number, height: number): string {
  const manifest = images
    .map((img, i) => `${i + 1}. "${img.name}" — ${img.description}.`)
    .join("\n");
  const head = isAtlas
    ? `The attached image is a SPRITE ATLAS ${width}×${height}, not a single illustration.
${ATLAS_LAYOUT}`
    : `The attached image is a SINGLE STATIC PORTRAIT ${width}×${height} — one face, no animation frames.
` +
      `The library bakes it into a ${MAIN_W}×${MAIN_H} dialogue frame, so describe the head-and-shoulders bust.`;
  return `TASK: look at the attached portrait and fill the library metadata JSON. Fill EVERY required key — the library stores the complete JSON for each portrait.

ATTACHED IMAGES (in order):
${manifest}

${head}

${BACKGROUND_NOTE}

${FIELD_RULES}

${OUTPUT_RULES}`;
}

// ============================================================================
// Нормализация ответа
// ============================================================================
const EMPTYISH =
  /^(none|no|n\/a|na|null|unknown|unclear|not visible|not shown|not applicable|not determined|cannot determine|nothing|absent|hidden|unseen|[-—.])$/i;
const NEGATED = /^(no|without|none)\b/i;
const HUMAN_SPECIES = /^(human|humankind|mortal|person|man|woman|male|female|none)$/i;

const LIMITS: Record<string, number> = {
  hairColor: 40,
  hairstyle: 80,
  eyeColor: 40,
  vibe: 60,
  clothing: 120,
  species: 40,
  skinColor: 60,
  facialExpression: 80,
  distinctiveFeatures: 160,
  headgear: 80,
  facialHair: 60,
  accessories: 100,
};

function phrase(raw: unknown, limit: number): string {
  if (typeof raw !== "string") return "";
  let s = raw.replace(/\s+/g, " ").trim();
  s = s.replace(/^["'`]+|["'`]+$/g, "").trim();
  s = s.replace(/[.;,\s]+$/, "").trim();
  if (s.length > limit) {
    const cut = s.slice(0, limit);
    const at = cut.lastIndexOf(" ");
    s = (at > limit * 0.5 ? cut.slice(0, at) : cut).trim();
  }
  return s;
}

function optionalPhrase(raw: unknown, limit: number): string | undefined {
  const s = phrase(raw, limit);
  if (!s || EMPTYISH.test(s) || NEGATED.test(s)) return undefined;
  return s;
}

function normalizeGender(raw: unknown): "male" | "female" | null {
  const s = String(raw ?? "").trim().toLowerCase();
  if (/^(male|m|man|boy|he|masculine)$/.test(s)) return "male";
  if (/^(female|f|woman|girl|she|feminine)$/.test(s)) return "female";
  if (s.includes("female") || s.includes("woman") || s.includes("girl")) return "female";
  if (s.includes("male") || s.includes("man") || s.includes("boy")) return "male";
  return null;
}

function normalizeAge(raw: unknown): PortraitVisionMetadata["age"] | null {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "child" || s === "young adult" || s === "mature adult" || s === "elderly") return s;
  if (/child|kid|boy|girl|teen|young|youth|adolescent/.test(s) && !/young adult/.test(s)) {
    return /teen|youth|adolescent|young/.test(s) ? "young adult" : "child";
  }
  if (/middle|mature|adult|средних/.test(s)) return "mature adult";
  if (/old|elder|aged|senior|grey|gray/.test(s)) return "elderly";
  if (/adult/.test(s)) return "young adult";
  return null;
}

function normalizeVibe(raw: unknown): string {
  const s = phrase(raw, 120).toLowerCase();
  if (!s) return "";
  let parts = s.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 3) parts = s.split(/[\s,]+/).map((p) => p.trim()).filter(Boolean);
  return parts.slice(0, 3).join(", ");
}

/** null → ключ опущен (LLM любит null в опциональных полях, Zod .optional() его не принимает). */
function stripNulls(input: unknown): unknown {
  if (Array.isArray(input)) return input.map(stripNulls);
  if (input !== null && typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v === null) continue;
      out[k] = stripNulls(v);
    }
    return out;
  }
  return input;
}

function normalizeRaw(raw: unknown): Record<string, unknown> {
  const src = (stripNulls(raw) ?? {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  const gender = normalizeGender(src.gender);
  if (gender) out.gender = gender;
  const age = normalizeAge(src.age);
  if (age) out.age = age;

  const hair = phrase(src.hairColor, LIMITS.hairColor).toLowerCase();
  const hairFinal = hair && !EMPTYISH.test(hair) ? hair : "unseen";
  out.hairColor = hairFinal;

  // 🆕 hairstyle ОБЯЗАТЕЛЬНЫЙ КЛЮЧ: стрижка отдельно от цвета. Если модель не
  // дала значение — детерминированный фоллбэк из hairColor ("bald"/"covered"),
  // иначе пустая строка (ключ остаётся, как у skinColor).
  const hs = phrase(src.hairstyle, LIMITS.hairstyle).toLowerCase();
  out.hairstyle = (!hs || EMPTYISH.test(hs))
    ? (hairFinal === "bald" ? "bald" : hairFinal === "covered" ? "covered" : "")
    : hs;

  const eyes = phrase(src.eyeColor, LIMITS.eyeColor).toLowerCase();
  out.eyeColor = eyes && !EMPTYISH.test(eyes) ? eyes : "dark";

  const vibe = normalizeVibe(src.vibe);
  out.vibe = vibe || "neutral, calm, steady";

  const clothing = phrase(src.clothing, LIMITS.clothing).toLowerCase();
  out.clothing = clothing && !EMPTYISH.test(clothing) ? clothing : "not visible";

  // 🆕 species ОБЯЗАТЕЛЕН + канонический ключ: человек → "human",
  // "Ork"/"Ork (Warboss)"/"orc" → "orc" (без дублей в фильтре).
  const speciesRaw = phrase(src.species, LIMITS.species).toLowerCase();
  out.species = (!speciesRaw || EMPTYISH.test(speciesRaw) || HUMAN_SPECIES.test(speciesRaw))
    ? "human"
    : canonicalSpecies(speciesRaw);

  // 🆕 skinColor ОБЯЗАТЕЛЬНЫЙ КЛЮЧ: реальный видимый тон, человеческие тона НЕ вырезаются.
  const skin = phrase(src.skinColor, LIMITS.skinColor).toLowerCase();
  out.skinColor = (!skin || EMPTYISH.test(skin)) ? "" : skin;

  // 🆕 facialExpression ОБЯЗАТЕЛЬНА: что делает лицо; фоллбэк — нейтральное чтение.
  const fx = phrase(src.facialExpression, LIMITS.facialExpression).toLowerCase();
  out.facialExpression = (!fx || EMPTYISH.test(fx)) ? "calm, neutral" : fx;

  const features = optionalPhrase(src.distinctiveFeatures, LIMITS.distinctiveFeatures)?.toLowerCase();
  if (features) out.distinctiveFeatures = features;
  const headgear = optionalPhrase(src.headgear, LIMITS.headgear)?.toLowerCase();
  if (headgear) out.headgear = headgear;
  const facial = optionalPhrase(src.facialHair, LIMITS.facialHair)?.toLowerCase();
  if (facial) out.facialHair = facial;
  const acc = optionalPhrase(src.accessories, LIMITS.accessories)?.toLowerCase();
  if (acc) out.accessories = acc;

  return out;
}

function extractJson(text: string): unknown {
  let s = (text ?? "").trim();
  if (s.startsWith("```")) {
    const nl = s.indexOf("\n");
    if (nl >= 0) s = s.slice(nl + 1);
    if (s.trimEnd().endsWith("```")) s = s.trimEnd().slice(0, -3);
    s = s.trim();
  }
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end <= start) throw new SyntaxError("The model returned no JSON object");
  return JSON.parse(s.slice(start, end + 1));
}

// ============================================================================
// Вызов прокси
// ============================================================================
async function callVisionProxy(
  images: VisionImage[],
  prompt: string,
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "qwen",
        system: SYSTEM_MESSAGE,
        prompt,
        images: images.map((i) => ({ name: i.name, dataUrl: i.dataUrl })),
        temperature: 0.3,
        response_format: {
          type: "json_schema",
          json_schema: { name: "portrait_metadata", schema: RESPONSE_JSON_SCHEMA, strict: true },
        },
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (err) {
    throw new Error(
      `Vision proxy not reachable at ${PROXY_URL}. Start it: python main.py (mantella_deepseek), ` +
      `model=qwen, auto-mode ON. ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  // deno-lint-ignore no-explicit-any
  let payload: any = null;
  try { payload = await res.json(); } catch { /* ignore */ }

  if (!res.ok) {
    const msg = payload?.message || payload?.error?.message ||
      (typeof payload?.error === "string" ? payload.error : "") || `HTTP ${res.status}`;
    let hint = "";
    if (res.status === 409) {
      hint = " (proxy GUI: model=qwen, auto-mode ON, no other generation running)";
    } else if (res.status === 503) {
      hint = " (proxy GUI: browser connected & logged into chat.qwen.ai; the image must attach to the chat)";
    } else if (res.status === 429) {
      hint = " (Qwen message limit reached — wait for the reset)";
    }
    throw new Error(`Portrait vision failed: ${msg}${hint}`);
  }

  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("Vision proxy returned an empty answer");
  }
  return content;
}

export default async function genPortraitMetadataFromImage({
  imageBytes,
  isAtlas,
  width,
  height,
}: {
  imageBytes: Uint8Array;
  isAtlas: boolean;
  width: number;
  height: number;
}): Promise<PortraitVisionResult> {
  const { images, warnings } = await buildVisionImages(imageBytes, isAtlas, width, height);
  const basePrompt = buildPrompt(images, isAtlas, width, height);

  let validationHint = "";
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const prompt = validationHint
      ? `${basePrompt}

PREVIOUS RESPONSE FAILED VALIDATION — FIX EXACTLY THESE PROBLEMS:
${validationHint}
Return the FULL corrected JSON object with EVERY required key (gender, age, hairColor, hairstyle, eyeColor, vibe, clothing, species, skinColor, facialExpression). Keep every valid value identical.`
      : basePrompt;

    const started = performance.now();
    const answer = await callVisionProxy(images, prompt);

    let parsed: PortraitVisionMetadata;
    try {
      parsed = PortraitVisionSchema.parse(normalizeRaw(extractJson(answer)));
    } catch (err) {
      lastError = err;
      validationHint = (err instanceof Error ? err.message : String(err)).slice(0, 1500);
      console.warn(
        `[portrait-fill-json] attempt ${attempt} failed validation: ${validationHint.slice(0, 300)}`,
      );
      continue;
    }

    const filled = Object.keys(parsed).filter((k) => {
      const v = (parsed as Record<string, unknown>)[k];
      return typeof v === "string" && v.length > 0;
    });
    console.log(
      `[portrait-fill-json] ${isAtlas ? "atlas" : "static"} ${width}x${height}, ` +
      `${images.length} image(s), prompt ${prompt.length} chars, ` +
      `${filled.length} field(s) in ${Math.round(performance.now() - started)} ms (attempt ${attempt})`,
    );
    return { metadata: parsed, filled, warnings, imageCount: images.length, promptChars: basePrompt.length };
  }

  throw new Error(
    `The model did not return valid portrait metadata: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
  );
}