import convertAIEventToEvent from "@/ai/events/convert-ai-event-to-event.ts";
import chooseBackground from "@/ai/events/choose-background.ts";
import { AIEvent } from "@/ai/types/ai-event.ts";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { Character } from "@/types/character/character.ts";
import { Event } from "@/types/events/event.ts";
import { LevelRegion } from "@/types/level.ts";
import cleanGameText from "@/lib/formatting/clean-game-text.ts";

export interface BuildEventsParams {
  chapterIdea: ChapterIdea;
  chapterNumber: number;
  newCharacters: Character[];
  introAIEvent: AIEvent;
  outroAIEvent: AIEvent;
  introMusic: string;
  outroMusic: string;
  interactableRegions: LevelRegion[];
  talkSetupCommands: string[];
}

export interface BuildEventsResult {
  introEvent: Event;
  outroEvent: Event;
  defeatBossEvent: Event;
  loseConditionEvent: Event;
  newCharacterDeathEvents: Event[];
  sceneBackgrounds: [string, string];
}

/**
 * Assembles all chapter events from already generated intro/outro AI events.
 * This function no longer makes LLM calls.
 */
export default async function buildEvents(
  params: BuildEventsParams
): Promise<BuildEventsResult> {
  const {
    chapterIdea,
    chapterNumber,
    newCharacters,
    introAIEvent,
    outroAIEvent,
    introMusic,
    outroMusic,
    interactableRegions,
    talkSetupCommands,
  } = params;

  const [introBackgroundChoice, outroBackgroundChoice] = await Promise.all([
    chooseBackground(chapterIdea.intro),
    chooseBackground(chapterIdea.outro),
  ]);

  const introEvent = convertAIEventToEvent({
    aiEvent: introAIEvent,
    backgroundChoice: introBackgroundChoice.fileName,
    musicChoice: introMusic,
    chapterNumber,
    showChapterTitle: true,
  });

  const outroEvent = convertAIEventToEvent({
    aiEvent: outroAIEvent,
    backgroundChoice: outroBackgroundChoice.fileName,
    musicChoice: outroMusic,
    chapterNumber,
    showChapterTitle: false,
  });

  const bossNid = chapterIdea.boss.firstName;

  const defeatBossEvent: Event = {
    name: "Defeat Boss",
    trigger: "combat_end",
    level_nid: chapterNumber.toString(),
    condition: `game.check_dead("${bossNid}")`,
    commands: [],
    only_once: false,
    priority: 20,
    _source: ["win_game"],
  };

  const loseConditionEvent: Event = {
    name: "Lose Game",
    trigger: "combat_end",
    level_nid: chapterNumber.toString(),
    condition: "len(game.get_player_units()) == 0",
    commands: [],
    only_once: false,
    priority: 20,
    _source: ["lose_game"],
  };

  const newCharacterDeathEvents: Event[] = newCharacters.map((ch) => ({
    name: `Death${ch.unitData.nid}`,
    trigger: "unit_death",
    level_nid: null,
    condition: `unit.nid == '${ch.unitData.nid}'`,
    commands: [],
    only_once: false,
    priority: 20,
    _source: [
      `add_portrait;${ch.unitData.nid};FarRight`,
      `speak;${ch.unitData.nid};${cleanGameText(ch.characterIdea.deathQuote)}`,
      `expression;${ch.unitData.nid};CloseEyes`,
      `remove_portrait;${ch.unitData.nid}`,
    ],
  }));

  for (const region of interactableRegions) {
    if (region.region_type === "house" || region.region_type === "village") {
      introEvent._source.push(`level_var;${region.nid}_visited;False`);
      introEvent._source.push(`level_var;${region.nid}_destroyed;False`);
    }
  }

  introEvent._source.push("arrange_formation");

  if (chapterNumber > 0) {
    introEvent._source.push("prep;true");
  }

  if (chapterNumber === 0) {
    introEvent._source.push("game_var;_convoy;True");
    introEvent._source.push("add_market_item;Iron_Sword");
    introEvent._source.push("add_market_item;Iron_Axe");
    introEvent._source.push("add_market_item;Iron_Lance");
    introEvent._source.push("add_market_item;Iron_Bow");
    introEvent._source.push("add_market_item;Fire");
    introEvent._source.push("add_market_item;Lightning");
    introEvent._source.push("add_market_item;Flux");
    introEvent._source.push("add_market_item;Vulnerary");
    introEvent._source.push("add_market_item;Chest_Key");
    introEvent._source.push("add_market_item;Door_Key");
    introEvent._source.push("give_money;1000;no_banner");
  }

  if (talkSetupCommands.length > 0) {
    const arrFormIndex = introEvent._source.findIndex((line) =>
      line.startsWith("arrange_formation")
    );

    const insertionIndex =
      arrFormIndex >= 0 ? arrFormIndex : introEvent._source.length;

    introEvent._source.splice(insertionIndex, 0, ...talkSetupCommands);
  }

  return {
    introEvent,
    outroEvent,
    defeatBossEvent,
    loseConditionEvent,
    newCharacterDeathEvents,
    sceneBackgrounds: [
      introBackgroundChoice.fileName,
      outroBackgroundChoice.fileName,
    ],
  };
}