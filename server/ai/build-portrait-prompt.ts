import type { AppearanceDossier } from "@/ai/types/appearance-dossier.ts";

// ============================================================================
// 🆕 Волна 13: ДЕТЕРМИНИРОВАННАЯ сборка портретного промпта. БЕЗ LLM.
//
// Формат: ОДНА СТРОКА сплошного текста, без блоков, лейблов и переводов строк.
// Порядок смысловых групп прежний (стиль → грид → кадрирование → субъект →
// раса → кожа → волосы → одежда → свет → тональный бюджет → палитра → фон →
// clean), но всё склеено через "; " в один абзац — генератор читает его как
// связное описание, а не как техспеку с заголовками.
//
// Видового канона расы больше нет: раса/анатомия берутся из самого досье
// (случайный ролл), кэш data/race-dossiers не читается.
//
// Переполнение лечится бюджетом по весам (SUBJECT > SKIN > RACE > WEAR > HAIR,
// PALETTE не режется) — фикс-канон никогда не урезается. Финальная страховка:
// снятие наименее весомых групп + схлопывание всех пробелов в один.
//
// Промпт используется И для генерации, И для Copy prompt — одна строка
// appearanceDossier.portraitPrompt, пересобирается при каждом чтении досье.
// ============================================================================

export interface PortraitPromptContext {
  tone?: string;
  worldName?: string;
  /** Описание мира — fallback-источник стилистики, если tone молчит. */
  worldDescription?: string;
  /** Жёсткий потолок длины промпта (символов). */
  maxChars?: number;
  /** @deprecated принимается для совместимости вызовов, ни на что не влияет. */
  gameNid?: string;
  /** Явное имя расы (иначе dossier.race). */
  race?: string;
  /** @deprecated видового канона расы больше нет — значение игнорируется. */
  raceDossier?: unknown;
}

export const PORTRAIT_PROMPT_MAX_CHARS = 3200;

/** Фон-ключ генерации = точный движковый COLORKEY (RGB 128,160,128). */
export const GENERATION_KEY_HEX = "#80A080";

/** Геометрия канона — экспортируется для UI/диагностики. */
export const PORTRAIT_ART_W = 96;
export const PORTRAIT_ART_H = 80;
export const PORTRAIT_UPSCALE = 16;
export const PORTRAIT_CANVAS_W = 1536;
export const PORTRAIT_CANVAS_H = 1280;

// ============================================================================
// Арт-направление из стилистики истории. Порядок бакетов = приоритет
// (comedic раньше grimdark). Сначала tone, затем worldName + worldDescription.
// Бакет задаёт строку стиля, СВЕТ, ТОНАЛЬНЫЙ БЮДЖЕТ и чернильный тон палитры.
// ============================================================================
interface StyleBucket {
  test: RegExp;
  style: string;
  light: string;
  shading: string;
  ink: string;
  inkName: string;
}

