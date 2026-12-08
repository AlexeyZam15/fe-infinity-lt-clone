import { z } from "zod";
import { CharacterIdeaSchema } from "@/ai/types/character-idea.ts";

export const initialGameIdeaSchema = z.object({
  backstory: z
    .string()
    .describe(
      "The narrative backstory that sets the stage for the prologue chapter of the game."
    ),
  backstory_translated: z
    .string()
    .optional()
    .describe(
      "Full translation of 'backstory' into the target language. Only provide when a target language is requested. Display-only copy — the English field stays canonical."
    ),
  characterIdeas: z
    .array(CharacterIdeaSchema)
    .describe(
      "A list of character ideas for the characters that will appear in the prologue. This should NOT include a boss and should be 2-4+ characters. These are the only playable characters that will be available in the prologue."
    )
    .min(3),
  plotDirections: z
    .array(z.string())
    .describe("Potential plot directions or twists for the prologue."),
  plotDirections_translated: z
    .array(z.string())
    .optional()
    .describe(
      "Translation of 'plotDirections' into the target language. SAME number of items and SAME order, index-by-index correspondence. Only provide when a target language is requested."
    ),
  additionalNotes: z
    .string()
    .optional()
    .describe(
      "Any additional notes or details important for establishing the prologue chapter."
    ),
  additionalNotes_translated: z
    .string()
    .optional()
    .describe(
      "Full translation of 'additionalNotes' into the target language. Only provide when a target language is requested and additionalNotes exists."
    ),
});

export type InitialGameIdea = z.infer<typeof initialGameIdeaSchema>;