import { Game } from "@/types/game.ts";
import { db } from "./connection.ts";
import { initializeDatabase } from "./init.ts";
// 🆕 Авто-обновление портретных промптов на границе чтения БД:
// промпт пересобирается ДЕТЕРМИНИРОВАННО (без LLM) из полей досье + tone игры
// при каждом чтении. Старые сохранённые промпты (атлас-спека 128×112) больше
// нигде не используются — ни в спойлере, ни в Copy prompt, ни в генерации.
// Модуль чистый (type-only импорт типа досье), циклических зависимостей нет.
import { normalizeGameDossiers } from "@/ai/build-portrait-prompt.ts";

/**
 * Insert a Game into the database.
 * If a row with the same nid already exists, this query will REPLACE it.
 */
export function insertGame(game: Game): void {
  const chaptersJson = JSON.stringify(game.chapters);
  const charactersJson = JSON.stringify(game.characters);
  const usedPortraitsJson = JSON.stringify(game.usedPortraits);
  const worldSummaryJson = game.worldSummary
    ? JSON.stringify(game.worldSummary)
    : "";
  const initialGameIdeaJson = game.initialGameIdea
    ? JSON.stringify(game.initialGameIdea)
    : "";
  const previousChapterMusicJson = game.previousChapterMusic
    ? JSON.stringify(game.previousChapterMusic)
    : "[]";
  const narrativeOverviewValue = game.narrativeOverview ?? null;
  const originalTitleValue = game.originalTitle ?? null;

  // Ensure columns exist (auto-migration for older DBs)
  try {
    db.query(`ALTER TABLE games ADD COLUMN narrative_overview TEXT`);
  } catch (_) {
    // column already exists, ignore
  }
  try {
    db.query(`ALTER TABLE games ADD COLUMN original_title TEXT`);
  } catch (_) {
    // column already exists, ignore
  }

  db.query(
    `
      INSERT OR REPLACE INTO games (
        nid,
        title,
        original_title,
        directory,
        description,
        narrative_overview,
        tone,
        chapters,
        characters,
        used_portraits,
        world_summary,
        initial_game_idea,
        dead_characters,
        previous_chapter_music
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      game.nid,
      game.title,
      originalTitleValue,
      game.directory,
      game.description,
      narrativeOverviewValue,
      game.tone,
      chaptersJson,
      charactersJson,
      usedPortraitsJson,
      worldSummaryJson,
      initialGameIdeaJson,
      JSON.stringify(game.deadCharacters ?? []),
      previousChapterMusicJson,
    ]
  );
}

/**
 * Fetch original_title separately so we don't have to touch the fragile
 * positional tuple SELECTs below.
 */
function getOriginalTitle(nid: string): string | undefined {
  try {
    const rows = db.query<[string | null]>(
      "SELECT original_title FROM games WHERE nid = ? LIMIT 1",
      [nid]
    );
    return rows[0]?.[0] ?? undefined;
  } catch (_) {
    return undefined; // column doesn't exist yet in an old DB
  }
}

function getOriginalTitlesMap(): Map<string, string> {
  const map = new Map<string, string>();
  try {
    const rows = db.query<[string, string | null]>(
      "SELECT nid, original_title FROM games"
    );
    for (const [nid, ot] of rows) {
      if (ot) map.set(nid, ot);
    }
  } catch (_) {
    // column doesn't exist yet in an old DB
  }
  return map;
}

/**
 * Retrieve a Game by its nid.
 */
export function getGameByNid(nid: string): Game | null {
  // Try to select with narrative_overview; fallback if column missing
  let query: any[];
  let hasNarrativeColumn = true;
  try {
    query = db.query<
      [
        string, string, string, string, string, string,
        string, string, string, string, string, string, string?
      ]
    >(
      "SELECT nid, title, directory, description, narrative_overview, tone, chapters, characters, used_portraits, world_summary, initial_game_idea, dead_characters, previous_chapter_music FROM games WHERE nid = ? LIMIT 1",
      [nid]
    );
  } catch (_) {
    hasNarrativeColumn = false;
    query = db.query<
      [string, string, string, string, string, string, string, string, string?, string?, string?, string?]
    >(
      "SELECT nid, title, directory, description, tone, chapters, characters, used_portraits, world_summary, initial_game_idea, dead_characters, previous_chapter_music FROM games WHERE nid = ? LIMIT 1",
      [nid]
    );
  }

  if (query.length === 0) {
    return null;
  }

  let dbNid: string, dbTitle: string, dbDirectory: string, dbDescription: string;
  let dbNarrativeOverview: string | null | undefined = null;
  let dbTone: string, dbChaptersJson: string, dbCharactersJson: string;
  let dbUsedPortraitsJson: string, dbWorldSummaryJson: string | undefined;
  let dbInitialGameIdeaJson: string | undefined, dbDeadCharactersJson: string | undefined;
  let dbPreviousChapterMusicJson: string | undefined;

  if (hasNarrativeColumn) {
    const row = (query as any)[0] as [string, string, string, string, string, string, string, string, string, string, string, string, string?];
    [
      dbNid, dbTitle, dbDirectory, dbDescription, dbNarrativeOverview, dbTone,
      dbChaptersJson, dbCharactersJson, dbUsedPortraitsJson, dbWorldSummaryJson,
      dbInitialGameIdeaJson, dbDeadCharactersJson, dbPreviousChapterMusicJson,
    ] = row;
  } else {
    const row = (query as any)[0] as [string, string, string, string, string, string, string, string, string?, string?, string?, string?];
    [
      dbNid, dbTitle, dbDirectory, dbDescription, dbTone,
      dbChaptersJson, dbCharactersJson, dbUsedPortraitsJson, dbWorldSummaryJson,
      dbInitialGameIdeaJson, dbDeadCharactersJson, dbPreviousChapterMusicJson,
    ] = row;
  }

  let chapters = [];
  let characters = [];
  try { chapters = JSON.parse(dbChaptersJson) || []; } catch { chapters = []; }
  try { characters = JSON.parse(dbCharactersJson) || []; } catch { characters = []; }

  let usedPortraits: string[] = [];
  try {
    const parsed = JSON.parse(dbUsedPortraitsJson) || [];
    usedPortraits = Array.isArray(parsed) ? parsed : [];
  } catch { usedPortraits = []; }

  let worldSummary = undefined;
  try { if (dbWorldSummaryJson) worldSummary = JSON.parse(dbWorldSummaryJson); } catch (_) {}

  let initialGameIdea = undefined;
  try { if (dbInitialGameIdeaJson) initialGameIdea = JSON.parse(dbInitialGameIdeaJson); } catch (_) {}

  let deadCharacters = [];
  try {
    if (dbDeadCharactersJson) {
      const parsedDc = JSON.parse(dbDeadCharactersJson);
      if (Array.isArray(parsedDc)) deadCharacters = parsedDc;
    }
  } catch (_) {}

  let previousChapterMusic: string[][] = [];
  try {
    if (dbPreviousChapterMusicJson) {
      const parsedMusic = JSON.parse(dbPreviousChapterMusicJson);
      if (Array.isArray(parsedMusic)) previousChapterMusic = parsedMusic;
    }
  } catch (_) {}

  const game: Game = {
    nid: dbNid,
    title: dbTitle,
    originalTitle: getOriginalTitle(dbNid),
    directory: dbDirectory,
    description: dbDescription,
    narrativeOverview: dbNarrativeOverview ?? undefined,
    tone: dbTone,
    chapters,
    characters,
    usedPortraits,
    deadCharacters,
    worldSummary,
    initialGameIdea,
    previousChapterMusic,
  };

  // 🆕 Промпты досье пересобираются из полей + tone при каждом чтении:
  // старые атлас-промпты в БД автоматически заменяются без Regenerate и без LLM.
  return normalizeGameDossiers(game);
}

/**
 * Retrieve all Games.
 */
export function getAllGames(): Game[] {
  let rows: any[];
  let hasNarrativeColumn = true;
  try {
    rows = db.query<any[]>(
      "SELECT nid, title, directory, description, narrative_overview, tone, chapters, characters, used_portraits, world_summary, initial_game_idea, dead_characters, previous_chapter_music FROM games"
    );
  } catch (_) {
    hasNarrativeColumn = false;
    rows = db.query<any[]>(
      "SELECT nid, title, directory, description, tone, chapters, characters, used_portraits, world_summary, initial_game_idea, dead_characters, previous_chapter_music FROM games"
    );
  }

  const games: Game[] = [];
  const originalTitles = getOriginalTitlesMap();
  for (const row of rows) {
    let dbNid: string, dbTitle: string, dbDirectory: string, dbDescription: string;
    let dbNarrativeOverview: string | null | undefined = null;
    let dbTone: string, dbChaptersJson: string, dbCharactersJson: string;
    let dbUsedPortraitsJson: string, dbWorldSummaryJson: any;
    let dbInitialGameIdeaJson: any, dbDeadCharactersJson: any;
    let dbPreviousChapterMusicJson: any;

    if (hasNarrativeColumn) {
      [
        dbNid, dbTitle, dbDirectory, dbDescription, dbNarrativeOverview, dbTone,
        dbChaptersJson, dbCharactersJson, dbUsedPortraitsJson, dbWorldSummaryJson,
        dbInitialGameIdeaJson, dbDeadCharactersJson, dbPreviousChapterMusicJson,
      ] = row;
    } else {
      [
        dbNid, dbTitle, dbDirectory, dbDescription, dbTone,
        dbChaptersJson, dbCharactersJson, dbUsedPortraitsJson, dbWorldSummaryJson,
        dbInitialGameIdeaJson, dbDeadCharactersJson, dbPreviousChapterMusicJson,
      ] = row;
    }

    let chapters = [];
    let characters = [];
    try { chapters = JSON.parse(dbChaptersJson) || []; } catch { chapters = []; }
    try { characters = JSON.parse(dbCharactersJson) || []; } catch { characters = []; }

    let usedPortraits: string[] = [];
    try {
      const parsed = JSON.parse(dbUsedPortraitsJson) || [];
      usedPortraits = Array.isArray(parsed) ? parsed : [];
    } catch { usedPortraits = []; }

    let worldSummary = undefined;
    try { if (dbWorldSummaryJson) worldSummary = JSON.parse(dbWorldSummaryJson); } catch (_) {}

    let initialGameIdea = undefined;
    try { if (dbInitialGameIdeaJson) initialGameIdea = JSON.parse(dbInitialGameIdeaJson); } catch (_) {}

    let deadCharacters = [];
    try {
      if (dbDeadCharactersJson) {
        const parsedDc = JSON.parse(dbDeadCharactersJson);
        if (Array.isArray(parsedDc)) deadCharacters = parsedDc;
      }
    } catch (_) {}

    let previousChapterMusic: string[][] = [];
    try {
      if (dbPreviousChapterMusicJson) {
        const parsedMusic = JSON.parse(dbPreviousChapterMusicJson);
        if (Array.isArray(parsedMusic)) previousChapterMusic = parsedMusic;
      }
    } catch (_) {}

    const game: Game = {
      nid: dbNid,
      title: dbTitle,
      originalTitle: originalTitles.get(dbNid),
      directory: dbDirectory,
      description: dbDescription,
      narrativeOverview: dbNarrativeOverview ?? undefined,
      tone: dbTone,
      chapters,
      characters,
      usedPortraits,
      worldSummary,
      initialGameIdea,
      deadCharacters,
      previousChapterMusic,
    };

    // 🆕 Та же авто-нормализация промптов, что и в getGameByNid.
    games.push(normalizeGameDossiers(game));
  }
  return games;
}

/**
 * Remove a game by its nid.
 */
export function removeGameByNid(nid: string): void {
  db.query("DELETE FROM games WHERE nid = ?", [nid]);
}

if (import.meta.main) {
  initializeDatabase();

  const exampleGame: Game = {
    nid: "example-game",
    title: "Example Only Games Table",
    tone: "example",
    directory: "_example.ltproj",
    description: "Just an example to test storing games.",
    narrativeOverview: "Extended narrative overview for testing.",
    chapters: [],
    characters: [],
    usedPortraits: [],
    previousChapterMusic: [],
  };
  insertGame(exampleGame);

  const retrieved = getGameByNid("example-game");
  console.log("Retrieved Game:", retrieved);
}