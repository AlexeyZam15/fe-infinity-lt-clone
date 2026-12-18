import { z } from "zod";

// ============================================================================
// RACE DOSSIER = ТОЛЬКО ОБЩАЯ АНАТОМИЯ ВИДА (волна 13) + ШТАМП ВСЕЛЕННОЙ (15).
//
// Общим остаётся РОВНО ОДНО: строка видовой анатомии, которая дословно
// копируется в raceTraits каждого персонажа этой расы.
//
// 🆕 Волна 15: запись несёт штамп вселенной и ревизию канона. Без этого
// pre-universe кэш (грот = орк с обрезанным ростом) отдавался вечно: вселенная
// игры уже 40k, а анатомия оставалась generic fantasy. Legacy-записи без
// штампа считаются устаревшими и перегенерируются автоматически.
//
// Генерируется ОДИН РАЗ на (игра, раса, вселенная), хранится в
// server/data/race-dossiers/<gameNid>.json (race-dossier-store.ts).
// В промпт попадает через поле raceTraits досье → сборщику кэш не нужен.
// ============================================================================

/** 🆕 Ревизия правил/промпта видовой анатомии. Ниже = запись устарела. */
export const RACE_CANON_REV = 2;

export const RaceDossierSchema = z.object({
  race: z.string().describe("Canonical short species name, 1-3 words"),
  anatomy: z.string().describe(
    "ONE dense line, max ~30 words / 240 characters, comma-separated: SPECIES-level anatomy shared by EVERY member of this race in THIS universe — skull shape, jaw, brow, ears, nose, teeth/tusks, neck and shoulder mass, typical size, plus the species' own hide/skin base tone and texture. NO individual scars, NO hairstyle, NO clothing, NO colors palette, NO personality, NO clan names. Never borrow the anatomy of a different species of the same franchise",
  ),
});

export type RaceDossier = z.infer<typeof RaceDossierSchema>;

export const RACE_DOSSIER_FIELDS = ["race", "anatomy"] as const;

/** Запись кэша: EN-канон + display-only перевод + штамп вселенной. */
export interface RaceDossierEntry {
  /** Каноническое имя расы, как его вернула модель. */
  race: string;
  /** Нормализованный ключ (slug) — по нему кэш ищется. */
  key: string;
  dossier: RaceDossier;
  translated?: Partial<RaceDossier>;
  lang?: string;
  updatedAt: number;
  /**
   * 🆕 Штамп вселенной: label канона («Warhammer 40,000»), null = франшиза не
   * определена. `undefined` = legacy-запись до волны 15 → НЕ доверяем.
   */
  universe?: string | null;
  /** 🆕 Ревизия канона (RACE_CANON_REV на момент записи). */
  canonRev?: number;
}