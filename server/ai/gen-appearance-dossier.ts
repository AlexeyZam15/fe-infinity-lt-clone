import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import {
  AppearanceDossierSchema,
  APPEARANCE_DOSSIER_FIELDS,
  type AppearanceDossier,
  type AppearanceDossierFields,
} from "@/ai/types/appearance-dossier.ts";
import { buildPortraitPrompt, sanitizeEyeSetting, stripPropPhrases } from "@/ai/build-portrait-prompt.ts";
import {
  EXPRESSION_NAMES,
  expressionFieldFor,
  expressionPoolFor,
  eyeSettingFallbackFor,
  raceFamilyOf,
  resolveExpressionKey,
  type ExpressionKey,
  type RaceFamily,
} from "@/ai/portrait-expression-library.ts";
import { inferRaceForCharacter } from "@/ai/infer-race.ts";
import { ensureRaceDossier } from "@/ai/gen-race-dossier.ts";
import { getCachedRaceEntry } from "@/ai/race-dossier-store.ts";
import type { RaceDossier, RaceDossierEntry } from "@/ai/types/race-dossier.ts";
import type { CharacterIdea } from "@/ai/types/character-idea.ts";
import type { Character } from "@/types/character/character.ts";
import {
  resolveUniverse,
  universeCanonBlock,
  universeLabel,
  type UniverseCanon,
} from "@/ai/universe-canon.ts";
// ============================================================================
// v20.3: внешность — СЛУЧАЙНЫЙ РОЛЛ, раса — ОБЩИЙ КАНОН, выражение — БЛОК
// ИЗ БИБЛИОТЕКИ. Канон персонажа = характер/лор; ROLL SEED = nonce против кэша.
//
// КАДР = ТОЛЬКО БЮСТ: оружие/инструменты/сумки не генерируются, accessories =
// только головной убор и украшения на голове/ушах.
//
// 🆕 UNIVERSE CANON: вселенная приходит отдельным параметром (worldSummary.
// universe) либо выводится детерминированно из мира/описания — и идёт в промпт
// ОТДЕЛЬНЫМ БЛОКОМ, а не выживает в первых 1200 символах пересказа сюжета.
// Канон вселенной также пробрасывается в ensureRaceDossier, чтобы видовая
// анатомия была франшизной. Индустриальные сеттинги получают свой пул одежды.
// ============================================================================
export interface AppearanceDossierResult {
  dossier: AppearanceDossier;
  dossierTranslated?: Partial<AppearanceDossier>;
  lang?: string;
  seed?: string;
}

function shouldTranslate(lang?: string): boolean {
  return !!lang && lang.trim() !== "" && lang !== "none" && lang !== "en";
}

