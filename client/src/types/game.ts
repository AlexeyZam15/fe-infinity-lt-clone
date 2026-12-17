// ============================================================================
// Portrait & Character types (aligned with server/types)
// ============================================================================

export type FirstSeenAs =
  | "ally"
  | "allied NPC"
  | "enemy non-boss"
  | "boss"
  | "non-playable character";

export interface PortraitMetadata {
  gender: string;
  age: string;
  hairColor: string;
  eyeColor: string;
  vibe: string;
  clothing: string;
  originalName: string;
  headgear?: string;
  facialHair?: string;
  accessories?: string;
  // Нечеловеческие признаки (есть не у всех портретов — старые human-портреты
  // этих полей не имеют; раса в таком случае выводится из описаний персонажа)
  species?: string;
  skinColor?: string;
  distinctiveFeatures?: string;
  blinkingOffset: [number, number];
  smilingOffset: [number, number];
}

export interface CharacterIdea {
  firstName: string;
  fullName?: string;
  gender: "male" | "female";
  age?: string;
  personality?: string;
  role?: string;
  description?: string;
  backstory?: string;
  motivation?: string;
  firstSeenAs?: FirstSeenAs;
  affinity?: string;
  classDirection?: string;
  physicalDescription?: string;
  inGameDescription?: string;
  deathQuote?: string;
  [key: string]: any;
}

// 🆕 Подробное AI-досье внешности (канон EN; перевод — display-only копия).
// Волна 12: поля плотные (не «≤12 слов»), добавлены race / raceTraits / expression,
// palette — 6 записей "#RRGGBB name".
// ⚠️ Новые поля ОПЦИОНАЛЬНЫ: старые досье в БД их не имеют до дозаливки
// (backfillDossierRace на сервере) или до Regenerate.
export interface AppearanceDossier {
  summary: string;
  /** 🆕 Имя расы (ключ общего видового канона мира). */
  race?: string;
  /** 🆕 Видовая анатомия (не индивидуальные черты). */
  raceTraits?: string;
  face: string;
  /** 🆕 Взгляд/рот/эмоция (поза 3/4-left задаётся сервером). */
  expression?: string;
  build: string;
  skin: string;
  hair: string;
  eyes: string;
  clothing: string;
  accessories: string;
  distinctiveFeatures: string;
  palette: string;
  vibe: string;
  portraitPrompt: string;
}

// 🆕 Видовой канон РАСЫ: один на (мир, раса), общий для всех её персонажей.
// Хранится на сервере в data/race-dossiers/<gameNid>.json, приходит в ответе
// POST /appearance-dossier. В промпт входит блоком RACE: перед SKIN/HAIR/WEAR.
export interface RaceDossier {
  race: string;
  summary: string;
  anatomy: string;
  skin: string;
  hair: string;
  eyes: string;
  marks: string;
  palette: string;
  renderNotes: string;
}

// [Usable, Starting Exp, Max Exp]. Ранги: E=1, D=31, C=71, B=121, A=181, S=251
export type WeaponExperienceTuple = [boolean | number, number, number];

export interface UnitData {
  nid: string;
  name?: string;
  desc?: string;
  klass?: string;
  faction?: string;
  level?: number;
  portrait_nid?: string;
  variant?: string | null;
  starting_items?: [string, boolean][];
  starting_skills?: string[];
  learned_skills?: string[];
  tags?: string[];
  bases?: Record<string, number>;
  growths?: Record<string, number>;
  stat_cap_modifiers?: Record<string, number>;
  wexp_gain?: Record<string, WeaponExperienceTuple>;
  affinity?: string | null;
  [key: string]: any;
}

export interface Character {
  characterIdea: CharacterIdea;
  unitData: UnitData;
  portraitMetadata: PortraitMetadata;
  introducedInChapter?: number;
  // 🆕 Display-only перевод лора (канон characterIdea остаётся английским)
  characterIdea_translated?: Partial<CharacterIdea>;
  characterIdea_translated_lang?: string;
  // 🆕 AI-досье внешности + перевод
  appearanceDossier?: AppearanceDossier;
  appearanceDossier_translated?: Partial<AppearanceDossier>;
  appearanceDossier_lang?: string;
}

