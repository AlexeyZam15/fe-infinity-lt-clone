import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import {
  AppearanceDossierSchema,
  APPEARANCE_DOSSIER_FIELDS,
  type AppearanceDossier,
  type AppearanceDossierFields,
} from "@/ai/types/appearance-dossier.ts";
import { buildPortraitPrompt } from "@/ai/build-portrait-prompt.ts";
import { inferRaceForCharacter } from "@/ai/infer-race.ts";
import { ensureRaceDossier } from "@/ai/gen-race-dossier.ts";
import { getCachedRaceEntry } from "@/ai/race-dossier-store.ts";
import type { RaceDossier, RaceDossierEntry } from "@/ai/types/race-dossier.ts";
import type { CharacterIdea } from "@/ai/types/character-idea.ts";
import type { Character } from "@/types/character/character.ts";

// ============================================================================
// 🆕 Волна 13: ВНЕШНОСТЬ — СЛУЧАЙНЫЙ РОЛЛ, РАСА — ОБЩИЙ КАНОН.
//
// Канон персонажа = характер/лор (characterIdea). Внешность рождается заново:
//   • жёсткие ограничения — ТОЛЬКО явные указания внешности из лора;
//   • всё остальное задаёт серверный RANDOM ROLL + temperature 1;
//   • ROLL SEED в промпте = nonce: per-call LLM-кэш и in-flight dedup не могут
//     вернуть предыдущий ролл.
//
// 🆕 ОБЩЕЕ ДЛЯ ВСЕЙ РАСЫ: race (имя вида) и raceTraits (видовая анатомия).
//   race       — лор → прошлый снапшот (sticky) → LLM один раз;
//   raceTraits — ДОСЛОВНАЯ копия канона расы (один LLM-вызов на (игра, раса),
//                дальше дисковый кэш). Перезаписывается поверх ответа модели,
//                поэтому у всех орков мира строкаSpecies anatomy идентична.
//   Перевод raceTraits тоже берётся из канона — одинаковый у всех.
//
// Досье на персонаже — СНАПШОТ последнего ролла (карточка что-то показывает,
// promptHash стабилен между чтениями), но не канон: force = новый ролл.
// Смена языка = только перевод снапшота, без ролла.
// ============================================================================

export interface AppearanceDossierResult {
  dossier: AppearanceDossier;
  dossierTranslated?: Partial<AppearanceDossier>;
  lang?: string;
  /** Seed ролла — для логов/диагностики (в БД не хранится). */
  seed?: string;
}

function shouldTranslate(lang?: string): boolean {
  return !!lang && lang.trim() !== "" && lang !== "none" && lang !== "en";
}

