import { z } from "zod";

export const worldSummarySchema = z.object({
  worldName: z.string(),
  description: z.string(),
  worldName_translated: z.string().optional(),
  description_translated: z.string().optional(),
});

export type WorldSummary = z.infer<typeof worldSummarySchema>;