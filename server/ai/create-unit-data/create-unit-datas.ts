import createUnitData from "@/ai/create-unit-data/create-unit-data.ts";
import batchDecideClasses from "@/ai/create-unit-data/batch-decide-classes.ts";
import batchGenStatBoons from "@/ai/create-unit-data/batch-gen-stat-boons.ts";
import batchDesignUnits, {
  makeFallbackStatBoon,
} from "@/ai/create-unit-data/batch-design-units.ts";
import type { CharacterDesignResult } from "@/ai/create-unit-data/batch-design-units.ts";
import decideLevel from "@/ai/create-unit-data/decide-level.ts";
import decideStats from "@/ai/create-unit-data/decide-stats.ts";
import getWeaponExp from "@/ai/create-unit-data/get-weapon-exp.ts";
import decideUnitWeapons from "@/item-options/decide-unit-weapons.ts";
import decideStartingNonWeaponItems from "@/item-options/decide-starting-non-weapon-items.ts";
import hasLockpick from "@/item-options/has-lockpick.ts";
import replaceBadCharacters from "@/lib/formatting/replace-bad-characters.ts";
import {
  testCharIdeaAislin,
  testCharIdeaThorne,
} from "@/ai/test-data/character-ideas.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { UnitData } from "@/types/character/unit-data.ts";
import { FE8Class, FE8ClassToLTNidMap } from "@/types/fe8-class.ts";
import { resolveKlassNid } from "@/ai/create-unit-data/resolve-klass.ts";
import { getProjectClassNids } from "@/game-engine-io/get-project-class-nids.ts";

export default async function createUnitDatas({
  characterIdeas,
  chapterNumber,
  projectNameEndingInDotLtProj,
}: {
  characterIdeas: CharacterIdea[];
  chapterNumber: number;
  projectNameEndingInDotLtProj?: string;
}): Promise<UnitData[]> {
  const logger = getCurrentLogger();
  const start = Date.now();

  const playableIdeas = characterIdeas.filter(
    (idea) => idea.firstSeenAs !== "non-playable character"
  );

  if (playableIdeas.length === 0) {
    logger.info("createUnitDatas: no playable characters, returning empty");
    return [];
  }

  // Валидные классы проекта — источник правды для итогового klass.
  const validClassNids = projectNameEndingInDotLtProj
    ? await getProjectClassNids(projectNameEndingInDotLtProj)
    : [];

  const levelInfo = new Map<
    string,
    { isPromoted: boolean; level: number }
  >();

  for (const idea of playableIdeas) {
    let { isPromoted, level } = decideLevel(chapterNumber);
    if (idea.firstSeenAs === "ally" || idea.firstSeenAs === "allied NPC") {
      level += 2;
      if (level > 20) {
        level = 20;
      }
    }
    levelInfo.set(idea.firstName, { isPromoted, level });
  }

  const designRequests = playableIdeas.map((idea) => ({
    characterIdea: idea,
    isPromoted: levelInfo.get(idea.firstName)!.isPromoted,
    level: levelInfo.get(idea.firstName)!.level,
  }));

  let designs: Map<string, CharacterDesignResult>;
  try {
    designs = await batchDesignUnits(designRequests);
  } catch (err) {
    logger.warn("batchDesignUnits failed, falling back to separate class/boon calls", {
      error: err,
    });
    const classResults = await batchDecideClasses(designRequests);
    const boonResults = await batchGenStatBoons(
      playableIdeas.map((idea) => ({
        character: idea,
        fe8Class: classResults.get(idea.firstName) ?? "Cavalier",
      }))
    );
    designs = new Map<string, CharacterDesignResult>();
    for (const idea of playableIdeas) {
      const klass = classResults.get(idea.firstName) ?? "Cavalier";
      const boons = boonResults.get(idea.firstName) ?? makeFallbackStatBoon(klass);
      designs.set(idea.firstName, { class: klass, boons });
    }
  }

  const datas: UnitData[] = [];
  for (const idea of playableIdeas) {
    const { isPromoted, level } = levelInfo.get(idea.firstName)!;
    const design = designs.get(idea.firstName);
    const klass = design?.class ?? "Cavalier";
    const statBoons = design?.boons ?? makeFallbackStatBoon(klass);

    const { baseStats, growthRates } = decideStats({
      fe8Class: klass,
      level,
      isPromoted,
      statBoons,
    });

    const startingItems = [
      ...decideUnitWeapons({
        fe8Class: klass,
        level,
        isPromoted,
        isBoss: idea.firstSeenAs === "boss",
      }),
      ...decideStartingNonWeaponItems({
        isBoss: idea.firstSeenAs === "boss",
        isPromoted,
        level,
        chapterNumber,
      }),
    ];

    const isPlayerUnit =
      idea.firstSeenAs === "ally" || idea.firstSeenAs === "allied NPC";

    if (isPlayerUnit) {
      for (let i = 0; i < startingItems.length; i++) {
        startingItems[i] = [startingItems[i][0], false];
      }
    } else {
      const droppableIndex = startingItems.findIndex((item) => item[1]);
      if (droppableIndex !== -1) {
        for (let i = 0; i < startingItems.length; i++) {
          startingItems[i] = [startingItems[i][0], false];
        }
        if (startingItems.length > 0) {
          const lastIndex = startingItems.length - 1;
          startingItems[lastIndex] = [startingItems[lastIndex][0], true];
        }
      }
    }

    if (
      (klass === "Thief" || klass === "Rogue" || klass === "Assassin") &&
      !hasLockpick(startingItems)
    ) {
      startingItems.push(["Lockpick", false]);
    }

    datas.push({
      nid: idea.firstName,
      name: idea.firstName,
      desc: replaceBadCharacters(idea.inGameDescription),
      variant: idea.gender === "female" ? "Female" : null,
      level,
      klass: resolveKlassNid(FE8ClassToLTNidMap[klass], validClassNids, {
        role: idea.firstSeenAs === "boss" ? "boss" : "combat",
        unitName: idea.firstName,
      }),
      tags: idea.firstSeenAs === "boss" ? ["Boss"] : [],
      bases: baseStats,
      growths: growthRates,
      stat_cap_modifiers: {},
      starting_items: startingItems,
      learned_skills: [],
      unit_notes: [],
      wexp_gain: getWeaponExp({ className: klass, level, isPromoted }),
      alternate_classes: [],
      portrait_nid: idea.firstName,
      affinity: idea.affinity,
      fields: [],
    });
  }

  const duration = Date.now() - start;
  logger.info("createUnitDatas completed (batched design)", {
    duration,
    count: datas.length,
  });
  return datas;
}

if (import.meta.main) {
  createUnitDatas({
    characterIdeas: [testCharIdeaAislin, testCharIdeaThorne],
    chapterNumber: 5,
  }).then(console.log);
}