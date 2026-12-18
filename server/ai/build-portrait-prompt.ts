import type { AppearanceDossier } from "@/ai/types/appearance-dossier.ts";
import {
  alignBuildToSpecies,
  EXPRESSION_LIBRARY,
  eyeSettingFallbackFor,
  hasPermanentTusks,
  isMonsterFamily,
  raceFamilyOf,
  renderExpressionBlock,
  resolveExpressionKey,
  skinExclusionsFor,
  skinFallbackFor,
  speciesUndertoneFor,
  type RaceFamily,
} from "@/ai/portrait-expression-library.ts";
// ============================================================================
// 🆕 v20.3: ДЕТЕРМИНИРОВАННАЯ сборка портретного промпта. БЕЗ LLM.
//
// Блочный формат: opening → LIGHTING → EYES → EXPRESSION → Subject → SKIN TONE
// → DETAILS → RENDERING (пустая строка между блоками).
//
// FIXED во всех промптах: SNES-сетка + ordered dithering; плоский фронтальный
// свет и фон ровно RGB(128,160,128)/#80A080; залоченные глаза (тёмный круг,
// ~1/6 ширины лица, нейтральная форма); aliased edges, no AA, NO ink outlines,
// строго 14 цветов, читаемость 64x64, tight head-and-shoulders, 3/4 RIGHT,
// gaze LEFT, 4:3 1K; NOTHING BUT THE BUST — никаких предметов и рук в кадре.
//
// CHARACTER: настроение/место тени, посадка глаз + gaze, EXPRESSION из
// библиотеки, Subject / SKIN TONE / DETAILS, строка палитры (6–8 muted тонов).
//
// ГИГИЕНА: дедуп клауз face × raceTraits × build; видовая МАССА снимается при
// индивидуальном build, видовой РАЗМЕР сохраняется; мелкий народец не получает
// шею быка; база кожи и undertones вида не теряются; клыки — анатомия;
// имена тонов из таблицы цветов.
// 🆕 фикс-правило меток не дублируется даже без союза «as» («…, bold wide pixel
// cluster»); броня/флак важнее лямки в garmentHint; шумовые хвосты («visible»)
// снимаются с клауз лица.
// ============================================================================
export interface PortraitPromptContext {
  tone?: string;
  worldName?: string;
  worldDescription?: string;
  maxChars?: number;
  age?: string;
  gender?: string;
  /** @deprecated класс/роль в промпт не попадают. */
  role?: string;
  /** @deprecated класс/роль в промпт не попадают. */
  klass?: string;
  /** @deprecated совместимость вызовов. */
  gameNid?: string;
  race?: string;
  /** @deprecated видового канона расы в сборщике нет. */
  raceDossier?: unknown;
}

export const PORTRAIT_PROMPT_MAX_CHARS = 6400;
export const GENERATION_KEY_HEX = "#80A080";
/** Игровой кадр библиотеки (bake). */
export const PORTRAIT_ART_W = 96;
export const PORTRAIT_ART_H = 80;
/** Канвас генерации v20.3: 4:3, 1K. */
export const PORTRAIT_GEN_W = 1024;
export const PORTRAIT_GEN_H = 768;
/** @deprecated алиасы под старое имя. */
export const PORTRAIT_CANVAS_W = PORTRAIT_GEN_W;
export const PORTRAIT_CANVAS_H = PORTRAIT_GEN_H;
/** @deprecated сетка задаётся словами, не целочисленным апскейлом. */
export const PORTRAIT_UPSCALE = 16;

// ============================================================================
// FIXED-блоки. НЕ ТРОГАТЬ.
// ============================================================================
const OPENING_SPEC =
  "Authentic 16-bit SNES-era pixel art game sprite portrait extracted from a dark grim 1995 tactical RPG cartridge " +
  "and upscaled — visible chunky pixel grid, hard square pixels, classic ordered dithering patterns. " +
  "NOT a modern illustration, NOT smooth digital painting.";

const LIGHTING_HEAD =
  "LIGHTING: flat even frontal lighting across the entire face and figure — NO deep black shadow zones, " +
  "NO chiaroscuro, NO dark swallowed areas. The whole character is clearly and evenly lit so every feature is " +
  "fully visible. Only minimal soft shading under ";

const LIGHTING_TAIL =
  " to keep volume. Background is flat uniform sage-green, exactly RGB (128, 160, 128) / #80A080, " +
  "clean and solid, no gradient, no texture.";

const EYES_HEAD =
  "EYES — ABSOLUTE TOP PRIORITY, SIZE AND SHAPE BOTH LOCKED: each eye is ONE SOLID DARK ROUND MASS in a single " +
  "flat near-black color — a plain dark circle, nothing inside it. NO white highlight block, NO glint, NO sparkle, " +
  "NO reflection of any kind — the eye is completely uniform dark fill, edge to edge. NOT a white sclera with a dark " +
  "lid on top. EYE SIZE IS STRICTLY MODERATE: each eye roughly one-sixth of the face width";