const STYLE_BUCKETS: StyleBucket[] = [
  {
    test: /comed|humor|funny|silly|absurd|whimsical|light-?hearted|playful|satir|parod|cartoon/i,
    style:
      "Playful comedic pixel art bust portrait, chunky hand-placed pixel clusters, clean cel shading, bold cheerful saturated palette with warm cream accents, bright mid-value key.",
    light:
      "soft broad key from upper left, generous wrap-around fill, light shadow on the right cheek, crisp warm rim light along the left contour, overall bright mid-value exposure",
    shading:
      "14-20 tones total, 3-5 tones per material, clean cluster shading with hard pixel edges, thin dark outline around silhouette and features, never thick comic ink lines",
    ink: "#2A2233",
    inkName: "ink violet",
  },
  {
    test: /grim\s?dark|dark fantasy|brutal|gritty|horror|gothic|plague|undead|demonic|apocalyp|dystopi|bleak|war-?torn|warhammer|40k|waaagh|armageddon/i,
    style:
      "Grimdark gritty pixel art bust portrait, dense hand-placed pixel clusters, muddy desaturated shading, low-saturation grim palette with warm amber-orange smudge accents, dark mid-value key.",
    light:
      "single hard key from upper left, strong chiaroscuro, near-black shadow on the right half of face, dim amber rim light along the left contour, overall dark mid-value exposure",
    shading:
      "24-32 tones total, 6-8 tones per material, grainy cluster shading with hard pixel edges and many midtones, thin partially broken dark outline around silhouette and features, never thick comic ink lines",
    ink: "#23281E",
    inkName: "near-black",
  },
  {
    test: /sci-?fi|cyber|neon|android|robot|mech\b|starship|galactic|futur|space opera/i,
    style:
      "Retro sci-fi pixel art bust portrait, dense hand-placed pixel clusters, clean metallic shading, cool low-saturation palette with cyan neon accents, mid-value key.",
    light:
      "single hard key from upper left, cool falloff, deep blue-black shadow on the right half of face, cyan rim light along the left contour, overall mid-value exposure",
    shading:
      "20-28 tones total, 5-7 tones per material, crisp cluster shading with hard pixel edges and clean midtones, thin dark outline around silhouette and features, never thick comic ink lines",
    ink: "#141A22",
    inkName: "near-black blue",
  },
  {
    test: /noir|detective|crime|mystery/i,
    style:
      "Moody noir pixel art bust portrait, dense hand-placed pixel clusters, smoky desaturated shading, restrained grey palette with one warm lamp accent, dark low key.",
    light:
      "single hard key from upper left, harsh chiaroscuro, near-black shadow across the right half of face, thin pale rim light along the left contour, low-key exposure",
    shading:
      "18-26 tones total, 5-7 tones per material, smoky cluster shading with hard pixel edges, thin partially broken dark outline around silhouette and features, never thick comic ink lines",
    ink: "#191919",
    inkName: "near-black",
  },
  {
    test: /cozy|pastoral|slice of life|gentle|peaceful|storybook|fairy tale/i,
    style:
      "Warm storybook pixel art bust portrait, soft hand-placed pixel clusters, gentle stepped shading, cozy warm palette with honey accents, bright mid-value key.",
    light:
      "soft key from upper left, warm bounce fill, gentle shadow on the right cheek, honey rim light along the left contour, overall warm mid-value exposure",
    shading:
      "16-24 tones total, 4-6 tones per material, soft cluster shading with hard pixel edges, thin warm dark outline around silhouette and features, never thick comic ink lines",
    ink: "#3A2E28",
    inkName: "warm near-black",
  },
  {
    test: /epic|heroic|mythic|legend|saga|high fantasy|grand|noble/i,
    style:
      "Classic heroic fantasy pixel art bust portrait, dense hand-placed pixel clusters, rich painterly shading, noble warm palette with gold accents, mid-value key.",
    light:
      "single key from upper left, strong falloff, deep shadow on the right half of face, warm gold rim light along the left contour, overall mid-value exposure",
    shading:
      "22-30 tones total, 6-8 tones per material, rich cluster shading with hard pixel edges and many midtones, thin dark outline around silhouette and features, never thick comic ink lines",
    ink: "#241C18",
    inkName: "near-black umber",
  },
];

const DEFAULT_BUCKET: StyleBucket = {
  test: /.^/,
  style:
    "Classic 16-bit fantasy JRPG pixel art bust portrait, hand-placed pixel clusters, clean stepped shading, balanced rich palette, mid-value key.",
  light:
    "single key from upper left, moderate falloff, clear shadow on the right half of face, subtle warm rim light along the left contour, overall mid-value exposure",
  shading:
    "18-26 tones total, 5-7 tones per material, cluster shading with hard pixel edges and readable midtones, thin dark outline around silhouette and features, never thick comic ink lines",
  ink: "#221E1A",
  inkName: "near-black",
};

// ============================================================================
// Фикс-канон одной строкой (без лейблов GRID:/FRAMING:/BG:).
// ============================================================================
const GRID_SPEC =
  "6:5 landscape 1536x1280 canvas holding a 96x80 pixel sprite upscaled x16 nearest-neighbor on one global aligned grid, " +
  "every art pixel one solid flat 16x16 block of a single color, hard stair-step edges, crisp blocky pixels only, " +
  "no anti-aliasing, blur, gradients or dithering";

