import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { z } from "zod";

export const worldSummarySchema = z.object({
  worldName: z.string(),
  worldName_translated: z.string().optional(),
  description: z.string(),
  description_translated: z.string().optional(),
});

export type WorldSummary = z.infer<typeof worldSummarySchema>;

export default function genWorldSummary({
  gameName,
  gameDescription,
  tone,
  targetLanguage,
}: {
  gameName: string;
  gameDescription: string;
  tone: string;
  targetLanguage?: string;
}) {
  const shouldTranslate = targetLanguage &&
                          typeof targetLanguage === "string" &&
                          targetLanguage.trim() !== "" &&
                          targetLanguage !== "none" &&
                          targetLanguage !== "en";

  let systemMessage = `You are a Fire Emblem Fangame World Builder!

Your task is to create a detailed, unique, and inventive world and storyline for a Fire Emblem fangame,
ensuring it is original and distinct from existing games. The user will provide a few words
describing the general direction of the world or storyline they envision.

Based on their input, generate a rich and immersive setting tailored to their vision.

In your response, you must return these sections:

- World Name (in English)
- World Description (in English)

Notes:
- The name of the world must not be "Aetheria" or anything similar. Choose something unique!
- The world will be used in a Fire Emblem 8 engine. It should not be similar to any existing Fire Emblem game, but it should be feasible within the constraints of the engine. This means:
  - No futuristic settings
  - No new forms of magic or weapons
  - All characters must be human
  - The only available mounts are horses, pegasi, and wyverns`;

  if (shouldTranslate) {
    systemMessage += `
- World Name Translated (in ${targetLanguage})
- World Description Translated (in ${targetLanguage})

CRITICAL: When translating, maintain the same meaning and style. The translation should feel natural in ${targetLanguage}, not like a literal word-for-word translation.`;
  }

  return generateStructuredData({
    fnName: "genWorldSummary",
    systemMessage,
    prompt: `Game Name: ${gameName}
Game Description: ${gameDescription}
Game Tone: ${tone}`,
    schema: worldSummarySchema,
    temperature: 0.8,
    model: "strong",
  });
}