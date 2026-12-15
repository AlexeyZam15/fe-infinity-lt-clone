import { z } from "zod";

export const PortraitMetadataSchema = z.object({
  originalName: z
    .string()
    .describe("not including .png or the path to the file."),
  gender: z.union([z.literal("male"), z.literal("female")]),
  age: z.union([
    z.literal("child"),
    z.literal("young adult"),
    z.literal("mature adult"),
    z.literal("elderly"),
  ]),
  hairColor: z.string(),
  eyeColor: z.string(),
  vibe: z
    .string()
    .describe("A three-word description of the character's vibe."),
  clothing: z.string(),
  smilingOffset: z.tuple([z.number(), z.number()]),
  blinkingOffset: z.tuple([z.number(), z.number()]),
  headgear: z.string().optional(),
  facialHair: z.string().optional(),
  accessories: z.string().optional().describe("e.g. eye wear, jewelry, etc."),
  species: z.string().optional().describe(
    "Non-human species/race: orc, goblin, elf, dwarf, lizardman, dragon, demon, etc. Omit for humans."
  ),
  skinColor: z.string().optional().describe(
    "Notable non-human skin color, e.g. green, blue, grey. Omit for normal human skin tones."
  ),
  distinctiveFeatures: z.string().optional().describe(
    "Prominent non-human traits, e.g. tusks, pointed ears, horns, scales, fangs."
  ),
  // 🆕 Выводится СЕРВЕРОМ из размера PNG: всё, что не атлас 128×112 — статичный
  // портрет (используется как есть, без blink/talk). Вручную не задаётся:
  // при add/update/list значение пересчитывается по реальному файлу.
  staticPortrait: z.boolean().optional().describe(
    "Server-derived: true when the PNG is not a 128x112 atlas. Static portraits are used as-is (no blink/talk frames); offsets are ignored and stored as [0,0]."
  ),
});

export type PortraitMetadata = z.infer<typeof PortraitMetadataSchema>;