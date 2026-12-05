import assignDoorAndChestKeys from "@/ai/level/unit-placement/assign-door-and-chest-keys.ts";
import correctUnitPlacement from "@/ai/level/unit-placement/correct-unit-placement.ts";
import { NonGenericUnitPlacementResult } from "@/ai/level/unit-placement/gen-boss-and-player-and-recruitable-unit-coords.ts";
import genGenericUnitClassesBatch from "./gen-generic-unit-classes-batch.ts";
import { genUnitSquads } from "@/ai/level/unit-placement/gen-unit-squads.ts";
import getEnemyComposition from "@/ai/level/unit-placement/get-enemy-composition.ts";
import getGenericEnemyCountNumberRange from "@/ai/level/unit-placement/get-generic-enemy-number-range.ts";
import getTerrainGridFromMapName from "@/ai/level/unit-placement/get-terrain-grid-from-tilemap.ts";
import { getTerrainGridSize } from "@/ai/level/unit-placement/get-terrain-grid-size.ts";
import { testPrologueChapter } from "@/ai/test-data/prologueTestData.ts";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { EnemyGenericUnit, EnemyGenericUnitWithStartingItems } from "@/ai/types/unit-placement.ts";
import { allMapOptions } from "@/map-processing/all-map-options.ts";
import { MapMetadata } from "@/types/maps/map-metadata.ts";
import { TerrainGrid } from "@/types/maps/terrain-grid.ts";

export default async function getGenericEnemies({
  terrainGrid,
  chapterIdea,
  mapMetadata,
  chapterNumber,
  nonGenericUnitPlacementResult,
}: {
  terrainGrid: TerrainGrid;
  chapterIdea: ChapterIdea;
  mapMetadata: MapMetadata;
  chapterNumber: number;
  nonGenericUnitPlacementResult: NonGenericUnitPlacementResult;
}): Promise<EnemyGenericUnitWithStartingItems[]> {
  const enemyComposition = getEnemyComposition(chapterNumber);
  const enemyCountRange = getGenericEnemyCountNumberRange({
    mapSize: getTerrainGridSize(terrainGrid),
    chapter: chapterNumber,
  });
  const unitSquadsByRegion = await genUnitSquads({
    terrainGrid,
    chapterIdea,
    mapMetadata,
    enemyComposition,
    enemyCountRange,
    mapName: mapMetadata.originalName,
    nonGenericUnitPlacementResult,
  });

  // === BATCH OPTIMIZATION ===
  // Собираем всех юнитов с уникальными ID для batch-запроса к LLM
  const allUnits = unitSquadsByRegion.flatMap((regionSquadInfo, regionIdx) =>
    regionSquadInfo.placement.map((p, unitIdx) => ({
      id: `region-${regionIdx}-unit-${unitIdx}`,
      unitType: p.unitType,
      x: p.x,
      y: p.y,
    }))
  );

  // ОДИН LLM запрос вместо N отдельных
  const forceUnpromoted = enemyComposition.unpromoted === 100;
  const batchResults = await genGenericUnitClassesBatch(
    allUnits.map((u) => ({
      id: u.id,
      description: u.unitType,
      forceUnpromoted,
    }))
  );

  // Восстанавливаем EnemyGenericUnit[] из batch-результатов
  const enemyGenericUnitPlacement: EnemyGenericUnit[] = batchResults.map(
    (result) => {
      const unit = allUnits.find((u) => u.id === result.id)!;
      return {
        x: unit.x,
        y: unit.y,
        aiGroup: result.aiGroup,
        class: result.class,
      };
    }
  );
  // === END BATCH OPTIMIZATION ===

  const correctedUnits = correctUnitPlacement({
    terrainGrid,
    units: enemyGenericUnitPlacement,
  });

  const finalUnits = assignDoorAndChestKeys({ enemies: correctedUnits, originalMapName: mapMetadata.originalName });
  return finalUnits;
}

if (import.meta.main) {
  const res = await getGenericEnemies({
    terrainGrid: getTerrainGridFromMapName("Alusq_FE8_0A009B0C_in_the_dark__by_FEU"),
    chapterIdea: testPrologueChapter.idea,
    chapterNumber: 0,
    mapMetadata: allMapOptions.find(
      (map) => map.originalName === "Alusq_FE8_0A009B0C_in_the_dark__by_FEU"
    ) as MapMetadata,
    nonGenericUnitPlacementResult: {
      boss: { region: "Eastern Ruins", coords: { x: 12, y: 0 } },
      playerUnits: { regions: ["Western Lakeside Village"] },
      recruitableUnits: [
        {
          nid: "Evelyn",
          firstSeenAs: "allied NPC",
          region: "Central Crossroads",
          coords: { x: 6, y: 4 }
        }
      ]
    }
  });
  console.log(res);
}