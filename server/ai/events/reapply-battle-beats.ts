// ============================================================================
// Одноразовый детерминированный фикс уже записанных Beat_* событий проекта.
//
// 1) ВРЕМЯ/ПОРЯДОК: финальные биты (after_combat) → level_end + p10,p11,…
//    (до outro c p20); внутрибоевые получают явные приоритеты; порядок в файле
//    = порядок концепта.
// 2) СЕМАНТИКА take: give_item;<жертва|грабитель>;<nid> → move_item;<loser>;<taker>;<nid>
//    (атомарно, без дубля). Держатель берётся из предыдущих выдач.
// 3) ДУБЛИ: глобальные события (death quotes) с одинаковыми trigger+condition
//    схлопываются — остаётся ПОСЛЕДНЯЯ (свежая) копия.
// 4) БЕЗОРУЖНЫЙ СТАРТ: если концепт требует weaponlessStart, а бит выдаёт этому
//    юниту предмет на 1-м ходу, лишняя выдача того же предмета из интро снимается.
//
// Запуск (из папки server):
//   deno run --allow-all ai/events/reapply-battle-beats.ts --game=<gameNid>
//   опции: --chapter=N, --dry-run, --prune-stale (удалять death-события несуществующих юнитов)
//
// Тексты реплик НЕ меняются. Бэкап events.json.bak-<stamp> перед записью.
// Идемпотентно.
// ============================================================================

import { getGameByNid } from "@/db/games.ts";
import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import {
  buildItemTransferCommands,
  describeItemCommands,
} from "@/ai/events/item-transfer-commands.ts";

const FINALE_PRIORITY_BASE = 10;
const MID_BATTLE_PRIORITY_BASE = 20;

interface ProjectEvent {
  name: string;
  trigger: string;
  level_nid: string | null;
  condition: string;
  commands: unknown[];
  only_once: boolean;
  priority: number;
  [key: string]: unknown;
}

interface BeatLike {
  nid: string;
  when?: string;
  turn?: number;
  participants?: string[];
  itemAction?: string;
  itemNid?: string;
  itemOwner?: string;
}

interface Plan {
  trigger: string;
  condition: string;
  priority: number;
  finale: boolean;
  order: number;
}

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = Deno.args.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

function planForBeats(beats: BeatLike[], levelNid: string): Map<string, Plan> {
  const map = new Map<string, Plan>();
  let finaleIndex = 0;
  let turnIndex = 0;
  let deathIndex = 0;
  let order = 0;

  for (const beat of beats) {
    if (!beat?.nid) continue;
    const when = String(beat.when ?? "after_combat");
    const key = `${levelNid}::Beat_${beat.nid}`;
    order++;

    if (when === "battle_start") continue; // живёт в хвосте intro, не событием

    if (when === "turn") {
      map.set(key, {
        trigger: "turn_change",
        condition: `game.turncount >= ${Math.max(1, beat.turn ?? 2)}`,
        priority: MID_BATTLE_PRIORITY_BASE + turnIndex++,
        finale: false,
        order,
      });
    } else if (when === "enemy_death") {
      map.set(key, {
        trigger: "unit_death",
        condition: "unit.team == 'enemy'",
        priority: MID_BATTLE_PRIORITY_BASE + deathIndex++,
        finale: false,
        order,
      });
    } else {
      map.set(key, {
        trigger: "level_end",
        condition: "True",
        priority: FINALE_PRIORITY_BASE + finaleIndex++,
        finale: true,
        order,
      });
    }
  }
  return map;
}

function asStringArray(v: unknown): string[] | null {
  return Array.isArray(v) ? v.map((x) => String(x ?? "")) : null;
}

function findGiveIndex(lines: string[], itemNid: string): number {
  return lines.findIndex((l) => {
    const p = l.trim().split(";");
    return p[0] === "give_item" && p[2] === itemNid;
  });
}

function hasTransferFor(lines: string[], itemNid: string): boolean {
  return lines.some((l) => {
    const p = l.trim().split(";");
    return (p[0] === "move_item" || p[0] === "remove_item") && p.includes(itemNid);
  });
}

function replaceGiveLine(
  lines: string[],
  itemNid: string,
  replacement: string[],
): { lines: string[]; changed: boolean } {
  const idx = findGiveIndex(lines, itemNid);
  if (idx < 0 || replacement.length === 0) return { lines, changed: false };
  return {
    lines: [...lines.slice(0, idx), ...replacement, ...lines.slice(idx + 1)],
    changed: true,
  };
}

