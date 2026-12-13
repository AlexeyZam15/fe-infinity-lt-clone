import type { Character, WeaponExperienceTuple } from "@/types/game";

// ============================================================================
// Общие хелперы отображения юнитов (панель + обе модалки)
// ============================================================================

export const STAT_KEYS = [
  "HP", "STR", "MAG", "SKL", "SPD", "LCK", "DEF", "RES", "CON", "MOV",
] as const;

/** Iron_Axe → "Iron Axe" (camelCase/пробелы не трогаем) */
export function prettifyNid(nid: string): string {
  return nid.replace(/_/g, " ").trim();
}

// Ранги владения оружием (Lex Talionis / FE8): E=1, D=31, C=71, B=121, A=181, S=251
const RANK_THRESHOLDS: [number, string][] = [
  [251, "S"], [181, "A"], [121, "B"], [71, "C"], [31, "D"], [1, "E"],
];

export function weaponRankLetter(value: number): string | null {
  for (const [threshold, letter] of RANK_THRESHOLDS) {
    if (value >= threshold) return letter;
  }
  return null;
}

export function getUsableWeaponRanks(
  wexp?: Record<string, WeaponExperienceTuple> | null,
): { weapon: string; rank: string; value: number }[] {
  if (!wexp) return [];
  const result: { weapon: string; rank: string; value: number }[] = [];
  for (const [weapon, tuple] of Object.entries(wexp)) {
    if (weapon === "Default" || !Array.isArray(tuple)) continue;
    const [usable, value] = tuple;
    if (!usable || typeof value !== "number" || value <= 0) continue;
    const rank = weaponRankLetter(value);
    if (rank) result.push({ weapon, rank, value });
  }
  return result.sort((a, b) => b.value - a.value);
}

// ============================================================================
// Раса: вывод ТОЛЬКО из сгенерированных текстов персонажа. Данные портрета
// (portraitMetadata.species) намеренно НЕ используются — арт может не совпадать
// с лором персонажа.
//
// 🆕 Два фикса против «человек записан в орки»:
//  1. Поля сканируются ПО ОТДЕЛЬНОСТИ в порядке само-описания
//     (physicalDescription → inGameDescription → desc → backstory →
//     personality → fullName), а не одним склеенным текстом. Явное
//     «A human soldier» в physicalDescription больше не проигрывает
//     упоминанию вражеского клана в backstory.
//  2. Контекст-фильтр: совпадение засчитывается только если это НЕ упоминание
//     чужой/вражеской расы («contemptuous of orks», «fought the Goff clan»,
//     «scarred by ork blades»). Иначе — пропускаем.
// Порядок внутри поля: от специфичного к общему (Grot раньше Orc).
// Ничего не найдено → undefined (строка Race скрывается).
// ============================================================================
const RACE_PATTERNS: [RegExp, string][] = [
  [/\bhobgoblins?\b/i, "Hobgoblin"],
  [/\bgoblins?\b/i, "Goblin"],
  [/\bsnotlings?\b/i, "Snotling"],
  [/\bgrots?\b/i, "Grot"],
  [/\bsquigs?\b/i, "Squig"],
  [/\bwarboss(es)?\b/i, "Ork (Warboss)"],
  [/\bnobs?\b/i, "Ork (Nob)"],
  [/\bmekboyz?\b|\bmeks?\b/i, "Ork (Mek)"],
  [/\bgoffs?\b/i, "Ork (Goff)"],
  [/\borks?\b/i, "Ork"],
  [/\borcs?\b/i, "Orc"],
  [/\bogryns?\b/i, "Ogryn"],
  [/\bogres?\b/i, "Ogre"],
  [/\btrolls?\b/i, "Troll"],
  [/\bdwar(f|ves|ven)\b/i, "Dwarf"],
  [/\bel(f|ves|ven)\b/i, "Elf"],
  [/\bgnomes?\b/i, "Gnome"],
  [/\bhalflings?\b/i, "Halfling"],
  [/\bkobolds?\b/i, "Kobold"],
  [/\blizard(men|man|folk)\b/i, "Lizardman"],
  [/\bdragonborn\b/i, "Dragonborn"],
  [/\bdemons?\b/i, "Demon"],
  [/\btieflings?\b/i, "Tiefling"],
  [/\bvampires?\b/i, "Vampire"],
  [/\bwerewol(f|ves)\b/i, "Werewolf"],
  [/\bbeastkin\b/i, "Beastkin"],
  [/\bandroids?\b/i, "Android"],
  [/\bcyborgs?\b/i, "Cyborg"],
  [/\bautomatons?\b/i, "Automaton"],
  [/\brobots?\b/i, "Robot"],
  [/\bhumans?\b/i, "Human"],
];

