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
import { FE8ClassToLTNidMap } from "@/types/fe8-class.ts";
import { resolveKlassNid } from "@/ai/create-unit-data/resolve-klass.ts";
import { getProjectClassNids } from "@/game-engine-io/get-project-class-nids.ts";

export default async function createUnitDatas({
  characterIdeas,
  chapterNumber,
  projectNameEndingInDotLtProj,
  loadoutPolicy,
}: {
  characterIdeas: CharacterIdea[];
  chapterNumber: number;
  projectNameEndingInDotLtProj?: string;
  /**
   * 🆕 Политика стартового снаряжения из концепта главы.
   * weaponlessStart — персонажи, которые по концепту приходят БЕЗ оружия
   * («оружие найдёшь на месте»). Оружие им выдаётся событием на старте боя
   * (build-events) или внутримбоевым битом.
   */
  loadoutPolicy?: {
    weaponlessStart?: string[];
    scavengeWeaponInBattle?: boolean;
  };
}): Promise<UnitData[]> {
  const logger = getCurrentLogger();
  const start = Date.now();

  // 🆕 Дедуп по имени: один персонаж = один UnitData. Раньше Gorgutz приходил
  // и из initial-ростера, и из newPlayableUnits — получалось ДВА юнита с
  // разными статами и предметами.
  const seenNames = new Set<string>();
  const uniqueIdeas: CharacterIdea[] = [];
  for (const idea of characterIdeas) {
    if (!idea?.firstName) continue;
    if (seenNames.has(idea.firstName)) {
      logger.warn("[create-unit-datas] Duplicate character idea skipped", {
        firstName: idea.firstName,
      });
      continue;
    }
    seenNames.add(idea.firstName);
    uniqueIdeas.push(idea);
  }

  const playableIdeas = uniqueIdeas.filter(
    (idea) => idea.firstSeenAs !== "non-playable character"
  );

  if (playableIdeas.length === 0) {
    logger.info("createUnitDatas: no playable characters, returning empty");
    return [];
  }

  const weaponlessStart = new Set(loadoutPolicy?.weaponlessStart ?? []);

  const validClassNids = projectNameEndingInDotLtProj
    ? await getProjectClassNids(projectNameEndingInDotLtProj)
    : [];

  const levelInfo = new Map<string, { isPromoted: boolean; level: number }>();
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
    logger.warn(
      "batchDesignUnits failed, falling back to separate class/boon calls",
      { error: err }
    );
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

    const weapons = decideUnitWeapons({
      fe8Class: klass,
      level,
      isPromoted,
      isBoss: idea.firstSeenAs === "boss",
    });
    const nonWeapons = decideStartingNonWeaponItems({
      isBoss: idea.firstSeenAs === "boss",
      isPromoted,
      level,
      chapterNumber,
    });

    // 🆕 Безоружный старт по концепту: оружие не выдаётся вообще.
    const isWeaponless = weaponlessStart.has(idea.firstName);
    if (isWeaponless) {
      logger.info(
        "[create-unit-datas] Weaponless start per concept — weapons withheld",
        { unit: idea.firstName, withheld: weapons.map(([nid]) => nid) }
      );
    }

    const startingItems: [string, boolean][] = [
      ...(isWeaponless ? [] : weapons),
      ...nonWeapons,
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
    deduped: characterIdeas.length - uniqueIdeas.length,
  });

  return datas;
}

if (import.meta.main) {
  createUnitDatas({
    characterIdeas: [testCharIdeaAislin, testCharIdeaThorne],
    chapterNumber: 5,
  }).then(console.log);
}