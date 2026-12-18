// ============================================================================
// 🆕 v20.3 / волна 15: БИБЛИОТЕКА EXPRESSION-блоков + видовая биология.
//
// Блок выражения — замок результата: текст блока НЕ сочиняется моделью.
// КЛЮЧ выбирает LLM по характеру/роли/лору персонажа (единственное место, где
// личность влияет на облик). Ролл и hash — только fallback.
// Поле expression = "ИМЯ — read", сборщик подставляет полный блок + gaze + mood.
//
// 🆕 ВОЛНА 15.1:
//   • expressionFieldFor(key, hasTusks) — ВИДОВОЙ короткий read: у человека
//     FEROCIOUS BATTLE GRIN читается как «bared teeth», а не «tusks»;
//   • hash-fallback берётся из ВЗВЕШЕННОГО видового пула, а не из всех восьми;
//   • у нечеловеческих-но-безклыких видов формулировка зубов нейтральная.
//
// 🆕 ВОЛНА 15.2 — БЛОК НЕ ВЛАДЕЕТ АНАТОМИЕЙ НОСА:
//  _expression описывает ТОЛЬКО брови, рот, челюсть, щёки, шею. Форму носа
//   задаёт видовая анатомия (raceTraits/face). Раньше CUNNING диктовал
//   «pointed nose» (спорил с гротом «bulbous hooked nose»), а FEROCIOUS —
//   «broad flat nose» (спорил с человеком «prominent nose»). Обе привязки
//   убраны: «Wrinkled nose» / «Flared wide nostrils».
//
// Модуль чистый: без Deno-IO и без LLM.
// ============================================================================

export type ExpressionKey =
  | "BURNING_FURY"
  | "DEAD_EMPTINESS"
  | "SORROWFUL_COLD_RESOLVE"
  | "CONTENTED_SATISFACTION"
  | "FEROCIOUS_BATTLE_GRIN"
  | "CUNNING_GREEDY_SMIRK"
  | "PROUD_CONTEMPT"
  | "NERVOUS_FEAR";

export type RaceFamily =
  | "human" | "ork" | "goblinoid" | "undead" | "daemon" | "construct" | "beast" | "other";

export interface ExpressionBlock {
  key: ExpressionKey;
  name: string;
  short: string;
  /** 🆕 Короткий read для видов БЕЗ клыков (иначе человек «с бивнями»). */
  shortNoTusks?: string;
  block: string;
  gaze: string;
  mood: string;
  moodSource: string;
  showsTeeth: boolean;
  /** Рот открыт в этом блоке (влияет на формулировку клыков). */
  mouthOpen: boolean;
  /** Подсказка модели: каким персонажам этот блок подходит. */
  bestFor: string;
}

