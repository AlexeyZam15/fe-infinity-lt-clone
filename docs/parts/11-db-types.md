### C:\fe-infinity-lt-clone\fe-infinity-lt\docs\parts\11-db-types.md

## 🗄️ База данных (SQLite)

**Файл:** `server/db/games.ts` — одна запись на игру, вложенные сущности лежат JSON-блобами.

```json
{
  "nid": "orc-warlord-cycle",
  "title": "Цикл Орочьего Варлорда",
  "originalTitle": "Orc Warlord Cycle",
  "directory": "_orc-warlord-cycle.ltproj",
  "description": "...",
  "narrativeOverview": "полный концепт пользователя",
  "tone": "Comedic, Epic Adventure",
  "chapters": [],
  "characters": [],
  "usedPortraits": [],
  "deadCharacters": [],
  "worldSummary": {
    "worldName": "...",
    "description": "...",
    "universe": "Warhammer 40,000",
    "worldName_translated": "...",
    "description_translated": "..."
  },
  "initialGameIdea": {
    "backstory": "...",
    "characterIdeas": [],
    "plotDirections": [],
    "additionalNotes": "..."
  },
  "previousChapterMusic": [
    [
      "memories-of-green"
    ]
  ],
  "createdAt": "2026-12-07T10:00:00Z"
}
```

- **`nid` / `directory`** из `originalTitle` через `sluggify()`; `title` — на языке пользователя.
- **`narrativeOverview`** (TEXT-колонка) — источник правды для `genWorldSummary` / `genInitialGameIdea`
  и **постоянный blueprint кампании** для `genChapterIdea` (нарезка на этапы). Блок «Story Overview» (спойлер).
- **`worldSummary.universe`** — канон сеттинга, **перезаписывается сервером** поверх ответа LLM. Живёт внутри
  JSON-блоба → **новой колонки и миграции нет**; старые игры получают lazy-бэкфилл (без LLM).
- **Checkpoint'ы фазы 1** пишутся сразу после каждого шага — основа Resume.
- **`chapters[].level.units`** — все юниты, включая дженериков (`klass`, `faction`, `level`, `team`,
  `starting_items`, `generic:true`); ростер Generic Forces строится прямо из БД.
- **`chapters[].enemyFaction`** — nid/name/desc/icon_nid; **`chapters[].idea`** — полная `ChapterIdea`.
- **`characters[]` — снапшот на момент генерации:** `unitData` / `portraitMetadata` могут расходиться с живым
  `units.json`. Отображение лечится гидратацией через `/game-roster`; сама БД гидратацией не перезаписывается —
  остаётся каноном для следующих глав.
- **Канон персонажа — только `characterIdea`.** `appearanceDossier` — снапшот последнего ролла; при
  `force`/`reroll` отбрасывается целиком. Исключения: `race` (sticky) и `raceTraits` (копия канона расы).
  Семантика полей — «🎭 AI-досье внешности».
- **`portraitPrompt` — не источник правды:** пересобирается `normalizeGameDossiers` при каждом чтении игры.
- **`/portrait-manager/assign` обновляет БД сам**; после rename `usedPortraits` / `portraitMetadata` освежаются
  ближайшим assign. **Бэкапилл (v4)** добирает `species` / `facialExpression` / `skinColor` из досье и
  🆕 `hairstyle` из стилевой части `dossier.hair`, `insertGame` только при изменениях.
- **`deadCharacters`** сервер пишет как `{name, role}`; клиент резолвит tolerant
  (`characterNid || name || firstName`). `introducedInChapter` пишет `mergeCharacters`.

---

## 📊 Ключевые типы (TypeScript)

Серверные схемы и константы — источник правды. Клиентские зеркала (`Game`, `Chapter`, `CharacterIdea`
с индексной сигнатурой, `ClassInfo`, `GameRoster`, `PortraitEntry`, `PortraitSelectionTarget`, `FormState`,
`DossierEditorApi`, `AutoFrameResponse`, `FillJsonResponse`) живут в `client/src/types/game.ts` и
`client/src/routes/portrait-manager/types.ts` — здесь не дублируются.

