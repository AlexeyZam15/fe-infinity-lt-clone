## 🗄️ База данных (SQLite)

**Файл:** `server/db/games.ts`

```json
{
"nid": "orc-warlord-cycle",
"title": "Цикл Орочьего Варлорда",
"originalTitle": "Orc Warlord Cycle",
"directory": "_orc-warlord-cycle.ltproj",
"description": "A comedic tactical RPG set in the Warhammer 40k wilderness...",
"narrativeOverview": "История рассказывает о карьерном пути орка...",
"tone": "Comedic, Epic Adventure, Wilderness",
"chapters": [],
"characters": [],
"usedPortraits": [],
"deadCharacters": [],
"worldSummary": { "worldName": "...", "description": "...", "universe": "Warhammer 40,000", "worldName_translated": "...", "description_translated": "..." },
"initialGameIdea": { "backstory": "...", "backstory_translated": "...", "characterIdeas": [], "plotDirections": [], "plotDirections_translated": [], "additionalNotes": "..." },
"previousChapterMusic": [["memories-of-green", "..."]],
"createdAt": "2026-12-07T10:00:00Z"
}
```

**`narrativeOverview`:** полный концепт от пользователя; источник правды для `genWorldSummary` и `genInitialGameIdea`;
🆕 передаётся как **постоянный blueprint кампании** в `genChapterIdea` — разбивается на нумерованные этапы и
используется для автоматической нарезки глав. Показывается на `GameDetailPage` в блоке «Story Overview»;
TEXT-колонка `narrative_overview`.
🆕 **`worldSummary.universe` — канон сеттинга/франшизы** («Warhammer 40,000», «Fallout», «Middle-earth (Tolkien)»…).
Отдельная сущность, а не примесь в тексте: задаётся при создании игры (`body.universe`) либо выводится
детерминированно (`resolveUniverse` / `detectUniverse` по концепту, миру и тону) и **перезаписывается сервером**
поверх ответа LLM. Хранится внутри JSON-блоба `world_summary` → **новой колонки и миграции БД НЕТ**,
`db/games.ts` не менялся. Поле автоматически доезжает до всех генераторов, получающих `worldSummary` целиком
(`genInitialGameIdea`, `genChapterIdea`); строковые консьюмеры (`genRaceDossier`, `genAppearanceDossier`) получают
его отдельным параметром либо резолвят детектом.
🆕 **Lazy-бэкфилл старых игр:** `create-next-chapter.ts` и `/appearance-dossier` дозаливают пустой
`worldSummary.universe` при первом касании (`insertGame`, без LLM и без реролла лица). Чип вселенной появляется
в World & Lore. 🆕 **Волна 15:** устаревший канон расы (legacy без штампа `universe`/`canonRev`, другая вселенная
или старая ревизия) перегенерируется **автоматически** при первом касании `/appearance-dossier` и применяется
ко всей расе — ручной `forceRace` больше не обязателен.
**`nid` vs `title`:** `nid`/`directory` строятся из `originalTitle` через `sluggify()`; `title` — на языке пользователя.
**Checkpoint'ы фазы 1** пишутся в БД сразу после каждого шага (`worldSummary`, `previousChapterMusic`,
`initialGameIdea`) — это и есть основа для Resume.
**Что важно про содержимое глав/персонажей:**

- `chapters[].level.units` хранит **всех** юнитов уровня, включая дженериков (`klass`, `faction`, `level`, `team`,
  `starting_items`, `generic: true`) — клиентский ростер Generic Forces строится прямо из БД.
- `chapters[].enemyFaction` (nid/name/desc/icon_nid) сохраняется — используется для подписи фракций дженериков
  и 🆕 для отображения имени/описания фракции в карточке персонажа.
- `chapters[].idea` содержит **полную** `ChapterIdea` включая `conceptBeats`, `battleBeats`, `castOverrides`,
  `campaignStageIndexes`, `victoryCondition`, `loadoutPolicy`, `economyPolicy`, `initiationTrial` — всё это
  видно при последующих генерациях и на сайте в review-фазе.
