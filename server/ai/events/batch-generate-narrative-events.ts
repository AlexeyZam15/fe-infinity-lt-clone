import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import processEventItems from "@/ai/events/process-event-items.ts";
import genIntroEvent from "@/ai/events/gen-intro-event.ts";
import genOutroEvent from "@/ai/events/gen-outro-event.ts";
import genRecruitmentEvents from "@/ai/level/gen-recruitment-events.ts";
import genBossFightEvents from "@/ai/level/gen-boss-fight-events.ts";
import { BeatConversation } from "@/ai/events/assemble-battle-beat-events.ts";
import { AIEvent, AIEventSchema } from "@/ai/types/ai-event.ts";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";
import { InitialGameIdea } from "@/ai/types/initial-game-idea.ts";
import { WorldSummary } from "@/ai/types/world-summary.ts";
import { Chapter } from "@/types/chapter.ts";
import { DeadCharacterRecord } from "@/types/dead-character-record.ts";
import { Event } from "@/types/events/event.ts";
import cleanGameText from "@/lib/formatting/clean-game-text.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { sluggify } from "@/lib/sluggify.ts";
import { z } from "zod";

export interface BatchNarrativeParams {
  worldSummary: WorldSummary;
  initialGameIdea?: InitialGameIdea;
  chapterIdea: ChapterIdea;
  tone: string;
  chapterNumber: number;
  existingCharacterIdeas?: CharacterIdea[];
  existingChapters?: Chapter[];
  allDeadCharacters?: DeadCharacterRecord[];
  newlyDeadThisChapter?: DeadCharacterRecord[];
  recruitables: CharacterIdea[];
  recruiters: CharacterIdea[];
  boss: CharacterIdea;
  recruitedThisChapter?: CharacterIdea[];
  bossFightPlayerUnits: CharacterIdea[];
}

export interface BatchNarrativeResult {
  introEvent: AIEvent;
  outroEvent: AIEvent;
  talkSetupCommands: string[];
  recruitmentEvents: Event[];
  bossFightEvents: Event[];
  /** 🆕 Диалоги внутримбоевых моментов концепта (ключ = battleBeat.nid). */
  battleBeatConversations: Record<string, BeatConversation>;
}

interface RecruitmentPair {
  key: string;
  recruiterName: string;
  recruitable: CharacterIdea;
  allRecruiterNames: string[];
}

interface BossFightPair {
  key: string;
  playerUnit: CharacterIdea;
  wasRecruitedThisChapter: boolean;
  previousAllegiance?: CharacterIdea["firstSeenAs"];
}

const conversationLineSchema = z.object({
  name: z.string().describe("the first name of the speaker"),
  text: z.string().describe("the text that speaker says"),
});

const conversationSchema = z.object({
  conversationLines: z.array(conversationLineSchema).max(8),
});

const narrativeSchema = z.object({
  intro: AIEventSchema,
  outro: AIEventSchema,
  recruitmentConversations: z.record(z.string(), conversationSchema),
  bossFightConversations: z.record(z.string(), conversationSchema),
  battleBeatConversations: z.record(z.string(), conversationSchema),
});

function recruitmentKey(recruiterName: string, recruitableName: string): string {
  return `${recruiterName}|${recruitableName}`;
}

function bossFightKey(bossName: string, playerName: string): string {
  return `${bossName}|${playerName}`;
}

function buildRecruitmentPairs(
  recruitables: CharacterIdea[],
  recruiters: CharacterIdea[]
): RecruitmentPair[] {
  const pairs: RecruitmentPair[] = [];

  for (const recruitable of recruitables) {
    const recruiterNames = recruiters
      .map((r) => r.firstName)
      .filter((rName) => rName !== recruitable.firstName);

    if (recruiterNames.length === 0) continue;

    for (const recruiterName of recruiterNames) {
      pairs.push({
        key: recruitmentKey(recruiterName, recruitable.firstName),
        recruiterName,
        recruitable,
        allRecruiterNames: recruiterNames,
      });
    }
  }

  return pairs;
}

function buildBossFightPairs(
  boss: CharacterIdea,
  bossFightPlayerUnits: CharacterIdea[],
  recruitedThisChapter: CharacterIdea[]
): BossFightPair[] {
  return bossFightPlayerUnits
    .filter((unit) => unit.firstName !== boss.firstName)
    .map((playerUnit) => {
      const wasRecruitedThisChapter = recruitedThisChapter.some(
        (unit) => unit.firstName === playerUnit.firstName
      );

      return {
        key: bossFightKey(boss.firstName, playerUnit.firstName),
        playerUnit,
        wasRecruitedThisChapter,
        previousAllegiance: wasRecruitedThisChapter
          ? playerUnit.firstSeenAs
          : undefined,
      };
    });
}

