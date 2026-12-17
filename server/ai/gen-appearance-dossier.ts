import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import {
  AppearanceDossierSchema,
  APPEARANCE_DOSSIER_FIELDS,
  type AppearanceDossier,
} from "@/ai/types/appearance-dossier.ts";
import { buildPortraitPrompt } from "@/ai/build-portrait-prompt.ts";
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

// ============================================================================
// 🆕 КРАТКОСТЬ: жёсткие символьные потолки на поле. LLM инструктирован писать
// коротко, но если модель всё равно разговорилась — строка детерминированно
// режется по границе клаузы/запятой/слова, висящие предлоги снимаются.
// ============================================================================
const FIELD_CHAR_LIMITS: Record<(typeof APPEARANCE_DOSSIER_FIELDS)[number], number> = {
  summary: 150,
  face: 110,
  build: 90,
  skin: 90,
  hair: 80,
  eyes: 80,
  clothing: 120,
  accessories: 110,
  distinctiveFeatures: 110,
  palette: 70,
  vibe: 80,
};

const DANGLING_TAIL =
  /\s+(with|without|of|in|on|at|from|that|which|and|but|or|to|for|by|as|a|an|the)\b[^,;]*$/i;

function compactField(value: string, limit: number): string {
  const s = (value ?? "").trim().replace(/\s+/g, " ");
  if (s.length <= limit) return s;
  let t = s.slice(0, limit);
  let cutAt = -1;
  for (const sep of ["; ", ", "]) {
    const i = t.lastIndexOf(sep);
    if (i >= limit * 0.5) { cutAt = i; break; }
  }
  if (cutAt < 0) {
    const i = t.lastIndexOf(" ");
    if (i >= limit * 0.5) cutAt = i;
  }
  if (cutAt >= 0) t = t.slice(0, cutAt);
  t = t.replace(DANGLING_TAIL, "");
  t = t.replace(/[,;:\s]+$/, "").trim();
  return t || s.slice(0, limit).trim();
}

function compactDossierFields(
  fields: Omit<AppearanceDossier, "portraitPrompt">,
): Omit<AppearanceDossier, "portraitPrompt"> {
  const out = { ...fields };
  for (const f of APPEARANCE_DOSSIER_FIELDS) {
    out[f] = compactField(out[f], FIELD_CHAR_LIMITS[f]);
  }
  return out;
}

/**
 * 🆕 Генерирует КРАТКОЕ визуальное досье персонажа (11 полей) на основе его лора:
 * summary — одно предложение, остальные поля — сжатые строки-заметки.
 * portraitPrompt НЕ запрашивается у LLM — он собирается детерминированно
 * из полей досье + стилистики истории (tone/worldDescription, build-portrait-prompt.ts).
 * Технический формат фиксирован (pixel art 96×80 + фон-ключ RGB(128,160,128)),
 * стиль — из истории.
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
Produce a COMPACT visual appearance dossier: short concrete visual notes, NOT prose paragraphs.
Field budgets (HARD):
- summary: ONE short sentence, max ~18 words — who they are + the single most striking visual trait.
- face / build / skin / hair / eyes / clothing / accessories / distinctiveFeatures: ONE line of comma-separated traits, max ~12 words each (fewer is better). Colors, shapes, materials only.
- palette: 3-5 color names, comma-separated, nothing else.
- vibe: 2-5 words (mood / archetype).
No explanations, no backstory retelling, no "indicating/suggesting/emphasizing" filler, no full sentences outside summary.
Stay strictly consistent with the lore (physical description, backstory, personality, class direction, species hints); extrapolate plausible visual details only where the lore is silent.
The visual style must fit the story's world and tone — they drive the portrait art direction.
Do NOT write any image-generator prompt, atlas layout, coordinates or pixel sizes — the prompt is assembled server-side from your fields. Keep proper names as-is. No markdown.`;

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

  const fields = await generateStructuredData({
    fnName: "genAppearanceDossier",
    schema: AppearanceDossierSchema,
    systemMessage,
    prompt,
    temperature: 0.7,
    model: "strong",
  });

  // 🆕 Кламп кратости + детерминированный промпт (без LLM), стиль из истории.
  const compact = compactDossierFields(fields);
  const dossier: AppearanceDossier = {
    ...compact,
    portraitPrompt: buildPortraitPrompt(compact, { tone, worldName, worldDescription }),
  };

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
 * Массовая генерация досье для новых персонажей главы (до savePendingChapter).
 * Параллельно, нефатально; персонажи с уже имеющимся досье пропускаются.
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