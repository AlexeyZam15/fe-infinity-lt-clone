import assembleLevel from "@/ai/level/assemble-level.ts";
import getLevelUnits from "@/ai/level/get-level-units.ts";
import getArmoryAndVendorEventsAndRegions from "@/map-region-processing/get-armory-and-vendor-events-and-regions.ts";
import getBreakableWallEventsAndUnits from "@/map-region-processing/get-breakable-wall-events.ts";
import getChestEventsAndRegions from "@/map-region-processing/get-chest-events-and-regions.ts";
import getDoorEventsAndRegions from "@/map-region-processing/get-door-events-and-regions.ts";
import getHouseAndVillageEventsAndRegions from "@/map-region-processing/get-house-and-village-events-and-regions.ts";
import getSnagEventsAndUnits from "@/map-region-processing/get-snag-events-and-units.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";
import { Character } from "@/types/character/character.ts";
import { Event } from "@/types/events/event.ts";
import { Level, LevelRegion } from "@/types/level.ts";
import { Tilemap } from "@/types/maps/tilemap.ts";
import { UnitData } from "@/types/character/unit-data.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

export interface BuildLevelParams {
  chapterIdea: ChapterIdea;
  chapterNumber: number;
  chosenMapName: string;
  newCharacterUnitDatas: UnitData[];
  existingCharacters: Character[];
  newCharacterIdeas: CharacterIdea[];
  allLivingPlayerCharacterIdeas: CharacterIdea[];
  playerPhaseMusic: string;
  enemyPhaseMusic: string;
  projectNameEndingInDotLtProj?: string;
}

export interface BuildLevelResult {
  level: Level;
  tilemap: Tilemap;
  chosenMapName: string;
  interactableRegions: LevelRegion[];
  interactableEvents: Event[];
  houseRegions: LevelRegion[];
}

/**
 * Builds the chapter level from an already chosen map and already chosen battle music.
 */