function fallbackRecruitmentLines(
  recruiterName: string,
  recruitableName: string
): { name: string; text: string }[] {
  return [
    {
      name: recruiterName,
      text: "Listen, we share a common cause. Fight with us!",
    },
    {
      name: recruitableName,
      text: "Alright...I'll trust you this time.",
    },
  ];
}

function fallbackBossLines(
  bossName: string,
  playerName: string,
  wasRecruitedThisChapter: boolean,
  previousAllegiance?: CharacterIdea["firstSeenAs"]
): { name: string; text: string }[] {
  if (wasRecruitedThisChapter && previousAllegiance === "enemy non-boss") {
    return [
      { name: bossName, text: "You dare betray me? You'll pay for this treachery!" },
      { name: playerName, text: "I've chosen a different path. Today, I stand against you!" },
    ];
  }

  return [
    { name: bossName, text: "So you think you can defeat me? Foolish!" },
    { name: playerName, text: "I will stop you here and now!" },
  ];
}

function assembleRecruitmentEvents(
  pairs: RecruitmentPair[],
  conversations: Record<string, { conversationLines: { name: string; text: string }[] }>,
  chapterNumber: number
): { talkSetupCommands: string[]; recruitmentEvents: Event[] } {
  const talkSetupCommands: string[] = [];
  const recruitmentEvents: Event[] = [];

  for (const pair of pairs) {
    talkSetupCommands.push(
      `add_talk;${pair.recruiterName};${pair.recruitable.firstName}`
    );

    const rawLines = conversations[pair.key]?.conversationLines ?? [];
    const lines = rawLines.length > 0
      ? rawLines
      : fallbackRecruitmentLines(pair.recruiterName, pair.recruitable.firstName);

    const talkEvent: Event = {
      name: `Recruit_${pair.recruitable.firstName}_By_${pair.recruiterName}`,
      trigger: "on_talk",
      level_nid: chapterNumber.toString(),
      condition: `unit.nid == '${pair.recruiterName}' and unit2.nid == '${pair.recruitable.firstName}'`,
      commands: [],
      only_once: true,
      priority: 20,
      _source: [],
    };

    talkEvent._source.push(`add_portrait;${pair.recruiterName};Left`);
    talkEvent._source.push(`add_portrait;${pair.recruitable.firstName};Right`);

    for (const lineObj of lines) {
      talkEvent._source.push(
        `speak;${lineObj.name};${cleanGameText(lineObj.text)}`
      );
    }

    talkEvent._source.push(
      `speak;${pair.recruitable.firstName};I'm in! Let's fight together.`
    );
    talkEvent._source.push(
      `change_team;${pair.recruitable.firstName};player`
    );
    talkEvent._source.push(`remove_portrait;${pair.recruiterName};no_block`);
    talkEvent._source.push(`remove_portrait;${pair.recruitable.firstName}`);

    for (const otherRec of pair.allRecruiterNames) {
      talkEvent._source.push(
        `remove_talk;${otherRec};${pair.recruitable.firstName}`
      );
    }

    recruitmentEvents.push(talkEvent);
  }

  return { talkSetupCommands, recruitmentEvents };
}

function assembleBossFightEvents(
  boss: CharacterIdea,
  pairs: BossFightPair[],
  conversations: Record<string, { conversationLines: { name: string; text: string }[] }>,
  chapterNumber: number
): Event[] {
  const events: Event[] = [];

  for (const pair of pairs) {
    const rawLines = conversations[pair.key]?.conversationLines ?? [];
    const lines = rawLines.length > 0
      ? rawLines
      : fallbackBossLines(
          boss.firstName,
          pair.playerUnit.firstName,
          pair.wasRecruitedThisChapter,
          pair.previousAllegiance
        );

    const bossFightEvent: Event = {
      name: `BossFight_${boss.firstName}_${pair.playerUnit.firstName}`,
      trigger: "combat_start",
      level_nid: chapterNumber.toString(),
      condition: `check_pair('${boss.firstName}','${pair.playerUnit.firstName}')`,
      commands: [],
      only_once: true,
      priority: 20,
      _source: [],
    };

    bossFightEvent._source.push(`add_portrait;${boss.firstName};Left`);
    bossFightEvent._source.push(`add_portrait;${pair.playerUnit.firstName};Right`);

    for (const lineObj of lines) {
      bossFightEvent._source.push(
        `speak;${lineObj.name};${cleanGameText(lineObj.text)}`
      );
    }

    bossFightEvent._source.push(`remove_portrait;${boss.firstName};no_block`);
    bossFightEvent._source.push(`remove_portrait;${pair.playerUnit.firstName}`);

    events.push(bossFightEvent);
  }

  return events;
}

