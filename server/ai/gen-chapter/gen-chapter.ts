import { choosePortraits } from "@/ai/choose-portraits.ts";
import createUnitDatas from "@/ai/create-unit-data/create-unit-datas.ts";
import batchGenerateNarrativeEvents from "@/ai/events/batch-generate-narrative-events.ts";
import genChapterIdea from "@/ai/gen-chapter-idea.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";
import { Chapter } from "@/types/chapter.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import buildEvents from "./build-events.ts";
import buildLevel from "./build-level.ts";
import buildNewCharacters from "./build-new-characters.ts";
import chooseMapAndMusic from "./choose-map-and-music.ts";
import {
  GenChapterParams,
  GenChapterResult,
} from "./types.ts";

/**
 * Creates the next chapter using maximally batched LLM calls.
 *
 * Main successful path uses:
 * 1. genChapterIdea
 * 2. createUnitDatas -> batchDesignUnits
 * 3. chooseMapAndMusic
 * 4. batchGenerateNarrativeEvents
 */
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
  } = params;

  const reportProgress = (step: number, message: string) => {
    if (onProgress) {
      onProgress({ step, message });
    }
    logger.info(`Chapter generation progress: ${message}`, { step });
  };

  const disallowedSongs: string[] = previousChapterMusic.slice(-3).flat();
  logger.debug("Disallowed songs from previous chapters", { disallowedSongs });

  reportProgress(0, "Drafting chapter storyline");
  const chapterIdea = await genChapterIdea({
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
  });

  reportProgress(1, "Crafting new character profiles");
  const newCharacterIdeas: CharacterIdea[] = [
    ...(initialGameIdea && chapterNumber === 0
      ? initialGameIdea.characterIdeas
      : []),
    chapterIdea.boss,
    ...(chapterIdea.newPlayableUnits ?? []),
    ...(chapterIdea.newNonBattleCharacters ?? []),
  ];

  const originalUsedPortraits = [...(usedPortraitsSoFar ?? [])];
  const portraitScratch = [...originalUsedPortraits];
  logger.debug("Used portraits so far", { originalUsedPortraits });

  const livingCandidates = [
    ...(initialGameIdea?.characterIdeas ?? []),
    ...existingCharacters
      .map((c) => c.characterIdea)
      .filter((ci) => ci.firstSeenAs !== "non-playable character"),
    ...newCharacterIdeas.filter(
      (nc) => nc.firstSeenAs !== "non-playable character"
    ),
  ];

  const dedupedLivingCandidates = livingCandidates.filter(
    (idea, index, self) =>
      index === self.findIndex((i) => i.firstName === idea.firstName)
  );

  const deadNames = new Set(
    [...allDeadCharacters, ...newlyDeadThisChapter].map((dc) => dc.name)
  );

  const allLivingPlayerCharacterIdeas = dedupedLivingCandidates.filter(
    (idea) =>
      !deadNames.has(idea.firstName) && idea.firstSeenAs !== "boss"
  );

  logger.debug("allLivingPlayerCharacterIdeas", {
    allLivingPlayerCharacterIdeas,
  });

  const allPreviousNonBattleChars = new Set<string>();
  for (const ch of existingChapters) {
    for (const nb of ch.idea.newNonBattleCharacters ?? []) {
      allPreviousNonBattleChars.add(nb.firstName);
    }
  }
  for (const nb of chapterIdea.newNonBattleCharacters ?? []) {
    allPreviousNonBattleChars.add(nb.firstName);
  }

  const recruitableIdeas = (chapterIdea.newPlayableUnits ?? []).filter((u) => {
    const cat = u.firstSeenAs;
    if (cat !== "enemy non-boss" && cat !== "allied NPC") return false;
    if (allPreviousNonBattleChars.has(u.firstName)) return false;
    return true;
  });

  const recruitedThisChapter = (chapterIdea.newPlayableUnits ?? []).filter(
    (unit) =>
      unit.firstSeenAs === "enemy non-boss" ||
      unit.firstSeenAs === "allied NPC"
  );

  const bossFightPlayerUnits = allLivingPlayerCharacterIdeas.filter(
    (idea) => idea.firstName !== chapterIdea.boss.firstName
  );

  const usedMapNames = existingChapters.map((c) => c.tilemap.nid);

  reportProgress(2, "Batching portraits, unit design, map/music, narrative");

  // allSettled вместо all: если одна ветка упала, соседние всё равно
  // дорабатывают и их LLM-вызовы успевают записаться в кэш. Иначе первый
  // reject обрывал ожидание и уже сделанная работа терялась.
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
    }),
    chooseMapAndMusic({
      chapterIdea,
      usedMapNames,
      forceSmallMap: chapterNumber === 0,
      disallowedSongIds: disallowedSongs,
    }),
    batchGenerateNarrativeEvents({
      worldSummary,
      initialGameIdea,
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
    logger.error("Batch phase failed — completed branches are cached and will be reused on retry", {
      failures: batchFailures,
    });
    throw new Error(batchFailures.join(" | "));
  }

  const fulfilled = <T>(r: PromiseSettledResult<T>): T =>
    (r as PromiseFulfilledResult<T>).value;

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
  });

  if (
    chosenMapName === "Alusq_FE8_0A009B0C_in_the_dark__by_FEU" ||
    chosenMapName === "Underground"
  ) {
    const firstLivingPlayerUnit = allLivingPlayerCharacterIdeas[0]?.firstName;
    if (firstLivingPlayerUnit) {
      introEvent._source.push(
        `give_item;${firstLivingPlayerUnit};Door_Key`
      );
      logger.info("Giving door key to first living player unit", {
        firstLivingPlayerUnit,
      });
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
      ...newCharacterDeathEvents,
      loseConditionEvent,
    ],
    newCharacters,
    tilemap,
    enemyFaction: chapterIdea.enemyFaction,
    idea: chapterIdea,
    sceneBackgrounds,
  };

  // Explicitly cast to string[] to satisfy TS strictness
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
  return {
    chapter: newChapter,
    usedPortraits: updatedUsedPortraits,
    musicToCopy,
  };
}