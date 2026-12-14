import { z } from "zod";

// Подробное визуальное досье персонажа для последующей генерации портрета.
// Канон — английский; перевод кладётся отдельно (display-only).
export const AppearanceDossierSchema = z.object({
  summary: z.string().describe("1-2 sentence overall visual impression of the character"),
  face: z.string().describe("Face shape, features, expression, notable details"),
  build: z.string().describe("Body type, height, posture, physical presence"),
  skin: z.string().describe("Skin tone, texture, marks"),
  hair: z.string().describe("Hair color, style, length"),
  eyes: z.string().describe("Eye color, shape, expression"),
  clothing: z.string().describe("Outfit / armor, materials, colors, condition"),
  accessories: z.string().describe("Gear, jewelry, carried weapons, trinkets"),
  distinctiveFeatures: z.string().describe("Scars, tattoos, unusual traits that make them recognizable"),
  palette: z.string().describe("Dominant color palette (3-5 colors)"),
  vibe: z.string().describe("Overall mood / aesthetic / archetype"),
  portraitPrompt: z.string().describe("Character-only English visual paragraph for an image generator (GBA Fire Emblem painterly pixel-art, head-and-shoulders, flat solid sage-green background exactly RGB(128,160,128) which must NEVER appear inside the character's own palette — it is the engine transparency key and matching pixels would vanish in-game; species/race, skin, hair, eyes, clothing/armor, accessories, distinctive features, dominant palette, mood). Do NOT include atlas layout, frame coordinates or pixel sizes — the canonical 128x112 atlas layout spec is appended server-side after generation."),
});

export type AppearanceDossier = z.infer<typeof AppearanceDossierSchema>;

export const APPEARANCE_DOSSIER_FIELDS = [
  "summary",
  "face",
  "build",
  "skin",
  "hair",
  "eyes",
  "clothing",
  "accessories",
  "distinctiveFeatures",
  "palette",
  "vibe",
  "portraitPrompt",
] as const;