- `characters[]` — **снапшот на момент генерации**: `unitData`/`portraitMetadata` могут расходиться с живым
  `units.json` после переназначения портрета/класса в редакторе. Отображение лечится гидратацией через `/game-roster`
  (БД не перезаписывается гидратацией — она остаётся каноном для генерации следующих глав).
  🆕 Каждый персонаж также несёт: `characterIdea_translated` (+ `_lang`), `appearanceDossier` (+ `_translated`, `_lang`),
  `introducedInChapter` (глава первого появления; пишется `mergeCharacters`).
  🆕 **Канон персонажа — только `characterIdea`.** `appearanceDossier` — **снапшот последнего случайного
  ролла внешности**, а не канон: он нужен для отображения и стабильного `promptHash`, но при `force`/`reroll`
  полностью отбрасывается (в промпт не подаётся). Исключения — `race` (sticky: лор → прошлый снапшот → LLM один раз)
  и `raceTraits` (дословная копия общего канона расы, одинаковая у всех её персонажей).
  🆕 **`appearanceDossier.portraitPrompt` НЕ является источником правды**: он пересобирается детерминированно
  (`normalizeGameDossiers`) при каждом чтении игры, поэтому старые сохранённые значения никогда
  не попадают ни в UI, ни в генерацию изображений. Формат — 🆕 **блочный канон v20.3** (opening / LIGHTING /
  EYES / EXPRESSION / Subject / SKIN TONE / DETAILS / RENDERING, блоки через пустую строку).
  🆕 **Поля досье** (см. «🪖 Ростер всех юнитов»): кламп применяется при ролле, старые досье на чтении не режутся;
  `expression` хранит **имя блока библиотеки + короткий read** (🆕 блок выбирается LLM под характер, ролл/hash —
  fallback; read видовой — безклыкий вид не читает «tusks»), `eyes` — **только посадку**, `accessories` —
  **только головной убор**, `palette` — **6–8** именованных muted-тонов, `raceTraits` — ≤240 симв.
  🆕 **`summary` санитайзер** (`sanitizeDossierSummary`, волна 15): на освежении/ролле приводит legacy-строки к
  канону v20.3 — «glowing/amber eyes» → «dark eyes», предметы вырезаются, размерный эпитет снимается при конфликте
  с биологией вида, осиротевшая запятая перед точкой убирается. Идемпотентно, без LLM; `promptHash` не меняется.
  🆕 Seed ролла в БД **не хранится** — только в логе и в ответе API (`seed`).
  **`/portrait-manager/assign` обновляет БД сам** (portrait_nid + portraitMetadata + usedPortraits).
  🆕 **Rename и БД:** `usedPortraits`/`characters[].portraitMetadata` освежаются ближайшим assign
  (в selection-режиме менеджер делает его сам сразу после rename); отображение на сайте корректно сразу,
  потому что карточки гидратируются из живого `units.json`.
  🆕 **Бэкапилл новых полей и БД (волна 16):** `backfill-portrait-metadata.ts` читает `getAllGames()` и для персонажей
  с `appearanceDossier` детерминированно добирает `portraitMetadata.species` (← `dossier.race` || `"human"`),
  `facialExpression` (← read из `dossier.expression`, часть после «—») и `skinColor` (← первый тон `dossier.skin`);
  `insertGame` вызывается только при реальных изменениях. Библиотечные записи бэкапиллятся через оверлей +
  checkpoint (см. «🎨 Портреты: конвейеры» → «Конвейер 5»).
- `deadCharacters` сервер исторически пишет как `{name, role}`; клиент резолвит tolerant
  (`characterNid || name || firstName`).

---

## 📊 Ключевые типы (TypeScript)

