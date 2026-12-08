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
  tags?: string[];
  bases?: any;
  growths?: any;
  [key: string]: any;
}

export interface Character {
  characterIdea: CharacterIdea;
  unitData: UnitData;
  portraitMetadata: PortraitMetadata;
  introducedInChapter?: number;
}

export interface DeadCharacterRecord {
  characterNid: string;
  firstName: string;
  chapter: number;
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

export interface Chapter {
  number: number;
  title: string;
  level: Level;
  events: Event[];
  newCharacters?: Character[];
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