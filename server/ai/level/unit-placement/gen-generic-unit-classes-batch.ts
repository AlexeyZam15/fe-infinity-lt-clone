import { FE8Class, FE8ClassSchema } from "@/types/fe8-class.ts";
import { EnemyAIGroup, EnemyAIGroupSchema } from "@/ai/types/enemy-ai-group.ts";
import generateStructuredData from "../../lib/generate-structured-data.ts";
import { z } from "zod";
import { availableClasses } from "./shared-prompts/available-classes.ts";
import { getAllClassOptions } from "./get-all-class-options.ts";

interface UnitInput {
  id: string;
  description: string;
  forceUnpromoted?: boolean;
}

interface UnitResult {
  id: string;
  class: FE8Class;
  aiGroup: EnemyAIGroup;
}

/**
 * Batch version: assign classes and AI groups to multiple units in ONE LLM call.
 * Replaces N separate calls to genGenericUnitClassAndAi.
 */
export default async function genGenericUnitClassesBatch(
  units: UnitInput[]
): Promise<UnitResult[]> {
  if (units.length === 0) return [];

  const allClassOptions = getAllClassOptions();

  // Проверяем, требуют ли ВСЕ юниты unpromoted классы
  const allForceUnpromoted = units.every((u) => u.forceUnpromoted === true);
  const onlyUnpromotedClasses = allClassOptions.filter(
    (option) => option.promotionLevel === "unpromoted"
  );

  const systemMessage = `
You are an advanced Fire Emblem Tactician. Your task is to determine the most appropriate unit class and AI behavior group for EACH unit in the provided array.

Choose the most fitting Fire Emblem class from the established FE8 class system, and assign an appropriate AI behavior pattern from the available options.

Only the following classes may be assigned the "PursueVillage" AI group to raid villages: Brigand, Pirate, Berserker, and Warrior. Do not assign "PursueVillage" to any other class.

IMPORTANT:
- Return exactly one result per input unit
- The "id" field MUST match the input id exactly
- Consider the tactical role and description when choosing classes

Available classes: ${availableClasses(
    allForceUnpromoted ? onlyUnpromotedClasses : allClassOptions
  )}
  `.trim();

  const schema = z.object({
    assignments: z.array(
      z.object({
        id: z.string().describe("Must match the input unit id"),
        class: FE8ClassSchema,
        aiGroup: EnemyAIGroupSchema,
      })
    ),
  });

  const userPrompt = units
    .map((u, i) => `${i + 1}. [id: "${u.id}"] ${u.description}`)
    .join("\n");

  const result = await generateStructuredData({
    fnName: "genUnitClassesBatch",
    systemMessage,
    prompt: `Assign classes and AI groups to these ${units.length} units:\n\n${userPrompt}`,
    schema,
    temperature: 0.3,
    model: "nano",
    logResults: false,
  });

  // Применяем те же правила постобработки, что были в genGenericUnitClassAndAi
  return result.assignments.map((assignment) => {
    let aiGroup = assignment.aiGroup;

    // Thief-type units → Thief или SimpleThief
    if (["Thief", "Rogue", "Assassin"].includes(assignment.class)) {
      aiGroup = Math.random() < 0.5 ? "Thief" : "SimpleThief";
    }

    // Staff-using units → Heal
    if (
      ["Cleric", "Bishop", "Troubadour", "Valkyrie"].includes(assignment.class)
    ) {
      aiGroup = "Heal";
    }

    // Неправильно назначенный PursueVillage
    if (
      !["Brigand", "Pirate", "Berserker", "Warrior"].includes(assignment.class) &&
      aiGroup === "PursueVillage"
    ) {
      aiGroup = "Defend";
    }

    if (aiGroup === "None") {
      aiGroup = "Defend";
    }

    return {
      id: assignment.id,
      class: assignment.class,
      aiGroup,
    };
  });
}

// Test
if (import.meta.main) {
  const testUnits = [
    { id: "1", description: "A swift swordsman who aggressively pursues enemies" },
    { id: "2", description: "A heavily armored knight guarding the entrance" },
    { id: "3", description: "A crafty thief looking for valuables" },
    { id: "4", description: "A cleric supporting allied troops" },
    { id: "5", description: "A powerful berserker who raids settlements" },
  ];

  console.log("Testing batch generation...");
  genGenericUnitClassesBatch(testUnits).then((results) => {
    console.log("Results:");
    results.forEach((r) => {
      console.log(`  ID ${r.id}: Class = ${r.class}, AI = ${r.aiGroup}`);
    });
  });
}