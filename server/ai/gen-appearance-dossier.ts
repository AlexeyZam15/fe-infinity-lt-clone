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
 * Генерирует подробное визуальное досье персонажа на основе его лора.
 * Канон — английский (structured output). Перевод — отдельным батчем
 * translateStrings (нефатально). portraitPrompt остаётся английским каноном
 * (лучше для image-генераторов), но тоже переводится для отображения.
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
The "portraitPrompt" field MUST be a single self-contained English paragraph suitable for an image generator: head-and-shoulders GBA-style Fire Emblem portrait, painterly pixel-art look, clean solid background, including species/race, skin, hair, eyes, clothing/armor, accessories, distinctive features, dominant palette and mood. Keep proper names as-is. No markdown.`;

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