const EYES_TAIL =
  ", normal adult anime proportions like Der Langrisser or Front Mission — STRICTLY FORBIDDEN: oversized bug eyes, " +
  "giant cartoon eyes covering half the face, chibi eyes, huge dilated pupils, eyes bigger than the mouth is wide. " +
  "Equally FORBIDDEN: narrowed eyes, squinting, half-lowered eyelids, eye slits, thin eye lines, angular eye shape, " +
  "pointed corners, downward-slanting upper lids, almond or cat-eye shape. Eye outline is round and soft-curved, " +
  "eye shape always neutral — ALL expression comes ONLY from brows and mouth, NEVER from eye shape. NO iris detail, " +
  "NO pupil dot, NO eyelash lines, NO white sclera dominance, NO white pixels inside the eye. " +
  "The plain dark round eyes ";

const RENDERING_HEAD =
  "RENDERING: hard aliased stair-stepped edges, no anti-aliasing, no black ink outlines — forms defined by " +
  "color-block contrast. Oversized bold simple shapes with maximum contrast between adjacent zones, readable at " +
  "64x64 downscale. Strictly 14 colors anchored in ";

const RENDERING_MID =
  ", plus the fixed sage-green background RGB (128, 160, 128). Colors muted and CRT-era, NOT vibrant. " +
  "TIGHT HEAD-AND-SHOULDERS CLOSE-UP: the head fills most of the frame, only the top of the shoulders and ";

const RENDERING_VIEW =
  " visible at the bottom edge, cropped close like a classic RPG dialogue portrait. Three-quarter view rotated so " +
  "the character's RIGHT side of the face turns toward the viewer and the gaze points toward the LEFT edge of the " +
  "image — the left side of the face partially turned away, right cheekbone and right profile clearly visible";

const RENDERING_TAIL =
  ". NOTHING BUT THE BUST: no weapons, no blades, no staves, no clubs, no tools, no bags, no pouches, no cups, " +
  "no banners, no shields, no instruments, no hands or fingers anywhere in the frame — nothing held, nothing " +
  "resting over a shoulder, nothing poking in at the corners; only the head, neck, shoulders and the top of the " +
  "garment. Strong readable silhouette. Aspect ratio 4:3, 1K resolution. " +
  "Clean unmarked image — no text, letters, signature, logo or border.";

const FACE_DESIGN_REF = "JRPG-anime face design like Der Langrisser or Front Mission";

const MARKS_RULE =
  " — all marks sit on the RIGHT cheek and temple (the side facing the viewer), clear of the eyes, " +
  "drawn as bold wide pixel clusters, not scattered single dots.";

// ============================================================================
// Палитра-флавор из стилистики истории (только имена тонов добора).
// ============================================================================
interface PaletteFlavor {
  test: RegExp;
  name: string;
  entries: Array<{ hex: string; name: string }>;
}

const PALETTE_FLAVORS: PaletteFlavor[] = [
  {
    test: /comed|humor|funny|silly|absurd|whimsical|light-?hearted|playful|satir|parod/i,
    name: "storybook",
    entries: [
      { hex: "#C6B48C", name: "warm beige" },
      { hex: "#9A7A44", name: "ochre" },
      { hex: "#5E4A2E", name: "moldy brown" },
      { hex: "#2E6A6A", name: "muted teal" },
    ],
  },
  {
    test: /grim\s?dark|dark fantasy|brutal|gritty|horror|gothic|plague|undead|demonic|apocalyp|dystopi|bleak|war-?torn|warhammer|40k|waaagh|armageddon/i,
    name: "grimdark",
    entries: [
      { hex: "#6E8550", name: "moss green" },
      { hex: "#46563A", name: "deep olive" },
      { hex: "#8C4A2A", name: "rust brown" },
      { hex: "#55606B", name: "iron grey" },
      { hex: "#2E3230", name: "dark charcoal" },
    ],
  },
  {
    test: /sci-?fi|cyber|neon|android|robot|mech\b|starship|galactic|futur|space opera/i,
    name: "retro sci-fi",
    entries: [
      { hex: "#4A5560", name: "cold slate" },
      { hex: "#6E7A85", name: "steel grey" },
      { hex: "#3E8E9A", name: "muted cyan" },
      { hex: "#22334E", name: "navy shadow" },
    ],
  },
  {
    test: /noir|detective|crime|mystery/i,
    name: "noir",
    entries: [
      { hex: "#7A7A76", name: "ash grey" },
      { hex: "#4A5560", name: "slate" },
      { hex: "#8A6A3A", name: "dull bronze" },
      { hex: "#26262A", name: "soot black" },
    ],
  },
  {
    test: /cozy|pastoral|slice of life|gentle|peaceful|storybook|fairy tale/i,
    name: "cozy",
    entries: [
      { hex: "#C8A24A", name: "honey gold" },
      { hex: "#A98457", name: "warm tan" },
      { hex: "#6B4E30", name: "leather brown" },
      { hex: "#5A6B3C", name: "olive green" },
    ],
  },
  {
    test: /epic|heroic|mythic|legend|saga|high fantasy|grand|noble/i,
    name: "heroic",
    entries: [
      { hex: "#C8A24A", name: "pale gold" },
      { hex: "#8E2F2A", name: "red ochre" },
      { hex: "#5E4A2E", name: "umber brown" },
      { hex: "#46563A", name: "deep olive" },
    ],
  },
];