export const EXPRESSION_LIBRARY: Record<ExpressionKey, ExpressionBlock> = {
  BURNING_FURY: {
    key: "BURNING_FURY",
    name: "BURNING FURY",
    short: "mid-shout snarl, brows slashed into a deep V, teeth bared",
    block:
      "Brows slashed down and inward in a deep aggressive V, heavy crease between them. " +
      "Mouth open in a mid-shout snarl, upper teeth bared as a single bold white pixel row, jaw clenched wide. " +
      "Cheeks and neck tense. The face of a veteran who has lost everything and is still fighting. " +
      "STRICTLY FORBIDDEN: calm face, closed mouth, smiling, relaxed brows, empty stare.",
    gaze: "burn with flat cold hatred",
    mood: "Savage",
    moodSource: "burning fury expression and colors",
    showsTeeth: true,
    mouthOpen: true,
    bestFor: "enraged berserkers, zealots, haters, anyone whose defining trait is fury or vengeance",
  },
  DEAD_EMPTINESS: {
    key: "DEAD_EMPTINESS",
    name: "DEAD EMPTINESS",
    short: "slack expressionless face, flat brows, hollow thousand-yard stare",
    block:
      "Face totally expressionless and slack — mouth a single straight flat horizontal dark line, lips relaxed and closed. " +
      "Brows perfectly flat and horizontal, no furrow, no crease. Jaw loose, cheeks slack, no tension anywhere. " +
      "The terrifying calm of a man who feels nothing — just absence. " +
      "STRICTLY FORBIDDEN: angry brows, snarling, teeth-baring, smirking, frowning, any muscular tension.",
    gaze:
      "stare straight ahead, utterly VACANT — a hollow thousand-yard stare looking through the viewer at nothing",
    mood: "Hollow",
    moodSource: "expressionless slack face and cold drained colors",
    showsTeeth: false,
    mouthOpen: false,
    bestFor: "hollowed-out veterans, the numb, soulless killers, constructs, the emotionally dead",
  },
  SORROWFUL_COLD_RESOLVE: {
    key: "SORROWFUL_COLD_RESOLVE",
    name: "SORROWFUL COLD RESOLVE",
    short: "quiet grief in the brows, lips pressed firm, jaw set",
    block:
      "Brows drawn slightly together and tilted up at the inner corners in quiet grief — not angry, not flat. " +
      "Mouth closed, lips pressed into a firm slightly downturned line of resolve, jaw set. " +
      "Faint tension in the cheeks from swallowing emotion. " +
      "The face of a veteran combat medic who has lost comrades and still walks into the fire. " +
      "STRICTLY FORBIDDEN: smiling, laughing, snarling, teeth showing, open mouth, crying tears, completely blank face.",
    gaze:
      "hold a steady, grief-hardened stare — someone who has seen too much and keeps going anyway",
    mood: "Grief-hardened",
    moodSource: "sorrowful resolved expression and muted colors",
    showsTeeth: false,
    mouthOpen: false,
    bestFor: "duty-bound survivors, medics, mourners, grim stoics who carry losses and keep going",
  },
  CONTENTED_SATISFACTION: {
    key: "CONTENTED_SATISFACTION",
    name: "CONTENTED SATISFACTION",
    short: "gentle closed-mouth smile, soft raised brows, warm easy face",
    block:
      "Gentle closed-mouth smile, corners clearly turned UP in bold pixel steps, lips relaxed, no teeth. " +
      "Brows soft and slightly raised in pleasant ease. " +
      "Cheeks pushed up gently by the smile, faint warm blush as simple rosy pixel dithering on the cheekbones. " +
      "Jaw loose, no tension. " +
      "The face of a veteran enjoying a rare quiet moment — satisfied, warm, quietly happy. " +
      "STRICTLY FORBIDDEN: frowning, downturned mouth, snarling, teeth baring, open laughing mouth, crying, blank face, angry brows.",
    gaze: "hold a warm, easy, contented gaze — relaxed and at peace",
    mood: "Warm contented",
    moodSource: "relaxed happy expression",
    showsTeeth: false,
    mouthOpen: false,
    bestFor: "good-natured, well-fed, cheerful or paternal characters; anyone at peace or pleased with life",
  },
  FEROCIOUS_BATTLE_GRIN: {
    key: "FEROCIOUS_BATTLE_GRIN",
    name: "FEROCIOUS BATTLE GRIN",
    short: "wide savage leer, tusks past the upper lip, brows crushed down",
    shortNoTusks: "wide savage leer, bared teeth past the lip, brows crushed down",
    block:
      "Wide savage grin — mouth stretched horizontally in a broad menacing leer, lips pulled back exposing " +
      "two large lower-jaw TUSKS rising past the upper lip as bold ivory-white pixel blocks " +
      "(tusks are permanent orc anatomy, always visible, NOT an expression). " +
      "Mouth otherwise CLOSED — no open roaring maw, no tongue, no throat visible. " +
      "Brows crushed down in a deep aggressive V-shaped furrow with heavy crease lines. " +
      "Flared wide nostrils. " +
      "The face of a berserker who enjoys the fight too much — ferocious, hungry, alive with bloodlust. " +
      "STRICTLY FORBIDDEN: open mouth, roaring, calm expression, neutral mouth, relaxed face, sad expression.",
    gaze: "burn with flat predatory menace",
    mood: "Savage",
    moodSource: "ferocious expression and colors",
    showsTeeth: true,
    mouthOpen: false,
    bestFor: "brutes who love fighting, boisterous warbosses, bloodthirsty predators, gleeful bullies",
  },
  CUNNING_GREEDY_SMIRK: {
    key: "CUNNING_GREEDY_SMIRK",
    name: "CUNNING GREEDY SMIRK",
    short: "one-sided sly smirk, asymmetric schemer's brow, mouth closed",
    block:
      "One-sided sly smirk — mouth CLOSED, corners pulled sharply to one side and slightly up in an asymmetric " +
      "knowing leer, one corner higher than the other, lips thin and stretched. NO teeth showing, NO open mouth. " +
      "One brow raised high in mock innocence while the other sits low and angled — the classic schemer's asymmetric brow. " +
      "Wrinkled nose, chin tilted slightly down so the gaze cuts upward. " +
      "The face of a scavenger who just spotted something valuable and is already planning how to steal it — sly, greedy, amused. " +
      "STRICTLY FORBIDDEN: symmetric smile, open mouth, teeth baring, snarling, angry brows, blank expression, sad expression.",
    gaze: "dart sideways with sly opportunistic cunning",
    mood: "Sneaky",
    moodSource: "cunning expression and colors",
    showsTeeth: false,
    mouthOpen: false,
    bestFor: "thieves, scavengers, schemers, grots and tricksters, greedy opportunists, sly politicians",
  },
  PROUD_CONTEMPT: {
    key: "PROUD_CONTEMPT",
    name: "PROUD CONTEMPT",
    short: "cold closed-mouth sneer, one brow arched high, chin lifted",
    block:
      "One corner of the closed mouth pulled down in a cold sneer, lips thin and pressed, the other corner flat. " +
      "NO teeth showing, NO open mouth. One brow arched high while the other stays low and heavy, a deep crease " +
      "above the nose. Chin lifted so the gaze looks down at the viewer. Cheeks hollow, nostrils slightly flared. " +
      "The face of a high-born commander who has already decided you are beneath him — proud, disdainful, unimpressed. " +
      "STRICTLY FORBIDDEN: warm smile, open mouth, teeth baring, snarling, symmetric raised brows, fearful expression, blank face.",
    gaze: "look down with cold, unhurried disdain",
    mood: "Haughty",
    moodSource: "contemptuous sneer and cold colors",
    showsTeeth: false,
    mouthOpen: false,
    bestFor: "arrogant nobz and officers, nobles, snobs, coldly superior veterans, disciplinarians",
  },
  NERVOUS_FEAR: {
    key: "NERVOUS_FEAR",
    name: "NERVOUS FEAR",
    short: "tight stretched mouth, inner brows pinched up, tense jaw",
    block:
      "Mouth closed and stretched tight in a thin wavering line, corners pulled back and slightly down, lips pressed thin. " +
      "NO teeth showing, NO open mouth. Inner brow corners raised and pinched together in alarm while the outer ends " +
      "drop — a worried peaked brow, NOT an angry V. Jaw tense, tendons standing out on the thin neck, cheeks sucked in. " +
      "The face of a small runt who has just realised the fight is coming his way — jumpy, cowardly, already calculating an escape. " +
      "STRICTLY FORBIDDEN: calm face, smiling, snarling, angry V brows, teeth baring, open shouting mouth, blank expressionless face.",
    gaze: "dart toward the nearest exit with jumpy, cornered alarm",
    mood: "Jumpy",
    moodSource: "fearful pinched expression and cold drained colors",
    showsTeeth: false,
    mouthOpen: false,
    bestFor: "cowards, grots and runts, pressed conscripts, thieves caught in the act, the perpetually terrified",
  },
};

