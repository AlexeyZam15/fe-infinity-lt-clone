import { choosePortraits } from "@/ai/choose-portraits.ts";
import createUnitDatas from "@/ai/create-unit-data/create-unit-datas.ts";
import batchGenerateNarrativeEvents from "@/ai/events/batch-generate-narrative-events.ts";
import genChapterIdea from "@/ai/gen-chapter-idea.ts";
import {
  loadCampaignConcept,
  resolveApprovedIdea,
} from "@/ai/lib/approved-draft-store.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { InitialGameIdea } from "@/ai/types/initial-game-idea.ts";
import { Chapter } from "@/types/chapter.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import buildEvents from "./build-events.ts";
import buildLevel from "./build-level.ts";
import buildNewCharacters from "./build-new-characters.ts";
import chooseMapAndMusic from "./choose-map-and-music.ts";
import { GenChapterParams, GenChapterResult } from "./types.ts";

/**
 * 🆕 Применяет castOverrides к начальному ростеру + детерминированная
 * страховка: ростер не может содержать 'boss'.
 */
function reconcileRoster(
  roster: CharacterIdea[],
  chapterIdea: ChapterIdea
): { roster: CharacterIdea[]; changes: string[] } {
  const overrides = new Map(
    (chapterIdea.castOverrides ?? []).map((o) => [o.firstName, o])
  );
  const changes: string[] = [];

  const result = roster.map((c) => {
    const ov = overrides.get(c.firstName);
    let role = c.firstSeenAs;

    if (ov && ov.firstSeenAs !== "boss" && ov.firstName !== chapterIdea.boss.firstName) {
      if (ov.firstSeenAs !== role) {
        changes.push(`${c.firstName}: ${role} -> ${ov.firstSeenAs} (concept)`);
        role = ov.firstSeenAs;
      }
    }

    if (role === "boss" && c.firstName !== chapterIdea.boss.firstName) {
      changes.push(`${c.firstName}: boss -> allied NPC (roster must not contain a boss)`);
      role = "allied NPC";
    }

    return role === c.firstSeenAs ? c : { ...c, firstSeenAs: role };
  });

  return { roster: result, changes };
}