const DEFAULT_FLAVOR: PaletteFlavor = {
  test: /.^/,
  name: "classic 16-bit",
  entries: [
    { hex: "#5E4A2E", name: "moldy brown" },
    { hex: "#9A7A44", name: "ochre" },
    { hex: "#6E8550", name: "moss green" },
    { hex: "#8A8A82", name: "ash grey" },
  ],
};

// ============================================================================
// Палитра: 6–8 именованных muted CRT-тонов + защита от фонового ключа.
// ============================================================================
interface RGB { r: number; g: number; b: number }
interface PalEntry { hex: string; name: string }

const BG_RGB: RGB = { r: 128, g: 160, b: 128 };
const BG_SAFE_DIST = 46;
const PALETTE_MIN = 6;
const PALETTE_MAX = 8;
const PALETTE_TARGET = 7;
const PALETTE_DEDUP = 22;
const CRT_MAX_SAT = 0.42;

const COLOR_NAMES: Record<string, string> = {
  "moss": "#6E8550", "moss green": "#6E8550", "muted moss": "#6E8550",
  "olive": "#46563A", "deep olive": "#46563A", "olive green": "#5A6B3C",
  "olive drab": "#46563A", "green": "#4F7038", "sickly green": "#5C7040",
  "fungus green": "#55703C", "grey green": "#7C8A6A", "gray green": "#7C8A6A",
  "pale green": "#93A57C", "brown green": "#3B4630", "swamp green": "#4A5A34",
  "amber": "#C98A3A", "dull amber": "#C98A3A", "amber yellow": "#D2A03C",
  "yellow": "#C9A227", "sour yellow": "#B8A03C", "ochre": "#9A7A44",
  "red ochre": "#8E3F2A", "gold": "#C8A24A", "pale gold": "#C8A850",
  "rust": "#8C4A2A", "rust orange": "#B0603A", "orange": "#C2703A",
  "brown": "#5E4A2E", "moldy brown": "#5E4A2E", "muddy brown": "#4E3D28",
  "mud brown": "#6B5D47", "leather": "#6B4E30", "tan": "#A98457",
  "ragged tan": "#B09A72", "bone": "#D8CDB0", "bone white": "#DCD3BC",
  "ivory": "#DCD3BC", "ivory tusk white": "#E4DCC6", "cream": "#E2D6B8",
  "beige": "#C6B48C", "black": "#1A1A18", "near black": "#23281E",
  "near-black": "#23281E", "charcoal": "#2E3230", "dark charcoal": "#262A28",
  "soot": "#26262A", "ink": "#1E1E22", "grey": "#7A7A76", "gray": "#7A7A76",
  "ash": "#8A8A82", "ash grey": "#8A8A82", "slate": "#4A5560",
  "cold slate": "#4A5560", "steel": "#6E7A85", "iron": "#55606B",
  "iron grey": "#55606B", "gunmetal": "#3E464E", "silver": "#B4BCC4",
  "copper": "#A85E32", "tarnished copper": "#96603A", "bronze": "#8A6A3A",
  "brass": "#B08D3E", "tarnished brass": "#A08442", "red": "#8E2F2A",
  "blood red": "#7A2320", "blood maroon": "#6E2A2A", "crimson": "#8C2233",
  "scarlet": "#A32A28", "burgundy": "#5A2230", "purple": "#5A3A6E",
  "violet": "#6A4A80", "bruise violet": "#5A3A5E", "blue": "#2F4C74",
  "navy": "#22334E", "slate blue": "#4A5A78", "teal": "#2E6A6A",
  "cyan": "#3E8E9A", "pale cyan": "#7FA8B8", "turquoise": "#3E8E8A",
  "white": "#E8E8E2", "pale": "#D6D6CC", "pink": "#C08090",
  "skin": "#C09070", "flesh": "#C09070", "sallow": "#B09060",
  "pallid": "#C4B49A", "ruddy": "#A86A50",
};