export const EXPRESSION_KEYS = Object.keys(EXPRESSION_LIBRARY) as ExpressionKey[];
export const EXPRESSION_NAMES = EXPRESSION_KEYS.map((k) => EXPRESSION_LIBRARY[k].name).join(" | ");

/** Меню выбора для промпта: имя + read + кому подходит. */
export function expressionMenu(): string {
  return EXPRESSION_KEYS.map((k) => {
    const b = EXPRESSION_LIBRARY[k];
    return `- ${b.name} — ${b.short}. Best for: ${b.bestFor}.`;
  }).join("\n");
}

// ============================================================================
// Видовая биология. Локальная эвристика (НЕ raceKeyOf из race-dossier-store):
// сборщик промпта обязан оставаться чистым и синхронным.
// ============================================================================
export function raceFamilyOf(race?: string): RaceFamily {
  const r = (race ?? "").toLowerCase();
  if (!r) return "other";
  if (/goblin|grot|gretchin|snotling|hobgoblin|gremlin|kobold|imp\b/.test(r)) return "goblinoid";
  if (/\borc|\bork|orruk|uruk|ogryn|ogre|troll/.test(r)) return "ork";
  if (/undead|skelet|zombie|lich|vampir|wight|ghoul|revenant|corpse/.test(r)) return "undead";
  if (/daemon|demon|devil|fiend|hellspawn/.test(r)) return "daemon";
  if (/android|automaton|robot|cyborg|golem|construct|mech\b|machine/.test(r)) return "construct";
  if (/beast|werewolf|lycan|lizard|saurus|dragon|gnoll|minotaur|centaur|harpy|naga|squig/.test(r)) return "beast";
  if (/human|humie|\belf|eldar|dwarf|squat|gnome|halfling|hobbit/.test(r)) return "human";
  return "other";
}

