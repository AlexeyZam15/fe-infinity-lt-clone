import { allPortraitOptions } from "@/portrait-processing/all-portrait-options.ts";
import { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";

export interface ScoredPortrait {
  portrait: PortraitMetadata;
  score: number;
  reasons: string[];
}

const SPECIES_KEYWORDS: Record<string, string[]> = {
  orc: ["orc", "orcs", "green-skinned", "tusks", "tusk"],
  goblin: ["goblin", "goblins", "small green", "sneaky green"],
  elf: ["elf", "elves", "elven", "pointed ears", "immortal"],
  dwarf: ["dwarf", "dwarves", "dwarven", "stocky bearded"],
  dragon: ["dragon", "dragons", "draconic", "scales"],
  lizardman: ["lizardman", "lizardfolk", "reptilian", "scales"],
  demon: ["demon", "demons", "demonic", "fiend", "devil"],
  undead: ["undead", "skeleton", "zombie", "lich", "ghost"],
  fairy: ["fairy", "fae", "fey", "pixie", "sprite"],
  troll: ["troll", "trolls", "large brute"],
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Поиск слова ТОЛЬКО по границам слова.
 * Старый `text.includes(term)` давал ложные срабатывания:
 *   "sorcerer"/"forceful"/"enforcer"/"torchbearer" → orc
 *   "himself"/"myself"/"shelf"                     → elf
 *   "controlling"                                  → troll
 * из-за чего монстры попадали в топ людям, а при отказе LLM
 * fallback (candidates[0]) отдавал человеку портрет орка.
 */
const wordRegexCache = new Map<string, RegExp>();
function containsWord(text: string, word: string): boolean {
  if (!text || !word) return false;
  const key = word.toLowerCase();
  let re = wordRegexCache.get(key);
  if (!re) {
    re = new RegExp(`\\b${escapeRegExp(key)}\\b`, "i");
    wordRegexCache.set(key, re);
  }
  return re.test(text);
}

// Порядок видов сохранён (orc первым) — как в исходной реализации.
const SPECIES_PATTERNS: { species: string; pattern: RegExp }[] = Object.entries(
  SPECIES_KEYWORDS
).map(([species, terms]) => ({
  species,
  pattern: new RegExp(`\\b(?:${terms.map(escapeRegExp).join("|")})\\b`, "i"),
}));

export function detectSpecies(keywords: string): string | null {
  for (const { species, pattern } of SPECIES_PATTERNS) {
    if (pattern.test(keywords)) return species;
  }
  return null;
}

/** "olive green" → ["olive", "green"]; "grey-blue" → ["grey", "blue"] */
function colorTokens(color: string): string[] {
  return color.toLowerCase().split(/[\s,\-]+/).filter((w) => w.length > 2);
}

// "long black hair" → "black"; "dark eyes" → "dark".
// Если явного паттерна нет ("bald head"), падаем на всё описание.
const HAIR_PATTERN = /\b([a-z]+(?:-[a-z]+)?)\s+hair\b/i;
const EYE_PATTERN = /\b([a-z]+(?:-[a-z]+)?)\s+eyes?\b/i;

function extractColorBefore(
  description: string,
  pattern: RegExp
): string | null {
  const match = description.match(pattern);
  return match ? match[1].toLowerCase() : null;
}

function scoreColorMatch(
  query: string | undefined,
  portraitColor: string | undefined
): number {
  if (!query || !portraitColor) return 0;
  const q = query.toLowerCase().trim();
  const p = portraitColor.toLowerCase().trim();
  if (!q || !p) return 0;
  if (q === p) return 2.0;
  // Совпадение по любому значимому тону цвета, но по границам слова:
  // "blue" ↔ "light blue", "bald" ↔ "bald head" — да; "tan" ↔ "important" — нет.
  if (colorTokens(p).some((w) => containsWord(q, w))) return 1.5;
  return 0;
}

function scoreVibeMatch(
  queryVibe: string | undefined,
  portraitVibe: string | undefined
): number {
  if (!queryVibe || !portraitVibe) return 0;
  const qWords = queryVibe.toLowerCase().split(/[\s,]+/);
  const pWords = portraitVibe.toLowerCase().split(/[\s,]+/);
  let score = 0;
  for (const qw of qWords) {
    for (const pw of pWords) {
      if (!qw || !pw) continue;
      if (qw === pw) score += 1.5;
      else if (qw.includes(pw) || pw.includes(qw)) score += 0.75;
    }
  }
  return score;
}

export function prefilterPortraits(
  characterIdea: CharacterIdea,
  usedPortraits: string[],
  topN: number = 25
): ScoredPortrait[] {
  const physicalDescription = characterIdea.physicalDescription ?? "";
  const keywords = `${physicalDescription} ${characterIdea.personality ?? ""} ${
    characterIdea.classDirection ?? ""
  }`.toLowerCase();
  const detectedSpecies = detectSpecies(keywords);

  // Цвет волос/глаз ищем в профильном фрагменте описания, а не во всём тексте:
  // иначе hairColor "red" матчился на "red eyes" и наоборот.
  const hairQuery =
    extractColorBefore(physicalDescription, HAIR_PATTERN) ?? physicalDescription;
  const eyeQuery =
    extractColorBefore(physicalDescription, EYE_PATTERN) ?? physicalDescription;

  const scored: ScoredPortrait[] = [];

  for (const portrait of allPortraitOptions) {
    if (usedPortraits.includes(portrait.originalName)) continue;
    if (portrait.gender !== characterIdea.gender) continue;

    const reasons: string[] = [];
    let score = 0;

    // Species match (strongest signal)
    const portraitSpecies = (portrait.species || "").toLowerCase();
    if (detectedSpecies) {
      if (portraitSpecies === detectedSpecies) {
        score += 10;
        reasons.push(`species: ${detectedSpecies}`);
      } else if (portraitSpecies && portraitSpecies !== "human") {
        score -= 8;
        reasons.push(`penalty: monster portrait for another species`);
      }
    } else {
      if (portraitSpecies && portraitSpecies !== "human") {
        score -= 6;
        reasons.push(`penalty: monster portrait but no monster in description`);
      }
    }

    // Age match
    if (portrait.age === characterIdea.age) {
      score += 3;
      reasons.push(`age: ${portrait.age}`);
    }

    // Hair color
    const hairScore = scoreColorMatch(hairQuery, portrait.hairColor);
    if (hairScore > 0) {
      score += hairScore;
      reasons.push(`hair: ${portrait.hairColor}`);
    }

    // Eye color
    const eyeScore = scoreColorMatch(eyeQuery, portrait.eyeColor);
    if (eyeScore > 0) {
      score += eyeScore;
      reasons.push(`eyes: ${portrait.eyeColor}`);
    }

    // Skin color: точная фраза → +4, отдельный цветовой токен → +2.5.
    // "olive green" теперь матчится на "green-skinned" (раньше — никогда).
    if (portrait.skinColor) {
      const skin = portrait.skinColor.toLowerCase();
      if (containsWord(keywords, skin)) {
        score += 4;
        reasons.push(`skin: ${skin}`);
      } else {
        const matched = colorTokens(skin).find((w) => containsWord(keywords, w));
        if (matched) {
          score += 2.5;
          reasons.push(`skin: ${skin} (~${matched})`);
        }
      }
    }

    // Distinctive features (по границам слова: "ears" больше не матчит "years")
    if (portrait.distinctiveFeatures) {
      const features = portrait.distinctiveFeatures.toLowerCase().split(/[\s,]+/);
      for (const feat of features) {
        if (feat && containsWord(keywords, feat)) {
          score += 2;
          reasons.push(`feature: ${feat}`);
        }
      }
    }

    // Vibe match
    const vibeScore = scoreVibeMatch(characterIdea.personality, portrait.vibe);
    if (vibeScore > 0) {
      score += vibeScore;
      reasons.push(`vibe match`);
    }

    // Clothing match
    if (portrait.clothing) {
      const clothingWords = portrait.clothing.toLowerCase().split(/[\s,]+/);
      for (const word of clothingWords) {
        if (word.length > 3 && containsWord(keywords, word)) {
          score += 1;
          reasons.push(`clothing: ${word}`);
        }
      }
    }

    scored.push({ portrait, score, reasons });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topN);
}