async function generateNarrativeBatch(
  params: BatchNarrativeParams
): Promise<BatchNarrativeResult> {
  const logger = getCurrentLogger();

  const {
    worldSummary,
    initialGameIdea,
    chapterIdea,
    tone,
    chapterNumber,
    existingCharacterIdeas = [],
    existingChapters = [],
    allDeadCharacters = [],
    newlyDeadThisChapter = [],
    recruitables,
    recruiters,
    boss,
    recruitedThisChapter = [],
    bossFightPlayerUnits,
  } = params;

  const endChoice = chapterIdea.endOfChapterChoice;
  const outroLinearityRules = endChoice
    ? `- Never use command "choice" in outro. The choice command will be added locally after generation.
- This chapter is NON-LINEAR: the final lines of the outro should naturally set up the decision described in ChapterIdea.endOfChapterChoice (the "choice" command itself is appended automatically).`
    : `- Never use command "choice" in outro.
- This chapter is LINEAR: there is NO end-of-chapter choice. Do NOT end the scene with a decision, dilemma, or question posed to the player. Wrap up the chapter's events naturally — a closing beat or a hook toward the next chapter is fine, a branching choice is NOT.`;

  const recruitmentPairs = buildRecruitmentPairs(recruitables, recruiters);
  const bossFightPairs = buildBossFightPairs(
    boss,
    bossFightPlayerUnits,
    recruitedThisChapter
  );

  // 🆕 Внутримбоевые моменты концепта: их диалоги пишутся в том же ответе.
  const battleBeats = chapterIdea.battleBeats ?? [];

  const compactExistingCharacterIdeas = existingCharacterIdeas.map((c) => ({
    firstName: c.firstName,
    personality: c.personality,
    firstSeenAs: c.firstSeenAs,
    classDirection: c.classDirection,
  }));

  const compactExistingChapters = existingChapters.map((ch) => ({
    title: ch.title,
    number: ch.number,
    intro: ch.idea.intro,
    battle: ch.idea.battle,
    outro: ch.idea.outro,
    bossName: ch.idea.boss.firstName,
  }));

  const compactDeadCharacters = allDeadCharacters.map((d) => ({
    name: d.name,
    role: d.role,
  }));

  const compactNewlyDeadCharacters = newlyDeadThisChapter.map((d) => ({
    name: d.name,
    role: d.role,
  }));

  const systemMessage = `You are a Fire Emblem Fangame batch narrative writer.

You must generate all chapter narrative text in one JSON response:
1. intro AIEvent
2. outro AIEvent
3. recruitment conversations
4. boss fight conversations
5. in-battle moment conversations

STRICT OUTPUT SHAPE:
{
  "intro": { ...AIEvent... },
  "outro": { ...AIEvent... },
  "recruitmentConversations": {
    "Recruiter|Recruitable": {
      "conversationLines": [
        { "name": "Recruiter", "text": "..." },
        { "name": "Recruitable", "text": "..." }
      ]
    }
  },
  "bossFightConversations": {
    "Boss|Player": {
      "conversationLines": [
        { "name": "Boss", "text": "..." },
        { "name": "Player", "text": "..." }
      ]
    }
  },
  "battleBeatConversations": {
    "beat_nid": {
      "conversationLines": [
        { "name": "Participant", "text": "..." }
      ]
    }
  }
}

INTRO RULES:
- intro.trigger must be "level_start".
- intro.condition must be "True".
- Use the ChapterIdea intro as the basis.
- Introduce the story and characters naturally.
- If this is the prologue, briefly introduce setting and main characters.
- Every speaking character must have add_portrait before speak.
- Characters cannot speak after remove_portrait unless re-added.
- Never show more than 6 portraits at once.
- Use positions only from: OffscreenLeft, FarLeft, Left, MidLeft, MidRight, Right, FarRight, OffscreenRight.
- There is no "Center" position.
- Include newNonBattleCharacters mentioned in intro.
- Do not give speaking roles to characters not mentioned in intro.
- Do not resurrect dead characters.
- If intro mentions finding/receiving items or money, add give_item or give_money commands.
- give_item args must be ["convoy", "Item Name"].
- Only reference vanilla Fire Emblem Sacred Stones items for give_item.
- Never use command "choice" in intro.
- If ChapterIdea.conceptBeats marks a requirement with where="intro", it MUST be visible in the intro scene
  (including quiet/passive scenes such as waiting, resting or growing). Do not replace it with an action beat.
- Do NOT narrate in the intro what belongs to an in-battle moment listed in battleBeats.

OUTRO RULES:
- outro.trigger must be "level_end".
- outro.condition must be "True".
- Use the ChapterIdea outro as the basis.
- Wrap up the chapter conflict.
- Every speaking character must have add_portrait before speak.
- Characters cannot speak after remove_portrait unless re-added.
- Never show more than 6 portraits at once.
- Use only valid portrait positions.
- Include newNonBattleCharacters mentioned in outro.
- Do not resurrect dead characters.
- If outro mentions finding/receiving items or money, add give_item or give_money commands.
- The chapter boss is defeated: never show the boss surviving, joining the party or accepting the hero.
${outroLinearityRules}

RECRUITMENT CONVERSATION RULES:
- Return one conversation for each exact key in recruitmentPairs.
- Keys are formatted as "Recruiter|Recruitable".
- Each conversation must have 2-5 lines.
- Friendly, concise tone.
- Speakers must be the recruiter and recruitable names exactly.
- If there are no recruitment pairs, return an empty object for recruitmentConversations.

BOSS FIGHT CONVERSATION RULES:
- Return one conversation for each exact key in bossFightPairs.
- Keys are formatted as "Boss|Player".
- Each conversation must have 2-4 lines.
- Dramatic, confrontational tone.
- If the player was recruited this chapter from enemy forces, the boss should acknowledge betrayal.
- If there are no boss fight pairs, return an empty object for bossFightConversations.

IN-BATTLE MOMENT RULES (battleBeatConversations):
- Return one conversation for each exact nid in battleBeats. Keys are the beat nids verbatim.
- Each conversation must have 2-5 lines.
- Speakers must be taken ONLY from that beat's participants list, using their exact first names.
- Dramatize the beat's "scene" faithfully: keep who does what, and keep the outcome.
- If the beat has itemAction="give", the dialogue must show the itemOwner receiving the item.
- If the beat has itemAction="take", the dialogue must show the item being taken AWAY from itemOwner
  by another participant (the item commands themselves are added locally — do not emit commands here).
- These moments happen DURING the battle: no scene setup, no farewells, keep it punchy.
- If battleBeats is empty, return an empty object for battleBeatConversations.

GENERAL:
- Return only raw JSON.
- No markdown.
- No commentary.
- Do not invent keys.
- Use exact character first names.`;

  const promptPayload = {
    chapterNumber,
    tone,
    isPrologue: chapterNumber === 0,
    worldSummary,
    initialGameIdea: chapterNumber === 0 ? initialGameIdea : undefined,
    chapterIdea,
    existingCharacterIdeas: compactExistingCharacterIdeas,
    existingChapters: compactExistingChapters,
    allDeadCharacters: compactDeadCharacters,
    newlyDeadThisChapter: compactNewlyDeadCharacters,
    recruitmentPairs: recruitmentPairs.map((p) => ({
      key: p.key,
      recruiter: p.recruiterName,
      recruitable: p.recruitable.firstName,
      recruitableFirstSeenAs: p.recruitable.firstSeenAs,
      recruitableClassDirection: p.recruitable.classDirection,
      recruitablePersonality: p.recruitable.personality,
    })),
    bossFightPairs: bossFightPairs.map((p) => ({
      key: p.key,
      boss: boss.firstName,
      player: p.playerUnit.firstName,
      playerPersonality: p.playerUnit.personality,
      wasRecruitedThisChapter: p.wasRecruitedThisChapter,
      previousAllegiance: p.previousAllegiance,
    })),
    battleBeats: battleBeats.map((b) => ({
      nid: b.nid,
      when: b.when,
      turn: b.turn,
      participants: b.participants,
      scene: b.scene,
      itemAction: b.itemAction ?? "none",
      itemNid: b.itemNid,
      itemOwner: b.itemOwner,
    })),
  };

  const parsed = await generateStructuredData({
    fnName: "batchGenerateNarrativeEvents",
    schema: narrativeSchema,
    systemMessage,
    prompt: JSON.stringify(promptPayload),
    temperature: 0.7,
    model: "strong",
  });

  const cleanedIntro: AIEvent = {
    ...parsed.intro,
    trigger: "level_start",
    condition: "True",
    sourceObjects: parsed.intro.sourceObjects.filter(
      (obj) => obj.command !== "choice"
    ),
  };

  const cleanedOutro: AIEvent = {
    ...parsed.outro,
    trigger: "level_end",
    condition: "True",
    sourceObjects: parsed.outro.sourceObjects.filter(
      (obj) => obj.command !== "choice"
    ),
  };

  const introEvent = await processEventItems(cleanedIntro);
  const outroEventWithItems = await processEventItems(cleanedOutro);

  const outroSourceObjects = outroEventWithItems.sourceObjects.filter(
    (obj) => obj.command !== "choice"
  );

  // choice добавляется ТОЛЬКО для нелинейной главы.
  if (endChoice && endChoice.options.length >= 2) {
    outroSourceObjects.push({
      command: "choice",
      args: [
        sluggify(endChoice.displayText),
        "Which will you choose?",
        endChoice.options.join(","),
      ],
    });
  }

  const outroEvent: AIEvent = {
    ...outroEventWithItems,
    sourceObjects: outroSourceObjects,
  };

  const recruitmentResult = assembleRecruitmentEvents(
    recruitmentPairs,
    parsed.recruitmentConversations,
    chapterNumber
  );

  const bossFightEvents = assembleBossFightEvents(
    boss,
    bossFightPairs,
    parsed.bossFightConversations,
    chapterNumber
  );

  // 🆕 Оставляем только диалоги известных битов — ключи не выдумываются.
  const battleBeatConversations: Record<string, BeatConversation> = {};
  for (const beat of battleBeats) {
    const conv = parsed.battleBeatConversations?.[beat.nid];
    if (!conv?.conversationLines?.length) continue;
    const allowed = new Set(beat.participants ?? []);
    const lines = conv.conversationLines.filter((l) => allowed.has(l.name));
    if (lines.length > 0) battleBeatConversations[beat.nid] = { conversationLines: lines };
  }

  logger.info("Batch narrative generated successfully.", {
    recruitmentCount: recruitmentResult.recruitmentEvents.length,
    bossFightCount: bossFightEvents.length,
    battleBeatConversations: Object.keys(battleBeatConversations).length,
    battleBeatsRequested: battleBeats.length,
  });

  return {
    introEvent,
    outroEvent,
    talkSetupCommands: recruitmentResult.talkSetupCommands,
    recruitmentEvents: recruitmentResult.recruitmentEvents,
    bossFightEvents,
    battleBeatConversations,
  };
}

