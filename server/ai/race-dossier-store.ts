import { ensureDirSync } from "@std/fs";
import { join } from "@std/path";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { RACE_CANON_REV, type RaceDossier, type RaceDossierEntry } from "@/ai/types/race-dossier.ts";

// ============================================================================
// 🆕 Дисковый кэш видовых канонов: server/data/race-dossiers/<gameNid>.json
//
// ПОЧЕМУ НЕ В БД: worldSummary/games парсятся схемой и не должны обрастать
// новыми полями; файл-кэш повторяет паттерн generated-portraits/pending-chapters,
// НЕ входит в граф модулей (deno --watch не рестартит сервер) и переживает рестарт.
//
// ПОЧЕМУ СИНХРОННОЕ ЧТЕНИЕ: refreshDossierSnapshot вызывается на границе чтения
// и обязан оставаться дешёвым — без LLM и без async.
//
// 🆕 ВОЛНА 15 — ВСЕЛЕННАЯ КАК ЧАСТЬ КЛЮША КЭША:
//   • файл помнит текущую вселенную игры (`universe`), её ставит noteGameUniverse;
//   • запись помнит вселенную и ревизию, на которых была создана;
//   • getCachedRaceEntry отдаёт ТОЛЬКО свежую запись (rev совпал + вселенная
//     совпала). Legacy-записи без штампа = устаревшие → undefined.
// Это лечит «грот 40k с шеей быка»: pre-universe канон больше не может быть
// молча подставлен в промпт, ensureRaceDossier его перегенерирует.
//
// getStoredRaceEntry — сырая запись без фильтра свежести (нужна как фоллбэк,
// если LLM упал: лучше старый канон, чем никакой).
// ============================================================================

const DIR = getPathWithinServer("data/race-dossiers");

interface RaceFile {
  version: 1;
  updatedAt: number;
  /** 🆕 Вселенная игры (label канона); null = франшиза не определена. */
  universe?: string | null;
  races: Record<string, RaceDossierEntry>;
}

const memory = new Map<string, RaceFile>();

/** 'Ork (Goff-blooded)' → 'ork'; 'Orcs' → 'ork'; 'Gretchin' → 'grot'; '' → ''. */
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
    "ork-boy": "ork",
    "ork-nob": "ork",
    "ork-warboss": "ork",
    grot: "grot",
    gretchin: "grot",
    gretchen: "grot",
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
      file = {
        version: 1,
        updatedAt: Number(parsed.updatedAt) || 0,
        universe: typeof parsed.universe === "string" ? parsed.universe : (parsed.universe === null ? null : undefined),
        races: parsed.races,
      };
    }
  } catch {
    // файла нет / битый — начинаем с пустого, это не ошибка
  }
  memory.set(gameNid, file);
  return file;
}

function saveGame(gameNid: string, file: RaceFile): void {
  file.updatedAt = Date.now();
  try {
    ensureDirSync(DIR);
    const final = pathFor(gameNid);
    const tmp = `${final}.tmp`;
    Deno.writeTextFileSync(tmp, JSON.stringify(file, null, 2));
    Deno.renameSync(tmp, final);
  } catch (err) {
    console.warn(
      `[race-dossier] cache write failed for ${gameNid}:`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * 🆕 Свежесть записи: ревизия правил совпала, штамп вселенной есть и (если
 * вселенная известна вызывающему/файлу) совпадает с ней.
 */
function entryIsFresh(entry: RaceDossierEntry, wanted?: string | null): boolean {
  if (entry.canonRev !== RACE_CANON_REV) return false;
  if (!("universe" in entry)) return false; // legacy до волны 15
  if (wanted === undefined) return true;
  return (entry.universe ?? null) === (wanted ?? null);
}

/** 🆕 Сырая запись БЕЗ фильтра свежести (фоллбэк при провале LLM). */
export function getStoredRaceEntry(gameNid?: string, race?: string): RaceDossierEntry | undefined {
  const key = raceKeyOf(race);
  if (!gameNid || !key) return undefined;
  const entry = loadGame(gameNid).races[key];
  return entry?.dossier ? entry : undefined;
}

/**
 * Запись кэша (или undefined). Синхронно, безопасно для read path.
 * 🆕 universe: явная вселенная вызывающего; undefined = взять вселенную файла.
 * Устаревшая/legacy запись НЕ отдаётся — вызывающий обязан перегенерировать.
 */
export function getCachedRaceEntry(
  gameNid?: string,
  race?: string,
  universe?: string | null,
): RaceDossierEntry | undefined {
  const key = raceKeyOf(race);
  if (!gameNid || !key) return undefined;
  const file = loadGame(gameNid);
  const entry = file.races[key];
  if (!entry?.dossier) return undefined;
  const wanted = universe === undefined ? file.universe : universe;
  return entryIsFresh(entry, wanted) ? entry : undefined;
}

/** Только канон — то, что нужно сборщику/роутам. */
export function getCachedRaceDossier(
  gameNid?: string,
  race?: string,
  universe?: string | null,
): RaceDossier | undefined {
  return getCachedRaceEntry(gameNid, race, universe)?.dossier;
}

export function listRaceEntries(gameNid?: string): Record<string, RaceDossierEntry> {
  if (!gameNid) return {};
  return { ...loadGame(gameNid).races };
}

/** 🆕 Запоминает вселенную игры (идемпотентно, пишет только при изменении). */
export function noteGameUniverse(gameNid: string | undefined, universe: string | null): void {
  if (!gameNid) return;
  const file = loadGame(gameNid);
  if (file.universe === universe) return;
  file.universe = universe;
  saveGame(gameNid, file);
}

/** Атомарная запись (tmp + rename) + обновление памяти. Не бросает наружу. */
export function putRaceEntry(gameNid: string, race: string, entry: RaceDossierEntry): void {
  const key = raceKeyOf(race) || entry.key;
  if (!gameNid || !key) return;
  const file = loadGame(gameNid);
  file.races[key] = { ...entry, key };
  saveGame(gameNid, file);
}