import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { z } from "zod";

export const gameIdeaSchema = z.object({
  title: z.string().describe("The title of the game."),
  title_translated: z.string().optional().describe("The title translated to the target language."),
  description: z.string().describe("A brief description of the game."),
  description_translated: z.string().optional().describe("The description translated to the target language."),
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
    tone: string;
    title_translated?: string;
    description_translated?: string;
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

IMPORTANT: The user has provided a SPECIFIC CONCEPT. USE IT AS THE FOUNDATION for the game.
- Preserve the user's setting, characters, lore, tone, and story elements exactly as described
- Adapt the concept to fit tactical RPG gameplay mechanics (grid battles, party, chapters)
- You may need to translate modern/sci-fi weapons to futuristic equivalents of swords/lances/bows
- The resulting game MUST match the user's concept, NOT generic medieval fantasy

Examples of adaptation:
- Warhammer 40k orks → ork units with shootas (treated as ranged weapons), choppas (axes), etc.
- Sci-fi setting → futuristic tactical combat with laser weapons mapped to FE weapon triangle
- Any setting → keep the setting's flavor, just make it playable as tactical RPG

DO NOT override the user's concept with medieval fantasy. The user's creative vision comes FIRST.`;
  }
  // ЛОГИКА 2: Переделка предыдущей идеи (tweak)
  else if (previousIdea) {
    systemMessage += `

You are iterating on a PREVIOUS game idea. Refine it based on the user's feedback.
- Start from the previous idea's title, description, and tone
- Apply the user's feedback to improve/change the idea
- Keep what works, change what the user wants changed

Previous idea:
Title: ${previousIdea.title}
Description: ${previousIdea.description}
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
- description: A concise summary (one or two sentences) of the game's setting and plot in English
- tone: A few words describing the tone or style, separated by commas (e.g., 'dark fantasy', 'lighthearted adventure') in English`;

  if (shouldTranslate) {
    systemMessage += `
- title_translated: The title translated to ${targetLanguage}
- description_translated: The description translated to ${targetLanguage}
- tone_translated: The tone translated to ${targetLanguage}

CRITICAL: When translating, maintain the same meaning and style. The translation should feel natural in ${targetLanguage}, not like a literal word-for-word translation.`;
  }

  // Формируем user prompt с учётом всех данных
  let userMessage = `Generate a game idea`;

  if (gameName) userMessage += ` for a game called "${gameName}"`;

  if (hasUserConcept) {
    userMessage += ` based on this user concept:\n\n${userConcept}`;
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