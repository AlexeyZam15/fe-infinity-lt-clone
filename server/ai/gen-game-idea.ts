import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { z } from "zod";

export const gameIdeaSchema = z.object({
  title: z.string().describe("The title of the game."),
  title_translated: z.string().optional().describe("The title translated to the target language."),
  description: z.string().describe("A concise one-two sentence summary of the game for UI display (card/grid view)."),
  description_translated: z.string().optional().describe("The description translated to the target language."),
  narrativeOverview: z.string().optional().describe(
    "A comprehensive, detailed description that PRESERVES the user's full narrative concept. Must include: starting state, progression arc, key themes, climax, and ending. This field should capture ALL plot elements, mechanics, and symbolic details from the user's concept — do NOT shorten or omit anything important."
  ),
  narrativeOverview_translated: z.string().optional().describe("The narrativeOverview translated to the target language."),
  tone: z.string().describe("The tone or style of the game."),
  tone_translated: z.string().optional().describe("The tone translated to the target language."),
});

export type GameIdea = z.infer<typeof gameIdeaSchema>;

export default function genGameIdea({
  gameName,
  gameDescription,
  blurb,          // ← ДОБАВЛЕНО: пользовательский концепт
  tags,           // ← ДОБАВЛЕНО: выбранные теги
  feedback,       // ← ДОБАВЛЕНО: фидбек для tweak
  previousIdea,   // ← ДОБАВЛЕНО: предыдущая идея
  tone,
  worldSummary,
  targetLanguage,
}: {
  gameName?: string;
  gameDescription?: string;
  blurb?: string;
  tags?: string[];
  feedback?: string;
  previousIdea?: {
    title: string;
    description: string;
    narrativeOverview?: string;
    tone: string;
    title_translated?: string;
    description_translated?: string;
    narrativeOverview_translated?: string;
    tone_translated?: string;
  };
  tone?: string;
  worldSummary?: any;
  targetLanguage?: string;
}) {
  const shouldTranslate = targetLanguage &&
                          typeof targetLanguage === "string" &&
                          targetLanguage.trim() !== "" &&
                          targetLanguage !== "none" &&
                          targetLanguage !== "en";

  // Объединяем userDescription из двух возможных полей (gameDescription из create-game ИЛИ blurb из generate-story)
  const userConcept = gameDescription?.trim() || blurb?.trim() || "";
  const hasUserConcept = userConcept.length > 0;

  let systemMessage = `You are a Game Idea Generator for a tactical RPG (similar to Fire Emblem in gameplay mechanics: grid-based battles, party progression, chapter structure).

Your task is to create a creative and original game idea that can be adapted to tactical RPG gameplay.`;

  // ЛОГИКА 1: Пользователь дал свой концепт
  if (hasUserConcept) {
    systemMessage += `

CRITICAL: The user has provided a SPECIFIC DETAILED CONCEPT. This concept is the FOUNDATION of the game.

═══════════════════════════════════════════════════════════════
USER CONCEPT IS THE SOURCE OF TRUTH — DO NOT REINVENT THE GAME
═══════════════════════════════════════════════════════════════

Rules you MUST follow:
1. PRESERVE every narrative element the user described: starting state, progression, characters, lore, tone, climax, symbolic ending, cyclical themes, etc.
2. DO NOT shorten, simplify, summarize, or "improve" the user's concept — if they described a full arc from spore to Warlord with a cyclical ending, that ENTIRE arc must appear in the output
3. DO NOT replace their setting with generic medieval fantasy — keep Warhammer 40k, sci-fi, or whatever universe they chose
4. Your job is to ADAPT the concept to tactical RPG gameplay mechanics (grid battles, party, chapters), NOT to rewrite the story
5. Translate modern/sci-fi weapons to tactical RPG equivalents while keeping the flavor (shootas → ranged, choppas → axes, lasguns → magic/lances)
6. If the user's concept has a specific symbolic or cyclical ending, that ending MUST be preserved

The "description" field should be a SHORT summary (one-two sentences) for UI cards.
The "narrativeOverview" field is where you put the FULL detailed narrative — THIS IS WHERE ALL THE USER'S DETAILS MUST LIVE. It should be comprehensive enough that someone reading only this field would understand the complete story arc, progression system, themes, and ending the user described.

DO NOT output a description that loses the user's key plot points, progression mechanics, or thematic elements. If the user wrote 3 paragraphs of story, your narrativeOverview should capture all of it — adapted for gameplay, but not reduced.`;
  }
  // ЛОГИКА 2: Переделка предыдущей идеи (tweak)
  else if (previousIdea) {
    systemMessage += `

You are iterating on a PREVIOUS game idea. Refine it based on the user's feedback.
- Start from the previous idea's title, description, narrativeOverview, and tone
- Apply the user's feedback to improve/change the idea
- Keep what works, change what the user wants changed

Previous idea:
Title: ${previousIdea.title}
Description: ${previousIdea.description}
Narrative Overview: ${previousIdea.narrativeOverview || "N/A"}
Tone: ${previousIdea.tone}`;
  }
  // ЛОГИКА 3: Дефолтная генерация (medieval fantasy)
  else {
    systemMessage += `

DEFAULT CONSTRAINTS (when user doesn't provide specific setting):
- Set the game in a medieval fantasy world like Fire Emblem 8 (Sacred Stones)
- Include medieval weapons (swords, lances, axes, bows) and magic
- Follow the traditional tactical RPG structure: each chapter has battles and story progression
- Be creative and unique WITHIN these constraints
- Game title should not include "Fire Emblem" or "Fire Emblem: "`;
  }

  // Дополнительные указания по тегам
  if (tags && tags.length > 0) {
    systemMessage += `

The user has selected the following tags to influence the idea. Incorporate them naturally:
${tags.map(t => `- ${t}`).join("\n")}`;
  }

  systemMessage += `

Return ONLY valid JSON matching the schema with the following fields:
- title: A short, descriptive title for the game (3-5 words) in English
- description: A concise summary (one or two sentences) of the game's setting and plot in English — for UI cards only
- narrativeOverview: A FULL, DETAILED description preserving ALL elements of the user's concept (starting state, progression arc, key themes, climax, ending). This is the main creative output. Include every important detail the user provided.
- tone: A few words describing the tone or style, separated by commas (e.g., 'dark fantasy', 'lighthearted adventure') in English`;

  if (shouldTranslate) {
    systemMessage += `
- title_translated: The title translated to ${targetLanguage}
- description_translated: The description translated to ${targetLanguage}
- narrativeOverview_translated: The narrativeOverview translated to ${targetLanguage}
- tone_translated: The tone translated to ${targetLanguage}

CRITICAL: When translating, maintain the same meaning and style. The translation should feel natural in ${targetLanguage}, not like a literal word-for-word translation. The narrativeOverview_translated must be a FULL translation of narrativeOverview — do not shorten it.`;
  }

  // Формируем user prompt с учётом всех данных
  let userMessage = `Generate a game idea`;

  if (gameName) userMessage += ` for a game called "${gameName}"`;

  if (hasUserConcept) {
    userMessage += ` based on this user concept (PRESERVE ALL DETAILS — do not shorten, do not replace, adapt for tactical RPG only):

${userConcept}

Remember: every plot point, character arc, progression mechanic, symbolic ending, and thematic element in this concept must appear in your narrativeOverview output.`;
  } else if (previousIdea) {
    userMessage += ` that refines the previous idea`;
  }

  if (feedback) {
    userMessage += `\n\nUser feedback / tweaks to apply:\n${feedback}`;
  }

  if (tone) userMessage += `\n\nDesired tone: ${tone}`;
  if (worldSummary) userMessage += `\n\nWorld context: ${JSON.stringify(worldSummary, null, 2)}`;

  return generateStructuredData({
    fnName: "genGameIdea",
    schema: gameIdeaSchema,
    systemMessage,
    prompt: userMessage,
    temperature: 0.9,
    model: "strong",
  });
}