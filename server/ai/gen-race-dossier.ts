import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import {
  RACE_CANON_REV,
  RaceDossierSchema,
  RACE_DOSSIER_FIELDS,
  type RaceDossier,
  type RaceDossierEntry,
} from "@/ai/types/race-dossier.ts";
import {
  getCachedRaceEntry,
  getStoredRaceEntry,
  noteGameUniverse,
  putRaceEntry,
  raceKeyOf,
} from "@/ai/race-dossier-store.ts";
import { resolveUniverse, universeCanonBlock, universeLabel } from "@/ai/universe-canon.ts";

// ============================================================================
// ОБЩАЯ АНАТОМИЯ ВИДА (и только она) — ОДИН LLM-вызов на (мир, раса, вселенная).
//
// UNIVERSE CANON: вид обязан быть франшизным. Имя вселенной идёт отдельной
// строкой + блок правил биологии вида.
//
// 🆕 ВОЛНА 15:
//   • SPECIES_CANON_HINTS — точечные видовые подсказки поверх общей прозы
//     франшизы. Общая строка «orks are tusked brutes» протекала на гротов:
//     гретчин получал орочьи бивни и шею быка. Теперь у грота свой канон.
//   • alignAnatomy — ДЕТЕРМИНИРОВАННАЯ зачистка: гоблиноид не может нести
//     видовую массу/клыки орка, даже если модель их выдала.
//   • кэш проверяет вселенную и ревизию: pre-universe строки перегенерируются
//     сами, без ручного forceRace.
// ============================================================================

