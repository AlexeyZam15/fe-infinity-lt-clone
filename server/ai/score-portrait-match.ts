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

function extractKeywords(text: string | undefined): string {
  return (text || "").toLowerCase();
}

function detectSpecies(keywords: string): string | null {
  for (const [species, terms] of Object.entries(SPECIES_KEYWORDS)) {
    for (const term of terms) {
      if (keywords.includes(term)) {
        return species;
      }
    }
  }
  return null;
}

function scoreColorMatch(
  queryColor: string | undefined,
  portraitColor: string | undefined
): number {
  if (!queryColor || !portraitColor) return 0;
  const q = queryColor.toLowerCase();
  const p = portraitColor.toLowerCase();
  if (q === p) return 2.0;
  if (q.includes(p) || p.includes(q)) return 1.5;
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
  const keywords = extractKeywords(
    `${characterIdea.physicalDescription} ${characterIdea.personality} ${characterIdea.classDirection}`
  );
  const detectedSpecies = detectSpecies(keywords);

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
        reasons.push(`penalty: monster portrait for human character`);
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
    const hairScore = scoreColorMatch(
      characterIdea.physicalDescription,
      portrait.hairColor
    );
    if (hairScore > 0) {
      score += hairScore;
      reasons.push(`hair: ${portrait.hairColor}`);
    }

    // Eye color
    const eyeScore = scoreColorMatch(
      characterIdea.physicalDescription,
      portrait.eyeColor
    );
    if (eyeScore > 0) {
      score += eyeScore;
      reasons.push(`eyes: ${portrait.eyeColor}`);
    }

    // Skin color (for non-humans)
    if (portrait.skinColor && keywords.includes(portrait.skinColor.toLowerCase())) {
      score += 4;
      reasons.push(`skin: ${portrait.skinColor}`);
    }

    // Distinctive features
    if (portrait.distinctiveFeatures) {
      const features = portrait.distinctiveFeatures.toLowerCase().split(/[\s,]+/);
      for (const feat of features) {
        if (keywords.includes(feat)) {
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
        if (keywords.includes(word) && word.length > 3) {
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