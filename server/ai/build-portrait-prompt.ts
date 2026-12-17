import type { AppearanceDossier } from "@/ai/types/appearance-dossier.ts";
import type { RaceDossier } from "@/ai/types/race-dossier.ts";
import { getCachedRaceDossier } from "@/ai/race-dossier-store.ts";

// ============================================================================
// 🆕 ВОЛНА 12: ДЕТЕРМИНИРОВАННАЯ сборка портретного промпта. БЕЗ LLM.
//
// Новый канон (порядок блоков фиксирован):
//   <стиль-строка из истории>
//   GRID     — 6:5, 1536x1280, спрайт 96x80, nearest ×16, блок 16×16
//   FRAMING  — экстремальный крупняк: плечи заполняют ВСЮ нижнюю кромку
//   SUBJECT  — кто + поза + лицо + глаза
//   RACE     — 🆕 видовой канон расы (RaceDossier мира) ИЛИ raceTraits досье
//   SKIN     — база/десатурация/тени/хайлайты + метки кластерами
//   HAIR / WEAR
//   LIGHT    — из бакета стиля (grimdark = жёсткий chiaroscuro)
//   SHADING  — из бакета стиля (grimdark = 24-32 тона, 6-8 на материал)
//   PALETTE  — 🆕 6 hex-тонов, оттолкнутых от фонового ключа
//   BG       — плоский шалфей #80A080 (точный COLORKEY движка)
//   clean-строка (без текста/логотипов/рамок)
//
// ФОН-КЛЮЧ = #80A080 напрямую. Защита зеленокожих усилена: любой тон палитры,
// оказавшийся ближе 46 единиц к фону, детерминированно затемняется — кейинг
// (optimize-portrait-png.ts) не сможет «выесть» кожу/одежду.
//
// ⚠️ ЛИМИТ: скелет ~1650 символов + динамика ~1000 → PORTRAIT_PROMPT_MAX_CHARS
// поднят до 3200. Переполнение лечится бюджетом по весам, фикс-канон не режется.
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
  /** 🆕 Игра — по ней синхронно берётся видовой канон расы из кэша. */
  gameNid?: string;
  /** 🆕 Явное имя расы (иначе dossier.race). */
  race?: string;
  /** 🆕 Явный видовой канон (иначе берётся из кэша по gameNid+race). */
  raceDossier?: RaceDossier;
}

export const PORTRAIT_PROMPT_MAX_CHARS = 3200;

/** Фон-ключ генерации = точный движковый COLORKEY (RGB 128,160,128). */
export const GENERATION_KEY_HEX = "#80A080";

/** 🆕 Геометрия канона — экспортируется для UI/диагностики. */
export const PORTRAIT_ART_W = 96;
export const PORTRAIT_ART_H = 80;
export const PORTRAIT_UPSCALE = 16;
export const PORTRAIT_CANVAS_W = 1536;
export const PORTRAIT_CANVAS_H = 1280;

