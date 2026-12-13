import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { ValidationResult } from "@/ai/lib/generator-checker.ts";

/**
 * 🆕 CONCEPT COVERAGE GATE.
 *
 * Проверяет, что пользовательский концепт не «усох» при драфте:
 *  - есть чек-лист conceptBeats и он не пустой;
 *  - сброшено/изменено не больше четверти битов, и каждый такой бит объяснён;
 *  - причина сброса НЕ «такой персонаж уже есть в ростере» (главная причина
 *    потери Шныря и всей экономики зубов в реальной генерации);
 *  - персонажи, названные в концепте, реально попали в каст;
 *  - каждый новый персонаж упомянут в тексте сцены;
 *  - явные требования концепта (без оружия / валюта-зубы / период покоя)
 *    отражены в политиках и в intro.
 *
 * Валидатор АЛГОРИТМИЧЕСКИЙ (без LLM) — дешёвый, детерминированный.
 */

const INVALID_DROP_REASON =
  /(already (exists|has|have|covered|present|introduced)|similar (archetype|character|role)|same (archetype|role)|existing (cast|roster|character)|initial (cast|roster|game idea)|from the (pool|roster)|duplicate|redundant|not needed|unnecessary|no room|too many characters)/i;

const WEAPONLESS_CONCEPT =
  /(без оружия|безоруж|weaponless|without (proper )?weapons|no weapons|unarmed|оружие найд)/i;

const TEETH_CONCEPT =
  /(жуб|зуб\w*[^.]{0,40}(валют|комисс|плат|ден)|(валют|комисс|плат|ден)\w*[^.]{0,40}зуб|teef|teeth)/i;

const PASSIVE_STAGE_CONCEPT =
  /(период покоя|просто лежать|лежать и расти|лежа́ть|покой и рост|lie still|just lie|rest and grow|dormant|quiet(est)? (stage|period|phase))/i;

