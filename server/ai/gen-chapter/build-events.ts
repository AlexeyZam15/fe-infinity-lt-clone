import convertAIEventToEvent from "@/ai/events/convert-ai-event-to-event.ts";
import chooseBackground from "@/ai/events/choose-background.ts";
import assembleBattleBeatEvents, {
  BeatConversation,
} from "@/ai/events/assemble-battle-beat-events.ts";
import { AIEvent } from "@/ai/types/ai-event.ts";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { Character } from "@/types/character/character.ts";
import { Event } from "@/types/events/event.ts";
import { LevelRegion } from "@/types/level.ts";
import cleanGameText from "@/lib/formatting/clean-game-text.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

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
  protagonistNid?: string;
  battleBeatConversations?: Record<string, BeatConversation>;
}

export interface BuildEventsResult {
  introEvent: Event;
  outroEvent: Event;
  defeatBossEvent: Event;
  loseConditionEvent: Event;
  newCharacterDeathEvents: Event[];
  battleBeatEvents: Event[];
  sceneBackgrounds: [string, string];
}

const BASIC_WEAPON_BY_TYPE: Record<string, string> = {
  Axe: "Iron_Axe",
  Sword: "Iron_Sword",
  Lance: "Iron_Lance",
  Bow: "Iron_Bow",
  Anima: "Fire",
  Light: "Lightning",
  Dark: "Flux",
  Staff: "Heal",
};

const WEAPON_NIDS = new Set([
  "Iron_Sword","Slim_Sword","Steel_Sword","Silver_Sword","Brave_Sword","Iron_Blade",
  "Steel_Blade","Silver_Blade","Killing_Edge","Wo_Dao","Shamshir","Light_Brand",
  "Rune_Sword","Wind_Sword","Durandal","Audhulma","Sol_Katti","Mani_Katti","Rapier",
  "Lancereaver","Zanbato","Wyrmslayer",
  "Iron_Lance","Slim_Lance","Steel_Lance","Silver_Lance","Brave_Lance","Killer_Lance",
  "Horseslayer","Heavy_Spear","Javelin","Short_Spear","Spear","Toxin_Lance","Vidofnir","Siegmund",
  "Iron_Axe","Steel_Axe","Silver_Axe","Brave_Axe","Hand_Axe","Tomahawk","Hatchet",
  "Killer_Axe","Hammer","Halberd","Devil_Axe","Swordreaver","Garm","Armads",
  "Iron_Bow","Steel_Bow","Silver_Bow","Brave_Bow","Killer_Bow","Short_Bow","Longbow",
  "Poison_Bow","Nidhogg",
  "Fire","Thunder","Elfire","Bolting","Fimbulvetr","Excalibur","Forblaze",
  "Lightning","Shine","Divine","Purge","Aura","Luce","Ivaldi",
  "Flux","Luna","Nosferatu","Eclipse","Fenrir","Gleipnir","Naglfar",
  "Heal","Mend","Recover","Physic","Fortify","Restore","Silence","Sleep","Berserk",
  "Hammerne","Unlock","Barrier","Torch","Latona",
]);

function hasUsableWeapon(character: Character): boolean {
  return (character.unitData.starting_items ?? []).some(([nid]) => WEAPON_NIDS.has(nid));
}

