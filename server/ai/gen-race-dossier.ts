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

// ============================================================================
// 🆕 ГЕНЕРАЦИЯ ОПИСАНИЯ РАСЫ.
//
// Один LLM-вызов на (мир, раса) — дальше канон берётся из кэша и попадает
// в промпт КАЖДОГО персонажа этой расы блоком RACE:.
// ensureRaceDossier идемпотентен, дедупит параллельные вызовы и умеет
// до-перевести уже готовый канон без повторной генерации.
// ============================================================================

const FIELD_CHAR_LIMITS: Record<(typeof RACE_DOSSIER_FIELDS)[number], number> = {
  race: 48,
  summary: 210,
  anatomy: 230,
  skin: 210,
  hair: 150,
  eyes: 120,
  marks: 210,
  palette: 230,
  renderNotes: 200,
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

/** Палитра режется ТОЛЬКО по границам записей — hex никогда не рвётся. */
function compactPalette(value: string, limit: number): string {
  const parts = (value ?? "").split(/[,;]/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let len = 0;
  for (const p of parts.slice(0, 6)) {
    if (out.length >= 3 && len + p.length + 2 > limit) break;
    out.push(p);
    len += p.length + 2;
  }
  return out.join(", ");
}

function compactRace(dossier: RaceDossier): RaceDossier {
  const out = { ...dossier };
  for (const f of RACE_DOSSIER_FIELDS) {
    out[f] = f === "palette"
      ? compactPalette(out[f], FIELD_CHAR_LIMITS[f])
      : compactField(out[f], FIELD_CHAR_LIMITS[f]);
  }
  return out;
}

function shouldTranslate(lang?: string): boolean {
  return !!lang && lang.trim() !== "" && lang !== "none" && lang !== "en";
}

const HEX_COUNT = /#[0-9a-fA-F]{6}/g;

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
    // 🆕 Перевод не имеет права потерять hex-коды палитры.
    if (f === "palette") {
      const before = (dossier[f].match(HEX_COUNT) ?? []).length;
      const after = (t.match(HEX_COUNT) ?? []).length;
      if (after < before) return;
    }
    obj[f] = t;
  });
  return Object.keys(obj).length ? (obj as Partial<RaceDossier>) : undefined;
}

/** Прямая генерация видового канона (без кэша). */
export default async function genRaceDossier({
  race,
  worldName,
  worldDescription,
  tone,
}: {
  race: string;
  worldName?: string;
  worldDescription?: string;
  tone?: string;
}): Promise<RaceDossier> {
  const systemMessage = `You are a creature/race concept artist for a gritty tactical RPG.
Describe the SPECIES ITSELF as it looks in THIS world — the shared visual canon every member of that race follows. NOT an individual character, NOT a personality, NOT a backstory.
Field budgets (HARD):
- summary: ONE sentence, max ~26 words — what the species is here + its unmistakable silhouette.
- anatomy / skin / hair / eyes / marks / renderNotes: ONE dense line of comma-separated visual traits, within the stated word budget. Colors, shapes, materials, values only.
- skin must state base tone, saturation level, value range and texture.
- marks must be described as irregular patches and clusters, never as scattered single dots.
- palette: exactly 6 entries "#RRGGBB name", comma-separated, including one near-black outline tone; every tone darker and/or more saturated than #80A080.
The species must look native to the world and consistent with the story tone.
No explanations, no lore retelling, no "indicating/suggesting/emphasizing" filler.
Do NOT write any image-generator prompt, coordinates, pixel sizes or atlas layout. No markdown.`;

  const prompt = `Race / species: ${race}
World: ${worldName ?? "n/a"}
World description: ${worldDescription ?? "n/a"}
Story tone: ${tone ?? "n/a"}

Produce the shared visual canon of this species in this world.`;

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
 * 🆕 Идемпотентно отдаёт видовой канон расы для игры: кэш → LLM → кэш.
 * Не бросает наружу при провале LLM (вернёт старый кэш или null) — раса не должна
 * ронять ни генерацию досье, ни генерацию портрета.
 */
export async function ensureRaceDossier({
  gameNid,
  race,
  worldName,
  worldDescription,
  tone,
  targetLanguage,
  force,
}: {
  gameNid?: string;
  race?: string;
  worldName?: string;
  worldDescription?: string;
  tone?: string;
  targetLanguage?: string;
  force?: boolean;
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
      const dossier = await genRaceDossier({
        race: race ?? key,
        worldName,
        worldDescription,
        tone,
      });
      let translated: Partial<RaceDossier> | undefined;
      if (wantLang) {
        try {
          translated = await translateRace(dossier, wantLang);
        } catch (err) {
          logger.error("Race dossier translation failed — keeping English", {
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
      logger.info(`[race-dossier] Generated species canon "${entry.race}" for ${gameNid}`);
      return entry;
    } catch (err) {
      logger.error("Race dossier generation failed — continuing without species canon", {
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