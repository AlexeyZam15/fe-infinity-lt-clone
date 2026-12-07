import { testCharIdeaAislin } from "@/ai/test-data/character-ideas.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";
import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import { prefilterPortraits, ScoredPortrait } from "@/ai/score-portrait-match.ts";
import { z } from "zod";

function getFallbackPortrait(
  gender: string,
  usedPortraits: string[],
  logger: any
): string {
  const malePortraits = ["Ephraim", "Seth", "Franz", "Forde", "Garcia"];
  const femalePortraits = ["Eirika", "Tana", "Lute", "Vanessa", "Amelia"];

  const options = gender === "male" ? malePortraits : femalePortraits;
  const available = options.filter((p) => !usedPortraits.includes(p));

  if (available.length > 0) {
    const chosen = available[Math.floor(Math.random() * available.length)];
    logger.warn(`Используем fallback (generic) портрет: ${chosen}`);
    return chosen;
  }

  logger.warn(`Все generic портреты заняты, переиспользуем ${options[0]}`);
  return options[0];
}

export default async function choosePortrait({
  characterIdea,
  usedPortraits,
}: {
  characterIdea: CharacterIdea;
  usedPortraits: string[];
}): Promise<string> {
  const start = Date.now();
  const logger = getCurrentLogger();

  // 1) Детерминированный префильтр
  const candidates = prefilterPortraits(characterIdea, usedPortraits, 25);

  if (candidates.length === 0) {
    logger.warn("No candidates after prefilter, using fallback", {
      characterIdea,
    });
    return getFallbackPortrait(characterIdea.gender, usedPortraits, logger);
  }

  // 2) LLM-выбор из топ-N
  const candidateList = candidates
    .map(
      (c, i) =>
        `${i + 1}. ${c.portrait.originalName} | ${c.portrait.vibe} | ${c.portrait.clothing}${
          c.portrait.species ? ` | species: ${c.portrait.species}` : ""
        }${c.portrait.skinColor ? ` | skin: ${c.portrait.skinColor}` : ""}`
    )
    .join("\n");

  const systemMessage = `You are choosing a portrait for a Fire Emblem character.
Given the character's physical description and a list of candidate portraits,
select the portrait that best matches the character's appearance and vibe.

Return ONLY a JSON object with one field: "chosenName" (string) — the originalName of the best portrait.
If no portrait fits well, choose the closest match anyway.
Do not include any commentary, explanation, or markdown.`;

  const prompt = `Character:
- Name: ${characterIdea.firstName}
- Gender: ${characterIdea.gender}
- Age: ${characterIdea.age}
- Physical Description: ${characterIdea.physicalDescription}
- Personality: ${characterIdea.personality}

Candidate Portraits:
${candidateList}

Which portrait best fits this character? Return ONLY: {"chosenName": "portrait_name"}`;

  try {
    const schema = z.object({ chosenName: z.string() });
    const result = await generateStructuredData({
      fnName: "choosePortrait",
      schema,
      systemMessage,
      prompt,
      temperature: 0,
      model: "fast",
      logResults: false,
    });

    const chosenName = result.chosenName;

    // 3) Валидация
    const isValid = candidates.some((c) => c.portrait.originalName === chosenName);
    const isNotUsed = !usedPortraits.includes(chosenName);

    if (isValid && isNotUsed) {
      logger.info("Chose portrait via LLM", {
        characterIdea,
        chosenPortraitName: chosenName,
        elapsedTimeMs: Date.now() - start,
      });
      return chosenName;
    }

    logger.warn("LLM returned invalid or used portrait, falling back to top candidate", {
      chosenName,
      isValid,
      isNotUsed,
    });
  } catch (error) {
    logger.warn("LLM call failed, falling back to top candidate", {
      error: (error as Error).message,
    });
  }

  // 4) Fallback: лучший по префильтру
  const topCandidate = candidates[0];
  if (topCandidate && !usedPortraits.includes(topCandidate.portrait.originalName)) {
    logger.info("Chose portrait via prefilter (top candidate)", {
      characterIdea,
      chosenPortraitName: topCandidate.portrait.originalName,
      score: topCandidate.score,
      reasons: topCandidate.reasons,
      elapsedTimeMs: Date.now() - start,
    });
    return topCandidate.portrait.originalName;
  }

  // 5) Последний fallback
  return getFallbackPortrait(characterIdea.gender, usedPortraits, logger);
}

if (import.meta.main) {
  choosePortrait({ characterIdea: testCharIdeaAislin, usedPortraits: [] })
    .then((res) => {
      console.log("Chosen portrait:", res);
    })
    .catch((err) => {
      console.error("Error choosing portrait:", err);
    });
}