// ============================================================================
// Арт-направление из стилистики истории. Порядок бакетов = приоритет
// (comedic раньше grimdark: пародия должна выглядеть игриво). Сначала tone,
// только при отсутствии совпадений — worldName + worldDescription.
// Бакет задаёт не только строку стиля, но и СВЕТ, ТОНАЛЬНЫЙ БЮДЖЕТ и чернильный
// тон палитры — иначе «плотный grimdark» и «весёлый comedic» рисуются одинаково.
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
      "soft broad key from upper left, generous wrap-around fill, light shadow on the right cheek, crisp warm rim light along the left contour, overall bright mid-value exposure.",
    shading:
      "14-20 tones total, 3-5 tones per material, clean cluster shading with hard pixel edges, thin dark outline around silhouette and features, never thick comic ink lines.",
    ink: "#2A2233",
    inkName: "ink violet",
  },
  {
    test: /grim\s?dark|dark fantasy|brutal|gritty|horror|gothic|plague|undead|demonic|apocalyp|dystopi|bleak|war-?torn|warhammer|40k|waaagh|armageddon/i,
    style:
      "Grimdark gritty pixel art bust portrait, dense hand-placed pixel clusters, muddy desaturated shading, low-saturation grim palette with warm amber-orange smudge accents, dark mid-value key.",
    light:
      "single hard key from upper left, strong chiaroscuro, near-black shadow on the right half of face, dim amber rim light along the left contour, overall dark mid-value exposure.",
    shading:
      "24-32 tones total, 6-8 tones per material, grainy cluster shading with hard pixel edges and many midtones, thin partially broken dark outline around silhouette and features, never thick comic ink lines.",
    ink: "#23281E",
    inkName: "near-black",
  },
  {
    test: /sci-?fi|cyber|neon|android|robot|mech\b|starship|galactic|futur|space opera/i,
    style:
      "Retro sci-fi pixel art bust portrait, dense hand-placed pixel clusters, clean metallic shading, cool low-saturation palette with cyan neon accents, mid-value key.",
    light:
      "single hard key from upper left, cool falloff, deep blue-black shadow on the right half of face, cyan rim light along the left contour, overall mid-value exposure.",
    shading:
      "20-28 tones total, 5-7 tones per material, crisp cluster shading with hard pixel edges and clean midtones, thin dark outline around silhouette and features, never thick comic ink lines.",
    ink: "#141A22",
    inkName: "near-black blue",
  },
  {
    test: /noir|detective|crime|mystery/i,
    style:
      "Moody noir pixel art bust portrait, dense hand-placed pixel clusters, smoky desaturated shading, restrained grey palette with one warm lamp accent, dark low key.",
    light:
      "single hard key from upper left, harsh chiaroscuro, near-black shadow across the right half of face, thin pale rim light along the left contour, low-key exposure.",
    shading:
      "18-26 tones total, 5-7 tones per material, smoky cluster shading with hard pixel edges, thin partially broken dark outline around silhouette and features, never thick comic ink lines.",
    ink: "#191919",
    inkName: "near-black",
  },
  {
    test: /cozy|pastoral|slice of life|gentle|peaceful|storybook|fairy tale/i,
    style:
      "Warm storybook pixel art bust portrait, soft hand-placed pixel clusters, gentle stepped shading, cozy warm palette with honey accents, bright mid-value key.",
    light:
      "soft key from upper left, warm bounce fill, gentle shadow on the right cheek, honey rim light along the left contour, overall warm mid-value exposure.",
    shading:
      "16-24 tones total, 4-6 tones per material, soft cluster shading with hard pixel edges, thin warm dark outline around silhouette and features, never thick comic ink lines.",
    ink: "#3A2E28",
    inkName: "warm near-black",
  },
  {
    test: /epic|heroic|mythic|legend|saga|high fantasy|grand|noble/i,
    style:
      "Classic heroic fantasy pixel art bust portrait, dense hand-placed pixel clusters, rich painterly shading, noble warm palette with gold accents, mid-value key.",
    light:
      "single key from upper left, strong falloff, deep shadow on the right half of face, warm gold rim light along the left contour, overall mid-value exposure.",
    shading:
      "22-30 tones total, 6-8 tones per material, rich cluster shading with hard pixel edges and many midtones, thin dark outline around silhouette and features, never thick comic ink lines.",
    ink: "#241C18",
    inkName: "near-black umber",
  },
];

const DEFAULT_BUCKET: StyleBucket = {
  test: /.^/,
  style:
    "Classic 16-bit fantasy JRPG pixel art bust portrait, hand-placed pixel clusters, clean stepped shading, balanced rich palette, mid-value key.",
  light:
    "single key from upper left, moderate falloff, clear shadow on the right half of face, subtle warm rim light along the left contour, overall mid-value exposure.",
  shading:
    "18-26 tones total, 5-7 tones per material, cluster shading with hard pixel edges and readable midtones, thin dark outline around silhouette and features, never thick comic ink lines.",
  ink: "#221E1A",
  inkName: "near-black",
};

