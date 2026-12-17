import type { AppearanceDossier } from "@/ai/types/appearance-dossier.ts";

// ============================================================================
// 🆕 ДЕТЕРМИНИРОВАННАЯ сборка портретного промпта. БЕЗ LLM.
//
// СТИЛЬ — ИЗ ИСТОРИИ: арт-направление (жанровый flavour, настроение, палитра)
// выводится из game.tone; если в tone нет сигналов — из worldName/worldDescription.
// Захардкоженного жанрового якоря ("90s JRPG / FFT mood") больше нет.
//
// ТЕХНИЧЕСКИЙ КАНОН НЕИЗМЕНЕН (требования движка/даунскейла): спрайт 96×80
// арт-пикселей, чистый nearest-neighbor ×21 на канвасе 2048 px (блок = 21×21
// device-px), плоские блоки, zero AA/blur/gradient/noise/dither, bust-кадрирование.
//
// 🆕 ФОН-КЛЮЧ = ШАЛФЕЙНЫЙ #80A080 (128,160,128) — точный COLORKEY движка,
// запрашивается у генератора НАПРЯМУЮ (маджента убрана по требованию).
// Защита зеленокожих (орки/гоблины/ящеры): промпт требует зелёные тона персонажа
// заметно темнее/насыщеннее фона + замкнутый тёмный контур вокруг фигуры.
// Серверный кейинг (optimize-portrait-png.ts) двухуровневый: затравка от кромки,
// барьер по яркости тёмного контура, sanity-повтор; bake всегда пишет точный
// #80A080 независимо от оттенка исходного фона — движок ничего не замечает.
//
// ⚠️ ЛИМИТ ДЛИНЫ: Qwen в image-режиме отказывает на длинных промптах. Фиксированный
// скелет ужат, поля досье режутся на клаузы с бюджетом по весам. Порог —
// PORTRAIT_PROMPT_MAX_CHARS (или ctx.maxChars).
//
// Промпт используется И для генерации, И для Copy prompt — это одна строка
// appearanceDossier.portraitPrompt, пересобирается при каждом чтении досье.
// ============================================================================

export interface PortraitPromptContext {
  tone?: string;
  worldName?: string;
  /** Описание мира — fallback-источник стилистики, если tone молчит. */
  worldDescription?: string;
  /** Жёсткий потолок длины промпта (символов). */
  maxChars?: number;
}

export const PORTRAIT_PROMPT_MAX_CHARS = 1200;

/** 🆕 Фон-ключ генерации = точный движковый COLORKEY (RGB 128,160,128). */
export const GENERATION_KEY_HEX = "#80A080";

// ============================================================================
// Арт-направление из стилистики истории. Порядок бакетов = приоритет при
// нескольких совпадениях (comedic раньше grimdark: пародия должна выглядеть
// игриво, а не мрачно). Сначала сканируется tone (явная директива стиля),
// только при отсутствии совпадений — worldName + worldDescription.
// ============================================================================
const STYLE_BUCKETS: Array<{ test: RegExp; style: string }> = [
  {
    test: /comed|humor|funny|silly|absurd|whimsical|light-?hearted|playful|satir|parod|cartoon/i,
    style: "Playful comedic pixel art, exaggerated expressive features, bold cheerful saturated palette.",
  },
  {
    test: /grim\s?dark|dark fantasy|brutal|gritty|horror|gothic|plague|undead|demonic|apocalyp|dystopi|bleak|war-?torn|warhammer|40k|waaagh|armageddon/i,
    style: "Grimdark gritty pixel art, harsh worn details, desaturated grim palette with cold accents.",
  },
  {
    test: /sci-?fi|cyber|neon|android|robot|mech\b|starship|galactic|futur|space opera/i,
    style: "Retro sci-fi pixel art, clean tech shapes, cool metallic palette with neon accents.",
  },
  {
    test: /noir|detective|crime|mystery/i,
    style: "Moody noir pixel art, strong light contrast, restrained smoky palette.",
  },
  {
    test: /cozy|pastoral|slice of life|gentle|peaceful|storybook|fairy tale/i,
    style: "Warm storybook pixel art, soft rounded shapes, gentle cozy palette.",
  },
  {
    test: /epic|heroic|mythic|legend|saga|high fantasy|grand|noble/i,
    style: "Classic heroic fantasy pixel art, noble silhouettes, rich warm palette.",
  },
];

const DEFAULT_ART_STYLE =
  "Classic 16-bit fantasy JRPG pixel art, expressive features, balanced rich palette.";

const GRID_SPEC =
  "Real 96x80 sprite, nearest-neighbor x21 on 2048px canvas: every art pixel one solid 21x21 block. " +
  "Flat blocks, hard stair edges. No AA/blur/gradient/noise/dither/texture/thin lines. 6:5 landscape.";

const FRAME_SPEC =
  "Bust: head+neck+shoulders, hair at row 0, head ~48 rows, face ~33 cols, eyes ~8 cols; bottom cuts " +
  "upper chest; no hands/weapons; slightly left of center; eyes wide open, mouth shut, 3/4 left.";

// 🆕 Фон = точный шалфейный COLORKEY движка. Палитровое настроение — в динамическом
// стиле истории; здесь только техника + защита зеленокожих от фонового кейинга.
const TAIL_SPEC =
  "2-4 flat tones/material, dark outlines. BG: flat sage #80A080 (128,160,128) edge to edge, " +
  "no gradient/shadow/texture; figure greens darker/more saturated than BG, closed dark outline. " +
  "No watermark/logo/text.";

