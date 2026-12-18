import { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import { UnitData } from "@/types/character/unit-data.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";
import { AppearanceDossier } from "@/ai/types/appearance-dossier.ts";

export type Character = {
  characterIdea: CharacterIdea;
  unitData: UnitData;
  portraitMetadata: PortraitMetadata;
  // 🆕 Глава, в которой персонаж впервые появился. Пишется mergeCharacters
  // (create-next-chapter) и лежит в БД; клиентский тип его всегда имел.
  introducedInChapter?: number;
  // Display-only перевод лора (канон characterIdea остаётся английским).
  characterIdea_translated?: Partial<CharacterIdea>;
  characterIdea_translated_lang?: string;
  // AI-досье внешности (канон EN) + display-only перевод.
  appearanceDossier?: AppearanceDossier;
  appearanceDossier_translated?: Partial<AppearanceDossier>;
  appearanceDossier_lang?: string;
};