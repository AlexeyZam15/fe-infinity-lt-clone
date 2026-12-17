import { z } from "zod";

// ============================================================================
// 🆕 ВИЗУАЛЬНОЕ ДОСЬЕ ПЕРСОНАЖА (канон EN).
//
// Волна 12: поля перестали быть «однострочными заметками ≤12 слов» — теперь это
// ПЛОТНЫЕ визуальные клаузы (база + тени + хайлайты + фактура), потому что
// промпт требует cluster-shading на 24-32 тона, а не 2-4 плоских тона.
//
// 🆕 Новые поля:
//   race        — имя расы (ключ для общего RaceDossier мира);
//   raceTraits  — видовой (не индивидуальный) анатомический канон — fallback,
//                 пока общий RaceDossier ещё не сгенерирован;
//   expression  — взгляд/рот/эмоция (поза 3/4-left задана сервером, не LLM).
//
// 🆕 palette — 6 записей "#RRGGBB name" (hex обязателен): промпт печатает
// палитру кодами, а не словами, чтобы генератор не «уплывал» по тону.
//
// portraitPrompt НЕ генерируется LLM — он собирается детерминированно
// (build-portrait-prompt.ts) из этих полей + RaceDossier + стилистики истории.
// ============================================================================
export const AppearanceDossierSchema = z.object({
  summary: z.string().describe(
    "ONE sentence, max ~22 words: race + role/status + the single most striking visual trait",
  ),
  race: z.string().describe(
    "Species/race name ONLY, 1-4 words (e.g. 'Ork', 'Grot', 'Human', 'Squig', 'Elf'). No clan, no job, no personality",
  ),
  raceTraits: z.string().describe(
    "Max ~24 words: SPECIES-level anatomy of this race in this world — skull, jaw, brow, ears, nose, neck/shoulder mass. Not this individual's quirks",
  ),
  face: z.string().describe(
    "Max ~26 words, comma-separated: jaw, brow, nose, cheeks, ears, teeth/tusks, face shape",
  ),
  expression: z.string().describe(
    "Max ~12 words: gaze + mouth + emotional read, e.g. 'tense grim expression', 'sly half-grin'. Do NOT describe camera angle or head turn",
  ),
  build: z.string().describe(
    "Max ~14 words: body size, neck and shoulder mass as seen in a tight bust crop",
  ),
  skin: z.string().describe(
    "Max ~30 words: base tone, saturation level (e.g. '30% desaturated'), value range, shadow tone, highlight tone, texture",
  ),
  hair: z.string().describe(
    "Max ~22 words: color, silhouette, how many cluster/highlight tones it reads as",
  ),
  eyes: z.string().describe("Max ~14 words: iris color, shape, how deep-set they are"),
  clothing: z.string().describe(
    "Max ~26 words: garments/armor, materials, colors, wear and damage, straps and layers",
  ),
  accessories: z.string().describe(
    "Max ~16 words: gear, jewelry, carried trinkets; 'none' if nothing",
  ),
  distinctiveFeatures: z.string().describe(
    "Max ~26 words: marks/scars/growths AND where they sit (brow, cheekbone, shoulder). Describe them as irregular patches, not single dots",
  ),
  palette: z.string().describe(
    'Exactly 6 entries formatted "#RRGGBB name", comma-separated, e.g. "#6E8550 muted moss, #46563A deep olive, #23281E near-black, #C98A3A dull amber". Include one near-black outline tone. Every tone must be darker and/or more saturated than #80A080',
  ),
  vibe: z.string().describe("2-6 words: overall mood / archetype"),
});

/** Поля, приходящие от LLM (без детерминированного промпта). */
export type AppearanceDossierFields = z.infer<typeof AppearanceDossierSchema>;

/** Полный тип досье = визуальные поля + детерминированный промпт. */
export type AppearanceDossier = AppearanceDossierFields & {
  portraitPrompt: string;
};

// Поля, которые переводятся для отображения (промпт не переводится — он EN-канон).
export const APPEARANCE_DOSSIER_FIELDS = [
  "summary",
  "race",
  "raceTraits",
  "face",
  "expression",
  "build",
  "skin",
  "hair",
  "eyes",
  "clothing",
  "accessories",
  "distinctiveFeatures",
  "palette",
  "vibe",
] as const;