/** Удаляет ровно одну строку give_item;<unit>;<item>. */
function removeGiveLine(
  lines: string[],
  unit: string,
  itemNid: string,
): { lines: string[]; changed: boolean } {
  const idx = lines.findIndex((l) => {
    const p = l.trim().split(";");
    return p[0] === "give_item" && p[1] === unit && p[2] === itemNid;
  });
  if (idx < 0) return { lines, changed: false };
  return { lines: [...lines.slice(0, idx), ...lines.slice(idx + 1)], changed: true };
}

const gameNid = arg("game");
if (!gameNid) {
  console.error(
    "Usage: deno run --allow-all ai/events/reapply-battle-beats.ts --game=<gameNid> [--chapter=N] [--dry-run] [--prune-stale]",
  );
  Deno.exit(1);
}
const dryRun = Deno.args.includes("--dry-run");
const pruneStale = Deno.args.includes("--prune-stale");
const chapterArg = arg("chapter");
const chapterFilter = chapterArg !== undefined ? Number(chapterArg) : null;

const game = getGameByNid(gameNid);
if (!game) {
  console.error(`Game not found: ${gameNid}`);
  Deno.exit(1);
}

console.log("engine command signatures:\n" + await describeItemCommands());

const eventsPath = getPathWithinLtMaker(`${game.directory}/game_data/events.json`);
const originalText = await Deno.readTextFile(eventsPath);
const parsed = JSON.parse(originalText);
if (!Array.isArray(parsed)) {
  console.error(`events.json is not an array: ${eventsPath}`);
  Deno.exit(1);
}
let events = parsed as ProjectEvent[];

const plans = new Map<string, Plan>();
const chapterBeats = new Map<string, BeatLike[]>();
const weaponlessByLevel = new Map<string, string[]>();
for (const chapter of game.chapters) {
  if (chapterFilter !== null && chapter.number !== chapterFilter) continue;
  const beats = ((chapter.idea?.battleBeats ?? []) as BeatLike[]);
  const levelNid = String(chapter.number);
  chapterBeats.set(levelNid, beats);
  weaponlessByLevel.set(levelNid, chapter.idea?.loadoutPolicy?.weaponlessStart ?? []);
  for (const [key, plan] of planForBeats(beats, levelNid)) plans.set(key, plan);
  console.log(
    `chapter ${chapter.number} "${chapter.title}": ${beats.length} beat(s) in idea`,
  );
}

// === 1. Время / приоритеты ===
const changes: string[] = [];
const finaleSlots = new Map<string, { idx: number; order: number }[]>();

for (let i = 0; i < events.length; i++) {
  const ev = events[i];
  if (!ev?.name || !ev.name.startsWith("Beat_")) continue;
  const levelNid = ev.level_nid ?? "";
  const plan = plans.get(`${levelNid}::${ev.name}`);
  if (!plan) {
    console.warn(`[skip] ${ev.name} (level ${levelNid}) — нет такого бита в идее главы`);
    continue;
  }
  const before = `${ev.trigger} | ${ev.condition} | p${ev.priority} | once=${ev.only_once}`;
  ev.trigger = plan.trigger;
  ev.condition = plan.condition;
  ev.priority = plan.priority;
  ev.only_once = true;
  const after = `${ev.trigger} | ${ev.condition} | p${ev.priority} | once=true`;
  if (before !== after) changes.push(`${ev.name}\n    было: ${before}\n    стало: ${after}`);
  if (plan.finale) {
    const list = finaleSlots.get(levelNid) ?? [];
    list.push({ idx: i, order: plan.order });
    finaleSlots.set(levelNid, list);
  }
}

// === 2. Семантика take ===
const transferChanges: string[] = [];

