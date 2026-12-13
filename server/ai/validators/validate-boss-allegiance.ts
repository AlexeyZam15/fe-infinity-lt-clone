import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { ValidationResult } from "@/ai/lib/generator-checker.ts";

/**
 * 🆕 BOSS ALLEGIANCE GATE.
 *
 * Реальный баг: концепт описывал варбосса, который ХОХОЧЕТ и ПРИНИМАЕТ новичка,
 * а драфтёр положил его в обязательный слот `boss`. Дальше пайплайн механически
 * делает босса врагом (tags:['Boss'], team:'enemy', objective 'Defeat boss',
 * событие win_game по check_dead) — и пролог требовал убить своего же вождя.
 *
 * Правило: босс = враг из enemyFaction, который погибает.
 * Дружественный наставник/ритуал → initiationTrial / newNonBattleCharacters.
 */

const FRIENDLY_BOSS_PROFILE =
  /(gatekeeper for new recruits|tests? (the )?(newcomers?|runt|recruits?)|good-natured|pain as a form of greeting|welcomes|mentor to|reluctant mentor|initiat\w* (trial|rite|ritual)|accepts? (the|new|young) (runt|recruit|boy)|views? pain as)/i;

const ACCEPTANCE_VERBS =
  /(laughs?|grants?|accepts?|welcomes?|spares?|nods? in approval|lets? (him|her|them) live|provisional status|joins? (the|your) (party|mob|clan|warband)|becomes? an ally|survives|is not killed|takes? (him|her) in)/i;

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function validateBossAllegiance(
  idea: ChapterIdea,
  opts: { initialRosterAllies?: string[] } = {}
): ValidationResult {
  const errors: string[] = [];
  const boss = idea.boss;

  if (!boss) {
    errors.push("Chapter idea has no boss.");
    return { isValid: false, errors };
  }

  if (boss.firstSeenAs !== "boss") {
    errors.push(
      `boss.firstSeenAs is '${boss.firstSeenAs}' but MUST be exactly 'boss'.`
    );
  }

  const bossName = boss.firstName;

  // Босс не должен дублироваться в списках новых персонажей.
  for (const list of [idea.newPlayableUnits ?? [], idea.newNonBattleCharacters ?? []]) {
    if (list.some((c) => c.firstName === bossName)) {
      errors.push(
        `Boss '${bossName}' also appears in newPlayableUnits/newNonBattleCharacters. Keep him ONLY in the boss slot.`
      );
    }
  }

  // Босс не может быть союзником из начального ростера.
  if ((opts.initialRosterAllies ?? []).includes(bossName)) {
    errors.push(
      `'${bossName}' is an ALLY in the initial game idea and cannot be the chapter boss. Choose a hostile leader of ${idea.enemyFaction?.name ?? "the enemy faction"} instead.`
    );
  }

  // Профиль босса не должен описывать дружелюбного привратника/наставника.
  const profile = [boss.personality, boss.backstory, boss.inGameDescription, boss.role]
    .filter(Boolean)
    .join(" ");
  if (FRIENDLY_BOSS_PROFILE.test(profile)) {
    errors.push(
      `Boss '${bossName}' is described as a friendly gatekeeper/mentor who tests and ACCEPTS newcomers. The boss is always an enemy who is defeated, so this profile contradicts the win condition. Move this character to initiationTrial (mentorFirstName) and/or newNonBattleCharacters, and make the boss a hostile member/leader of ${idea.enemyFaction?.name ?? "the enemy faction"} (invent its commander if the concept names none).`
    );
  }

  // В сценах босс не должен выживать/принимать героя/вступать в отряд.
  for (const [field, text] of [
    ["intro", idea.intro],
    ["battle", idea.battle],
    ["outro", idea.outro],
  ] as const) {
    if (!text) continue;
    for (const s of sentences(text)) {
      if (s.includes(bossName) && ACCEPTANCE_VERBS.test(s)) {
        errors.push(
          `In '${field}' the boss '${bossName}' is shown surviving/accepting the hero: "${s}". The boss must be defeated. Put the acceptance/ritual on a FRIENDLY character (initiationTrial.mentorFirstName) and keep the boss hostile.`
        );
        break;
      }
    }
  }

  // Наставник ритуала не может быть боссом.
  const mentor = idea.initiationTrial?.mentorFirstName;
  if (mentor && mentor === bossName) {
    errors.push(
      `initiationTrial.mentorFirstName is the boss '${bossName}'. The mentor must survive and stay friendly — pick a different character and keep the boss as the enemy.`
    );
  }

  // Условие победы должно быть совместимо с наличием босса.
  if (idea.victoryCondition === "survive_turns" && !idea.surviveTurns) {
    errors.push("victoryCondition='survive_turns' requires surviveTurns (a number of turns).");
  }

  return { isValid: errors.length === 0, errors };
}