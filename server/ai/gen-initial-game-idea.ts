import { genAndCheck } from "@/ai/lib/generator-checker.ts";
import {
  InitialGameIdea,
  initialGameIdeaSchema,
} from "@/ai/types/initial-game-idea.ts";
import { WorldSummary } from "@/ai/types/world-summary.ts";
import { testTone, testWorldSummary } from "./test-data/prologueTestData.ts";
import generateStructuredData from "./lib/generate-structured-data.ts";

export default function genInitialGameIdea({
  worldSummary,
  tone,
}: {
  worldSummary: WorldSummary;
  tone: string;
}): Promise<InitialGameIdea> {
  const generatorSystemMessage = `You are a Tactical RPG Story Generator (generator).
Generate the initial story setup for a tactical RPG game. The game follows a traditional tactical RPG structure with chapters, battles, and party progression.

We want an initialGameIdea with:
- between 4-7 new playable characters (inclusive)
- short backstory
- 1+ potential plot directions

You can use ANY setting, universe, or theme - fantasy, sci-fi, historical, modern, post-apocalyptic, Warhammer 40k, Star Wars, or any other creative setting. Be creative and match the tone specified.

For each character's "firstSeenAs" field, you MUST use ONLY one of these exact values:
- "ally" - starts as a blue unit (playable character in player's party)
- "allied NPC" - starts as a green unit (non-playable but fighting alongside player)
- "enemy non-boss" - starts as a red unit (enemy but not boss)
- "boss" - the chapter's enemy boss
- "non-playable character" - for characters not involved in battle

Do NOT use class names like "Brigand" or "Sword User" for the firstSeenAs field.

Return only JSON.`;

  const userPrompt = `World Summary: ${JSON.stringify(worldSummary, null, 2)}
Tone: ${tone}
`;

  return generateStructuredData<InitialGameIdea>({
    fnName: 'genInitialGameIdea',
    schema: initialGameIdeaSchema,
    systemMessage: generatorSystemMessage,
    prompt: userPrompt,
    model: "strong",
  })
}

if (import.meta.main) {
  genInitialGameIdea({
    worldSummary: testWorldSummary,
    tone: testTone,
  })
    .then((idea) =>
      console.log("Initial Game Idea:", JSON.stringify(idea, null, 2))
    )
    .catch(console.error);
}