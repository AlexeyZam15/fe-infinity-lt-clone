import { CharacterIdea } from "@/ai/types/character-idea.ts";
import generateStructuredData from "../lib/generate-structured-data.ts";
import {
  FE8Class,
  FE8ClassSchema,
  FE8ClassDescriptionMap,
  PromotedFE8Classes,
  UnpromotedFE8Classes,
} from "@/types/fe8-class.ts";
import { isClassValidForGender } from "@/types/gender-locked-classes.ts";
import { z } from "zod";

export interface CharacterClassRequest {
  characterIdea: CharacterIdea;
  isPromoted: boolean;
  level: number;
}

const resultSchema = z.object({
  classes: z.record(z.string(), FE8ClassSchema),
});

export default async function batchDecideClasses(
  requests: CharacterClassRequest[]
): Promise<Map<string, FE8Class>> {
  // Build per-character valid class lists
  const characterData: Record<
    string,
    {
      characterIdea: CharacterIdea;
      isPromoted: boolean;
      level: number;
      validClasses: FE8Class[];
      classDescriptions: Record<FE8Class, string>;
    }
  > = {};

  for (const req of requests) {
    const promotionFilteredClasses = req.isPromoted
      ? PromotedFE8Classes
      : UnpromotedFE8Classes;
    const validClasses = promotionFilteredClasses.filter((cls) =>
      isClassValidForGender(cls, req.characterIdea.gender)
    );
    const classDescriptions = validClasses.reduce((acc, cls) => {
      acc[cls] = FE8ClassDescriptionMap[cls];
      return acc;
    }, {} as Record<FE8Class, string>);

    characterData[req.characterIdea.firstName] = {
      characterIdea: req.characterIdea,
      isPromoted: req.isPromoted,
      level: req.level,
      validClasses,
      classDescriptions,
    };
  }

  const systemMessage = `You are a Fire Emblem fangame class decider.
You will receive an array of character requests. For EACH character, pick the best class from that character's valid class options.

Return a JSON object with a "classes" property that is a record mapping character firstName to their chosen class name.
Example: { "classes": { "Alice": "Cavalier", "Bob": "Mage" } }

Do not add commentary. Use ONLY class names from each character's provided validClasses list.`;

  const prompt = JSON.stringify({
    characters: characterData,
  });

  const { classes } = await generateStructuredData({
    fnName: "batchDecideCharacterClasses",
    schema: resultSchema,
    systemMessage,
    prompt,
    temperature: 0.3,
    model: "fast",
  });

  const result = new Map<string, FE8Class>();
  for (const [name, chosenClass] of Object.entries(classes)) {
    const req = characterData[name];
    // Bosses should be able to attack - Cleric boss => Monk
    const finalClass =
      req && req.characterIdea.firstSeenAs === "boss" && chosenClass === "Cleric"
        ? "Monk"
        : chosenClass;
    result.set(name, finalClass);
  }

  return result;
}