import {
  InitialGameIdea,
  initialGameIdeaSchema,
} from "@/ai/types/initial-game-idea.ts";
import { WorldSummary } from "@/ai/types/world-summary.ts";
import { validateInitialCast } from "@/ai/validators/validate-initial-cast.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { testTone, testWorldSummary } from "./test-data/prologueTestData.ts";
import generateStructuredData from "./lib/generate-structured-data.ts";
import { resolveUniverse, universeCanonBlock, universeLabel } from "@/ai/universe-canon.ts";

/** Сколько всего попыток (1 базовая + ретраи по валидатору). */
const MAX_ATTEMPTS = 3;

const STAGE_RX = /(?:Уровень|Level|Stage|Этап|Глава|Chapter)\s*(\d+)/gi;

function warn(message: string, data?: unknown): void {
  try {
    const logger = getCurrentLogger();
    if (logger && typeof logger.warn === "function") {
      logger.warn(message, data as Record<string, unknown>);
      return;
    }
  } catch { /* логгер может быть не инициализирован */ }
  console.warn(message, data ?? "");
}

function info(message: string, data?: unknown): void {
  try {
    const logger = getCurrentLogger();
    if (logger && typeof logger.info === "function") {
      logger.info(message, data as Record<string, unknown>);
      return;
    }
  } catch { /* noop */ }
  console.log(message, data ?? "");
}

function countCampaignStages(concept: string): number {
  const numbers = new Set<number>();
  STAGE_RX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = STAGE_RX.exec(concept)) !== null) {
    const n = Number(m[1]);
    if (Number.isFinite(n)) numbers.add(n);
  }
  return numbers.size;
}