function clean(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

function parseHex(hex: string): RGB | null {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex(c: RGB): string {
  const h = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`.toUpperCase();
}

function chanDist(a: RGB, b: RGB): number {
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));
}

function lum(c: RGB): number {
  return (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
}

/** CRT-мутинг: насыщенность вниз, значения в средний диапазон. */
function mutedCrt(hex: string): string {
  const c = parseHex(hex);
  if (!c) return hex;
  const r = c.r / 255, g = c.g / 255, b = c.b / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  s = Math.min(s, CRT_MAX_SAT);
  const ll = Math.max(0.10, Math.min(0.84, l));
  const cc = (1 - Math.abs(2 * ll - 1)) * s;
  const x = cc * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ll - cc / 2;
  let rgb: [number, number, number];
  if (h < 60) rgb = [cc, x, 0];
  else if (h < 120) rgb = [x, cc, 0];
  else if (h < 180) rgb = [0, cc, x];
  else if (h < 240) rgb = [0, x, cc];
  else if (h < 300) rgb = [x, 0, cc];
  else rgb = [cc, 0, x];
  return toHex({ r: (rgb[0] + m) * 255, g: (rgb[1] + m) * 255, b: (rgb[2] + m) * 255 });
}

/** Тон не должен совпадать с фоном — иначе кейинг продырявит фигуру. */
function awayFromKey(hex: string): string {
  let c = parseHex(hex);
  if (!c) return hex;
  for (let i = 0; i < 4 && chanDist(c, BG_RGB) < BG_SAFE_DIST; i++) {
    c = { r: c.r * 0.78, g: c.g * 0.78, b: c.b * 0.78 };
  }
  return toHex(c);
}

/** Имя тона = ключ таблицы цветов, а не обрывок фразы из skin/clothing. */
function matchColorName(text: string): { hex: string; name: string } | null {
  const n = text.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
  if (!n) return null;
  if (COLOR_NAMES[n]) return { hex: COLOR_NAMES[n], name: n };
  let bestKey = "";
  let bestHex: string | null = null;
  for (const [k, v] of Object.entries(COLOR_NAMES)) {
    if (n.includes(k) && k.length > bestKey.length) { bestKey = k; bestHex = v; }
  }
  return bestHex ? { hex: bestHex, name: bestKey } : null;
}

function shortColorName(raw: string): string {
  const words = raw.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim().split(" ");
  return words.slice(0, 3).join(" ") || "tone";
}

function paletteEntries(text: unknown): PalEntry[] {
  const s = clean(text);
  if (!s) return [];
  const out: PalEntry[] = [];
  for (const part of s.split(/[,;]/)) {
    const p = part.trim();
    if (!p) continue;
    const m = /#([0-9a-fA-F]{6})/.exec(p);
    if (m) {
      const raw = p.replace(/#[0-9a-fA-F]{6}/g, "").replace(/^[\s:–—-]+/, "").replace(/[\s.]+$/, "").trim();
      out.push({ hex: `#${m[1].toUpperCase()}`, name: shortColorName(raw || "tone") });
      continue;
    }
    const hit = matchColorName(p);
    if (hit) out.push({ hex: hit.hex, name: hit.name });
  }
  return out;
}

function deriveFlavor(ctx: PortraitPromptContext): PaletteFlavor {
  const tone = clean(ctx.tone);
  if (tone) for (const f of PALETTE_FLAVORS) if (f.test.test(tone)) return f;
  const world = `${clean(ctx.worldName)} ${clean(ctx.worldDescription)}`.trim().slice(0, 2000);
  if (world) for (const f of PALETTE_FLAVORS) if (f.test.test(world)) return f;
  return DEFAULT_FLAVOR;
}

/** 6–8 muted тонов; обязательны near-black (глаза) и ivory при зубах/клыках. */
function buildPaletteLine(
  dossier: Partial<AppearanceDossier>,
  flavor: PaletteFlavor,
  needLight: boolean,
): string {
  const pool: PalEntry[] = [
    ...paletteEntries(dossier.palette),
    ...paletteEntries(dossier.skin),
    ...paletteEntries(dossier.clothing),
    ...paletteEntries(dossier.hair),
  ];
  const picked: PalEntry[] = [];
  const push = (e: PalEntry, cap = PALETTE_TARGET): boolean => {
    const hex = awayFromKey(mutedCrt(e.hex));
    const rgb = parseHex(hex);
    if (!rgb) return false;
    if (picked.some((p) => chanDist(parseHex(p.hex)!, rgb) < PALETTE_DEDUP)) return false;
    if (picked.length >= cap) return false;
    picked.push({ hex, name: e.name || "tone" });
    return true;
  };
  for (const e of pool) push(e);
  for (const e of flavor.entries) {
    if (picked.length >= PALETTE_MIN) break;
    push(e);
  }
  if (!picked.some((p) => lum(parseHex(p.hex)!) < 0.17)) {
    if (picked.length >= PALETTE_MAX) picked.pop();
    push({ hex: "#23281E", name: "near-black" }, PALETTE_MAX);
  }
  if (needLight && !picked.some((p) => lum(parseHex(p.hex)!) > 0.72)) {
    if (picked.length >= PALETTE_MAX) picked.pop();
    push({ hex: "#E4DCC6", name: "ivory tusk white" }, PALETTE_MAX);
  }
  return picked.map((p) => `${p.hex} ${p.name}`).join(", ");
}

// ============================================================================
// Клаузы досье + фильтры противоречий фикс-канону.
// ============================================================================
const BAD_CLAUSE = /backdrop|background|behind (him|her|them)|scenery|ambient light|chiaroscuro|rim light|key light/i;
const FLUFF_CLAUSE = /^(no |not |rather than|typical of|emphasizing|indicating|suggesting|convey|despite|just |only )/i;
const NON_VISUAL = /smell|scent|odour|odor|sound|voice|laugh|aura|reputation|serves|tracks|collects|measures|currency/i;
const GLOW_CLAUSE = /glow|biolumines|luminous|emit|radiant|shining|inner light/i;
const EYE_EMOTION = /\beyes?\b/i;
const EYE_EMOTION_BAD = /crinkl|smil|narrow|squint|glow|burn|wide|twinkl|sparkl|iris|pupil|amber|gold|violet|blue|grey|gray/i;