const GRID_SPEC =
  "GRID: 6:5 landscape, 1536x1280, a 96x80 sprite upscaled x16 nearest-neighbor. One global aligned grid, " +
  "every art pixel is one solid 16x16 square block of a single flat color, hard stair-step edges, crisp blocky pixels only.";

const FRAME_SPEC =
  "FRAMING: extreme close-up bust, figure fills the whole frame. Head centered horizontally at cols 24-72, hair touches row 0. " +
  "Head ~62 of 80 rows tall, face ~46 cols wide, each eye ~9 cols, eyes at row ~36, chin at row ~60, neck rows 60-64. " +
  "Shoulder mass starts at row 64 and spans EVERY column from 0 to 95 down to row 79: column 0 and column 95 both contain shoulder pixels, " +
  "the entire bottom edge is chest and shoulders, zero background below row 64 on either side. " +
  "Flat background survives only in the two upper corners beside the hair. Crop shows head, neck and shoulders only.";

const BG_SPEC =
  "BG: one flat solid sage #80A080 (128,160,128) fills every background pixel edge to edge, perfectly uniform and clean; " +
  "figure tones darker and more saturated than the background.";

const CLEAN_SPEC = "Clean unmarked image, no text, no letters, no signature, no logo, no border.";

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
// 🆕 ПАЛИТРА: имена цветов → hex + защита от фонового ключа.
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

