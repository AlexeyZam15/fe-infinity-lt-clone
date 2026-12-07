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

CRITICAL: The input may contain a DETAILED user concept with specific story arcs, progression systems, characters, symbolic elements, or thematic cycles. If such details are present:
- PRESERVE ALL OF THEM in the world description — do NOT shorten, summarize, or omit important plot points
- The world description should be comprehensive enough to capture the user's full vision
- Adapt the user's concept to Fire Emblem 8 engine constraints while keeping its essence
- If the user describes a cyclical story, progression mechanic, or symbolic ending, include it in the world description

In your response, you must return these sections:

- World Name (in English)
- World Description (in English) — this should be RICH and DETAILED, capturing all important elements of the user's concept

Notes:
- The name of the world must not be "Aetheria" or anything similar. Choose something unique!
- The world will be used in a Fire Emblem 8 engine. It should not be similar to any existing Fire Emblem game, but it should be feasible within the constraints of the engine. This means:
  - Prefer medieval fantasy, but creative adaptations of other settings (sci-fi → futuristic fantasy, modern → reimagined) are allowed if the user requests them
  - Use weapons and magic that fit the FE8 engine
  - Mounts are typically horses, pegasi, and wyverns (or thematic equivalents)
- If the user provides a detailed concept, treat it as the PRIMARY BLUEPRINT — build the world around their vision, do not replace it with generic fantasy`;

  if (shouldTranslate) {
    systemMessage += `
- World Name Translated (in ${targetLanguage})
- World Description Translated (in ${targetLanguage}) — full translation preserving all details

CRITICAL: When translating, maintain the same meaning, style, and level of detail. The translation should feel natural in ${targetLanguage}, not like a literal word-for-word translation. Do NOT shorten the translated description.`;
  }

  return generateStructuredData({
    fnName: "genWorldSummary",
    systemMessage,
    prompt: `Game Name: ${gameName}
Game Description (PRIMARY BLUEPRINT — preserve all details):
${gameDescription}
Game Tone: ${tone}`,
    schema: worldSummarySchema,
    temperature: 0.8,
    model: "strong",
  });
}