async function fallbackNarrative(
  params: BatchNarrativeParams
): Promise<BatchNarrativeResult> {
  const {
    worldSummary,
    initialGameIdea,
    chapterIdea,
    tone,
    chapterNumber,
    existingCharacterIdeas = [],
    existingChapters = [],
    allDeadCharacters = [],
    newlyDeadThisChapter = [],
    recruitables,
    recruiters,
    boss,
    recruitedThisChapter = [],
    bossFightPlayerUnits,
  } = params;

  const introInitialGameIdea = chapterNumber === 0 ? initialGameIdea : undefined;
  const outroInitialGameIdea = chapterNumber === 0 ? initialGameIdea : undefined;

  const recPromise: Promise<{
    talkSetupCommands: string[];
    recruitmentEvents: Event[];
  }> =
    recruitables.length > 0 && recruiters.length > 0
      ? genRecruitmentEvents({
          recruitables,
          recruiters,
          chapterNumber,
          chapterIdea,
        })
      : Promise.resolve({ talkSetupCommands: [], recruitmentEvents: [] });

  const [introEvent, outroEvent, recResult, bossFightEvents] =
    await Promise.all([
      genIntroEvent({
        worldSummary,
        chapterIdea,
        tone,
        initialGameIdea: introInitialGameIdea,
        existingCharacterIdeas,
        existingChapters,
        allDeadCharacters,
        newlyDeadThisChapter,
      }),
      genOutroEvent({
        worldSummary,
        initialGameIdea: outroInitialGameIdea,
        chapterIdea,
        tone,
      }),
      recPromise,
      genBossFightEvents({
        boss,
        playerUnits: bossFightPlayerUnits,
        chapterNumber,
        chapterIdea,
        recruitedThisChapter,
      }),
    ]);

  return {
    introEvent,
    outroEvent,
    talkSetupCommands: recResult.talkSetupCommands,
    recruitmentEvents: recResult.recruitmentEvents,
    bossFightEvents,
    // Биты останутся с narration-подачей (assemble-battle-beat-events).
    battleBeatConversations: {},
  };
}

export default async function batchGenerateNarrativeEvents(
  params: BatchNarrativeParams
): Promise<BatchNarrativeResult> {
  const logger = getCurrentLogger();

  try {
    return await generateNarrativeBatch(params);
  } catch (err) {
    logger.warn(
      "batchGenerateNarrativeEvents failed, falling back to separate narrative calls.",
      { error: err }
    );

    return await fallbackNarrative(params);
  }
}