```typescript
// server/ai/types/world-summary.ts
interface WorldSummary {
worldName: string;
description: string;
universe?: string;                  // 🆕 КАНОН сеттинга («Warhammer 40,000»); сервер фиксирует детерминированно
worldName_translated?: string;      // display-only
description_translated?: string;    // display-only
}
// 🆕 server/ai/universe-canon.ts — канон франшизы (чистый модуль: без IO, без LLM, без импортов проекта)
type UniverseKey =
| "warhammer40k" | "warhammerFantasy" | "ageOfSigmar" | "fireEmblem" | "fallout"
| "starWars" | "starTrek" | "tolkien" | "cyberpunk" | "dnd" | "warcraft" | "souls"
| "massEffect" | "halo" | "custom" | "generic";
type CanonScope = "world" | "cast" | "species" | "appearance" | "chapter";
interface UniverseCanon {
key: UniverseKey;
label: string;                      // каноническое имя → лежит в worldSummary.universe
test: RegExp;                       // маркеры детекта (Imperium/Armageddon/Goff/waaagh/promethium…)
species: string;                    // биология видов (для genRaceDossier)
cast: string;                       // фракции, ранги, валюта, вера
gear: string;                       // материалы, снаряга, фактуры
palette: string;                    // палитра-подсказка (muted CRT)
forbidden: string;                  // жёсткие «нельзя»
}
detectUniverse(...texts: (string|undefined)[]): UniverseCanon | null
resolveUniverse(explicit?: string, ...texts: (string|undefined)[]): UniverseCanon | null
universeCanonBlock(canon: UniverseCanon|null|undefined, scope: CanonScope): string  // "" если не определена
universeLabel(canon?: UniverseCanon|null): string                                   // "—" если нет
// ENGINE_NOTE в каждом блоке: классы/типы оружия/предметы/статы остаются ванильными FE8 —
// вселенная меняет лор, виды, фракции, имена, материалы и арт, но не список классов движка.
// server/ai/types/initial-game-idea.ts (zod, characterIdeas.min(3))
interface InitialGameIdea {
backstory: string;
backstory_translated?: string;
characterIdeas: CharacterIdea[];    // 🆕 4-7, ОБЯЗАТЕЛЬНО с 'ally', БЕЗ 'boss'
plotDirections: string[];
plotDirections_translated?: string[];
additionalNotes?: string;
additionalNotes_translated?: string;
}
// server/ai/types/character-idea.ts (zod)
interface CharacterIdea {
firstName: string; fullName: string;
gender: "male" | "female";
personality: string; affinity: Affinity; classDirection: string;
age: "child" | "young adult" | "mature adult" | "elderly";
backstory: string; firstSeenAs: FirstSeenAs;
role?: string;                      // 🆕 нарративная роль (не класс и не firstSeenAs); была только на клиенте
physicalDescription: string; inGameDescription: string; deathQuote: string;
}
// ⚠️ describe схемы больше НЕ говорит «Must be human» — вид задаётся каноном вселенной и лором.
// server/ai/types/chapter-idea.ts
interface ConceptBeat {
beat: string;                                              // Атомарное требование
kind: "scene" | "character" | "mechanic" | "setting" | "reward" | "tone";
where: "intro" | "battle" | "outro" | "battleBeat" | "cast" | "initiationTrial";
status: "covered" | "adapted" | "dropped";
note?: string;                                             // Причина для adapted/dropped
}
interface BattleBeat {
nid: string;                                               // e.g. "first_trophy"
when: "battle_start" | "turn" | "after_combat" | "enemy_death";
turn?: number;                                             // только при when="turn"
participants: string[];                                    // firstNames
scene: string;                                             // 1-3 предложения
itemAction?: "none" | "give" | "take";
itemNid?: string;                                          // Ванильный FE8 nid
itemOwner?: string;                                        // Кто получает/теряет
}
interface InitiationTrial {
mentorFirstName: string;                                   // Дружественный NPC
description: string;
where: "intro" | "battle" | "outro";
outcome: string;
}
interface CastOverride {
firstName: string;                                         // Из initial roster
firstSeenAs: FirstSeenAs;
reason: string;
}
interface LoadoutPolicy {
weaponlessStart?: string[];                                // firstNames без оружия
scavengeWeaponInBattle?: boolean;
}
interface EconomyPolicy {
currency?: "gold" | "teeth" | "none";
grantMoney?: number;
openMarket?: boolean;
convoy?: boolean;
}
type VictoryCondition = "defeat_boss" | "rout_all_enemies" | "survive_turns" |
"protect_unit" | "seize_tile" | "reach_tile";
interface ChapterIdea {
title: string; intro: string; battle: string; outro: string;
boss: CharacterIdea;                       // firstSeenAs='boss'
newPlayableUnits?: CharacterIdea[];
newNonBattleCharacters?: CharacterIdea[];
enemyFaction: EnemyFaction;                // nid, name, desc, icon_nid
endOfChapterChoice?: { displayText: string; options: string[] };
// 🆕 Верность концепту
conceptBeats?: ConceptBeat[];
battleBeats?: BattleBeat[];
initiationTrial?: InitiationTrial;
castOverrides?: CastOverride[];
campaignStageIndexes?: number[];
victoryCondition?: VictoryCondition;
surviveTurns?: number;
loadoutPolicy?: LoadoutPolicy;
economyPolicy?: EconomyPolicy;
// 🆕 Display-only перевод
displayTranslation?: ChapterDisplayTranslation;
}
// ChapterIdeaWithTranslationSchema = ChapterIdeaSchema.extend({ displayTranslation: ...optional() })
interface ChapterDisplayTranslation {
title: string; intro: string; battle: string; outro: string;
boss?: { role?: string; personality?: string };
enemyFaction?: { name?: string; desc?: string };
newPlayableUnits?: { firstName: string; role?: string; personality?: string }[];
newNonBattleCharacters?: { firstName: string; role?: string }[];
endOfChapterChoice?: { displayText: string; options: string[] };
// 🆕 Новые блоки переводятся в том же объекте
battleBeats?: { nid: string; scene: string }[];
initiationTrial?: { description: string; outcome: string };
castOverrides?: { firstName: string; reason: string }[];
conceptBeats?: { beat: string; note?: string }[];
}
// server/ai/gen-chapter-idea.ts — параметры
genChapterIdea({
worldSummary, chapterNumber, tone,   // 🆕 вселенная берётся из worldSummary.universe (scope=chapter)
initialGameIdea?, previousChapterIdeas?, allDeadCharacters?, newlyDeadThisChapter?,
choiceQuestion?, playerChoice?,
chapterPrompt?,      // PRIMARY BLUEPRINT от пользователя
targetLanguage?,     // включает displayTranslation
feedback?,           // правки для re-draft
nonlinear?,          // линейность главы
narrativeOverview?,  // 🆕 CAMPAIGN BLUEPRINT (автоматически из game.narrativeOverview)
}): Promise<ChapterIdea>
// server/ai/gen-chapter/types.ts
interface GenChapterParams {
projectNameEndingInDotLtProj?: string;  // для resolveKlassNid
worldSummary; tone; chapterNumber;
initialGameIdea?: InitialGameIdea;      // 🆕 ОПЦИОНАЛЬНО: incomplete-игра живёт без начальной идеи
usedPortraitsSoFar?; existingCharacters?; existingChapters?;
allDeadCharacters?; newlyDeadThisChapter?;
choiceQuestion?; playerChoice?;
onProgress?; previousChapterMusic?;
chapterPrompt?;
nonlinear?: boolean;
approvedIdea?: ChapterIdea;             // 🆕 утверждённый драфт (явный обход store)
}
// 🆕 gen-chapter.ts: при отсутствии initialGameIdea используется пустая база
// { backstory: "", characterIdeas: [], plotDirections: [] } — каст целиком из ChapterIdea.
interface GenChapterResult { chapter: Chapter; usedPortraits: string[]; musicToCopy: string[] }
// server/ai/lib/llm-call-cache.ts
interface LlmCacheContext {
gameNid: string;
chapterNumber: number;
promptKey: string;   // trim(chapterPrompt) + [linearity:linear|nonlinear]
}
// server/ai/lib/approved-draft-store.ts
interface ApprovedDraft {
projectName: string;
chapterNumber: number;
idea: ChapterIdea;
draftTextOriginal: string;
draftText: string;
narrativeOverview?: string;            // концепт кампании (для fallback)
savedAt: string;
}
// server/types/portraits/portrait-metadata.ts
interface PortraitMetadata {
originalName: string;
gender: "male" | "female";
age: "child" | "young adult" | "mature adult" | "elderly";
species?: string; skinColor?: string;
hairColor: string; eyeColor: string; vibe: string; clothing: string;
headgear?: string; facialHair?: string; accessories?: string; distinctiveFeatures?: string;
// 🆕 волна 16: что делает лицо (брови/рот/read, 2-6 слов). Заполняют vision Fill JSON
// и бэкапилл (из описания портрета / из appearanceDossier). В эмбеддинг-текст строка
// `Facial Expression:` дописывается ТОЛЬКО при наличии поля → старые векторы валидны.
facialExpression?: string;
blinkingOffset: [number, number]; smilingOffset: [number, number];
staticPortrait?: boolean;              // 🆕 выводится сервером из размера PNG (≠128×112)
}
// 🆕 Семантика species/skinColor после волны 16: vision Fill JSON и бэкапилл пишут species
// ВСЕГДА ("human" для людей — синонимы нормализуются серверным canonical-species.ts);
// skinColor = реальный видимый тон (человеческие тона больше не вырезаются). Legacy-записи
// могут не иметь этих полей — читатели трактуют отсутствие species как "human".
// 🆕 При Save & assign сгенерированного портрета: eyeColor = "dark" (глаза залочены),
// headgear = dossier.accessories (только головной убор), аксессуары в поле accessories не пишутся.
// server/types/character/unit-data.ts
type WeaponExperience = [boolean, number, number]; // [Usable, Starting Exp, Max Exp=251]
// Ранги: E=1, D=31, C=71, B=121, A=181, S=251
interface UnitData {
nid: string; name: string; desc: string;
variant: string | null;             // null = male, "Female" = female
level: number; klass: string; tags: string[];   // Boss tag у боссов
bases: StatValues; growths: StatValues;
starting_items: [string, boolean][];
wexp_gain: Record<string, WeaponExperience>;
affinity: Affinity | null;
portrait_nid: string;
stat_cap_modifiers?: Record<string, number>;
}
// 🆕 server/ai/types/appearance-dossier.ts (v20.3 + волна 15)
// LLM-схема = 14 визуальных полей (без portraitPrompt); полный тип добавляет промпт.
// Досье = СНАПШОТ последнего случайного ролла; race — sticky, raceTraits — общий канон расы.
// 🆕 expression выбирается LLM под характер (ролл/hash — fallback); read видовой.
interface AppearanceDossier {
summary: string;
race?: string;                      // имя вида: лор → прошлый снапшот → LLM один раз
raceTraits?: string;                // ДОСЛОВНАЯ копия RaceDossier.anatomy (общая для всей расы, ≤240 симв.)
face: string;
expression?: string;                // 🆕 "ИМЯ БЛОКА — read"; блок выбран под характер (8 блоков библиотеки)
build: string; skin: string; hair: string;
eyes: string;                       // 🆕 ТОЛЬКО посадка (setting): глаза залочены — тёмный круг без бликов
clothing: string;
accessories: string;                // 🆕 ТОЛЬКО головной убор / украшение на голове и ушах
distinctiveFeatures: string;        // 🆕 метки на ПРАВОЙ скуле/виске, вне глаз, широкими кластерами
palette: string;                    // 🆕 6–8 записей "#RRGGBB name" (muted CRT); всего 14 цветов в кадре
vibe: string;
portraitPrompt: string;             // 🆕 детерминированный БЛОЧНЫЙ EN-канон v20.3
}
// 🆕 server/ai/portrait-expression-library.ts — библиотека EXPRESSION-блоков v20.3 + волна 15
type ExpressionKey =
| "BURNING_FURY" | "DEAD_EMPTINESS" | "SORROWFUL_COLD_RESOLVE"
| "CONTENTED_SATISFACTION" | "FEROCIOUS_BATTLE_GRIN" | "CUNNING_GREEDY_SMIRK"
| "PROUD_CONTEMPT" | "NERVOUS_FEAR";                    // 🆕 +2 архетипа (надменные / трусливые)
type RaceFamily = "human" | "ork" | "goblinoid" | "undead" | "daemon" | "construct" | "beast" | "other";
interface ExpressionBlock {
key: ExpressionKey;
name: string;                       // попадает в "EXPRESSION — NAME:"
short: string;                      // ≤12 слов для поля досье и карточки
shortNoTusks?: string;              // 🆕 видовой read для безклыких видов (человек не «с бивнями»)
block: string;                      // brows + mouth + jaw + narrative + STRICTLY FORBIDDEN (форму носа НЕ диктует)
gaze: string;                       // финальная gaze-фраза блока EYES (форму глаз НЕ меняет)
mood: string; moodSource: string;   // настроение для LIGHTING (всегда из выражения/цвета)
showsTeeth: boolean;
mouthOpen: boolean;                 // 🆕 формулировка клыков зависит от того, открыт рот
bestFor: string;                    // 🆕 подсказка модели: каким персонажам блок подходит
}
resolveExpressionKey(raw, race, seed?, fallbackKey?): ExpressionKey   // fallback из взвешенного видового пула
renderExpressionBlock(key, family, gender?, hasTusks?): string        // клыки ПЕРЕД списком запретов
expressionFieldFor(key, hasTusks?): string;                           // 🆕 видовой read
expressionPoolFor(family): ExpressionKey[];                           // 🆕 все 8 блоков доступны всем расам
preferredExpressionPoolFor(family): ExpressionKey[];                  // 🆕 взвешенный fallback-пул
expressionMenu(): string;                                             // 🆕 меню выбора для промпта
raceFamilyOf(race?): RaceFamily;    isMonsterFamily(family): boolean
hasPermanentTusks(family, ...texts): boolean                    // 🆕 гоблиноид НЕ наследует бивни; понимает «no tusks»
alignBuildToSpecies(build, family): string                      // грот не получает шею быка
skinExclusionsFor / skinFallbackFor / speciesUndertoneFor / eyeSettingFallbackFor (family): string
// 🆕 server/ai/types/race-dossier.ts — общий канон расы (только анатомия) + штамп вселенной
const RACE_CANON_REV = 2;             // 🆕 ревизия правил/промпта; ниже = запись устарела
interface RaceDossier {
race: string;                       // каноническое имя вида, 1-3 слова
anatomy: string;                    // одна строка ≤~30 слов / 240 симв.: череп/челюсть/бровь/уши/нос/зубы/шея/плечи + шкура вида
}
interface RaceDossierEntry {
race: string; key: string;          // key = raceKeyOf(race): 'Ork (Warboss)' → 'ork', 'Gretchin' → 'grot'
dossier: RaceDossier;
translated?: Partial<RaceDossier>;
lang?: string;
updatedAt: number;
universe?: string | null;           // 🆕 штамп вселенной (label; null = франшиза не определена; undefined = legacy)
canonRev?: number;                  // 🆕 RACE_CANON_REV на момент записи
}
// 🆕 server/ai/race-dossier-store.ts — вселенной-осознанный кэш
raceKeyOf(race?): string                                   // + алиасы gretchin/gretchen → grot, ork-boy/ork-nob → ork
getCachedRaceEntry(gameNid?, race?, universe?): RaceDossierEntry | undefined   // только свежая запись
getStoredRaceEntry(gameNid?, race?): RaceDossierEntry | undefined              // 🆕 сырая запись (фоллбэк)
getCachedRaceDossier(gameNid?, race?, universe?): RaceDossier | undefined
noteGameUniverse(gameNid, universe: string|null): void     // 🆕 фиксирует вселенную игры в файле кэша
putRaceEntry(gameNid, race, entry): void                   // атомарная запись (tmp+rename)
// 🆕 server/ai/build-portrait-prompt.ts — публичные константы и API (v20.3)
PORTRAIT_PROMPT_MAX_CHARS = 6400;                 // блочный канон длиннее однострочного (3200)
GENERATION_KEY_HEX = "#80A080";                   // точный COLORKEY движка
PORTRAIT_ART_W = 96;  PORTRAIT_ART_H = 80;        // игровой кадр библиотеки (bake)
PORTRAIT_GEN_W = 1024; PORTRAIT_GEN_H = 768;      // 🆕 канвас генерации 4:3 1K
interface PortraitPromptContext {
tone?; worldName?; worldDescription?; maxChars?;
age?; gender?;                      // 🆕 из characterIdea — строка Subject и адаптация блока
race?;                              // явное имя вида (иначе dossier.race)
role?; klass?; gameNid?; raceDossier?;   // @deprecated: принимаются и игнорируются
}
buildPortraitPrompt(dossier, ctx?): string        // блоки через "\n\n"; фикс-блоки не режутся
promptContextForCharacter(character?, game?): PortraitPromptContext
sanitizeEyeSetting(raw): string                   // 🆕 только посадка глаз
stripPropPhrases(raw): string                     // 🆕 вырезает упоминания предметов (бюст-онли)
normalizeAppearanceDossier(dossier, tone?, worldName?, worldDescription?, opts?): AppearanceDossier
normalizeGameDossiers<T>(game: T): T              // на границе чтения БД, чисто и синхронно
// 🆕 server/ai/gen-appearance-dossier.ts — публичный API
genAppearanceDossier({
characterIdea, unitDesc?, worldName?, worldDescription?, tone?, targetLanguage?, gameNid?,
knownRace?,                         // имя расы из прошлого снапшота (sticky)
universe?,                          // 🆕 канон вселенной (иначе детект по миру/описанию/тону)
}): Promise<{ dossier; dossierTranslated?; lang?; seed? }>
refreshDossierSnapshot({ dossier, characterIdea?, unitDesc?, gameNid?, worldName?, worldDescription?, tone?, targetLanguage?, universe? })
: Promise<{ dossier; changed; translatedPatch? }>   // без LLM; 🆕 нормализует expression/summary, universe-фильтр кэша
translateDossierFields(dossier, lang?): Promise<Partial<AppearanceDossier> | undefined>
rollAppearance(race?, universeKey?): { seed; directives; expressionKey }   // 🆕 expressionKey = fallback
collectAppearanceConstraints(characterIdea?, unitDesc?): string[]    // только явные факты внешности
speciesTraitsFromCanon(canon?): string                               // кламп anatomy под raceTraits (≤240)
sanitizeDossierSummary(raw, race?, raceTraits?): string              // 🆕 legacy-summary → канон v20.3 (без LLM)
pickExpressionForCharacter({ characterIdea, unitDesc?, race?, raceTraits?, face?, current?, universe? })
: Promise<{ key; field; reason }>                                    // 🆕 LLM выбирает только выражение
repickExpression({ dossier, characterIdea, unitDesc?, worldName?, worldDescription?, tone?, targetLanguage?, universe? })
: Promise<{ dossier; changed; key; reason; translatedPatch? }>       // 🆕 меняет ТОЛЬКО expression
attachAppearanceDossiers(characters, ctx /* + universe? */): Promise<number>
// 🆕 server/ai/gen-race-dossier.ts
genRaceDossier({ race, worldName?, worldDescription?, tone?, universe? }): Promise<RaceDossier>
ensureRaceDossier({ gameNid, race, worldName?, worldDescription?, tone?, targetLanguage?, force?, universe? })
: Promise<RaceDossierEntry | null>   // 🆕 кэш свежий только при совпадении universe+canonRev; устаревший перегенерируется сам
// 🆕 server/portrait-processing/canonical-species.ts (волна 16) — канонический ключ вида
canonicalSpecies(raw?): string       // trim+lowercase, скобки-подвиды и хвосты после ","/";" отброшены,
// таблица алиасов (ork/orcs/ork-boy→"orc", gretchin→"grot", human-синонимы→"human"), пусто→"human"
isHumanSpecies(raw?): boolean
// client/src/routes/portrait-manager/helpers.ts (волна 16) — зеркало для фильтра
speciesKey(raw?): string             // тот же канонический ключ на клиенте
speciesLabel(key): string            // "human" → "human (incl. unspecified)"
// Character (финальный)
interface Character {
characterIdea: CharacterIdea;
unitData: UnitData;
portraitMetadata: PortraitMetadata;
introducedInChapter?: number;       // 🆕 есть и на сервере (пишет mergeCharacters), не только на клиенте
characterIdea_translated?: Partial<CharacterIdea>;
characterIdea_translated_lang?: string;
appearanceDossier?: AppearanceDossier;
appearanceDossier_translated?: Partial<AppearanceDossier>;
appearanceDossier_lang?: string;
}
// client/src/types/game.ts
interface Game {
nid: string; title: string; originalTitle?: string; directory: string;
description: string; narrativeOverview?: string; tone: string;
chapters: Chapter[]; characters: Character[]; usedPortraits: string[];
worldSummary?: WorldSummary;        // 🆕 включая universe
initialGameIdea?: InitialGameIdea;
deadCharacters?: DeadCharacterRecord[];
previousChapterMusic?: string[][];
}
// client: CharacterIdea с индексной сигнатурой
interface CharacterIdea {
firstName: string; fullName?: string;
gender: "male" | "female"; age?: string;
personality?: string; role?: string; description?: string;
backstory?: string; motivation?: string;
firstSeenAs?: FirstSeenAs; affinity?: string; classDirection?: string;
physicalDescription?: string; inGameDescription?: string; deathQuote?: string;
[key: string]: any;
}
// client: 🆕 AppearanceDossier зеркалит серверный v20.3 (race/raceTraits/expression опциональны —
// у старых досье их нет); интерфейс RaceDossier с клиента УДАЛЁН.
// client: AppearanceEntry в CharactersPanel = { dossier, translated }
// client: tolerant DeadCharacterRecord
interface DeadCharacterRecord {
characterNid?: string; firstName?: string; name?: string; role?: string;
chapter?: number; cause?: string;
}
// client: Chapter дополнен фракцией и идеей
interface EnemyFactionInfo { nid: string; name: string; desc?: string; icon_nid?: string }
interface Chapter {
number; title; level; events;
newCharacters?: Character[];
enemyFaction?: EnemyFactionInfo;
idea?: ChapterIdea;             // 🆕 полная идея главы
tilemap?;
}
// client: 🆕 типы ростера (GET /game-roster)
type WeaponExperienceTuple = [boolean | number, number, number];
interface ClassInfo {
nid: string; name: string; desc?: string; tier?: number;
movement_group?: string | null; max_level?: number;
bases?: Record<string, number>; growths?: Record<string, number>; max_stats?: Record<string, number>;
wexp_gain?: Record<string, WeaponExperienceTuple>;
learned_skills?: [number, string][];
promotes_from?: [string] | string[] | null; turns_into?: string[];
tags?: string[]; icon_nid?: string | null; icon_index?: [number, number];
}
interface GameRoster {
units: UnitData[];
classes: ClassInfo[];
portraits?: Record<string, PortraitMetadata>;
}
// client: 🆕 типы менеджера портретов
interface PortraitEntry {
metadata: PortraitMeta;
hasImage: boolean; hasVector: boolean; inTsSource: boolean; inCheckpoint: boolean;
addedAt?: string | null;
imageMtimeMs?: number | null;
}
interface PortraitSelectionTarget {
unitNid: string; unitName: string; gameNid: string; directory: string;
currentPortraitNid?: string;
onAssigned: (portraitNid: string) => void;
onCancel?: () => void;
}
// 🆕 волна 16: источники offsets
type OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical";
type FillJsonOffsetsSource = "auto-frame" | "fallback" | "static";
interface AutoFrameResponse {
success: boolean;
blinkingOffset?: [number, number]; smilingOffset?: [number, number];
staticPortrait?: boolean;
blinkSource?: OffsetSource; mouthSource?: OffsetSource; notes?: string[];   // 🆕
error?: string;
}
interface FillJsonResponse {
success: boolean;
metadata?: PortraitMeta;            // ПОЛНАЯ мета (все поля + offsets + staticPortrait)
filled?: string[]; atlas?: boolean; staticPortrait?: boolean;
width?: number; height?: number; imageCount?: number;
blinkingOffset?: [number, number]; smilingOffset?: [number, number];  // 🆕 дубль на верхнем уровне
offsetsSource?: FillJsonOffsetsSource;                                 // 🆕 откуда числа
note?: string; warnings?: string[]; error?: string;
}
interface DossierEditorApi {
form: FormState; set: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
jsonText: string; setJsonText: (v: string) => void; applyJson: () => void;
previewUrl: string | null; dims: ImageDims | null; setDims: (d: ImageDims | null) => void;
loadingImage: boolean;
picking: boolean;
hasImageBase64: boolean;
autoFraming: boolean; autoFrame: () => void;
fillJson: () => void; fillingJson: boolean;          // 🆕 волна 16
jsonFillToken: number; jsonFillNote: string | null;  // 🆕 волна 16 (плашка + авто-переключение на JSON-таб)
submit: () => void; submitting: boolean; cancel: () => void;
pickImage: () => void; onFile: (file: File) => void; onPreviewError: () => void;
}
// client: FormState (волна 16: + facialExpression)
interface FormState {
originalName: string; gender: "male" | "female"; age: PortraitMeta["age"];
species: string; skinColor: string; hairColor: string; eyeColor: string;
facialExpression: string;                     // 🆕
vibe: string; clothing: string; distinctiveFeatures: string;
headgear: string; facialHair: string; accessories: string;
blinkX: string; blinkY: string; smileX: string; smileY: string;
}
// server/types/events/event.ts
interface Event {
name: string;
trigger: TriggerEnum;
level_nid: string | null;
condition: [];
commands: [];
only_once: boolean;
priority: number;
_source: string[];                  // 🔑 движок исполняет именно это
_source_original?: string[];        // английский канон (источник для повторного перевода)
_translations?: Record<string, string[]>;
}
```