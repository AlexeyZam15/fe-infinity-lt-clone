import { CharacterIdeaSchema, FirstSeenAsSchema } from "@/ai/types/character-idea.ts";
import { EnemyFactionSchema } from "@/ai/types/enemy-faction.ts";
import { z } from "zod";

export const EndOfChapterChoiceSchema = z.object({
  displayText: z.string().describe(
    "The text displayed to the player. One short line, maximum 5 words."
  ),
  options: z.array(z.string()).min(2).describe(
    "2-5 short options that affect the story broadly. May NOT include recruiting a character."
  ),
});

/** 🆕 Атомарное требование концепта + где оно реализовано. */
export const ConceptBeatSchema = z.object({
  beat: z.string().describe(
    "ONE atomic requirement from the concept, in English, concretely (who does what, where). Do NOT merge several requirements."
  ),
  kind: z.enum(["scene", "character", "mechanic", "setting", "reward", "tone"]),
  where: z.enum(["intro", "battle", "outro", "battleBeat", "cast", "initiationTrial"]),
  status: z.enum(["covered", "adapted", "dropped"]).describe(
    "'adapted'/'dropped' REQUIRE a note. Valid reasons ONLY: contradiction with the established world/previous chapters, a dead character, or an engine limitation. 'A similar character already exists' is NOT valid."
  ),
  note: z.string().optional().describe(
    "Reason for adapted/dropped, and the implementing character name(s) when kind='character'."
  ),
});
export type ConceptBeat = z.infer<typeof ConceptBeatSchema>;

/** 🆕 Момент ВНУТРИ боя — становится реальным событием. */
export const BattleBeatSchema = z.object({
  nid: z.string().describe("Short unique snake_case id."),
  when: z.enum(["battle_start", "turn", "after_combat", "enemy_death"]),
  turn: z.number().optional().describe("Only for when='turn'. Prefer 1-4."),
  participants: z.array(z.string()).describe("English firstNames from the cast."),
  scene: z.string().describe("What happens and what is said, 1-3 sentences."),
  itemAction: z.enum(["none", "give", "take"]).optional(),
  itemNid: z.string().optional().describe("Real vanilla FE8 item nid with underscores."),
  itemOwner: z.string().optional().describe("Who receives (give) or loses (take) the item."),
});
export type BattleBeat = z.infer<typeof BattleBeatSchema>;

/** 🆕 Нелетальный ритуал с ДРУЖЕСТВЕННЫМ персонажем (не босс). */
export const InitiationTrialSchema = z.object({
  mentorFirstName: z.string().describe("FRIENDLY character conducting the trial. MUST NOT be the boss."),
  description: z.string(),
  where: z.enum(["intro", "battle", "outro"]),
  outcome: z.string().describe("Mentor's reaction and the status gained. The mentor SURVIVES."),
});
export type InitiationTrial = z.infer<typeof InitiationTrialSchema>;

/**
 * 🆕 Исправление роли персонажа из начального ростера.
 * Ростер создаётся на фазе создания игры и может противоречить концепту
 * (например ноб-наставник помечен 'boss'). Драфтер обязан выдать override,
 * gen-chapter применяет его ДО дизайна юнитов.
 */
export const CastOverrideSchema = z.object({
  firstName: z.string().describe("Exact firstName of an EXISTING initial-roster character."),
  firstSeenAs: FirstSeenAsSchema.describe("The corrected role required by the concept."),
  reason: z.string().describe(
    "Why the roster role is wrong, citing the concept: what this character actually does (survives, rewards the hero, leads the clan, etc.)."
  ),
});
export type CastOverride = z.infer<typeof CastOverrideSchema>;

export const LoadoutPolicySchema = z.object({
  weaponlessStart: z.array(z.string()).optional().describe(
    "firstNames that MUST start without any weapon because the concept says so."
  ),
  scavengeWeaponInBattle: z.boolean().optional(),
});

export const EconomyPolicySchema = z.object({
  currency: z.enum(["gold", "teeth", "none"]).optional(),
  grantMoney: z.number().optional().describe("0 or omit = no money reward."),
  openMarket: z.boolean().optional().describe("false = no shop stock this chapter."),
  convoy: z.boolean().optional().describe("false = no shared convoy this chapter."),
});

export const VictoryConditionSchema = z.enum([
  "defeat_boss", "rout_all_enemies", "survive_turns", "protect_unit", "seize_tile", "reach_tile",
]);
export type VictoryCondition = z.infer<typeof VictoryConditionSchema>;