export function isMonsterFamily(family: RaceFamily): boolean {
  return family === "ork" || family === "goblinoid" || family === "beast" ||
    family === "daemon" || family === "construct";
}

export function skinExclusionsFor(family: RaceFamily): string {
  switch (family) {
    case "ork":
    case "goblinoid":
      return "NOT bright neon green, NOT lime, NOT grey-corpse";
    case "beast":
      return "NOT neon, NOT lime, NOT candy-bright";
    case "undead":
      return "NOT healthy pink, NOT rosy, NOT sun-tanned";
    case "daemon":
      return "NOT pastel, NOT candy-bright, NOT healthy human pink";
    case "construct":
      return "NOT flesh-pink, NOT sweaty, NOT veined";
    case "human":
      return "NOT grey, NOT green, NOT corpse-white";
    default:
      return "NOT neon, NOT vibrant, NOT corpse-white";
  }
}

export function skinFallbackFor(family: RaceFamily): string {
  switch (family) {
    case "ork":
      return "deep moss-green skin with olive-grey undertones, weathered and battle-scarred, muted earthy green";
    case "goblinoid":
      return "muted olive-green skin with greenish-yellow undertones, warty and grimy, swampy tones";
    case "undead":
      return "ashen desaturated skin with cold violet undertones, dry and cracked";
    case "daemon":
      return "dull brick-red skin with charcoal undertones, coarse and scorched";
    case "construct":
      return "flat iron-grey plating with cold slate undertones, scratched and oil-stained";
    case "beast":
      return "muted tawny hide with grey-brown undertones, coarse and matted";
    default:
      return "weathered tan skin with warm olive undertones, sun-worn and slightly ruddy";
  }
}

