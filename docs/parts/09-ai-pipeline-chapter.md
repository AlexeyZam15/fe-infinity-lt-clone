## 🧠 AI Pipeline: создание игры (Вариант B)

Две фазы: автоматическая подготовка мира и генерация пролога по клику.

```text
=== ФАЗА 1: _runGameCreationPipeline (routes/create-game.ts) ===
0. INITIALIZE_PROJECT   slug/NID/путь из originalTitle; insertGame с chapters: [], characters: []
   UNIVERSE CANON       resolveUniverse(body.universe | resume.worldSummary.universe, worldDescription,
                        tone, projectName) — детерминированно, без LLM
1. CREATE_WORLD         worldDescription = narrativeOverview || description; UNIVERSE CANON (scope=world);
                        поле universe перезаписывается сервером (canon.label) → checkpoint worldSummary
2–3. MUSIC              choose-top-level-music.ts → checkpoint previousChapterMusic = [topLevelMusics]
4. GENERATE_STORYLINE   gen-initial-game-idea.ts: narrativeOverview = PRIMARY BLUEPRINT + CAST CONTRACT
                        + STAGE PLAN; UNIVERSE CANON (scope=cast); validateInitialCast с ретраями;
                        нормализация (дедуп по имени + снятие 'boss') → checkpoint initialGameIdea
5–6. CONDITIONS/TITLE   пауза 1 s; generateCustomImage принудительно false → default-обложка
7. FINALIZE             insertGame; пролога НЕТ, runGame НЕ запускается; прогресс удаляется через 5 s

=== ФАЗА 2: «Generate Prologue» ===
8. POST /draft-chapter-idea   genChapterIdea (1 LLM-вызов, chapterNumber = 0): campaign blueprint
                            + UNIVERSE CANON (scope=chapter) + conceptBeats/battleBeats/policies
                            + 4 валидатора с ретраями + saveApprovedDraft → formatDraftText → review
9. POST /generate-next-chapter → createNextChapter
   resolveUniverse (пустой → lazy-бэкфилл в worldSummary + insertGame)
   resolveApprovedIdea — утверждённый ChapterIdea ЦЕЛИКОМ, без второго LLM
   runWithLlmCacheContext → genChapter: reconcileRoster → createUnitDatas (loadoutPolicy + дедуп)
     → batchGenerateNarrativeEvents (battleBeatConversations) → buildEvents (victoryCondition
     + battleBeats + экономика под концепт + безоружный старт)
   attachAppearanceDossiers(ctx.universe) → savePendingChapter → перевод событий + лора
   → writeChapter (appendParty/Level/Events + assertLevelIntegrity) → writeStubChapter(1) → mergeCharacters
   успех: clearLlmCacheNamespace + clearApprovedDraft + clearPendingChapter; ошибка: кэши сохраняются
   runGame(project) ← автозапуск только для пролога
```

**Resume:** `handleResumeGame` собирает `resumeData` из `worldSummary`, `initialGameIdea`,
`previousChapterMusic.flat()` и пропускает заполненные шаги. Ошибка создания хранится в `gameCreationErrors`
и отдаётся как `creationError`. Вселенная: `body.universe` → `worldSummary.universe` → детект.

### UNIVERSE CANON: сеттинг как отдельная сущность

Франшиза жила только в прозе, и до генератора расы доезжали первые ~1200 символов пересказа рядом с
«adapted for the Fire Emblem 8 engine» → модель считала вселенной Fire Emblem.

`server/ai/universe-canon.ts` — чистый модуль (без Deno-IO, без LLM, без импортов проекта):

```text
UNIVERSE_CANONS[] — 14 сеттингов: warhammer40k · warhammerFantasy · ageOfSigmar · fireEmblem · fallout ·
  starWars · starTrek · tolkien · cyberpunk · dnd · warcraft · souls · massEffect · halo (+ custom / generic)
каждый: { key, label, test (маркеры детекта), species, cast, gear, palette, forbidden }
detectUniverse(...texts)            → первое совпадение (специфичное раньше общего); «warhammer» без уточнения → 40k
resolveUniverse(explicit, ...texts) → явное имя → детект → custom-канон → null
universeCanonBlock(canon, scope)    → компактный BINDING-блок; "" если вселенная не определена
```

Маркеры: Imperium / Armageddon / Goff / waaagh / promethium / Space Marine → 40k; Bretonnia / Skaven / Old World →
Fantasy; sigmarite / stormcast → AoS. Неизвестное явное имя уважается как custom-сеттинг.

| Куда инжектится | Скоуп | Что фиксирует |
|-----------------|-------|---------------|
| `genWorldSummary` | `world` | подмена сеттинга generic fantasy запрещена; первая фраза называет вселенную; engine-talk запрещён |
| `genInitialGameIdea` | `cast` | виды, фракции, ранги, валюта, вера |
| `genChapterIdea` | `chapter` | фракции/ранги/валюта/лут-флавор главы |
| `genRaceDossier` | `species` | биология вида (орк 40k грибный и клыкастый, грот — мелкий рант) |
| `genAppearanceDossier` | `appearance` | материалы, покрой, головное снаряжение, палитра-акценты |

- **Приоритет:** `UNIVERSE CANON > LORE CONSTRAINTS > SPECIES CANON > RANDOM ROLL > фантазия модели`.
- **ENGINE ≠ UNIVERSE** (`ENGINE_NOTE`): классы, типы оружия (Sword/Lance/Axe/Bow/Anima/Light/Dark/Staff),
  предметы и статы всегда ванильные FE8. Вселенная меняет лор, виды, фракции, имена, материалы и арт.
- **Хранение:** `worldSummary.universe` внутри JSON-блоба → новой колонки и миграции нет. Генераторы, получающие
  `worldSummary` целиком, видят поле автоматически; строковые консьюмеры получают `universe` параметром
  либо резолвят детектом.
