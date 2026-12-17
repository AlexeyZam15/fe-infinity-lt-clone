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
"worldSummary": { "worldName": "...", "description": "...", "worldName_translated": "...", "description_translated": "..." },
"initialGameIdea": { "backstory": "...", "backstory_translated": "...", "characterIdeas": [], "plotDirections": [], "plotDirections_translated": [], "additionalNotes": "..." },
"previousChapterMusic": [["memories-of-green", "..."]],
"createdAt": "2026-12-07T10:00:00Z"
}
```

**`narrativeOverview`:** полный концепт от пользователя; источник правды для `genWorldSummary` и `genInitialGameIdea`;
🆕 передаётся как **постоянный blueprint кампании** в `genChapterIdea` — разбивается на нумерованные этапы и
используется для автоматической нарезки глав. Показывается на `GameDetailPage` в блоке «Story Overview»;
TEXT-колонка `narrative_overview`.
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
  🆕 Каждый персонаж также несёт: `characterIdea_translated` (+ `_lang`), `appearanceDossier` (+ `_translated`, `_lang`).
  🆕 **Волна 13: канон персонажа — только `characterIdea`.** `appearanceDossier` — **снапшот последнего случайного
  ролла внешности**, а не канон: он нужен для отображения и стабильного `promptHash`, но при `force`/`reroll`
  полностью отбрасывается (в промпт не подаётся). Исключения — `race` (sticky: лор → прошлый снапшот → LLM один раз)
  и `raceTraits` (дословная копия общего канона расы, одинаковая у всех её персонажей).
  🆕 **`appearanceDossier.portraitPrompt` НЕ является источником правды**: он пересобирается детерминированно
  (`normalizeGameDossiers`) при каждом чтении игры, поэтому старые сохранённые значения никогда
  не попадают ни в UI, ни в генерацию изображений. Формат — **одна строка** без блоков и переносов.
  🆕 **Поля досье плотные** (см. «🪖 Ростер всех юнитов»): кламп применяется при ролле, старые досье на чтении не режутся.
  🆕 Seed ролла в БД **не хранится** — только в логе и в ответе API (`seed`).
  **`/portrait-manager/assign` обновляет БД сам** (portrait_nid + portraitMetadata + usedPortraits).
  🆕 **Rename и БД:** `usedPortraits`/`characters[].portraitMetadata` освежаются ближайшим assign
  (в selection-режиме менеджер делает его сам сразу после rename); отображение на сайте корректно сразу,
  потому что карточки гидратируются из живого `units.json`.
- `deadCharacters` сервер исторически пишет как `{name, role}`; клиент резолвит tolerant
  (`characterNid || name || firstName`).

---

## 📊 Ключевые типы (TypeScript)

```typescript
// server/ai/types/world-summary.ts
interface WorldSummary {
worldName: string;
description: string;
worldName_translated?: string;      // display-only
description_translated?: string;    // display-only
}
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
worldSummary, chapterNumber, tone,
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
worldSummary; initialGameIdea; tone; chapterNumber;
usedPortraitsSoFar?; existingCharacters?; existingChapters?;
allDeadCharacters?; newlyDeadThisChapter?;
choiceQuestion?; playerChoice?;
onProgress?; previousChapterMusic?;
chapterPrompt?;
nonlinear?: boolean;
approvedIdea?: ChapterIdea;             // 🆕 утверждённый драфт (явный обход store)
}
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
blinkingOffset: [number, number]; smilingOffset: [number, number];
staticPortrait?: boolean;              // 🆕 выводится сервером из размера PNG (≠128×112)
}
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
// 🆕 server/ai/types/appearance-dossier.ts (волна 13)
// LLM-схема = 14 плотных визуальных полей (без portraitPrompt); полный тип добавляет промпт.
// Досье = СНАПШОТ последнего случайного ролла; race — sticky, raceTraits — общий канон расы.
interface AppearanceDossier {
summary: string;
race?: string;                      // 🆕 имя вида: лор → прошлый снапшот → LLM один раз
raceTraits?: string;                // 🆕 ДОСЛОВНАЯ копия RaceDossier.anatomy (общая для всей расы)
face: string;
expression?: string;                // 🆕 взгляд/рот/эмоция (поза 3/4-left задаётся сервером)
build: string; skin: string; hair: string; eyes: string;
clothing: string; accessories: string; distinctiveFeatures: string;
palette: string;                    // ровно 6 записей "#RRGGBB name"
vibe: string;
portraitPrompt: string;             // 🆕 детерминированный, ОДНА СТРОКА (build-portrait-prompt.ts)
}
// 🆕 server/ai/types/race-dossier.ts — общий канон расы (только анатомия)
interface RaceDossier {
race: string;                       // каноническое имя вида, 1-3 слова
anatomy: string;                    // одна строка ≤~28 слов: череп/челюсть/бровь/уши/нос/зубы/шея/плечи + шкура вида
}
interface RaceDossierEntry {
race: string; key: string;          // key = raceKeyOf(race): 'Ork (Warboss)' → 'ork'
dossier: RaceDossier;
translated?: Partial<RaceDossier>;
lang?: string;
updatedAt: number;
}
// 🆕 server/ai/gen-appearance-dossier.ts — публичный API
genAppearanceDossier({
characterIdea, unitDesc?, worldName?, worldDescription?, tone?, targetLanguage?, gameNid?,
knownRace?,                         // 🆕 имя расы из прошлого снапшота (sticky)
}): Promise<{ dossier; dossierTranslated?; lang?; seed? }>
refreshDossierSnapshot({ dossier, characterIdea?, unitDesc?, gameNid?, worldName?, worldDescription?, tone?, targetLanguage? })
: Promise<{ dossier; changed; translatedPatch? }>   // 🆕 без LLM, вместо backfillDossierRace
translateDossierFields(dossier, lang?): Promise<Partial<AppearanceDossier> | undefined>
rollAppearance(): { seed: string; directives: string[] }             // 🆕 crypto-seed + mulberry32
collectAppearanceConstraints(characterIdea?, unitDesc?): string[]    // 🆕 только явные факты внешности
speciesTraitsFromCanon(canon?): string                               // 🆕 кламп anatomy под raceTraits
// Character (финальный)
interface Character {
characterIdea: CharacterIdea;
unitData: UnitData;
portraitMetadata: PortraitMetadata;
introducedInChapter?: number;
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
worldSummary?: WorldSummary;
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
// client: 🆕 AppearanceDossier зеркалит серверный (race/raceTraits/expression опциональны —
// у старых досье их нет); интерфейс RaceDossier с клиента УДАЛЁН в волне 13.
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
}
interface PortraitSelectionTarget {
unitNid: string; unitName: string; gameNid: string; directory: string;
currentPortraitNid?: string;
onAssigned: (portraitNid: string) => void;
onCancel?: () => void;
}
interface DossierEditorApi {
form: FormState; set: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
jsonText: string; setJsonText: (v: string) => void; applyJson: () => void;
previewUrl: string | null; dims: ImageDims | null; setDims: (d: ImageDims | null) => void;
loadingImage: boolean;
picking: boolean;
hasImageBase64: boolean;
autoFraming: boolean; autoFrame: () => void;
submit: () => void; submitting: boolean; cancel: () => void;
pickImage: () => void; onFile: (file: File) => void; onPreviewError: () => void;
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

---