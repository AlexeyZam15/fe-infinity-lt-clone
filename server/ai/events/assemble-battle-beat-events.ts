import processEventItems from "@/ai/events/process-event-items.ts";
import { AIEvent } from "@/ai/types/ai-event.ts";
import { BattleBeat, ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { Event } from "@/types/events/event.ts";
import cleanGameText from "@/lib/formatting/clean-game-text.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

/**
 * Компилятор внутримбоевых моментов концепта.
 *
 * ⚠️ processEventItems принудительно переписывает args give_item на
 * ["convoy", nid] — поэтому он используется только как резолвер имени
 * (probe с convoy), а получатель подставляется после.
 *
 * 🆕 Резолв больше не доверяет chooseItem слепо: при недоступных эмбеддингах
 * ([Similarity Search] Error → empty) он возвращал сырое имя вроде
 * "iron_sword"/"iron_helm", и команда give_item выдавала несуществующий
 * предмет. Теперь результат сверяется с каноном FE8, нормализуется по
 * регистру/подчёркиваниям, а при отсутствии аналога берётся семантический
 * фоллбэк. Возвращаем grantedItems, чтобы страховка безоружного старта
 * могла проверить, что выдано именно ОРУЖИЕ.
 */

export interface BeatConversation {
  conversationLines: { name: string; text: string }[];
}

export interface AssembleBattleBeatsResult {
  introTailCommands: string[];
  events: Event[];
  /** unit firstName → выданный валидный nid (для страховки безоружного старта). */
  grantedItems: Record<string, string>;
}

const PORTRAIT_SLOTS = ["Left", "Right", "MidLeft", "MidRight", "FarLeft", "FarRight"];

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

/** Кому достаётся предмет при "take": первый участник, который его НЕ теряет. */
function resolveItemRecipient(beat: BattleBeat): string | undefined {
  if (beat.itemAction === "give") return beat.itemOwner;
  if (beat.itemAction === "take") {
    return (beat.participants ?? []).find((p) => p !== beat.itemOwner) ?? beat.itemOwner;
  }
  return undefined;
}

function beatTiming(beat: BattleBeat): { trigger: Event["trigger"]; condition: string } | null {
  switch (beat.when) {
    case "battle_start":
      return null;
    case "turn":
      return { trigger: "turn_change", condition: `game.turncount >= ${Math.max(1, beat.turn ?? 2)}` };
    case "enemy_death":
      return { trigger: "unit_death", condition: "unit.team == 'enemy'" };
    case "after_combat":
    default:
      return { trigger: "combat_end", condition: "True" };
  }
}

function buildBeatSource(
  beat: BattleBeat,
  conversation: BeatConversation | undefined,
  resolvedItemNid: string | undefined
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

  const recipient = resolveItemRecipient(beat);
  if (recipient && resolvedItemNid) {
    objects.push({ command: "give_item", args: [recipient, resolvedItemNid] });
  }

  for (const name of added) {
    objects.push({ command: "remove_portrait", args: [name] });
  }

  return serializeSource(objects);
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
  const grantedItems: Record<string, string> = {};

  for (const beat of beats) {
    if (!beat?.nid) continue;

    let resolvedItemNid: string | undefined;
    const recipient = resolveItemRecipient(beat);
    if (recipient && beat.itemNid) {
      resolvedItemNid = await resolveItemNid(beat.itemNid);
      if (beat.itemAction === "give" && beat.itemOwner) {
        grantedItems[beat.itemOwner] = resolvedItemNid;
      }
    }

    const source = buildBeatSource(beat, conversations[beat.nid], resolvedItemNid);
    if (source.length === 0) continue;

    const timing = beatTiming(beat);
    if (timing === null) {
      introTailCommands.push(...source);
      continue;
    }

    events.push({
      name: `Beat_${beat.nid}`,
      trigger: timing.trigger,
      level_nid: chapterNumber.toString(),
      condition: timing.condition,
      commands: [],
      only_once: true,
      priority: 20,
      _source: source,
    });
  }

  try {
    getCurrentLogger()?.info("[battle-beats] Compiled in-battle moments", {
      chapterNumber,
      total: beats.length,
      introTail: introTailCommands.length,
      events: events.length,
      grantedItems,
    });
  } catch { /* noop */ }

  return { introTailCommands, events, grantedItems };
}