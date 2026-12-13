import { InitialGameIdea } from "@/ai/types/initial-game-idea.ts";
import { ValidationResult } from "@/ai/lib/generator-checker.ts";

/**
 * 🆕 INITIAL CAST GATE.
 *
 * Реальный баг: ростер пришёл как
 *   Snyrr   = allied NPC
 *   Krivach = boss            ← ноб-наставник, по концепту выживает до 5 уровня
 *   Burzok  = enemy non-boss  ← привратник-союзник, сидит на троне до 8 уровня
 *   Mekka   = non-playable character
 *   Gritsnag= enemy non-boss
 * и НИ ОДНОГО 'ally' — протагониста в ростере не было вовсе.
 *
 * Причина: описание схемы запрещало босса, а системный промпт его разрешал,
 * и нигде не требовалось наличие протагониста. Валидации не было вообще.
 *
 * Инварианты:
 *  - есть хотя бы один 'ally' (протагонист), и он назван в backstory;
 *  - нет ни одного 'boss';
 *  - каждый 'enemy non-boss' обоснован по имени в additionalNotes;
 *  - имена уникальны;
 *  - при нумерованном концепте есть план этапов и plotDirections не пусты.
 */

const STAGE_RX = /(?:Уровень|Level|Stage|Этап|Глава|Chapter)\s*(\d+)/gi;
const STAGE_WORD_RX = /(stage|level|chapter|уровень|этап|глав)/i;

function countCampaignStages(concept: string): number {
  const numbers = new Set<number>();
  STAGE_RX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = STAGE_RX.exec(concept)) !== null) {
    const n = Number(m[1]);
    if (Number.isFinite(n)) numbers.add(n);
  }
  return numbers.size;
}

export function validateInitialCast(
  idea: InitialGameIdea,
  opts: { narrativeOverview?: string } = {}
): ValidationResult {
  const errors: string[] = [];
  const roster = idea.characterIdeas ?? [];
  const notes = idea.additionalNotes ?? "";
  const concept = (opts.narrativeOverview ?? "").trim();

  if (roster.length === 0) {
    errors.push("characterIdeas is empty — the prologue needs a player cast.");
    return { isValid: false, errors };
  }

  // 1. Уникальность имён (иначе один персонаж получит несколько UnitData).
  const seen = new Set<string>();
  for (const c of roster) {
    if (!c?.firstName) continue;
    if (seen.has(c.firstName)) {
      errors.push(
        `Duplicate firstName '${c.firstName}' in characterIdeas. Every character must appear exactly once.`
      );
    }
    seen.add(c.firstName);
  }

  // 2. Протагонист обязан существовать.
  const allies = roster.filter((c) => c.firstSeenAs === "ally");
  if (allies.length === 0) {
    errors.push(
      `characterIdeas has NO 'ally' — there is no protagonist. The engine picks the first non-boss unit as party leader, which would promote a side character (a registrar, a mentor) to protagonist for the whole campaign. Add the concept's main character — the one who grows/advances through the stages — with firstSeenAs='ally'. Current roles: ${roster
        .map((c) => `${c.firstName}:${c.firstSeenAs}`)
        .join(", ")}`
    );
  }

  // 3. Босса в ростере быть не может.
  for (const c of roster) {
    if (c.firstSeenAs === "boss") {
      errors.push(
        `'${c.firstName}' is marked 'boss'. The initial roster is the player's prologue cast and must NEVER contain a boss — a boss here becomes a killable target. If the concept describes them as a superior/mentor/patron who survives and rewards the hero, change the role to 'allied NPC' (or 'non-playable character'). The chapter boss is chosen later from the enemy faction.`
      );
    }
  }

  // 4. Враждебный ростерный персонаж требует обоснования.
  for (const c of roster) {
    if (c.firstSeenAs !== "enemy non-boss") continue;
    if (!notes.includes(c.firstName)) {
      errors.push(
        `'${c.firstName}' is 'enemy non-boss' but is not explained in additionalNotes. Either name them there and justify the hostility (a rival who must be fought or recruited), or — if the concept makes them a clan member, superior or mentor — change the role to 'allied NPC' / 'non-playable character'.`
      );
    }
  }

  // 5. Протагонист должен быть назван в предыстории.
  if (allies.length > 0) {
    const named = allies.some((c) => idea.backstory.includes(c.firstName));
    if (!named) {
      errors.push(
        `None of the 'ally' characters (${allies
          .map((c) => c.firstName)
          .join(", ")}) is named in 'backstory'. The backstory sets up the prologue, so the protagonist must be named there by their exact firstName.`
      );
    }
  }

  // 6. План этапов: концепт с нумерованными уровнями не должен подменяться своим планом.
  const stageCount = concept ? countCampaignStages(concept) : 0;
  if (stageCount >= 2) {
    if (!notes || !STAGE_WORD_RX.test(notes)) {
      errors.push(
        `The user's concept has ${stageCount} numbered stages, but additionalNotes does not record the stage → chapter mapping. State it explicitly: the campaign has ${stageCount} stages, chapter 0 covers stage 1 (plus stage 2 if stage 1 contains no battle), and each following chapter covers the next uncovered stage.`
      );
    }
    if ((idea.plotDirections ?? []).length < Math.min(3, stageCount)) {
      errors.push(
        `The concept has ${stageCount} stages — provide at least ${Math.min(3, stageCount)} systemic plotDirections that serve it (persistent mechanics, escalating pressures, foreshadowing, the symbolic ending). They must NOT be a competing chapter schedule.`
      );
    }
  }

  if ((idea.plotDirections ?? []).length === 0) {
    errors.push("plotDirections is empty — provide at least one direction for the story.");
  }

  return { isValid: errors.length === 0, errors };
}