// Глобальные версии для перебора всех совпадений (а не только первого).
const RACE_PATTERNS_GLOBAL: [RegExp, string][] = RACE_PATTERNS.map(([p, label]) => [
  new RegExp(p.source, p.flags.includes("g") ? p.flags : p.flags + "g"),
  label,
]);

// Маркеры «чужой расы» в окне ПЕРЕД совпадением (в той же клаузе, ≤36 символов).
const HOSTILE_BEFORE =
  /\b(?:against|versus|vs\.?|anti-?|hates?|hatred|contemptuous|despis\w*|curs(?:es?|ing)|purg(?:es?|ing|ation)|burn(?:s|ed|ing)|kill(?:s|ed|ing)|slay(?:s|ing)?|slaughter\w*|hunt(?:s|ed|ing)?|fight(?:s|ing)?|fought|battl(?:es?|ing)|war(?:s)?\s+(?:with|on|against)|crusade\s+against|cleans(?:es?|ing)|exterminat\w*|veteran\s+of\s+the|scarred\s+(?:from|by)|scars?\s+(?:from|by))\b[^.!?;]{0,36}$/i;
// «by/from/among (+the)» вплотную перед расой = источник/окружение, не сам персонаж.
const ADJACENT_OTHER_BEFORE = /\b(?:by|from|among)\s+(?:the\s+)?[^.!?;]{0,10}$/i;
// Коллективные вражеские слова сразу ПОСЛЕ расы («Goff clan», «ork horde»).
const OTHER_AFTER =
  /^\s*(?:clan|horde|waaagh|warband|tribe|army|forces|invasion|onslaught|assault|raids?|attacks?|purges?)\b/i;

/** Ищет расу в ОДНОМ поле, отбрасывая упоминания чужой/вражеской расы. */
function raceFromField(text: string): string | undefined {
  for (const [pattern, label] of RACE_PATTERNS_GLOBAL) {
    pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const before = text.slice(Math.max(0, start - 60), start);
      const after = text.slice(end, end + 24);
      if (HOSTILE_BEFORE.test(before)) continue;
      if (ADJACENT_OTHER_BEFORE.test(before)) continue;
      if (OTHER_AFTER.test(after)) continue;
      return label;
    }
  }
  return undefined;
}

export function inferRace(character: Character): string | undefined {
  // Порядок = приоритет само-описания. Первое поле с уверенным совпадением wins.
  const fields = [
    character.characterIdea?.physicalDescription,
    character.characterIdea?.inGameDescription,
    character.unitData?.desc,
    character.characterIdea?.backstory,
    character.characterIdea?.personality,
    character.characterIdea?.fullName,
  ];
  for (const field of fields) {
    if (!field) continue;
    const race = raceFromField(field);
    if (race) return race;
  }
  return undefined;
}

/** Стены/пни — технические юниты уровня, не показываем в ростере */
export function isObstacleKlass(klass?: string | null): boolean {
  if (!klass) return false;
  return /^(wall|snag)\d*$/i.test(klass.trim());
}

/** База для прямых URL к бэкенду (Electron file:// → абсолютный localhost) */
export function getApiBase(): string {
  const isFileProtocol =
    typeof window !== "undefined" && window.location.protocol === "file:";
  return isFileProtocol ? "http://localhost:8000" : "";
}

/** Портрет дженерика = иконка класса из icons80 (как в движке) */
export function classPortraitUrl(
  klass: string,
  projectDirectory: string,
  sessionVersion: number,
): string {
  return `${getApiBase()}/portraits/_class.png?klass=${encodeURIComponent(klass)}&project=${encodeURIComponent(projectDirectory)}&v=${sessionVersion}`;
}

/** Портрет именованного юнита (резолв через units.json на сервере) */
export function unitPortraitUrl(nid: string, sessionVersion: number): string {
  const encoded = encodeURIComponent(nid);
  return `${getApiBase()}/portraits/${encoded}.png?unitNid=${encoded}&v=${sessionVersion}`;
}

export function levelRangeLabel(levels: number[]): string {
  const nums = levels.filter((n) => typeof n === "number" && !isNaN(n));
  if (nums.length === 0) return "";
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  return min === max ? `Lv. ${min}` : `Lv. ${min}–${max}`;
}

export function chapterLabel(n: number): string {
  return n === 0 ? "Prologue" : `Ch. ${n}`;
}

export function tierLabel(tier?: number): string {
  if (tier === undefined || tier === null) return "";
  if (tier === 0) return "Special";
  if (tier === 1) return "Base class";
  return "Promoted";
}

export function teamLabel(team: string): string {
  if (team === "player") return "PLAYER";
  if (team === "enemy") return "ENEMY";
  if (team === "other") return "ALLIED";
  return team.toUpperCase();
}