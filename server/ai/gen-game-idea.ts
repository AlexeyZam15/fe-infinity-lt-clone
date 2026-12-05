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
  tone,
  worldSummary,
  targetLanguage,
}: {
  gameName?: string;
  gameDescription?: string;
  tone?: string;
  worldSummary?: any;
  targetLanguage?: string;
}) {
  const shouldTranslate = targetLanguage &&
                          typeof targetLanguage === "string" &&
                          targetLanguage.trim() !== "" &&
                          targetLanguage !== "none" &&
                          targetLanguage !== "en";

  let systemMessage = `You are a Fire Emblem Fangame Game Idea Generator.
Your task is to create a creative and original game idea for a Fire Emblem fangame.

IMPORTANT CONSTRAINTS:
- All ideas MUST be set in a medieval fantasy world like Fire Emblem 8 (Sacred Stones)
- Include only medieval weapons (swords, lances, axes, bows) and magic
- Follow the traditional Fire Emblem structure: each chapter will have battles and progress through the storyline with the party
- No modern, sci-fi, or completely unrelated settings/themes
- Be creative and unique WITHIN these constraints
- Game title should not include "Fire Emblem" or "Fire Emblem: "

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

  let userMessage = `Generate a game idea`;
  if (gameName) userMessage += ` for a game called "${gameName}"`;
  if (gameDescription) userMessage += `. Description: ${gameDescription}`;
  if (tone) userMessage += `. Tone: ${tone}`;
  if (worldSummary) userMessage += `. World: ${JSON.stringify(worldSummary, null, 2)}`;

  return generateStructuredData({
    fnName: "genGameIdea",
    schema: gameIdeaSchema,
    systemMessage,
    prompt: userMessage,
    temperature: 0.9,
    model: "strong",
  });
}