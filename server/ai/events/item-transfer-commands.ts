// ============================================================================
// Сборка команд передачи предмета для battleBeats.
//
// give: give_item;<получатель>;<nid>
// take: move_item;<кто теряет>;<кто забирает>;<nid>  — атомарно, без дубля
//       fallback: remove_item;<loser>;<nid>;no_banner + give_item;<to>;<nid>;no_choice
//
// Сигнатуры команд ЧИТАЮТСЯ из app/events/event_commands.py форка.
// ⚠️ Грабли, на которые наступили дважды:
//   1) атрибут называется `keywords` (БЕЗ подчёркивания), а `_flags` — с ним;
//   2) `optional_keywords` содержит подстроку "keywords" — регексп ОБЯЗАН быть
//      заякорен по началу строки, иначе парсер читает ["Party"] из optional
//      и решает, что remove_item принимает только партию;
//   3) типы аргументов могут лежать в `keyword_types` (move_item: Giver/Receiver
//      — это GlobalUnitOrConvoy), поэтому порядок берётся из типов, а не из имён.
// ============================================================================

import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";

export type RemoveItemArgOrder = "unit-item" | "item-unit" | "unknown";

export interface CommandSignature {
  nid: string;
  className: string;
  keywords: string[];
  optionalKeywords: string[];
  keywordTypes: string[];
  flags: string[];
}

export interface RemoveItemSignature {
  order: RemoveItemArgOrder;
  keywords: string[];
  flags: string[];
}

export interface ItemTransfer {
  action: "give" | "take" | "none";
  itemNid: string;
  /** Кто теряет предмет (take). */
  from?: string;
  /** Кто получает предмет (give / take). */
  to?: string;
}

/** Типы аргументов, означающие «юнит / конвой / партия». */
const UNIT_LIKE = new Set([
  "globalunitorconvoy",
  "globalunit",
  "unit",
  "party",
  "giver",
  "receiver",
]);

let signatureCache: Map<string, CommandSignature> | null = null;

function parsePyList(inner: string): string[] {
  return inner
    .split(",")
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ""))
    .filter(Boolean);
}

/** Читает список-атрибут класса; заякорено по началу строки, поддерживает перенос строк. */
function readListAttr(
  lines: string[],
  from: number,
  to: number,
  attr: string,
): string[] {
  const re = new RegExp(`^\\s*_?${attr}\\s*=\\s*\\[(.*)$`);
  for (let i = from; i <= to; i++) {
    const m = lines[i].match(re);
    if (!m) continue;
    let body = m[1];
    let j = i;
    while (!body.includes("]") && j < to) {
      j++;
      body += " " + lines[j].trim();
    }
    const close = body.indexOf("]");
    return parsePyList(close >= 0 ? body.slice(0, close) : body);
  }
  return [];
}

async function loadSignatures(): Promise<Map<string, CommandSignature>> {
  if (signatureCache) return signatureCache;
  const map = new Map<string, CommandSignature>();
  try {
    const text = await Deno.readTextFile(
      getPathWithinLtMaker("app/events/event_commands.py"),
    );
    const lines = text.split(/\r?\n/);

    // Границы блоков — top-level классы (не «следующий nid»: у части команд
    // атрибуты объявлены выше nid, и скан вперёд залезал бы в соседа).
    const starts: { idx: number; name: string }[] = [];
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^class\s+(\w+)/);
      if (m) starts.push({ idx: i, name: m[1] });
    }

    for (let s = 0; s < starts.length; s++) {
      const from = starts[s].idx;
      const to = s + 1 < starts.length ? starts[s + 1].idx - 1 : lines.length - 1;
      let nid = "";
      for (let i = from; i <= to; i++) {
        const m = lines[i].match(/^\s*nid\s*=\s*['"]([^'"]+)['"]/);
        if (m) {
          nid = m[1];
          break;
        }
      }
      if (!nid) continue;
      map.set(nid, {
        nid,
        className: starts[s].name,
        keywords: readListAttr(lines, from, to, "keywords"),
        optionalKeywords: readListAttr(lines, from, to, "optional_keywords"),
        keywordTypes: readListAttr(lines, from, to, "keyword_types"),
        flags: readListAttr(lines, from, to, "flags"),
      });
    }
  } catch {
    // форк недоступен → пустая карта, take деградирует до give с предупреждением
  }
  signatureCache = map;
  return map;
}

