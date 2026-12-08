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
  narrativeOverview,
  targetLanguage,
}: {
  worldSummary: WorldSummary;
  tone: string;
  narrativeOverview?: string;
  targetLanguage?: string;
}): Promise<InitialGameIdea> {
  const shouldTranslate = targetLanguage &&
    typeof targetLanguage === "string" &&
    targetLanguage.trim() !== "" &&
    targetLanguage !== "none" &&
    targetLanguage !== "en";

  let generatorSystemMessage = `You are a Tactical RPG Story Generator (generator).
Generate the initial story setup for a tactical RPG game. The game follows a traditional tactical RPG structure with chapters, battles, and party progression.

We want an initialGameIdea with:
- between 4-7 new playable characters (inclusive)
- short backstory
- 1+ potential plot directions

You can use ANY setting, universe, or theme - fantasy, sci-fi, historical, modern, post-apocalyptic, Warhammer 40k, Star Wars, or any other creative setting. Be creative and match the tone specified.

${narrativeOverview ? `
═══════════════════════════════════════════════════════════════
USER NARRATIVE OVERVIEW (PRIMARY BLUEPRINT):
═══════════════════════════════════════════════════════════════
${narrativeOverview}
═══════════════════════════════════════════════════════════════

The user has provided a detailed narrative overview for the game. Use it as the PRIMARY BLUEPRINT for the initial story setup:
- The backstory MUST align with and set up the user's described narrative arc
- The character ideas MUST fit the user's setting, tone, and themes
- If the user described specific factions, conflicts, or themes, reflect them in the character roles and plot directions
- Preserve the user's creative vision — do not replace their concept with a generic one
` : ''}

For each character's "firstSeenAs" field, you MUST use ONLY one of these exact values:
- "ally" - starts as a blue unit (playable character in player's party)
- "allied NPC" - starts as a green unit (non-playable but fighting alongside player)
- "enemy non-boss" - starts as a red unit (enemy but not boss)
- "boss" - the chapter's enemy boss
- "non-playable character" - for characters not involved in battle

Do NOT use class names like "Brigand" or "Sword User" for the firstSeenAs field.`;

  if (shouldTranslate) {
    generatorSystemMessage += `

TRANSLATION (same request, separate fields — display-only):
Also return these fields translated to ${targetLanguage}:
- backstory_translated: a FULL translation of "backstory"
- plotDirections_translated: an array translating "plotDirections" — SAME number of items, SAME order, index-by-index correspondence
- additionalNotes_translated: a FULL translation of "additionalNotes" (omit this field if additionalNotes is absent)

CRITICAL:
- The English fields (backstory, plotDirections, additionalNotes) MUST remain in English — they are canonical.
- Translations are display-only copies: same meaning, style and level of detail. They should feel natural in ${targetLanguage}, not like a literal word-for-word translation. Do NOT shorten them.
- Do NOT translate characterIdeas — leave them in English.`;
  }

  generatorSystemMessage += `

Return only JSON.`;

  const userPrompt = `World Summary: ${JSON.stringify(worldSummary, null, 2)}
Tone: ${tone}
${narrativeOverview ? `\nUser Narrative Overview (build the initial game idea around this):\n${narrativeOverview}\n` : ''}`;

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