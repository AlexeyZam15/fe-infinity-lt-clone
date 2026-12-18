import { z } from "zod";

// ============================================================================
// 🆕 v20.3 / волна 15: ВИЗУАЛЬНОЕ ДОСЬЕ = СЛУЧАЙНЫЙ РОЛЛ под Master Prompt v20.3.
//
// Канон персонажа — характер/лор (characterIdea). Внешность рождается заново
// при каждой генерации: жёстко соблюдаются ТОЛЬКО явные указания внешности из
// лора, всё остальное задаёт серверный RANDOM ROLL (gen-appearance-dossier.ts).
//
//   race        — имя вида из лора (детерминированно, без LLM);
//   raceTraits  — видовая анатомия (дословная копия общего канона расы);
//   expression  — 🆕 ИМЯ блока библиотеки, ВЫБРАННОЕ ПОД ХАРАКТЕР персонажа
//                 (единственное место, где личность влияет на облик) + read;
//   eyes        — ТОЛЬКО посадка глаз (цвет/форма залочены фикс-блоком EYES);
//   accessories — ТОЛЬКО головной убор / украшение на голове и ушах;
//   palette     — 6–8 записей "#RRGGBB name", muted CRT (всего 14 цветов в кадре).
//
// КАДР = ТОЛЬКО БЮСТ: голова, шея, плечи, ворот одежды. Никакого оружия,
// инструментов, сумок, кружек, знамён, рук и предметов в углах кадра.
//
// portraitPrompt НЕ генерируется LLM — он собирается детерминированно
// (build-portrait-prompt.ts) блочным каноном v20.3.
//
// ⚠️ Набор полей менять нельзя: досье лежит в БД на персонаже как снапшот.
// ============================================================================

export const AppearanceDossierSchema = z.object({
  summary: z.string().describe(
    "ONE sentence, max ~22 words: race + status + the single most striking visual trait OF THIS ROLL (face, skin, hair or garment — never a held object)",
  ),
  race: z.string().describe(
    "Species/race name ONLY, 1-4 words (e.g. 'Ork', 'Grot', 'Human', 'Squig', 'Elf'). Must match the species given in the prompt. No clan, no job, no personality",
  ),
  raceTraits: z.string().describe(
    "The SPECIES CANON line copied VERBATIM (max ~30 words / 240 characters): species-level anatomy — skull, jaw, brow, ears, nose, teeth/tusks, neck/shoulder mass, typical size, species hide. Species biology only, not this individual's quirks. Teeth/tusks are PERMANENT ANATOMY, never an expression. Never give a runt the tusks or bull neck of a bigger species",
  ),
  face: z.string().describe(
    "Max ~26 words, comma-separated: jaw, brow, nose, cheeks, ears, teeth/tusks, face shape. NO eye color, NO eye emotion (no 'crinkled/smiling/narrowed eyes') — expression lives in brows and mouth only",
  ),
  expression: z.string().describe(
    'Choose the ONE expression block that BEST FITS this character\'s personality, role and lore, then copy its NAME VERBATIM (one of: BURNING FURY | DEAD EMPTINESS | SORROWFUL COLD RESOLVE | CONTENTED SATISFACTION | FEROCIOUS BATTLE GRIN | CUNNING GREEDY SMIRK | PROUD CONTEMPT | NERVOUS FEAR), then " — " and a max ~12-word read of brows + mouth. Example: "CUNNING GREEDY SMIRK — one-sided sly smirk, asymmetric schemer\'s brow". This is the ONLY field where personality may shape the look. Do NOT describe camera angle, head turn or eye shape',
  ),
  build: z.string().describe(
    "Max ~14 words: neck and shoulder mass as seen in a tight head-and-shoulders crop. Follow the rolled build directive and stay inside the species' size class",
  ),
  skin: z.string().describe(
    "Max ~30 words: base color + undertones + condition/texture (weathered, warty, cracked, oily). Keep the species' own skin hue. Muted CRT-era values only. NO lighting words, NO glow/luminescence, NO shadow-zone talk — lighting is fixed and flat",
  ),
  hair: z.string().describe(
    "Max ~22 words: rolled color + rolled silhouette, reading as two bold cluster tones (or 'bald' / sparse tufts)",
  ),
  eyes: z.string().describe(
    "Max ~12 words: eye SETTING ONLY — how deep-set under the brow, spacing (e.g. 'set deep under a heavy brow ridge', 'close-set beneath a low brow'). Eyes are LOCKED plain dark round masses: NO iris/pupil color, NO highlights, NO sclera, NO shape or emotion words (no narrow/slit/squint/wide/almond/glowing)",
  ),
  clothing: z.string().describe(
    "Max ~26 words: rolled garments/armor, materials, colors, wear and damage, straps and layers — cut and coverage adapted to gender, age and class. ONLY what a tight head-and-shoulders crop shows: collar, shoulders, upper chest. NO weapons, NO tools, NO bags or pouches, NO held objects",
  ),
  accessories: z.string().describe(
    "Max ~14 words: ONLY headwear or ear/nose jewellery actually WORN on the head — cap, hood, helm, goggles pushed up on the forehead, headband, earring, nose ring. NEVER weapons, staves, clubs, tools, bags, pouches, cups, amulets, necklaces, banners or anything held in hands. Write 'none' if the roll says none",
  ),
  distinctiveFeatures: z.string().describe(
    "Max ~26 words: ONLY the rolled marks (or lore-mandated ones), placed on the RIGHT cheek and temple (the side facing the viewer), CLEAR OF THE EYES, as bold wide pixel clusters. Never single dots, never on the eyelid, never on shoulders or gear. If the roll says 'no marks at all', write 'none'",
  ),
  palette: z.string().describe(
    '6 to 8 entries formatted "#RRGGBB name", comma-separated, e.g. "#6E8550 moss green, #46563A deep olive, #8C4A2A rust brown, #55606B iron grey, #E4DCC6 ivory tusk white, #23281E near-black, #C8A850 pale gold". Muted CRT-era tones, NEVER vibrant. Include one near-black tone (the locked dark eyes) and the rolled accent tone; add a pale bone/ivory tone if teeth or tusks are visible. Every tone must stay clearly away from the background #80A080',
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