- **Lazy-бэкфилл:** `create-next-chapter.ts` и `/appearance-dossier` дозаливают пустое поле при первом касании.
  Видовая анатомия становится франшизной автоматически — кэш расы несёт `universe` + `canonRev`,
  устаревшая запись перегенерируется сама (`forceRace` — для принудительной перегенерации).

---

## ✏️ Генерация главы: input → review → generation

Пропустить структурный AI-драфт **нельзя**: полная генерация разрешена только из фазы `review`.

```text
1. «Generate Next Chapter» / «Generate Prologue» / Regenerate → фаза "input"
   (никаких авто-запросов к AI при открытии)
2. textarea — СВОЙ концепт (опционально, любой язык) → POST /draft-chapter-idea
3. genChapterIdea() — ОДИН LLM-вызов (model "strong"):
   chapterPrompt = PRIMARY BLUEPRINT · narrativeOverview = CAMPAIGN BLUEPRINT · UNIVERSE CANON (chapter)
   · feedback = директива правок · targetLanguage → displayTranslation в ТОМ ЖЕ ответе
   · conceptBeats/battleBeats/policies/castOverrides · 4 валидатора (MAX_DRAFT_ATTEMPTS=3)
   · БЕЗ уровня/юнитов/событий/портретов/музыки · saveApprovedDraft
4. Фаза "review": редактируемый структурированный текст — # Chapter N: Title / ## Campaign Stage / Intro /
   Battle / In-Battle Moments / Initiation Trial / Boss / Enemy Faction / New Playable / Non-Battle / Outro /
   Cast Role Corrections / Chapter Rules / Concept Coverage / End of Chapter Choice
   + спойлер «Original (English) — canonical blueprint» + Back + Re-draft (только при непустом фидбеке)
5. Generate → resolveChapterBlueprint() → /generate-next-chapter | /regenerate-current-chapter
```

### `resolveChapterBlueprint()`

| Ситуация | Blueprint |
|----------|-----------|
| `review`, текст не изменён (`=== chapterPromptDraftText.trim()`) | `chapterPromptOriginal` — английский канон |
| `review`, текст отредактирован | отредактированный текст (на любом языке) |
| `input` | свой концепт или `undefined` (из input генерация не запускается) |

**Guard'ы:** `handleConfirmNextChapter` / `handleConfirmRegenerate` при `chapterPromptPhase !== "review"`
открывают диалог и вызывают `handleDraftChapterConcept(undefined, mode)` (`modeOverride` нужен — state-режим
ещё не обновился).

### Правила для `chapterPrompt`

- **PRIMARY BLUEPRINT** — глава строится вокруг концепта, а не рядом с ним.
- Концепт **не пересказывается** и не упоминается в тексте главы («as instructed», «per the request» запрещены).
- Отклонения допустимы только для: противоречий с миром, пробелов (босс/персонаж не указан), совместимости
  с мёртвыми персонажами и прошлыми главами, подгонки тона.
- Концепт на любом языке — **канонические поля вывода всегда на английском**.
- Канон вселенной ограничивает фракции/ранги/валюту/веру/материалы, но не отменяет концепт: предметы-награды
  остаются ванильными FE8-nid, флавор в тексте — франшизный.

**Re-draft:** фидбек применяется поверх концепта и структуры прошлого драфта, всё хорошее сохраняется;
упоминать «per your feedback» нельзя. **Линейность:** `chapterNonlinear = false` по умолчанию (без выбора в конце).

---

## 🌐 Переводы: канон English + display-only копии

Один LLM-ответ содержит и канон, и перевод — отдельного вызова локализатора для концептов нет.

| Уровень | Механизм | Поля |
|---------|----------|------|
| Мир | `gen-world-summary.ts` | `worldName_translated`, `description_translated`; `universe` — канон, **не переводится** |
| Начальная идея | `gen-initial-game-idea.ts` | `backstory_translated`, `plotDirections_translated` (тот же порядок/длина), `additionalNotes_translated`; `characterIdeas` не переводятся |
| Концепт главы | `ChapterIdeaWithTranslationSchema` | объект `displayTranslation` |
| Лор персонажей | `translate-character-lore.ts` | `characterIdea_translated` + `_lang` (13 полей, имена не переводятся) |
| События главы | `create-next-chapter.ts` + `appendEvents` | перевод в `_source` файла events.json; EN-канон в `_source_original` и в БД |
| UI-строки движка | `translate-locale.ts` + `ENGINE_UI_STRINGS` | `translations.json` + overrides коротких меток |
| Досье внешности | `translateDossierFields` | 14 визуальных полей; `portraitPrompt` **не переводится**; `raceTraits` — из перевода канона расы; смена языка ≠ новый ролл; при `pickExpression` переводится одно поле |

`shouldTranslate` = `targetLanguage` задан, не пустой, не `"none"`, не `"en"`.

Правила `displayTranslation`:

- `title`, `intro`, `battle`, `outro` — **полные** переводы, без сокращений, естественным языком;
- `boss.role` / `boss.personality`, `enemyFaction.name` / `desc`;
- `newPlayableUnits` / `newNonBattleCharacters` — по записи на персонажа, `firstName` **тот же английский**
  (ключ сопоставления), переводятся только `role` / `personality`;
- `endOfChapterChoice.displayText` + `options` — то же число опций, тот же порядок;
- имена нигде не переводятся и не транслитерируются, смешивать алфавиты внутри слова нельзя;
- нет канонического опционального поля → нет и перевода.

Перевод событий **нефатален**: при ошибке пайплайн продолжается на английском; `take()` подставляет оригинал
при нехватке перевода.

---
