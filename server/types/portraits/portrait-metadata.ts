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
  // 🆕 Стрижка/причёска ОТДЕЛЬНО от цвета: 2–6 слов ('short cropped', 'long braided',
  // 'topknot', 'shoulder-length mane'). 'bald' — голая голова, 'covered' — полностью
  // под головным убором. Заполняется vision Fill JSON и бэкапиллом метаданных;
  // legacy-записи могут не иметь поля — читатели трактуют отсутствие как «неизвестно».
  hairstyle: z.string().optional().describe(
    "Haircut / hair style in 2-6 words, e.g. 'short cropped', 'long braided', 'topknot', 'shoulder-length mane'. 'bald' for a bare head, 'covered' when fully hidden under headgear. Vision Fill JSON and the metadata backfill write it; legacy records may omit it."
  ),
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
    "Race of the character. Vision Fill JSON and the metadata backfill ALWAYS write it: 'human' for humans, otherwise the non-human race (orc, goblin, elf, dwarf, lizardman, dragon, demon, etc.). Legacy records may omit it — readers treat omission as 'human'."
  ),
  skinColor: z.string().optional().describe(
    "Visible skin tone in 1-3 words ('fair', 'tan', 'olive', 'green', 'ashen grey'). Vision Fill JSON always writes it; legacy records may omit it."
  ),
  // 🆕 Что делает лицо: брови/рот/read в 2-6 словах ('stern frown', 'faint confident
  // smirk', 'wide battle grin'). Заполняется vision Fill JSON и бэкапиллом
  // метаданных (из описания портрета / из appearanceDossier персонажа).
  facialExpression: z.string().optional().describe(
    "What the face is doing: brows/mouth/read in 2-6 words, e.g. 'stern frown', 'faint confident smirk', 'wide battle grin'. Not the eye shape — eyes are locked by the art canon."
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