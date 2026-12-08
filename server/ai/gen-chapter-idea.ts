import { genAndCheck } from "@/ai/lib/generator-checker.ts";
import {
  testPrologueChapter,
  testTone,
  testWorldSummary,
} from "@/ai/test-data/prologueTestData.ts";
import {
  ChapterIdea,
  ChapterIdeaSchema,
  ChapterDisplayTranslationSchema,
  EndOfChapterChoiceSchema,
} from "@/ai/types/chapter-idea.ts";
import { InitialGameIdea } from "@/ai/types/initial-game-idea.ts";
import { WorldSummary } from "@/ai/types/world-summary.ts";
import { validateCharacterMentions } from "@/ai/validators/validate-character-mentions.ts";
import { validateDistinctNewCharacters } from "@/ai/validators/validate-distinct-new-characters.ts";
import { validateNoReintroducedCharacters } from "@/ai/validators/validate-no-reintroduced-characters.ts";
import { validatePlayerInIntro } from "@/ai/validators/validate-player-in-intro.ts";
import { DeadCharacterRecord } from "@/types/dead-character-record.ts";
import replaceBadCharacters from "@/lib/formatting/replace-bad-characters.ts";
import generateStructuredData from "./lib/generate-structured-data.ts";

export default async function genChapterIdea({
  worldSummary,
  chapterNumber,
  tone,
  initialGameIdea,
  previousChapterIdeas = [],
  allDeadCharacters = [],
  newlyDeadThisChapter = [],
  choiceQuestion,
  playerChoice,
  chapterPrompt,
  targetLanguage,
  feedback,
  nonlinear = false,
}: {
  worldSummary: WorldSummary;
  chapterNumber: number;
  tone: string;
  initialGameIdea?: InitialGameIdea;
  previousChapterIdeas?: ChapterIdea[];
  allDeadCharacters?: DeadCharacterRecord[];
  newlyDeadThisChapter?: DeadCharacterRecord[];
  choiceQuestion?: string;
  playerChoice?: string;
  chapterPrompt?: string;
  targetLanguage?: string;
  feedback?: string;
  // false (по умолчанию) = линейная глава без endOfChapterChoice;
  // true = нелинейная глава с обязательным выбором в конце
  nonlinear?: boolean;
}): Promise<ChapterIdea> {
  const isPrologue = chapterNumber === 0 && initialGameIdea;
  const wantChoice = nonlinear === true;

  const shouldTranslate = !!targetLanguage &&
    typeof targetLanguage === "string" &&
    targetLanguage.trim() !== "" &&
    targetLanguage !== "none" &&
    targetLanguage !== "en";

  // Filter dead characters to separate player/ally deaths from boss deaths
  const playerDeadCharacters = allDeadCharacters.filter(char => char.role !== "boss");
  const bossDeadCharacters = allDeadCharacters.filter(char => char.role === "boss");
  const newlyDeadPlayers = newlyDeadThisChapter.filter(char => char.role !== "boss");

  // Линейность главы: либо обязательный выбор + интеграция с аутро,
  // либо явный запрет на выбор (чтобы модель не «додумывала» развилку).
  const choiceIntegrationBlock = wantChoice ? `
OUTRO AND CHOICE INTEGRATION (NON-LINEAR CHAPTER):
- The 'outro' MUST directly lead into and set up the endOfChapterChoice
- End the outro with dialogue or a situation that naturally creates the decision point reflected in endOfChapterChoice
- Make the final lines of the outro create the context for why this specific choice is being presented
- Ensure there's a clear narrative connection between the concluding events and the choice options
- endOfChapterChoice is REQUIRED: displayText plus 2-5 short options
` : `
LINEAR CHAPTER — NO END-OF-CHAPTER CHOICE:
- This chapter is LINEAR. OMIT the endOfChapterChoice field entirely (and its displayTranslation)
- Do NOT invent a decision point, dilemma, fork, or question posed to the player at the end of the chapter
- The 'outro' must conclude naturally on the story's own events: a closing scene, a character beat, or a hook toward the next chapter — but never a choice
- Do not end the outro with dialogue asking the player or the protagonist to pick between options
- If the user's concept or blueprint text contains an "End of Chapter Choice" section, IGNORE it — linearity is decided by this directive, not by the draft text
`;

  // Directives specifically about using user's chapter concept as primary blueprint
  const chapterPromptDirective = chapterPrompt ? `

═══════════════════════════════════════════════════════════════
USER CHAPTER CONCEPT (PRIMARY BLUEPRINT):
═══════════════════════════════════════════════════════════════
${chapterPrompt}
═══════════════════════════════════════════════════════════════

TREAT THIS CONCEPT AS YOUR PRIMARY BLUEPRINT. DO NOT REINVENT THE CHAPTER.

The user has already provided a clear description of what this chapter should be. Your job is to:
1. USE the user's plot, events, characters, settings, boss, conflicts, and themes DIRECTLY
2. FLESH OUT their concept into a complete ChapterIdea with all required fields (title, intro, battle, outro, boss, enemyFaction, newPlayableUnits, newNonBattleCharacters${wantChoice ? ", endOfChapterChoice" : ""})
3. PRESERVE every narrative element the user specified — do not replace, reframe, or "improve" their ideas with something completely different
4. ONLY deviate from their concept when strictly necessary:
   - Fix clear logical inconsistencies with the established world
   - Fill in details the user left unspecified (e.g., if no boss was mentioned, invent one that fits the user's concept; if no new characters, create ones that serve the user's plot)
   - Ensure compatibility with dead characters and previous chapters
   - Adjust tone/wording to match the established narrative voice

If the user describes a specific battle, it must be THE battle of this chapter.
If the user names a boss, that character must be THE boss.
If the user mentions specific new characters joining, those must be the newPlayableUnits.
If the user describes a setting, that must be the chapter's setting.

DO NOT discard the user's concept to invent your own story. Build the chapter AROUND what the user wrote, not beside it.

NEVER reference, quote, paraphrase, or acknowledge the existence of the user's concept in the generated chapter content itself. The story must appear to flow naturally from the world and characters, as if these elements were always part of the narrative plan. Do NOT write things like "as instructed", "per the request", or similar acknowledgments.

LANGUAGE REQUIREMENT: The user's concept may be written in ANY language (e.g., Russian). Read and understand it fully, but ALWAYS write ALL canonical output fields in English: character names, chapter title, faction names, intro/battle/outro text, choice text.${shouldTranslate ? ` The ${targetLanguage} version goes ONLY into the separate "displayTranslation" object in the same response — never into the canonical fields.` : ` Never emit non-English content.`}
` : '';

  // Feedback directive for re-draft
  const feedbackDirective = feedback ? `

═══════════════════════════════════════════════════════════════
USER FEEDBACK ON PREVIOUS DRAFT (APPLY THESE CHANGES):
═══════════════════════════════════════════════════════════════
${feedback}
═══════════════════════════════════════════════════════════════

The user has reviewed your previous draft and provided specific feedback. Your job is to:
1. START from the user's chapter concept (if provided) and the previous draft structure
2. APPLY the user's feedback — they know what they want changed
3. PRESERVE everything that was good about the previous draft unless the feedback explicitly says to change it
4. Address every point in the feedback clearly

Common feedback types:
- "Add more detail to X" → expand that section
- "Remove Y" → cut it entirely
- "Change Z to W" → replace as instructed
- "Focus more on character A" → give them more screen time
- "Make the boss more threatening" → intensify the boss description
- "Tone down the violence" → soften the language

Apply the feedback naturally — do not mention "per your feedback" or "as requested" in the output.
` : '';

  // Common critical requirements shared by both prologue and regular chapters
  const commonRequirements = `
CRITICAL REQUIREMENTS:
- ALL canonical output fields MUST be written in English. Input context may contain *_translated fields (display-only translations) — ignore them for content generation and use the English originals.${shouldTranslate ? ` The ONLY exception is the "displayTranslation" object, which must be written in ${targetLanguage}.` : ''}
- Must include ALL required fields: title, intro, battle, outro, boss, enemyFaction
- enemyFaction MUST be included with nid, name, desc, and icon_nid
- For each newPlayableUnit or newNonBattleCharacter:
  * Integrate their backstory meaningfully into the narrative
  * Explain clearly WHY and HOW they join the player's group
  * Create natural connections between them and existing characters
  * Show personality traits from their character description in their dialogue/actions
  * MUST mention EACH CHARACTER BY NAME explicitly in intro, battle, or outro text
  * Choose classes that round out the team compared to player units that are still alive, avoiding too many duplicate classes when possible
- CRITICAL: For each character's "firstSeenAs" field, you MUST use ONLY one of these exact values:
  * "ally" - starts as a blue unit (playable character in player's party)
  * "allied NPC" - starts as a green unit (non-playable but fighting alongside player)
  * "enemy non-boss" - starts as a red unit (enemy but not boss)
  * "boss" - the chapter's enemy boss
  * "non-playable character" - for characters not involved in battle
  * DO NOT use class names like "Brigand" or "Sword User" for the firstSeenAs field
- IMPORTANT: Characters with firstSeenAs = "ally" MUST be mentioned in the intro section
- IMPORTANT: ONLY USE newPlayableUnits and newNonBattleCharacters arrays for COMPLETELY NEW characters who have NEVER been introduced in any previous chapter
- IMPORTANT: ANY supporting character who appears in the narrative (e.g., a messenger, villager, or temporary character) MUST be added to the newNonBattleCharacters array with a complete character profile
- Must not reuse or resurrect any dead characters
- The death of characters must significantly impact the story:
  * Living player characters should reference the deaths of dead ALLY characters (${playerDeadCharacters.map(char => char.name).join(", ") || "none so far"}), highlighting the relationship between them and the deceased.
  * CRITICAL: Dead BOSS characters (${bossDeadCharacters.map(char => char.name).join(", ") || "none so far"}) should NEVER be referenced as if they were allies or part of the player's group.
  * The death of characters central to the storyline must be referenced in the story, and will likely change the direction of the next chapter.
  * Minor unit deaths should be referenced in the story, but will likely only alter the next chapter slightly.
  * When referencing dead boss characters, make sure to never refer to them as part of the player party.
- Must not reuse a previous boss from earlier chapters
- CRITICAL: The intro MUST clearly establish the context for the battle. A few examples (although there are many other possibilities):
  * If characters are being attacked, show signs of the attack or characters discussing an imminent threat
  * If characters are planning to attack, show their preparations and motivations
  * If there's a diplomatic scenario that breaks down, show the escalation of tensions
  * The connection between intro and battle must be logical and compelling - players should understand exactly why the battle is happening
  * The intro should foreshadow or directly introduce the conflict, even if the boss isn't directly introduced
${newlyDeadPlayers.length > 0 ? `- MUST introduce at least ${newlyDeadPlayers.length} new playable unit(s) to replace those lost in the previous chapter
  * If ${newlyDeadPlayers.length > 1 ? 'multiple units' : 'a unit'} died in the previous chapter, provide a mix of new player units that start as: player units, allied NPCs, and/or recruitable enemy units
  * Choose unit classes that complement the existing team composition, avoiding duplicate classes when possible to ensure a balanced party` : ''}${chapterPromptDirective}${feedbackDirective}- Must produce a new Chapter Idea that strictly matches the ChapterIdea schema
- Return only JSON without any commentary
${choiceIntegrationBlock}
	Additionally, the 'intro' and 'outro' fields must each be a single full paragraph summarizing all the events, dialogue, and interactions that happen in those scenes. Make sure new characters' introductions feel natural and their reasons for joining are compelling and tied to their backstories.
	- IMPORTANT: Any items mentioned as rewards or special weapons in the narrative must be items from the vanilla Fire Emblem: The Sacred Stones game. Do not invent fictional items as physical rewards; quest-specific or custom items can be referenced in dialogue but should not correspond to actual game items.
	- IMPORTANT: Items awarded in the narrative should be level-appropriate: use basic vanilla items in early chapters and progressively more advanced or rare vanilla items in later chapters. Assume a 30-chapter game.
	`;

  // Prologue-specific part of the system message
  const prologueSpecific = `You are a Fire Emblem Fangame Chapter Idea Generator (generator).

The user provides:
1) A World Summary
2) An Initial Game Idea
3) A tone
4) A list of all previously dead characters: ${JSON.stringify(
    playerDeadCharacters
  )}
5) Characters who died specifically in the last chapter: ${JSON.stringify(
    newlyDeadPlayers
  )}${chapterPrompt ? `
6) A USER CHAPTER CONCEPT (primary blueprint - use as the foundation of the chapter, do not reinvent)
` : ''}${feedback ? `
7) USER FEEDBACK on the previous draft (apply these changes to improve the concept)
` : ''}
We want to generate a single new chapter that logically follows them for the Prologue (chapterNumber=0).

${commonRequirements}

${newlyDeadPlayers.length > 0 ? `- Since ${newlyDeadPlayers.length} character(s) died previously, this chapter MUST introduce at least ${newlyDeadPlayers.length} new playable unit(s)
  * If multiple characters died, provide a mixture of units that start as: player units, allied NPCs that can be saved, and/or enemy non-boss units that can be recruited
  * Each new unit should have a compelling reason to join the party that ties into the main story
  * Make sure to clearly explain how these new characters are integrated into the narrative
  * Choose unit classes that complement the existing team composition, avoiding duplicate classes when possible to ensure a balanced party` : ''}
- Consider including monetary rewards or special items as part of the narrative.
  - Examples:
    - characters find treasure
    - thankful townspeople give special weapon/item as thanks after the battle
    - king gives party money to aid their adventure
  - Note that money should be given sparingly and definitely not every chapter or more than once in a chapter.
- CRITICAL: ALL characters in newPlayableUnits and newNonBattleCharacters MUST be completely new characters that have never appeared in any previous chapter
  * Do not reintroduce characters with the same names as existing characters
  * Every character in these arrays must be making their first appearance in the story`;

  // Regular chapter specific part of the system message
  const regularChapterSpecific = `You are a Fire Emblem Fangame Chapter Idea Generator (generator).

We have:
- A World Summary
- Existing chapters
- Dead ally characters: ${JSON.stringify(playerDeadCharacters)}
- Dead boss characters: ${JSON.stringify(bossDeadCharacters)}
- Newly dead: ${JSON.stringify(newlyDeadPlayers)}
${playerChoice ? `- Player's choice from previous chapter: "${playerChoice}" (chosen from question: ${choiceQuestion})` : `- The previous chapter was linear — there was NO player choice at its end`}${chapterPrompt ? `
- A USER CHAPTER CONCEPT (primary blueprint - use as the foundation of the chapter, do not reinvent)
` : ''}${feedback ? `
- USER FEEDBACK on the previous draft (apply these changes to improve the concept)
` : ''}
We want chapter ${chapterNumber}. Return only valid JSON, no commentary.

${commonRequirements}

${playerChoice ? `- The story of this chapter MUST be heavily influenced by the player's last choice "${playerChoice}"
- The narrative should clearly show the consequences of this choice
- Character interactions, plot development, and chapter setting should all reflect this decision` : `- Continue the story naturally from the previous chapter's outro and the user's concept — there is no player choice to reflect`}
${newlyDeadPlayers.length > 0 ? `- Since ${newlyDeadPlayers.length} character(s) died in the previous chapter, this chapter MUST introduce at least ${newlyDeadPlayers.length} new playable unit(s)
  * If multiple characters died, provide a mixture of units that start as: player units, allied NPCs that can be saved, and/or enemy non-boss units that can be recruited
  * Each new unit should have a compelling reason to join the party that ties into the main story
  * Make sure to clearly explain how these new characters are integrated into the narrative
  * Choose unit classes that complement the existing team composition, avoiding duplicate classes when possible to ensure a balanced party` : ''}
${wantChoice ? `- When creating the endOfChapterChoice, ensure none of the options include attempting to recruit a certain character` : ''}
- CRITICAL: ALL characters in newPlayableUnits and newNonBattleCharacters MUST be completely new characters that have never appeared in any previous chapter
  * Previous character list (DO NOT include any of these characters in newPlayableUnits or newNonBattleCharacters): ${previousChapterIdeas.flatMap(chapter => [
    ...(chapter.newPlayableUnits || []).map(char => char.firstName),
    ...(chapter.newNonBattleCharacters || []).map(char => char.firstName),
    chapter.boss.firstName
  ]).join(', ')}
  * Every character in these arrays must be making their first appearance in the story`;

  // Перевод в ТОМ ЖЕ ответе: сильная модель переводит собственный текст,
  // отдельного вызова локализатора больше нет.
  const translationDirective = shouldTranslate ? `

DISPLAY TRANSLATION (same response, separate object):
Also fill the "displayTranslation" object with a full ${targetLanguage} translation of the display fields:
- title, intro, battle, outro: FULL translations — same meaning, style and level of detail. Natural ${targetLanguage}, not word-for-word. Do NOT shorten or omit anything.
- boss.role and boss.personality (if present), enemyFaction.name and enemyFaction.desc
- newPlayableUnits / newNonBattleCharacters: one entry per character with the SAME English firstName as in the canonical arrays (it is a matching key), translating role and personality
${wantChoice ? `- endOfChapterChoice.displayText and options: SAME number of options, SAME order` : `- There is no endOfChapterChoice in this linear chapter — omit it from displayTranslation too`}

Rules:
- Character names (firstName / fullName) stay in English everywhere — do NOT translate or transliterate them.
- Never mix alphabets inside a word. The displayTranslation text must be fully in ${targetLanguage} (except proper names kept in English).
- The canonical English fields remain the source of truth. displayTranslation is a display-only copy and must never replace or alter them.
- If a canonical optional field is absent, omit its translation too.` : '';

  const generatorSystemMessage = (isPrologue
    ? prologueSpecific
    : regularChapterSpecific) + translationDirective;

  const basePrompt = isPrologue
    ? `World Summary: ${JSON.stringify(worldSummary, null, 2)}
Initial Game Idea: ${JSON.stringify(initialGameIdea, null, 2)}
Tone: ${tone}
${chapterPrompt ? `\nUser Chapter Concept (PRIMARY BLUEPRINT — build the chapter around this, do not reinvent):
${chapterPrompt}` : ''}
${feedback ? `\nUser Feedback on Previous Draft (apply these changes):
${feedback}` : ''}`
    : JSON.stringify({
      worldSummary,
      previousChapterIdeas,
      chapterNumber,
      tone,
      allDeadCharacters,
      newlyDeadThisChapter,
      choiceQuestion,
      playerChoice,
      userChapterConcept: chapterPrompt,
      userFeedback: feedback,
    });

  // Нелинейная глава: endOfChapterChoice ОБЯЗАТЕЛЕН (как раньше).
  // Линейная: поле optional в схеме + запрет в промпте + зачистка результата ниже.
  const ideaSchema = wantChoice
    ? ChapterIdeaSchema.extend({
      endOfChapterChoice: EndOfChapterChoiceSchema.describe(
        "REQUIRED (non-linear chapter): the choice the player can make at the end of the chapter. Must follow the events of the outro and make sense with the storyline."
      ),
    })
    : ChapterIdeaSchema;
  const schema = shouldTranslate
    ? ideaSchema.extend({ displayTranslation: ChapterDisplayTranslationSchema.optional() })
    : ideaSchema;

  const chIdea = await generateStructuredData<ChapterIdea>({
    fnName: "genChapterIdea",
    schema,
    systemMessage: generatorSystemMessage,
    prompt: basePrompt,
    model: "strong",
  })

  const result: ChapterIdea = {
    ...chIdea,
    enemyFaction: {
      ...chIdea.enemyFaction,
      name: replaceBadCharacters(chIdea.enemyFaction.name),
      desc: replaceBadCharacters(chIdea.enemyFaction.desc),
    },
  };

  // Страховка: даже если модель проигнорировала запрет и вернула выбор
  // для линейной главы — вырезаем его из канона и из перевода.
  if (!wantChoice) {
    delete result.endOfChapterChoice;
    if (result.displayTranslation) {
      result.displayTranslation = { ...result.displayTranslation };
      delete result.displayTranslation.endOfChapterChoice;
    }
  }

  return result;
}

if (import.meta.main) {
  genChapterIdea({
    worldSummary: testWorldSummary,
    chapterNumber: 1,
    tone: testTone,
    previousChapterIdeas: [testPrologueChapter.idea],
    choiceQuestion: "What will you do with the captured enemy commander?",
    playerChoice: "Kill him.",
    nonlinear: true,
  }).then((res) => {
    console.log("Chapter Idea:", JSON.stringify(res, null, 2));
  });
}