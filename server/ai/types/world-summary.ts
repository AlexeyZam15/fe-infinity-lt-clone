import { z } from "zod";

// ============================================================================
// 🆕 universe — КАНОН ФРАНШИЗЫ/СЕТТИНГА (строка-имя, напр. "Warhammer 40,000").
// Живёт внутри worldSummary, поэтому персистится вместе с ним (JSON-блоб) и
// автоматически доезжает до всех генераторов, получающих worldSummary целиком.
// Для строковых консьюмеров (раса/внешность) пробрасывается отдельным параметром,
// а при его отсутствии выводится детерминированно (inferUniverse).
// ============================================================================
export const worldSummarySchema = z.object({
  worldName: z.string(),
  description: z.string(),
  universe: z.string().optional(),
  worldName_translated: z.string().optional(),
  description_translated: z.string().optional(),
});

export type WorldSummary = z.infer<typeof worldSummarySchema>;