const TAIL_PHRASE = /\s+(with|without|like|of|in|on|at|from|that|which|and|but|or|to|for|by|as)\b[^,;]*$/i;
const STOP_TAIL = /[\s,;:.]*\b(with|and|or|of|in|on|at|to|like|that|which|but|from|for|by|as|his|her|its|their|a|an|the)\b[\s,;:.]*$/i;

/** 🆕 Шумовые хвосты клауз («jagged tusks visible»). */
const NOISE_TAIL = /\s+(visible|showing|present|noticeable|apparent)$/i;

/** Предметы, которых в кадре быть не должно (головной убор сюда НЕ входит). */
const PROP_WORDS =
  "club|cudgel|bludgeon|stick|sticks|staves|staff|blade|blades|sword|swords|axe|axes|spear|lance|pike|" +
  "bow|crossbow|dagger|knife|knives|gun|rifle|pistol|flamer|tank|tanks|pouch|pouches|bag|bags|satchel|" +
  "backpack|cup|mug|bottle|flask|lantern|torch|banner|flag|shield|shields|tool|tools|tally|coin|coins|" +
  "trinket|trinkets|amulet|pendant|necklace|chain|chains|cane|rod|wand|scroll|book|books|stylus|" +
  "bandolier|canteen|bucket|jar|trophy|trophies";

const PROP_PHRASE = new RegExp(`\\b(?:[\\w-]+\\s+){0,3}(?:${PROP_WORDS})\\b[^,;.]*`, "gi");
const DANGLING_LINK = /\s+(with|and|holding|gripping|carrying|armed with|clutching|wielding|plus)\s*(?=[,;.]|$)/gi;
const LEADING_HOLD = /^(grips?|holds?|carries|carrying|wields?|clutch(?:es|ing)?|armed)\b[\s,;]*/i;

/** Вырезает упоминания предметов, сохраняя остальное описание. */
export function stripPropPhrases(raw: unknown): string {
  let s = clean(raw);
  if (!s) return "";
  s = s.replace(PROP_PHRASE, "").replace(DANGLING_LINK, "").replace(LEADING_HOLD, "");
  s = s.replace(/\s*,\s*,/g, ",").replace(/\s*;\s*;/g, ";").replace(/\s{2,}/g, " ");
  s = s.replace(/^[,;:\s]+/, "").replace(/[,;:\s]+$/, "").trim();
  return s.length >= 6 ? s : "";
}

function clausesOf(v: unknown): string[] {
  const s = clean(v);
  if (!s) return [];
  const out: string[] = [];
  for (const raw of s.split(/[;.]/)) {
    const p = raw.trim().replace(/\.+$/, "");
    if (!p) continue;
    if (BAD_CLAUSE.test(p) || FLUFF_CLAUSE.test(p) || NON_VISUAL.test(p) || GLOW_CLAUSE.test(p)) continue;
    if (EYE_EMOTION.test(p) && EYE_EMOTION_BAD.test(p)) continue;
    out.push(p);
  }
  return out.length ? out : [s];
}

