import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { CharacterIdea, FirstSeenAs } from "@/ai/types/character-idea.ts";
import { ValidationResult } from "@/ai/lib/generator-checker.ts";

/**
 * 🆕 CAST ALLEGIANCE GATE.
 *
 * Инварианты:
 *  - в касте обязан быть хотя бы один 'ally' (протагонист);
 *  - начальный ростер не может содержать 'boss';
 *  - враждебная роль в ростере требует обоснования: либо castOverride,
 *    либо собственный профиль персонажа явно описывает вражду;
 *  - override не может касаться босса главы и обязан ссылаться на реальный ростер.
 */

/** Профиль сам объясняет вражду — отдельный override не нужен. */
const HOSTILE_PROFILE =
  /(rival|bully|bullies|hostile|enemy|antagon|raider|bandit|predator|oppressor|torment|tyrant|usurper|challenger)/i;

export function validateCastAllegiance(
  idea: ChapterIdea,
  opts: { initialRoster?: CharacterIdea[] } = {}
): ValidationResult {
  const errors: string[] = [];
  const roster = opts.initialRoster ?? [];
  const overrides = idea.castOverrides ?? [];
  const overrideByName = new Map(overrides.map((o) => [o.firstName, o]));

  const rosterNames = new Set(roster.map((c) => c.firstName));
  const castNames = new Set<string>([
    ...roster.map((c) => c.firstName),
    ...(idea.newPlayableUnits ?? []).map((c) => c.firstName),
    ...(idea.newNonBattleCharacters ?? []).map((c) => c.firstName),
  ]);

  const effectiveRole = (c: CharacterIdea): FirstSeenAs =>
    overrideByName.get(c.firstName)?.firstSeenAs ?? c.firstSeenAs;

  // 1. Протагонист обязан существовать.
  const allyNames = [
    ...roster.filter((c) => effectiveRole(c) === "ally").map((c) => c.firstName),
    ...(idea.newPlayableUnits ?? [])
      .filter((c) => c.firstSeenAs === "ally")
      .map((c) => c.firstName),
  ];
  if (allyNames.length === 0) {
    errors.push(
      "The chapter cast has NO 'ally' — there is no protagonist. The engine picks the first non-boss unit as the party leader, which would promote a side character to protagonist. Create the protagonist in newPlayableUnits with firstSeenAs='ally' (or correct a roster character via castOverrides)."
    );
  }

  // 2. Ростер не может содержать босса.
  for (const c of roster) {
    if (effectiveRole(c) === "boss") {
      errors.push(
        `Initial-roster character '${c.firstName}' is marked 'boss'. The initial roster holds the player's prologue cast and must never contain a boss. Add a castOverrides entry moving '${c.firstName}' to 'allied NPC' (or 'non-playable character') and pick the chapter boss from ${idea.enemyFaction?.name ?? "the enemy faction"}.`
      );
    }
  }

  // 3. Враждебная роль в ростере требует осознанного решения.
  // 🆕 Если профиль персонажа сам описывает вражду (rival / bully / hostile),
  // этого достаточно — отдельный override не требуется, лишних ретраев нет.
  for (const c of roster) {
    if (effectiveRole(c) !== "enemy non-boss") continue;
    if (overrideByName.has(c.firstName)) continue;

    const profile = [c.personality, c.backstory, c.inGameDescription, c.fullName]
      .filter(Boolean)
      .join(" ");
    if (HOSTILE_PROFILE.test(profile)) continue;

    errors.push(
      `Initial-roster character '${c.firstName}' is 'enemy non-boss' but nothing explains the hostility. If the concept describes them as a clan member, superior, mentor or anyone who survives and rewards the hero, add a castOverrides entry correcting the role. If they really are a hostile recruit, add a castOverrides entry KEEPING 'enemy non-boss' with a reason.`
    );
  }

  // 4. Валидность самих overrides.
  for (const o of overrides) {
    if (!rosterNames.has(o.firstName)) {
      errors.push(
        `castOverrides references '${o.firstName}', who is not in the initial roster (${[...rosterNames].join(", ") || "empty"}). Overrides are ONLY for existing roster characters; new characters go to newPlayableUnits / newNonBattleCharacters.`
      );
    }
    if (o.firstName === idea.boss?.firstName) {
      errors.push(
        `castOverrides targets the chapter boss '${o.firstName}'. The boss must stay hostile — remove this override and choose a different boss if the concept says this character is friendly.`
      );
    }
    if (!o.reason || o.reason.trim().length < 10) {
      errors.push(`castOverrides for '${o.firstName}' has no real reason. Cite what the concept says this character does.`);
    }
    if (o.firstSeenAs === "boss") {
      errors.push(`castOverrides for '${o.firstName}' sets 'boss' — overrides must never create a boss.`);
    }
  }

  // 5. Босс не может быть союзником ростера.
  const bossName = idea.boss?.firstName;
  if (bossName) {
    const rosterBoss = roster.find((c) => c.firstName === bossName);
    if (rosterBoss && ["ally", "allied NPC"].includes(effectiveRole(rosterBoss))) {
      errors.push(
        `'${bossName}' is a friendly roster character and cannot be the chapter boss. Pick a hostile leader of ${idea.enemyFaction?.name ?? "the enemy faction"}.`
      );
    }
  }

  // 6. Ростерный персонаж, ставший ally, обязан быть представлен в intro.
  for (const c of roster) {
    if (effectiveRole(c) !== "ally") continue;
    if (!idea.intro.includes(c.firstName)) {
      errors.push(
        `'${c.firstName}' is an 'ally' after cast correction but is not mentioned by name in the intro. Introduce them there.`
      );
    }
  }

  // 7. Каждый новый персонаж должен быть упомянут.
  const sceneText = [
    idea.intro, idea.battle, idea.outro,
    ...(idea.battleBeats ?? []).map((b) => b.scene),
    idea.initiationTrial?.description ?? "",
  ].join("\n");
  for (const name of castNames) {
    if (name === bossName) continue;
    if (!sceneText.includes(name) && !rosterNames.has(name)) {
      errors.push(`New character '${name}' is never mentioned by name in intro/battle/outro/battleBeats.`);
    }
  }

  return { isValid: errors.length === 0, errors };
}