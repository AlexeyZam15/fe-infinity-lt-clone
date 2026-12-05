import { z } from "zod";

export const gameIdeaSchema = z.object({
  title: z.string().describe("The title of the game in English."),
  description: z.string().describe("A brief description of the game in English."),
  tone: z.string().describe("The tone or style of the game in English."),
  title_translated: z.string().optional().describe("The title translated to the target language (if target language is not English)."),
  description_translated: z.string().optional().describe("The description translated to the target language (if target language is not English)."),
  tone_translated: z.string().optional().describe("The tone translated to the target language (if target language is not English)."),
});

export type GameIdea = z.infer<typeof gameIdeaSchema>;