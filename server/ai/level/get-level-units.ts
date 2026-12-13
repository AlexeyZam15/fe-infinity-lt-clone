import decideGenericUnitLevel from "@/ai/level/decide-generic-unit-level.ts";
import assembleUnitPlacement from "@/ai/level/unit-placement/assemble-unit-placement.ts";
import { isPromotedClass } from "@/ai/level/unit-placement/get-all-class-options.ts";
import getTerrainGridFromMapName from "@/ai/level/unit-placement/get-terrain-grid-from-tilemap.ts";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import shortUuid from "@/lib/short-uuid.ts";
import { allMapOptions } from "@/map-processing/all-map-options.ts";
import { UnitData } from "@/types/character/unit-data.ts";
import { FE8ClassToLTNidMap } from "@/types/fe8-class.ts";
import { Level } from "@/types/level.ts";
import decideUnitWeapons from "../../item-options/decide-unit-weapons.ts";
import { resolveKlassNid } from "@/ai/create-unit-data/resolve-klass.ts";
import { getProjectClassNids } from "@/game-engine-io/get-project-class-nids.ts";

export default async function getLevelUnits({
  chosenMapName,
  chapterIdea,
  chapterNumber,
  existingPlayerUnitDatas,
  bossUnitData,
  projectNameEndingInDotLtProj,
}: {
  chosenMapName: string;
  chapterIdea: ChapterIdea;
  chapterNumber: number;
  existingPlayerUnitDatas: UnitData[];
  bossUnitData: UnitData;
  projectNameEndingInDotLtProj?: string;
}): Promise<{ units: Level["units"]; formationRegions: Level["regions"] }> {
  const logger = getCurrentLogger();
  const start = Date.now();

  logger.debug("getLevelUnits", {
    chapterNumber,
    existingPlayerUnitDatas,
    bossUnitData,
  });

  const mapMetadata = allMapOptions.find(
    (m) => m.originalName === chosenMapName
  );
  if (!mapMetadata) {
    throw new Error(`No metadata found for map ${chosenMapName}`);
  }

  const { bossCoords, genericEnemies, playerUnitCoords, recruitableUnits } =
    await assembleUnitPlacement({
      terrainGrid: getTerrainGridFromMapName(chosenMapName),
      chapterIdea,
      mapMetadata,
      chapterNumber,
    });

  const validClassNids = projectNameEndingInDotLtProj
    ? await getProjectClassNids(projectNameEndingInDotLtProj)
    : [];

  const units: Level["units"] = [];

  // 🆕 Один nid — один юнит на карте. Раньше один и тот же персонаж мог
  // прийти трижды: из initial-ростера, из newPlayableUnits и из
  // recruitableUnits (ветка firstSeenAs === 'ally').
  const placedNids = new Set<string>();

  // 🆕 Дедуп ДО расстановки, иначе индексы координат разъезжаются.
  const nonBattleNids = new Set(
    (chapterIdea.newNonBattleCharacters ?? []).map((nc) => nc.firstName)
  );
  const playerDatas: UnitData[] = [];
  for (const ud of existingPlayerUnitDatas) {
    if (nonBattleNids.has(ud.nid)) continue;
    if (placedNids.has(ud.nid)) {
      logger.warn("[get-level-units] Duplicate player unit skipped", {
        nid: ud.nid,
        chapterNumber,
      });
      continue;
    }
    placedNids.add(ud.nid);
    playerDatas.push(ud);
  }

  playerDatas.forEach((ud, index) => {
    const coord = playerUnitCoords[index];
    if (!coord) {
      logger.warn(
        "[get-level-units] No discrete coords for player unit — leaving placement to the engine",
        { nid: ud.nid, index, available: playerUnitCoords.length }
      );
    }
    if (chapterNumber === 0) {
      logger.debug("adding player unit data with discrete coords for prologue", {
        index,
        coords: coord,
      });
    }
    units.push({
      nid: ud.nid,
      team: "player",
      ai: "None",
      roam_ai: null,
      ai_group: null,
      // В прологе юниты расставлены дискретно, иначе null — игра даст
      // расставить их в pre-battle формации.
      starting_position: coord ? [coord.x, coord.y] : null,
      starting_traveler: null,
      generic: false,
    });
  });

  // Босс
  if (placedNids.has(bossUnitData.nid)) {
    logger.error(
      "[get-level-units] Boss nid already placed as a player unit — skipping duplicate",
      { nid: bossUnitData.nid, chapterNumber }
    );
  } else {
    placedNids.add(bossUnitData.nid);
    units.push({
      nid: bossUnitData.nid,
      team: "enemy",
      ai: "Guard",
      roam_ai: null,
      ai_group: "",
      starting_position: [bossCoords.x, bossCoords.y],
      starting_traveler: null,
      generic: false,
    });
  }

  logger.info("adding recruitable units in get-level-units", { recruitableUnits });

  for (const ru of recruitableUnits) {
    if (placedNids.has(ru.nid)) {
      logger.warn("[get-level-units] Recruitable unit already on map — skipped", {
        nid: ru.nid,
        firstSeenAs: ru.firstSeenAs,
      });
      continue;
    }
    placedNids.add(ru.nid);
    units.push({
      nid: ru.nid,
      team:
        ru.firstSeenAs === "allied NPC"
          ? "other"
          : ru.firstSeenAs === "ally"
          ? "player"
          : "enemy",
      ai: ru.firstSeenAs === "ally" ? "None" : "Defend",
      roam_ai: null,
      ai_group: "",
      starting_position: [ru.coords.x, ru.coords.y],
      starting_traveler: null,
      generic: false,
    });
  }

  // Дженерики
  const genericNids = new Set<string>();
  genericEnemies.forEach((ge) => {
    if (!ge.class) {
      throw new Error(`No class found for generic enemy ${ge}`);
    }
    const level = decideGenericUnitLevel({
      chapter: chapterNumber,
      fe8Class: ge.class,
    });

    ge.startingItems = ge.startingItems ?? [];
    ge.startingItems.unshift(
      ...decideUnitWeapons({
        fe8Class: ge.class,
        level,
        isPromoted: isPromotedClass(ge.class),
        isBoss: false,
      })
    );

    let nid = shortUuid();
    while (genericNids.has(nid) || placedNids.has(nid)) nid = shortUuid();
    genericNids.add(nid);

    units.push({
      nid,
      team: "enemy",
      ai: ge.aiGroup,
      level,
      faction: chapterIdea.enemyFaction.nid,
      klass: resolveKlassNid(FE8ClassToLTNidMap[ge.class], validClassNids, {
        role: "combat",
      }),
      roam_ai: null,
      ai_group: "",
      starting_position: [ge.x, ge.y],
      starting_items: ge.startingItems,
      starting_traveler: null,
      generic: true,
    });
  });

  const formationRegions: Level["regions"] = playerUnitCoords.map(
    (pos, index) => ({
      nid: (index + 1).toString(),
      region_type: "formation",
      position: [pos.x, pos.y],
      size: [1, 1],
      sub_nid: "",
      condition: "True",
      time_left: null,
      only_once: false,
      interrupt_move: false,
    })
  );

  const duration = Date.now() - start;
  logger.info("getLevelUnits completed", {
    duration,
    unitCount: units.length,
    uniqueNonGeneric: placedNids.size,
    formationRegions: formationRegions.length,
  });

  return { units, formationRegions };
}