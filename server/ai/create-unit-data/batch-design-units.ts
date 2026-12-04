import { CharacterIdea } from "@/ai/types/character-idea.ts";
import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import {
  FE8Class,
  FE8ClassSchema,
  FE8ClassDescriptionMap,
  PromotedFE8Classes,
  UnpromotedFE8Classes,
} from "@/types/fe8-class.ts";
import { isClassValidForGender } from "@/types/gender-locked-classes.ts";
import { StatBoon, StatKey, statBoonSchema } from "@/ai/types/stat-boons.ts";
import { z } from "zod";

export interface CharacterDesignRequest {
  characterIdea: CharacterIdea;
  isPromoted: boolean;
  level: number;
}

export interface CharacterDesignResult {
  class: FE8Class;
  boons: StatBoon;
}

const designSchema = z.object({
  designs: z.record(
    z.string(),
    z.object({
      class: FE8ClassSchema,
      boons: statBoonSchema,
    })
  ),
});

function boost(stat: StatKey, value: number): { stat: StatKey; value: number } {
  return { stat, value };
}

export function makeFallbackStatBoon(fe8Class: FE8Class): StatBoon {
  const healerClasses: FE8Class[] = [
    "Cleric",
    "Troubadour",
    "Valkyrie",
    "Bishop",
  ];

  const lightClasses: FE8Class[] = ["Monk"];

  const animaClasses: FE8Class[] = ["Mage", "Sage", "Mage Knight"];

  const darkClasses: FE8Class[] = [
    "Shaman",
    "Necromancer",
    "Mogall",
    "Arch Mogall",
  ];

  const thiefClasses: FE8Class[] = ["Thief", "Rogue", "Assassin"];

  const bowClasses: FE8Class[] = [
    "Archer",
    "Sniper",
    "Ranger",
    "Bow Wight",
    "Bow Bonewalker",
  ];

  const swordClasses: FE8Class[] = [
    "Myrmidon",
    "Mercenary",
    "Swordmaster",
    "Hero",
    "Sword Wight",
    "Sword Bonewalker",
  ];

  const axeClasses: FE8Class[] = [
    "Journeyman",
    "Fighter",
    "Pirate",
    "Brigand",
    "Warrior",
    "Berserker",
  ];

  const armoredClasses: FE8Class[] = [
    "Knight",
    "General",
    "Wyvern Rider",
    "Wyvern Lord",
    "Wyvern Knight",
    "Revenant",
    "Entombed",
  ];

  if (healerClasses.includes(fe8Class)) {
    return {
      baseStatBoosts: [boost("RES", 2), boost("LCK", 1)],
      growthRateBoosts: [boost("RES", 10), boost("LCK", 10)],
      reasoning: `Fallback healer-oriented boosts for ${fe8Class}.`,
    };
  }

  if (lightClasses.includes(fe8Class)) {
    return {
      baseStatBoosts: [boost("MAG", 2), boost("RES", 1)],
      growthRateBoosts: [boost("MAG", 10), boost("RES", 8)],
      reasoning: `Fallback light-magic boosts for ${fe8Class}.`,
    };
  }

  if (animaClasses.includes(fe8Class)) {
    return {
      baseStatBoosts: [boost("MAG", 2), boost("SPD", 1)],
      growthRateBoosts: [boost("MAG", 12), boost("SPD", 8)],
      reasoning: `Fallback anima-magic boosts for ${fe8Class}.`,
    };
  }

  if (darkClasses.includes(fe8Class)) {
    return {
      baseStatBoosts: [boost("MAG", 2), boost("RES", 1)],
      growthRateBoosts: [boost("MAG", 12), boost("RES", 10)],
      reasoning: `Fallback dark-magic boosts for ${fe8Class}.`,
    };
  }

  if (thiefClasses.includes(fe8Class)) {
    return {
      baseStatBoosts: [boost("SPD", 2), boost("LCK", 1)],
      growthRateBoosts: [boost("SPD", 12), boost("LCK", 12)],
      reasoning: `Fallback thief-oriented boosts for ${fe8Class}.`,
    };
  }

  if (bowClasses.includes(fe8Class)) {
    return {
      baseStatBoosts: [boost("SKL", 2), boost("SPD", 1)],
      growthRateBoosts: [boost("SKL", 12), boost("SPD", 10)],
      reasoning: `Fallback bow-oriented boosts for ${fe8Class}.`,
    };
  }

  if (swordClasses.includes(fe8Class)) {
    return {
      baseStatBoosts: [boost("SKL", 2), boost("SPD", 1)],
      growthRateBoosts: [boost("SKL", 12), boost("SPD", 10)],
      reasoning: `Fallback sword-oriented boosts for ${fe8Class}.`,
    };
  }

  if (axeClasses.includes(fe8Class)) {
    return {
      baseStatBoosts: [boost("STR", 2), boost("HP", 1)],
      growthRateBoosts: [boost("STR", 12), boost("HP", 10)],
      reasoning: `Fallback axe-oriented boosts for ${fe8Class}.`,
    };
  }

  if (armoredClasses.includes(fe8Class)) {
    return {
      baseStatBoosts: [boost("HP", 2), boost("DEF", 1)],
      growthRateBoosts: [boost("HP", 12), boost("DEF", 10)],
      reasoning: `Fallback armored boosts for ${fe8Class}.`,
    };
  }

  return {
    baseStatBoosts: [boost("STR", 2), boost("DEF", 1)],
    growthRateBoosts: [boost("STR", 10), boost("DEF", 8)],
    reasoning: `Fallback general combat boosts for ${fe8Class}.`,
  };
}