function clean(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

// ============================================================================
// Бюджеты полей (страховка от абзацев; промпт требует плотный cluster-shading).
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

/** Палитра режется только по границам записей — hex-код никогда не рвётся. */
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
 * 🆕 Общая строка видовой анатомии из канона расы (кламп как у raceTraits).
 * Используется и при ролле, и при массовом применении канона в роуте.
 */
export function speciesTraitsFromCanon(canon?: RaceDossier | null): string {
  const anatomy = clean(canon?.anatomy);
  return anatomy ? compactField(anatomy, FIELD_CHAR_LIMITS.raceTraits) : "";
}

// ============================================================================
// ЖЁСТКИЕ ОГРАНИЧЕНИЯ ИЗ ЛОРА.
//
// «Сохраняется только характер» ≠ «характер диктует лицо». Поэтому из лора
// берутся ТОЛЬКО конкретные визуальные факты, а не настроение/роль/байография:
//   physicalDescription        — целиком (это и есть указание внешности);
//   inGameDescription / desc   — фразы с визуальными маркерами;
//   backstory / personality    — только фразы с ТЕЛЕСНЫМИ фактами.
// «counts teeth as currency», «short temper», «contemptuous of orks»
// ограничениями НЕ становятся.
// ============================================================================
const VISUAL_MARKER = new RegExp(
  "\\b(" +
    "hair|haired|bald|shaven|shaved|beard|bearded|moustache|mustache|stubble|braids?|dreadlocks|topknot|ponytail|mane|bristles|" +
    "eyes?|eyed|iris|scars?|scarred|burns?|burnt|burned|tattoo\\w*|warpaint|freckles?|freckled|wrinkled?|pockmarked|birthmark|" +
    "missing (?:a|an|his|her) (?:eye|arm|hand|ear|leg|finger)|one-eyed|eyepatch|eye patch|prosthetic|hook for a hand|" +
    "hunched|hunchback|towering|squat|stocky|slender|gaunt|muscular|barrel-chested|skinny|obese|" +
    "tusks?|fangs?|horns?|scales|scaly|feathers?|fur|thick hide|green hide|" +
    "green-skinned|greenskin|pale|swarthy|tanned|skin|complexion|" +
    "helmet|hood|cloak|robe|armou?r|mask|goggles|glasses|monocle|earring|amulet|pendant|bandages?|" +
    "golden tooth|filed teeth|rotten teeth|gap-toothed|broken nose|crooked nose|" +
    "jaw|cheekbones?|brow|chin|nose|lips?|ears?" +
    ")\\b",
  "i",
);

const HARD_BODY_MARKER = new RegExp(
  "\\b(" +
    "scars?|scarred|burns?|burnt|burned|tattoo\\w*|warpaint|birthmark|freckles|" +
    "missing (?:a|an|his|her) (?:eye|arm|hand|ear|leg|finger)|one-eyed|eyepatch|eye patch|prosthetic|hook for a hand|" +
    "bald|shaven head|shaved head|shaven skull|shaved skull|beard|bearded|moustache|mustache|" +
    "braided|braids|dreadlocks|topknot|ponytail|long hair|short hair|white hair|grey hair|gray hair|red hair|black hair|blond|blonde|" +
    "green skin|green-skinned|pale skin|tanned|swarthy|hunchback|hunched|towering|" +
    "golden tooth|broken nose|crooked nose|gap-toothed|limp" +
    ")\\b",
  "i",
);

function splitSentences(text?: string): string[] {
  const s = clean(text);
  if (!s) return [];
  return s.split(/(?<=[.!?;])\s+/).map((p) => p.trim()).filter(Boolean);
}

/** Дословные указания внешности из лора — единственный жёсткий вход в ролл. */
export function collectAppearanceConstraints(
  characterIdea?: CharacterIdea,
  unitDesc?: string,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (raw: unknown) => {
    const v = clean(raw).replace(/[.]+$/, "");
    if (!v) return;
    const k = v.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push(v);
  };

  const physical = clean(characterIdea?.physicalDescription);
  if (physical) push(physical.length > 700 ? physical.slice(0, 700) : physical);

  for (const src of [characterIdea?.inGameDescription, unitDesc]) {
    for (const s of splitSentences(src)) if (VISUAL_MARKER.test(s)) push(s);
  }
  for (const src of [characterIdea?.backstory, characterIdea?.personality]) {
    for (const s of splitSentences(src)) if (HARD_BODY_MARKER.test(s)) push(s);
  }
  return out.slice(0, 12);
}

// ============================================================================
// RANDOM ROLL — серверные таблицы + криптослучайный seed.
// Индивидуальные черты: двух одинаковых персонажей не будет.
// Видовая анатомия в ролл НЕ входит — она приходит из канона расы.
// ============================================================================
const ROLL_TABLES = {
  hairColor: [
    "jet black", "dark brown", "chestnut", "ash blond", "straw yellow", "rust red",
    "copper", "iron grey", "dirty white", "moss-tinted black", "sand brown", "blue-black",
  ],
  hairShape: [
    "shaved skull with a single topknot", "greasy shoulder-length mane", "tight braids bound with wire",
    "cropped bristly stubble", "wild matted tangle", "oiled slick-back", "one long braid over the shoulder",
    "uneven hacked bob", "a mohawk ridge of stiff bristles", "thin wisps over a bare scalp",
  ],
  eyeColor: [
    "amber", "hazel", "pale grey", "cold blue", "dark brown", "near-black",
    "bloodshot yellow", "milky white", "sour green", "copper orange",
  ],
  eyeSet: [
    "deep-set under a heavy brow", "wide and bulging", "narrow slits", "sunken in dark sockets",
    "one squinting and one wide", "heavy-lidded and close-set",
  ],
  skinTone: [
    "deep value, heavily desaturated", "mid value, warm and slightly ruddy", "pale and cool, almost grey",
    "dark and oily with a green cast", "sallow yellow, low saturation", "weathered red-brown, high contrast",
  ],
  skinTexture: [
    "coarse pores and grit", "waxy smooth hide", "cracked leathery grain", "fungal mottling",
    "fine scales at the temples", "oily sheen with pitted scarring",
  ],
  faceShape: [
    "wide square jaw, flat brow", "narrow hatchet face, high cheekbones", "round heavy jaw, sunken brow",
    "long horse face, thin lips", "blunt snub nose, fat cheeks", "gaunt skull, jutting cheekbones",
  ],
  build: [
    "thick neck and slab shoulders", "wiry neck, narrow bony shoulders", "bull neck, sloped heavy shoulders",
    "long lean neck, sharp collarbones", "squat compressed neck, huge trapezius", "skinny neck, hunched narrow frame",
  ],
  expression: [
    "flat dead stare", "sly half-grin", "tense scowl", "weary half-lidded gaze",
    "eager wide-eyed look", "cold sneer", "blank slack-jawed stare", "predatory tooth-baring grin",
  ],
  wear: [
    "patched leather with rope straps", "rusted scrap plate over boiled leather",
    "coarse wool wraps and a scavenged cloak", "oilcloth rags with bone toggles",
    "quilted gambeson with a frayed collar", "a bare torso with one harness strap",
    "stiff hide jerkin with iron studs", "layered scavenged cloth and a fur collar",
  ],
  marks: [
    "no marks at all", "no marks at all", "one old scar patch across the brow",
    "burn mottling on the left cheek", "a warpaint smear over one cheekbone",
    "pockmarked patches along the jaw", "small growths behind the ear",
    "faded tattoo lines under one eye", "a split scar through the lip",
  ],
  gear: [
    "none", "none", "a single bone earring", "an iron nose ring", "a leather cord with a tooth",
    "cracked goggles pushed up on the forehead", "a dented metal gorget", "wrapped bandages on the neck",
  ],
  accent: [
    "dull amber", "rust orange", "cold slate blue", "sour yellow", "blood maroon",
    "moss green", "bone cream", "tarnished copper", "bruise violet", "ash grey",
  ],
} as const;

export interface AppearanceRoll {
  seed: string;
  directives: string[];
}

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Новый случайный ролл внешности (криптослучайный seed → nonce для LLM-кэша). */
export function rollAppearance(): AppearanceRoll {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  const seedNum = buf[0] >>> 0;
  const rnd = makeRng(seedNum);
  const pick = (arr: readonly string[]): string => arr[Math.floor(rnd() * arr.length) % arr.length];

  const directives = [
    `hair: ${pick(ROLL_TABLES.hairColor)}, ${pick(ROLL_TABLES.hairShape)}`,
    `eyes: ${pick(ROLL_TABLES.eyeColor)} irises, ${pick(ROLL_TABLES.eyeSet)}`,
    `skin: ${pick(ROLL_TABLES.skinTone)}, ${pick(ROLL_TABLES.skinTexture)}`,
    `face: ${pick(ROLL_TABLES.faceShape)}`,
    `build: ${pick(ROLL_TABLES.build)}`,
    `expression: ${pick(ROLL_TABLES.expression)}`,
    `wardrobe: ${pick(ROLL_TABLES.wear)} — adapt cut and coverage to gender, age and class`,
    `marks: ${pick(ROLL_TABLES.marks)}`,
    `gear: ${pick(ROLL_TABLES.gear)}`,
    `palette accent: ${pick(ROLL_TABLES.accent)} — one of the six palette tones`,
  ];
  return { seed: seedNum.toString(16).padStart(8, "0"), directives };
}

// ============================================================================
// ГЕНЕРАЦИЯ: новый ролл по лору + ОБЩАЯ анатомия расы поверх ответа модели.
// Прошлое досье не читается и не подаётся (кроме имени расы — sticky).
// ============================================================================
export default async function genAppearanceDossier({
  characterIdea,
  unitDesc,
  worldName,
  worldDescription,
  tone,
  targetLanguage,
  gameNid,
  knownRace,
}: {
  characterIdea: CharacterIdea;
  unitDesc?: string;
  worldName?: string;
  worldDescription?: string;
  tone?: string;
  targetLanguage?: string;
  gameNid?: string;
  /** 🆕 Имя расы из прошлого снапшота — sticky, если лор о виде молчит. */
  knownRace?: string;
}): Promise<AppearanceDossierResult> {
  const logger = getCurrentLogger();

  const loreRace = clean(inferRaceForCharacter(characterIdea, null, unitDesc));
  const raceHint = loreRace || clean(knownRace);
  const constraints = collectAppearanceConstraints(characterIdea, unitDesc);
  const roll = rollAppearance();

  // 🆕 Общий канон расы: кэш → (один LLM-вызов на расу) → кэш.
  let canonEntry: RaceDossierEntry | null = raceHint
    ? (getCachedRaceEntry(gameNid, raceHint) ?? null)
    : null;
  if (!canonEntry && gameNid && raceHint) {
    canonEntry = await ensureRaceDossier({
      gameNid,
      race: raceHint,
      worldName,
      worldDescription,
      tone,
      targetLanguage,
    });
  }
  const canonTraits = speciesTraitsFromCanon(canonEntry?.dossier);

  const systemMessage = `You are a character concept artist rolling a BRAND-NEW RANDOM look for an EXISTING character in a pixel-art tactical RPG.
The character's personality, job and backstory are already fixed and are NOT appearance instructions. NEVER derive looks from personality (a "stern, greedy" character is not automatically a scarred hooded veteran).
Binding inputs, in priority order:
1. LORE APPEARANCE CONSTRAINTS — explicit visual facts from the character's own description. They always win over the roll.
2. SPECIES CANON — the shared anatomy of this race. Copy it VERBATIM into raceTraits; every character of this race must show the identical species anatomy line.
3. RANDOM ROLL — server-drawn directives. Follow them literally for every trait they cover; they exist so this look differs from every previous one.
4. Everything else is yours to invent, but must stay plausible for the species, gender, age, class and world.
Never fall back to a "default" face: no generic grim warrior, no automatic scars, no automatic hood. If the roll says "no marks at all", the face is unmarked; if it says gear "none", write "none".
Keep the species biology from the canon (an ork stays green-hided and tusked): rolled skin/hair values shift tone and saturation INSIDE that biology, they never turn the character human.
Produce a DENSE visual dossier: concrete comma-separated visual clauses, NOT prose paragraphs and NOT telegraphic two-word notes.
Field budgets (HARD, stay inside them):
- summary: ONE sentence, max ~22 words — race + role/status + the single most striking visual trait of THIS roll.
- race: species name ONLY (1-4 words), exactly the species given in the prompt. raceTraits: the SPECIES CANON line, verbatim.
- face (~26 words), expression (~12), build (~14), eyes (~14), hair (~22), accessories (~16).
- skin (~30 words): base tone + saturation level (e.g. "30% desaturated") + value range + shadow tone + highlight tone + texture.
- clothing (~26 words): garments, materials, colors, damage, straps and layers.
- distinctiveFeatures (~26 words): ONLY rolled or lore-mandated marks AND where they sit (brow, cheekbone, shoulder) — as irregular patches/clusters, never single dots. "none" if there are none.
- palette: EXACTLY 6 entries "#RRGGBB name", comma-separated, one near-black outline tone plus the rolled accent tone; every tone darker and/or more saturated than #80A080.
- vibe: 2-6 words.
The portrait is an EXTREME CLOSE-UP BUST (head, neck, shoulders only) rendered as a 96x80 pixel sprite with 24-32 flat tones, so describe things that read at that scale: silhouette, value blocks, cluster shading, material contrast.
No explanations, no backstory retelling, no "indicating/suggesting/emphasizing" filler.
Do NOT describe camera angle, head turn, background, scenery or lighting setup — those are fixed server-side.
Do NOT write any image-generator prompt, atlas layout, coordinates or pixel sizes.
Keep proper names as-is. No markdown.`;

  const constraintBlock = constraints.length
    ? constraints.map((c) => `- ${c}`).join("\n")
    : "- none: the lore says nothing concrete about looks, everything is free";

  const speciesBlock = canonTraits
    ? `SPECIES CANON (shared by every ${raceHint} in this world — copy VERBATIM into raceTraits, no rephrasing, no individual quirks):
${canonTraits}`
    : `SPECIES CANON (not established yet): describe the species-level anatomy in raceTraits — skull, jaw, brow, ears, nose, teeth, neck mass, species hide/skin base. No individual quirks: this line will become the shared canon of the race.`;

  const prompt = `ROLL SEED: ${roll.seed} — this is a fresh random appearance; ignore any look this character may have had before.
Character first name: ${characterIdea.firstName}
Full name: ${characterIdea.fullName ?? "n/a"}
Gender: ${characterIdea.gender}
Age: ${characterIdea.age ?? "n/a"}
Class direction (gear plausibility ONLY, not a face template): ${characterIdea.classDirection ?? "n/a"}
Species: ${raceHint || "unknown — pick one that fits the world and keep it consistent inside this dossier"}
World: ${worldName ?? "n/a"}
World description (art direction only, NOT facial features): ${clean(worldDescription).slice(0, 1200) || "n/a"}
Tone: ${tone ?? "n/a"}

LORE APPEARANCE CONSTRAINTS (HARD — these override the roll):
${constraintBlock}

${speciesBlock}

RANDOM ROLL (mandatory unless a lore constraint contradicts it):
${roll.directives.map((d) => `- ${d}`).join("\n")}

Return the dossier for THIS roll only.`;

  const fields = await generateStructuredData({
    fnName: "genAppearanceDossier",
    schema: AppearanceDossierSchema,
    systemMessage,
    prompt,
    temperature: 1,
    model: "strong",
  });

  const compact = compactDossierFields(fields);

  // 🆕 Раса: лор → прошлый снапшот → имя от модели (один раз).
  const finalRace = raceHint || clean(compact.race) ||
    clean(inferRaceForCharacter(characterIdea, compact, unitDesc));
  if (finalRace) compact.race = finalRace;

  // Если расу назвала модель — канон для неё создаётся сейчас и станет общим.
  if (!canonEntry && gameNid && finalRace) {
    canonEntry = await ensureRaceDossier({
      gameNid,
      race: finalRace,
      worldName,
      worldDescription,
      tone,
      targetLanguage,
    });
  }

  // 🆕 ЖЁСТКАЯ гарантия одинаковости: видовая анатомия = канон, дословно.
  const sharedTraits = speciesTraitsFromCanon(canonEntry?.dossier);
  if (sharedTraits) compact.raceTraits = sharedTraits;

  const dossier: AppearanceDossier = {
    ...compact,
    portraitPrompt: buildPortraitPrompt(compact, {
      tone,
      worldName,
      worldDescription,
      race: compact.race,
    }),
  };

  const lang = shouldTranslate(targetLanguage) ? targetLanguage : undefined;
  let dossierTranslated: Partial<AppearanceDossier> | undefined;
  if (lang) {
    try {
      dossierTranslated = await translateDossierFields(dossier, lang);
    } catch (err) {
      logger.error("Appearance dossier translation failed — keeping English", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  // 🆕 Перевод видовой анатомии тоже общий (иначе строки разойдутся по переводу).
  if (lang && canonEntry?.lang === lang && canonEntry.translated?.anatomy) {
    dossierTranslated = {
      ...(dossierTranslated ?? {}),
      raceTraits: canonEntry.translated.anatomy,
    };
  }

  logger.info(
    `[appearance-dossier] rolled a new look for ${characterIdea.firstName} (seed=${roll.seed}, race=${compact.race || "—"}, species canon=${sharedTraits ? "shared" : "own"}, lore constraints=${constraints.length}${gameNid ? `, game=${gameNid}` : ""})`,
  );

  return { dossier, dossierTranslated, lang, seed: roll.seed };
}

// ============================================================================
// Перевод снапшота БЕЗ ролла (смена языка UI не должна менять лицо).
// ============================================================================
export async function translateDossierFields(
  dossier: AppearanceDossier,
  lang?: string,
): Promise<Partial<AppearanceDossier> | undefined> {
  if (!shouldTranslate(lang)) return undefined;
  const values = APPEARANCE_DOSSIER_FIELDS.map((f) => dossier[f] ?? "");
  const translated = await translateStrings(values, lang as string);
  const obj: Record<string, string> = {};
  APPEARANCE_DOSSIER_FIELDS.forEach((f, i) => {
    const t = translated[i];
    if (!t || t === dossier[f]) return;
    // Перевод не имеет права потерять hex-коды палитры.
    if (f === "palette") {
      const before = (dossier[f].match(HEX_COUNT) ?? []).length;
      const after = (t.match(HEX_COUNT) ?? []).length;
      if (after < before) return;
    }
    obj[f] = t;
  });
  return Object.keys(obj).length ? (obj as Partial<AppearanceDossier>) : undefined;
}

// ============================================================================
// ОСВЕЖЕНИЕ СНАПШОТА (без LLM).
//   • раса дозаливается из лора детерминированно;
//   • 🆕 raceTraits выравнивается по ОБЩЕМУ канону расы из кэша (если он есть) —
//     старые персонажи подтягиваются к единой строке без перегенерации лица;
//   • промпт пересобирается.
// НИ ОДНО индивидуальное поле не перезаписывается — новое лицо даёт только force.
// ============================================================================
export interface DossierRefreshResult {
  dossier: AppearanceDossier;
  changed: boolean;
  translatedPatch?: Partial<AppearanceDossier>;
}

export async function refreshDossierSnapshot({
  dossier,
  characterIdea,
  unitDesc,
  gameNid,
  worldName,
  worldDescription,
  tone,
  targetLanguage,
}: {
  dossier: AppearanceDossier;
  characterIdea?: CharacterIdea;
  unitDesc?: string;
  gameNid?: string;
  worldName?: string;
  worldDescription?: string;
  tone?: string;
  targetLanguage?: string;
}): Promise<DossierRefreshResult> {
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

  // 🆕 Единая видовая анатомия для всех персонажей расы (синхронно, без LLM).
  const canonEntry = getCachedRaceEntry(gameNid, next.race);
  const sharedTraits = speciesTraitsFromCanon(canonEntry?.dossier);
  if (sharedTraits && sharedTraits !== clean(next.raceTraits)) {
    next.raceTraits = sharedTraits;
    filled.push("raceTraits");
    changed = true;
  }

  next.portraitPrompt = buildPortraitPrompt(next, {
    tone,
    worldName,
    worldDescription,
    race: next.race,
  });
  if (next.portraitPrompt !== dossier.portraitPrompt) changed = true;

  let translatedPatch: Partial<AppearanceDossier> | undefined;
  const lang = shouldTranslate(targetLanguage) ? targetLanguage : undefined;
  if (lang && filled.length) {
    try {
      const values = filled.map((f) => String(next[f as keyof AppearanceDossier] ?? ""));
      const translated = await translateStrings(values, lang as string);
      const obj: Record<string, string> = {};
      filled.forEach((f, i) => {
        const t = translated[i];
        if (t && t !== values[i]) obj[f] = t;
      });
      if (Object.keys(obj).length) translatedPatch = obj as Partial<AppearanceDossier>;
    } catch {
      // перевод дозаполненного поля не критичен — покажем английский канон
    }
  }
  if (lang && canonEntry?.lang === lang && canonEntry.translated?.anatomy) {
    translatedPatch = { ...(translatedPatch ?? {}), raceTraits: canonEntry.translated.anatomy };
  }

  return { dossier: next, changed, translatedPatch };
}

// ============================================================================
// Массовая генерация досье для новых персонажей главы (до savePendingChapter).
// Параллельно, нефатально. Каждый персонаж получает СВОЙ случайный ролл, но
// ОБЩУЮ видовую анатомию: ensureRaceDossier дедупит параллельные вызовы, так что
// пять орков главы = один LLM-вызов на расу.
// Персонажи со снапшотом пропускаются (их лицо уже нарисовано и назначено).
// ============================================================================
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
        unitDesc: c.unitData?.desc,
        worldName: ctx.worldName,
        worldDescription: ctx.worldDescription,
        tone: ctx.tone,
        targetLanguage: ctx.targetLanguage,
        gameNid: ctx.gameNid,
        knownRace: c.appearanceDossier?.race,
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

  logger.info(
    `[appearance-dossier] Attached ${count}/${targets.length} random-look dossier(s) during chapter generation`,
  );
  return count;
}