export const ChapterIdeaSchema = z.object({
  title: z.string().describe(
    "Unique chapter title, a few words, without the chapter number or 'Prologue'."
  ),
  intro: z.string().describe(
    "Opening scene. New playable units joining here must be mentioned. Quiet/passive scenes required by the concept (waiting, growing, resting) belong here and MUST NOT be replaced by action."
  ),
  battle: z.string().describe(
    "Starting situation of the battle. Every in-battle scripted moment must ALSO be listed in battleBeats."
  ),
  outro: z.string().describe("Closing scene. New units joining here must be mentioned."),
  boss: CharacterIdeaSchema.describe(
    "firstSeenAs must be 'boss'. MUST be a hostile member/leader of enemyFaction who is defeated. A friendly clan leader, mentor or gatekeeper who ACCEPTS the protagonist must NEVER occupy this slot — use initiationTrial / newNonBattleCharacters."
  ),
  newNonBattleCharacters: CharacterIdeaSchema.array().optional().describe(
    "New non-battle characters (villagers, kings, registrars). Every character named in the concept must exist here or in newPlayableUnits, even if a similar archetype already exists."
  ),
  newPlayableUnits: z.array(CharacterIdeaSchema).optional().describe(
    "New playable characters. Do NOT repeat characters already in the initial game idea or previous chapters. If the initial roster has NO 'ally' protagonist, the protagonist MUST be created here with firstSeenAs='ally'."
  ),
  enemyFaction: EnemyFactionSchema,
  castOverrides: CastOverrideSchema.array().optional().describe(
    "REQUIRED for every initial-roster character whose firstSeenAs contradicts the concept. Clan superiors/mentors who survive and reward the hero must be 'allied NPC' or 'non-playable character', never 'boss'/'enemy non-boss'. The initial roster must never contain a 'boss'."
  ),
  campaignStageIndexes: z.array(z.number()).optional().describe(
    "1-based numbers of the campaign stages (levels) this chapter implements. Used to track campaign coverage across chapters."
  ),
  victoryCondition: VictoryConditionSchema.optional().describe(
    "'defeat_boss' ONLY when the concept's antagonist is meant to be killed. Repelling an attack = 'rout_all_enemies' or 'survive_turns'."
  ),
  surviveTurns: z.number().optional(),
  battleBeats: BattleBeatSchema.array().optional().describe(
    "REQUIRED if the concept has ANY moment during the battle (trophy taken, loot confiscated, weapon scavenged, mid-battle betrayal/recruitment). Prose in 'battle' is NOT executed by the game."
  ),
  initiationTrial: InitiationTrialSchema.optional(),
  loadoutPolicy: LoadoutPolicySchema.optional(),
  economyPolicy: EconomyPolicySchema.optional(),
  conceptBeats: ConceptBeatSchema.array().optional().describe(
    "REQUIRED when a concept exists (user chapter concept OR the campaign stage this chapter implements): the complete checklist of its atomic requirements."
  ),
  endOfChapterChoice: EndOfChapterChoiceSchema.optional().describe(
    "ONLY for NON-LINEAR chapters. For LINEAR chapters omit entirely."
  ),
});

export const ChapterDisplayTranslationSchema = z.object({
  title: z.string(),
  intro: z.string().describe("Full translation. Same meaning, style and detail. Do NOT shorten."),
  battle: z.string().describe("Full translation. Do NOT shorten."),
  outro: z.string().describe("Full translation. Do NOT shorten."),
  boss: z.object({
    role: z.string().optional(),
    personality: z.string().optional(),
  }).optional(),
  enemyFaction: z.object({ name: z.string(), desc: z.string() }),
  newPlayableUnits: z.array(z.object({
    firstName: z.string().describe("SAME English firstName — matching key. Do NOT translate names."),
    role: z.string().optional(),
    personality: z.string().optional(),
  })).optional(),
  newNonBattleCharacters: z.array(z.object({
    firstName: z.string().describe("SAME English firstName — matching key."),
    role: z.string().optional(),
  })).optional(),
  battleBeats: z.array(z.object({
    nid: z.string().describe("SAME nid — matching key."),
    scene: z.string(),
  })).optional(),
  initiationTrial: z.object({ description: z.string(), outcome: z.string() }).optional(),
  castOverrides: z.array(z.object({
    firstName: z.string().describe("SAME English firstName — matching key."),
    reason: z.string(),
  })).optional(),
  conceptBeats: z.array(z.object({
    beat: z.string(),
    note: z.string().optional(),
  })).optional().describe("One entry per conceptBeats element, SAME order."),
  endOfChapterChoice: z.object({
    displayText: z.string(),
    options: z.array(z.string()).describe("SAME number of items, SAME order."),
  }).optional(),
}).describe(
  "DISPLAY-ONLY translation produced in the SAME response. Canonical English fields remain the source of truth. Character names stay English."
);

export type ChapterDisplayTranslation = z.infer<typeof ChapterDisplayTranslationSchema>;

export const ChapterIdeaWithTranslationSchema = ChapterIdeaSchema.extend({
  displayTranslation: ChapterDisplayTranslationSchema.optional(),
});

export type ChapterIdea = z.infer<typeof ChapterIdeaSchema> & {
  displayTranslation?: ChapterDisplayTranslation;
};