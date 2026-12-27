import { getApiBase } from "@/lib/unit-display";
import { BACKEND_ORIGIN } from "./constants";
import type { FormState, PortraitEntry, PortraitMeta } from "./types";

export function hasIssues(p: PortraitEntry): boolean {
  return !p.hasImage || !p.hasVector || !p.inTsSource;
}

// Настоящий PNG начинается с 8-байтовой сигнатуры.
export function isPngBytes(b: Uint8Array): boolean {
  return (
    b.length > 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  );
}

export function bytesToBase64(buf: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) {
    bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

// Origin для прямых запросов в бэкенд (Electron file:// уже даёт абсолютный).
export function backendOrigin(): string {
  return getApiBase() || BACKEND_ORIGIN;
}

// 🆕 Загрузить PNG из папки портретов как File (для replace/add из встроенной сетки).
export async function loadLibraryPng(name: string): Promise<File> {
  const res = await fetch(
    `${backendOrigin()}/portrait-manager/image?name=${encodeURIComponent(name)}`,
    { headers: { Accept: "image/png" } },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  if (!isPngBytes(new Uint8Array(buf))) {
    throw new Error("Response is not a PNG — is /portrait-manager/image registered on the server?");
  }
  return new File([buf], `${name}.png`, { type: "image/png" });
}

// ============================================================================
// 🆕 Канонический ключ вида (зеркало server/portrait-processing/canonical-species.ts).
// Убирает дубли в фильтре: "orc"/"Ork"/"Ork (Warboss)" → один ключ "orc";
// пустой species и "human" → один ключ "human".
// ============================================================================
const SPECIES_ALIASES: Record<string, string> = {
  ork: "orc",
  orks: "orc",
  orc: "orc",
  orcs: "orc",
  "ork boy": "orc",
  "ork nob": "orc",
  "ork warboss": "orc",
  "orc warboss": "orc",
  gretchin: "grot",
  gretchen: "grot",
  grot: "grot",
  grots: "grot",
  goblin: "goblin",
  goblins: "goblin",
  hobgoblin: "hobgoblin",
  human: "human",
  humankind: "human",
  mortal: "human",
  person: "human",
  man: "human",
  woman: "human",
  elf: "elf",
  elves: "elf",
  "dark elf": "elf",
  "high elf": "elf",
  "wood elf": "elf",
  dwarf: "dwarf",
  dwarves: "dwarf",
  skeleton: "skeleton",
  undead: "skeleton",
  "undead knight": "skeleton",
  lizardman: "lizardman",
  lizardmen: "lizardman",
  beastkin: "beastkin",
  beastman: "beastkin",
  demon: "demon",
  daemon: "demon",
};

export function speciesKey(raw?: string | null): string {
  const s = (raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!s) return "human";
  const base = s
    .replace(/\(.*?\)/g, "")
    .replace(/[,;].*$/, "")
    .trim()
    .replace(/\s+/g, " ");
  // ⚠️ `??` и `||` нельзя смешивать без скобок (esbuild/TS parse error) —
  // фоллбэк на "human" сгруппирован явно.
  return SPECIES_ALIASES[s] ?? SPECIES_ALIASES[base] ?? (base || "human");
}

export function speciesLabel(key: string): string {
  if (key === "human") return "human (incl. unspecified)";
  return key;
}

// ============================================================================
// 🆕 Разбор строки hair из appearanceDossier («jet black, greasy shoulder-length
// mane») на цвет и стрижку. Запятая — основной разделитель (формат RANDOM ROLL);
// без запятой — эвристика по ключевым словам стрижки; фоллбэк — всё в цвет.
// Используется Save & assign в карточке персонажа (hairColor + hairstyle).
// ============================================================================
const HAIR_STYLE_HINT =
  /\b(braid\w*|plait\w*|topknot|ponytail|mohawk|bobbed|bob|mane|bun|dreadlocks?|cornrows?|cropped|crop|shaved|shaven|slick\w*|matted|wisps?|bristles?|stubble|tangle|queue|knot|ridge|scalp|locks)\b/i;

export function splitHairDescription(raw?: string): { color: string; style?: string } {
  const s = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!s) return { color: "unspecified" };
  const comma = s.indexOf(",");
  if (comma > 0 && comma < s.length - 1) {
    const color = s.slice(0, comma).trim();
    const style = s.slice(comma + 1).trim();
    if (color && style) return { color, style };
  }
  if (/^bald\b/i.test(s)) return { color: "bald", style: "bald" };
  if (/^(shaved|shaven)\b/i.test(s)) return { color: "shaved", style: s };
  const m = HAIR_STYLE_HINT.exec(s);
  if (m && m.index > 0) {
    const color = s.slice(0, m.index).trim().replace(/[,;]+$/, "");
    const style = s.slice(m.index).trim();
    if (color && style) return { color, style };
  }
  return { color: s };
}

export function metaToForm(m: Partial<PortraitMeta>, base: FormState): FormState {
  const str = (v: unknown, fallback: string) => (typeof v === "string" ? v : fallback);
  return {
    ...base,
    originalName: str(m.originalName, base.originalName).replace(/\.png$/i, ""),
    gender: m.gender === "female" ? "female" : m.gender === "male" ? "male" : base.gender,
    age:
      m.age === "child" || m.age === "young adult" || m.age === "mature adult" || m.age === "elderly"
        ? m.age
        : base.age,
    species: str(m.species, base.species),
    skinColor: str(m.skinColor, base.skinColor),
    hairColor: str(m.hairColor, base.hairColor),
    hairstyle: str(m.hairstyle, base.hairstyle),
    eyeColor: str(m.eyeColor, base.eyeColor),
    facialExpression: str(m.facialExpression, base.facialExpression),
    vibe: str(m.vibe, base.vibe),
    clothing: str(m.clothing, base.clothing),
    distinctiveFeatures: str(m.distinctiveFeatures, base.distinctiveFeatures),
    headgear: str(m.headgear, base.headgear),
    facialHair: str(m.facialHair, base.facialHair),
    accessories: str(m.accessories, base.accessories),
    blinkX: Array.isArray(m.blinkingOffset) ? String(m.blinkingOffset[0]) : base.blinkX,
    blinkY: Array.isArray(m.blinkingOffset) ? String(m.blinkingOffset[1]) : base.blinkY,
    smileX: Array.isArray(m.smilingOffset) ? String(m.smilingOffset[0]) : base.smileX,
    smileY: Array.isArray(m.smilingOffset) ? String(m.smilingOffset[1]) : base.smileY,
  };
}

/**
 * Мета для ОТПРАВКИ на сервер: пустые опциональные поля опускаются
 * (чистые данные, как ожидает Zod-схема и скоринг).
 */
export function formToMeta(form: FormState): PortraitMeta {
  return {
    originalName: form.originalName.trim(),
    gender: form.gender,
    age: form.age,
    hairColor: form.hairColor.trim(),
    hairstyle: form.hairstyle.trim() || undefined,
    eyeColor: form.eyeColor.trim(),
    vibe: form.vibe.trim(),
    clothing: form.clothing.trim(),
    blinkingOffset: [Number(form.blinkX) || 0, Number(form.blinkY) || 0],
    smilingOffset: [Number(form.smileX) || 0, Number(form.smileY) || 0],
    species: form.species.trim() || undefined,
    skinColor: form.skinColor.trim() || undefined,
    facialExpression: form.facialExpression.trim() || undefined,
    distinctiveFeatures: form.distinctiveFeatures.trim() || undefined,
    headgear: form.headgear.trim() || undefined,
    facialHair: form.facialHair.trim() || undefined,
    accessories: form.accessories.trim() || undefined,
  };
}

/**
 * 🆕 ПОЛНЫЙ шаблон меты для JSON-таба: ВСЕ поля, включая дополнительные,
 * присутствуют всегда (пустые — как ""). Порядок совпадает с формой
 * (Identity → Features → Presentation), чтобы при добавлении нового портрета
 * JSON сразу показывал все доступные поля, а не только базовые.
 * На сохранение НЕ влияет — submit использует formToMeta (опускает пустые).
 */
export function formToFullMeta(form: FormState): PortraitMeta {
  return {
    originalName: form.originalName.trim(),
    gender: form.gender,
    age: form.age,
    species: form.species.trim(),
    skinColor: form.skinColor.trim(),
    hairColor: form.hairColor.trim(),
    hairstyle: form.hairstyle.trim(),
    eyeColor: form.eyeColor.trim(),
    facialExpression: form.facialExpression.trim(),
    headgear: form.headgear.trim(),
    facialHair: form.facialHair.trim(),
    accessories: form.accessories.trim(),
    distinctiveFeatures: form.distinctiveFeatures.trim(),
    vibe: form.vibe.trim(),
    clothing: form.clothing.trim(),
    blinkingOffset: [Number(form.blinkX) || 0, Number(form.blinkY) || 0],
    smilingOffset: [Number(form.smileX) || 0, Number(form.smileY) || 0],
  };
}

export function describeAppearance(m: PortraitMeta): string {
  const parts: string[] = [];
  const article = /^[aeiou]/i.test(m.age) ? "An" : "A";
  parts.push(`${article} ${m.age} ${m.species || "human"} ${m.gender}.`);
  const look: string[] = [];
  if (m.skinColor) look.push(`${m.skinColor} skin`);
  if (m.hairColor) {
    if (m.hairColor.toLowerCase() === "bald") {
      look.push("a bald head");
    } else if (m.hairstyle) {
      look.push(`${m.hairColor} hair — ${m.hairstyle}`);
    } else {
      look.push(`${m.hairColor} hair`);
    }
  } else if (m.hairstyle) {
    look.push(`hair: ${m.hairstyle}`);
  }
  if (m.eyeColor) look.push(`${m.eyeColor} eyes`);
  if (look.length) parts.push(`Features ${look.join(", ")}.`);
  if (m.vibe) parts.push(`Reads as ${m.vibe}.`);
  if (m.facialExpression) parts.push(`Face: ${m.facialExpression}.`);
  if (m.clothing) parts.push(`Wears ${m.clothing}.`);
  const extra = [
    m.headgear ? `headgear: ${m.headgear}` : "",
    m.facialHair ? `facial hair: ${m.facialHair}` : "",
    m.accessories ? `accessories: ${m.accessories}` : "",
  ].filter((s) => s.length > 0);
  if (extra.length) parts.push(`${extra.join("; ")}.`);
  if (m.distinctiveFeatures) parts.push(`Distinctive traits: ${m.distinctiveFeatures}.`);
  return parts.join(" ");
}

export function formatAddedDate(iso?: string | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return undefined;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}