const FRAME_SPEC =
  "extreme close-up bust filling the whole frame, head centered horizontally at cols 24-72 with hair touching row 0, " +
  "head about 62 of 80 rows tall, face about 46 cols wide, each eye about 9 cols at row 36, chin at row 60, neck rows 60-64, " +
  "shoulder mass starting at row 64 and spanning every column from 0 to 95 down to row 79 so column 0 and column 95 both carry " +
  "shoulder pixels and the entire bottom edge is chest and shoulders with zero background below row 64 on either side, " +
  "flat background surviving only in the two upper corners beside the hair, crop showing head neck and shoulders only";

const BG_SPEC =
  "background is one flat solid sage #80A080 (128,160,128) filling every background pixel edge to edge, perfectly uniform and clean, " +
  "all figure tones darker and more saturated than it";

const CLEAN_SPEC = "clean unmarked image, no text, letters, signature, logo or border";

/** Поза — часть канона, LLM её не назначает. */
const POSE_SPEC = "3/4 turn left, head slightly tilted, eyes wide open staring at the viewer, mouth shut";

/** Метки рисуются пятнами-кластерами, а не одиночными пикселями. */
const MARKS_HINT = "painted in small clusters, not scattered single dots";

/** Клаузы про окружение/фон — противоречат плоскому chroma-key. */
const BAD_CLAUSE = /backdrop|background|behind (him|her|them)|scenery|ambient light/i;
/** Объяснительный флуд, не влияющий на картинку. */
const FLUFF_CLAUSE = /^(no |not |rather than|typical of|emphasizing|indicating|suggesting|convey|despite|just |only )/i;
/** Висящий хвост обрезанной фразы. */
const TAIL_PHRASE = /\s+(with|without|like|of|in|on|at|from|that|which|and|but|or|to|for|by|as)\b[^,;]*$/i;
const STOP_TAIL = /[\s,;:.]*\b(with|and|or|of|in|on|at|to|like|that|which|but|from|for|by|as|his|her|its|their|a|an|the)\b[\s,;:.]*$/i;

// ============================================================================
// ПАЛИТРА: имена цветов → hex + защита от фонового ключа.
// ============================================================================
interface RGB { r: number; g: number; b: number }
interface PalEntry { hex: string; name: string }

const BG_RGB: RGB = { r: 128, g: 160, b: 128 };
const BG_SAFE_DIST = 46;

const COLOR_NAMES: Record<string, string> = {
  "moss": "#6E8550", "moss green": "#6E8550", "muted moss": "#6E8550",
  "olive": "#46563A", "deep olive": "#46563A", "olive green": "#5A6B3C",
  "green": "#4F7038", "sickly green": "#5C7040", "fungus green": "#55703C",
  "grey green": "#7C8A6A", "gray green": "#7C8A6A", "pale green": "#93A57C",
  "brown green": "#3B4630", "amber": "#C98A3A", "dull amber": "#C98A3A",
  "amber yellow": "#D2A03C", "yellow": "#C9A227", "ochre": "#9A7A44",
  "gold": "#C8A24A", "rust": "#8C4A2A", "orange": "#C2703A",
  "brown": "#5E4A2E", "moldy brown": "#5E4A2E", "muddy brown": "#4E3D28",
  "leather": "#6B4E30", "tan": "#A98457", "bone": "#D8CDB0", "ivory": "#DCD3BC",
  "cream": "#E2D6B8", "beige": "#C6B48C",
  "black": "#1A1A18", "near black": "#23281E", "charcoal": "#2E3230",
  "soot": "#26262A", "ink": "#1E1E22",
  "grey": "#7A7A76", "gray": "#7A7A76", "ash": "#8A8A82", "ash grey": "#8A8A82",
  "slate": "#4A5560", "steel": "#6E7A85", "iron": "#55606B", "gunmetal": "#3E464E",
  "silver": "#B4BCC4", "copper": "#A85E32", "bronze": "#8A6A3A", "brass": "#B08D3E",
  "red": "#8E2F2A", "blood red": "#7A2320", "crimson": "#8C2233", "scarlet": "#A32A28",
  "burgundy": "#5A2230", "purple": "#5A3A6E", "violet": "#6A4A80",
  "blue": "#2F4C74", "navy": "#22334E", "teal": "#2E6A6A", "cyan": "#3E8E9A",
  "turquoise": "#3E8E8A", "white": "#E8E8E2", "pale": "#D6D6CC",
  "pink": "#C08090", "skin": "#C09070", "flesh": "#C09070", "sallow": "#B09060",
  "pallid": "#C4B49A", "ruddy": "#A86A50",
};