export default async function genChapter(
  params: GenChapterParams
): Promise<GenChapterResult> {
  const logger = getCurrentLogger();
  const {
    projectNameEndingInDotLtProj,
    worldSummary,
    initialGameIdea,
    tone,
    chapterNumber,
    usedPortraitsSoFar,
    existingCharacters = [],
    existingChapters = [],
    allDeadCharacters = [],
    newlyDeadThisChapter = [],
    choiceQuestion,
    playerChoice,
    onProgress,
    previousChapterMusic = [],
    chapterPrompt,
    nonlinear = false,
    approvedIdea,
  } = params;

  const reportProgress = (step: number, message: string) => {
    if (onProgress) onProgress({ step, message });
    logger.info(`Chapter generation progress: ${message}`, { step });
  };

  const disallowedSongs: string[] = previousChapterMusic.slice(-3).flat();

  reportProgress(0, "Drafting chapter storyline");

  const resolved = await resolveApprovedIdea({
    projectName: projectNameEndingInDotLtProj,
    chapterNumber,
    chapterPrompt,
    explicitIdea: approvedIdea,
  });

  let chapterIdea: ChapterIdea;
  if (resolved) {
    chapterIdea = resolved.idea;
    logger.info("Using approved chapter draft — skipping second LLM draft", {
      chapterNumber,
      source: resolved.source,
      boss: chapterIdea.boss.firstName,
      campaignStages: chapterIdea.campaignStageIndexes ?? [],
      battleBeats: chapterIdea.battleBeats?.length ?? 0,
      conceptBeats: chapterIdea.conceptBeats?.length ?? 0,
      castOverrides: (chapterIdea.castOverrides ?? []).length,
    });
  } else {
    const campaignConcept = projectNameEndingInDotLtProj
      ? await loadCampaignConcept(projectNameEndingInDotLtProj, chapterNumber)
      : undefined;

    chapterIdea = await genChapterIdea({
      worldSummary,
      initialGameIdea,
      tone,
      chapterNumber,
      previousChapterIdeas: existingChapters.map((c) => c.idea),
      allDeadCharacters,
      newlyDeadThisChapter,
      choiceQuestion,
      playerChoice,
      chapterPrompt,
      nonlinear,
      narrativeOverview: campaignConcept,
    });
  }

  if (!nonlinear && chapterIdea.endOfChapterChoice) {
    chapterIdea = { ...chapterIdea };
    delete chapterIdea.endOfChapterChoice;
  }

  reportProgress(1, "Crafting new character profiles");

  const reconciled = reconcileRoster(initialGameIdea?.characterIdeas ?? [], chapterIdea);
  if (reconciled.changes.length > 0) {
    logger.warn("Reconciled initial roster roles against the concept", {
      chapterNumber,
      changes: reconciled.changes,
    });
  }
  // 🆕 Начальной идеи может не быть (incomplete-игра): spread undefined терял
  // обязательные поля InitialGameIdea. Пустая база = каст целиком из ChapterIdea.
  const baseInitialGameIdea: InitialGameIdea = initialGameIdea ?? {
    backstory: "",
    characterIdeas: [],
    plotDirections: [],
  };
  const effectiveInitialGameIdea: InitialGameIdea = {
    ...baseInitialGameIdea,
    characterIdeas: reconciled.roster,
  };

  const rawCharacterIdeas: CharacterIdea[] = [
    ...(chapterNumber === 0 ? reconciled.roster : []),
    chapterIdea.boss,
    ...(chapterIdea.newPlayableUnits ?? []),
    ...(chapterIdea.newNonBattleCharacters ?? []),
  ];

  const seenNames = new Set<string>();
  const newCharacterIdeas: CharacterIdea[] = [];
  const orderedIdeas = [
    chapterIdea.boss,
    ...rawCharacterIdeas.filter((c) => c !== chapterIdea.boss),
  ];
  for (const idea of orderedIdeas) {
    if (!idea?.firstName) continue;
    if (seenNames.has(idea.firstName)) continue;
    seenNames.add(idea.firstName);
    newCharacterIdeas.push(idea);
  }

  if (newCharacterIdeas.length !== rawCharacterIdeas.length) {
    logger.warn("Removed duplicate characters from chapter cast", {
      chapterNumber,
      before: rawCharacterIdeas.map((c) => c.firstName),
      after: newCharacterIdeas.map((c) => c.firstName),
    });
  }

  const originalUsedPortraits = [...(usedPortraitsSoFar ?? [])];
  const portraitScratch = [...originalUsedPortraits];

  // Уже записанные персонажи идут ПЕРВЫМИ: их роли могли быть исправлены
  // overrides на прошлой главе, а initialGameIdea в БД остаётся исходной.
  // 🆕 Небоевые персонажи ростера тоже отфильтрованы — иначе регистратор
  // попадал в список "player characters".
  const livingCandidates = [
    ...existingCharacters
      .map((c) => c.characterIdea)
      .filter((ci) => ci.firstSeenAs !== "non-playable character"),
    ...reconciled.roster.filter((c) => c.firstSeenAs !== "non-playable character"),
    ...newCharacterIdeas.filter((nc) => nc.firstSeenAs !== "non-playable character"),
  ];

  const dedupedLivingCandidates = livingCandidates.filter(
    (idea, index, self) => index === self.findIndex((i) => i.firstName === idea.firstName)
  );

  const deadNames = new Set(
    [...allDeadCharacters, ...newlyDeadThisChapter].map((dc) => dc.name)
  );

  // 🆕 Сторона игрока = ally + allied NPC. Враждебные ростерные персонажи
  // (enemy non-boss) больше не считаются "player characters": раньше они
  // становились рекрутёрами, получали boss-convo и уезжали в отряд синими.
  const allLivingPlayerCharacterIdeas = dedupedLivingCandidates.filter(
    (idea) =>
      !deadNames.has(idea.firstName) &&
      (idea.firstSeenAs === "ally" || idea.firstSeenAs === "allied NPC")
  );

  if (!allLivingPlayerCharacterIdeas.some((c) => c.firstSeenAs === "ally")) {
    logger.error(
      "No 'ally' in the chapter cast — the engine will promote a side character to party leader",
      { chapterNumber, cast: allLivingPlayerCharacterIdeas.map((c) => `${c.firstName}:${c.firstSeenAs}`) }
    );
  }

  const allPreviousNonBattleChars = new Set<string>();
  for (const ch of existingChapters) {
    for (const nb of ch.idea.newNonBattleCharacters ?? []) allPreviousNonBattleChars.add(nb.firstName);
  }
  for (const nb of chapterIdea.newNonBattleCharacters ?? []) allPreviousNonBattleChars.add(nb.firstName);

  const recruitableIdeas = (chapterIdea.newPlayableUnits ?? []).filter((u) => {
    const cat = u.firstSeenAs;
    if (cat !== "enemy non-boss" && cat !== "allied NPC") return false;
    if (allPreviousNonBattleChars.has(u.firstName)) return false;
    return true;
  });

  const recruitedThisChapter = (chapterIdea.newPlayableUnits ?? []).filter(
    (unit) => unit.firstSeenAs === "enemy non-boss" || unit.firstSeenAs === "allied NPC"
  );

  const bossFightPlayerUnits = allLivingPlayerCharacterIdeas.filter(
    (idea) => idea.firstName !== chapterIdea.boss.firstName
  );

  const usedMapNames = existingChapters.map((c) => c.tilemap.nid);

  reportProgress(2, "Batching portraits, unit design, map/music, narrative");

  const batchLabels = ["portraits", "unit design", "map/music", "narrative"];
  const settled = await Promise.allSettled([
    choosePortraits({
      characterIdeas: newCharacterIdeas,
      usedPortraits: portraitScratch,
    }),
    createUnitDatas({
      characterIdeas: newCharacterIdeas,
      chapterNumber,
      projectNameEndingInDotLtProj,
      loadoutPolicy: chapterIdea.loadoutPolicy,
    }),
    chooseMapAndMusic({
      chapterIdea,
      usedMapNames,
      forceSmallMap: chapterNumber === 0,
      disallowedSongIds: disallowedSongs,
    }),
    batchGenerateNarrativeEvents({
      worldSummary,
      initialGameIdea: effectiveInitialGameIdea,
      chapterIdea,
      tone,
      chapterNumber,
      existingCharacterIdeas: existingCharacters.map((c) => c.characterIdea),
      existingChapters,
      allDeadCharacters,
      newlyDeadThisChapter,
      recruitables: recruitableIdeas,
      recruiters: allLivingPlayerCharacterIdeas,
      boss: chapterIdea.boss,
      recruitedThisChapter,
      bossFightPlayerUnits,
    }),
  ]);

  const batchFailures = settled.flatMap((r, i) =>
    r.status === "rejected"
      ? [`${batchLabels[i]}: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`]
      : []
  );

  if (batchFailures.length > 0) {
    logger.error(
      "Batch phase failed — completed branches are cached and will be reused on retry",
      { failures: batchFailures }
    );
    throw new Error(batchFailures.join(" | "));
  }

  const fulfilled = <T>(r: PromiseSettledResult<T>): T => (r as PromiseFulfilledResult<T>).value;

  const portraitMap = fulfilled(settled[0]);
  const newCharacterUnitDatas = fulfilled(settled[1]);
  const mapAndMusic = fulfilled(settled[2]);
  const narrative = fulfilled(settled[3]);

  const { newCharacters } = await buildNewCharacters({
    newCharacterIdeas,
    newCharacterUnitDatas,
    portraitMap,
    chapterIdea,
    projectNameEndingInDotLtProj,
  });

  reportProgress(3, "Building the map layout from prechosen map");

  const {
    level,
    tilemap,
    chosenMapName,
    interactableRegions,
    interactableEvents,
  } = await buildLevel({
    chapterIdea,
    chapterNumber,
    chosenMapName: mapAndMusic.chosenMapName,
    newCharacterUnitDatas,
    existingCharacters,
    newCharacterIdeas,
    allLivingPlayerCharacterIdeas,
    playerPhaseMusic: mapAndMusic.playerPhaseMusic,
    enemyPhaseMusic: mapAndMusic.enemyPhaseMusic,
    projectNameEndingInDotLtProj,
  });

  reportProgress(4, "Building events from batched narrative");

  const {
    introEvent,
    outroEvent,
    defeatBossEvent,
    loseConditionEvent,
    newCharacterDeathEvents,
    battleBeatEvents,
    sceneBackgrounds,
  } = await buildEvents({
    chapterIdea,
    chapterNumber,
    newCharacters,
    introAIEvent: narrative.introEvent,
    outroAIEvent: narrative.outroEvent,
    introMusic: mapAndMusic.introMusic,
    outroMusic: mapAndMusic.outroMusic,
    interactableRegions,
    talkSetupCommands: narrative.talkSetupCommands,
    protagonistNid: level.party,
    battleBeatConversations: narrative.battleBeatConversations,
  });

  if (
    chosenMapName === "Alusq_FE8_0A009B0C_in_the_dark__by_FEU" ||
    chosenMapName === "Underground"
  ) {
    const firstLivingPlayerUnit = allLivingPlayerCharacterIdeas[0]?.firstName;
    if (firstLivingPlayerUnit) {
      introEvent._source.push(`give_item;${firstLivingPlayerUnit};Door_Key`);
    }
  }

  reportProgress(5, "Finalizing and reviewing the chapter");

  const newChapter: Chapter = {
    title: chapterIdea.title,
    number: chapterNumber,
    level,
    events: [
      introEvent,
      outroEvent,
      defeatBossEvent,
      ...interactableEvents,
      ...narrative.recruitmentEvents,
      ...narrative.bossFightEvents,
      ...battleBeatEvents,
      ...newCharacterDeathEvents,
      loseConditionEvent,
    ],
    newCharacters,
    tilemap,
    enemyFaction: chapterIdea.enemyFaction,
    idea: chapterIdea,
    sceneBackgrounds,
  };

  const updatedUsedPortraits: string[] = [
    ...originalUsedPortraits,
    ...Object.values(portraitMap).map(String),
  ];

  const musicToCopy = [
    mapAndMusic.playerPhaseMusic,
    mapAndMusic.enemyPhaseMusic,
    mapAndMusic.outroMusic,
    mapAndMusic.introMusic,
  ];

  reportProgress(6, "Chapter generation complete!");

  return { chapter: newChapter, usedPortraits: updatedUsedPortraits, musicToCopy };
}