// ⚠️ Сервер исторически хранит {name, role}, клиентские записи — {characterNid,
// firstName, chapter, cause}. Все поля опциональны, резолв tolerant.
export interface DeadCharacterRecord {
  characterNid?: string;
  firstName?: string;
  name?: string;
  role?: string;
  chapter?: number;
  cause?: string;
}

// ============================================================================
// World & Story (phase 1 generation artifacts)
// ============================================================================

export interface WorldSummary {
  worldName: string;
  description: string;
  worldName_translated?: string;
  description_translated?: string;
}

// ============================================================================
// Game
// ============================================================================

export interface Game {
  nid: string;
  title: string;
  originalTitle?: string;
  directory: string;
  description: string;
  narrativeOverview?: string;
  tone: string;
  chapters: Chapter[];
  characters: Character[];
  usedPortraits: string[];
  worldSummary?: WorldSummary;
  initialGameIdea?: {
    backstory?: string;
    backstory_translated?: string;
    characterIdeas?: CharacterIdea[];
    plotDirections?: string[];
    plotDirections_translated?: string[];
    additionalNotes?: string;
    additionalNotes_translated?: string;
  };
  deadCharacters?: DeadCharacterRecord[];
  previousChapterMusic?: string[][];
}

// ============================================================================
// Chapter & Level
// ============================================================================

export interface EnemyFactionInfo {
  nid: string;
  name: string;
  desc?: string;
  icon_nid?: string;
}

export interface Chapter {
  number: number;
  title: string;
  level: Level;
  events: Event[];
  newCharacters?: Character[];
  enemyFaction?: EnemyFactionInfo;
  idea?: any;
  tilemap?: any;
}

export interface Level {
  nid: string;
  name: string;
  tilemap: string;
  bg_tilemap: string | null;
  party: string;
  music: Music;
  objective: Objective;
  roam: boolean;
  roam_unit: string | null;
  go_to_overworld: boolean;
  should_record: boolean;
  tags?: string[];
  units: Unit[];
  regions: any[];
  unit_groups: UnitGroup[];
  ai_groups: any[];
}

export interface Music {
  player_phase: string | null;
  enemy_phase: string | null;
  other_phase: string | null;
  enemy2_phase: string | null;
  player_battle: string | null;
  enemy_battle: string | null;
  other_battle: string | null;
  enemy2_battle: string | null;
}

export interface Objective {
  simple: string;
  win: string;
  loss: string;
}

export interface Unit {
  nid: string;
  team: string;
  ai: string;
  roam_ai: string | null;
  ai_group: string | null;
  starting_position: [number, number] | null;
  starting_traveler: null;
  generic: boolean;
  variant?: string | null;
  level?: number;
  klass?: string;
  faction?: string;
  starting_items?: [string, boolean][];
  starting_skills?: string[];
  name?: string;
  desc?: string;
  portrait_nid?: string;
}

export interface UnitGroup {
  nid: string;
  units: string[];
  positions: Record<string, [number, number]>;
}

export interface Event {
  name: string;
  trigger: string;
  level_nid: string;
  condition: string;
  commands: any[];
  only_once: boolean;
  priority: number;
  _source: string[];
}

// ============================================================================
// Class info & project roster (GET /game-roster)
// ============================================================================

export interface ClassInfo {
  nid: string;
  name: string;
  desc?: string;
  tier?: number;
  movement_group?: string | null;
  max_level?: number;
  bases?: Record<string, number>;
  growths?: Record<string, number>;
  max_stats?: Record<string, number>;
  wexp_gain?: Record<string, WeaponExperienceTuple>;
  learned_skills?: [number, string][];
  promotes_from?: string | string[] | null;
  turns_into?: string[];
  tags?: string[];
  icon_nid?: string | null;
  icon_index?: [number, number];
}

export interface GameRoster {
  units: UnitData[];
  classes: ClassInfo[];
  // 🆕 Метаданные ФАКТИЧЕСКИХ портретов из units.json (originalName → metadata).
  // Лечит рассинхрон: БД-снапшот portraitMetadata устаревает после переназначения
  // портрета в редакторе/починке, а units.json — источник правды, как и для игры.
  portraits?: Record<string, PortraitMetadata>;
}