function basicWeaponFor(character: Character): string | undefined {
  const wexp = character.unitData.wexp_gain ?? {};
  let best: { type: string; exp: number } | null = null;
  for (const [type, tuple] of Object.entries(wexp)) {
    if (type === "Default") continue;
    const usable = Array.isArray(tuple) && tuple[0];
    const exp = Array.isArray(tuple) ? Number(tuple[1]) || 0 : 0;
    if (!usable || !BASIC_WEAPON_BY_TYPE[type]) continue;
    if (!best || exp > best.exp) best = { type, exp };
  }
  return best ? BASIC_WEAPON_BY_TYPE[best.type] : undefined;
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
    protagonistNid,
    battleBeatConversations,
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
  const levelNid = chapterNumber.toString();

  // УСЛОВИЕ ПОБЕДЫ ИЗ КОНЦЕПТА
  const victoryCondition = chapterIdea.victoryCondition ?? "defeat_boss";
  const surviveTurns = Math.max(1, chapterIdea.surviveTurns ?? 5);
  const protectedNid =
    protagonistNid ??
    newCharacters.find((c) => c.characterIdea.firstSeenAs === "ally")?.unitData.nid;

  let winEvent: Event;
  switch (victoryCondition) {
    case "rout_all_enemies":
    case "protect_unit":
    case "seize_tile":
    case "reach_tile":
      winEvent = {
        name: "Defeat All Enemies",
        trigger: "combat_end",
        level_nid: levelNid,
        condition: "len(game.get_enemy_units()) == 0",
        commands: [],
        only_once: false,
        priority: 20,
        _source: ["win_game"],
      };
      break;
    case "survive_turns":
      winEvent = {
        name: "Survive Turns",
        trigger: "turn_change",
        level_nid: levelNid,
        condition: `game.turncount >= ${surviveTurns}`,
        commands: [],
        only_once: false,
        priority: 20,
        _source: ["win_game"],
      };
      break;
    case "defeat_boss":
    default:
      winEvent = {
        name: "Defeat Boss",
        trigger: "combat_end",
        level_nid: levelNid,
        condition: `game.check_dead("${bossNid}")`,
        commands: [],
        only_once: false,
        priority: 20,
        _source: ["win_game"],
      };
      break;
  }

  if (victoryCondition === "seize_tile" || victoryCondition === "reach_tile") {
    try {
      getCurrentLogger()?.warn(
        "[build-events] victoryCondition requires a target region — falling back to rout",
        { victoryCondition, chapterNumber }
      );
    } catch { /* noop */ }
  }

  const loseCondition =
    victoryCondition === "protect_unit" && protectedNid
      ? `len(game.get_player_units()) == 0 or (game.get_unit("${protectedNid}") and game.check_dead("${protectedNid}"))`
      : "len(game.get_player_units()) == 0";

  const loseConditionEvent: Event = {
    name: "Lose Game",
    trigger: "combat_end",
    level_nid: levelNid,
    condition: loseCondition,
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

  // ЭКОНОМИКА ГЛАВЫ ПОД КОНЦЕПТ
  if (chapterNumber === 0) {
    const eco = chapterIdea.economyPolicy;
    const wantConvoy = eco?.convoy !== false;
    const wantMarket =
      eco?.openMarket !== false &&
      eco?.currency !== "none" &&
      eco?.currency !== "teeth";
    const money =
      typeof eco?.grantMoney === "number"
        ? eco.grantMoney
        : eco?.currency === "teeth" || eco?.currency === "none"
        ? 0
        : 1000;

    if (wantConvoy) introEvent._source.push("game_var;_convoy;True");
    if (wantMarket) {
      for (const item of [
        "Iron_Sword","Iron_Axe","Iron_Lance","Iron_Bow","Fire",
        "Lightning","Flux","Vulnerary","Chest_Key","Door_Key",
      ]) {
        introEvent._source.push(`add_market_item;${item}`);
      }
    }
    if (money > 0) introEvent._source.push(`give_money;${money};no_banner`);

    if (!wantConvoy || !wantMarket || money !== 1000) {
      try {
        getCurrentLogger()?.info(
          "[build-events] Prologue economy adapted to concept policy",
          { wantConvoy, wantMarket, money, currency: eco?.currency ?? "gold" }
        );
      } catch { /* noop */ }
    }
  }

  if (talkSetupCommands.length > 0) {
    const arrFormIndex = introEvent._source.findIndex((line) =>
      line.startsWith("arrange_formation")
    );
    const insertionIndex = arrFormIndex >= 0 ? arrFormIndex : introEvent._source.length;
    introEvent._source.splice(insertionIndex, 0, ...talkSetupCommands);
  }

  // ============================================================
  // 🆕 ВНУТРИМБОЕВЫЕ МОМЕНТЫ — компилируем ПЕРВЫМИ, чтобы знать,
  // какое оружие реально будет выдано (резолв валидирует ниды).
  // ============================================================
  const { introTailCommands, events: battleBeatEvents, grantedItems } =
    await assembleBattleBeatEvents({
      chapterIdea,
      chapterNumber,
      conversations: battleBeatConversations ?? {},
    });

  // ============================================================
  // 🆕 БЕЗОРУЖНЫЙ СТАРТ: страховка от непроходимой главы.
  //
  // Проверяем не «был ли какой-то give», а «есть ли среди выданного ВО ВРЕМЯ
  // боя хотя бы одно ВАЛИДНОЕ оружие». grantedItems теперь СПИСОК на юнита:
  // раньше один слот перезатирался следующей не-оружейной выдачей
  // (Iron_Axe → Secret_Book), страховка считала юнита безоружным и выдавала
  // ВТОРОЙ топор в интро, хотя бит давал его на 1-м ходу.
  // Финальные (level_end) выдачи в список не входят — они после боя.
  // ============================================================
  const weaponless = chapterIdea.loadoutPolicy?.weaponlessStart ?? [];
  for (const name of weaponless) {
    // weaponlessStart содержит firstName; nid может отличаться (дедуп имён).
    const character =
      newCharacters.find((c) => c.unitData.nid === name) ??
      newCharacters.find((c) => c.characterIdea.firstName === name);
    if (!character) continue;
    if (hasUsableWeapon(character)) continue;

    const unitNid = character.unitData.nid;
    const granted = new Set<string>([
      ...(grantedItems[name] ?? []),
      ...(grantedItems[unitNid] ?? []),
    ]);
    if ([...granted].some((nid) => WEAPON_NIDS.has(nid))) continue;

    const weapon = basicWeaponFor(character);
    if (!weapon) continue;
    introEvent._source.push(`give_item;${unitNid};${weapon}`);
    try {
      getCurrentLogger()?.warn(
        "[build-events] Weaponless start: no usable weapon is granted during the battle — granting a scavenged one",
        { unit: unitNid, firstName: name, grantedInBattle: [...granted], weapon }
      );
    } catch { /* noop */ }
  }

  if (introTailCommands.length > 0) {
    introEvent._source.push(...introTailCommands);
  }

  return {
    introEvent,
    outroEvent,
    defeatBossEvent: winEvent,
    loseConditionEvent,
    newCharacterDeathEvents,
    battleBeatEvents,
    sceneBackgrounds: [
      introBackgroundChoice.fileName,
      outroBackgroundChoice.fileName,
    ],
  };
}