/** Клаузы про окружение/фон — противоречат плоскому chroma-key. */
const BAD_CLAUSE = /backdrop|background|behind (him|her|them)|scenery|ambient light/i;
/** Объяснительный флуд, не влияющий на картинку. */
const FLUFF_CLAUSE = /^(no |not |rather than|typical of|emphasizing|indicating|suggesting|convey|despite|just |only )/i;
/** Висящий хвост обрезанной фразы. */
const TAIL_PHRASE = /\s+(with|without|like|of|in|on|at|from|that|which|and|but|or|to|for|by|as)\b[^,;]*$/i;
const STOP_TAIL = /[\s,;:.]*\b(with|and|or|of|in|on|at|to|like|that|which|but|from|for|by|as|his|her|its|their|a|an|the)\b[\s,;:.]*$/i;

/** label, ключ досье, вес бюджета, гарантированный минимум (99 = целиком). */
const FIELD_PLAN: Array<[string, keyof AppearanceDossier, number, number]> = [
  ["Subject", "summary", 1.2, 70],
  ["Face", "face", 1.6, 70],
  ["Skin", "skin", 1.3, 50],
  ["Hair", "hair", 0.7, 30],
  ["Eyes", "eyes", 1.3, 50],
  ["Wears", "clothing", 1.2, 55],
  ["Gear", "accessories", 0.5, 0],
  ["Marks", "distinctiveFeatures", 0.9, 30],
  ["Palette", "palette", 1.0, 99],
];

interface Item {
  label: string;
  clauses: string[];
  weight: number;
  floor: number;
  budget: number;
}

function clean(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

/** Арт-направление конкретной истории: tone → world → дефолт. */
function deriveArtStyle(ctx: PortraitPromptContext): string {
  const tone = clean(ctx.tone);
  if (tone) {
    for (const b of STYLE_BUCKETS) if (b.test.test(tone)) return b.style;
  }
  const world = `${clean(ctx.worldName)} ${clean(ctx.worldDescription)}`.trim().slice(0, 2000);
  if (world) {
    for (const b of STYLE_BUCKETS) if (b.test.test(world)) return b.style;
  }
  return DEFAULT_ART_STYLE;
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

function fullLen(it: Item): number {
  let n = it.label.length + 2;
  for (const c of it.clauses) n += c.length + 2;
  return n;
}

/** Обрезка по границе клаузы/запятой/слова + чистка висящего хвоста. */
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
  const room = Math.floor(it.budget) - it.label.length - 2;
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
  return text.length >= 16 ? `${it.label}: ${text}` : "";
}

/** Канонический EN-промпт: стиль истории + технический грид + сжатые поля досье. */
export function buildPortraitPrompt(
  dossier: Partial<AppearanceDossier>,
  ctx: PortraitPromptContext = {},
): string {
  const maxChars = Math.max(600, Math.floor(ctx.maxChars ?? PORTRAIT_PROMPT_MAX_CHARS));
  const style = deriveArtStyle(ctx);
  const fixedLen = style.length + GRID_SPEC.length + FRAME_SPEC.length + TAIL_SPEC.length + 4;

  const items: Item[] = [];
  for (const [label, key, weight, floor] of FIELD_PLAN) {
    const cl = clausesOf(dossier[key]);
    if (cl.length) items.push({ label, clauses: cl, weight, floor, budget: 0 });
  }
  const world = clean(ctx.worldName).slice(0, 40);
  if (world) items.push({ label: "World", clauses: [world], weight: 1, floor: 99, budget: 0 });
  const tone = clean(ctx.tone).slice(0, 50);
  if (tone) items.push({ label: "Tone", clauses: [tone], weight: 0.5, floor: 0, budget: 0 });

  if (!items.length) return [style, GRID_SPEC, FRAME_SPEC, TAIL_SPEC].join("\n");

  let avail = maxChars - fixedLen;

  // 1) гарантированные минимумы (в порядке приоритета FIELD_PLAN)
  for (const it of items) {
    const need = Math.min(it.floor, it.clauses[0].length) + it.label.length + 2;
    if (need <= avail) { it.budget = need; avail -= need; }
  }
  // 2) добор по весам, излишек переливается тем, кому ещё есть что сказать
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

  const lines: string[] = [];
  for (const it of items) {
    const line = renderItem(it);
    if (line) lines.push(line);
  }

  // 3) страховка: если вдруг перебор — снимаем хвостовые строки
  let body = lines.join("\n");
  while (lines.length > 2 && fixedLen + body.length > maxChars) {
    lines.pop();
    body = lines.join("\n");
  }

  return [style, GRID_SPEC, FRAME_SPEC, body, TAIL_SPEC].filter(Boolean).join("\n");
}

/** Пересчитывает portraitPrompt из остальных полей (старое значение игнорируется). */
export function normalizeAppearanceDossier(
  dossier: AppearanceDossier,
  tone?: string,
  worldName?: string,
  worldDescription?: string,
): AppearanceDossier {
  return {
    ...dossier,
    portraitPrompt: buildPortraitPrompt(dossier, { tone, worldName, worldDescription }),
  };
}

/** Нормализует досье всех персонажей игры (для встраивания в DB-чтение). */
export function normalizeGameDossiers<
  T extends {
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
      );
    }
  }
  return game;
}