import { z } from "zod";

// ============================================================================
// 🆕 Волна 13: ВИЗУАЛЬНОЕ ДОСЬЕ = СЛУЧАЙНЫЙ РОЛЛ, а не канон персонажа.
//
// Канон персонажа — характер/лор (characterIdea). Внешность рождается заново
// при каждой генерации: жёстко соблюдаются ТОЛЬКО явные указания внешности из
// лора, всё остальное задаёт серверный RANDOM ROLL (gen-appearance-dossier.ts).
//
// Поля плотные (база + тени + хайлайты + фактура) — промпт требует
// cluster-shading на 24-32 тона.
//   race        — имя вида из лора (детерминированно, без LLM);
//   raceTraits  — видовая анатомия ДЛЯ ЭТОГО РОЛЛА (общего канона расы больше нет);
//   expression  — взгляд/рот/эмоция (поза 3/4-left задана сервером).
//   palette     — 6 записей "#RRGGBB name" (hex обязателен).
//
// portraitPrompt НЕ генерируется LLM — он собирается детерминированно
// (build-portrait-prompt.ts) из этих полей + стилистики истории.
//
// ⚠️ Набор полей менять нельзя: досье лежит в БД на персонаже как снапшот.
// ============================================================================
export const AppearanceDossierSchema = z.object({
  summary: z.string().describe(
    "ONE sentence, max ~22 words: race + role/status + the single most striking visual trait OF THIS ROLL",
  ),
  race: z.string().describe(
    "Species/race name ONLY, 1-4 words (e.g. 'Ork', 'Grot', 'Human', 'Squig', 'Elf'). Must match the species given in the prompt. No clan, no job, no personality",
  ),
  raceTraits: z.string().describe(
    "Max ~24 words: species-level anatomy for THIS roll — skull, jaw, brow, ears, nose, neck/shoulder mass. Species biology only, not this individual's quirks",
  ),
  face: z.string().describe(
    "Max ~26 words, comma-separated: jaw, brow, nose, cheeks, ears, teeth/tusks, face shape. Follow the rolled face directive unless the lore contradicts it",
  ),
  expression: z.string().describe(
    "Max ~12 words: gaze + mouth + emotional read, e.g. 'tense grim expression', 'sly half-grin'. Do NOT describe camera angle or head turn",
  ),
  build: z.string().describe(
    "Max ~14 words: body size, neck and shoulder mass as seen in a tight bust crop. Follow the rolled build directive",
  ),
  skin: z.string().describe(
    "Max ~30 words: base tone, saturation level (e.g. '30% desaturated'), value range, shadow tone, highlight tone, texture. Keep the species' own biology; the roll shifts value/saturation inside it",
  ),
  hair: z.string().describe(
    "Max ~22 words: rolled color + rolled silhouette, and how many cluster/highlight tones it reads as",
  ),
  eyes: z.string().describe(
    "Max ~14 words: rolled iris color, rolled eye set, how deep-set they are",
  ),
  clothing: z.string().describe(
    "Max ~26 words: rolled garments/armor, materials, colors, wear and damage, straps and layers — cut and coverage adapted to gender, age and class",
  ),
  accessories: z.string().describe(
    "Max ~16 words: the rolled gear/trinkets; 'none' if the roll says none",
  ),
  distinctiveFeatures: z.string().describe(
    "Max ~26 words: ONLY the rolled marks (or lore-mandated ones) AND where they sit (brow, cheekbone, shoulder), as irregular patches. If the roll says 'no marks at all', write 'none'",
  ),
  palette: z.string().describe(
    'Exactly 6 entries formatted "#RRGGBB name", comma-separated, e.g. "#6E8550 muted moss, #46563A deep olive, #23281E near-black, #C98A3A dull amber". Include one near-black outline tone and the rolled accent tone. Every tone must be darker and/or more saturated than #80A080',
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