for (const [levelNid, beats] of chapterBeats) {
  const holders = new Map<string, string>();

  for (const ev of events) {
    if ((ev.level_nid ?? "") !== levelNid || ev.trigger !== "level_start") continue;
    for (const line of asStringArray(ev._source) ?? []) {
      const p = line.trim().split(";");
      if (p[0] === "give_item" && p[1] && p[2] && p[1] !== "convoy") holders.set(p[2], p[1]);
    }
  }

  for (const beat of beats) {
    if (!beat?.nid) continue;
    const ev = events.find(
      (e) => e.name === `Beat_${beat.nid}` && (e.level_nid ?? "") === levelNid,
    );
    if (!ev) continue;
    const source = asStringArray(ev._source) ?? [];

    if (beat.itemAction === "take") {
      const giveLine = source.find((l) => l.trim().startsWith("give_item;"));
      const itemNid = giveLine?.trim().split(";")[2];
      if (!itemNid) continue;

      if (hasTransferFor(source, itemNid)) {
        console.log(`[ok] ${ev.name}: конфискация уже исправлена (${itemNid})`);
        const moveLine = source.find((l) => l.trim().startsWith("move_item;"));
        const taker = moveLine?.trim().split(";")[2] ?? giveLine?.trim().split(";")[1];
        if (taker) holders.set(itemNid, taker);
        continue;
      }

      const participants = (beat.participants ?? []).filter(Boolean);
      const holder = holders.get(itemNid);
      const ownerIsTaker = !!beat.itemOwner && beat.itemOwner !== holder &&
        participants.includes(beat.itemOwner);
      const from = holder ?? beat.itemOwner;
      const to = holder
        ? (ownerIsTaker ? beat.itemOwner : participants.find((p) => p !== holder))
        : participants.find((p) => p !== from);

      if (!to && !from) {
        console.warn(`[skip] ${ev.name}: не определить участников передачи ${itemNid}`);
        continue;
      }

      const built = await buildItemTransferCommands({ action: "take", itemNid, from, to });
      if (built.warning) console.warn(`[warn] ${ev.name}: ${built.warning}`);
      if (built.commands.length === 0) continue;

      const baseLen = source.length;
      const main = replaceGiveLine(source, itemNid, built.commands);
      if (!main.changed) continue;
      ev._source = main.lines;

      const orig = asStringArray(ev._source_original);
      if (orig) {
        if (orig.length === baseLen) {
          ev._source_original = replaceGiveLine(orig, itemNid, built.commands).lines;
        } else {
          console.warn(`[warn] ${ev.name}: _source_original не параллелен — пропущен`);
        }
      }

      const tr = ev._translations;
      if (tr && typeof tr === "object" && !Array.isArray(tr)) {
        const record = tr as Record<string, unknown>;
        for (const lang of Object.keys(record)) {
          const arr = asStringArray(record[lang]);
          if (!arr) continue;
          if (arr.length !== baseLen) {
            console.warn(`[warn] ${ev.name}: _translations.${lang} не параллелен — пропущен`);
            continue;
          }
          record[lang] = replaceGiveLine(arr, itemNid, built.commands).lines;
        }
      }

      transferChanges.push(
        `${ev.name}: ${giveLine?.trim()}  →  ${built.commands.join("  +  ")}`,
      );
      if (to) holders.set(itemNid, to);
      else holders.delete(itemNid);
      continue;
    }

    for (const line of source) {
      const p = line.trim().split(";");
      if (p[0] === "give_item" && p[1] && p[2] && p[1] !== "convoy") holders.set(p[2], p[1]);
      else if (p[0] === "move_item" && p[2] && p[3]) holders.set(p[3], p[2]);
    }
  }
}

// === 3. Порядок финальных битов в файле ===
for (const [levelNid, list] of finaleSlots) {
  if (list.length >= 2) {
    const slots = list.map((x) => x.idx).sort((a, b) => a - b);
    const ordered = [...list].sort((a, b) => a.order - b.order).map((x) => events[x.idx]);
    slots.forEach((slot, k) => { events[slot] = ordered[k]; });
    console.log(`level ${levelNid}: finale beats reordered → ${ordered.map((e) => e.name).join(" → ")}`);
  }
  const maxFinale = Math.max(...list.map((x) => events[x.idx].priority));
  for (const ev of events) {
    if (
      ev.trigger === "level_end" && (ev.level_nid ?? "") === levelNid &&
      !ev.name.startsWith("Beat_") && ev.priority <= maxFinale
    ) {
      console.warn(`[warn] outro "${ev.name}" priority ${ev.priority} ≤ ${maxFinale}`);
    }
  }
}

// === 4. Дубли глобальных событий (death quotes) ===
// Индексы finaleSlots больше не используются — можно фильтровать массив.
const dedupReport: string[] = [];
const keepIndex = new Map<string, number>();
const drop = new Set<number>();
for (let i = 0; i < events.length; i++) {
  const ev = events[i];
  if (!ev?.name) continue;
  if ((ev.level_nid ?? "") !== "") continue; // уровневые события не трогаем
  const key = `${ev.trigger}|${ev.condition}`;
  const prev = keepIndex.get(key);
  if (prev !== undefined) {
    drop.add(prev); // оставляем ПОСЛЕДНЮЮ (свежую) копию
    dedupReport.push(
      `${ev.name} [${ev.trigger} / ${ev.condition}]: удалена ранняя копия (#${prev + 1}), оставлена #${i + 1}`,
    );
  }
  keepIndex.set(key, i);
}

