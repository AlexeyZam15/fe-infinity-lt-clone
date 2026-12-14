import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import {
  AppearanceDossierSchema,
  APPEARANCE_DOSSIER_FIELDS,
  type AppearanceDossier,
} from "@/ai/types/appearance-dossier.ts";
import type { CharacterIdea } from "@/ai/types/character-idea.ts";
import type { Character } from "@/types/character/character.ts";

export interface AppearanceDossierResult {
  dossier: AppearanceDossier;
  dossierTranslated?: Partial<AppearanceDossier>;
  lang?: string;
}

function shouldTranslate(lang?: string): boolean {
  return !!lang && lang.trim() !== "" && lang !== "none" && lang !== "en";
}

/**
 * Каноническая карта атласа 128×112 (GBA Fire Emblem / Lex Talionis).
 * Дописывается к portraitPrompt ДЕТЕРМИНИРОВАННО (после LLM и после перевода),
 * чтобы image-агент сразу получил точные размеры/offset'ы всех регионов —
 * координаты не зависят от того, как модель перескажет промпт.
 * Нумерация регионов совпадает со схемой пользователя и с AtlasMap на клиенте.
 *
 * Фон зафиксирован точно: RGB(128,160,128) / #80A080 — подтверждено двумя
 * источниками: COLORKEY в lt-maker-fork/app/constants.py (движок ключит именно
 * этот цвет в прозрачность) и replace-background-color-in-portraits.ts
 * (сервер нормализует фон библиотеки к нему). Manager add/update фон НЕ
 * нормализует, поэтому цвет обязан прийти из промпта уже правильным.
 *
 * 🆕 COLOR-KEY SAFETY: фон не должен встречаться ВНУТРИ персонажа — иначе
 * движок выключит эти пиксели в прозрачность (дыры в лице/теле). Правило
 * прописано явно в спеке + в systemMessage + в describe схемы.
 */
export const PORTRAIT_ATLAS_LAYOUT_SPEC =
  `TARGET OUTPUT: a single 128x112 pixel PNG sprite atlas in the GBA Fire Emblem / Lex Talionis portrait format — painterly pixel art, crisp 1-pixel outlines, no text, no labels, no grid lines, no borders between frames.
BACKGROUND (strict): the entire canvas background must be exactly one flat color: RGB(128, 160, 128), hex #80A080, a muted sage green, fully opaque (do NOT use PNG alpha transparency). Every background pixel in every region — behind the main bust, around the mini icon, behind all eye and mouth patches, and the unused block — must be exactly this value. No gradient, no vignette, no texture, no noise, no dithering, no shadow cast on the background, no lighting variation.
COLOR-KEY SAFETY (critical): RGB(128, 160, 128) is the engine's transparency key — it becomes transparent in-game. Therefore the background color must NEVER appear inside the character: no pixel of skin, highlights, shadows, hair, eyes, teeth, clothing, armor, weapon, outline or edge blending may equal RGB(128, 160, 128) or come within +/-12 of it in any channel, or those pixels will punch transparent holes through the face and body. Keep a deliberate contrast gap between the character palette and the background: for green-skinned races (orc, goblin, lizardman) paint skin greens clearly more saturated than the flat grey-sage background — highlights brighter and yellower (lime), shadows much darker — so no mid-tone ever lands on the background value. Mental test before output: if every RGB(128, 160, 128) pixel were erased, the character silhouette must stay completely solid — zero holes, zero eaten edge pixels.
Exact regions (x, y, width, height in pixels; origin at top-left):
(1) MAIN PORTRAIT (0,0,96,80): head-and-shoulders bust, default calm expression, eyes open, mouth closed. This is the master reference — every other frame must match its face geometry, palette, lighting and outline exactly.
(2) MINI PORTRAIT (96,0,32,32): a small simplified head-only icon of the same character, same colors.
(3) HALF-CLOSED EYES (96,32,32,16): the main portrait's exact eye region with eyelids half lowered (blink frame 1).
(4) CLOSED EYES (96,48,32,16): the same eye region with eyes fully closed (blink frame 2).
(5) DEFAULT MOUTH (96,64,32,16): the main portrait's exact mouth region, neutral closed mouth (used when not talking).
(6) SMILING TALK ROW — three 32x16 frames left to right at (0,80), (32,80), (64,80): the mouth region talking WHILE SMILING, in order: open mouth, half-open mouth, closed mouth.
(7) NEUTRAL TALK ROW — three 32x16 frames left to right at (0,96), (32,96), (64,96): the mouth region talking WITHOUT a smile, in order: open mouth, half-open mouth, closed mouth.
Leave (96,80,32,32) as plain flat background (unused).
ALIGNMENT & CONSISTENCY: regions 3–7 are 32x16 patches the engine pastes back onto the main portrait (eyes for 3–4, mouth for 5–7), so draw the eyes and mouth at the SAME relative position, scale, angle and palette as in the main portrait for a seamless overlay. Keep species/race, skin, hair, eyes, clothing/armor, accessories and distinctive marks identical in every frame, and reuse the dominant palette throughout. The background inside every patch must also be exactly RGB(128, 160, 128), and the color-key safety rule above applies inside the patches too.
FINAL CHECK before output: (a) every background pixel is exactly RGB(128, 160, 128); (b) zero character pixels equal or nearly equal that value; (c) character edges are hard pixel steps against the background — no halo, no soft blending; (d) all seven regions present, correctly placed and mutually aligned.`;

