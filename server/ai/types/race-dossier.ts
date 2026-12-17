import { z } from "zod";

// ============================================================================
// 🆕 RACE DOSSIER — видовой визуальный канон РАСЫ в конкретном мире.
//
// Генерируется ОДИН РАЗ на (игра, раса) и переиспользуется всеми персонажами
// этой расы: одинаковые орки выглядят одной породой, а не случайными мутантами.
// Хранится в server/data/race-dossiers/<gameNid>.json (race-dossier-store.ts).
//
// В промпт попадает блоком RACE: перед SKIN/HAIR/WEAR — индивидуальные поля
// персонажа всегда перекрывают видовые дефолты (это явно сказано в промпте).
// ============================================================================
export const RaceDossierSchema = z.object({
  race: z.string().describe("Canonical short species name, 1-3 words"),
  summary: z.string().describe(
    "ONE sentence, max ~26 words: what this species is in THIS world and its unmistakable silhouette",
  ),
  anatomy: z.string().describe(
    "Max ~30 words, comma-separated: skull shape, jaw, brow, ears, nose, teeth/tusks, neck and shoulder mass, typical size",
  ),
  skin: z.string().describe(
    "Max ~26 words: species-typical skin tones, saturation, value range, texture (scales, fungus, hide, pores)",
  ),
  hair: z.string().describe("Max ~20 words: species-typical hair/bristles/mane, or 'hairless'"),
  eyes: z.string().describe("Max ~16 words: species-typical iris colors and eye set"),
  marks: z.string().describe(
    "Max ~26 words: species-specific markings, growths, parasites, warpaint traditions — as patches and clusters",
  ),
  palette: z.string().describe(
    'Exactly 6 entries "#RRGGBB name", comma-separated: the species color range including one near-black outline tone. All darker/more saturated than #80A080',
  ),
  renderNotes: z.string().describe(
    "Max ~24 words: what MUST stay readable in a tight 96x80 pixel bust for this species to be recognized",
  ),
});

export type RaceDossier = z.infer<typeof RaceDossierSchema>;

export const RACE_DOSSIER_FIELDS = [
  "race",
  "summary",
  "anatomy",
  "skin",
  "hair",
  "eyes",
  "marks",
  "palette",
  "renderNotes",
] as const;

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