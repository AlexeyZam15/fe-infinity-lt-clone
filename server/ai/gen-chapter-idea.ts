import {
  testPrologueChapter,
  testTone,
  testWorldSummary,
} from "@/ai/test-data/prologueTestData.ts";
import {
  ChapterIdea,
  ChapterIdeaSchema,
  ChapterDisplayTranslationSchema,
  ConceptBeatSchema,
  EndOfChapterChoiceSchema,
} from "@/ai/types/chapter-idea.ts";
import { InitialGameIdea } from "@/ai/types/initial-game-idea.ts";
import { WorldSummary } from "@/ai/types/world-summary.ts";
import { validateConceptCoverage } from "@/ai/validators/validate-concept-coverage.ts";
import { validateBossAllegiance } from "@/ai/validators/validate-boss-allegiance.ts";
import { validateCastAllegiance } from "@/ai/validators/validate-cast-allegiance.ts";
import { validatePlayerInIntro } from "@/ai/validators/validate-player-in-intro.ts";
import { DeadCharacterRecord } from "@/types/dead-character-record.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import replaceBadCharacters from "@/lib/formatting/replace-bad-characters.ts";
import generateStructuredData from "./lib/generate-structured-data.ts";
import { resolveUniverse, universeCanonBlock, universeLabel } from "@/ai/universe-canon.ts";

const MAX_DRAFT_ATTEMPTS = 3;

function warn(message: string, data?: unknown): void {
  try {
    const logger = getCurrentLogger();
    if (logger && typeof logger.warn === "function") {
      logger.warn(message, data as Record<string, unknown>);
      return;
    }
  } catch { /* noop */ }
  console.warn(message, data ?? "");
}

function looksLikeStructuredDraft(text: string): boolean {
  return /##\s*(Intro|Battle|Outro|Boss)\b/i.test(text) || /^#\s*Chapter\s+\d+/im.test(text);
}

/** 🆕 Режет концепт кампании на нумерованные уровни/этапы. */
function splitCampaignStages(concept: string): string[] {
  const parts = concept
    .split(/(?=(?:Уровень|Level|Stage|Этап|Chapter|Глава)\s*\d+)/i)
    .map((s) => s.trim())
    .filter((s) => /^(?:Уровень|Level|Stage|Этап|Chapter|Глава)\s*\d+/i.test(s));
  return parts;
}

function stageHasBattle(text: string): boolean {
  return /(бой|битв|набег|атак|сраж|драк|battle|fight|raid|combat|skirmish|attack)/i.test(text);
}

