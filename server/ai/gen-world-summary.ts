import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { z } from "zod";
import { resolveUniverse, universeCanonBlock, universeLabel } from "@/ai/universe-canon.ts";

export const worldSummarySchema = z.object({
  worldName: z.string(),
  worldName_translated: z.string().optional(),
  description: z.string(),
  description_translated: z.string().optional(),
  /** 🆕 Канон сеттинга — перезаписывается сервером детерминированно. */
  universe: z.string().optional(),
});

export type WorldSummary = z.infer<typeof worldSummarySchema>;

export default async function genWorldSummary({
  gameName,
  gameDescription,
  tone,
  targetLanguage,
  universe,
}: {
  gameName: string;
  gameDescription: string;
  tone: string;
  targetLanguage?: string;
  /** 🆕 Явное имя вселенной от пользователя (иначе детект по концепту). */
  universe?: string;
}): Promise<WorldSummary> {
  const shouldTranslate = targetLanguage &&
    typeof targetLanguage === "string" &&
    targetLanguage.trim() !== "" &&
    targetLanguage !== "none" &&
    targetLanguage !== "en";

  // 🆕 Вселенная: явный ввод → детект по концепту/тону/имени.
  const canon = resolveUniverse(universe, gameDescription, tone, gameName);
  const universeBlock = universeCanonBlock(canon, "world");

  let systemMessage = `You are a Fire Emblem Fangame World Builder!

Your task is to create a detailed, unique, and inventive world and storyline for a Fire Emblem fangame,
ensuring it is original and distinct from existing games. The user will provide a few words
describing the general direction of the world or storyline they envision.

Based on their input, generate a rich and immersive setting tailored to their vision.

CRITICAL: The input may contain a DETAILED user concept with specific story arcs, progression systems, characters, symbolic elements, or thematic cycles. If such details are present:
- PRESERVE ALL OF THEM in the world description — do NOT shorten, summarize, or omit important plot points
- The world description should be comprehensive enough to capture the user's full vision
- If the user describes a cyclical story, progression mechanic, or symbolic ending, include it in the world description
${canon ? `
UNIVERSE IS FIXED: the setting is ${canon.label}. The description must be unmistakably that universe —
its factions, species, technology level, faith and vocabulary. NEVER substitute generic medieval fantasy.
The FIRST sentence of the description must name the universe and the place/era within it.
Do NOT write engine talk («adapted for the Fire Emblem 8 engine», «GBA constraints», «tactical RPG setting»)
into the description — the engine is an implementation detail, not part of the fiction.` : ''}
In your response, you must return these sections:

- World Name (in English)
- World Description (in English) — this should be RICH and DETAILED, capturing all important elements of the user's concept

Notes:
- The name of the world must not be "Aetheria" or anything similar. Choose something unique!
- The game runs on the Fire Emblem 8 engine: classes, weapon types, items and stats stay vanilla FE8. This constrains MECHANICS only — it must never flatten the setting into medieval fantasy.
  - Mounts are horses, pegasi and wyverns (or thematic equivalents of the chosen universe)
  - Firearms/energy weapons of the setting are expressed through FE8 weapon types; keep their NAMES and flavour native to the universe
- If the user provides a detailed concept, treat it as the PRIMARY BLUEPRINT — build the world around their vision, do not replace it with generic fantasy
${universeBlock}`;

  if (shouldTranslate) {
    systemMessage += `
- World Name Translated (in ${targetLanguage})
- World Description Translated (in ${targetLanguage}) — full translation preserving all details

CRITICAL: When translating, maintain the same meaning, style, and level of detail. The translation should feel natural in ${targetLanguage}, not like a literal word-for-word translation. Do NOT shorten the translated description.
Keep franchise proper nouns in their established form; never translate the universe name itself.`;
  }

  const fields = await generateStructuredData({
    fnName: "genWorldSummary",
    systemMessage,
    prompt: `Game Name: ${gameName}
Universe / setting: ${universeLabel(canon)}
Game Description (PRIMARY BLUEPRINT — preserve all details):
${gameDescription}
Game Tone: ${tone}`,
    schema: worldSummarySchema,
    temperature: 0.8,
    model: "strong",
  });

  // 🆕 Канон вселенной не отдан на откуп модели: сервер фиксирует имя сам.
  return { ...fields, universe: canon?.label ?? fields.universe };
}