/** v20.3 требует undertones в SKIN TONE — дописываем видовые, если LLM не дал. */
export function speciesUndertoneFor(family: RaceFamily): string {
  switch (family) {
    case "ork":
      return "olive-grey undertones";
    case "goblinoid":
      return "greenish-yellow undertones";
    case "undead":
      return "cold violet undertones";
    case "daemon":
      return "charcoal undertones";
    case "construct":
      return "cold slate undertones";
    case "beast":
      return "grey-brown undertones";
    default:
      return "warm olive undertones";
  }
}

export function eyeSettingFallbackFor(family: RaceFamily): string {
  switch (family) {
    case "ork":
      return "set deep under a heavy orcish brow ridge";
    case "goblinoid":
      return "set deep beneath a heavy brow ridge on a small sharp face";
    case "beast":
      return "set deep beneath a heavy brow ridge";
    default:
      return "";
  }
}

/**
 * Валидный набор = ВСЕ блоки для любой расы. Видовые гейты убраны: довольный
 * орк и хитрый человек возможны. Правдоподобие зубов обеспечивает
 * renderExpressionBlock, а не запрет эмоции.
 */
export function expressionPoolFor(_family: RaceFamily): ExpressionKey[] {
  return [...EXPRESSION_KEYS];
}

/** Взвешенный пул для случайного FALLBACK (когда модель не выбрала сама). */
export function preferredExpressionPoolFor(family: RaceFamily): ExpressionKey[] {
  switch (family) {
    case "ork":
      return [
        "FEROCIOUS_BATTLE_GRIN", "FEROCIOUS_BATTLE_GRIN", "BURNING_FURY", "BURNING_FURY",
        "PROUD_CONTEMPT", "CONTENTED_SATISFACTION", "DEAD_EMPTINESS",
      ];
    case "goblinoid":
      return [
        "CUNNING_GREEDY_SMIRK", "CUNNING_GREEDY_SMIRK", "NERVOUS_FEAR", "NERVOUS_FEAR",
        "BURNING_FURY", "DEAD_EMPTINESS",
      ];
    case "undead":
      return ["DEAD_EMPTINESS", "DEAD_EMPTINESS", "SORROWFUL_COLD_RESOLVE", "SORROWFUL_COLD_RESOLVE", "BURNING_FURY"];
    case "daemon":
      return ["BURNING_FURY", "BURNING_FURY", "FEROCIOUS_BATTLE_GRIN", "CUNNING_GREEDY_SMIRK", "PROUD_CONTEMPT"];
    case "construct":
      return ["DEAD_EMPTINESS", "DEAD_EMPTINESS", "DEAD_EMPTINESS", "BURNING_FURY", "SORROWFUL_COLD_RESOLVE"];
    case "beast":
      return ["FEROCIOUS_BATTLE_GRIN", "FEROCIOUS_BATTLE_GRIN", "BURNING_FURY", "BURNING_FURY", "NERVOUS_FEAR"];
    default:
      return [
        "SORROWFUL_COLD_RESOLVE", "PROUD_CONTEMPT", "BURNING_FURY", "DEAD_EMPTINESS",
        "CONTENTED_SATISFACTION", "CUNNING_GREEDY_SMIRK", "NERVOUS_FEAR", "FEROCIOUS_BATTLE_GRIN",
      ];
  }
}

/**
 * Клыки-бивни — ПОСТОЯННАЯ анатомия орка, а не выражение.
 * Гоблиноид НЕ получает их по умолчанию (гретчин = игольчатые зубы),
 * отрицания в анатомии («no tusks», «toothless») читаются корректно.
 */
const TUSK_NEGATION =
  /\bno\s+(?:visible\s+|lower\s+|upper\s+|big\s+)?tusks?\b|\btuskless\b|\bwithout\s+(?:any\s+)?tusks?\b|\bno\s+teeth\b|\btoothless\b|\bmissing\s+teeth\b|\btooth\s+gaps\s+only\b/i;