const FIELD_CHAR_LIMITS: Record<(typeof RACE_DOSSIER_FIELDS)[number], number> = {
  race: 48,
  anatomy: 240,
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

// ============================================================================
// 🆕 Видовые подсказки: конкретный вид внутри конкретной франшизы.
// Ключ = universeKey → raceKeyOf(race). Общая проза франшизы описывает орка;
// без этой таблицы грот/снотлинг наследуют его челюсть, клыки и шею.
// ============================================================================
const SPECIES_CANON_HINTS: Record<string, Record<string, string>> = {
  warhammer40k: {
    ork:
      "huge fungal alien brute; thick sloping skull, heavy protruding lower jaw with two upward-pointing tusks, heavy brow ridge, small pointed ears, broad flat nose, bull-thick neck, slab shoulders, large stature, green leathery fungal hide",
    grot:
      "diminutive fungal orkoid runt (waist-high Gretchin); small flat broad skull, wide lipless mouth of small needle-sharp teeth and NO tusks, heavy brow, huge oversized pointed ears, bulbous hooked nose, stringy thin neck, narrow bony shoulders, warty green fungal hide",
    snotling:
      "tiny knee-high fungal orkoid; round pinched skull, snub upturned nose, oversized pointed ears, tiny needle teeth, spindly thin neck, narrow bony shoulders, pale spongy green hide",
    squig:
      "non-humanoid fungal beast; round gristly body, gaping fanged maw, tiny beady eyes, no arms, stubby legs, warty hide",
    ogryn:
      "massive dull-eyed abhuman; heavy slab skull, jutting jaw, flat blunt teeth, small eyes, thick bull neck, huge sloped shoulders, sallow weathered skin",
    human:
      "baseline Imperial human; ordinary skull and jaw, subtle brow, small rounded ears, prominent nose, flat teeth, slender-to-stocky neck, average shoulders, medium stature, pale-to-olive weathered skin",
    elf:
      "tall slender Eldar alien; narrow elongated skull, fine sharp jaw, high cheekbones, pointed ears, narrow nose, small even teeth, long thin neck, narrow shoulders, pale smooth skin",
  },
  warhammerFantasy: {
    ork:
      "tusked green brute; heavy jaw, thick brow, small pointed ears, broad flat nose, thick neck, broad shoulders, large stature, leathery green hide (no fungal biology)",
    goblin:
      "small wiry goblin; narrow pointed face, long pointed ears, hooked nose, sharp small teeth, thin neck, narrow shoulders, diminutive stature, sallow green hide",
  },
  tolkien: {
    ork:
      "swart or sallow stooped orc; broad flat skull, splayed nose, tusk-like teeth, thick neck, sloped shoulders, short stature, grey-sallow hide (no fungal biology)",
  },
  warcraft: {
    ork:
      "heavily muscled green or brown orc; broad jaw with lower tusks, heavy brow, small pointed ears, thick neck, huge shoulders, large stature, leathery hide (no fungal biology)",
  },
};

function speciesHint(universeKey: string | undefined, raceKey: string): string {
  if (!universeKey) return "";
  return SPECIES_CANON_HINTS[universeKey]?.[raceKey] ?? "";
}

// ============================================================================
// 🆕 Детерминированная видовая зачистка анатомии.
// Гоблиноид (грот/гоблин/снотлинг) не несёт массу и бивни орка — даже если
// модель их выдала. Орк 40k обязан быть клыкастым и грибным.
// ============================================================================
const GOBLINOID_KEYS = new Set(["grot", "gretchin", "goblin", "snotling", "gremlin", "hobgoblin"]);
const MASS_WORD = /thick|bull|muscular|massive|broad|slab|barrel|huge|heavy|powerful/i;
const MASS_PART = /neck|shoulder|trapezius|torso|chest|frame|build/i;

function alignAnatomy(anatomy: string, raceKey: string, universeKey?: string): string {
  let parts = (anatomy ?? "").split(",").map((p) => p.trim()).filter(Boolean);

  if (GOBLINOID_KEYS.has(raceKey)) {
    parts = parts.filter((p) => !(MASS_WORD.test(p) && MASS_PART.test(p)));
    parts = parts.map((p) =>
      /\btusks?\b/i.test(p) && !/\bno\s+tusks?\b/i.test(p) ? "small needle-sharp teeth, no tusks" : p
    );
    if (!parts.some((p) => /neck|shoulder/i.test(p))) {
      parts.push("stringy thin neck", "narrow bony shoulders");
    }
    if (!parts.some((p) => /diminutive|tiny|knee-high|waist-high|short stature|small stature/i.test(p))) {
      parts.push("diminutive stature");
    }
  }

  if (raceKey === "ork" && universeKey === "warhammer40k") {
    if (!parts.some((p) => /\btusks?\b/i.test(p))) parts.push("protruding lower tusks");
    if (!parts.some((p) => /fungal|spore/i.test(p))) parts.push("fungal green hide");
  }

  const seen = new Set<string>();
  parts = parts.filter((p) => {
    const k = p.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return parts.join(", ");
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
  universe?: string;
}): Promise<RaceDossier> {
  const canon = resolveUniverse(universe, worldName, worldDescription, tone);
  const universeBlock = universeCanonBlock(canon, "species");
  const key = raceKeyOf(race);
  const hint = speciesHint(canon?.key, key);

  const systemMessage = `You are a creature/race concept artist for a tactical RPG.
Describe ONLY the SPECIES-LEVEL ANATOMY shared by EVERY member of this race in THIS universe. This exact line will be reused verbatim for every character of the race, so it must contain nothing individual.
Output rules:
- race: canonical short species name (1-3 words).
- anatomy: ONE dense line of comma-separated visual traits, max ~30 words / 240 characters: skull shape, jaw, brow, ears, nose, teeth/tusks, neck and shoulder mass, typical size, plus the species' own hide/skin base tone and texture.
- FORBIDDEN in anatomy: individual scars/marks/tattoos, hairstyle or hair color, eye color, clothing/armor, accessories, hex palettes, personality, clan or faction names, famous individuals.
- The species must look native to this universe and consistent with the story tone.
- SIZE CLASS IS BINDING: a diminutive runt can never carry a thick muscular neck, broad shoulders or a bull frame; a huge brute can never be stringy and narrow-shouldered.
- NEVER borrow another species' anatomy from the same franchise: an ork's tusks and bull neck must NEVER appear on a grot/goblin/snotling. Small orkoid runts have small needle-sharp teeth, oversized pointed ears and a bulbous hooked nose.
${canon ? `- The species belongs to ${canon.label}: its anatomy MUST match that universe's canon biology (size class included), never a generic fantasy humanoid.` : ""}
${hint ? `\nSPECIES-SPECIFIC CANON (BINDING — outranks the general species prose below; follow its anatomy closely):\n${hint}\n` : ""}
${universeBlock}
No explanations, no lore retelling, no "indicating/suggesting/emphasizing" filler.
Do NOT write any image-generator prompt, coordinates, pixel sizes or atlas layout. No markdown.`;

  const prompt = `Race / species: ${race}
Universe / setting: ${universeLabel(canon)}
World: ${worldName ?? "n/a"}
World description: ${worldDescription ?? "n/a"}
Story tone: ${tone ?? "n/a"}
${hint ? `Species-specific canon for THIS species (binding):\n${hint}\n` : ""}
Produce the shared species anatomy of this race in this universe.`;

  const fields = await generateStructuredData({
    fnName: "genRaceDossier",
    schema: RaceDossierSchema,
    systemMessage,
    prompt,
    temperature: 0.6,
    model: "strong",
  });

  const aligned: RaceDossier = {
    ...fields,
    anatomy: alignAnatomy(fields.anatomy, key, canon?.key),
  };
  return compactRace(aligned);
}

const inFlight = new Map<string, Promise<RaceDossierEntry | null>>();

/**
 * Идемпотентно отдаёт общую анатомию расы для игры: свежий кэш → LLM → кэш.
 * 🆕 Кэш считается свежим только при совпадении вселенной и ревизии канона;
 * legacy/pre-universe записи перегенерируются автоматически.
 * Не бросает наружу при провале LLM (вернёт старую запись или null).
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
  universe?: string;
}): Promise<RaceDossierEntry | null> {
  const key = raceKeyOf(race);
  if (!gameNid || !key) return null;

  const logger = getCurrentLogger();
  const wantLang = shouldTranslate(targetLanguage) ? targetLanguage : undefined;
  const canon = resolveUniverse(universe, worldName, worldDescription, tone);
  const wantUniverse = canon?.label ?? null;

  // 🆕 Вселенная игры фиксируется в файле кэша: синхронные читатели без явного
  // universe (refresh/generate) тоже перестанут доверять чужой вселенной.
  noteGameUniverse(gameNid, wantUniverse);

  const existing = getCachedRaceEntry(gameNid, key, wantUniverse);
  const stored = getStoredRaceEntry(gameNid, key);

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

  const flightKey = `${gameNid}::${key}::${wantUniverse ?? "-"}::${force ? "force" : "lazy"}`;
  const running = inFlight.get(flightKey);
  if (running) return running;

  const task = (async (): Promise<RaceDossierEntry | null> => {
    try {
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
        universe: wantUniverse,
        canonRev: RACE_CANON_REV,
      };
      putRaceEntry(gameNid, key, entry);
      logger.info(
        `[race-dossier] Shared species anatomy "${entry.race}" ready for ${gameNid} (universe=${universeLabel(canon)}, rev=${RACE_CANON_REV}${stored && !existing ? ", replaced stale/legacy canon" : ""})`,
      );
      return entry;
    } catch (err) {
      logger.error("Race anatomy generation failed — continuing without shared canon", {
        race,
        error: err instanceof Error ? err.message : String(err),
      });
      return stored ?? null;
    } finally {
      inFlight.delete(flightKey);
    }
  })();

  inFlight.set(flightKey, task);
  return task;
}