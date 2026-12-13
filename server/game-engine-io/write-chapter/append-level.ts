import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { Level } from "@/types/level.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

/**
 * Записывает уровень главы в levels.json.
 *
 * 🆕 Исправлено три вещи:
 *  1. Дефолты больше не подставляют "Eirika" в party/roam_unit, если
 *     newLevel принёс своего протагониста.
 *  2. При отсутствии файла раньше функция возвращалась, записав только
 *     пустой дефолт — настоящий уровень терялся. Теперь всегда пишется
 *     реальный уровень.
 *  3. Повторный append того же nid раньше молча выходил — теперь upsert
 *     (идемпотентная перезапись), это нужно для regenerate.
 *
 * readOrCreateJSON здесь не используется: его fallback-ветка получает имя
 * проекта вместо пути и падает на mkdir("").
 */
export async function appendLevel({
  projectNameEndingInDotLtProj,
  newLevel,
}: {
  projectNameEndingInDotLtProj: string;
  newLevel: Partial<Level>;
}): Promise<void> {
  const logger = getCurrentLogger();
  const filePath = getPathWithinLtMaker(
    `${projectNameEndingInDotLtProj}/game_data/levels.json`
  );

  if (!newLevel.nid || !newLevel.name) {
    throw new Error("New level requires nid and name");
  }

  const defaultLevel: Level = {
    nid: newLevel.nid,
    name: newLevel.name,
    tilemap: newLevel.tilemap ?? "Prologue",
    bg_tilemap: null,
    party: newLevel.party ?? newLevel.roam_unit ?? "Eirika",
    music: {
      player_phase: "Distant Roads",
      enemy_phase: "Shadow of the Enemy",
      other_phase: null,
      enemy2_phase: null,
      player_battle: "Attack",
      enemy_battle: "Defense",
      other_battle: null,
      enemy2_battle: null,
    },
    objective: {
      simple: "Defeat boss",
      win: "Defeat boss",
      loss: "Party dies",
    },
    roam: false,
    roam_unit: newLevel.roam_unit ?? newLevel.party ?? "Eirika",
    go_to_overworld: false,
    should_record: true,
    tags: [],
    units: [],
    regions: [],
    unit_groups: [],
    ai_groups: [],
  };

  let levels: Level[] = [];
  try {
    const raw = await Deno.readTextFile(filePath);
    const parsed = JSON.parse(raw);
    levels = Array.isArray(parsed) ? (parsed as Level[]) : [];
  } catch (err) {
    if (!(err instanceof Deno.errors.NotFound)) {
      throw err;
    }
    logger.info("[append-level] levels.json not found — creating it", {
      project: projectNameEndingInDotLtProj,
    });
  }

  const merged: Level = { ...defaultLevel, ...newLevel } as Level;

  const existingIndex = levels.findIndex((level) => level.nid === merged.nid);
  if (existingIndex >= 0) {
    logger.info(
      `[append-level] Level ${merged.nid} already exists — overwriting (upsert)`
    );
    levels[existingIndex] = merged;
  } else {
    levels.push(merged);
  }

  const dir = filePath.substring(
    0,
    Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"))
  );
  if (dir) await Deno.mkdir(dir, { recursive: true });
  await Deno.writeTextFile(filePath, JSON.stringify(levels, null, 2));

  logger.info("[append-level] Level written", {
    nid: merged.nid,
    party: merged.party,
    objective: merged.objective?.win,
    units: merged.units?.length ?? 0,
  });
}

if (import.meta.main) {
  appendLevel({
    projectNameEndingInDotLtProj: "_test.ltproj",
    newLevel: {
      nid: "test-level",
      name: "Test Level",
    },
  }).then(() => {
    console.log("Appended level successfully.");
  });
}