function effectiveTypes(sig: CommandSignature): string[] {
  const src = sig.keywordTypes.length ? sig.keywordTypes : sig.keywords;
  return src.map((k) => k.toLowerCase());
}

function removeOrder(sig?: CommandSignature): RemoveItemArgOrder {
  if (!sig) return "unknown";
  const t = effectiveTypes(sig);
  if (UNIT_LIKE.has(t[0] ?? "") && t[1] === "item") return "unit-item";
  if (t[0] === "item" && UNIT_LIKE.has(t[1] ?? "")) return "item-unit";
  return "unknown";
}

function moveItemUsable(sig?: CommandSignature): boolean {
  if (!sig) return false;
  const t = effectiveTypes(sig);
  const names = [...sig.keywords, ...sig.optionalKeywords].map((k) =>
    k.toLowerCase()
  );
  return UNIT_LIKE.has(t[0] ?? "") && UNIT_LIKE.has(t[1] ?? "") &&
    (t[2] === "item" || names.includes("item"));
}

export async function getRemoveItemSignature(): Promise<RemoveItemSignature> {
  const sig = (await loadSignatures()).get("remove_item");
  return {
    order: removeOrder(sig),
    keywords: sig?.keywords ?? [],
    flags: sig?.flags ?? [],
  };
}

/** Диагностика: что реально прочитано из движка. */
export async function describeItemCommands(): Promise<string> {
  const map = await loadSignatures();
  const fmt = (nid: string) => {
    const s = map.get(nid);
    if (!s) return `${nid}: NOT FOUND`;
    return `${nid}: keywords=[${s.keywords.join(", ")}] optional=[${
      s.optionalKeywords.join(", ")
    }] types=[${s.keywordTypes.join(", ")}] flags=[${s.flags.join(", ")}]`;
  };
  const rm = map.get("remove_item");
  const mv = map.get("move_item");
  return [
    fmt("give_item"),
    `${fmt("remove_item")} → order=${removeOrder(rm)}`,
    `${fmt("move_item")} → take=${moveItemUsable(mv) ? "move_item" : "remove+give"}`,
  ].join("\n");
}

export function formatRemoveItem(
  unit: string,
  itemNid: string,
  order: RemoveItemArgOrder,
  flags: string[] = [],
): string | null {
  const suffix = flags.includes("no_banner") ? ";no_banner" : "";
  if (order === "unit-item") return `remove_item;${unit};${itemNid}${suffix}`;
  if (order === "item-unit") return `remove_item;${itemNid};${unit}${suffix}`;
  return null;
}

export function formatMoveItem(
  giver: string,
  receiver: string,
  itemNid: string,
): string {
  return `move_item;${giver};${receiver};${itemNid}`;
}

export async function buildItemTransferCommands(
  transfer: ItemTransfer,
): Promise<{ commands: string[]; warning?: string }> {
  const commands: string[] = [];
  if (!transfer.itemNid || transfer.action === "none") return { commands };

  if (transfer.action === "give") {
    if (transfer.to) {
      commands.push(`give_item;${transfer.to};${transfer.itemNid}`);
    }
    return { commands };
  }

  // take
  const map = await loadSignatures();

  // Предпочитаем атомарный move_item: предмет не дублируется и не плодит баннеры.
  if (transfer.from && transfer.to && moveItemUsable(map.get("move_item"))) {
    commands.push(formatMoveItem(transfer.from, transfer.to, transfer.itemNid));
    return { commands };
  }

  const rm = map.get("remove_item");
  const order = removeOrder(rm);
  let warning: string | undefined;
  if (transfer.from) {
    const line = formatRemoveItem(
      transfer.from,
      transfer.itemNid,
      order,
      rm?.flags ?? [],
    );
    if (line) commands.push(line);
    else {
      warning =
        `remove_item signature not recognized (keywords=[${
          (rm?.keywords ?? []).join(", ")
        }]) — item ${transfer.itemNid} was NOT removed from ${transfer.from}`;
    }
  }
  if (transfer.to) {
    // no_choice: при полном инвентаре предмет уйдёт в конвой, а не откроет
    // меню выброса посреди катсцены.
    commands.push(`give_item;${transfer.to};${transfer.itemNid};no_choice`);
  }
  return { commands, warning };
}