function dedupeClauses(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of list) {
    const t = c.trim();
    if (!t) continue;
    const k = t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

/**
 * Видовая МАССА (шея/плечи/торс) снимается при индивидуальном build,
 * а видовой РАЗМЕР (stature/height) — сохраняется: он биология, не поза.
 */
const SPECIES_MASS_CLAUSE =
  /\bneck\b|\bshoulders?\b|trapezius|\btorso\b|\bchest\b|\blimbs\b|muscular|barrel|\bmass\b|\bframe\b/i;

function isNone(v: string): boolean {
  return !v || /^(none|nothing|n\/a|no accessories|no headwear|no marks( at all)?|—|-)$/i.test(v.trim());
}

function cut(s: string, room: number): string {
  if (s.length <= room) return s;
  let t = s.slice(0, room);
  for (const sep of ["; ", ", ", " "]) {
    const i = t.lastIndexOf(sep);
    if (i >= room * 0.5) { t = t.slice(0, i); break; }
  }
  t = t.replace(TAIL_PHRASE, "").replace(STOP_TAIL, "");
  return t.replace(/[,;:.\s]+$/, "");
}

function cap(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// ============================================================================
// CHARACTER-блоки.
// ============================================================================
const EYE_BANNED =
  /iris|irises|pupil|glint|highlight|sparkle|reflect|sclera|lash|lid|slit|squint|narrow|almond|cat-?eye|amber|hazel|blue|grey|gray|gold|yellow|green|red|violet|brown|black|cyan|milky|bloodshot|glow|luminous|white|colou?r|shape|wide open|bulg|oversized|dilated/i;
const EYE_ALLOWED = /set|deep|sunken|beneath|under|brow|spacing|close|shallow/i;

/** Из поля eyes остаётся ТОЛЬКО посадка: цвет/форма/эмоция залочены. */
export function sanitizeEyeSetting(raw: unknown): string {
  const parts = clean(raw).split(/[,;]/).map((p) => p.trim()).filter(Boolean);
  const kept: string[] = [];
  for (const p of parts) {
    if (EYE_BANNED.test(p)) continue;
    if (!EYE_ALLOWED.test(p)) continue;
    const t = p.replace(/^eyes?\s+/i, "").replace(/[.]+$/, "").trim();
    if (t.length < 4) continue;
    kept.push(t);
    if (kept.length >= 2) break;
  }
  return kept.join(", ");
}

/** Посадка не спорит с анатомией: плоская бровь → тяжёлая, если вид даёт её. */
function alignBrow(setting: string, heavyBrow: boolean): string {
  if (!heavyBrow) return setting;
  return setting.replace(/\b(flat|straight|low|thin|subtle)\s+(brow(?:\s+ridge)?)\b/gi, "heavy $2");
}

function eyeSettingInsert(
  dossier: Partial<AppearanceDossier>,
  family: RaceFamily,
  heavyBrow: boolean,
): string {
  const raw = sanitizeEyeSetting(dossier.eyes) || eyeSettingFallbackFor(family);
  if (!raw) return "";
  return `, ${cut(alignBrow(raw, heavyBrow), 90)}`;
}

function shadeSpot(dossier: Partial<AppearanceDossier>, family: RaceFamily): string {
  const wear = clean(dossier.clothing).toLowerCase();
  const armored = /plate|armou?r|carapace|flak|pauldron|mail|helm|scrap[- ]metal|iron/.test(wear);
  const heavyBrow = family === "ork" || family === "beast" || family === "goblinoid";
  return `${heavyBrow ? "the brow ridge" : "the chin"} and inside ${armored ? "armor crevices" : "clothing crevices"}`;
}

function ageWord(raw?: string): string {
  const s = (raw ?? "").toLowerCase();
  if (/child|kid|boy|girl|infant|toddler/.test(s)) return "young";
  if (/teen|youth|adolescen/.test(s)) return "young";
  if (/elder|old|senior|ancient|wizened/.test(s)) return "elderly";
  if (/middle|mature/.test(s)) return "mature";
  if (/young/.test(s)) return "young";
  return "adult";
}

function genderWord(raw?: string): string {
  const s = (raw ?? "").toLowerCase();
  if (s.startsWith("f")) return "female";
  if (s.startsWith("m")) return "male";
  return "";
}

function raceLabel(dossier: Partial<AppearanceDossier>, ctx: PortraitPromptContext): string {
  return clean(ctx.race) || clean(dossier.race);
}

/** Из accessories в кадр попадает ТОЛЬКО то, что надето на голове/ушах. */
const HEADGEAR_CLAUSE =
  /\bcap\b|hood|\bhat\b|helmet|\bhelm\b|goggles|bandana|headband|crown|circlet|\bmask\b|earring|ear ring|nose ring|monocle|glasses|visor|turban|head strap|forehead strap|hair ring|ear cuff/i;

function headwearOf(dossier: Partial<AppearanceDossier>): string {
  for (const p of clausesOf(dossier.accessories)) {
    if (isNone(p) || !HEADGEAR_CLAUSE.test(p)) continue;
    const t = stripPropPhrases(p);
    if (t && !isNone(t)) return t;
  }
  return "";
}

function subjectBlock(
  dossier: Partial<AppearanceDossier>,
  ctx: PortraitPromptContext,
  family: RaceFamily,
): string {
  const race = raceLabel(dossier, ctx) || "creature";
  // Класс/роль в промпт не попадают: только возраст, пол и вид.
  const identity = [ageWord(ctx.age), genderWord(ctx.gender), race.toLowerCase()].filter(Boolean).join(" ");

  const build = alignBuildToSpecies(clean(dossier.build), family);
  const faceParts = clausesOf(dossier.face);
  let traitParts = clausesOf(dossier.raceTraits);
  if (build) traitParts = traitParts.filter((p) => !SPECIES_MASS_CLAUSE.test(p));
  const features = dedupeClauses([...faceParts, ...traitParts, ...clausesOf(build)])
    .map((p) => p.replace(NOISE_TAIL, "").trim())
    .join(", ");
  const head = `Subject: ${identity} with ${FACE_DESIGN_REF}${features ? ` — ${features}` : ""}.`;

  const hair = clean(dossier.hair);
  const wear = stripPropPhrases(clausesOf(dossier.clothing).join(", "));
  const headwear = headwearOf(dossier);
  const sentences: string[] = [head];
  if (hair && !isNone(hair)) sentences.push(`${cap(hair)}.`);
  if (wear) {
    const gearTail = headwear ? `, ${headwear}` : "";
    if (/^a?\s*bare (torso|chest|shoulders?)/i.test(wear)) sentences.push(`${cap(wear)}${gearTail}.`);
    else sentences.push(`Wearing ${wear}${gearTail}.`);
  } else if (headwear) {
    sentences.push(`Wearing ${headwear}.`);
  }
  sentences.push(`NOT cute NOT chibi ${isMonsterFamily(family) ? "NOT cartoonish" : "NOT sexualized"}.`);
  return sentences.join(" ");
}

/** Обязательный оттенок кожи вида: ролл не может сделать грота румяным. */
const SPECIES_HUE: Partial<Record<RaceFamily, RegExp>> = {
  ork: /green|olive|moss|lime|jade|verdant|swamp/i,
  goblinoid: /green|olive|moss|lime|jade|verdant|swamp|yellow/i,
  undead: /ashen|ash\b|grey|gray|pallid|cadaver|corpse|violet|desaturat/i,
  daemon: /red|brick|crimson|maroon|ochre|charcoal|ember/i,
  construct: /iron|steel|grey|gray|slate|metal|bronze|brass/i,
};

const HUMAN_TONE_CLAUSE =
  /ruddy|pink|rosy|\btan\b|tanned|fair\b|pale\b|sallow|complexion|flesh|sun-?burnt|olive-tan|warm .*base|base tone|\bbase\b.*value|value range/i;

function skinBlock(dossier: Partial<AppearanceDossier>, family: RaceFamily): string {
  const parts = clausesOf(dossier.skin);
  let text = parts.join(", ");
  const hue = SPECIES_HUE[family];
  if (hue && !hue.test(text)) {
    const base = skinFallbackFor(family).split(",")[0].trim();
    const kept = parts.filter((p) => !HUMAN_TONE_CLAUSE.test(p));
    text = dedupeClauses([base, ...kept]).join(", ");
  }
  if (!text) text = skinFallbackFor(family);
  if (!/undertone/i.test(text)) text += `, with ${speciesUndertoneFor(family)}`;
  return `SKIN TONE: ${text} — ${skinExclusionsFor(family)}.`;
}

/** Хвост «as bold wide pixel clusters» — снимаем, правило добавим сами. */
const CLUSTER_TAIL = /\s+(as|in|drawn as|painted as)\s+(?=[^,;]*\b(cluster|dot|block)s?\b)[^,;]*$/i;
/** 🆕 То же без союза: «…, bold wide pixel cluster» / «…, irregular patches». */
const CLUSTER_CLAUSE =
  /[,;]\s*(?:bold\s+|wide\s+|irregular\s+|small\s+|tight\s+|scattered\s+)*(?:pixel\s+)?(?:clusters?|dots?|blocks?|patches)\s*$/i;

/** Метки: только ПРАВАЯ скула/висок, вне глаз, широкими кластерами. */
function marksText(raw: unknown): string {
  const kept: string[] = [];
  for (const p of clausesOf(raw)) {
    if (isNone(p)) continue;
    if (/\beye|eyelid|iris|pupil\b/i.test(p)) continue;
    let t = stripPropPhrases(
      p.replace(CLUSTER_TAIL, "")
        .replace(CLUSTER_CLAUSE, "")
        .replace(/\bleft\b/gi, "right")
        .replace(/\bbrow\b/gi, "temple")
        .replace(/\bforehead\b/gi, "temple")
        .replace(/\bjaw(line)?\b/gi, "cheek")
        .replace(/\bcheek\b(\s+and\s+\bcheek\b)/gi, "cheek"),
    );
    t = t.replace(CLUSTER_CLAUSE, "").replace(/[,;:.\s]+$/, "").trim();
    if (t.length < 6) continue;
    kept.push(t.replace(/^(a|an|the)\s+/i, ""));
    if (kept.length >= 2) break;
  }
  return kept.join("; ");
}

/** DETAILS = только метки. Пропсов в кадре нет вообще. */
function detailsBlock(dossier: Partial<AppearanceDossier>): string {
  const marks = marksText(dossier.distinctiveFeatures);
  return marks
    ? `DETAILS: ${cap(marks)}${MARKS_RULE}`
    : "DETAILS: Unmarked skin — no scars, no tattoos, no war paint.";
}

/**
 * 🆕 Что видно на нижней кромке кадра. Броня/флак важнее лямки: «flak scraps …
 * frayed straps» — это ворот брони, а не harness.
 */
function garmentHint(dossier: Partial<AppearanceDossier>): string {
  const wear = clean(dossier.clothing).toLowerCase();
  if (/spiked pauldron|spike/.test(wear)) return "spiked pauldron";
  if (/pauldron|shoulder pad|shoulder plate/.test(wear)) return "pauldron";
  if (/flak|carapace|plate|armou?r|mail|scrap[- ]metal|iron|steel/.test(wear)) return "armor collar";
  if (/harness|bandolier|strap|sling/.test(wear)) return "harness strap";
  if (/bare (torso|chest|shoulders?)|shirtless|naked/.test(wear)) return "bare shoulders";
  if (/cloak|mantle|cape/.test(wear)) return "cloak edge";
  if (/robe/.test(wear)) return "robe collar";
  if (/tunic|jerkin|gambeson|hide/.test(wear)) return "tunic collar";
  if (/rag|burlap|cloth|canvas/.test(wear)) return "ragged cloth";
  if (/fur|pelt/.test(wear)) return "fur collar";
  return "garment collar";
}

function viewExtra(family: RaceFamily): string {
  if (family === "ork") return ", tusks clearly readable against the skin";
  if (family === "goblinoid") return ", oversized pointed ears fully inside the frame";
  return "";
}

// ============================================================================
// Сборка. Фикс-блоки не режутся; переполнение лечится DETAILS → SKIN → Subject.
// ============================================================================
export function buildPortraitPrompt(
  dossier: Partial<AppearanceDossier>,
  ctx: PortraitPromptContext = {},
): string {
  const maxChars = Math.max(2400, Math.floor(ctx.maxChars ?? PORTRAIT_PROMPT_MAX_CHARS));
  const race = raceLabel(dossier, ctx);
  const family = raceFamilyOf(race);
  const exprKey = resolveExpressionKey(dossier.expression, race);
  const expr = EXPRESSION_LIBRARY[exprKey];
  const flavor = deriveFlavor(ctx);

  const anatomy = `${clean(dossier.raceTraits)} ${clean(dossier.face)}`;
  const tusks = hasPermanentTusks(family, dossier.raceTraits, dossier.face);
  const heavyBrow = family === "ork" || family === "goblinoid" || family === "beast" ||
    /heavy brow|thick brow|brow ridge|thick orbital|heavy orbital/i.test(anatomy);
  const needLight = expr.showsTeeth || tusks || /\bteeth\b/i.test(anatomy);

  const lighting = `${LIGHTING_HEAD}${shadeSpot(dossier, family)}${LIGHTING_TAIL}`.replace(
    " to keep volume.",
    ` to keep volume. ${expr.mood} mood comes from the character's ${expr.moodSource} — NOT from shadow.`,
  );

  const eyes = `${EYES_HEAD}${eyeSettingInsert(dossier, family, heavyBrow)}${EYES_TAIL}${expr.gaze}.`;

  const expression = `EXPRESSION — ${expr.name}: ${renderExpressionBlock(exprKey, family, ctx.gender, tusks)}`;

  const rendering =
    `${RENDERING_HEAD}${buildPaletteLine(dossier, flavor, needLight)}${RENDERING_MID}` +
    `${garmentHint(dossier)}${RENDERING_VIEW}${viewExtra(family)}${RENDERING_TAIL}`;

  const mutable: Array<{ text: string; min: number }> = [
    { text: detailsBlock(dossier), min: 60 },
    { text: skinBlock(dossier, family), min: 110 },
    { text: subjectBlock(dossier, ctx, family), min: 200 },
  ];

  const compose = (): string =>
    [OPENING_SPEC, lighting, eyes, expression, mutable[2].text, mutable[1].text, mutable[0].text, rendering]
      .join("\n\n");

  let prompt = compose();
  for (let guard = 0; guard < 40 && prompt.length > maxChars; guard++) {
    const target = mutable.find((m) => m.text.length > m.min);
    if (!target) break;
    const room = Math.max(target.min, target.text.length - (prompt.length - maxChars) - 8);
    const next = cut(target.text, room);
    if (next.length >= target.text.length) { target.min = target.text.length; continue; }
    target.text = next;
    prompt = compose();
  }
  return prompt;
}

/** Пересчитывает portraitPrompt из остальных полей (старое значение игнорируется). */
export function normalizeAppearanceDossier(
  dossier: AppearanceDossier,
  tone?: string,
  worldName?: string,
  worldDescription?: string,
  opts?: {
    gameNid?: string;
    race?: string;
    raceDossier?: unknown;
    maxChars?: number;
    age?: string;
    gender?: string;
  },
): AppearanceDossier {
  return {
    ...dossier,
    portraitPrompt: buildPortraitPrompt(dossier, {
      tone,
      worldName,
      worldDescription,
      race: opts?.race,
      maxChars: opts?.maxChars,
      age: opts?.age,
      gender: opts?.gender,
    }),
  };
}

/** Единый контекст сборки для роутов/пайплайна (возраст и пол из лора). */
export function promptContextForCharacter(
  character?: { characterIdea?: { age?: string; gender?: string } },
  game?: { tone?: string; worldSummary?: { worldName?: string; description?: string } },
): PortraitPromptContext {
  return {
    tone: game?.tone,
    worldName: game?.worldSummary?.worldName,
    worldDescription: game?.worldSummary?.description,
    age: character?.characterIdea?.age,
    gender: character?.characterIdea?.gender,
  };
}

/**
 * Нормализует досье всех персонажей игры (встраивается в чтение БД).
 * Чисто и синхронно: без кэшей расы и без LLM → promptHash стабилен.
 */
export function normalizeGameDossiers<
  T extends {
    nid?: string;
    tone?: string;
    worldSummary?: { worldName?: string; description?: string };
    characters?: Array<{
      appearanceDossier?: AppearanceDossier;
      characterIdea?: { age?: string; gender?: string };
    }>;
  },
>(game: T): T {
  const worldName = game.worldSummary?.worldName;
  const worldDescription = game.worldSummary?.description;
  for (const c of game.characters ?? []) {
    if (!c.appearanceDossier) continue;
    c.appearanceDossier = normalizeAppearanceDossier(
      c.appearanceDossier,
      game.tone,
      worldName,
      worldDescription,
      { gameNid: game.nid, age: c.characterIdea?.age, gender: c.characterIdea?.gender },
    );
  }
  return game;
}