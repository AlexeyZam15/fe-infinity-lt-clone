import appendTilemap from "@/game-engine-io/write-chapter/append-tilemap.ts";
import appendTilesetData from "@/game-engine-io/write-chapter/append-tileset-data.ts";
import { Chapter } from "@/types/chapter.ts";
import { appendEvents } from "@/game-engine-io/write-chapter/append-events.ts";
import { appendLevel } from "@/game-engine-io/write-chapter/append-level.ts";
import writeCharacters from "@/game-engine-io/write-character/write-characters.ts";
import { copyMusicAndUpdateJson } from "@/game-engine-io/write-chapter/copy-music.ts";
import { copyBackgroundsAndUpdateJson } from "@/game-engine-io/write-chapter/copy-backgrounds.ts";
import appendFaction from "@/game-engine-io/write-chapter/append-faction.ts";
import repairProject from "@/game-engine-io/repair-project.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

export default async function writeChapter({
  projectNameEndingInDotLtProj,
  chapter,
  music,
  targetLanguage,
}: {
  projectNameEndingInDotLtProj: string;
  chapter: Chapter;
  music: string[];
  targetLanguage?: string;
}): Promise<void> {
  const logger = getCurrentLogger();

  // If chapter.enemyFaction is defined, append it to factions.json
  if (chapter.enemyFaction) {
    await appendFaction({
      projectNameEndingInDotLtProj,
      faction: chapter.enemyFaction,
    });
  }

  await appendLevel({
    projectNameEndingInDotLtProj,
    newLevel: chapter.level,
  });

  await appendEvents({
    projectNameEndingInDotLtProj,
    newEvents: chapter.events,
    targetLanguage,
  });

  await appendTilemap({
    projectNameEndingInDotLtProj,
    chapterNumber: chapter.number,
    tilemap: chapter.tilemap,
  });

  await appendTilesetData({
    projectNameEndingInDotLtProj,
    mapNid: chapter.tilemap.nid,
  });

  await writeCharacters({
    characters: chapter.newCharacters,
    projectNameEndingInDotLtProj,
  });

  await copyMusicAndUpdateJson({ projectNameEndingInDotLtProj, music });

  // Copy any scene backgrounds and update panoramas.json
  if (chapter.sceneBackgrounds && chapter.sceneBackgrounds.length > 0) {
    await copyBackgroundsAndUpdateJson({
      projectNameEndingInDotLtProj,
      backgrounds: chapter.sceneBackgrounds,
    });
  }

  // AUTOMATIC REPAIR:
  // Run the repair tool immediately after writing the chapter.
  // This fixes any NID case mismatches and missing image paths automatically,
  // ensuring the game engine won't crash when loading the new chapter.
  try {
    logger.info("Running automatic repair after chapter write...");
    const report = await repairProject(projectNameEndingInDotLtProj);
    if (report.success) {
      logger.info(`Auto-repair completed: ${report.message}`);
      if (report.fixedItems.length > 0) {
        logger.info(`Auto-repair fixed items: ${report.fixedItems.join(", ")}`);
      }
      if (report.errors.length > 0) {
        logger.warn(`Auto-repair warnings: ${report.errors.join(", ")}`);
      }
    } else {
      logger.error(`Auto-repair failed: ${report.message}`);
      logger.error(`Auto-repair errors: ${report.errors.join(", ")}`);
    }
  } catch (repairError) {
    logger.error("Auto-repair threw an unexpected exception:", { error: repairError });
  }
}