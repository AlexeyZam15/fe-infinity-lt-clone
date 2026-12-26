## 🧠 AI Pipeline: создание игры (Вариант B)

Две фазы: автоматическая подготовка мира и генерация пролога по клику.

​```text
=== ФАЗА 1: _runGameCreationPipeline (routes/create-game.ts) ===

0. INITIALIZE_PROJECT slug/NID/путь из originalTitle; insertGame с chapters: [], characters: []
   UNIVERSE CANON resolveUniverse(...) — детерминированно, без LLM
1. CREATE_WORLD worldDescription; UNIVERSE CANON (scope=world); поле universe перезаписывается
   сервером → checkpoint worldSummary
   2–3. MUSIC choose-top-level-music.ts → checkpoint previousChapterMusic
4. GENERATE_STORYLINE gen-initial-game-idea.ts; UNIVERSE CANON (scope=cast); validateInitialCast;
   нормализация → checkpoint initialGameIdea
   5–6. CONDITIONS/TITLE пауза 1 s; generateCustomImage принудительно false → default-обложка
7. FINALIZE insertGame; пролога НЕТ, runGame НЕ запускается

=== ФАЗА 2: «Generate Prologue» / «Generate Next Chapter» ===

8. POST /draft-chapter-idea genChapterIdea (1 LLM-вызов): campaign blueprint + conceptBeats/battleBeats/
   policies + 4 валидатора с ретраями + saveApprovedDraft → review
9. POST /generate-next-chapter → createNextChapter
   resolveUniverse (пустой → lazy-бэкфилл) → resolveApprovedIdea (без второго драфта)
   → runWithLlmCacheContext → genChapter: reconcileRoster → createUnitDatas → batchGenerateNarrativeEvents
   → buildEvents
   attachAppearanceDossiers(ctx.universe)
   scoreChapterPortraitMatches() — портрет-фит % для новых персонажей
   → savePendingChapter → перевод событий + лора → writeChapter (appendParty/Level/Events + assertLevelIntegrity)
   → writeStubChapter(1) → mergeCharacters
   успех: clearLlmCacheNamespace + clearApprovedDraft + clearPendingChapter; ошибка: кэши сохраняются
   runGame(project) ← автозапуск только для пролога

=== 🆕 ФАЗА 3 (клиент): пакетный проход портретов ===

10. polling увидел chapters.length > oldChapterCount И галка «Generate portraits» ON
    → loadingAction="portraits", модал не закрывается, открывается PortraitPrepPanel
    → score-chapter { chapterNumber, force:false } → отбор ниже порога (худшие первыми, ≤12)
    → для каждого: generate → buildAutoAtlas → update(свой)/add(новый) → assign → score-chapter { unitNid }
    → portraitsVersion+1 (ремount ростера) + refetch игры → сводка «Done» / «Skip remaining»
    ​```

**Resume:** `handleResumeGame` собирает `resumeData` из `worldSummary`, `initialGameIdea`,
`previousChapterMusic.flat()` и пропускает заполненные шаги. Ошибка создания хранится в `gameCreationErrors`
и отдаётся как `creationError`. Вселенная: `body.universe` → `worldSummary.universe` → детект.

### Портрет-фит в генерации главы

После `attachAppearanceDossiers` (до `savePendingChapter`) вызывается `scoreChapterPortraitMatches()` из
`server/ai/portrait-match.ts`: считает % соответствия назначенного портрета для каждого нового персонажа
(один батч-вызов на чанки по 10, при отказе — детерминированный fallback). Результат пишется в
`data/portrait-matches/<gameNid>.json` и виден на карточках ростера сразу после генерации.
Шаг **нефатален**: ошибка скоринга не прерывает генерацию главы.

### 🆕 Финальная стадия: пакетный проход портретов (галка перед главой)

- **Галка** «Generate portraits for weak fits» + селект порога (30/40/55/70/80, default 55) живут в
  `ChapterPromptDialog` (фаза review и input), персистятся в `localStorage`; состояние —
  `chapterAutoPortraits` / `chapterPortraitThreshold` в `GameDetailState`.
- **Триггер**: в polling-эффекте `useGameDetail` при `chapters.length > oldChapterCount` проверяется
  `autoPortraitsRef` (ставится из галки в confirm/retry-хендлерах). ON → `startPortraitPrep(game)` вместо
  закрытия модала; OFF — прежнее поведение.
- **Исполнитель**: `client/src/lib/portrait-auto-pipeline.ts`
  (`runPortraitPrep`, `generateAndAssignPortrait`, `needsNewPortrait`, `PORTRAIT_PREP_MAX = 12`,
  `DEFAULT_PORTRAIT_THRESHOLD = 55`, `PORTRAIT_THRESHOLDS`). Атлас собирается офлайн в браузере —
  сервер в проходе не участвует, кроме штатных эндпоинтов generate/add/update/assign/score.
- **Скоуп**: персонажи только что созданной главы (`chapter.newCharacters` ∪ `characters[introducedInChapter=N]`,
  предпочитается запись из `game.characters` — там перевод лора и досье).
- **Критерий**: нет портрета / нет fit-записи для живого портрета / `score < порога`. Сортировка — худшие первыми.
- **Сохранение**: свой сгенерированный портрет (неймспейс `base / base_aiN` от nid юнита) заменяется через
  `update` — дубли не плодятся; иначе `add` первым свободным именем неймспейса. Вместе с атласом уходит
  `originalImageBase64` → `originals/<name>.source.png`.
- **UI**: `PortraitPrepPanel` внутри `ChapterGenerationModal` (прогресс-бар `done/total`, текущий этап,
  список результатов с `replaced/new · atlas/static · offsets · old% → new%`, красные строки ошибок,
  «Skip remaining» = стоп после текущего персонажа, «Done» = закрыть сводку; крестик модала активен только
  на ошибке главы или на готовой сводке). `loadingAction="portraits"` держит кнопки страницы disabled.
- **Отказоустойчивость**: ошибка одного персонажа не роняет проход и не меняет главу; `targets === 0` →
  модал закрывается сам; отмена между персонажами мгновенна, начатая генерация доезжает до assign.
- **После прохода**: `portraitsVersion+1` → ремount `CharactersPanel` (свежие `portrait_nid` и %), refetch игры.
- Для пролога игра уже запущена сервером до прохода — панель подсказывает перезапустить игру.

### Канон вселенной (без изменений)

`UNIVERSE CANON > LORE CONSTRAINTS > SPECIES CANON > RANDOM ROLL > фантазия модели`.
`ENGINE ≠ UNIVERSE`: классы, типы оружия, предметы и статы всегда ванильные FE8; вселенная меняет лор, виды,
фракции, имена, материалы и арт. Хранение — `worldSummary.universe` внутри JSON-блоба (миграции нет);
генераторы получают `universe` параметром либо резолвят детектом.