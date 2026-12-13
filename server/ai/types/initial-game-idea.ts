import { z } from "zod";
import { CharacterIdeaSchema } from "@/ai/types/character-idea.ts";

export const initialGameIdeaSchema = z.object({
  backstory: z
    .string()
    .describe(
      "The narrative backstory that sets the stage for the PROLOGUE chapter only — not a summary of the whole campaign. It MUST name the protagonist (the 'ally' from characterIdeas) by their exact firstName."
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
      "The PLAYER'S PROLOGUE CAST, 4-7 characters with unique firstNames. HARD RULES: (1) it MUST contain the protagonist with firstSeenAs='ally' — without an 'ally' the engine promotes a side character to party leader; (2) it MUST NOT contain any 'boss' — the chapter boss is chosen later, per chapter, from the enemy faction; (3) clan superiors, mentors, patrons, gatekeepers or registrars who survive and reward/promote the hero are FRIENDS: use 'allied NPC' or 'non-playable character', never 'boss' or 'enemy non-boss'; (4) 'enemy non-boss' is only for a genuinely hostile rival and must be justified by name in additionalNotes. Allowed firstSeenAs values here: 'ally', 'allied NPC', 'enemy non-boss', 'non-playable character'."
    )
    .min(3),
  plotDirections: z
    .array(z.string())
    .describe(
      "3-6 SYSTEMIC plot directions or twists that serve the user's concept (persistent mechanics, escalating pressures, foreshadowing, the symbolic ending). If the user's concept is a numbered stage plan, these are NOT a replacement chapter schedule — never invent a competing plan or reorder the user's stages."
    ),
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
      "Notes important for establishing the prologue. MUST record the stage → chapter mapping when the user's concept has numbered stages (which stage the prologue covers, one stage per following chapter). MUST name and justify every 'enemy non-boss' in characterIdeas. SHOULD list characters who must stay alive across stages (mentors, patrons, the registrar)."
    ),
  additionalNotes_translated: z
    .string()
    .optional()
    .describe(
      "Full translation of 'additionalNotes' into the target language. Only provide when a target language is requested and additionalNotes exists."
    ),
});

export type InitialGameIdea = z.infer<typeof initialGameIdeaSchema>;