export default async function genInitialGameIdea({
  worldSummary,
  tone,
  narrativeOverview,
  targetLanguage,
}: {
  worldSummary: WorldSummary;
  tone: string;
  narrativeOverview?: string;
  targetLanguage?: string;
}): Promise<InitialGameIdea> {
  const shouldTranslate = !!targetLanguage &&
    typeof targetLanguage === "string" &&
    targetLanguage.trim() !== "" &&
    targetLanguage !== "none" &&
    targetLanguage !== "en";

  const concept = (narrativeOverview ?? "").trim();
  const stageCount = concept ? countCampaignStages(concept) : 0;

  // 🆕 КАНОН ВСЕЛЕННОЙ: каст обязан быть франшизным (виды, фракции, ранги,
  // валюта, вера). Вселенная идёт отдельным блоком, а не «выживает» в тексте мира.
  const canon = resolveUniverse(
    worldSummary?.universe,
    concept,
    worldSummary?.worldName,
    worldSummary?.description,
    tone,
  );
  const universeBlock = universeCanonBlock(canon, "cast");

  const blueprintBlock = concept ? `
═══════════════════════════════════════════════════════════════
USER NARRATIVE OVERVIEW (PRIMARY BLUEPRINT):
═══════════════════════════════════════════════════════════════
${concept}
═══════════════════════════════════════════════════════════════

The user has provided a detailed narrative overview for the game. Use it as the PRIMARY BLUEPRINT:
- The backstory MUST align with and set up the user's described narrative arc
- The character ideas MUST fit the user's setting, tone and themes
- If the user described specific factions, conflicts or themes, reflect them in the character roles
  and plot directions
- Preserve the user's creative vision — do not replace their concept with a generic one
- If the user NAMES a character, use THAT character with the role the concept gives them. Transliterate
  the name into English once and keep it stable. Never substitute an invented character for a named one.
` : '';

  // 🆕 Кастинг-контракт: именно здесь раньше рождался ростер без протагониста
  // и с нобом-наставником в роли босса.
  const castContractBlock = `
═══════════════════════════════════════════════════════════════
CAST CONTRACT FOR characterIdeas (HARD RULES, NOT SUGGESTIONS):
═══════════════════════════════════════════════════════════════
This array is the PLAYER'S PROLOGUE CAST — not a list of every interesting character in the world.

1. THE PROTAGONIST MUST BE HERE, with firstSeenAs = "ally".
   Exactly one character is the viewpoint character who grows and advances through the whole campaign.
   They MUST be in this array as "ally" and MUST be named in 'backstory' by their exact firstName.
   Without an "ally" the engine promotes a side character (a registrar, a mentor) to party leader and
   the entire campaign follows the wrong character.

2. NEVER use firstSeenAs = "boss" here.
   The chapter boss is chosen later, per chapter, from the enemy faction. A 'boss' in this array becomes
   a killable target in the prologue — which is wrong for anyone the concept keeps alive.

3. Clan superiors, mentors, patrons, gatekeepers, registrars, quartermasters — anyone who SURVIVES and
   rewards, promotes, taxes or later follows the hero — are FRIENDS:
   use "allied NPC" (fights alongside the player) or "non-playable character" (scenes only).
   Never mark them "boss" and never mark them "enemy non-boss".

4. "enemy non-boss" is allowed ONLY for a genuinely hostile character (a rival who must be fought or
   recruited). If you include one, 'additionalNotes' MUST name them and explain why they are hostile.

5. Allowed firstSeenAs values HERE are exactly: "ally", "allied NPC", "enemy non-boss",
   "non-playable character". Never class names like "Brigand", "Axe User" or "Sword User".

6. 4-7 characters total, including the protagonist. Every firstName must be unique.

7. A character's role must match what the concept says they DO, not how imposing they sound.
   A warboss who laughs and lets the hero in is a friend. A nob who confiscates loot and later promotes
   the hero is a friend. Only actual enemies are enemies.
`;

  // 🆕 План этапов: концепт с нумерованными уровнями — расписание, а не фон.
  const stagePlanBlock = stageCount >= 2 ? `
═══════════════════════════════════════════════════════════════
CAMPAIGN STAGE PLAN (the concept has ${stageCount} numbered stages):
═══════════════════════════════════════════════════════════════
- The user's concept is an authoritative SCHEDULE of ${stageCount} stages. Do NOT invent a competing
  chapter plan, do NOT reorder stages and do NOT merge them.
- 'backstory' sets up ONLY the opening stage(s) — the prologue. Do not summarize the whole campaign.
- 'plotDirections' are 3-6 SYSTEMIC directions that serve the concept: persistent mechanics, escalating
  pressures, foreshadowing, the symbolic ending. They are NOT a replacement stage list.
- 'additionalNotes' MUST record the stage → chapter mapping explicitly, for example:
  "Campaign has ${stageCount} stages. Chapter 0 covers stage 1 (and stage 2 as well if stage 1 contains
  no battle of its own). Each following chapter covers the next uncovered stage."
- 'additionalNotes' SHOULD also list the characters who must stay alive across stages (mentors, patrons,
  the registrar) so later chapters do not kill them by accident.
` : '';

  let generatorSystemMessage = `You are a Tactical RPG Story Generator (generator).
Generate the initial story setup for a tactical RPG game. The game follows a traditional tactical RPG structure with chapters, battles, and party progression.

We want an initialGameIdea with:
- 4-7 characters in characterIdeas, INCLUDING exactly one protagonist with firstSeenAs="ally"
- a short backstory that sets up the prologue and names the protagonist
- 3-6 systemic plot directions
- additionalNotes with the constraints later chapters must respect

You can use ANY setting, universe, or theme — fantasy, sci-fi, historical, modern, post-apocalyptic, Warhammer 40k, Star Wars, or any other creative setting. Be creative and match the tone specified.
${canon ? `THE SETTING IS FIXED: ${canon.label}. Every character, species, faction, rank and faith must be native to it — never substitute generic medieval fantasy.` : ''}
${universeBlock}${blueprintBlock}${castContractBlock}${stagePlanBlock}`;

  if (shouldTranslate) {
    generatorSystemMessage += `

TRANSLATION (same request, separate fields — display-only):
Also return these fields translated to ${targetLanguage}:
- backstory_translated: a FULL translation of "backstory"
- plotDirections_translated: an array translating "plotDirections" — SAME number of items, SAME order, index-by-index correspondence
- additionalNotes_translated: a FULL translation of "additionalNotes" (omit this field if additionalNotes is absent)

CRITICAL:
- The English fields (backstory, plotDirections, additionalNotes) MUST remain in English — they are canonical.
- Translations are display-only copies: same meaning, style and level of detail. They should feel natural in ${targetLanguage}, not like a literal word-for-word translation. Do NOT shorten them.
- Do NOT translate characterIdeas — leave them in English.`;
  }

  generatorSystemMessage += `

Return only JSON.`;

  const basePrompt = `Universe / setting: ${universeLabel(canon)}
World Summary: ${JSON.stringify(worldSummary, null, 2)}
Tone: ${tone}
${concept ? `\nUser Narrative Overview (build the initial game idea around this):\n${concept}\n` : ''}`;

  // 🆕 Генерация + АЛГОРИТМИЧЕСКИЙ валидатор с ретраями (без дорогих checker-LLM).
  let idea: InitialGameIdea | null = null;
  let fixNote = "";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const candidate = await generateStructuredData<InitialGameIdea>({
      fnName: attempt === 1 ? "genInitialGameIdea" : `genInitialGameIdea_retry${attempt}`,
      schema: initialGameIdeaSchema,
      systemMessage: generatorSystemMessage,
      prompt: attempt === 1
        ? basePrompt
        : `${basePrompt}

PREVIOUS SETUP WAS REJECTED BY AUTOMATIC CHECKS — FIX EXACTLY THESE PROBLEMS:
${fixNote}

Keep everything else about the setup identical. Return the full corrected JSON.`,
      model: "strong",
    });

    idea = candidate;

    const check = validateInitialCast(candidate, { narrativeOverview: concept });
    if (check.isValid) break;

    fixNote = check.errors.map((e) => `- ${e}`).join("\n");
    warn(
      `[genInitialGameIdea] Attempt ${attempt}/${MAX_ATTEMPTS} failed the cast contract`,
      { problems: check.errors, stageCount }
    );
  }

  if (!idea) {
    throw new Error("[genInitialGameIdea] No initial game idea produced");
  }

  // ============================================================
  // 🆕 ДЕТЕРМИНИРОВАННАЯ НОРМАЛИЗАЦИЯ (страховка поверх промпта).
  //  - дедуп по имени: один персонаж = один UnitData;
  //  - 'boss' в ростере запрещён схемой → снимаем роль до 'allied NPC'.
  // Протагониста здесь НЕ выдумываем: если 'ally' так и нет, об этом loudly
  // логируем, а гарантию даёт validateCastAllegiance на этапе драфта главы.
  // ============================================================
  const seen = new Set<string>();
  const normalizedCast = [];
  const changes: string[] = [];

  for (const c of idea.characterIdeas ?? []) {
    if (!c?.firstName) continue;
    if (seen.has(c.firstName)) {
      changes.push(`${c.firstName}: duplicate removed`);
      continue;
    }
    seen.add(c.firstName);

    if (c.firstSeenAs === "boss") {
      changes.push(`${c.firstName}: boss -> allied NPC (roster must not contain a boss)`);
      normalizedCast.push({ ...c, firstSeenAs: "allied NPC" as const });
      continue;
    }
    normalizedCast.push(c);
  }

  if (changes.length > 0) {
    warn("[genInitialGameIdea] Normalized initial roster", { changes });
  }

  const result: InitialGameIdea = {
    ...idea,
    characterIdeas: normalizedCast,
  };

  if (!normalizedCast.some((c) => c.firstSeenAs === "ally")) {
    warn(
      "[genInitialGameIdea] STILL no 'ally' protagonist after retries — the chapter drafter must create one",
      { cast: normalizedCast.map((c) => `${c.firstName}:${c.firstSeenAs}`) }
    );
  } else {
    info("[genInitialGameIdea] Initial cast ready", {
      protagonist: normalizedCast.find((c) => c.firstSeenAs === "ally")?.firstName,
      cast: normalizedCast.map((c) => `${c.firstName}:${c.firstSeenAs}`),
      campaignStages: stageCount,
      universe: universeLabel(canon),
    });
  }

  return result;
}

if (import.meta.main) {
  genInitialGameIdea({
    worldSummary: testWorldSummary,
    tone: testTone,
  })
    .then((idea) =>
      console.log("Initial Game Idea:", JSON.stringify(idea, null, 2))
    )
    .catch(console.error);
}