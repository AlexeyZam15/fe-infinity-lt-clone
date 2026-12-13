import { CharacterIdea } from "@/ai/types/character-idea.ts";
import { allPortraitOptions } from "@/portrait-processing/all-portrait-options.ts";
import { Character } from "@/types/character/character.ts";
import { UnitData } from "@/types/character/unit-data.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { resolveKlassNid } from "@/ai/create-unit-data/resolve-klass.ts";
import { getProjectClassNids } from "@/game-engine-io/get-project-class-nids.ts";

export interface BuildNewCharactersResult {
  newCharacters: Character[];
}

/**
 * Assembles Character[] from portrait map + unit datas.
 * Includes non-battle characters with minimal dummy UnitData.
 *
 * 🆕 Небоевые берутся из ВСЕХ newCharacterIdeas, а не только из
 * chapterIdea.newNonBattleCharacters. Иначе ростерные персонажи, переведённые
 * в 'non-playable character' через castOverrides (регистратор, варбосс-привратник,
 * ноб), говорили в событиях, но не попадали ни в units.json, ни в portraits.json.
 */
export default async function buildNewCharacters({
  newCharacterIdeas,
  newCharacterUnitDatas,
  portraitMap,
  chapterIdea,
  projectNameEndingInDotLtProj,
}: {
  newCharacterIdeas: CharacterIdea[];
  newCharacterUnitDatas: UnitData[];
  portraitMap: Record<string, string>;
  chapterIdea: { newNonBattleCharacters?: CharacterIdea[] };
  projectNameEndingInDotLtProj?: string;
}): Promise<BuildNewCharactersResult> {
  const logger = getCurrentLogger();

  const newCharacters: Character[] = newCharacterUnitDatas.map((ud) => {
    const portraitNid = portraitMap[ud.nid];
    const pm = allPortraitOptions.find((p) => p.originalName === portraitNid);
    if (!pm) {
      logger.error("Could not find portrait metadata", { portraitNid });
      throw new Error(`No portrait metadata found for ${portraitNid}`);
    }
    return {
      characterIdea: newCharacterIdeas.find((c) => c.firstName === ud.nid)!,
      unitData: { ...ud, portrait_nid: ud.nid },
      portraitMetadata: pm,
    };
  });

  const validClassNids = projectNameEndingInDotLtProj
    ? await getProjectClassNids(projectNameEndingInDotLtProj)
    : [];

  // 🆕 Кандидаты на небоевую запись: помеченные как non-playable в любом
  // источнике (ростер после overrides + новые персонажи главы), без UnitData.
  const nonBattleCandidates = new Map<string, CharacterIdea>();
  for (const idea of newCharacterIdeas) {
    if (idea?.firstSeenAs === "non-playable character" && idea.firstName) {
      nonBattleCandidates.set(idea.firstName, idea);
    }
  }
  for (const nb of chapterIdea.newNonBattleCharacters ?? []) {
    if (nb?.firstName && !nonBattleCandidates.has(nb.firstName)) {
      nonBattleCandidates.set(nb.firstName, nb);
    }
  }

  const nonBattleChars = [...nonBattleCandidates.values()].filter(
    (nb) => !newCharacterUnitDatas.some((ud) => ud.nid === nb.firstName)
  );

  for (const nbChar of nonBattleChars) {
    const portraitNid = portraitMap[nbChar.firstName];
    if (!portraitNid) {
      logger.warn("No portrait assigned for non-battle character", {
        characterName: nbChar.firstName,
      });
      continue;
    }

    const pm = allPortraitOptions.find((p) => p.originalName === portraitNid);
    if (!pm) {
      logger.warn("Could not find portrait metadata for non-battle character", {
        portraitNid,
        characterName: nbChar.firstName,
      });
      continue;
    }

    const dummyUnitData: UnitData = {
      nid: nbChar.firstName,
      name: nbChar.firstName,
      desc: nbChar.inGameDescription || nbChar.personality || "",
      variant: nbChar.gender === "female" ? "Female" : null,
      level: 1,
      klass: resolveKlassNid("Civilian", validClassNids, {
        role: "civilian",
        unitName: nbChar.firstName,
      }),
      tags: [],
      bases: {
        HP: 1, STR: 0, MAG: 0, SKL: 0, SPD: 0,
        LCK: 0, DEF: 0, RES: 0, CON: 0, MOV: 0,
      },
      growths: {
        HP: 0, STR: 0, MAG: 0, SKL: 0, SPD: 0,
        LCK: 0, DEF: 0, RES: 0, CON: 0, MOV: 0,
      },
      stat_cap_modifiers: {},
      starting_items: [],
      learned_skills: [],
      unit_notes: [],
      wexp_gain: {
        Sword: [false, 0, 251],
        Lance: [false, 0, 251],
        Axe: [false, 0, 251],
        Bow: [false, 0, 251],
        Staff: [false, 0, 251],
        Light: [false, 0, 251],
        Anima: [false, 0, 251],
        Dark: [false, 0, 251],
        Default: [false, 0, 251],
      },
      alternate_classes: [],
      portrait_nid: nbChar.firstName,
      affinity: nbChar.affinity || null,
      fields: [],
    };

    newCharacters.push({
      characterIdea: nbChar,
      unitData: dummyUnitData,
      portraitMetadata: pm,
    });

    logger.info("Added non-battle character to newCharacters", {
      characterName: nbChar.firstName,
      source: (chapterIdea.newNonBattleCharacters ?? []).some(
        (c) => c.firstName === nbChar.firstName
      )
        ? "chapterIdea"
        : "roster/castOverrides",
    });
  }

  return { newCharacters };
}