/** Нейтральный набор добора, если палитра пришла пустой/бедной. */
const FALLBACK_PALETTE: PalEntry[] = [
  { hex: "#5E4A2E", name: "moldy brown" },
  { hex: "#9A7A44", name: "ochre" },
  { hex: "#C98A3A", name: "dull amber" },
  { hex: "#8A8A82", name: "ash grey" },
];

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

/** Тон не должен совпадать с фоном — иначе кейинг продырявит фигуру. */
function awayFromKey(hex: string): string {
  let c = parseHex(hex);
  if (!c) return hex;
  for (let i = 0; i < 4 && chanDist(c, BG_RGB) < BG_SAFE_DIST; i++) {
    c = { r: c.r * 0.78, g: c.g * 0.78, b: c.b * 0.78 };
  }
  return toHex(c);
}

function hexForName(name: string): string | null {
  const n = name.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
  if (!n) return null;
  if (COLOR_NAMES[n]) return COLOR_NAMES[n];
  let bestKey = "";
  let bestHex: string | null = null;
  for (const [k, v] of Object.entries(COLOR_NAMES)) {
    if (n.includes(k) && k.length > bestKey.length) { bestKey = k; bestHex = v; }
  }
  return bestHex;
}

/** Парсит "#RRGGBB name" и/или просто имена цветов (из palette/skin/hair/wear). */
function paletteEntries(text: unknown): PalEntry[] {
  const s = clean(text);
  if (!s) return [];
  const out: PalEntry[] = [];
  for (const part of s.split(/[,;]/)) {
    const p = part.trim();
    if (!p) continue;
    const m = /#([0-9a-fA-F]{6})/.exec(p);
    const name = p.replace(/#[0-9a-fA-F]{6}/g, "").replace(/^[\s:–—-]+/, "").replace(/[\s.]+$/, "").trim();
    if (m) {
      out.push({ hex: `#${m[1].toUpperCase()}`, name: (name || "tone").toLowerCase() });
      continue;
    }
    const hex = hexForName(p);
    if (hex) out.push({ hex, name: name.toLowerCase() || p.toLowerCase() });
  }
  return out;
}

function buildPaletteLine(
  dossier: Partial<AppearanceDossier>,
  bucket: StyleBucket,
): string {
  const pool: PalEntry[] = [
    ...paletteEntries(dossier.palette),
    ...paletteEntries(dossier.skin),
    ...paletteEntries(dossier.clothing),
    ...paletteEntries(dossier.hair),
  ];

  const picked: PalEntry[] = [];
  const push = (e: PalEntry) => {
    const hex = awayFromKey(e.hex);
    const rgb = parseHex(hex);
    if (!rgb) return;
    if (picked.some((p) => chanDist(parseHex(p.hex)!, rgb) < 14)) return;
    if (picked.length >= 6) return;
    picked.push({ hex, name: e.name || "tone" });
  };
  for (const e of pool) push(e);
  for (const e of FALLBACK_PALETTE) { if (picked.length >= 4) break; push(e); }

  // Обязательный чернильный тон — иначе контур рисовать нечем.
  if (!picked.some((p) => lum(parseHex(p.hex)!) < 0.17)) {
    if (picked.length >= 6) picked.pop();
    picked.push({ hex: awayFromKey(bucket.ink), name: bucket.inkName });
  }

  return picked.map((p) => `${p.hex} ${p.name}`).join(", ");
}

// ============================================================================
// Сборка клауз. label — только внутренний приоритет, в промпт НЕ попадает;
// lead — короткая связка естественного языка ("skin ", "wearing ", …).
// ============================================================================
interface Item {
  label: string;
  lead: string;
  clauses: string[];
  weight: number;
  floor: number;
  budget: number;
}

function deriveBucket(ctx: PortraitPromptContext): StyleBucket {
  const tone = clean(ctx.tone);
  if (tone) {
    for (const b of STYLE_BUCKETS) if (b.test.test(tone)) return b;
  }
  const world = `${clean(ctx.worldName)} ${clean(ctx.worldDescription)}`.trim().slice(0, 2000);
  if (world) {
    for (const b of STYLE_BUCKETS) if (b.test.test(world)) return b;
  }
  return DEFAULT_BUCKET;
}

function clausesOf(v: unknown): string[] {
  const s = clean(v);
  if (!s) return [];
  const out: string[] = [];
  for (const raw of s.split(";")) {
    const p = raw.trim().replace(/\.+$/, "");
    if (!p) continue;
    if (BAD_CLAUSE.test(p) || FLUFF_CLAUSE.test(p)) continue;
    out.push(p);
  }
  return out.length ? out : [s];
}

function isNone(v: string): boolean {
  return !v || /^(none|nothing|n\/a|no accessories|no marks( at all)?|—|-)$/i.test(v.trim());
}

function fullLen(it: Item): number {
  let n = it.lead.length;
  for (const c of it.clauses) n += c.length + 2;
  return n;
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

function renderItem(it: Item): string {
  const room = Math.floor(it.budget) - it.lead.length;
  if (room < 16) return "";
  let text = "";
  for (const c of it.clauses) {
    const cand = text ? `${text}; ${c}` : c;
    if (cand.length <= room) { text = cand; continue; }
    const rest = room - (text ? text.length + 2 : 0);
    if (rest >= 16) {
      const piece = cut(c, rest);
      if (piece.length >= 16) text = text ? `${text}; ${piece}` : piece;
    }
    break;
  }
  if (text.length < 16) return "";
  return `${it.lead}${text}`.replace(/[,;:.\s]+$/, "");
}

/** Имя вида: явный ctx → поле досье. Кэш видовых канонов не участвует. */
function raceLabel(
  dossier: Partial<AppearanceDossier>,
  ctx: PortraitPromptContext,
): string {
  return clean(ctx.race) || clean(dossier.race);
}

/** Раса = имя вида + видовая анатомия ЭТОГО РОЛЛА (без общего канона). */
function raceClauses(
  dossier: Partial<AppearanceDossier>,
  ctx: PortraitPromptContext,
): string[] {
  const label = raceLabel(dossier, ctx);
  const traits = clean(dossier.raceTraits);
  if (label && traits) return [`${label}, ${traits}`];
  if (traits) return [traits];
  if (label) return [label];
  return [];
}

/**
 * Канонический EN-промпт ОДНОЙ СТРОКОЙ: стиль истории + грид + крупняк +
 * субъект + раса + кожа/волосы/одежда + свет/тона + палитра + фон + clean.
 */
export function buildPortraitPrompt(
  dossier: Partial<AppearanceDossier>,
  ctx: PortraitPromptContext = {},
): string {
  const maxChars = Math.max(1200, Math.floor(ctx.maxChars ?? PORTRAIT_PROMPT_MAX_CHARS));
  const bucket = deriveBucket(ctx);

  const styleLine = bucket.style.replace(/[.\s]+$/, "");
  const lightLine = `lit by ${bucket.light}`;
  const shadingLine = `shaded with ${bucket.shading}`;

  const fixedParts = [styleLine, GRID_SPEC, FRAME_SPEC, lightLine, shadingLine, BG_SPEC, CLEAN_SPEC];
  const fixedLen = fixedParts.reduce((s, p) => s + p.length, 0) + 2 * fixedParts.length + 1;

  const items: Item[] = [];
  const add = (label: string, lead: string, clauses: string[], weight: number, floor: number) => {
    const cl = clauses.filter((c) => !!c && c.trim().length > 0);
    if (cl.length) items.push({ label, lead, clauses: cl, weight, floor, budget: 0 });
  };

  // Субъект: кто + канон-поза + выражение + лицо + глаза.
  const subject: string[] = [...clausesOf(dossier.summary)];
  const expression = clean(dossier.expression);
  subject.push(expression ? `${POSE_SPEC}, ${expression}` : POSE_SPEC);
  const faceParts = [...clausesOf(dossier.face)];
  const eyes = clean(dossier.eyes);
  if (eyes) faceParts.push(/\b(eye|eyes|iris|irises|gaze)\b/i.test(eyes) ? eyes : `eyes ${eyes}`);
  if (faceParts.length) subject.push(faceParts.join(", "));
  add("SUBJECT", "the figure is ", subject, 2.4, 170);

  add("RACE", "species ", raceClauses(dossier, ctx), 1.5, 110);

  // Кожа: тон/значения + метки кластерами.
  const skin: string[] = [...clausesOf(dossier.skin)];
  const marks = clean(dossier.distinctiveFeatures);
  if (marks && !isNone(marks)) {
    skin.push(/cluster|patch/i.test(marks) ? marks : `${marks}, ${MARKS_HINT}`);
  }
  add("SKIN", "skin ", skin, 1.9, 130);

  add("HAIR", "hair ", clausesOf(dossier.hair), 0.9, 70);

  const wear: string[] = [...clausesOf(dossier.clothing)];
  const gear = clean(dossier.accessories);
  if (!isNone(gear)) wear.push(...clausesOf(gear));
  add("WEAR", "wearing ", wear, 1.2, 80);

  add("PALETTE", "palette limited to ", [buildPaletteLine(dossier, bucket)], 1.0, 999);

  let avail = maxChars - fixedLen - 2 * items.length;

  // 1) гарантированные минимумы
  for (const it of items) {
    const need = Math.min(it.floor, it.clauses[0].length) + it.lead.length;
    if (need <= avail) { it.budget = need; avail -= need; }
  }
  // 2) добор по весам с переливом излишка
  for (let pass = 0; pass < 6; pass++) {
    const active = items.filter((it) => it.budget < fullLen(it));
    if (!active.length || avail < 8) break;
    const wsum = active.reduce((s, it) => s + it.weight, 0) || 1;
    const pool = avail;
    for (const it of active) {
      const take = Math.min(pool * it.weight / wsum, fullLen(it) - it.budget);
      it.budget += take;
      avail -= take;
    }
  }

  // 3) склейка в одну строку + страховка от перебора
  const compose = (rendered: string[]): string => {
    const parts = [styleLine, GRID_SPEC, FRAME_SPEC, ...rendered, lightLine, shadingLine, BG_SPEC, CLEAN_SPEC];
    return `${parts.filter(Boolean).join("; ")}.`.replace(/\s+/g, " ").trim();
  };

  let rendered = items.map(renderItem).filter(Boolean);
  let prompt = compose(rendered);

  while (prompt.length > maxChars && items.length > 1) {
    let idx = -1;
    let worst = Infinity;
    items.forEach((it, i) => {
      if (it.label !== "PALETTE" && it.weight < worst) { worst = it.weight; idx = i; }
    });
    if (idx < 0) break;
    items.splice(idx, 1);
    rendered = items.map(renderItem).filter(Boolean);
    prompt = compose(rendered);
  }

  return prompt;
}

/** Пересчитывает portraitPrompt из остальных полей (старое значение игнорируется). */
export function normalizeAppearanceDossier(
  dossier: AppearanceDossier,
  tone?: string,
  worldName?: string,
  worldDescription?: string,
  opts?: { gameNid?: string; race?: string; raceDossier?: unknown; maxChars?: number },
): AppearanceDossier {
  return {
    ...dossier,
    portraitPrompt: buildPortraitPrompt(dossier, {
      tone,
      worldName,
      worldDescription,
      race: opts?.race,
      maxChars: opts?.maxChars,
    }),
  };
}

/**
 * Нормализует досье всех персонажей игры (встраивается в чтение БД).
 * Чисто и синхронно: никаких кэшей расы, никакого LLM — промпт при чтении
 * совпадает с промптом при генерации (promptHash стабилен между роллами).
 */
export function normalizeGameDossiers<
  T extends {
    nid?: string;
    tone?: string;
    worldSummary?: { worldName?: string; description?: string };
    characters?: Array<{ appearanceDossier?: AppearanceDossier }>;
  },
>(game: T): T {
  const worldName = game.worldSummary?.worldName;
  const worldDescription = game.worldSummary?.description;
  for (const c of game.characters ?? []) {
    if (c.appearanceDossier) {
      c.appearanceDossier = normalizeAppearanceDossier(
        c.appearanceDossier,
        game.tone,
        worldName,
        worldDescription,
        { gameNid: game.nid },
      );
    }
  }
  return game;
}