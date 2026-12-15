import { z } from "zod";

// Подробное визуальное досье персонажа.
// 🆕 portraitPrompt БОЛЬШЕ НЕ генерируется LLM: схема ниже описывает только
// 11 визуальных полей. portraitPrompt собирается детерминированно
// (build-portrait-prompt.ts) из этих полей + tone игры и дописывается сервером.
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
});

// Полный тип досье = визуальные поля + детерминированный промпт.
export type AppearanceDossier = z.infer<typeof AppearanceDossierSchema> & {
  portraitPrompt: string;
};

// Поля, которые переводятся для отображения (промпт не переводится — он EN-канон).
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
] as const;