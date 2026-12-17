// ============================================================================
// 🆕 Серверный вывод расы из лора — зеркало клиентского inferRace
// (client/src/lib/unit-display.ts), но без зависимости от клиентского кода.
//
// ЗАЧЕМ: старые досье в БД (11 полей) не имеют поля race. Чтобы не заставлять
// пользователя перегенерировать ВСЁ досье ради расы, метка расы выводится
// ДЕТЕРМИНИРОВАННО из текстов лора, а видовой канон (RaceDossier) догенерируется
// отдельно. Ни одно существующее поле досье при этом не меняется.
//
// Правила (те же, что на клиенте):
//   1. поля сканируются ПО ОТДЕЛЬНОСТИ в порядке само-описания;
//   2. внутри поля — от специфичной расы к общей (Grot раньше Ork);
//   3. вражеские/чужие упоминания («contemptuous of orks», «fought the Goff
//      clan», «scarred by ork blades») НЕ считаются расой персонажа;
//   4. ничего не найдено → "" (лучше пусто, чем соврать).
// ============================================================================

export interface RaceLoreSources {
  physicalDescription?: string;
  inGameDescription?: string;
  unitDesc?: string;
  dossierSummary?: string;
  dossierRaceTraits?: string;
  dossierSkin?: string;
  backstory?: string;
  personality?: string;
  fullName?: string;
}

/** Порядок = приоритет: специфичные подвиды раньше общих родов. */
const RULES: Array<{ label: string; re: RegExp }> = [
  { label: "Hobgoblin", re: /\bhobgoblins?\b/i },
  { label: "Goblin", re: /\bgoblins?\b/i },
  { label: "Snotling", re: /\bsnotlings?\b/i },
  { label: "Grot", re: /\bgrots?\b/i },
  { label: "Squig", re: /\bsquigs?\b/i },
  { label: "Ork (Warboss)", re: /\bwarboss(?:es)?\b/i },
  { label: "Ork (Nob)", re: /\bnobs?\b/i },
  { label: "Ork (Mek)", re: /\bmekboyz?\b|\bmeks?\b/i },
  { label: "Ork (Goff)", re: /\bgoffs?\b/i },
  { label: "Ork", re: /\borks?\b|\borcs?\b|\borkish\b|\borcish\b|\borruk\b/i },
  { label: "Ogryn", re: /\bogryns?\b/i },
  { label: "Ogre", re: /\bogres?\b/i },
  { label: "Troll", re: /\btrolls?\b/i },
  { label: "Dwarf", re: /\bdwar(?:f|ves)\b|\bsquats?\b/i },
  { label: "Elf", re: /\bel(?:f|ves)\b|\beldar\b/i },
  { label: "Gnome", re: /\bgnomes?\b/i },
  { label: "Halfling", re: /\bhalflings?\b/i },
  { label: "Kobold", re: /\bkobolds?\b/i },
  { label: "Lizardman", re: /\blizardm(?:an|en)\b|\bsaurus\b/i },
  { label: "Dragonborn", re: /\bdragonborn\b/i },
  { label: "Daemon", re: /\bd(?:a)?emons?\b/i },
  { label: "Tiefling", re: /\btieflings?\b/i },
  { label: "Vampire", re: /\bvampires?\b/i },
  { label: "Werewolf", re: /\bwerewol(?:f|ves)\b/i },
  { label: "Beastkin", re: /\bbeast(?:kin|man|men)\b/i },
  { label: "Android", re: /\bandroids?\b/i },
  { label: "Cyborg", re: /\bcyborgs?\b/i },
  { label: "Automaton", re: /\bautomat(?:on|ons|a)\b/i },
  { label: "Robot", re: /\brobots?\b/i },
  { label: "Human", re: /\bhumans?\b|\bhumies?\b|\bimperial guardsman\b/i },
];

const GLOBAL_RULES = RULES.map((r) => ({ label: r.label, re: new RegExp(r.re.source, "gi") }));

/** Маркер вражды в ТОЙ ЖЕ клаузе, ≤36 символов до слова расы. */
const HOSTILE_BEFORE =
  /\b(against|versus|vs|anti|hates?|hatred|contemptuous|despises?|curses?|cursing|purging|purification|burning|killing|slaying|slaughtering|hunting|fighting|fought|battling|war (?:with|on|against)|crusade against|cleansing|extermination|veteran of the|scarred (?:from|by))\b[^.!?;]{0,36}$/i;

/** «by / from / among (the)» вплотную перед расой = чужая раса. */
const ADJACENT_OTHER_BEFORE = /\b(?:by|from|among)(?: the)?\s+$/i;

/** Сразу после слова — маркер чужой группы. */
const OTHER_AFTER =
  /^\s{0,3}(?:clan|horde|hord|waaagh|warband|tribe|army|forces|invasion|onslaught|assault|raids|attacks|purges)\b/i;

function isForeignMention(field: string, start: number, end: number): boolean {
  const before = field.slice(Math.max(0, start - 60), start);
  const clauseTail = before.split(/[.!?;]/).pop() ?? "";
  if (HOSTILE_BEFORE.test(clauseTail)) return true;
  if (ADJACENT_OTHER_BEFORE.test(before.slice(-12))) return true;
  if (OTHER_AFTER.test(field.slice(end, end + 24))) return true;
  return false;
}

/** Первое уверенное self-совпадение по приоритету полей и рас. */
export function inferRaceFromLore(sources: RaceLoreSources): string {
  const fields = [
    sources.physicalDescription,
    sources.inGameDescription,
    sources.unitDesc,
    sources.dossierSummary,
    sources.dossierRaceTraits,
    sources.dossierSkin,
    sources.backstory,
    sources.personality,
    sources.fullName,
  ];

  for (const raw of fields) {
    const field = (raw ?? "").trim();
    if (!field) continue;
    for (const rule of GLOBAL_RULES) {
      rule.re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = rule.re.exec(field)) !== null) {
        if (!isForeignMention(field, m.index, m.index + m[0].length)) return rule.label;
        if (m.index === rule.re.lastIndex) rule.re.lastIndex++;
      }
    }
  }
  return "";
}

/** Удобная обёртка: лор персонажа + уже имеющиеся поля досье. */
export function inferRaceForCharacter(
  idea?: {
    physicalDescription?: string;
    inGameDescription?: string;
    backstory?: string;
    personality?: string;
    fullName?: string;
  } | null,
  dossier?: { summary?: string; raceTraits?: string; skin?: string } | null,
  unitDesc?: string,
): string {
  return inferRaceFromLore({
    physicalDescription: idea?.physicalDescription,
    inGameDescription: idea?.inGameDescription,
    unitDesc,
    dossierSummary: dossier?.summary,
    dossierRaceTraits: dossier?.raceTraits,
    dossierSkin: dossier?.skin,
    backstory: idea?.backstory,
    personality: idea?.personality,
    fullName: idea?.fullName,
  });
}