import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { Level, LevelRegion, Objective, Unit } from "@/types/level.ts";

/**
 * 🆕 Objective строится из victoryCondition концепта, а не всегда
 * "Defeat boss". Строки "Defeat boss" / "Defeat all enemies" / "Survive" /
 * "Party dies" взяты дословно из ENGINE_UI_STRINGS — они переводимы.
 *
 * seize_tile / reach_tile пока не поддержаны (нет региона-цели в пайплайне):
 * деградируем до rout, чтобы глава оставалась проходимой.
 */
function buildObjective(
  chapterIdea: ChapterIdea,
  protagonistNid: string
): Objective {
  const loss = "Party dies";
  const turns = Math.max(1, chapterIdea.surviveTurns ?? 5);

  switch (chapterIdea.victoryCondition) {
    case "rout_all_enemies":
      return {
        simple: "Defeat all enemies",
        win: "Defeat all enemies",
        loss,
      };
    case "survive_turns":
      return {
        simple: "Survive",
        win: `Survive ${turns} turns`,
        loss,
      };
    case "protect_unit":
      return {
        simple: "Defeat all enemies",
        win: `Defeat all enemies (protect ${protagonistNid})`,
        loss: `${protagonistNid} dies`,
      };
    case "seize_tile":
    case "reach_tile":
      return {
        simple: "Defeat all enemies",
        win: "Defeat all enemies",
        loss,
      };
    case "defeat_boss":
    default:
      return {
        simple: "Defeat boss",
        win: "Defeat boss",
        loss,
      };
  }
}

export default function assembleLevel({
  chapterIdea,
  chapterNumber,
  chosenMapName,
  units,
  playerPhaseMusic,
  enemyPhaseMusic,
  regions,
  protagonistNid,
}: {
  chapterIdea: ChapterIdea;
  chapterNumber: number;
  chosenMapName: string;
  units: Unit[];
  playerPhaseMusic: string;
  enemyPhaseMusic: string;
  regions: LevelRegion[];
  protagonistNid: string;
}): Level {
  return {
    nid: chapterNumber.toString(),
    name:
      chapterNumber === 0
        ? `Prologue: ${chapterIdea.title}`
        : `Ch. ${chapterNumber}: ${chapterIdea.title}`,
    tilemap: chosenMapName,
    bg_tilemap: null,
    party: protagonistNid,
    music: {
      player_phase: playerPhaseMusic,
      enemy_phase: enemyPhaseMusic,
      other_phase: null,
      enemy2_phase: null,
      player_battle: null,
      enemy_battle: null,
      other_battle: null,
      enemy2_battle: null,
    },
    objective: buildObjective(chapterIdea, protagonistNid),
    roam: false,
    roam_unit: protagonistNid,
    go_to_overworld: false,
    should_record: true,
    units,
    regions,
    unit_groups: [],
    ai_groups: [],
  };
}