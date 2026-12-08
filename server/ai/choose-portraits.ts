import {
  testCharIdeaAislin,
  testCharIdeaThorne,
} from "@/ai/test-data/character-ideas.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";
import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { prefilterPortraits } from "@/ai/score-portrait-match.ts";
import { z } from "zod";

interface FallbackPortraits {
  male: string[];
  female: string[];
}

const FALLBACKS: FallbackPortraits = {
  male: ["Ephraim", "Seth", "Franz", "Forde", "Garcia"],
  female: ["Eirika", "Tana", "Lute", "Vanessa", "Amelia"],
};

function getFallbackPortrait(
  gender: string,
  usedPortraits: string[],
  logger: ReturnType<typeof getCurrentLogger>
): string {
  const options = gender === "male" ? FALLBACKS.male : FALLBACKS.female;
  const available = options.filter((p) => !usedPortraits.includes(p));

  if (available.length > 0) {
    const chosen = available[Math.floor(Math.random() * available.length)];
    logger.warn(`Используем fallback (generic) портрет: ${chosen}`);
    return chosen;
  }

  logger.warn(`Все generic портреты заняты, переиспользуем ${options[0]}`);
  return options[0];
}

export async function choosePortraits({
  characterIdeas,
  usedPortraits,
}: {
  characterIdeas: Array<CharacterIdea>;
  usedPortraits: string[];
}): Promise<Record<string, string>> {
  const logger = getCurrentLogger();
  const start = Date.now();

  if (characterIdeas.length === 0) {
    return {};
  }

  // 1) Для каждого персонажа — префильтр топ-15 кандидатов
  const candidatesPerCharacter: Record<string, { portrait: any; score: number; reasons: string[] }[]> = {};
  const allUsedSoFar = [...usedPortraits];

  for (const character of characterIdeas) {
    const candidates = prefilterPortraits(character, allUsedSoFar, 15);
    candidatesPerCharacter[character.firstName] = candidates;

    // Если кандидатов нет — сразу fallback
    if (candidates.length === 0) {
      logger.warn("No candidates after prefilter, using fallback", {
        character: character.firstName,
      });
      const fallback = getFallbackPortrait(character.gender, allUsedSoFar, logger);
      allUsedSoFar.push(fallback);
    }
  }

  // 2) Собираем батч для LLM: только персонажи с кандидатами
  const charactersWithCandidates = characterIdeas.filter(
    (c) => candidatesPerCharacter[c.firstName].length > 0
  );

  const result: Record<string, string> = {};

  // Если ни у кого нет кандидатов — все уже в fallback
  if (charactersWithCandidates.length === 0) {
    for (const character of characterIdeas) {
      result[character.firstName] = allUsedSoFar.find((p) => {
        const candidates = candidatesPerCharacter[character.firstName];
        return candidates.length === 0 && !usedPortraits.includes(p);
      }) || getFallbackPortrait(character.gender, usedPortraits, logger);
    }
    return result;
  }

  // 3) Формируем единый промпт
  const characterBlocks = charactersWithCandidates.map((char, idx) => {
    const candidates = candidatesPerCharacter[char.firstName];
    const candidateList = candidates
      .map(
        (c, i) =>
          `  ${i + 1}. ${c.portrait.originalName} | ${c.portrait.vibe} | ${c.portrait.clothing}${
            c.portrait.species ? ` | species: ${c.portrait.species}` : ""
          }${c.portrait.skinColor ? ` | skin: ${c.portrait.skinColor}` : ""}`
      )
      .join("\n");

    return `Character ${idx + 1}: ${char.firstName}
- Gender: ${char.gender}
- Age: ${char.age}
- Physical Description: ${char.physicalDescription}
- Personality: ${char.personality}
- Candidates:
${candidateList}`;
  });

  const systemMessage = `You are choosing portraits for multiple Fire Emblem characters in one response.

For each character, select the BEST matching portrait from their candidate list based on:
- Physical appearance match (species, skin color, hair, eyes, distinctive features)
- Vibe and personality alignment
- Age appropriateness

CRITICAL RULES:
1. Each portrait can be used AT MOST ONCE across all characters. If a portrait is the best match for multiple characters, assign it to the character where the fit is strongest and choose the next-best for others.
2. Prefer portraits that closely match the character's described appearance.
3. If no portrait fits well, choose the closest match anyway.

Return ONLY a JSON object with one field: "assignments" — a map from character first name to chosen portrait name.
Do not include any commentary, explanation, or markdown.`;

  const prompt = `Choose portraits for these ${charactersWithCandidates.length} characters:

${characterBlocks.join("\n\n")}

Return ONLY: {"assignments": {"CharacterName": "portrait_name", ...}}`;

  try {
    const schema = z.object({
      assignments: z.record(z.string(), z.string()),
    });

    const response = await generateStructuredData({
      fnName: "choosePortraitsBatch",
      schema,
      systemMessage,
      prompt,
      temperature: 0,
      model: "fast",
      logResults: false,
    });

    // 4) Валидация: каждое имя должно быть в кандидатах этого персонажа И не повторяться
    const assignedPortraits = new Set<string>();
    const validAssignments: Record<string, string> = {};
    const invalidCharacters: CharacterIdea[] = [];

    for (const character of charactersWithCandidates) {
      const chosenName = response.assignments[character.firstName];
      const candidates = candidatesPerCharacter[character.firstName];
      const isValidCandidate = candidates.some((c) => c.portrait.originalName === chosenName);
      const isNotDuplicate = !assignedPortraits.has(chosenName);
      const isNotPreviouslyUsed = !usedPortraits.includes(chosenName);

      if (isValidCandidate && isNotDuplicate && isNotPreviouslyUsed) {
        validAssignments[character.firstName] = chosenName;
        assignedPortraits.add(chosenName);
      } else {
        logger.warn("LLM returned invalid or duplicate portrait for character, will use fallback", {
          character: character.firstName,
          chosenName,
          isValidCandidate,
          isNotDuplicate,
          isNotPreviouslyUsed,
        });
        invalidCharacters.push(character);
      }
    }

    // 5) Fallback для невалидных: берём топ-кандидата из оставшихся
    for (const character of invalidCharacters) {
      const candidates = candidatesPerCharacter[character.firstName];
      const topCandidate = candidates.find((c) => !assignedPortraits.has(c.portrait.originalName));
      if (topCandidate) {
        validAssignments[character.firstName] = topCandidate.portrait.originalName;
        assignedPortraits.add(topCandidate.portrait.originalName);
        logger.info("Used top candidate as fallback", {
          character: character.firstName,
          chosenPortraitName: topCandidate.portrait.originalName,
          score: topCandidate.score,
        });
      } else {
        // Все кандидаты заняты — последний fallback
        const fallback = getFallbackPortrait(character.gender, [...usedPortraits, ...assignedPortraits], logger);
        validAssignments[character.firstName] = fallback;
        assignedPortraits.add(fallback);
      }
    }

    // 6) Добавляем персонажей без кандидатов (уже в fallback)
    for (const character of characterIdeas) {
      if (!validAssignments[character.firstName]) {
        const fallback = getFallbackPortrait(character.gender, [...usedPortraits, ...assignedPortraits], logger);
        validAssignments[character.firstName] = fallback;
        assignedPortraits.add(fallback);
      }
    }

    const elapsed = Date.now() - start;
    logger.info("Chose portraits via batched LLM call", {
      characterCount: characterIdeas.length,
      elapsedMs: elapsed,
      assignments: validAssignments,
    });

    return validAssignments;
  } catch (error) {
    logger.warn("Batched LLM call failed, falling back to top candidates for all", {
      error: (error as Error).message,
    });

    // Полный fallback: топ-кандидат для каждого
    const fallbackResult: Record<string, string> = {};
    const assignedSoFar = new Set(usedPortraits);

    for (const character of characterIdeas) {
      const candidates = candidatesPerCharacter[character.firstName];
      const topCandidate = candidates.find((c) => !assignedSoFar.has(c.portrait.originalName));
      if (topCandidate) {
        fallbackResult[character.firstName] = topCandidate.portrait.originalName;
        assignedSoFar.add(topCandidate.portrait.originalName);
        logger.info("Chose portrait via prefilter (top candidate)", {
          character: character.firstName,
          chosenPortraitName: topCandidate.portrait.originalName,
          score: topCandidate.score,
          reasons: topCandidate.reasons,
        });
      } else {
        const fallback = getFallbackPortrait(character.gender, [...assignedSoFar], logger);
        fallbackResult[character.firstName] = fallback;
        assignedSoFar.add(fallback);
      }
    }

    return fallbackResult;
  }
}

if (import.meta.main) {
  choosePortraits({
    characterIdeas: [testCharIdeaAislin, testCharIdeaThorne],
    usedPortraits: [],
  }).then(console.log);
}