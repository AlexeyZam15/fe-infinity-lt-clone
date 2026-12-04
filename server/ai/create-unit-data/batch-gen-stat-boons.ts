import { FE8Class } from "@/types/fe8-class.ts";
import { StatBoon, statBoonSchema } from "@/ai/types/stat-boons.ts";
import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";
import { z } from "zod";

export interface StatBoonRequest {
  character: CharacterIdea;
  fe8Class: FE8Class;
}

const resultSchema = z.object({
  boons: z.record(z.string(), statBoonSchema),
});

export default async function batchGenStatBoons(
  requests: StatBoonRequest[]
): Promise<Map<string, StatBoon>> {
  const charactersForPrompt = requests.map((r) => ({
    name: r.character.firstName,
    fullName: r.character.fullName,
    gender: r.character.gender,
    age: r.character.age,
    personality: r.character.personality,
    backstory: r.character.backstory,
    physicalDescription: r.character.physicalDescription,
    class: r.fe8Class,
  }));

  const systemMessage = `You are a Fire Emblem character designer specializing in stat allocation.

You will receive an array of characters with their concepts and classes. For EACH character, determine which stats should be emphasized.

Select 1-3 stats to boost for base stats and 1-3 stats to boost for growth rates, along with specific values for each boost.

Fire Emblem stats are:
- HP: Hit Points, character's health
- STR: Strength, affects physical attack power
- MAG: Magic, affects magical attack power
- SKL: Skill, affects hit rate and critical chance
- SPD: Speed, affects ability to double attack and avoid attacks
- LCK: Luck, affects various combat calculations
- DEF: Defense, reduces physical damage
- RES: Resistance, reduces magical damage
- CON: Constitution, affects ability to wield heavy weapons
- MOV: Movement, affects how far a unit can move

For base stat boosts, use these guidelines:
- HP: +1 to +4 points
- STR/MAG/SKL/SPD: +1 to +3 points
- LCK: +1 to +5 points
- DEF/RES: +1 to +3 points
- CON: +1 to +2 points
- MOV: +1 point (very rarely boosted)

For growth rate boosts, use these guidelines (values represent percentage points):
- HP: +5% to +20%
- STR/MAG/SKL/SPD: +5% to +15%
- LCK: +5% to +20%
- DEF/RES: +5% to +15%

Return a JSON object with a "boons" property that is a record mapping character name to their StatBoon object.
Example: { "boons": { "Alice": { ...statBoon }, "Bob": { ...statBoon } } }`;

  const prompt = JSON.stringify({
    characters: charactersForPrompt,
  });

  const { boons } = await generateStructuredData<Record<string, StatBoon> extends infer T ? { boons: Record<string, StatBoon> } : never>({
    fnName: "batchGenCharacterStatBoons",
    systemMessage,
    prompt,
    schema: resultSchema,
    model: "nano",
  });

  return new Map(Object.entries(boons));
}