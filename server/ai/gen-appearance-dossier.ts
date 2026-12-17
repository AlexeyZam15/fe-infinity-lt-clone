import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import {
  AppearanceDossierSchema,
  APPEARANCE_DOSSIER_FIELDS,
  type AppearanceDossier,
  type AppearanceDossierFields,
} from "@/ai/types/appearance-dossier.ts";
import type { RaceDossier, RaceDossierEntry } from "@/ai/types/race-dossier.ts";
import { buildPortraitPrompt } from "@/ai/build-portrait-prompt.ts";
import { ensureRaceDossier } from "@/ai/gen-race-dossier.ts";
import { getCachedRaceDossier } from "@/ai/race-dossier-store.ts";
import { inferRaceForCharacter } from "@/ai/infer-race.ts";
import type { CharacterIdea } from "@/ai/types/character-idea.ts";
import type { Character } from "@/types/character/character.ts";

export interface AppearanceDossierResult {
  dossier: AppearanceDossier;
  dossierTranslated?: Partial<AppearanceDossier>;
  lang?: string;
}

function shouldTranslate(lang?: string): boolean {
  return !!lang && lang.trim() !== "" && lang !== "none" && lang !== "en";
}

function clean(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

// ============================================================================
// 🆕 Волна 12: бюджеты ПОДНЯТЫ — промпт требует плотный cluster-shading
// (24-32 тона), поэтому поля не «≤12 слов»: skin несёт базу + десатурацию +
// тени + хайлайты, hair — силуэт и тональные кластеры, clothing — материалы,
// повреждения и лямки. Кламп остался как страховка от абзацев.
// ============================================================================
const FIELD_CHAR_LIMITS: Record<(typeof APPEARANCE_DOSSIER_FIELDS)[number], number> = {
  summary: 190,
  race: 48,
  raceTraits: 200,
  face: 210,
  expression: 100,
  build: 120,
  skin: 240,
  hair: 170,
  eyes: 110,
  clothing: 210,
  accessories: 130,
  distinctiveFeatures: 210,
  palette: 240,
  vibe: 90,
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
  t = t.replace(DANGLING_TAIL, "");
  t = t.replace(/[,;:\s]+$/, "").trim();
  return t || s.slice(0, limit).trim();
}

/** 🆕 Палитра режется только по границам записей — hex-код никогда не рвётся. */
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

function compactDossierFields(fields: AppearanceDossierFields): AppearanceDossierFields {
  const out = { ...fields };
  for (const f of APPEARANCE_DOSSIER_FIELDS) {
    out[f] = f === "palette"
      ? compactPalette(out[f], FIELD_CHAR_LIMITS[f])
      : compactField(out[f], FIELD_CHAR_LIMITS[f]);
  }
  return out;
}

const HEX_COUNT = /#[0-9a-fA-F]{6}/g;

/**
 * 🆕 Генерирует плотное визуальное досье персонажа (14 полей) по его лору.
 * portraitPrompt НЕ запрашивается у LLM — он собирается детерминированно
 * из полей + видового канона расы + стилистики истории.
 */
export default async function genAppearanceDossier({
  characterIdea,
  worldName,
  worldDescription,
  tone,
  targetLanguage,
  gameNid,
  raceCanon,
}: {
  characterIdea: CharacterIdea;
  worldName?: string;
  worldDescription?: string;
  tone?: string;
  targetLanguage?: string;
  gameNid?: string;
  raceCanon?: RaceDossier;
}): Promise<AppearanceDossierResult> {
  const logger = getCurrentLogger();

  const systemMessage = `You are a character concept artist for a gritty pixel-art tactical RPG.
Produce a DENSE visual appearance dossier: concrete comma-separated visual clauses, NOT prose paragraphs and NOT telegraphic two-word notes.
Field budgets (HARD, stay inside them):
- summary: ONE sentence, max ~22 words — race + role/status + the single most striking visual trait.
- race: species name ONLY (1-4 words). raceTraits: SPECIES-level anatomy, max ~24 words.
- face (~26 words), expression (~12), build (~14), eyes (~14), hair (~22), accessories (~16).
- skin (~30 words): base tone + saturation level (e.g. "30% desaturated") + value range + shadow tone + highlight tone + texture.
- clothing (~26 words): garments, materials, colors, damage, straps and layers.
- distinctiveFeatures (~26 words): marks AND where they sit (brow, cheekbone, shoulder) — as irregular patches/clusters, never single dots.
- palette: EXACTLY 6 entries "#RRGGBB name", comma-separated, one of them a near-black outline tone; every tone darker and/or more saturated than #80A080.
- vibe: 2-6 words.
The portrait is an EXTREME CLOSE-UP BUST (head, neck, shoulders only) rendered as a 96x80 pixel sprite with 24-32 flat tones, so describe things that read at that scale: silhouette, value blocks, cluster shading, material contrast.
No explanations, no backstory retelling, no "indicating/suggesting/emphasizing" filler.
Do NOT describe camera angle, head turn, background, scenery or lighting setup — those are fixed server-side.
Do NOT write any image-generator prompt, atlas layout, coordinates or pixel sizes.
Stay strictly consistent with the lore (physical description, backstory, personality, class direction, species hints); extrapolate plausible visual detail only where the lore is silent.
The look must fit the story's world and tone. Keep proper names as-is. No markdown.`;

  const canonBlock = raceCanon
    ? `\nSpecies canon already established for this world (DO NOT contradict it; individual traits may differ, species anatomy may not):
Race: ${raceCanon.race}
Summary: ${raceCanon.summary}
Anatomy: ${raceCanon.anatomy}
Skin: ${raceCanon.skin}
Marks: ${raceCanon.marks}
Palette: ${raceCanon.palette}`
    : "";

  const prompt = `Character first name: ${characterIdea.firstName}
Full name: ${characterIdea.fullName ?? "n/a"}
Gender: ${characterIdea.gender}
Age: ${characterIdea.age ?? "n/a"}
Class direction: ${characterIdea.classDirection ?? "n/a"}
Personality: ${characterIdea.personality ?? "n/a"}
Physical description (lore): ${characterIdea.physicalDescription ?? "n/a"}
Backstory (lore): ${characterIdea.backstory ?? "n/a"}
In-game description: ${characterIdea.inGameDescription ?? "n/a"}
World: ${worldName ?? "n/a"}
World description: ${worldDescription ?? "n/a"}
Tone: ${tone ?? "n/a"}${canonBlock}`;

  const fields = await generateStructuredData({
    fnName: "genAppearanceDossier",
    schema: AppearanceDossierSchema,
    systemMessage,
    prompt,
    temperature: 0.7,
    model: "strong",
  });

  const compact = compactDossierFields(fields);

  // 🆕 Если модель не назвала расу явно — выводим её из лора (без LLM).
  if (!clean(compact.race)) {
    const inferred = inferRaceForCharacter(characterIdea, compact);
    if (inferred) compact.race = inferred;
  }

  // Видовой канон расы: один раз на (мир, раса), дальше — кэш.
  if (gameNid && compact.race) {
    await ensureRaceDossier({
      gameNid,
      race: compact.race,
      worldName,
      worldDescription,
      tone,
      targetLanguage,
    });
  }

  const dossier: AppearanceDossier = {
    ...compact,
    portraitPrompt: buildPortraitPrompt(compact, {
      tone,
      worldName,
      worldDescription,
      gameNid,
      raceDossier: raceCanon ?? (gameNid ? getCachedRaceDossier(gameNid, compact.race) : undefined),
    }),
  };

  let dossierTranslated: Partial<AppearanceDossier> | undefined;
  const lang = shouldTranslate(targetLanguage) ? targetLanguage : undefined;

  if (lang) {
    try {
      const values = APPEARANCE_DOSSIER_FIELDS.map((f) => dossier[f]);
      const translated = await translateStrings(values, lang);
      const obj: Record<string, string> = {};
      APPEARANCE_DOSSIER_FIELDS.forEach((f, i) => {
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
      if (Object.keys(obj).length > 0) {
        dossierTranslated = obj as Partial<AppearanceDossier>;
      }
    } catch (err) {
      logger.error("Appearance dossier translation failed — keeping English", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { dossier, dossierTranslated, lang };
}

// ============================================================================
// 🆕 ЛЕНИВАЯ ДОЗАЛИВКА РАСЫ (без перегенерации досье).
//
// Старые досье в БД имеют 11 полей и не знают про race/raceTraits. Раньше
// единственный способ получить расу — полный Regenerate, который заново
// роллил лицо/одежду/палитру. Теперь:
//   1. race выводится из лора ДЕТЕРМИНИРОВАННО (inferRaceForCharacter, без LLM);
//   2. видовой канон расы берётся из кэша или генерируется (1 вызов на расу);
//   3. raceTraits заполняется анатомией+кожей канона, если поле пустое;
//   4. промпт пересобирается уже с блоком RACE.
// НИ ОДНО существующее поле досье не перезаписывается — только пустые.
// ============================================================================
export interface DossierBackfillResult {
  dossier: AppearanceDossier;
  raceEntry: RaceDossierEntry | null;
  /** Изменилось ли что-то (нужен ли persist). */
  changed: boolean;
  /** Перевод только что дозаполненных полей (display-only). */
  translatedPatch?: Partial<AppearanceDossier>;
}

export async function backfillDossierRace({
  dossier,
  characterIdea,
  unitDesc,
  gameNid,
  worldName,
  worldDescription,
  tone,
  targetLanguage,
  forceRace,
}: {
  dossier: AppearanceDossier;
  characterIdea?: CharacterIdea;
  unitDesc?: string;
  gameNid?: string;
  worldName?: string;
  worldDescription?: string;
  tone?: string;
  targetLanguage?: string;
  forceRace?: boolean;
}): Promise<DossierBackfillResult> {
  const next: AppearanceDossier = { ...dossier };
  const filled: string[] = [];
  let changed = false;

  if (!clean(next.race)) {
    const inferred = inferRaceForCharacter(characterIdea, next, unitDesc);
    if (inferred) {
      next.race = inferred;
      filled.push("race");
      changed = true;
    }
  }

  const raceEntry = await ensureRaceDossier({
    gameNid,
    race: next.race,
    worldName,
    worldDescription,
    tone,
    targetLanguage,
    force: forceRace,
  });

  if (raceEntry) {
    if (!clean(next.race)) {
      next.race = clean(raceEntry.dossier.race) || raceEntry.race;
      filled.push("race");
      changed = true;
    }
    if (!clean(next.raceTraits)) {
      const traits = compactField(
        [clean(raceEntry.dossier.anatomy), clean(raceEntry.dossier.skin)].filter(Boolean).join(", "),
        FIELD_CHAR_LIMITS.raceTraits,
      );
      if (traits) {
        next.raceTraits = traits;
        filled.push("raceTraits");
        changed = true;
      }
    }
  }

  next.portraitPrompt = buildPortraitPrompt(next, {
    tone,
    worldName,
    worldDescription,
    gameNid,
    race: next.race,
    raceDossier: raceEntry?.dossier,
  });
  if (next.portraitPrompt !== dossier.portraitPrompt) changed = true;

  let translatedPatch: Partial<AppearanceDossier> | undefined;
  const lang = shouldTranslate(targetLanguage) ? targetLanguage : undefined;
  if (lang && filled.length) {
    try {
      const values = filled.map((f) => String(next[f as keyof AppearanceDossier] ?? ""));
      const translated = await translateStrings(values, lang);
      const obj: Record<string, string> = {};
      filled.forEach((f, i) => {
        const t = translated[i];
        if (t && t !== values[i]) obj[f] = t;
      });
      if (Object.keys(obj).length) translatedPatch = obj as Partial<AppearanceDossier>;
    } catch {
      // перевод дозаполненных полей не критичен — покажем английский канон
    }
  }

  return { dossier: next, raceEntry, changed, translatedPatch };
}

/**
 * Массовая генерация досье для новых персонажей главы (до savePendingChapter).
 * Параллельно, нефатально; персонажи с уже имеющимся досье пропускаются.
 * 🆕 Если передан gameNid — после досье генерируются видовые каноны рас
 * (по одному на расу) и промпты пересобираются уже с блоком RACE.
 */
export async function attachAppearanceDossiers(
  characters: Character[],
  ctx: {
    worldName?: string;
    worldDescription?: string;
    tone?: string;
    targetLanguage?: string;
    gameNid?: string;
  },
): Promise<number> {
  const logger = getCurrentLogger();
  if (!characters || characters.length === 0) return 0;

  const targets = characters.filter((c) => !c.appearanceDossier && c.characterIdea);
  if (targets.length === 0) return 0;

  const results = await Promise.allSettled(
    targets.map((c) =>
      genAppearanceDossier({
        characterIdea: c.characterIdea,
        worldName: ctx.worldName,
        worldDescription: ctx.worldDescription,
        tone: ctx.tone,
        targetLanguage: ctx.targetLanguage,
        gameNid: ctx.gameNid,
      })
    ),
  );

  let count = 0;
  results.forEach((r, i) => {
    const c = targets[i];
    if (r.status === "fulfilled") {
      c.appearanceDossier = r.value.dossier;
      c.appearanceDossier_translated = r.value.dossierTranslated;
      c.appearanceDossier_lang = r.value.lang;
      count++;
    } else {
      logger.error("Appearance dossier failed for character — continuing without it", {
        character: c.characterIdea?.firstName,
        error: r.reason instanceof Error ? r.reason.message : String(r.reason),
      });
    }
  });

  // 🆕 Виды: один LLM-вызов на расу, затем промпты всех персонажей освежаются.
  if (ctx.gameNid) {
    const races = new Set<string>();
    for (const c of targets) {
      const race = clean(c.appearanceDossier?.race);
      if (race) races.add(race);
    }
    if (races.size) {
      await Promise.allSettled(
        [...races].map((race) =>
          ensureRaceDossier({
            gameNid: ctx.gameNid,
            race,
            worldName: ctx.worldName,
            worldDescription: ctx.worldDescription,
            tone: ctx.tone,
            targetLanguage: ctx.targetLanguage,
          })
        ),
      );
      for (const c of targets) {
        if (!c.appearanceDossier) continue;
        c.appearanceDossier.portraitPrompt = buildPortraitPrompt(c.appearanceDossier, {
          tone: ctx.tone,
          worldName: ctx.worldName,
          worldDescription: ctx.worldDescription,
          gameNid: ctx.gameNid,
        });
      }
      logger.info(`[race-dossier] Species canons ensured for ${races.size} race(s)`);
    }
  }

  logger.info(
    `[appearance-dossier] Attached ${count}/${targets.length} dossier(s) during chapter generation`,
  );
  return count;
}