export default async function buildLevel(
  params: BuildLevelParams
): Promise<BuildLevelResult> {
  const logger = getCurrentLogger();
  const {
    chapterIdea,
    chapterNumber,
    chosenMapName,
    newCharacterUnitDatas,
    existingCharacters,
    newCharacterIdeas,
    allLivingPlayerCharacterIdeas,
    playerPhaseMusic,
    enemyPhaseMusic,
    projectNameEndingInDotLtProj,
  } = params;

  // ============================================================
  // 🆕 В ОТРЯД — ТОЛЬКО 'ally'.
  // Раньше фильтр шёл по всем живым не-боссам, поэтому в отряд утекали
  // 'enemy non-boss' (враждебный громила) и 'non-playable character'
  // (регистратор с HP 1 / MOV 0 / без оружия) — они становились синими
  // юнитами игрока начиная с главы 1.
  // ============================================================
  const partyIdeas = allLivingPlayerCharacterIdeas.filter(
    (idea) => idea.firstSeenAs === "ally"
  );
  const partyNames = new Set(partyIdeas.map((idea) => idea.firstName));

  const existingPlayerUnitDatas = existingCharacters
    .map((c) => c.unitData)
    .filter((c) => partyNames.has(c.nid))
    .filter((c) => newCharacterIdeas.every((n) => n.firstName !== c.nid));

  const excludedFromParty = existingCharacters
    .map((c) => c.unitData.nid)
    .filter((nid) => !partyNames.has(nid));
  if (excludedFromParty.length > 0) {
    logger.info("[build-level] Non-party characters kept out of the player squad", {
      chapterNumber,
      excluded: excludedFromParty,
      party: [...partyNames],
    });
  }

  if (chapterNumber === 0) {
    existingPlayerUnitDatas.push(
      ...newCharacterUnitDatas.filter(
        (c) =>
          newCharacterIdeas.find((idea) => idea.firstName === c.nid)
            ?.firstSeenAs === "ally"
      )
    );
  }

  const bossUnitData = newCharacterUnitDatas.find(
    (c) => c.nid === chapterIdea.boss.firstName
  );
  if (!bossUnitData) {
    throw new Error(`No unit data found for boss ${chapterIdea.boss.firstName}`);
  }

  const { units: levelUnits, formationRegions } = await getLevelUnits({
    chosenMapName,
    chapterIdea,
    chapterNumber,
    existingPlayerUnitDatas,
    bossUnitData,
    projectNameEndingInDotLtProj,
  });

  const chestEventsAndRegions = getChestEventsAndRegions({
    mapName: chosenMapName,
    chapterNumber,
  });

  const doorEventsAndRegions = getDoorEventsAndRegions({
    mapName: chosenMapName,
    chapterNumber,
  });

  const breakableWallEventsAndUnits = getBreakableWallEventsAndUnits({
    mapName: chosenMapName,
    chapterNumber,
  });

  const snagEventsAndUnits = getSnagEventsAndUnits({
    mapName: chosenMapName,
    chapterNumber,
  });

  const houseAndVillageEventsAndRegions =
    await getHouseAndVillageEventsAndRegions({
      mapName: chosenMapName,
      chapterNumber,
      chapterIdea,
    });

  const armoryAndVendorEventsAndRegions = getArmoryAndVendorEventsAndRegions({
    mapName: chosenMapName,
    chapterNumber,
  });

  const interactableRegions: LevelRegion[] = [
    ...chestEventsAndRegions.map(({ region }) => region),
    ...doorEventsAndRegions.map(({ region }) => region),
    ...houseAndVillageEventsAndRegions.map(({ region }) => region),
    ...armoryAndVendorEventsAndRegions.map(({ region }) => region),
  ];

  const interactableEvents: Event[] = [
    ...chestEventsAndRegions.map(({ event }) => event),
    ...doorEventsAndRegions.map(({ event }) => event),
    ...houseAndVillageEventsAndRegions.map(({ event }) => event),
    ...breakableWallEventsAndUnits.map(({ events }) => events).flat(),
    ...snagEventsAndUnits.map(({ event }) => event),
    ...armoryAndVendorEventsAndRegions.map(({ event }) => event),
  ];

  const wallUnits = breakableWallEventsAndUnits.flatMap(({ units }) => units);
  const snagUnits = snagEventsAndUnits.map(({ unit }) => unit);

  // ============================================================
  // ОПРЕДЕЛЯЕМ ПРОТАГОНИСТА
  // ============================================================
  // Приоритет:
  // 1. Первый "ally" среди всех живых player-персонажей
  // 2. Первый "ally" среди новых персонажей этой главы
  // 3. Первый персонаж вообще (крайний fallback)
  // 4. "Eirika" (если вообще ничего нет)
  const protagonistIdea =
    allLivingPlayerCharacterIdeas.find((c) => c.firstSeenAs === "ally") ??
    newCharacterIdeas.find((c) => c.firstSeenAs === "ally") ??
    allLivingPlayerCharacterIdeas[0] ??
    newCharacterIdeas[0];

  const protagonistNid = protagonistIdea?.firstName ?? "Eirika";

  logger.debug("Determined protagonist for level", {
    protagonistNid,
    chapterNumber,
    source: protagonistIdea
      ? protagonistIdea === allLivingPlayerCharacterIdeas[0]
        ? "allLivingPlayerCharacterIdeas"
        : "newCharacterIdeas"
      : "fallback",
  });

  const level = assembleLevel({
    chapterIdea,
    chapterNumber,
    chosenMapName,
    units: [...levelUnits, ...wallUnits, ...snagUnits],
    playerPhaseMusic,
    enemyPhaseMusic,
    regions: [...interactableRegions, ...formationRegions],
    protagonistNid,
  });

  const tilemapRaw = Deno.readTextFileSync(
    getPathWithinServer(`assets/maps/${level.tilemap}.json`)
  );
  const tilemap: Tilemap = JSON.parse(tilemapRaw);

  const houseRegions: LevelRegion[] = houseAndVillageEventsAndRegions.map(
    ({ region }) => region
  );

  logger.debug("buildLevel completed from prechosen map", {
    chosenMapName,
    unitCount: level.units.length,
    regionCount: level.regions.length,
    protagonistNid: level.party,
  });

  return {
    level,
    tilemap,
    chosenMapName,
    interactableRegions,
    interactableEvents,
    houseRegions,
  };
}