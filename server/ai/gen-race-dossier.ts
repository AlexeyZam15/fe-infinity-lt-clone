import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import {
  RaceDossierSchema,
  RACE_DOSSIER_FIELDS,
  type RaceDossier,
  type RaceDossierEntry,
} from "@/ai/types/race-dossier.ts";
import {
  getCachedRaceEntry,
  putRaceEntry,
  raceKeyOf,
} from "@/ai/race-dossier-store.ts";
import { resolveUniverse, universeCanonBlock, universeLabel } from "@/ai/universe-canon.ts";
// ============================================================================
// ОБЩАЯ АНАТОМИЯ ВИДА (и только она) — ОДИН LLM-вызов на (мир, раса).
//
// 🆕 UNIVERSE CANON: вид обязан быть франшизным. Раньше в промпт шли только
// worldName + worldDescription + tone, и «орк» мог получиться толкиновским,
// варкрафтовским или вообще гуманоидом с клыками. Теперь имя вселенной идёт
// отдельной строкой (не выживает в обрезке пересказа, а задаётся явно) плюс
// блок правил биологии вида.
//
// ensureRaceDossier идемпотентен, дедупит параллельные вызовы и умеет
// до-перевести готовый канон. force=true перегенерирует канон (в т.ч. когда
// вселенная игры была уточнена).
// ============================================================================
const FIELD_CHAR_LIMITS: Record<(typeof RACE_DOSSIER_FIELDS)[number], number> = {
  race: 48,
  anatomy: 200,
};

const DANGLING_TAIL =
  /\s+(with|without|of|in|on|at|from|that|which|and|but|or|to|for|by|as|a|an|the)\b[^,;]*$/i;

function compactField(value: string, limit: number): string {
  const s = (value ?? "").trim().replace(/\s+/g, " ");
  if (s.length <= limit) return s;
  let t = s.slice(0, limit);
  let cutAt = -1;
  for (const sep of ["; ", ", "]) {
    const i = t.lastIndexOf(sep);
    if (i >= limit * 0.5) { cutAt = i; break; }
  }
  if (cutAt < 0) {
    const i = t.lastIndexOf(" ");
    if (i >= limit * 0.5) cutAt = i;
  }
  if (cutAt >= 0) t = t.slice(0, cutAt);
  t = t.replace(DANGLING_TAIL, "").replace(/[,;:\s]+$/, "").trim();
  return t || s.slice(0, limit).trim();
}

function compactRace(dossier: RaceDossier): RaceDossier {
  const out = { ...dossier };
  for (const f of RACE_DOSSIER_FIELDS) {
    out[f] = compactField(out[f], FIELD_CHAR_LIMITS[f]);
  }
  return out;
}

function shouldTranslate(lang?: string): boolean {
  return !!lang && lang.trim() !== "" && lang !== "none" && lang !== "en";
}

async function translateRace(
  dossier: RaceDossier,
  lang: string,
): Promise<Partial<RaceDossier> | undefined> {
  const values = RACE_DOSSIER_FIELDS.map((f) => dossier[f]);
  const translated = await translateStrings(values, lang);
  const obj: Record<string, string> = {};
  RACE_DOSSIER_FIELDS.forEach((f, i) => {
    const t = translated[i];
    if (!t || t === dossier[f]) return;
    obj[f] = t;
  });
  return Object.keys(obj).length ? (obj as Partial<RaceDossier>) : undefined;
}