/**
 * Генерирует подробное визуальное досье персонажа на основе его лора.
 * Канон — английский (structured output). Перевод — отдельным батчем
 * translateStrings (нефатально). portraitPrompt остаётся английским каноном
 * (лучше для image-генераторов), но тоже переводится для отображения.
 *
 * 🆕 portraitPrompt = визуальный параграф персонажа (от LLM) + каноническая
 * спецификация атласа 128×112 (PORTRAIT_ATLAS_LAYOUT_SPEC, дописывается сервером).
 */
export default async function genAppearanceDossier({
  characterIdea,
  worldName,
  worldDescription,
  tone,
  targetLanguage,
}: {
  characterIdea: CharacterIdea;
  worldName?: string;
  worldDescription?: string;
  tone?: string;
  targetLanguage?: string;
}): Promise<AppearanceDossierResult> {
  const logger = getCurrentLogger();

  const systemMessage = `You are a character concept artist for a Fire Emblem fangame.
Produce a DETAILED, CONCRETE visual appearance dossier for the character, strictly consistent with the provided lore (physical description, backstory, personality, class direction, species hints). Do NOT contradict the lore; extrapolate plausible visual details only where the lore is silent.
Every field must be specific and visual (colors, shapes, materials, textures), not abstract.
The "portraitPrompt" field MUST be a single self-contained English paragraph describing ONLY the character's appearance for an image generator: head-and-shoulders GBA-style Fire Emblem portrait, painterly pixel-art look, flat solid muted sage-green background exactly RGB(128, 160, 128) which must NEVER appear inside the character's own colors (it is the engine transparency key — matching pixels would vanish in-game), including species/race, skin, hair, eyes, clothing/armor, accessories, distinctive features, dominant palette and mood. Keep proper names as-is. Do NOT describe the sprite-atlas layout, frame coordinates or pixel sizes — a canonical 128x112 atlas layout specification is appended automatically after generation. No markdown.`;

  const prompt = `Character first name: ${characterIdea.firstName}
Full name: ${characterIdea.fullName ?? "n/a"}
Gender: ${characterIdea.gender}
Age: ${characterIdea.age ?? "n/a"}
Class direction: ${characterIdea.classDirection ?? "n/a"}
Personality: ${characterIdea.personality ?? "n/a"}
Physical description (lore): ${characterIdea.physicalDescription ?? "n/a"}
Backstory (lore): ${characterIdea.backstory ?? "n/a"}
In-game description: ${characterIdea.inGameDescription ?? "n/a"}
World: ${worldName ?? "n/a"}
World description: ${worldDescription ?? "n/a"}
Tone: ${tone ?? "n/a"}`;

  const dossier = await generateStructuredData({
    fnName: "genAppearanceDossier",
    schema: AppearanceDossierSchema,
    systemMessage,
    prompt,
    temperature: 0.7,
    model: "strong",
  });

  let dossierTranslated: Partial<AppearanceDossier> | undefined;
  const lang = shouldTranslate(targetLanguage) ? targetLanguage : undefined;

  if (lang) {
    try {
      const values = APPEARANCE_DOSSIER_FIELDS.map((f) => dossier[f]);
      const translated = await translateStrings(values, lang);
      const obj: Record<string, string> = {};
      APPEARANCE_DOSSIER_FIELDS.forEach((f, i) => {
        const t = translated[i];
        if (t && t !== dossier[f]) obj[f] = t;
      });
      if (Object.keys(obj).length > 0) {
        dossierTranslated = obj as Partial<AppearanceDossier>;
      }
    } catch (err) {
      logger.error("Appearance dossier translation failed — keeping English", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 🆕 Каноническая карта атласа дописывается ПОСЛЕ перевода: переводится только
  // визуальный параграф, а точные координаты остаются английским каноном.
  // Кэш per-call хранит сырой ответ LLM (без спеки) → при resume спека не двоится.
  dossier.portraitPrompt = `${dossier.portraitPrompt.trim()}\n\n${PORTRAIT_ATLAS_LAYOUT_SPEC}`;

  return { dossier, dossierTranslated, lang };
}

/**
 * 🆕 Массовая генерация досье для новых персонажей главы (вызывается из
 * create-next-chapter ДО savePendingChapter, чтобы pending уже содержал досье).
 * Параллельно (Promise.allSettled), нефатально: упавший персонаж просто остаётся
 * без досье. Персонажи, у которых досье уже есть, пропускаются (идемпотентно).
 * Возвращает число успешно прикреплённых досье.
 */
export async function attachAppearanceDossiers(
  characters: Character[],
  ctx: {
    worldName?: string;
    worldDescription?: string;
    tone?: string;
    targetLanguage?: string;
  },
): Promise<number> {
  const logger = getCurrentLogger();
  if (!characters || characters.length === 0) return 0;

  const targets = characters.filter((c) => !c.appearanceDossier && c.characterIdea);
  if (targets.length === 0) return 0;

  const results = await Promise.allSettled(
    targets.map((c) =>
      genAppearanceDossier({
        characterIdea: c.characterIdea,
        worldName: ctx.worldName,
        worldDescription: ctx.worldDescription,
        tone: ctx.tone,
        targetLanguage: ctx.targetLanguage,
      })
    )
  );

  let count = 0;
  results.forEach((r, i) => {
    const c = targets[i];
    if (r.status === "fulfilled") {
      c.appearanceDossier = r.value.dossier;
      c.appearanceDossier_translated = r.value.dossierTranslated;
      c.appearanceDossier_lang = r.value.lang;
      count++;
    } else {
      logger.error("Appearance dossier failed for character — continuing without it", {
        character: c.characterIdea?.firstName,
        error: r.reason instanceof Error ? r.reason.message : String(r.reason),
      });
    }
  });

  logger.info(
    `[appearance-dossier] Attached ${count}/${targets.length} dossier(s) during chapter generation`,
  );
  return count;
}