export function hasPermanentTusks(family: RaceFamily, ...texts: (string | undefined)[]): boolean {
  const t = texts.filter(Boolean).join(" ").toLowerCase();
  if (TUSK_NEGATION.test(t)) return false;
  if (/\btusks?\b|\bfangs?\b/.test(t)) return true;
  return family === "ork";
}

/** Мелкий народец не может получить шею быка: биология вида побеждает ролл. */
const SMALL_FOLK_HEAVY =
  /bull neck|thick neck|slab shoulders|huge trapezius|barrel|massive|broad shoulders|broad frame|sloped heavy shoulders|tree-trunk/i;

export function alignBuildToSpecies(build: string, family: RaceFamily): string {
  const b = (build ?? "").trim();
  if (!b) return b;
  if (family === "goblinoid" && SMALL_FOLK_HEAVY.test(b)) {
    return "wiry thin neck, narrow bony shoulders, small hunched frame";
  }
  return b;
}

// ============================================================================
// Резолв ключа: имя → ключ, свободный текст старого досье → ближайшее по
// смыслу, иначе детерминированный выбор из ВЗВЕШЕННОГО видового пула.
// ============================================================================
const KEYWORD_HINTS: Array<[RegExp, ExpressionKey]> = [
  [/fury|furious|angry|anger|rage|raging|shout|snarl|snarling|scowl|bared|teeth-baring/i, "BURNING_FURY"],
  [/vacant|empty|emptiness|blank|slack|dead|expressionless|thousand|numb|hollow/i, "DEAD_EMPTINESS"],
  [/sorrow|grief|grieving|mourn|resolve|resolute|grim|duty|weary|stoic|sad/i, "SORROWFUL_COLD_RESOLVE"],
  [/content|smile|smiling|happy|warm|pleased|calm|gentle|satisfied|ease/i, "CONTENTED_SATISFACTION"],
  [/ferocious|savage|battle grin|grin|tusk|berserk|bloodlust|predatory|leer/i, "FEROCIOUS_BATTLE_GRIN"],
  [/smirk|sly|cunning|scheming|greedy|scaveng|opportunistic|knowing/i, "CUNNING_GREEDY_SMIRK"],
  [/contempt|disdain|sneer|haughty|proud|arrogant|superior|snob|scorn|dismissive/i, "PROUD_CONTEMPT"],
  [/nervous|fear|fearful|afraid|coward|terrified|panic|jumpy|anxious|timid|alarm|wary/i, "NERVOUS_FEAR"],
];

function hashOf(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function matchExpressionKey(raw?: string): ExpressionKey | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  const norm = s.toUpperCase().replace(/[^A-Z]+/g, " ").trim();
  for (const key of EXPRESSION_KEYS) {
    const name = EXPRESSION_LIBRARY[key].name;
    if (norm.startsWith(name) || norm === key.replace(/_/g, " ")) return key;
  }
  for (const [re, key] of KEYWORD_HINTS) if (re.test(s)) return key;
  return null;
}

export function resolveExpressionKey(
  raw: string | undefined,
  race: string | undefined,
  seed?: string,
  fallbackKey?: ExpressionKey,
): ExpressionKey {
  const family = raceFamilyOf(race);
  const pool = expressionPoolFor(family);
  const matched = matchExpressionKey(raw);
  if (matched && pool.includes(matched)) return matched;
  if (fallbackKey && pool.includes(fallbackKey)) return fallbackKey;
  if (matched) {
    const analog: Record<ExpressionKey, ExpressionKey> = {
      CONTENTED_SATISFACTION: "CUNNING_GREEDY_SMIRK",
      FEROCIOUS_BATTLE_GRIN: "BURNING_FURY",
      CUNNING_GREEDY_SMIRK: "BURNING_FURY",
      SORROWFUL_COLD_RESOLVE: "DEAD_EMPTINESS",
      BURNING_FURY: "BURNING_FURY",
      DEAD_EMPTINESS: "DEAD_EMPTINESS",
      PROUD_CONTEMPT: "PROUD_CONTEMPT",
      NERVOUS_FEAR: "NERVOUS_FEAR",
    };
    const mapped = analog[matched];
    if (pool.includes(mapped)) return mapped;
  }
  // 🆕 Fallback — из взвешенного видового пула, а не из всех восьми подряд.
  const fallbackPool = preferredExpressionPoolFor(family);
  const basis = `${seed ?? ""}|${race ?? ""}|${raw ?? ""}`;
  return fallbackPool[hashOf(basis) % fallbackPool.length];
}

