import { z } from "zod";

// ============================================================================
// 🆕 Волна 13: RACE DOSSIER = ТОЛЬКО ОБЩАЯ АНАТОМИЯ ВИДА.
//
// Прежде канон расы содержал 9 полей (палитра, метки, волосы, глаза, кожа) и
// лочил «породу» всех орков мира. Теперь внешность — случайный ролл, а общим
// остаётся РОВНО ОДНО: строка видовой анатомии, которая дословно копируется в
// raceTraits каждого персонажа этой расы.
//
// Генерируется ОДИН РАЗ на (игра, раса), хранится в
// server/data/race-dossiers/<gameNid>.json (race-dossier-store.ts).
//
// В промпт попадает через поле raceTraits досье (блок "species …"), поэтому
// сборщику промпта кэш расы больше не нужен — promptHash стабилен.
// ============================================================================
export const RaceDossierSchema = z.object({
  race: z.string().describe("Canonical short species name, 1-3 words"),
  anatomy: z.string().describe(
    "ONE dense line, max ~28 words, comma-separated: SPECIES-level anatomy shared by EVERY member of this race in this world — skull shape, jaw, brow, ears, nose, teeth/tusks, neck and shoulder mass, typical size, plus the species' own hide/skin base tone and texture. NO individual scars, NO hairstyle, NO clothing, NO colors palette, NO personality, NO clan names",
  ),
});

export type RaceDossier = z.infer<typeof RaceDossierSchema>;

export const RACE_DOSSIER_FIELDS = ["race", "anatomy"] as const;

/** Запись кэша: EN-канон + display-only перевод. */
export interface RaceDossierEntry {
  /** Каноническое имя расы, как его вернула модель. */
  race: string;
  /** Нормализованный ключ (slug) — по нему кэш ищется. */
  key: string;
  dossier: RaceDossier;
  translated?: Partial<RaceDossier>;
  lang?: string;
  updatedAt: number;
}