export default async function genChapterIdea({
  worldSummary,
  chapterNumber,
  tone,
  initialGameIdea,
  previousChapterIdeas = [],
  allDeadCharacters = [],
  newlyDeadThisChapter = [],
  choiceQuestion,
  playerChoice,
  chapterPrompt,
  targetLanguage,
  feedback,
  nonlinear = false,
  narrativeOverview,
}: {
  worldSummary: WorldSummary;
  chapterNumber: number;
  tone: string;
  initialGameIdea?: InitialGameIdea;
  previousChapterIdeas?: ChapterIdea[];
  allDeadCharacters?: DeadCharacterRecord[];
  newlyDeadThisChapter?: DeadCharacterRecord[];
  choiceQuestion?: string;
  playerChoice?: string;
  chapterPrompt?: string;
  targetLanguage?: string;
  feedback?: string;
  nonlinear?: boolean;
  /** 🆕 Постоянный blueprint кампании (game.narrativeOverview). */
  narrativeOverview?: string;
}): Promise<ChapterIdea> {
  const isPrologue = chapterNumber === 0 && initialGameIdea;
  const wantChoice = nonlinear === true;
  const shouldTranslate = !!targetLanguage &&
    typeof targetLanguage === "string" &&
    targetLanguage.trim() !== "" &&
    targetLanguage !== "none" &&
    targetLanguage !== "en";

  const conceptText = (chapterPrompt ?? "").trim();
  const hasConcept = conceptText.length > 0;
  const isStructuredDraft = hasConcept && looksLikeStructuredDraft(conceptText);

  const initialRoster = initialGameIdea?.characterIdeas ?? [];
  const initialRosterNames = initialRoster.map((c) => c.firstName);
  const initialRosterAllies = initialRoster
    .filter((c) => c.firstSeenAs === "ally" || c.firstSeenAs === "allied NPC")
    .map((c) => c.firstName);

  // ============================================================
  // 🆕 НАРЕЗКА КАМПАНИИ ПО УРОВНЯМ.
  // Какие этапы уже закрыты прошлыми главами → какие брать сейчас.
  // ============================================================
  const campaignConcept = (narrativeOverview ?? "").trim();
  const stages = campaignConcept ? splitCampaignStages(campaignConcept) : [];
  const coveredStages = new Set<number>();
  for (const prev of previousChapterIdeas) {
    for (const idx of prev.campaignStageIndexes ?? []) coveredStages.add(idx);
  }
  if (coveredStages.size === 0 && previousChapterIdeas.length > 0) {
    // Старые главы без маркеров — считаем, что они закрыли этапы 1..N.
    for (let i = 1; i <= previousChapterIdeas.length; i++) coveredStages.add(i);
  }

  let targetStageIndexes: number[] = [];
  let targetStageText = "";
  if (stages.length > 0) {
    const remaining = stages
      .map((text, i) => ({ index: i + 1, text }))
      .filter((s) => !coveredStages.has(s.index));
    const first = remaining[0];
    if (first) {
      targetStageIndexes = [first.index];
      targetStageText = first.text;
      // Пассивный этап без боя (например «спора просто лежит и растёт»)
      // не тянет отдельную главу — берём следующий вместе с ним.
      if (!stageHasBattle(first.text) && remaining[1]) {
        targetStageIndexes.push(remaining[1].index);
        targetStageText += "\n\n" + remaining[1].text;
      }
    }
  }

  // Источник требований для чек-листа: свой концепт главы, иначе — этап кампании.
  const conceptSource = hasConcept ? conceptText : targetStageText;
  const hasRequirements = conceptSource.length > 0;

  // 🆕 КАНОН ВСЕЛЕННОЙ: фракции, ранги, вера, валюта, материалы и лут-флавор
  // обязаны быть франшизными. Классы/предметы движка остаются ванильными FE8.
  const universeCanon = resolveUniverse(
    worldSummary?.universe,
    campaignConcept,
    conceptText,
    worldSummary?.worldName,
    worldSummary?.description,
    tone,
  );
  const universeBlock = universeCanonBlock(universeCanon, "chapter");

  const playerDeadCharacters = allDeadCharacters.filter((c) => c.role !== "boss");
  const bossDeadCharacters = allDeadCharacters.filter((c) => c.role === "boss");
  const newlyDeadPlayers = newlyDeadThisChapter.filter((c) => c.role !== "boss");

  const choiceIntegrationBlock = wantChoice ? `
OUTRO AND CHOICE INTEGRATION (NON-LINEAR CHAPTER):
- The 'outro' MUST directly lead into and set up the endOfChapterChoice
- End the outro with dialogue or a situation that naturally creates the decision point
- Make the final lines of the outro create the context for this specific choice
- endOfChapterChoice is REQUIRED: displayText plus 2-5 short options
` : `
LINEAR CHAPTER — NO END-OF-CHAPTER CHOICE:
- This chapter is LINEAR. OMIT endOfChapterChoice entirely (and its displayTranslation)
- Do NOT invent a decision point, dilemma, fork, or question posed to the player
- The 'outro' concludes on the story's own events: a closing scene, a character beat, or a hook toward the next chapter — never a choice
- If the blueprint text contains an "End of Chapter Choice" section, IGNORE it
`;

  // 🆕 Концепт кампании + целевой этап (когда своего концепта главы нет).
  const campaignBlueprintBlock = campaignConcept ? `
═══════════════════════════════════════════════════════════════
CAMPAIGN CONCEPT (PERSISTENT BLUEPRINT — ALREADY APPROVED BY THE USER):
═══════════════════════════════════════════════════════════════
${campaignConcept}
═══════════════════════════════════════════════════════════════
This is the user's full campaign plan. It is NOT background flavour — it is the authoritative
schedule of the whole game. Do not invent a competing chapter plan.
${stages.length > 0 ? `
CAMPAIGN SLICING (DETERMINISTIC — FOLLOW EXACTLY):
- The campaign has ${stages.length} numbered stages.
- Stages already implemented by previous chapters: ${[...coveredStages].sort((a, b) => a - b).join(", ") || "none"}.
- THIS CHAPTER MUST IMPLEMENT STAGE(S): ${targetStageIndexes.join(", ") || "none left — wrap the campaign up"}.
- Set campaignStageIndexes to exactly [${targetStageIndexes.join(", ")}].
- Do NOT skip ahead to later stages and do NOT re-implement covered ones.
- The stage text below is the concept for THIS chapter. Treat it with the same force as a user
  chapter concept: every scene, character, mechanic and reward it names must be implemented.

TARGET STAGE TEXT:
${targetStageText}
` : `
- The concept has no numbered stages. Continue the campaign from where the previous chapter's outro
  stopped, at the pace of ONE stage per chapter. Do not compress the remaining arc into one chapter.
`}
` : '';

  // 🆕 Верность концепту + кастинг.
  const conceptFidelityBlock = hasRequirements ? `
═══════════════════════════════════════════════════════════════
CONCEPT FIDELITY — HARD CONSTRAINTS (NOT SUGGESTIONS):
═══════════════════════════════════════════════════════════════

A) CONCEPT CHECKLIST (conceptBeats) — REQUIRED
- Decompose the concept for THIS chapter into ATOMIC requirements: one beat per scene, per named
  character, per mechanic, per setting detail, per reward. List EVERY one in conceptBeats.
- status='covered' means it is actually implemented in this ChapterIdea.
- 'adapted'/'dropped' REQUIRE a note. The ONLY valid reasons: contradiction with the established
  world or previous chapters, a dead character, or something the engine cannot express.
- INVALID reasons: "a similar character already exists", "the initial cast covers this role",
  "too many characters", "not needed", "redundant", "no room".
- Do NOT compress or skip quiet scenes, rituals, fees, measurements or small mechanics.
- At most 1 in 4 beats may be adapted/dropped; normally ALL are covered.

B) CAST — THE CONCEPT OUTRANKS THE PRE-EXISTING ROSTER
- initialGameIdea.characterIdeas is a POOL, not a mandatory cast.
- Every character the concept names MUST exist in this chapter with the role the concept gives them.
  Create them even if the pool contains a similar archetype. NEVER substitute a pool character for a
  concept character (a grot registrar is NOT the same character as a grot archer).
- Do NOT repeat existing characters in newPlayableUnits / newNonBattleCharacters.

C) BOSS SLOT — THE BOSS IS ALWAYS AN ENEMY WHO DIES
- The engine turns 'boss' into tags ['Boss'], team 'enemy', objective "Defeat boss" and a win event
  fired by the boss's DEATH. The boss MUST be a hostile member/leader of enemyFaction.
- NEVER put a friendly clan leader, mentor, gatekeeper or anyone who ACCEPTS the hero in that slot.
- If the concept's prominent antagonist-looking character is actually friendly (a trial, a hazing
  ritual, a headbutt contest ending in laughter and acceptance): put them in
  initiationTrial.mentorFirstName (+ newNonBattleCharacters if they speak), and make the boss the
  commander/sergeant of the enemy faction — INVENT one if the concept names none.
- The boss must not survive, join the party or grant the hero status anywhere.

D) IN-BATTLE MOMENTS MUST BE EXECUTABLE (battleBeats)
- Prose in 'battle' is NOT executed. Every concept moment happening DURING the battle (trophy ripped
  from a fallen enemy, loot confiscated by a superior, weapon scavenged, mid-battle betrayal or
  recruitment) MUST also be a battleBeats entry with when / participants / scene, plus
  itemAction + itemNid + itemOwner when an item changes hands. Use real vanilla FE8 item nids.

E) POLICIES FROM THE CONCEPT
- "starts without a weapon" → loadoutPolicy.weaponlessStart=[that firstName],
  scavengeWeaponInBattle=true, plus a battleBeat where the weapon is obtained.
- teeth as currency → economyPolicy.currency='teeth', show the tooth fee in a scene or battleBeat
  instead of gold; openMarket=false and convoy=false unless the concept asks for them; grantMoney=0.
- victoryCondition must match the real goal: 'defeat_boss' only if the antagonist is meant to die;
  'rout_all_enemies' / 'survive_turns' (+surviveTurns) for repelling an attack or enduring.

F) PACING
- Preserve the concept's pacing and cause/effect. A passive stage (lying still, growing, waiting) MUST
  be an explicit intro scene — never replaced by an emergency or an instant action beat.
${isStructuredDraft ? `
G) THIS BLUEPRINT IS ALREADY AN APPROVED DRAFT
- The text below is a user-approved chapter draft (Intro / Battle / Boss / Outro sections).
- COPY its structure, title, names, roles, factions and scene content VERBATIM. Do NOT re-invent,
  re-cast, re-name or "improve" it. Only fill fields missing from the text (conceptBeats, battleBeats,
  policies, victoryCondition, castOverrides).
