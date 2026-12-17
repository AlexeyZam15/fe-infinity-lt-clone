import { z } from "zod";

// 🆕 КРАТКОЕ визуальное досье персонажа: summary — одно короткое предложение,
// остальные поля — сжатые строки-заметки (несколько слов), без абзацев-описаний.
// portraitPrompt НЕ генерируется LLM: схема ниже описывает только 11 визуальных
// полей. Промпт собирается детерминированно (build-portrait-prompt.ts) из этих
// полей + стилистики истории (tone/world) и дописывается сервером.
export const AppearanceDossierSchema = z.object({
  summary: z.string().describe("ONE short sentence, max ~18 words: who they are + the single most striking visual trait"),
  face: z.string().describe("Max ~12 words, comma-separated traits: face shape, key features, expression"),
  build: z.string().describe("Max ~10 words: body type, height, posture"),
  skin: z.string().describe("Max ~8 words: skin tone, texture, marks"),
  hair: z.string().describe("Max ~8 words: hair color, style, length"),
  eyes: z.string().describe("Max ~8 words: eye color, shape, expression"),
  clothing: z.string().describe("Max ~12 words: outfit/armor, materials, colors"),
  accessories: z.string().describe("Max ~10 words: gear, jewelry, carried trinkets; 'none' if nothing"),
  distinctiveFeatures: z.string().describe("Max ~10 words: scars, tattoos, unusual recognizable traits"),
  palette: z.string().describe("3-5 color names only, comma-separated"),
  vibe: z.string().describe("2-5 words: overall mood / archetype"),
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