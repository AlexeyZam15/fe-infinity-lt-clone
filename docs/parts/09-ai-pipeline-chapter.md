## 🧠 AI Pipeline: создание игры (Вариант B)

Две фазы: автоматическая подготовка мира и генерация пролога по клику.

```text
=== ФАЗА 1: _runGameCreationPipeline (routes/create-game.ts) ===
0. INITIALIZE_PROJECT   slug/NID/путь из originalTitle; insertGame с chapters: [], characters: []
UNIVERSE CANON       resolveUniverse(...) — детерминированно, без LLM
1. CREATE_WORLD         worldDescription; UNIVERSE CANON (scope=world); поле universe перезаписывается
сервером → checkpoint worldSummary
2–3. MUSIC              choose-top-level-music.ts → checkpoint previousChapterMusic
4. GENERATE_STORYLINE   gen-initial-game-idea.ts; UNIVERSE CANON (scope=cast); validateInitialCast;
нормализация → checkpoint initialGameIdea
5–6. CONDITIONS/TITLE   пауза 1 s; generateCustomImage принудительно false → default-обложка
7. FINALIZE             insertGame; пролога НЕТ, runGame НЕ запускается

=== ФАЗА 2: «Generate Prologue» / «Generate Next Chapter» ===
8. POST /draft-chapter-idea   genChapterIdea (1 LLM-вызов): campaign blueprint + conceptBeats/battleBeats/
policies + 4 валидатора с ретраями + saveApprovedDraft → review
9. POST /generate-next-chapter → createNextChapter
resolveUniverse (пустой → lazy-бэкфилл) → resolveApprovedIdea (без второго драфта)
→ runWithLlmCacheContext → genChapter: reconcileRoster → createUnitDatas → batchGenerateNarrativeEvents
→ buildEvents
attachAppearanceDossiers(ctx.universe)
🆕 scoreChapterPortraitMatches() — портрет-фит % для новых персонажей
→ savePendingChapter → перевод событий + лора → writeChapter (appendParty/Level/Events + assertLevelIntegrity)
→ writeStubChapter(1) → mergeCharacters
успех: clearLlmCacheNamespace + clearApprovedDraft + clearPendingChapter; ошибка: кэши сохраняются
runGame(project) ← автозапуск только для пролога
```

**Resume:** `handleResumeGame` собирает `resumeData` из `worldSummary`, `initialGameIdea`,
`previousChapterMusic.flat()` и пропускает заполненные шаги. Ошибка создания хранится в `gameCreationErrors`
и отдаётся как `creationError`. Вселенная: `body.universe` → `worldSummary.universe` → детект.

### 🆕 Портрет-фит в генерации главы

После `attachAppearanceDossiers` (до `savePendingChapter`) вызывается `scoreChapterPortraitMatches()` из
`server/ai/portrait-match.ts`: считает % соответствия назначенного портрета для каждого нового персонажа
(один батч-вызов на чанки по 10, при отказе — детерминированный fallback). Результат пишется в
`data/portrait-matches/<gameNid>.json` и виден на карточках ростера сразу после генерации.
Шаг **нефатален**: ошибка скоринга не прерывает генерацию главы.

### Канон вселенной (без изменений)

`UNIVERSE CANON > LORE CONSTRAINTS > SPECIES CANON > RANDOM ROLL > фантазия модели`.
`ENGINE ≠ UNIVERSE`: классы, типы оружия, предметы и статы всегда ванильные FE8; вселенная меняет лор, виды,
фракции, имена, материалы и арт. Хранение — `worldSummary.universe` внутри JSON-блоба (миграции нет);
генераторы получают `universe` параметром либо резолвят детектом.