/** 🆕 Тон не должен совпадать с фоном — иначе кейинг продырявит фигуру. */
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
  race: RaceDossier | undefined,
  bucket: StyleBucket,
): string {
  const pool: PalEntry[] = [
    ...paletteEntries(dossier.palette),
    ...paletteEntries(race?.palette),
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
// Сборка клауз
// ============================================================================
interface Item {
  label: string;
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
  return !v || /^(none|nothing|n\/a|no accessories|—|-)$/i.test(v.trim());
}

function fullLen(it: Item): number {
  let n = it.label.length + 3;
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
  const room = Math.floor(it.budget) - it.label.length - 3;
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
  if (!/[.!?]$/.test(text)) text += ".";
  return `${it.label}: ${text}`;
}

/** 🆕 Видовой канон расы: явный ctx → кэш мира → raceTraits досье. */
function resolveRace(
  dossier: Partial<AppearanceDossier>,
  ctx: PortraitPromptContext,
): { label: string; canon?: RaceDossier } {
  const label = clean(ctx.race) || clean(dossier.race);
  const canon = ctx.raceDossier ??
    (ctx.gameNid ? getCachedRaceDossier(ctx.gameNid, label) : undefined);
  return { label, canon };
}

function raceClauses(
  dossier: Partial<AppearanceDossier>,
  ctx: PortraitPromptContext,
): string[] {
  const { label, canon } = resolveRace(dossier, ctx);
  if (canon) {
    const out: string[] = [];
    const head = clean(canon.summary);
    out.push(`${label || clean(canon.race)} — ${head || clean(canon.anatomy)}`);
    if (head && clean(canon.anatomy)) out.push(clean(canon.anatomy));
    if (clean(canon.skin)) out.push(`species skin ${clean(canon.skin)}`);
    if (clean(canon.marks)) out.push(clean(canon.marks));
    if (clean(canon.renderNotes)) out.push(clean(canon.renderNotes));
    out.push("individual traits below override these species defaults");
    return out;
  }
  const traits = clean(dossier.raceTraits);
  if (label && traits) return [`${label} — ${traits}`];
  if (traits) return [traits];
  if (label) return [label];
  return [];
}

/** Канонический EN-промпт: стиль истории + грид + крупняк + раса + поля досье. */
export function buildPortraitPrompt(
  dossier: Partial<AppearanceDossier>,
  ctx: PortraitPromptContext = {},
): string {
  const maxChars = Math.max(1200, Math.floor(ctx.maxChars ?? PORTRAIT_PROMPT_MAX_CHARS));
  const bucket = deriveBucket(ctx);
  const lightLine = `LIGHT: ${bucket.light}`;
  const shadingLine = `SHADING: ${bucket.shading}`;

  const fixedLen = bucket.style.length + GRID_SPEC.length + FRAME_SPEC.length +
    lightLine.length + shadingLine.length + BG_SPEC.length + CLEAN_SPEC.length + 14;

  const items: Item[] = [];
  const add = (label: string, clauses: string[], weight: number, floor: number) => {
    const cl = clauses.filter((c) => !!c && c.trim().length > 0);
    if (cl.length) items.push({ label, clauses: cl, weight, floor, budget: 0 });
  };

  // SUBJECT: кто + канон-поза + выражение + лицо + глаза.
  const subject: string[] = [...clausesOf(dossier.summary)];
  const expression = clean(dossier.expression);
  subject.push(expression ? `${POSE_SPEC}, ${expression}` : POSE_SPEC);
  const faceParts = [...clausesOf(dossier.face)];
  const eyes = clean(dossier.eyes);
  if (eyes) faceParts.push(/\beye/i.test(eyes) ? eyes : `${eyes} eyes`);
  if (faceParts.length) subject.push(faceParts.join(", "));
  add("SUBJECT", subject, 2.4, 170);

  // RACE: видовой канон (или видовые черты из досье).
  add("RACE", raceClauses(dossier, ctx), 1.5, 110);

  // SKIN: тон/значения + метки кластерами.
  const skin: string[] = [...clausesOf(dossier.skin)];
  const marks = clean(dossier.distinctiveFeatures);
  if (marks && !isNone(marks)) {
    skin.push(/cluster|patch/i.test(marks) ? marks : `${marks}, ${MARKS_HINT}`);
  }
  add("SKIN", skin, 1.9, 130);

  add("HAIR", clausesOf(dossier.hair), 0.9, 70);

  const wear: string[] = [...clausesOf(dossier.clothing)];
  const gear = clean(dossier.accessories);
  if (!isNone(gear)) wear.push(...clausesOf(gear));
  add("WEAR", wear, 1.2, 80);

  add("PALETTE", [buildPaletteLine(dossier, resolveRace(dossier, ctx).canon, bucket)], 1.0, 999);

  let avail = maxChars - fixedLen;

  // 1) гарантированные минимумы
  for (const it of items) {
    const need = Math.min(it.floor, it.clauses[0].length) + it.label.length + 3;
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

  let lines = items.map(renderItem).filter(Boolean);
  let body = lines.join("\n");

  // 3) страховка от перебора: снимаем наименее весомые строки (палитру — последней)
  while (fixedLen + body.length > maxChars && items.length > 1) {
    let idx = -1;
    let worst = Infinity;
    items.forEach((it, i) => {
      if (it.label !== "PALETTE" && it.weight < worst) { worst = it.weight; idx = i; }
    });
    if (idx < 0) break;
    items.splice(idx, 1);
    lines = items.map(renderItem).filter(Boolean);
    body = lines.join("\n");
  }

  const head = [bucket.style, GRID_SPEC, FRAME_SPEC].join("\n\n");
  const tail = [...lines, BG_SPEC, CLEAN_SPEC].join("\n");
  return `${head}\n\n${tail}`;
}

/** Пересчитывает portraitPrompt из остальных полей (старое значение игнорируется). */
export function normalizeAppearanceDossier(
  dossier: AppearanceDossier,
  tone?: string,
  worldName?: string,
  worldDescription?: string,
  opts?: { gameNid?: string; race?: string; raceDossier?: RaceDossier; maxChars?: number },
): AppearanceDossier {
  return {
    ...dossier,
    portraitPrompt: buildPortraitPrompt(dossier, {
      tone,
      worldName,
      worldDescription,
      gameNid: opts?.gameNid,
      race: opts?.race,
      raceDossier: opts?.raceDossier,
      maxChars: opts?.maxChars,
    }),
  };
}

/**
 * Нормализует досье всех персонажей игры (встраивается в чтение БД).
 * 🆕 Видовой канон расы берётся СИНХРОННО из дискового кэша — без LLM и без async,
 * поэтому промпт при чтении совпадает с промптом при генерации (promptHash стабилен).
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