export default async function batchDesignUnits(
  requests: CharacterDesignRequest[]
): Promise<Map<string, CharacterDesignResult>> {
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

    const genderValidClasses = promotionFilteredClasses.filter((cls) =>
      isClassValidForGender(cls, req.characterIdea.gender)
    );

    let validClasses = genderValidClasses;

    if (req.characterIdea.firstSeenAs === "boss") {
      const withoutCleric = genderValidClasses.filter((cls) => cls !== "Cleric");
      if (withoutCleric.length > 0) {
        validClasses = withoutCleric;
      }
    }

    if (validClasses.length === 0) {
      validClasses = genderValidClasses.length > 0
        ? genderValidClasses
        : ["Cavalier"];
    }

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

  const systemMessage = `You are a Fire Emblem fangame character designer.

You will receive an array of character requests. For EACH character, do two things in one response:
1. Pick the best class from that character's validClasses list.
2. Choose stat boons that fit the character concept and chosen class.

Return a JSON object with a "designs" property.
"designs" must be a record mapping character firstName to their design.

Each design must have:
- "class": exactly one class name from that character's validClasses list.
- "boons": a StatBoon object.

StatBoon shape:
{
  "baseStatBoosts": [
    { "stat": "HP", "value": 2 }
  ],
  "growthRateBoosts": [
    { "stat": "SPD", "value": 10 }
  ],
  "reasoning": "Short reason"
}

Allowed stats:
HP, STR, MAG, SKL, SPD, LCK, DEF, RES, CON, MOV.

For base stat boosts:
- HP: +1 to +4
- STR/MAG/SKL/SPD: +1 to +3
- LCK: +1 to +5
- DEF/RES: +1 to +3
- CON: +1 to +2
- MOV: +1 only very rarely

For growth rate boosts, values are percentage points:
- HP: +5 to +20
- STR/MAG/SKL/SPD: +5 to +15
- LCK: +5 to +20
- DEF/RES: +5 to +15

Select 1-3 base stat boosts and 1-3 growth rate boosts.

Bosses must be able to attack. Do not choose Cleric for bosses.

Do not add commentary. Use ONLY class names from each character's provided validClasses list.`;

  const prompt = JSON.stringify({
    characters: characterData,
  });

  const { designs } = await generateStructuredData({
    fnName: "batchDesignCharacterUnits",
    schema: designSchema,
    systemMessage,
    prompt,
    temperature: 0.3,
    model: "fast",
  });

  const result = new Map<string, CharacterDesignResult>();

  for (const req of requests) {
    const name = req.characterIdea.firstName;
    const data = characterData[name];
    const validClasses = data.validClasses;
    const design = designs[name];

    // Determine Class
    let klass: FE8Class;
    if (!design?.class || !validClasses.includes(design.class)) {
      klass = validClasses[0] ?? "Cavalier";
    } else {
      klass = design.class;
    }

    // Boss override logic
    if (req.characterIdea.firstSeenAs === "boss" && klass === "Cleric") {
      if (validClasses.includes("Monk")) {
        klass = "Monk";
      } else if (validClasses.includes("Bishop")) {
        klass = "Bishop";
      } else {
        klass = validClasses[0] ?? "Monk";
      }
    }

    // Determine Boons
    let boons: StatBoon;
    if (!design?.boons) {
      boons = makeFallbackStatBoon(klass);
    } else {
      boons = design.boons;
    }

    result.set(name, {
      class: klass,
      boons,
    });
  }

  return result;
}