/** Прямая генерация видовой анатомии (без кэша). */
export default async function genRaceDossier({
  race,
  worldName,
  worldDescription,
  tone,
  universe,
}: {
  race: string;
  worldName?: string;
  worldDescription?: string;
  tone?: string;
  /** 🆕 Канон вселенной (иначе детект по миру/описанию/тону). */
  universe?: string;
}): Promise<RaceDossier> {
  const canon = resolveUniverse(universe, worldName, worldDescription, tone);
  const universeBlock = universeCanonBlock(canon, "species");

  const systemMessage = `You are a creature/race concept artist for a tactical RPG.
Describe ONLY the SPECIES-LEVEL ANATOMY shared by EVERY member of this race in THIS world. This exact line will be reused verbatim for every character of the race, so it must contain nothing individual.
Output rules:
- race: canonical short species name (1-3 words).
- anatomy: ONE dense line of comma-separated visual traits, max ~28 words: skull shape, jaw, brow, ears, nose, teeth/tusks, neck and shoulder mass, typical size, plus the species' own hide/skin base tone and texture.
- FORBIDDEN in anatomy: individual scars/marks/tattoos, hairstyle or hair color, eye color, clothing/armor, accessories, hex palettes, personality, clan or faction names, famous individuals.
- The species must look native to this world and consistent with the story tone.
${canon ? `- The species belongs to ${canon.label}: its anatomy MUST match that universe's canon biology (size class included), never a generic fantasy humanoid.` : ''}
${universeBlock}
No explanations, no lore retelling, no "indicating/suggesting/emphasizing" filler.
Do NOT write any image-generator prompt, coordinates, pixel sizes or atlas layout. No markdown.`;

  const prompt = `Race / species: ${race}
Universe / setting: ${universeLabel(canon)}
World: ${worldName ?? "n/a"}
World description: ${worldDescription ?? "n/a"}
Story tone: ${tone ?? "n/a"}
Produce the shared species anatomy of this race in this world.`;

  const fields = await generateStructuredData({
    fnName: "genRaceDossier",
    schema: RaceDossierSchema,
    systemMessage,
    prompt,
    temperature: 0.6,
    model: "strong",
  });

  return compactRace(fields);
}

const inFlight = new Map<string, Promise<RaceDossierEntry | null>>();

/**
 * Идемпотентно отдаёт общую анатомию расы для игры: кэш → LLM → кэш.
 * Не бросает наружу при провале LLM (вернёт старый кэш или null).
 */
export async function ensureRaceDossier({
  gameNid,
  race,
  worldName,
  worldDescription,
  tone,
  targetLanguage,
  force,
  universe,
}: {
  gameNid?: string;
  race?: string;
  worldName?: string;
  worldDescription?: string;
  tone?: string;
  targetLanguage?: string;
  force?: boolean;
  /** 🆕 Канон вселенной игры (worldSummary.universe). */
  universe?: string;
}): Promise<RaceDossierEntry | null> {
  const key = raceKeyOf(race);
  if (!gameNid || !key) return null;

  const logger = getCurrentLogger();
  const wantLang = shouldTranslate(targetLanguage) ? targetLanguage : undefined;
  const existing = getCachedRaceEntry(gameNid, key);

  if (existing && !force) {
    if (!wantLang || existing.lang === wantLang) return existing;
    try {
      const translated = await translateRace(existing.dossier, wantLang);
      const entry: RaceDossierEntry = {
        ...existing,
        translated,
        lang: wantLang,
        updatedAt: Date.now(),
      };
      putRaceEntry(gameNid, key, entry);
      return entry;
    } catch {
      return existing;
    }
  }

  const flightKey = `${gameNid}::${key}::${force ? "force" : "lazy"}`;
  const running = inFlight.get(flightKey);
  if (running) return running;

  const task = (async (): Promise<RaceDossierEntry | null> => {
    try {
      const canon = resolveUniverse(universe, worldName, worldDescription, tone);
      const dossier = await genRaceDossier({
        race: race ?? key,
        worldName,
        worldDescription,
        tone,
        universe: canon?.label,
      });

      let translated: Partial<RaceDossier> | undefined;
      if (wantLang) {
        try {
          translated = await translateRace(dossier, wantLang);
        } catch (err) {
          logger.error("Race anatomy translation failed — keeping English", {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      const entry: RaceDossierEntry = {
        race: dossier.race || race || key,
        key,
        dossier,
        translated,
        lang: wantLang,
        updatedAt: Date.now(),
      };
      putRaceEntry(gameNid, key, entry);
      logger.info(
        `[race-dossier] Shared species anatomy "${entry.race}" ready for ${gameNid} (universe=${universeLabel(canon)})`,
      );
      return entry;
    } catch (err) {
      logger.error("Race anatomy generation failed — continuing without shared canon", {
        race,
        error: err instanceof Error ? err.message : String(err),
      });
      return existing ?? null;
    } finally {
      inFlight.delete(flightKey);
    }
  })();

  inFlight.set(flightKey, task);
  return task;
}