function clean(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

const FIELD_CHAR_LIMITS: Record<(typeof APPEARANCE_DOSSIER_FIELDS)[number], number> = {
  summary: 190,
  race: 48,
  raceTraits: 200,
  face: 210,
  expression: 150,
  build: 120,
  skin: 240,
  hair: 170,
  eyes: 120,
  clothing: 210,
  accessories: 130,
  distinctiveFeatures: 210,
  palette: 340,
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
  t = t.replace(DANGLING_TAIL, "").replace(/[,;:\s]+$/, "").trim();
  return t || s.slice(0, limit).trim();
}

/** Палитра: до 8 записей, резка только по границам — hex не рвётся. */
function compactPalette(value: string, limit: number): string {
  const parts = (value ?? "").split(/[,;]/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let len = 0;
  for (const p of parts.slice(0, 8)) {
    if (out.length >= 6 && len + p.length + 2 > limit) break;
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

/** Общая строка видовой анатомии из канона расы (кламп как у raceTraits). */
export function speciesTraitsFromCanon(canon?: RaceDossier | null): string {
  const anatomy = clean(canon?.anatomy);
  return anatomy ? compactField(anatomy, FIELD_CHAR_LIMITS.raceTraits) : "";
}

// ============================================================================
// ЖЁСТКИЕ ОГРАНИЧЕНИЯ ИЗ ЛОРА — только конкретные визуальные факты.
// Фразы о предметах вырезаются: в кадре только бюст.
// ============================================================================
const VISUAL_MARKER = new RegExp(
  "\\b(" +
  "hair|haired|bald|shaven|shaved|beard|bearded|moustache|mustache|stubble|braids?|dreadlocks|topknot|ponytail|mane|bristles|" +
  "eyes?|eyed|iris|scars?|scarred|burns?|burnt|burned|tattoo\\w*|warpaint|freckles?|freckled|wrinkled?|pockmarked|birthmark|" +
  "missing (?:a|an|his|her) (?:eye|arm|hand|ear|leg|finger)|one-eyed|eyepatch|eye patch|prosthetic|" +
  "hunched|hunchback|towering|squat|stocky|slender|gaunt|muscular|barrel-chested|skinny|obese|" +
  "tusks?|fangs?|horns?|scales|scaly|feathers?|fur|thick hide|green hide|" +
  "green-skinned|greenskin|pale|swarthy|tanned|skin|complexion|" +
  "helmet|hood|cap|cloak|robe|armou?r|mask|goggles|glasses|monocle|earring|bandages?|" +
  "golden tooth|filed teeth|rotten teeth|gap-toothed|broken nose|crooked nose|" +
  "jaw|cheekbones?|brow|chin|nose|lips?|ears?" +
  ")\\b",
  "i",
);

const HARD_BODY_MARKER = new RegExp(
  "\\b(" +
  "scars?|scarred|burns?|burnt|burned|tattoo\\w*|warpaint|birthmark|freckles|" +
  "missing (?:a|an|his|her) (?:eye|arm|hand|ear|leg|finger)|one-eyed|eyepatch|eye patch|prosthetic|" +
  "bald|shaven head|shaved head|shaven skull|shaved skull|beard|bearded|moustache|mustache|" +
  "braided|braids|dreadlocks|topknot|ponytail|long hair|short hair|white hair|grey hair|gray hair|red hair|black hair|blond|blonde|" +
  "green skin|green-skinned|pale skin|tanned|swarthy|hunchback|hunched|towering|" +
  "golden tooth|broken nose|crooked nose|gap-toothed" +
  ")\\b",
  "i",
);

function splitSentences(text?: string): string[] {
  const s = clean(text);
  if (!s) return [];
  return s.split(/(?<=[.!?;])\s+/).map((p) => p.trim()).filter(Boolean);
}

export function collectAppearanceConstraints(
  characterIdea?: CharacterIdea,
  unitDesc?: string,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (raw: unknown) => {
    const v = stripPropPhrases(raw).replace(/[.]+$/, "");
    if (!v || v.length < 6) return;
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
// RANDOM ROLL. build/eyeSet — по семейству вида, одежда — по вселенной.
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
  eyeSetHeavy: [
    "set deep under a heavy brow ridge",
    "sunken beneath a thick orbital ridge",
    "close-set under a heavy brow",
    "set deep beneath a thick brow",
  ],
  eyeSetAny: [
    "set deep under a heavy brow ridge",
    "close-set beneath a low straight brow",
    "wide-set on a broad face",
    "set in shallow sockets beneath a thick brow",
    "evenly set under a flat brow",
    "set deep beneath a thick orbital ridge",
  ],
  skinTone: [
    "deep value, heavily desaturated", "mid value, low saturation", "pale and cool, low saturation",
    "dark and oily, muted", "sallow, low saturation", "weathered, mid contrast",
  ],
  skinTexture: [
    "coarse pores and grit", "waxy smooth hide", "cracked leathery grain", "fungal mottling",
    "fine scales at the temples", "oily sheen with pitted scarring",
  ],
  faceShape: [
    "wide square jaw, flat brow", "narrow hatchet face, high cheekbones", "round heavy jaw, sunken brow",
    "long horse face, thin lips", "blunt snub nose, fat cheeks", "gaunt skull, jutting cheekbones",
  ],
  buildSmall: [
    "wiry thin neck, narrow bony shoulders",
    "skinny neck, hunched narrow frame",
    "stringy neck, sharp collarbones",
    "thin neck, sharp small shoulders",
  ],
  buildBig: [
    "thick neck and slab shoulders",
    "bull neck, sloped heavy shoulders",
    "squat compressed neck, huge trapezius",
    "massive neck, broad slab shoulders",
  ],
  buildAny: [
    "thick neck and slab shoulders", "wiry neck, narrow bony shoulders", "bull neck, sloped heavy shoulders",
    "long lean neck, sharp collarbones", "squat compressed neck, huge trapezius", "skinny neck, hunched narrow frame",
  ],
  wear: [
    "patched leather with rope straps", "rusted scrap plate over boiled leather",
    "coarse wool wraps and a scavenged cloak", "oilcloth rags with bone toggles",
    "quilted gambeson with a frayed collar", "a bare torso with one harness strap",
    "stiff hide jerkin with iron studs", "layered scavenged cloth and a fur collar",
  ],
  /** 🆕 Индустриальные сеттинги (40k / Fallout / cyberpunk): скрап, а не гамбезон. */
  wearIndustrial: [
    "rusted scrap plate riveted over fungal leather",
    "welded iron plates bolted unevenly over oilcloth rags",
    "stamped flak scraps with brass fittings and frayed straps",
    "oilcloth rags with bone toggles and wire stitching",
    "a bare torso with one chain-and-leather harness strap",
    "a scavenged carapace shoulder piece over coarse cloth",
    "layered hide and chain with a dented gorget",
    "coarse cloth wraps with a fuel-stained collar",
  ],
  marks: [
    "no marks at all", "no marks at all",
    "one old scar cluster across the right cheekbone",
    "burn mottling on the right cheek",
    "a warpaint smear over the right cheekbone and temple",
    "pockmarked patches along the right cheek",
    "a faded tattoo block on the right temple",
    "a wide split scar on the right cheek, clear of the eye",
  ],
  headwear: [
    "none", "none", "none", "none",
    "a worn leather cap", "a coarse hood pushed back off the brow",
    "cracked goggles pushed up on the forehead", "a dented iron helm",
    "a frayed cloth headband", "a single bone earring", "an iron nose ring",
    "a fur-lined cap with ear flaps",
  ],
  /** 🆕 Головное снаряжение индустриальных сеттингов. */
  headwearIndustrial: [
    "none", "none", "none",
    "a dented iron helm with crude rivets",
    "cracked goggles pushed up on the forehead",
    "a rebreather mask pushed up onto the brow",
    "a welded scrap skullcap",
    "a frayed cloth headband under a chain strap",
    "a single bone earring", "an iron nose ring",
  ],
  accent: [
    "dull amber", "rust orange", "pale cyan", "sour yellow", "blood maroon",
    "moss green", "bone cream", "tarnished copper", "bruise violet", "ash grey",
    "pale gold", "red ochre", "tarnished brass",
  ],
} as const;

export interface AppearanceRoll {
  seed: string;
  directives: string[];
  expressionKey: ExpressionKey;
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

function buildPoolFor(family: RaceFamily): readonly string[] {
  if (family === "goblinoid") return ROLL_TABLES.buildSmall;
  if (family === "ork" || family === "beast") return ROLL_TABLES.buildBig;
  return ROLL_TABLES.buildAny;
}

function eyeSetPoolFor(family: RaceFamily): readonly string[] {
  return family === "ork" || family === "goblinoid" || family === "beast"
    ? ROLL_TABLES.eyeSetHeavy
    : ROLL_TABLES.eyeSetAny;
}

/** 🆕 Индустриальные вселенные не носят гамбезоны и плащи. */
function isIndustrialUniverse(key?: string): boolean {
  return key === "warhammer40k" || key === "fallout" || key === "cyberpunk" || key === "halo";
}

export function rollAppearance(race?: string, universeKey?: string): AppearanceRoll {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  const seedNum = buf[0] >>> 0;
  const rnd = makeRng(seedNum);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length) % arr.length];
  const family = raceFamilyOf(race);
  const pool = expressionPoolFor(family);
  const expressionKey = pick(pool);
  const industrial = isIndustrialUniverse(universeKey);
  const wearPool = industrial ? ROLL_TABLES.wearIndustrial : ROLL_TABLES.wear;
  const headPool = industrial ? ROLL_TABLES.headwearIndustrial : ROLL_TABLES.headwear;
  const directives = [
    `hair: ${pick(ROLL_TABLES.hairColor)}, ${pick(ROLL_TABLES.hairShape)}`,
    `eye setting (NOT color, NOT shape): ${pick(eyeSetPoolFor(family))}`,
    `skin: ${pick(ROLL_TABLES.skinTone)}, ${pick(ROLL_TABLES.skinTexture)} — keep the species' own hue and add undertones`,
    `face: ${pick(ROLL_TABLES.faceShape)}`,
    `build: ${pick(buildPoolFor(family))} — must stay plausible for the species' size`,
    `expression: ${expressionKey} — copy this NAME verbatim into the expression field`,
    `wardrobe: ${pick(wearPool)} — adapt cut and coverage to gender and age; collar/shoulders only`,
    `marks: ${pick(ROLL_TABLES.marks)}`,
    `headwear (worn on the head/ears ONLY, no props): ${pick(headPool)}`,
    `palette accent: ${pick(ROLL_TABLES.accent)} — one of the 6-8 palette tones, this character's unique accent`,
  ];
  return { seed: seedNum.toString(16).padStart(8, "0"), directives, expressionKey };
}

// ============================================================================
// ГЕНЕРАЦИЯ.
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
  universe,
}: {
  characterIdea: CharacterIdea;
  unitDesc?: string;
  worldName?: string;
  worldDescription?: string;
  tone?: string;
  targetLanguage?: string;
  gameNid?: string;
  knownRace?: string;
  /** 🆕 Канон вселенной (worldSummary.universe); иначе детект по миру. */
  universe?: string;
}): Promise<AppearanceDossierResult> {
  const logger = getCurrentLogger();
  const loreRace = clean(inferRaceForCharacter(characterIdea, null, unitDesc));
  const raceHint = loreRace || clean(knownRace);
  const constraints = collectAppearanceConstraints(characterIdea, unitDesc);

  // 🆕 Вселенная резолвится ДО ролла: от неё зависят пулы одежды/головного убора.
  const canon: UniverseCanon | null = resolveUniverse(universe, worldName, worldDescription, tone);
  const universeBlock = universeCanonBlock(canon, "appearance");
  const roll = rollAppearance(raceHint, canon?.key);

  let canonEntry: RaceDossierEntry | null = raceHint ? (getCachedRaceEntry(gameNid, raceHint) ?? null) : null;
  if (!canonEntry && gameNid && raceHint) {
    canonEntry = await ensureRaceDossier({
      gameNid,
      race: raceHint,
      worldName,
      worldDescription,
      tone,
      targetLanguage,
      universe: canon?.label,
    });
  }
  const canonTraits = speciesTraitsFromCanon(canonEntry?.dossier);

  const systemMessage = `You are a character concept artist rolling a BRAND-NEW RANDOM look for an EXISTING character in a 16-bit SNES-era tactical RPG dialogue portrait (Master Prompt System v20.3).
The character's personality, job and backstory are already fixed and are NOT appearance instructions. NEVER derive looks from personality.
Binding inputs, in priority order:
1. UNIVERSE CANON — the setting is fixed; species biology, materials and craftsmanship must be native to it.
2. LORE APPEARANCE CONSTRAINTS — explicit visual facts from the character's own description. They win over the roll.
3. SPECIES CANON — the shared anatomy of this race. Copy it VERBATIM into raceTraits; every character of this race must show the identical species anatomy line.
4. RANDOM ROLL — server-drawn directives. Follow them literally for every trait they cover.
5. Everything else is yours to invent, but must stay plausible for the universe, species, gender, age and world.
SPECIES BIOLOGY IS ABSOLUTE: a grot/goblin is a small runt — never give it a bull neck, slab shoulders or a broad frame; an ork is huge and tusked. Rolled build and skin values shift INSIDE the species, they never turn the character into another species or another size class.
THE FRAME CONTAINS ONLY THE BUST — head, neck, shoulders and the top of the garment:
- NO weapons, blades, staves, clubs, tools, bags, pouches, cups, bottles, banners, shields, books, amulets or necklaces; nothing held, nothing resting over a shoulder, nothing poking in at the frame corners; NO hands or fingers in frame.
- accessories = ONLY headwear or ear/nose jewellery actually worn on the head (cap, hood, helm, goggles on the forehead, headband, earring, nose ring). Otherwise write "none".
- clothing describes only collar, shoulders and upper chest as the tight crop shows them.
FIXED SERVER CANON — never describe it, never contradict it:
- EYES ARE LOCKED: one solid dark round mass per eye, no highlights, no sclera, no iris/pupil, moderate size, neutral round shape. The eyes field carries ONLY the SETTING (how deep-set under the brow, spacing). If a lore constraint says "squinting" or "glowing" eyes, keep only the fact that they are deep-set — ignore the shape. The setting must agree with the species brow (heavy brow ridge → deep-set, never "flat brow").
- EXPRESSION comes ONLY from brows and mouth. The expression field must start with the EXPRESSION NAME given in the roll, verbatim, then " — " and a max ~12-word read. Allowed names: ${EXPRESSION_NAMES}.
- Teeth/tusks are PERMANENT ANATOMY (declare them in raceTraits/face), never an expression; the mouth stays closed around them unless the chosen block says otherwise.
- LIGHTING is flat even frontal — no chiaroscuro, no shadow zones, no rim light, no glow.
- BACKGROUND is flat sage-green RGB(128,160,128) / #80A080. Never describe background or scenery.
- FRAMING is a tight head-and-shoulders close-up, three-quarter view with the character's RIGHT side toward the viewer, gaze to the LEFT edge. Never describe camera angle or head turn.
- MARKS sit on the RIGHT cheek and temple, clear of the eyes, as bold wide pixel clusters.
- RENDERING: hard aliased edges, no anti-aliasing, NO ink outlines, classic ordered dithering allowed, STRICTLY 14 colors total, readable at 64x64.
Never fall back to a "default" face: no generic grim warrior, no automatic scars, no automatic hood. If the roll says "no marks at all", write "none"; if headwear is "none", write "none".
${universeBlock}
Field budgets (HARD):
- summary: ONE sentence, max ~22 words — race + status + the most striking visual trait of THIS roll (never a held object).
- race: species name ONLY (1-4 words). raceTraits: the SPECIES CANON line, verbatim.
- face (~26 words), expression (NAME + ~12), build (~14), eyes (~12, SETTING ONLY), hair (~22), accessories (~14, headwear only).
- skin (~30 words): base color + UNDERTONES + condition/texture, muted values, species hue kept, no lighting talk.
- clothing (~26 words): garments, materials, colors, damage, straps — collar/shoulders only.
- distinctiveFeatures (~26 words): marks on the RIGHT cheek/temple, clear of the eyes, as bold wide clusters. "none" if there are none.
- palette: 6 to 8 entries "#RRGGBB name" with SHORT color names (1-3 words, never a sentence), muted CRT-era tones, one near-black tone, the rolled accent, plus a pale ivory tone if teeth/tusks show. Every tone clearly away from #80A080.
- vibe: 2-6 words.
No explanations, no backstory retelling, no "indicating/suggesting/emphasizing" filler.
Do NOT write any image-generator prompt, atlas layout, coordinates or pixel sizes.
Keep proper names as-is. No markdown.`;

  const constraintBlock = constraints.length
    ? constraints.map((c) => `- ${c}`).join("\n")
    : "- none: the lore says nothing concrete about looks, everything is free";

  const speciesBlock = canonTraits
    ? `SPECIES CANON (shared by every ${raceHint} in this world — copy VERBATIM into raceTraits, no rephrasing, no individual quirks):
${canonTraits}`
    : `SPECIES CANON (not established yet): describe the species-level anatomy in raceTraits — skull, jaw, brow, ears, nose, teeth, neck mass, typical size, species hide/skin base. No individual quirks: this line will become the shared canon of the race.`;

  const prompt = `ROLL SEED: ${roll.seed} — this is a fresh random appearance; ignore any look this character may have had before.
Character first name: ${characterIdea.firstName}
Full name: ${characterIdea.fullName ?? "n/a"}
Gender: ${characterIdea.gender}
Age: ${characterIdea.age ?? "n/a"}
Universe / setting: ${universeLabel(canon)}
Class direction (garment plausibility ONLY — not a face template, not a weapon to draw): ${characterIdea.classDirection ?? "n/a"}
Species: ${raceHint || "unknown — pick one native to the universe and keep it consistent inside this dossier"}
World: ${worldName ?? "n/a"}
World description (art direction only, NOT facial features): ${clean(worldDescription).slice(0, 1200) || "n/a"}
Tone: ${tone ?? "n/a"}
LORE APPEARANCE CONSTRAINTS (HARD — these override the roll; objects/weapons already stripped, the frame is bust-only):
${constraintBlock}
${speciesBlock}
RANDOM ROLL (mandatory unless the universe canon or a lore constraint contradicts it):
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

  const finalRace = raceHint || clean(compact.race) ||
    clean(inferRaceForCharacter(characterIdea, compact, unitDesc));
  if (finalRace) compact.race = finalRace;

  if (!canonEntry && gameNid && finalRace) {
    canonEntry = await ensureRaceDossier({
      gameNid,
      race: finalRace,
      worldName,
      worldDescription,
      tone,
      targetLanguage,
      universe: canon?.label,
    });
  }

  const sharedTraits = speciesTraitsFromCanon(canonEntry?.dossier);
  if (sharedTraits) compact.raceTraits = sharedTraits;

  const exprKey = resolveExpressionKey(compact.expression, finalRace, roll.seed, roll.expressionKey);
  compact.expression = expressionFieldFor(exprKey);

  const family = raceFamilyOf(finalRace);
  compact.eyes = sanitizeEyeSetting(compact.eyes) || eyeSettingFallbackFor(family) ||
    "set evenly under a flat brow";

  compact.clothing = stripPropPhrases(compact.clothing) || "a plain coarse collar";
  compact.summary = stripPropPhrases(compact.summary) || compact.summary;
  compact.distinctiveFeatures = stripPropPhrases(compact.distinctiveFeatures) || "none";

  const dossier: AppearanceDossier = {
    ...compact,
    portraitPrompt: buildPortraitPrompt(compact, {
      tone,
      worldName,
      worldDescription,
      race: compact.race,
      age: characterIdea.age,
      gender: characterIdea.gender,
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

  if (lang && canonEntry?.lang === lang && canonEntry.translated?.anatomy) {
    dossierTranslated = { ...(dossierTranslated ?? {}), raceTraits: canonEntry.translated.anatomy };
  }

  logger.info(
    `[appearance-dossier] rolled a new look for ${characterIdea.firstName} (seed=${roll.seed}, race=${compact.race || "—"}, universe=${universeLabel(canon)}, expression=${exprKey}, species canon=${sharedTraits ? "shared" : "own"}, lore constraints=${constraints.length}${gameNid ? `, game=${gameNid}` : ""})`,
  );

  return { dossier, dossierTranslated, lang, seed: roll.seed };
}

// ============================================================================
// Перевод снапшота БЕЗ ролла.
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
// ОСВЕЖЕНИЕ СНАПШОТА (без LLM): раса из лора, raceTraits по канону, промпт.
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
    age: characterIdea?.age,
    gender: characterIdea?.gender,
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
      // перевод дозаполненного поля не критичен
    }
  }
  if (lang && canonEntry?.lang === lang && canonEntry.translated?.anatomy) {
    translatedPatch = { ...(translatedPatch ?? {}), raceTraits: canonEntry.translated.anatomy };
  }

  return { dossier: next, changed, translatedPatch };
}

// ============================================================================
// Массовая генерация досье для новых персонажей главы.
// 🆕 universe принимается в ctx; если вызывающий его не передал — вселенная
// выводится детерминированно из мира/описания (старый пайплайн продолжает работать).
// ============================================================================
export async function attachAppearanceDossiers(
  characters: Character[],
  ctx: {
    worldName?: string;
    worldDescription?: string;
    tone?: string;
    targetLanguage?: string;
    gameNid?: string;
    universe?: string;
  },
): Promise<number> {
  const logger = getCurrentLogger();
  if (!characters || characters.length === 0) return 0;
  const targets = characters.filter((c) => !c.appearanceDossier && c.characterIdea);
  if (targets.length === 0) return 0;

  const canon = resolveUniverse(ctx.universe, ctx.worldName, ctx.worldDescription, ctx.tone);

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
        universe: canon?.label,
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
    `[appearance-dossier] Attached ${count}/${targets.length} random-look dossier(s) during chapter generation (universe=${universeLabel(canon)})`,
  );
  return count;
}