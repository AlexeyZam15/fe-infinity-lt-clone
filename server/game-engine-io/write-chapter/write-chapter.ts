import appendTilemap from "@/game-engine-io/write-chapter/append-tilemap.ts";
import appendTilesetData from "@/game-engine-io/write-chapter/append-tileset-data.ts";
import { Chapter } from "@/types/chapter.ts";
import { appendEvents } from "@/game-engine-io/write-chapter/append-events.ts";
import { appendLevel } from "@/game-engine-io/write-chapter/append-level.ts";
import { appendParty } from "@/game-engine-io/write-chapter/append-party.ts";
import writeCharacters from "@/game-engine-io/write-character/write-characters.ts";
import { copyMusicAndUpdateJson } from "@/game-engine-io/write-chapter/copy-music.ts";
import { copyBackgroundsAndUpdateJson } from "@/game-engine-io/write-chapter/copy-backgrounds.ts";
import appendFaction from "@/game-engine-io/write-chapter/append-faction.ts";
import repairProject from "@/game-engine-io/repair-project.ts";
import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { Level } from "@/types/level.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

/**
 * 🆕 Финальная проверка целостности уровня: party / roam_unit / objective
 * должны совпадать с тем, что решила генерация. Страховка от любых
 * посторонних перезаписей levels.json (в т.ч. дефолтов редактора).
 */
async function assertLevelIntegrity(
  projectNameEndingInDotLtProj: string,
  chapter: Chapter
): Promise<void> {
  const logger = getCurrentLogger();
  const filePath = getPathWithinLtMaker(
    `${projectNameEndingInDotLtProj}/game_data/levels.json`
  );

  try {
    const levels = JSON.parse(await Deno.readTextFile(filePath)) as Level[];
    if (!Array.isArray(levels)) return;

    const idx = levels.findIndex((l) => l.nid === chapter.level.nid);
    if (idx < 0) {
      logger.error("[write-chapter] Written level is missing from levels.json", {
        nid: chapter.level.nid,
      });
      return;
    }

    const written = levels[idx];
    const expected = chapter.level;
    const fixes: string[] = [];

    if (expected.party && written.party !== expected.party) {
      fixes.push(`party: ${written.party} -> ${expected.party}`);
      written.party = expected.party;
    }
    if (expected.roam_unit && written.roam_unit !== expected.roam_unit) {
      fixes.push(`roam_unit: ${written.roam_unit} -> ${expected.roam_unit}`);
      written.roam_unit = expected.roam_unit;
    }
    if (
      expected.objective?.win &&
      written.objective?.win !== expected.objective.win
    ) {
      fixes.push(`objective.win: ${written.objective?.win} -> ${expected.objective.win}`);
      written.objective = expected.objective;
    }

    if (fixes.length > 0) {
      await Deno.writeTextFile(filePath, JSON.stringify(levels, null, 2));
      logger.warn("[write-chapter] Restored level integrity", {
        nid: expected.nid,
        fixes,
      });
    }
  } catch (err) {
    logger.warn("[write-chapter] Level integrity check failed (non-fatal)", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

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

  // 🆕 Партия протагониста ДО уровня: level.party должен на что-то ссылаться,
  // иначе редактор/движок подставляют дефолтную Eirika.
  if (chapter.level.party) {
    await appendParty({
      projectNameEndingInDotLtProj,
      partyNid: chapter.level.party,
      partyName: `${chapter.level.party}'s Army`,
      leaderNid: chapter.level.roam_unit ?? chapter.level.party,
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

  // 🆕 После всех манипуляций — сверяем ключевые поля уровня с каноном главы.
  await assertLevelIntegrity(projectNameEndingInDotLtProj, chapter);
}