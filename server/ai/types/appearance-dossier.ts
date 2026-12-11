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
  portraitPrompt: z.string().describe("Single consolidated English paragraph prompt for an image generator to create a GBA-style Fire Emblem portrait of this character"),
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