```typescript
// ── ai/types/world-summary.ts
interface WorldSummary {
  worldName: string; description: string;
  universe?: string;                       // канон сеттинга, фиксируется сервером
  worldName_translated?: string; description_translated?: string;   // display-only
}
// ── ai/universe-canon.ts (чистый модуль)
type UniverseKey = "warhammer40k" | "warhammerFantasy" | "ageOfSigmar" | "fireEmblem" | "fallout"
  | "starWars" | "starTrek" | "tolkien" | "cyberpunk" | "dnd" | "warcraft" | "souls"
  | "massEffect" | "halo" | "custom" | "generic";
type CanonScope = "world" | "cast" | "species" | "appearance" | "chapter";
interface UniverseCanon {
  key: UniverseKey; label: string;         // label → worldSummary.universe
  test: RegExp;                            // маркеры детекта
  species: string; cast: string; gear: string; palette: string; forbidden: string;
}
// ── ai/types/initial-game-idea.ts (characterIdeas.min(3))
interface InitialGameIdea {
  backstory: string; backstory_translated?: string;
  characterIdeas: CharacterIdea[];         // 4–7, ОБЯЗАТЕЛЬНО с 'ally', БЕЗ 'boss'
  plotDirections: string[]; plotDirections_translated?: string[];
  additionalNotes?: string; additionalNotes_translated?: string;
}
// ── ai/types/character-idea.ts
interface CharacterIdea {
  firstName: string; fullName: string;
  gender: "male" | "female";
  age: "child" | "young adult" | "mature adult" | "elderly";
  personality: string; affinity: Affinity; classDirection: string;
  backstory: string; firstSeenAs: FirstSeenAs;
  role?: string;                           // нарративная роль (не класс и не firstSeenAs)
  physicalDescription: string; inGameDescription: string; deathQuote: string;
}
// describe схемы НЕ говорит «Must be human» — вид задаётся каноном вселенной и лором.
// ── ai/types/chapter-idea.ts
interface ConceptBeat {
  beat: string;
  kind: "scene" | "character" | "mechanic" | "setting" | "reward" | "tone";
  where: "intro" | "battle" | "outro" | "battleBeat" | "cast" | "initiationTrial";
  status: "covered" | "adapted" | "dropped";
  note?: string;                           // причина для adapted/dropped
}
interface BattleBeat {
  nid: string;                             // "first_trophy"
  when: "battle_start" | "turn" | "after_combat" | "enemy_death";
  turn?: number;                           // только при when="turn"
  participants: string[];                  // firstNames
  scene: string;                           // 1–3 предложения
  itemAction?: "none" | "give" | "take"; itemNid?: string; itemOwner?: string;
}
interface InitiationTrial { mentorFirstName: string; description: string;
  where: "intro" | "battle" | "outro"; outcome: string }
interface CastOverride { firstName: string; firstSeenAs: FirstSeenAs; reason: string }
interface LoadoutPolicy { weaponlessStart?: string[]; scavengeWeaponInBattle?: boolean }
interface EconomyPolicy { currency?: "gold"|"teeth"|"none"; grantMoney?: number;
  openMarket?: boolean; convoy?: boolean }
type VictoryCondition = "defeat_boss" | "rout_all_enemies" | "survive_turns"
  | "protect_unit" | "seize_tile" | "reach_tile";
interface ChapterIdea {
  title: string; intro: string; battle: string; outro: string;
  boss: CharacterIdea;                     // firstSeenAs='boss'
  newPlayableUnits?: CharacterIdea[]; newNonBattleCharacters?: CharacterIdea[];
  enemyFaction: EnemyFaction;              // nid, name, desc, icon_nid
  endOfChapterChoice?: { displayText: string; options: string[] };
  conceptBeats?: ConceptBeat[]; battleBeats?: BattleBeat[];
  initiationTrial?: InitiationTrial; castOverrides?: CastOverride[];
  campaignStageIndexes?: number[];
  victoryCondition?: VictoryCondition; surviveTurns?: number;
  loadoutPolicy?: LoadoutPolicy; economyPolicy?: EconomyPolicy;
  displayTranslation?: ChapterDisplayTranslation;   // display-only
}
// ChapterIdeaWithTranslationSchema = ChapterIdeaSchema.extend({ displayTranslation: …optional() })
// ChapterDisplayTranslation: полные title/intro/battle/outro + boss{role,personality} + enemyFaction{name,desc}
// + массивы по firstName для новых персонажей + endOfChapterChoice + battleBeats{nid,scene}
// + initiationTrial + castOverrides{firstName,reason} + conceptBeats{beat,note}. Имена не переводятся.
// ── ai/gen-chapter/types.ts
interface GenChapterParams {
  projectNameEndingInDotLtProj?: string;   // для resolveKlassNid
  worldSummary; tone; chapterNumber;
  initialGameIdea?: InitialGameIdea;       // incomplete-игра живёт без начальной идеи:
  // база { backstory:"", characterIdeas:[], plotDirections:[] }
  usedPortraitsSoFar?; existingCharacters?; existingChapters?;
  allDeadCharacters?; newlyDeadThisChapter?; choiceQuestion?; playerChoice?;
  onProgress?; previousChapterMusic?; chapterPrompt?; nonlinear?: boolean;
  approvedIdea?: ChapterIdea;              // утверждённый драфт (явный обход store)
}
interface GenChapterResult { chapter: Chapter; usedPortraits: string[]; musicToCopy: string[] }
// ── кэши
interface LlmCacheContext { gameNid: string; chapterNumber: number;
  promptKey: string }                      // trim(chapterPrompt) + [linearity:linear|nonlinear]
interface ApprovedDraft { projectName: string; chapterNumber: number; idea: ChapterIdea;
  draftTextOriginal: string; draftText: string; narrativeOverview?: string; savedAt: string }
// ── types/portraits/portrait-metadata.ts
interface PortraitMetadata {
  originalName: string;
  gender: "male" | "female";
  age: "child" | "young adult" | "mature adult" | "elderly";
  species?: string; skinColor?: string;    // отсутствие species читатели трактуют как "human"
  hairColor: string;
  hairstyle?: string;                      // 🆕 стрижка ОТДЕЛЬНО от цвета (2–6 слов; "bald"/"covered")
  eyeColor: string; vibe: string; clothing: string;
  headgear?: string; facialHair?: string; accessories?: string; distinctiveFeatures?: string;
  facialExpression?: string;               // что делает лицо (2–6 слов); в эмбеддинг только при наличии
  blinkingOffset: [number, number]; smilingOffset: [number, number];
  staticPortrait?: boolean;                // выводится сервером из размера PNG (≠128×112)
}
// Save & assign сгенерированного портрета: eyeColor="dark", headgear=dossier.accessories,
// hairColor/hairstyle = splitHairDescription(dossier.hair) (цвет + стрижка отдельно).
// ── types/character/unit-data.ts
type WeaponExperience = [boolean, number, number];   // [Usable, Starting Exp, Max Exp=251]
// ранги: E=1, D=31, C=71, B=121, A=181, S=251
interface UnitData {
  nid: string; name: string; desc: string;
  variant: string | null;                  // null = male, "Female" = female
  level: number; klass: string; tags: string[];    // Boss tag у боссов
  bases: StatValues; growths: StatValues;
  starting_items: [string, boolean][];
  wexp_gain: Record<string, WeaponExperience>;
  affinity: Affinity | null; portrait_nid: string;
  stat_cap_modifiers?: Record<string, number>;
}
// ── ai/types/appearance-dossier.ts
// LLM-схема = 14 визуальных полей (без portraitPrompt); полный тип добавляет промпт.
interface AppearanceDossier {
  summary: string;
  race?: string;                           // лор → прошлый снапшот → LLM один раз (sticky)
  raceTraits?: string;                     // ДОСЛОВНАЯ копия RaceDossier.anatomy (≤240 симв.)
  face: string;
  expression?: string;                     // "ИМЯ БЛОКА — read"; блок под характер, read видовой
  build: string; skin: string; hair: string;   // hair = "цвет, стрижка" (RANDOM ROLL)
  eyes: string;                            // ТОЛЬКО посадка (глаза залочены: тёмный круг без бликов)
  clothing: string;
  accessories: string;                     // ТОЛЬКО headwear
  distinctiveFeatures: string;             // метки на ПРАВОЙ скуле/виске, вне глаз
  palette: string;                         // 6–8 записей "#RRGGBB name"; всего 14 цветов в кадре
  vibe: string;
  portraitPrompt: string;                  // детерминированный блочный EN-канон v20.3
}
const APPEARANCE_DOSSIER_FIELDS = 14;      // prompt не переводится
// ── ai/portrait-expression-library.ts
type ExpressionKey = "BURNING_FURY" | "DEAD_EMPTINESS" | "SORROWFUL_COLD_RESOLVE"
  | "CONTENTED_SATISFACTION" | "FEROCIOUS_BATTLE_GRIN" | "CUNNING_GREEDY_SMIRK"
  | "PROUD_CONTEMPT" | "NERVOUS_FEAR";
type RaceFamily = "human"|"ork"|"goblinoid"|"undead"|"daemon"|"construct"|"beast"|"other";
interface ExpressionBlock {
  key: ExpressionKey; name: string;        // name → "EXPRESSION — NAME:"
  short: string; shortNoTusks?: string;    // видовой read для безклыких видов
  block: string;                           // brows/mouth/jaw/narrative + STRICTLY FORBIDDEN (без носа)
  gaze: string; mood: string; moodSource: string;
  showsTeeth: boolean; mouthOpen: boolean; bestFor: string;
}
// ── ai/types/race-dossier.ts
const RACE_CANON_REV = 2;                  // ниже = запись устарела
interface RaceDossier { race: string; anatomy: string }   // anatomy ≤~30 слов / 240 симв.
interface RaceDossierEntry {
  race: string; key: string;               // key = raceKeyOf(race)
  dossier: RaceDossier; translated?: Partial<RaceDossier>; lang?: string;
  updatedAt: number;
  universe?: string | null;                // undefined = legacy → не доверяем
  canonRev?: number;
}
// ── ai/build-portrait-prompt.ts
PORTRAIT_PROMPT_MAX_CHARS = 6400;
GENERATION_KEY_HEX = "#80A080";
PORTRAIT_ART_W = 96;   PORTRAIT_ART_H = 80;      // игровой кадр библиотеки (bake)
PORTRAIT_GEN_W = 1024; PORTRAIT_GEN_H = 768;     // канвас генерации 4:3 1K
interface PortraitPromptContext {
  tone?; worldName?; worldDescription?; maxChars?; age?; gender?; race?;
  role?; klass?; gameNid?; raceDossier?;         // @deprecated: принимаются и игнорируются
}
// ── portrait-processing/canonical-species.ts (+ клиентское зеркало speciesKey/speciesLabel)
canonicalSpecies(raw?): string             // орфография/подвиды → один ключ; пусто → "human"
isHumanSpecies(raw?): boolean
// ── Character
interface Character {
  characterIdea: CharacterIdea; unitData: UnitData; portraitMetadata: PortraitMetadata;
  introducedInChapter?: number;
  characterIdea_translated?: Partial<CharacterIdea>; characterIdea_translated_lang?: string;
  appearanceDossier?: AppearanceDossier;
  appearanceDossier_translated?: Partial<AppearanceDossier>; appearanceDossier_lang?: string;
}
// ── types/events/event.ts
interface Event {
  name: string; trigger: TriggerEnum; level_nid: string | null;
  condition: []; commands: []; only_once: boolean; priority: number;
  _source: string[];                       // 🔑 движок исполняет именно это
  _source_original?: string[];             // английский канон
  _translations?: Record<string, string[]>;
}
// ── клиентские союзы, важные для контрактов API
type OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical";
type FillJsonOffsetsSource = "auto-frame" | "fallback" | "static";
```

---