/**
 * 🆕 Поле досье: "ИМЯ — read". Read ВИДОВОЙ: безклыкий вид не читает «tusks».
 * Ключ резолвится по имени, поэтому смена read ничего не ломает.
 */
export function expressionFieldFor(key: ExpressionKey, hasTusks = true): string {
  const b = EXPRESSION_LIBRARY[key];
  const short = !hasTusks && b.shortNoTusks ? b.shortNoTusks : b.short;
  return `${b.name} — ${short}`;
}

const ORK_TUSK_PHRASE =
  /two large lower-jaw TUSKS rising past the upper lip as bold ivory-white pixel blocks \(tusks are permanent orc anatomy, always visible, NOT an expression\)/;
const FORBIDDEN_MARKER = "STRICTLY FORBIDDEN:";

/**
 * Полный текст блока с адаптациями:
 *   • клыки — у орочьего семейства; у прочих клыкастых видов своя формулировка;
 *   • у гуманоидов зубы описываются нейтрально, без «species dentition»;
 *   • «a man who» → «a woman who» для женских персонажей;
 *   • при постоянных клыках декларация вставляется ПЕРЕД списком запретов и
 *     учитывает, открыт рот в этом блоке или закрыт (без самопротиворечий).
 *
 * 🆕 Форму носа блок больше НЕ диктует нигде — её задаёт видовая анатомия,
 * поэтому видовая заплатка «pointed nose → nose» не нужна.
 */
export function renderExpressionBlock(
  key: ExpressionKey,
  family: RaceFamily,
  gender?: string,
  hasTusks = false,
): string {
  const entry = EXPRESSION_LIBRARY[key];
  let text = entry.block;

  if (key === "FEROCIOUS_BATTLE_GRIN" && family !== "ork") {
    const plainTeeth = "upper and lower teeth as a single bold ivory-white pixel row";
    text = text.replace(
      ORK_TUSK_PHRASE,
      hasTusks
        ? "two lower-jaw TUSKS rising past the upper lip as bold ivory-white pixel blocks (permanent species anatomy, always visible, NOT an expression)"
        : isMonsterFamily(family)
        ? `${plainTeeth} (permanent species dentition, NOT an expression)`
        : plainTeeth,
    );
  }

  if ((gender ?? "").toLowerCase().startsWith("f")) {
    text = text.replace("of a man who feels nothing", "of a woman who feels nothing");
  }

  if (hasTusks && !/TUSKS/.test(text)) {
    let tuskLine: string;
    if (entry.mouthOpen) {
      tuskLine =
        "Two lower TUSKS are permanent species anatomy — bold ivory-white pixel blocks rising past the " +
        "upper lip and framing the open snarl; they are anatomy, not part of the expression.";
    } else {
      text = text
        .replace(/NO teeth showing/gi, "NO teeth bared")
        .replace(/\bno teeth\b/gi, "no teeth bared")
        .replace(/teeth showing/gi, "teeth baring");
      tuskLine =
        "Two lower TUSKS are permanent species anatomy — they stay visible past the closed lips as bold " +
        "ivory-white pixel blocks; they are NOT bared teeth and NOT part of the expression.";
    }
    const idx = text.indexOf(FORBIDDEN_MARKER);
    text = idx >= 0
      ? `${text.slice(0, idx)}${tuskLine} ${text.slice(idx)}`
      : `${text} ${tuskLine}`;
  }

  return text;
}