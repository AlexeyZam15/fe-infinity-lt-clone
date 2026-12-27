import processEventItems from "@/ai/events/process-event-items.ts";
import { AIEvent } from "@/ai/types/ai-event.ts";
import { BattleBeat, ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { Event } from "@/types/events/event.ts";
import cleanGameText from "@/lib/formatting/clean-game-text.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { buildItemTransferCommands } from "@/ai/events/item-transfer-commands.ts";

/**
 * Компилятор внутримбоевых моментов концепта.
 *
 * ⚠️ processEventItems принудительно переписывает args give_item на
 * ["convoy", nid] — поэтому он используется только как резолвер имени
 * (probe с convoy), а получатель подставляется после.
 *
 * Резолв не доверяет chooseItem слепо: при недоступных эмбеддингах он
 * возвращал сырое имя вроде "iron_sword"/"iron_helm", и команда give_item
 * выдавала несуществующий предмет. Результат сверяется с каноном FE8,
 * нормализуется по регистру/подчёркиваниям, при отсутствии аналога берётся
 * семантический фоллбэк.
 *
 * 🆕 ВРЕМЯ И ПОРЯДОК ИСПОЛНЕНИЯ:
 * движок сортирует события ПО ВОЗРАСТАНИЮ priority
 * (app/events/event_manager.py: sorted(..., key=lambda x: x.priority)),
 * при равных приоритетах порядок не гарантирован. Поэтому:
 *   • финальные биты (after_combat / battle_end) → trigger "level_end"
 *     с приоритетами 10, 11, 12… ПО ПОРЯДКУ В МАССИВЕ battleBeats.
 *     Outro и win-события генерятся с priority 20 → биты играют в конце
 *     главы, ДО финальной сцены, и строго друг за другом по концепту.
 *   • "after_combat" больше НЕ компилируется в combat_end + True:
 *     такое событие срабатывало в конце ПЕРВОГО же боя, а не главы.
 *   • внутрибоевые биты (turn / enemy_death) получают явные приоритеты
 *     20 + индекс внутри своей группы.
 *
 * 🆕 СЕМАНТИКА take (конфискация):
 * держатель предмета отслеживается по предыдущим выдачам (holders),
 * забирающий = участник ≠ держатель (itemOwner приоритетен, если валиден),
 * и выдаётся атомарная move_item (или remove_item + give_item как fallback).
 *
 * 🆕 grantedItems — СПИСОК, а не один слот, и только ВНУТРИБОЕВЫЕ выдачи.
 * Баг «двойной топор»: scavenge_weapon писал grantedItems["Snag"]="Iron_Axe",
 * следующий бит loot_helmet перезатирал его на "Secret_Book" (не оружие) →
 * страховка безоружного старта в build-events считала, что оружия в бою не
 * будет, и выдавала второй Iron_Axe уже в интро. Финальные (level_end)
 * выдачи тоже не считаются: они играют ПОСЛЕ боя и юнита не вооружают.
 */

export interface BeatConversation {
  conversationLines: { name: string; text: string }[];
}

export interface AssembleBattleBeatsResult {
  introTailCommands: string[];
  events: Event[];
  /**
   * unit firstName → ВСЕ валидные ниды, выданные ему ВО ВРЕМЯ боя
   * (battle_start / turn / enemy_death), с учётом отобранного.
   * Финальные выдачи (level_end) сюда не попадают.
   */
  grantedItems: Record<string, string[]>;
}

const PORTRAIT_SLOTS = ["Left", "Right", "MidLeft", "MidRight", "FarLeft", "FarRight"];

/** 🆕 Финал главы: строго меньше priority outro/победы (20). */
const FINALE_PRIORITY_BASE = 10;
/** Внутрибоевые биты: как прежде базируются на 20, но с явным индексом. */
const MID_BATTLE_PRIORITY_BASE = 20;

/** Канонические ниды предметов FE8: The Sacred Stones. */
const CANONICAL_ITEMS = new Set([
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
  "Vulnerary","Elixir","Antitoxin","Pure_Water","Door_Key","Chest_Key","Lockpick",
  "Master_Key","Member_Card","Silver_Card","Mine","Light_Rune","White_Gem","Blue_Gem",
  "Red_Gem","Secret_Book","Angelic_Robe","Energy_Ring","Spirit_Dust","Skill_Book",
  "Speedwing","Goddess_Icon","Dragonshield","Talisman","Body_Ring","Boots",
  "Hero_Crest","Knight_Crest","Orion_Bolt","Elysian_Whip","Guiding_Ring","Master_Seal",
  "Ocean_Seal","Lunar_Brace","Solar_Brace","Juna_Fruit","Metis_Tome",
  "Fillas_Might","Niniss_Grace","Thors_Ire","Sets_Litany",
]);

const NORMALIZED_ITEMS = new Map<string, string>(
  [...CANONICAL_ITEMS].map((nid) => [nid.toLowerCase().replace(/[^a-z0-9]/g, ""), nid])
);

/** Семантический фоллбэк, когда предмета в FE8 просто нет (шлем, трофей…). */
function semanticFallback(raw: string): string {
  const s = raw.toLowerCase();
  if (/(helm|helmet|hat|cap|armor|armour|shield|trophy|loot|shiny|banner|skull)/.test(s)) return "Red_Gem";
  if (/(gem|jewel|treasure|gold|coin|teef|teeth|tooth)/.test(s)) return "Red_Gem";
  if (/(sword|blade|sabre|katana|choppa)/.test(s)) return "Iron_Sword";
  if (/(axe|hatchet|chop)/.test(s)) return "Iron_Axe";
  if (/(lance|spear|pike|lancia)/.test(s)) return "Iron_Lance";
  if (/(bow|shoota|gun|arrow)/.test(s)) return "Iron_Bow";
  if (/(staff|rod|heal|potion|elixir|medicine)/.test(s)) return "Vulnerary";
  if (/(key)/.test(s)) return "Door_Key";
  if (/(book|tome|scroll)/.test(s)) return "Secret_Book";
  if (/(ring)/.test(s)) return "Energy_Ring";
  if (/(fire|flame|burn)/.test(s)) return "Fire";
  return "Vulnerary";
}

function normalizeItemNid(candidate: string): string | null {
  if (!candidate) return null;
  if (CANONICAL_ITEMS.has(candidate)) return candidate;
  const key = candidate.toLowerCase().replace(/[^a-z0-9]/g, "");
  return NORMALIZED_ITEMS.get(key) ?? null;
}

/**
 * Резолв имени предмета в валидный нид.
 * 1) chooseItem через processEventItems (probe с convoy — не портит адресата);
 * 2) сверка с каноном + нормализация регистра/разделителей;
 * 3) семантический фоллбэк.
 */
async function resolveItemNid(rawName: string): Promise<string> {
  let candidate = rawName;
  try {
    const probe: AIEvent = {
      name: "BeatItemProbe",
      trigger: "level_start",
      condition: "True",
      sourceObjects: [{ command: "give_item", args: ["convoy", rawName] }],
    };
    const processed = await processEventItems(probe);
    const cmd = processed.sourceObjects.find((o) => o.command === "give_item");
    if (cmd?.args?.[1]) candidate = cmd.args[1];
  } catch {
    // эмбеддинги недоступны — работаем на нормализации/фоллбэке
  }

  const resolved = normalizeItemNid(candidate) ?? normalizeItemNid(rawName);
  if (resolved) {
    if (resolved !== rawName) {
      try {
        getCurrentLogger()?.info("[battle-beats] Item nid normalized", {
          raw: rawName, resolved,
        });
      } catch { /* noop */ }
    }
    return resolved;
  }

  const fallback = semanticFallback(candidate || rawName);
  try {
    getCurrentLogger()?.warn(
      "[battle-beats] Item does not exist in FE8 — using semantic fallback",
      { raw: rawName, candidate, fallback }
    );
  } catch { /* noop */ }
  return fallback;
}

function serializeSource(objects: AIEvent["sourceObjects"]): string[] {
  return objects.map((obj) =>
    obj.args && obj.args.length > 0 ? `${obj.command};${obj.args.join(";")}` : obj.command
  );
}

/**
 * Кто теряет и кто получает предмет.
 * holders: resolved itemNid → текущий держатель (по предыдущим выдачам).
 * Для take держатель важнее трактовки itemOwner: модель одинаково часто
 * пишет туда и жертву, и грабителя.
 */
function resolveTransfer(
  beat: BattleBeat,
  itemNid: string,
  holders: Map<string, string>,
): { from?: string; to?: string } {
  const participants = (beat.participants ?? []).filter(Boolean);

  if (beat.itemAction === "give") {
    const to = beat.itemOwner || participants[0];
    return to ? { to } : {};
  }

  if (beat.itemAction === "take") {
    const holder = holders.get(itemNid);
    if (holder) {
      const ownerIsTaker = !!beat.itemOwner &&
        beat.itemOwner !== holder &&
        participants.includes(beat.itemOwner);
      const to = ownerIsTaker
        ? beat.itemOwner
        : participants.find((p) => p !== holder);
      return { from: holder, to };
    }
    // Предыдущей выдачи не было — доверяем схеме: itemOwner теряет предмет.
    const from = beat.itemOwner;
    const to = participants.find((p) => p !== from);
    return { from, to };
  }

  return {};
}

/** Куда ставим бит: интро / финал главы / ход / смерть врага. */
type BeatPlacement =
  | { kind: "intro" }
  | { kind: "finale" }
  | { kind: "turn"; turn: number }
  | { kind: "enemy_death" };

function placementOf(beat: BattleBeat): BeatPlacement {
  // "battle_end" принимаем как явный синоним финала (старые/ручные идеи).
  const when = String(beat.when ?? "after_combat");
  switch (when) {
    case "battle_start":
      return { kind: "intro" };
    case "turn":
      return { kind: "turn", turn: Math.max(1, beat.turn ?? 2) };
    case "enemy_death":
      return { kind: "enemy_death" };
    case "battle_end":
    case "after_combat":
    default:
      return { kind: "finale" };
  }
}

function buildBeatSource(
  beat: BattleBeat,
  conversation: BeatConversation | undefined,
  transferCommands: string[],
): string[] {
  const objects: AIEvent["sourceObjects"] = [];
  const added = new Set<string>();
  const lines = conversation?.conversationLines ?? [];

  if (lines.length > 0) {
    let slot = 0;
    for (const line of lines) {
      const speaker = line.name;
      if (!speaker) continue;
      if (!added.has(speaker) && added.size < PORTRAIT_SLOTS.length) {
        objects.push({
          command: "add_portrait",
          args: [speaker, PORTRAIT_SLOTS[slot % PORTRAIT_SLOTS.length]],
        });
        added.add(speaker);
        slot++;
      }
      objects.push({ command: "speak", args: [speaker, cleanGameText(line.text)] });
    }
  } else {
    objects.push({ command: "speak", args: ["hint", cleanGameText(beat.scene)] });
  }

  const source = serializeSource(objects);
  // Передача предмета — после реплик, до снятия портретов.
  source.push(...transferCommands);

  const tail = serializeSource(
    [...added].map((name) => ({ command: "remove_portrait", args: [name] })),
  );
  return [...source, ...tail];
}

export default async function assembleBattleBeatEvents({
  chapterIdea,
  chapterNumber,
  conversations = {},
}: {
  chapterIdea: ChapterIdea;
  chapterNumber: number;
  conversations?: Record<string, BeatConversation>;
}): Promise<AssembleBattleBeatsResult> {
  const beats = chapterIdea.battleBeats ?? [];
  if (beats.length === 0) {
    return { introTailCommands: [], events: [], grantedItems: {} };
  }

  const introTailCommands: string[] = [];
  const events: Event[] = [];
  /** 🆕 unit → все ниды, выданные ВО ВРЕМЯ боя (список, не один слот). */
  const grantedItems: Record<string, string[]> = {};
  /** resolved itemNid → держатель, в порядке битов концепта. */
  const holders = new Map<string, string>();

  const addGranted = (unit: string, nid: string) => {
    const list = grantedItems[unit] ?? [];
    list.push(nid);
    grantedItems[unit] = list;
  };
  const removeGranted = (unit: string, nid: string) => {
    const list = grantedItems[unit];
    if (!list) return;
    const idx = list.indexOf(nid);
    if (idx >= 0) list.splice(idx, 1);
    if (list.length === 0) delete grantedItems[unit];
  };

  // Порядок в массиве battleBeats = порядок исполнения.
  let finaleIndex = 0;
  let turnIndex = 0;
  let deathIndex = 0;

  for (const beat of beats) {
    if (!beat?.nid) continue;

    const placement = placementOf(beat);
    // Финальные биты играют ПОСЛЕ боя — вооружённость в бою не меняют.
    const inBattle = placement.kind !== "finale";

    let transferCommands: string[] = [];
    if (beat.itemNid && (beat.itemAction === "give" || beat.itemAction === "take")) {
      const resolvedItemNid = await resolveItemNid(beat.itemNid);
      const transfer = resolveTransfer(beat, resolvedItemNid, holders);
      const built = await buildItemTransferCommands({
        action: beat.itemAction,
        itemNid: resolvedItemNid,
        from: transfer.from,
        to: transfer.to,
      });
      transferCommands = built.commands;
      if (built.warning) {
        try {
          getCurrentLogger()?.warn("[battle-beats] " + built.warning, {
            beat: beat.nid, item: resolvedItemNid,
          });
        } catch { /* noop */ }
      }

      // Держатель предмета отслеживается всегда (в т.ч. в финале).
      if (beat.itemAction === "give" && transfer.to) {
        holders.set(resolvedItemNid, transfer.to);
      } else if (beat.itemAction === "take") {
        if (transfer.to) holders.set(resolvedItemNid, transfer.to);
        else if (transfer.from) holders.delete(resolvedItemNid);
      }

      // А вот страховку безоружного старта кормим ТОЛЬКО внутрибоевыми.
      if (inBattle) {
        if (beat.itemAction === "give" && transfer.to) {
          addGranted(transfer.to, resolvedItemNid);
        } else if (beat.itemAction === "take") {
          if (transfer.from) removeGranted(transfer.from, resolvedItemNid);
          if (transfer.to) addGranted(transfer.to, resolvedItemNid);
        }
      }
    }

    const source = buildBeatSource(beat, conversations[beat.nid], transferCommands);
    if (source.length === 0) continue;

    if (placement.kind === "intro") {
      introTailCommands.push(...source);
      continue;
    }

    let trigger: Event["trigger"];
    let condition: string;
    let priority: number;

    if (placement.kind === "finale") {
      trigger = "level_end";
      condition = "True";
      priority = FINALE_PRIORITY_BASE + finaleIndex++;
    } else if (placement.kind === "turn") {
      trigger = "turn_change";
      condition = `game.turncount >= ${placement.turn}`;
      priority = MID_BATTLE_PRIORITY_BASE + turnIndex++;
    } else {
      trigger = "unit_death";
      condition = "unit.team == 'enemy'";
      priority = MID_BATTLE_PRIORITY_BASE + deathIndex++;
    }

    events.push({
      name: `Beat_${beat.nid}`,
      trigger,
      level_nid: chapterNumber.toString(),
      condition,
      commands: [],
      only_once: true,
      priority,
      _source: source,
    });
  }

  try {
    getCurrentLogger()?.info("[battle-beats] Compiled in-battle moments", {
      chapterNumber,
      total: beats.length,
      introTail: introTailCommands.length,
      events: events.length,
      finaleBeats: finaleIndex,
      turnBeats: turnIndex,
      enemyDeathBeats: deathIndex,
      order: events.map((e) => `${e.name}@${e.trigger}:p${e.priority}`),
      grantedItems,
      holders: Object.fromEntries(holders),
    });
  } catch { /* noop */ }

  return { introTailCommands, events, grantedItems };
}