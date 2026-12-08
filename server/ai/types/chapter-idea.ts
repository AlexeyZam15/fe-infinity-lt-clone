import { CharacterIdeaSchema } from "@/ai/types/character-idea.ts";
import { EnemyFactionSchema } from "@/ai/types/enemy-faction.ts";
import { z } from "zod";

/**
 * Выбор в конце главы. Выделен в отдельную схему, чтобы gen-chapter-idea
 * мог делать поле ОБЯЗАТЕЛЬНЫМ для нелинейных глав и optional для линейных.
 */
export const EndOfChapterChoiceSchema = z.object({
  displayText: z
    .string()
    .describe(
      "The text that will be displayed to the player. Must fit on one line going across the small screen, therefore it must be a very simple single sentence. Maximum 5 words."
    ),
  options: z
    .array(z.string())
    .min(2)
    .describe(
      "2-5 The options the player can choose from. These should be choices that will affect the story broadly. Options may NOT include attempting to recruit a certain character. Each option should only be a few words long."
    ),
});

export const ChapterIdeaSchema = z.object({
  title: z
    .string()
    .describe(
      "Title of the chapter. Should be unique, just a few words, and not include the chapter number (or 'Prologue')."
    ),
  intro: z
    .string()
    .describe(
      "Overview of the starting event of the chapter. If there are new playable units that join in the intro, they should be mentioned here."
    ),
  battle: z
    .string()
    .describe(
      "Description of the starting situation of the battle. If there are new playable units that are recruited during the battle, they should be mentioned here."
    ),
  outro: z
    .string()
    .describe(
      "Description of the ending event of the chapter. If there are new playable units that join in the outro, they should be mentioned here."
    ),
  boss: CharacterIdeaSchema.describe(
    "The boss of the chapter. This chaptacter's firstSeenAs must be 'boss'."
  ),
  newNonBattleCharacters: CharacterIdeaSchema.array()
    .optional()
    .describe(
      "New characters introduced in this chapter that do not participate in battle. For example, villagers, kings, or any other characters that are in the chapter scenes but not in the battle. It is possible to have them appear in future battles."
    ),
  newPlayableUnits: z
    .array(CharacterIdeaSchema)
    .optional()
    .describe(
      "New playable characters introduced in this chapter, if any. Includes units that start as player units, NPCs, or enemies but can be recruited."
    ),
  enemyFaction: EnemyFactionSchema,
  endOfChapterChoice: EndOfChapterChoiceSchema
    .optional()
    .describe(
      "ONLY for NON-LINEAR chapters: the choice the player can make at the end of the chapter. It should follow the events of the outro and make sense with the storyline. For LINEAR chapters this field MUST be omitted entirely."
    ),
});

/**
 * DISPLAY-ONLY перевод концепта главы, генерится той же LLM в том же ответе.
 * Канонические английские поля ChapterIdea остаются источником правды.
 * Имена персонажей (firstName) НЕ переводятся и служат ключами для юнитов.
 */
export const ChapterDisplayTranslationSchema = z
  .object({
    title: z.string().describe("Full translation of the chapter title."),
    intro: z.string().describe("Full translation of intro. Same meaning, style and detail. Do NOT shorten."),
    battle: z.string().describe("Full translation of battle. Same meaning, style and detail. Do NOT shorten."),
    outro: z.string().describe("Full translation of outro. Same meaning, style and detail. Do NOT shorten."),
    boss: z
      .object({
        role: z.string().optional().describe("Translation of boss.role, if present."),
        personality: z.string().optional().describe("Translation of boss.personality, if present."),
      })
      .optional(),
    enemyFaction: z.object({
      name: z.string().describe("Translation of enemyFaction.name."),
      desc: z.string().describe("Translation of enemyFaction.desc."),
    }),
    newPlayableUnits: z
      .array(
        z.object({
          firstName: z
            .string()
            .describe("The SAME English firstName as in newPlayableUnits — used as a matching key. Do NOT translate names."),
          role: z.string().optional().describe("Translation of this unit's role, if present."),
          personality: z.string().optional().describe("Translation of this unit's personality, if present."),
        })
      )
      .optional()
      .describe("One entry per newPlayableUnits character, matched by English firstName."),
    newNonBattleCharacters: z
      .array(
        z.object({
          firstName: z
            .string()
            .describe("The SAME English firstName as in newNonBattleCharacters — used as a matching key. Do NOT translate names."),
          role: z.string().optional().describe("Translation of this character's role, if present."),
        })
      )
      .optional()
      .describe("One entry per newNonBattleCharacters character, matched by English firstName."),
    endOfChapterChoice: z
      .object({
        displayText: z.string().describe("Translation of endOfChapterChoice.displayText."),
        options: z
          .array(z.string())
          .describe("Translation of endOfChapterChoice.options. SAME number of items, SAME order."),
      })
      .optional()
      .describe("Translation of endOfChapterChoice, if present. Omit for linear chapters."),
  })
  .describe(
    "DISPLAY-ONLY translation of the chapter concept into the target language, produced in the SAME response. The canonical English fields remain the source of truth. Character names stay in English."
  );

export type ChapterDisplayTranslation = z.infer<typeof ChapterDisplayTranslationSchema>;

/** Расширенная схема — используется ТОЛЬКО когда запрошен targetLanguage. */
export const ChapterIdeaWithTranslationSchema = ChapterIdeaSchema.extend({
  displayTranslation: ChapterDisplayTranslationSchema.optional(),
});

export type ChapterIdea = z.infer<typeof ChapterIdeaSchema> & {
  displayTranslation?: ChapterDisplayTranslation;
};