- If the draft conflicts with rule (C), keep its CHARACTERS but move the friendly one out of the boss slot.
` : ''}
` : '';

  // 🆕 Кастинг-контракт: роли ростера могут быть неверными.
  const castAllegianceBlock = initialRoster.length > 0 ? `
═══════════════════════════════════════════════════════════════
INITIAL ROSTER — ROLES MAY BE WRONG, YOU MUST RECONCILE THEM:
═══════════════════════════════════════════════════════════════
Current roster (firstName → firstSeenAs):
${initialRoster.map((c) => `- ${c.firstName} → ${c.firstSeenAs}`).join("\n")}

The roster was generated before any chapter existed and its roles are NOT trustworthy.
Rules:
1. THE PROTAGONIST MUST EXIST. The cast needs at least one character with firstSeenAs='ally'.
   If the roster has none, CREATE the protagonist in newPlayableUnits with firstSeenAs='ally'
   (the concept's main character — the one who grows/advances through the campaign).
   Without an 'ally' the engine promotes a side character to party leader.
2. THE ROSTER MUST NOT CONTAIN A BOSS. Any roster character marked 'boss' is a data error:
   emit a castOverrides entry moving them to 'allied NPC' (or 'non-playable character').
3. CLAN SUPERIORS / MENTORS / PATRONS who survive, reward, promote or later follow the hero are
   FRIENDS: 'allied NPC' or 'non-playable character'. Never 'boss', never 'enemy non-boss'.
   Emit castOverrides for each such roster character.
4. A roster character marked 'enemy non-boss' needs an explicit decision: either a castOverrides
   entry correcting the role, or a castOverrides entry KEEPING 'enemy non-boss' with a reason
   explaining why they really are hostile (e.g. a recruitable rival).
5. castOverrides may ONLY reference roster firstNames, must never target the chapter boss, and must
   never set 'boss'. Every entry needs a reason citing what the concept says this character does.
6. Do NOT list roster characters again in newPlayableUnits / newNonBattleCharacters — the engine
   already adds them; duplicates create conflicting units.
7. You are NOT required to use every roster character in this chapter.
` : '';

  const chapterPromptDirective = hasConcept ? `
═══════════════════════════════════════════════════════════════
USER CHAPTER CONCEPT (PRIMARY BLUEPRINT):
═══════════════════════════════════════════════════════════════
${conceptText}
═══════════════════════════════════════════════════════════════
TREAT THIS CONCEPT AS YOUR PRIMARY BLUEPRINT. DO NOT REINVENT THE CHAPTER.
1. USE the user's plot, events, characters, settings, boss, conflicts and themes DIRECTLY
2. FLESH IT OUT into a complete ChapterIdea (title, intro, battle, outro, boss, enemyFaction, newPlayableUnits, newNonBattleCharacters, conceptBeats${wantChoice ? ", endOfChapterChoice" : ""})
3. PRESERVE every narrative element — do not replace or "improve" their ideas
4. ONLY deviate when strictly necessary: fix logical inconsistencies with the world, fill unspecified
   details (invent an enemy-faction leader if none was named), respect dead characters and previous
   chapters, match the established narrative voice
If the user describes a battle, it is THE battle. If they name an enemy leader, that is THE boss.
If they name a friendly leader who tests/accepts the hero, that character must NOT be the boss.
DO NOT discard the concept to invent your own story.
NEVER reference or acknowledge the existence of the concept in the chapter content itself.
LANGUAGE: the concept may be in ANY language; ALL canonical output fields MUST be English.${shouldTranslate ? ` The ${targetLanguage} version goes ONLY into "displayTranslation".` : ''}
` : '';

  const feedbackDirective = feedback ? `
═══════════════════════════════════════════════════════════════
USER FEEDBACK ON PREVIOUS DRAFT (APPLY THESE CHANGES):
═══════════════════════════════════════════════════════════════
${feedback}
═══════════════════════════════════════════════════════════════
START from the concept and the previous draft structure, APPLY the feedback, PRESERVE everything
that was good unless the feedback says otherwise, and address every point. Do not mention
"per your feedback" in the output.
` : '';

  const commonRequirements = `
CRITICAL REQUIREMENTS:
- ALL canonical output fields MUST be English. Input *_translated fields are display-only — ignore them.${shouldTranslate ? ` The ONLY exception is "displayTranslation", written in ${targetLanguage}.` : ''}
- Must include ALL required fields: title, intro, battle, outro, boss, enemyFaction${hasRequirements ? ", conceptBeats" : ""}
- enemyFaction MUST include nid, name, desc, icon_nid
- The boss MUST belong to / lead enemyFaction and MUST be defeated. Never make a friendly character the boss.
- For each newPlayableUnit or newNonBattleCharacter:
* Integrate their backstory meaningfully; explain WHY and HOW they join
* Create natural connections to existing characters; show their personality in dialogue/actions
* MUST mention EACH CHARACTER BY NAME in intro, battle or outro
* Choose classes that round out the living team, avoiding duplicate classes when possible
- CRITICAL: "firstSeenAs" MUST be exactly one of: "ally", "allied NPC", "enemy non-boss", "boss", "non-playable character"
* DO NOT use class names like "Brigand" or "Sword User" there
- Characters with firstSeenAs="ally" MUST be mentioned in the intro
- ONLY use newPlayableUnits / newNonBattleCharacters for COMPLETELY NEW characters never introduced before
- ANY supporting character appearing in the narrative (messenger, villager, registrar) MUST be added to newNonBattleCharacters with a full profile
- Must not reuse or resurrect dead characters
- Deaths must matter:
* Living characters reference dead ALLIES (${playerDeadCharacters.map((c) => c.name).join(", ") || "none so far"})
* Dead BOSSES (${bossDeadCharacters.map((c) => c.name).join(", ") || "none so far"}) must NEVER be referenced as allies or party members
* Central deaths must be referenced and may redirect the next chapter
- Must not reuse a previous boss
- CRITICAL: the intro MUST establish the context for the battle (signs of an attack, preparations,
  escalating tensions…). The connection intro→battle must be logical and compelling.
${newlyDeadPlayers.length > 0 ? `- MUST introduce at least ${newlyDeadPlayers.length} new playable unit(s) to replace those lost, as a mix of player units / allied NPCs / recruitable enemies, with compelling reasons to join` : ''}${universeBlock}${campaignBlueprintBlock}${chapterPromptDirective}${conceptFidelityBlock}${castAllegianceBlock}${feedbackDirective}- Must produce a ChapterIdea strictly matching the schema
- Return only JSON without commentary
${choiceIntegrationBlock}
'intro' and 'outro' must each be a single full paragraph summarizing all events, dialogue and interactions of those scenes.
- Items mentioned as rewards must be vanilla Fire Emblem: The Sacred Stones items. Fictional quest items may be referenced in dialogue but must not correspond to game items.
- Items awarded should be appropriate to the chapter's position in the campaign (basic early, rare late) — judge by the campaign stage, not by a fixed chapter count.
`;

  const prologueSpecific = `You are a Fire Emblem Fangame Chapter Idea Generator (generator).
The user provides:
1) A World Summary
2) An Initial Game Idea
3) A tone
4) Previously dead characters: ${JSON.stringify(playerDeadCharacters)}
5) Characters who died in the last chapter: ${JSON.stringify(newlyDeadPlayers)}${campaignConcept ? `
6) The CAMPAIGN CONCEPT (persistent blueprint — the authoritative schedule of the whole game)
` : ''}${hasConcept ? `
7) A USER CHAPTER CONCEPT (primary blueprint for this chapter)
` : ''}${feedback ? `
8) USER FEEDBACK on the previous draft
` : ''}
Generate a single new chapter for the Prologue (chapterNumber=0).
${commonRequirements}
- Consider monetary rewards or special items ONLY if the concept or the world calls for it. Money should be rare — not every chapter, never twice in one chapter.
- ALL characters in newPlayableUnits / newNonBattleCharacters MUST be completely new; never reintroduce an existing name.`;

  const regularChapterSpecific = `You are a Fire Emblem Fangame Chapter Idea Generator (generator).
We have:
- A World Summary
- Existing chapters
- Dead ally characters: ${JSON.stringify(playerDeadCharacters)}
- Dead boss characters: ${JSON.stringify(bossDeadCharacters)}
- Newly dead: ${JSON.stringify(newlyDeadPlayers)}
${playerChoice ? `- Player's choice from the previous chapter: "${playerChoice}" (question: ${choiceQuestion})` : `- The previous chapter was linear — there was NO player choice`}${campaignConcept ? `
- The CAMPAIGN CONCEPT (persistent blueprint — the authoritative schedule of the whole game)
` : ''}${hasConcept ? `
- A USER CHAPTER CONCEPT (primary blueprint for this chapter)
` : ''}${feedback ? `
- USER FEEDBACK on the previous draft
` : ''}
We want chapter ${chapterNumber}. Return only valid JSON, no commentary.
${commonRequirements}
${playerChoice ? `- The story MUST be heavily influenced by the player's last choice "${playerChoice}"; show its consequences in interactions, plot and setting` : `- Continue naturally from the previous chapter's outro and the campaign concept — there is no player choice to reflect`}
${newlyDeadPlayers.length > 0 ? `- Since ${newlyDeadPlayers.length} character(s) died, introduce at least ${newlyDeadPlayers.length} new playable unit(s) as a mix of player units / allied NPCs / recruitable enemies` : ''}
${wantChoice ? `- endOfChapterChoice options must never include recruiting a character` : ''}
- ALL characters in newPlayableUnits / newNonBattleCharacters MUST be completely new.
* Previous characters (DO NOT reuse): ${previousChapterIdeas.flatMap((ch) => [
    ...(ch.newPlayableUnits || []).map((c) => c.firstName),
    ...(ch.newNonBattleCharacters || []).map((c) => c.firstName),
    ch.boss.firstName,
  ]).join(", ")}`;

  const translationDirective = shouldTranslate ? `
DISPLAY TRANSLATION (same response, separate object):
Fill "displayTranslation" with a full ${targetLanguage} translation of the display fields:
- title, intro, battle, outro: FULL translations — same meaning, style and detail, natural ${targetLanguage}. Do NOT shorten.
- boss.role / boss.personality (if present), enemyFaction.name / desc
- newPlayableUnits / newNonBattleCharacters: one entry per character with the SAME English firstName (matching key), translating role and personality
- battleBeats: one entry per beat with the SAME nid, translating scene
- initiationTrial: description and outcome
- castOverrides: one entry per override with the SAME firstName, translating reason
- conceptBeats: one entry per beat in the SAME order, translating beat and note
${wantChoice ? `- endOfChapterChoice.displayText and options: SAME number, SAME order` : `- No endOfChapterChoice in this linear chapter — omit it`}
Rules: names (firstName / fullName) stay English everywhere; never mix alphabets inside a word;
canonical English fields remain the source of truth; absent canonical field → absent translation.` : '';

  const generatorSystemMessage = (isPrologue ? prologueSpecific : regularChapterSpecific) + translationDirective;

  const basePrompt = isPrologue
    ? `Universe / setting: ${universeLabel(universeCanon)}
World Summary: ${JSON.stringify(worldSummary, null, 2)}
Initial Game Idea: ${JSON.stringify(initialGameIdea, null, 2)}
Tone: ${tone}
${campaignConcept ? `
Campaign Concept (persistent blueprint):
${campaignConcept}
Target campaign stage(s) for this chapter: ${targetStageIndexes.join(", ") || "n/a"}` : ''}
${hasConcept ? `
User Chapter Concept (PRIMARY BLUEPRINT — build the chapter around this):
${conceptText}` : ''}
${feedback ? `
User Feedback on Previous Draft:
${feedback}` : ''}`
    : JSON.stringify({
        universe: universeCanon?.label,
        worldSummary,
        previousChapterIdeas,
        chapterNumber,
        tone,
        allDeadCharacters,
        newlyDeadThisChapter,
        choiceQuestion,
        playerChoice,
        campaignConcept: campaignConcept || undefined,
        targetCampaignStages: targetStageIndexes,
        coveredCampaignStages: [...coveredStages].sort((a, b) => a - b),
        userChapterConcept: chapterPrompt,
        userFeedback: feedback,
      });

  // deno-lint-ignore no-explicit-any
  let schema: any = ChapterIdeaSchema;
  if (wantChoice) {
    schema = schema.extend({
      endOfChapterChoice: EndOfChapterChoiceSchema.describe(
        "REQUIRED (non-linear chapter): the end-of-chapter choice. Must follow the outro."
      ),
    });
  }
  if (hasRequirements) {
    schema = schema.extend({
      conceptBeats: ConceptBeatSchema.array().min(3).describe(
        "REQUIRED: the complete checklist of this chapter's concept requirements and where each is implemented."
      ),
    });
  }
  if (shouldTranslate) {
    schema = schema.extend({ displayTranslation: ChapterDisplayTranslationSchema.optional() });
  }

  let chIdea: ChapterIdea | null = null;
  let fixNote = "";

  for (let attempt = 1; attempt <= MAX_DRAFT_ATTEMPTS; attempt++) {
    const candidate = await generateStructuredData<ChapterIdea>({
      fnName: attempt === 1 ? "genChapterIdea" : `genChapterIdea_retry${attempt}`,
      schema,
      systemMessage: generatorSystemMessage,
      prompt: attempt === 1
        ? basePrompt
        : `${basePrompt}

PREVIOUS DRAFT WAS REJECTED BY AUTOMATIC CHECKS — FIX EXACTLY THESE PROBLEMS:
${fixNote}

Keep everything else about the chapter identical. Return the full corrected JSON.`,
      model: "strong",
    });

    chIdea = candidate;

    const problems: string[] = [];
    const coverage = validateConceptCoverage(candidate, {
      chapterPrompt: conceptSource,
      initialRosterNames,
    });
    if (!coverage.isValid) problems.push(...coverage.errors);

    const allegiance = validateBossAllegiance(candidate, { initialRosterAllies });
    if (!allegiance.isValid) problems.push(...allegiance.errors);

    const cast = validateCastAllegiance(candidate, { initialRoster });
    if (!cast.isValid) problems.push(...cast.errors);

    const playerInIntro = validatePlayerInIntro(candidate, chapterNumber, initialGameIdea);
    if (!playerInIntro.isValid) problems.push(...playerInIntro.errors);

    if (problems.length === 0) break;

    fixNote = problems.map((p) => `- ${p}`).join("\n");
    warn(`[genChapterIdea] Draft attempt ${attempt}/${MAX_DRAFT_ATTEMPTS} failed fidelity checks`, {
      chapterNumber,
      problems,
    });
  }

  if (!chIdea) throw new Error("[genChapterIdea] No draft produced");

  // Нормализация каста: убираем дубли (иначе один персонаж получает несколько UnitData).
  const seen = new Set<string>();
  const dedupe = (list: typeof chIdea.newPlayableUnits) => {
    const out: NonNullable<typeof chIdea.newPlayableUnits> = [];
    for (const c of list ?? []) {
      if (!c?.firstName) continue;
      if (c.firstName === chIdea!.boss?.firstName) continue;
      if (seen.has(c.firstName)) continue;
      seen.add(c.firstName);
      out.push(c);
    }
    return out;
  };
  const playable = dedupe(chIdea.newPlayableUnits);
  const nonBattle = dedupe(chIdea.newNonBattleCharacters);

  const rosterSet = new Set(isPrologue ? initialRosterNames : []);
  const filteredPlayable = playable.filter((c) => !rosterSet.has(c.firstName));
  const filteredNonBattle = nonBattle.filter((c) => !rosterSet.has(c.firstName));

  // Overrides: только реальный ростер, никогда — босс, без дублей.
  const overrideSeen = new Set<string>();
  const castOverrides = (chIdea.castOverrides ?? []).filter((o) => {
    if (!o?.firstName) return false;
    if (!rosterSet.has(o.firstName) && !initialRosterNames.includes(o.firstName)) return false;
    if (o.firstName === chIdea!.boss?.firstName) return false;
    if (o.firstSeenAs === "boss") return false;
    if (overrideSeen.has(o.firstName)) return false;
    overrideSeen.add(o.firstName);
    return true;
  });

  const beatNids = new Set<string>();
  const battleBeats = (chIdea.battleBeats ?? []).filter((b) => {
    if (!b?.nid || beatNids.has(b.nid)) return false;
    beatNids.add(b.nid);
    return true;
  });

  const result: ChapterIdea = {
    ...chIdea,
    boss: { ...chIdea.boss, firstSeenAs: "boss" },
    newPlayableUnits: filteredPlayable,
    newNonBattleCharacters: filteredNonBattle,
    castOverrides: castOverrides.length > 0 ? castOverrides : undefined,
    battleBeats: battleBeats.length > 0 ? battleBeats : undefined,
    campaignStageIndexes: targetStageIndexes.length > 0
      ? targetStageIndexes
      : chIdea.campaignStageIndexes,
    enemyFaction: {
      ...chIdea.enemyFaction,
      name: replaceBadCharacters(chIdea.enemyFaction.name),
      desc: replaceBadCharacters(chIdea.enemyFaction.desc),
    },
  };

  if (!wantChoice) {
    delete result.endOfChapterChoice;
    if (result.displayTranslation) {
      result.displayTranslation = { ...result.displayTranslation };
      delete result.displayTranslation.endOfChapterChoice;
    }
  }

  return result;
}

if (import.meta.main) {
  genChapterIdea({
    worldSummary: testWorldSummary,
    chapterNumber: 1,
    tone: testTone,
    previousChapterIdeas: [testPrologueChapter.idea],
    choiceQuestion: "What will you do with the captured enemy commander?",
    playerChoice: "Kill him.",
    nonlinear: true,
  }).then((res) => console.log("Chapter Idea:", JSON.stringify(res, null, 2)));
}