export function validateConceptCoverage(
  idea: ChapterIdea,
  opts: { chapterPrompt?: string; initialRosterNames?: string[] } = {}
): ValidationResult {
  const errors: string[] = [];
  const concept = (opts.chapterPrompt ?? "").trim();

  // Нет концепта — нечего сверять.
  if (!concept) return { isValid: true, errors };

  const beats = idea.conceptBeats ?? [];
  if (beats.length === 0) {
    errors.push(
      "conceptBeats is missing or empty. Decompose the user's concept into atomic requirements (one per scene, character, mechanic, setting, reward) and list EVERY one of them in conceptBeats with where/status."
    );
    return { isValid: false, errors };
  }

  if (beats.length < 3) {
    errors.push(
      `conceptBeats has only ${beats.length} entry(ies) — the concept is richer than that. Split merged requirements into separate atomic beats (aim for one beat per distinct thing the user asked for).`
    );
  }

  const changed = beats.filter((b) => b.status !== "covered");
  const dropped = beats.filter((b) => b.status === "dropped");
  const maxChanged = Math.max(1, Math.floor(beats.length * 0.25));
  if (changed.length > maxChanged) {
    errors.push(
      `${changed.length}/${beats.length} concept beats were adapted or dropped (max allowed ${maxChanged}). Implement them instead of rewriting the concept. Dropped/adapted: ${changed
        .map((b) => b.beat)
        .join(" | ")}`
    );
  }
  if (dropped.length > 0 && dropped.length === beats.length) {
    errors.push("Every concept beat was dropped — the chapter must be built AROUND the concept.");
  }

  for (const b of changed) {
    const note = (b.note ?? "").trim();
    if (note.length < 15) {
      errors.push(
        `Concept beat "${b.beat}" is '${b.status}' without a real explanation. Provide a note stating the concrete world contradiction / dead character / engine limitation.`
      );
    } else if (INVALID_DROP_REASON.test(note)) {
      errors.push(
        `Concept beat "${b.beat}" was dropped/adapted for an INVALID reason ("${note}"). An existing similar character in the initial cast is NOT a reason to skip a character or mechanic named in the concept. Create the character the user asked for and implement the beat.`
      );
    }
  }

  const castNames = [
    ...(idea.newPlayableUnits ?? []),
    ...(idea.newNonBattleCharacters ?? []),
    idea.boss,
  ]
    .filter(Boolean)
    .map((c) => c!.firstName)
    .filter((n): n is string => !!n);
  const rosterNames = opts.initialRosterNames ?? [];

  for (const b of beats.filter((x) => x.kind === "character" && x.status === "covered")) {
    const hay = `${b.beat} ${b.note ?? ""}`;
    const named =
      castNames.some((n) => hay.includes(n)) || rosterNames.some((n) => hay.includes(n));
    if (!named) {
      errors.push(
        `Concept beat "${b.beat}" is marked covered (kind='character') but names none of the chapter cast (${castNames.join(", ") || "none"}) or existing cast (${rosterNames.join(", ") || "none"}). Add the character the concept asks for to newPlayableUnits / newNonBattleCharacters and name it in the beat.`
      );
    }
  }

  const sceneText = [
    idea.intro,
    idea.battle,
    idea.outro,
    ...(idea.battleBeats ?? []).map((b) => b.scene),
    idea.initiationTrial?.description ?? "",
    idea.initiationTrial?.outcome ?? "",
  ].join("\n");

  for (const c of [...(idea.newPlayableUnits ?? []), ...(idea.newNonBattleCharacters ?? [])]) {
    if (c.firstName && !sceneText.includes(c.firstName)) {
      errors.push(
        `New character "${c.firstName}" is never mentioned by name in intro/battle/outro/battleBeats. Integrate them into a scene explicitly.`
      );
    }
  }

  // Явные требования концепта, которые обязаны отразиться в политиках/сценах.
  if (WEAPONLESS_CONCEPT.test(concept)) {
    const weaponless = idea.loadoutPolicy?.weaponlessStart ?? [];
    if (weaponless.length === 0) {
      errors.push(
        "The concept says the protagonist starts WITHOUT a weapon, but loadoutPolicy.weaponlessStart is empty. List the affected firstNames there and add a battleBeat where the weapon is found/scavenged (itemAction='give')."
      );
    }
  }

  if (TEETH_CONCEPT.test(concept) && idea.economyPolicy?.currency !== "teeth") {
    errors.push(
      "The concept uses teeth as currency, but economyPolicy.currency is not 'teeth'. Set economyPolicy.currency='teeth' and reflect the tooth-fee in a scene or battleBeat instead of handing out gold."
    );
  }

  if (PASSIVE_STAGE_CONCEPT.test(concept)) {
    const hasPassiveIntro = beats.some(
      (b) => b.where === "intro" && b.status !== "dropped"
    );
    const introLooksPassive =
      /(wait|waiting|rest|resting|sleep|dormant|grow|growing|lies|lying|still|quiet|slow|pulse|pulsing)/i.test(
        idea.intro
      );
    if (!hasPassiveIntro || !introLooksPassive) {
      errors.push(
        "The concept contains a PASSIVE stage (lying still and growing). It must be shown as an explicit scene in 'intro' and tracked by an intro conceptBeat. Do not replace it with an emergency/action beat."
      );
    }
  }

  // Внутримбоевые биты должны быть исполняемыми, а не только прозой.
  for (const b of idea.battleBeats ?? []) {
    if (b.itemAction && b.itemAction !== "none") {
      if (!b.itemNid) {
        errors.push(`battleBeat '${b.nid}' has itemAction='${b.itemAction}' but no itemNid.`);
      }
      if (!b.itemOwner) {
        errors.push(`battleBeat '${b.nid}' has itemAction='${b.itemAction}' but no itemOwner.`);
      }
    }
    for (const p of b.participants ?? []) {
      if (!castNames.includes(p) && !rosterNames.includes(p)) {
        errors.push(
          `battleBeat '${b.nid}' references unknown participant '${p}'. Use a firstName from the chapter cast or the existing cast.`
        );
      }
    }
  }

  return { isValid: errors.length === 0, errors };
}