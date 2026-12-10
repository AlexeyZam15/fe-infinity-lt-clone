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
// Раса: species из portraitMetadata, иначе — вывод из текстов персонажа.
// Старые human-портреты не имеют species, но physicalDescription/backstory
// почти всегда содержат расу ("tiny, pale green Grot", "A manic Mek", ...).
// Порядок: от более специфичных к более общим (Grot раньше Orc и т.д.).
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

export function inferRace(character: Character): string | undefined {
  const species = character.portraitMetadata?.species?.trim();
  if (species) return species.charAt(0).toUpperCase() + species.slice(1);

  const text = [
    character.characterIdea?.physicalDescription,
    character.unitData?.desc,
    character.characterIdea?.inGameDescription,
    character.characterIdea?.backstory,
    character.characterIdea?.personality,
    character.characterIdea?.fullName,
  ]
    .filter(Boolean)
    .join(" \n ");

  for (const [pattern, label] of RACE_PATTERNS) {
    if (pattern.test(text)) return label;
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