// Мёртвые death-события: юнита с таким nid нет в проекте.
const staleReport: string[] = [];
try {
  const unitsRaw = JSON.parse(
    await Deno.readTextFile(getPathWithinLtMaker(`${game.directory}/game_data/units.json`)),
  );
  const nids = new Set<string>(
    (Array.isArray(unitsRaw) ? unitsRaw : [])
      .map((u) => String((u as Record<string, unknown>)?.nid ?? ""))
      .filter(Boolean),
  );
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev?.trigger !== "unit_death") continue;
    const m = ev.condition.match(/unit\.nid\s*==\s*['"]([^'"]+)['"]/);
    if (!m || nids.has(m[1])) continue;
    staleReport.push(`${ev.name}: unit.nid == '${m[1]}' — такого юнита в units.json нет`);
    if (pruneStale) drop.add(i);
  }
} catch {
  console.warn("[warn] units.json не прочитан — проверка мёртвых death-событий пропущена");
}

if (drop.size) events = events.filter((_, i) => !drop.has(i));

// === 5. Безоружный старт: лишняя выдача того же предмета в интро ===
const loadoutReport: string[] = [];
for (const [levelNid, beats] of chapterBeats) {
  const weaponless = weaponlessByLevel.get(levelNid) ?? [];
  if (weaponless.length === 0) continue;

  // Бит, который выдаёт предмет на 1-м ходу — оружие точно будет до первого боя.
  const earlyGrants: { unit: string; itemNid: string }[] = [];
  for (const beat of beats) {
    if (beat.itemAction !== "give" || beat.when !== "turn") continue;
    if (Math.max(1, beat.turn ?? 2) > 1) continue;
    const unit = beat.itemOwner;
    if (!unit || !weaponless.includes(unit)) continue;
    const ev = events.find(
      (e) => e.name === `Beat_${beat.nid}` && (e.level_nid ?? "") === levelNid,
    );
    const line = (asStringArray(ev?._source) ?? []).find((l) => l.trim().startsWith("give_item;"));
    const itemNid = line?.trim().split(";")[2];
    if (itemNid) earlyGrants.push({ unit, itemNid });
  }
  if (earlyGrants.length === 0) continue;

  for (const ev of events) {
    if (ev.trigger !== "level_start" || (ev.level_nid ?? "") !== levelNid) continue;
    const source = asStringArray(ev._source);
    if (!source) continue;
    const baseLen = source.length;

    for (const { unit, itemNid } of earlyGrants) {
      const main = removeGiveLine(source, unit, itemNid);
      if (!main.changed) continue;
      ev._source = main.lines;
      source.splice(0, source.length, ...main.lines);

      const orig = asStringArray(ev._source_original);
      if (orig && orig.length === baseLen) {
        ev._source_original = removeGiveLine(orig, unit, itemNid).lines;
      }
      const tr = ev._translations;
      if (tr && typeof tr === "object" && !Array.isArray(tr)) {
        const record = tr as Record<string, unknown>;
        for (const lang of Object.keys(record)) {
          const arr = asStringArray(record[lang]);
          if (arr && arr.length === baseLen) {
            record[lang] = removeGiveLine(arr, unit, itemNid).lines;
          }
        }
      }
      loadoutReport.push(
        `${ev.name}: снята лишняя give_item;${unit};${itemNid} — ${unit} стартует без оружия, предмет выдаётся битом на 1-м ходу`,
      );
    }
  }
}

if (changes.length) console.log(`\n${changes.length} event(s) retimed:\n` + changes.join("\n"));
if (transferChanges.length) console.log(`\n${transferChanges.length} item transfer(s) fixed:\n` + transferChanges.join("\n"));
if (dedupReport.length) console.log(`\n${dedupReport.length} duplicate event(s) removed:\n` + dedupReport.join("\n"));
if (loadoutReport.length) console.log(`\n${loadoutReport.length} intro grant(s) removed:\n` + loadoutReport.join("\n"));
if (staleReport.length) {
  console.log(`\n${staleReport.length} stale death event(s)${pruneStale ? " removed" : " (report only, use --prune-stale)"}:\n` + staleReport.join("\n"));
}

const touched = changes.length + transferChanges.length + dedupReport.length +
  loadoutReport.length + (pruneStale ? staleReport.length : 0);
if (touched === 0) {
  console.log("\nНечего менять — файл не тронут.");
  Deno.exit(0);
}
if (dryRun) {
  console.log("\n--dry-run: файл НЕ записан.");
  Deno.exit(0);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
await Deno.writeTextFile(`${eventsPath}.bak-${stamp}`, originalText);
const tmp = `${eventsPath}.tmp`;
await Deno.writeTextFile(tmp, JSON.stringify(events, null, 2));
await Deno.rename(tmp, eventsPath);
console.log(`\nbackup: ${eventsPath}.bak-${stamp}`);
console.log(`written: ${eventsPath}`);