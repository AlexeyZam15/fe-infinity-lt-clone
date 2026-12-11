import { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import { UnitData } from "@/types/character/unit-data.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";
import { AppearanceDossier } from "@/ai/types/appearance-dossier.ts";

export type Character = {
  characterIdea: CharacterIdea;
  unitData: UnitData;
  portraitMetadata: PortraitMetadata;
  // 🆕 Display-only перевод лора (канон characterIdea остаётся английским).
  characterIdea_translated?: Partial<CharacterIdea>;
  // 🆕 Язык, на котором сделан characterIdea_translated.
  characterIdea_translated_lang?: string;
  // 🆕 Подробное AI-досье внешности для генерации портрета (канон EN).
  appearanceDossier?: AppearanceDossier;
  appearanceDossier_translated?: Partial<AppearanceDossier>;
  appearanceDossier_lang?: string;
};