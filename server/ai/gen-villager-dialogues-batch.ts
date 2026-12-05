import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import generateStructuredData from "./lib/generate-structured-data.ts";
import { z } from "zod";
import genVillagerDialogue from "./gen-villager-dialogue.ts";

const villagerDialogueSchema = z.object({
  villagerIndex: z
    .number()
    .describe("The index of the villager this dialogue is for (0-based)"),
  dialogue: z
    .string()
    .describe("The villager's dialogue that will be spoken to the player"),
});

const batchVillagerDialogueSchema = z.object({
  dialogues: z.array(villagerDialogueSchema),
});

export default async function genVillagerDialoguesBatch({
  chapterIdea,
  items,
}: {
  chapterIdea: ChapterIdea;
  items: string[];
}): Promise<string[]> {
  // Если только один item, используем обычную функцию для надежности
  if (items.length === 1) {
    const singleDialogue = await genVillagerDialogue({
      chapterIdea,
      item: items[0],
    });
    return [singleDialogue];
  }

  const systemMessage = `You are a Fire Emblem villager dialogue writer.

Create brief, context-appropriate dialogues for multiple villagers in a Fire Emblem game to say when the player visits their houses.

Each dialogue should:
1. Be relevant to the current chapter's events or themes
2. Provide a small hint or bit of lore about the current situation
3. Feel authentic to the Fire Emblem series
4. Be brief (1-3 lines maximum)
5. End with mentioning they're giving the player the specified item
6. Be written in a natural, conversational tone
7. Be UNIQUE and different for each villager - vary the tone, personality, and content

WRITING STYLE - AVOIDING CLICHÉS:
- Avoid overused mystery phrases like "The X holds more than just Y..." or "There's more to this than meets the eye"
- Instead, try these more creative approaches for building tension and mystery

Consider the context of each villager's location, the events happening around them, and what would make sense for them to know or care about.`;

  const itemList = items
    .map((item, index) => `Villager ${index}: ${item}`)
    .join("\n");

  try {
    const { dialogues } = await generateStructuredData({
      fnName: "genVillagerDialoguesBatch",
      schema: batchVillagerDialogueSchema,
      systemMessage,
      prompt: `Chapter information: ${JSON.stringify(chapterIdea)}

Items to be given (one per villager):
${itemList}

Please generate exactly ${items.length} unique dialogues, one for each villager.`,
      temperature: 1,
      model: "fast",
    });

    // Убеждаемся, что у нас есть диалог для каждого villager
    const dialogueMap = new Map<number, string>();
    for (const d of dialogues) {
      dialogueMap.set(d.villagerIndex, d.dialogue);
    }

    // Если для какого-то индекса нет диалога — fallback
    const results: string[] = [];
    for (let i = 0; i < items.length; i++) {
      if (dialogueMap.has(i)) {
        results.push(dialogueMap.get(i)!);
      } else {
        // Fallback — генерируем индивидуально
        console.warn(`Missing dialogue for villager ${i}, falling back to individual generation`);
        const fallback = await genVillagerDialogue({
          chapterIdea,
          item: items[i],
        });
        results.push(fallback);
      }
    }

    return results;
  } catch (error) {
    // Если batch упал — fallback на последовательную генерацию
    console.error("Batch villager dialogue generation failed, falling back to sequential:", error);
    const fallbackResults: string[] = [];
    for (const item of items) {
      const dialogue = await genVillagerDialogue({ chapterIdea, item });
      fallbackResults.push(dialogue);
    }
    return fallbackResults;
  }
}