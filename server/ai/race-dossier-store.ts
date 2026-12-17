import { ensureDirSync } from "@std/fs";
import { join } from "@std/path";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import type { RaceDossier, RaceDossierEntry } from "@/ai/types/race-dossier.ts";

// ============================================================================
// 🆕 Дисковый кэш видовых канонов: server/data/race-dossiers/<gameNid>.json
//
// ПОЧЕМУ НЕ В БД: worldSummary/games парсятся схемой и не должны обрастать
// новыми полями; файл-кэш повторяет паттерн generated-portraits/pending-chapters,
// НЕ входит в граф модулей (deno --watch не рестартит сервер) и переживает рестарт.
//
// ПОЧЕМУ СИНХРОННОЕ ЧТЕНИЕ: normalizeGameDossiers вызывается на границе чтения БД
// (getGameByNid / getAllGames) и обязан оставаться чистым и дешёвым — без LLM и
// без async. Один раз прочитанный файл живёт в памяти процесса.
//
// Модуль намеренно НЕ импортирует LLM-цепочку: его тянет db/games.ts через
// build-portrait-prompt.ts, циклов и лишних зависимостей быть не должно.
// ============================================================================

const DIR = getPathWithinServer("data/race-dossiers");

interface RaceFile {
  version: 1;
  updatedAt: number;
  races: Record<string, RaceDossierEntry>;
}

const memory = new Map<string, RaceFile>();

/** 'Ork (Goff-blooded)' → 'ork'; 'Orcs' → 'ork'; '' → ''. */
export function raceKeyOf(race?: string): string {
  const raw = (race ?? "").toLowerCase().trim();
  if (!raw) return "";
  const head = raw.split(/[(,/;:]|\s+[-–—]\s+/)[0].trim();
  let key = head.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!key) return "";

  const ALIAS: Record<string, string> = {
    orc: "ork",
    ork: "ork",
    orruk: "ork",
    grot: "grot",
    goblin: "goblin",
    snotling: "snotling",
    squig: "squig",
    human: "human",
    humie: "human",
    elf: "elf",
    eldar: "elf",
    dwarf: "dwarf",
    squats: "dwarf",
    ogryn: "ogryn",
    ogre: "ogryn",
    troll: "troll",
    lizardman: "lizardman",
    saurus: "lizardman",
    demon: "daemon",
    daemon: "daemon",
    beastman: "beastkin",
    beastkin: "beastkin",
    android: "android",
    automaton: "automaton",
  };

  if (ALIAS[key]) return ALIAS[key];
  if (key.endsWith("s")) {
    const singular = key.slice(0, -1);
    if (ALIAS[singular]) return ALIAS[singular];
  }
  return key;
}

function safeFile(gameNid: string): string {
  return gameNid.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function pathFor(gameNid: string): string {
  return join(DIR, `${safeFile(gameNid)}.json`);
}

function loadGame(gameNid: string): RaceFile {
  const hit = memory.get(gameNid);
  if (hit) return hit;
  let file: RaceFile = { version: 1, updatedAt: 0, races: {} };
  try {
    const parsed = JSON.parse(Deno.readTextFileSync(pathFor(gameNid)));
    if (parsed && typeof parsed === "object" && parsed.races && typeof parsed.races === "object") {
      file = { version: 1, updatedAt: Number(parsed.updatedAt) || 0, races: parsed.races };
    }
  } catch {
    // файла нет / битый — начинаем с пустого, это не ошибка
  }
  memory.set(gameNid, file);
  return file;
}

/** Запись кэша (или undefined). Синхронно, безопасно для DB-read path. */
export function getCachedRaceEntry(gameNid?: string, race?: string): RaceDossierEntry | undefined {
  const key = raceKeyOf(race);
  if (!gameNid || !key) return undefined;
  const entry = loadGame(gameNid).races[key];
  return entry?.dossier ? entry : undefined;
}

/** Только канон — то, что нужно сборщику промпта. */
export function getCachedRaceDossier(gameNid?: string, race?: string): RaceDossier | undefined {
  return getCachedRaceEntry(gameNid, race)?.dossier;
}

export function listRaceEntries(gameNid?: string): Record<string, RaceDossierEntry> {
  if (!gameNid) return {};
  return { ...loadGame(gameNid).races };
}

/** Атомарная запись (tmp + rename) + обновление памяти. Не бросает наружу. */
export function putRaceEntry(gameNid: string, race: string, entry: RaceDossierEntry): void {
  const key = raceKeyOf(race) || entry.key;
  if (!gameNid || !key) return;
  const file = loadGame(gameNid);
  file.races[key] = { ...entry, key };
  file.updatedAt = Date.now();
  try {
    ensureDirSync(DIR);
    const final = pathFor(gameNid);
    const tmp = `${final}.tmp`;
    Deno.writeTextFileSync(tmp, JSON.stringify(file, null, 2));
    Deno.renameSync(tmp, final);
  } catch (err) {
    console.warn(
      `[race-dossier] cache write failed for ${gameNid}/${key}:`,
      err instanceof Error ? err.message : String(err),
    );
  }
}