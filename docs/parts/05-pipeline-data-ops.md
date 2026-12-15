## 📡 API Endpoints (Backend)

### Games

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/games` | Список всех игр |
| `GET` | `/games/:nid` | Детали игры (+ `creationError`, если создание упало) |
| `GET` | `/game-roster?directory=X.ltproj` | 🆕 Живой ростер проекта: `{ units: UnitData[], classes: ClassInfo[], portraits: Record<nid, PortraitMetadata> }` для расширенных карточек и гидратации |
| `POST` | `/create-game` | Создание игры: `title`, `originalTitle`, `description`, `narrativeOverview`, `tone`, `targetLanguage` |
| `POST` | `/resume-game` | Возобновление incomplete игры по `gameNid` (пропуск сохранённых checkpoint'ов) |
| `POST` | `/generate-next-chapter` | `{ directory, gameNid, chapterPrompt, targetLanguage, nonlinear? }` |
| `POST` | `/regenerate-current-chapter` | `{ directory, gameNid, chapterPrompt, targetLanguage, nonlinear? }` |
| `POST` | `/draft-chapter-idea` | `{ gameNid, mode: "next"\|"regenerate", chapterPrompt?, targetLanguage?, feedback? }` → `{ draftText, draftTextOriginal, chapterNumber }` |
| `POST` | `/test-chapter-generation` | `{ gameNid }` — тестовая генерация (использует `handleTestGeneration`) |
| `POST` | `/delete-game` | Удаление игры |

### Game Actions

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/run-game` | Запуск Lex Talionis (fire-and-forget) |
| `POST` | `/run-editor` | Открытие LT Maker (fire-and-forget, работает и для проекта без глав) |
| `POST` | `/repair-game` | AI-автопочинка багов |
| `POST` | `/translate-locale` | Перевод: base.pot → messages.po/.mo + events.json + translations.json (UI + ENGINE_UI_STRINGS + overrides) + 🆕 лор персонажей (`charactersTranslated`) |
| `GET` | `/portraits/:name?unitNid=X&project=Y.ltproj&v=T` | 🆕 Кроп **только атласа 128×112** → 96×80 с резолвом через units.json **запрошенного проекта** (`project=`); статик отдаётся целиком; поиск PNG: свой проект → библиотека → другие проекты |
| `GET` | `/portraits/_class.png?klass=X&project=Y.ltproj&v=T` | 🆕 Лицо дженерика: иконка класса из icons80, кроп 80×72 по icon_index (как `icons.py::get_portrait`) |
| `POST` | `/appearance-dossier` | 🆕 Генерация/возврат досье внешности: `{ gameNid, unitNid, targetLanguage?, force? }` → `{ dossier, dossierTranslated }`; 🆕 portraitPrompt пересобирается детерминированно (без LLM) и persist'ится при каждом обращении; идемпотентно по языку |

### Portrait Manager

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/portrait-manager/list` | Список всех портретов с флагами `hasImage` / `hasVector` / `inTsSource` / `inCheckpoint` + `addedAt`. Мержит checkpoint + TS-источник + 🆕 runtime-оверлей; 🆕 `staticPortrait` выводится из IHDR файла |
| `POST` | `/portrait-manager/add` | Добавление: `{ metadata: PortraitMetadata, imageBase64 }` — валидация Zod + 🆕 структурная валидация PNG, 🆕 lossless-оптимизация + originals, эмбеддинг, запись в 4 места (assets + vectors + checkpoint + 🆕 runtime-оверлей); 🆕 TS-источник обновляется автоэкспортом (дебаунс ~800 мс, watcher не рестартит сервер thanks to `--watch-exclude`); 🆕 sync PNG+offsets в *.ltproj через `sync-portrait-to-projects` |
| `POST` | `/portrait-manager/update` | 🆕 Редактирование: `{ originalName, metadata, imageBase64?, rename? }` — картинка опциональна; 🆕 `rename:true` + отличающееся `metadata.originalName` = переименование сквозь библиотеку/векторы/все *.ltproj (без флага — 400 с пояснением); 🆕 без картинки переоптимизирует текущий файл или оригинал из `originals/`; эмбеддинг переиспользуется при неизменном тексте; 🆕 оверлей + sync в проекты при изменении картинки/rename |
| `POST` | `/portrait-manager/delete` | Удаление: `{ originalName }` — 🆕 оверлей `deleted[]` + PNG + векторы (data/ + seed-data/) + checkpoint; автоэкспорт TS через дебаунс; копии в *.ltproj **не трогаются** |
| `POST` | `/portrait-manager/auto-frame` | 🆕 Автодетект: `{ imageBase64 }` → `{ blinkingOffset, smilingOffset }` для атласов 128×112; blink-источник (96,48), рот-источник (96,64) + fallback (96,80) если (96,64) пустой/однородный; 🆕 статик → 400 «offsets не нужны» |
| `GET` | `/portrait-manager/image?name=X` | 🆕 Сырой PNG без кропа (`no-store`) — Edit-превью полного атласа |
| `GET` | `/portrait-manager/image?name=X&crop=1` | 🆕 Первый фрейм 96×80 **только для атласа**; статик — целиком (сетка/досье) |
| `POST` | `/portrait-manager/pick-file` | 🆕 Нативный OS-диалог выбора PNG (тёплый PowerShell, старт в папке портретов) → `{ canceled, filePath, fileName, base64 }`; `?probe=1` — готовность без диалога; busy → 409; non-Windows → `{ unsupported:true }` |
| `POST` | `/portrait-manager/assign` | 🆕 Назначение юниту: `{ directory, gameNid, unitNid, portraitName }` → копия PNG в проект + portraits.json (offsets) + units.json (`portrait_nid`) + БД (characters, usedPortraits) |
| `POST` | `/portrait-manager/generate` | 🆕 Генерация картинки портрета: `{ gameNid, unitNid }` → промпт строится СЕРВЕРОМ (`buildPortraitPrompt` из досье + tone, без LLM и без доверия клиентскому промпту) → прокси :5000 `/v1/images/generations` (Qwen в браузере) → сырой PNG (без кропа 240×160) → `{ success, imageBase64, width, height }`. Дедуп: повторный POST при running-job → `{ success:true, running:true }` (второй запрос в Qwen не шлётся). Ошибки прокси маппятся в понятные тексты (wrong model / busy / quota / browser not ready) |
| `GET` | `/portrait-manager/generate-result?gameNid&unitNid` | 🆕 Статус и результат генерации: `{ success, status: "idle"\|"running"\|"done"\|"error", imageBase64?, width?, height?, error? }`. Читает job-кэш (memory), при отсутствии — дисковый кэш `data/generated-portraits/<game>__<unit>.png/.json`. Используется модалкой для восстановления превью/спиннера после закрытия карточки и после рестарта сервера |

### Portrait Live Refresh

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/portrait-library-version` | 🆕 Максимальный mtime PNG в библиотеке и копиях `*.ltproj`. Query `since=<ms>` — baseline; `directory=X.ltproj` (опц.) — ограничивает сканирование. Возвращает `{ success, version, since, count, dirs, changed[] }`. Клиентский polling раз в 5 с из `portrait-live-refresh.ts` |

### Progress

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/generation-progress?gameNid=X` | `{ progress: { step, message, error? } }`; `step: -1` + `error: true` = провал |
| `GET` | `/game-creation-progress?gameNid=X` | То же для создания игры (шаги 0–7) |

---

## 🎯 GET /portraits — детальная логика

**Ветка 0 (class icons):** если есть query `?klass=` — резолв иконки класса (см. «Конвейер 3»): classes.json проекта
(кэш по mtime) → `icon_nid`/`icon_index` → лист `resources/icons80/<icon_nid>.png` (скан всех проектов, запрошенный
первым) → кроп `(idx0*80, idx1*72, 80, 72)` → ETag/304. Не найдено → прозрачный 1×1.
Именованные портреты:

1. **Резолв имени файла:** 🆕 если передан `?project=` — читает `units.json` **этого** проекта → `portrait_nid`;
   если юнита там нет (или `project` не передан) — фоллбэк-скан остальных `*.ltproj`. Иначе имя из URL.
2. **Поиск PNG:** 🆕 🥇 **запрошенный проект** `<project>.ltproj/resources/portraits/` → 🥈 `server/assets/portraits/`
   (библиотека) → 🥉 другие `*.ltproj` (крайний фоллбэк) → прозрачный 1×1.
   Раньше сканировались все проекты и бралось первое совпадение — чужая старая копия того же имени могла перекрыть
   свежую копию нужной игры; `project=` это устраняет.
3. **🆕 Кроп:** PNG header (IHDR) → кроп 96×80 из (0,0) **ТОЛЬКО если размер ровно 128×112** (атлас).
   Любой другой размер = статичный портрет → отдаётся **целиком, как есть** (движок и редактор делают то же самое).
   Раньше кропали всё, что больше 96×80, — статик резался углом.
4. **Кэш:** 🆕 `ETag` = `"<mtime>-<size>-<pathHash>"` (хэш пути файла, чтобы разные копии одного имени не давали
   одинаковый ETag / ложный 304), `Cache-Control: no-cache, must-revalidate, max-age=0`, 304 при `If-None-Match`.

```text
[get-portrait] 🎯 Snirk → orc_portrait_gba (from _spore-to-warlord.ltproj)
[get-portrait] ✂️  Cropped 128x112 → 96x80 (from 0,0)
[get-portrait] 🖼️  Static portrait 1024x1024 — served as-is
[get-portrait] ✓ Serving: orc_portrait_gba.png (from _spore-to-warlord.ltproj) (3421 bytes)
[get-portrait] 🛡️  Class icon Soldier: cropped 320x72 → 80x72 (from 0,0)
[get-portrait] ✗ Class icon NOT FOUND: SomeCustomClass
```

---

## 🧠 AI Pipeline: создание игры (Вариант B)

Создание игры разделено на две фазы: автоматическая подготовка мира и генерация пролога по клику пользователя.

```text
=== ФАЗА 1: _runGameCreationPipeline (автоматически, server/routes/create-game.ts) ===
0. INITIALIZE_PROJECT      → initialize-project.ts
└─ slug/NID/путь из originalTitle; title (переведённый) — отображаемое имя
└─ insertGame(partialGame) с chapters: [], characters: []
1. CREATE_WORLD            → gen-world-summary.ts
└─ worldDescription = narrativeOverview?.trim() || description
└─ checkpoint: game.worldSummary (+ *_translated)
2. SELECT_MUSIC            → (UI-шаг)
3. DESIGN_WORLD_MAP        → choose-top-level-music.ts
└─ checkpoint: game.previousChapterMusic = [topLevelMusics]
4. GENERATE_STORYLINE      → gen-initial-game-idea.ts
├─ narrativeOverview = PRIMARY BLUEPRINT + CAST CONTRACT + STAGE PLAN
├─ 🆕 Валидатор validateInitialCast с ретраями
└─ 🆕 Нормализация: дедуп по имени + снятие 'boss' с ростера
└─ checkpoint: game.initialGameIdea (+ *_translated)
5. SETUP_CONDITIONS        → пауза 1s
6. CREATE_TITLE_IMAGE      → gen-and-save-title-image.ts / saveDefaultTitleImage
└─ ⚠️ handleCreateGame принудительно ставит body.generateCustomImage = false → всегда default-обложка
7. FINALIZE                → insertGame(updatedGame)
└─ chapters: [], characters: [] — пролога НЕТ
└─ runGame НЕ запускается; прогресс удаляется через 5s
=== ФАЗА 2: пользователь жмёт "Generate Prologue" ===
8. POST /draft-chapter-idea  → genChapterIdea (1 LLM-вызов, chapterNumber = 0)
├─ 🆕 Campaign blueprint из narrativeOverview
├─ 🆕 Чек-лист conceptBeats + battleBeats + policies
├─ 🆕 4 валидатора с ретраями
└─ 🆕 saveApprovedDraft (полная ChapterIdea + narrativeOverview)
└─ formatDraftText рендерит: Campaign Stage / Intro / Battle / In-Battle Moments / Initiation Trial /
Boss / Enemy Faction / New Playable / Non-Battle / Outro / Cast Role Corrections / Chapter Rules /
Concept Coverage / End of Chapter Choice
└─ { draftText, draftTextOriginal, chapterNumber } → ChapterPromptDialog (фаза review)
9. POST /generate-next-chapter → createNextChapter
├─ 🆕 resolveApprovedIdea — использует утверждённый ChapterIdea ЦЕЛИКОМ (без второго LLM)
├─ runWithLlmCacheContext → genChapter:
│   ├─ 🆕 reconcileRoster (castOverrides + детермин. снятие 'boss')
│   ├─ createUnitDatas (с loadoutPolicy + дедуп)
│   ├─ batchGenerateNarrativeEvents (с battleBeatConversations)
│   └─ buildEvents (victoryCondition + battleBeatEvents + экономика под концепт + безоружный старт)
├─ 🆕 attachAppearanceDossiers (досье внешности новых персонажей; 🆕 portraitPrompt собирается
│   детерминированно из полей + tone, без LLM и без спеки атласа)
├─ savePendingChapter
├─ перевод событий + лора персонажей
├─ writeChapter: appendParty + appendLevel + appendEvents + assertLevelIntegrity
├─ writeStubChapter(1)
├─ 🆕 mergeCharacters (по nid, не конкатенация)
└─ clearLlmCacheNamespace + clearApprovedDraft (успех) / сохранение кэша (ошибка)
└─ runGame(project) ← автозапуск только для пролога
```

**Resume:** `handleResumeGame` собирает `resumeData` из `worldSummary`, `initialGameIdea`,
`previousChapterMusic.flat()` и пропускает уже заполненные шаги. Ошибка создания хранится в `gameCreationErrors`
и отдаётся клиенту как `creationError`.
---

## ✏️ Генерация главы: input → review → generation

Пропустить структурный AI-драфт **нельзя**: полная генерация разрешена только из фазы `review`.

```text
┌──────────────────────────────────────────────────────────────┐
│ Шаг 1: "Generate Next Chapter" / "Generate Prologue" / Regenerate│
│         handleOpenChapterPromptDialog(mode) → фаза "input"       │
│         (никаких авто-запросов к AI при открытии)                │
└──────────────────────┬───────────────────────────────────────┘
▼
┌──────────────────────────────────────────────────────────────┐
│ Шаг 2: textarea — СВОЙ концепт (опционально, любой язык)         │
│         Кнопка Generate → handleDraftChapterConcept()            │
│         POST /draft-chapter-idea { gameNid, mode, chapterPrompt, │
│                                    targetLanguage, feedback? }   │
└──────────────────────┬───────────────────────────────────────┘
▼
┌──────────────────────────────────────────────────────────────┐
│ Сервер: genChapterIdea() — ОДИН LLM-вызов (model: "strong")      │
│   • chapterPrompt → PRIMARY BLUEPRINT (не пересказывается)       │
│   • 🆕 narrativeOverview → CAMPAIGN BLUEPRINT (автоматически)    │
│   • feedback → директива правок предыдущего драфта               │
│   • targetLanguage → displayTranslation в ТОМ ЖЕ ответе          │
│   • 🆕 conceptBeats/battleBeats/policies/castOverrides формируются│
│   • 🆕 4 валидатора с ретраями (MAX_DRAFT_ATTEMPTS=3)            │
│   • БЕЗ уровня, юнитов, событий, портретов, музыки               │
│   • 🆕 saveApprovedDraft → ChapterIdea+концепт кампании          │
│   → formatDraftText → { draftText, draftTextOriginal }           │
└──────────────────────┬───────────────────────────────────────┘
▼
┌──────────────────────────────────────────────────────────────┐
│ Шаг 3: фаза "review" — редактируемый структурированный текст     │
│   # Chapter N: Title / ## Campaign Stage / ## Intro / ## Battle  │
│   ## In-Battle Moments / ## Initiation Trial / ## Boss /         │
│   ## Enemy Faction / ## New Playable / ## Non-Battle / ## Outro  │
│   ## Cast Role Corrections / ## Chapter Rules /                  │
│   ## Concept Coverage / ## End of Chapter Choice                 │
│   • <details> "Original (English) — canonical blueprint"         │
│   • Back → возврат к своему концепту (chapterPromptUserConcept)  │
│   • Re-draft (активен только при непустом фидбеке) → новый драфт │
└──────────────────────┬───────────────────────────────────────┘
▼
┌──────────────────────────────────────────────────────────────┐
│ Шаг 4: Generate → resolveChapterBlueprint() → POST               │
│         /generate-next-chapter или /regenerate-current-chapter   │
│   → genChapter() → 🆕 reconciliation → 🆕 battleBeats →          │
│     🆕 досье внешности → перевод → запись                        │
└──────────────────────────────────────────────────────────────┘
```

### `resolveChapterBlueprint()` — что уходит в полную генерацию

| Ситуация | Blueprint |
|----------|-----------|
| `review`, текст не изменён (`=== chapterPromptDraftText.trim()`) | `chapterPromptOriginal` — английский канон |
| `review`, текст отредактирован | Отредактированный текст (на любом языке) |
| `input` | Свой концепт или `undefined` (на практике из input генерация не запускается) |

### Guard'ы в confirm-хендлерах

`handleConfirmNextChapter` / `handleConfirmRegenerate`: если `chapterPromptPhase !== "review"` — вместо генерации
открывают диалог и вызывают `handleDraftChapterConcept(undefined, mode)` (`modeOverride` нужен, т.к. state-режим ещё
не обновился).

### Ключевые правила для `chapterPrompt`

- **PRIMARY BLUEPRINT** — AI строит главу вокруг концепта, а не рядом с ним.
- **НЕ пересказывается** и не упоминается в тексте главы («as instructed», «per the request» запрещены).
- Отклонения допустимы только для: устранения логических противоречий с миром, заполнения пробелов (босс/персонаж не
  указан), совместимости с мёртвыми персонажами и прошлыми главами, подгонки тона.
- Концепт может быть на любом языке — **все канонические поля вывода всегда на английском**.

### Re-draft (feedback)

- Фидбек применяется поверх концепта и структуры прошлого драфта, всё хорошее сохраняется.
- Типовые правки: «больше деталей о X», «убрать Y», «заменить Z на W», «больше экрана персонажу A»,
  «смягчить жестокость».
- В выводе запрещено упоминать «per your feedback».

### Линейность главы

`chapterNonlinear` в state: `false` по умолчанию — линейная глава без навязанного выбора в конце; `true` — с выбором.
---

## 🌐 Переводы: канон English + display-only копии

Один LLM-ответ содержит и канон, и перевод. Отдельного вызова локализатора для концептов больше нет.
| Уровень | Механизм | Поля |
|---------|----------|------|
| Мир | `gen-world-summary.ts` | `worldName_translated`, `description_translated` |
| Начальная идея | `gen-initial-game-idea.ts` | `backstory_translated`, `plotDirections_translated` (тот же
порядок/длина), `additionalNotes_translated`; `characterIdeas` **не переводятся** |
| Концепт главы | `gen-chapter-idea.ts` + `ChapterIdeaWithTranslationSchema` | объект `displayTranslation` |
| 🆕 Лор персонажей | `translate-character-lore.ts` | `characterIdea_translated` + `characterIdea_translated_lang` (13
полей, имена не переводятся) |
| События главы (движок) | `create-next-chapter.ts` + `appendEvents` | перевод в `_source` файла events.json; английский
канон в `_source_original` и в БД |
| UI-строки движка | `translate-locale.ts` + `ENGINE_UI_STRINGS` | `translations.json` (ключ = английская строка,
значение = перевод); overrides для коротких меток поверх спрайтов |
| 🆕 Досье внешности | `gen-appearance-dossier.ts` | `appearanceDossier_translated` + `appearanceDossier_lang`; 🆕
переводятся только 11 визуальных полей — `portraitPrompt` НЕ переводится (детерминированный EN-канон) |
`shouldTranslate` = `targetLanguage` задан, не пустой, не `"none"`, не `"en"`.
Правила `displayTranslation`:

- `title`, `intro`, `battle`, `outro` — **полные** переводы, без сокращений, естественным языком.
- `boss.role` / `boss.personality`, `enemyFaction.name` / `desc`.
- `newPlayableUnits` / `newNonBattleCharacters` — по одной записи на персонажа, `firstName` **тот же английский**
  (ключ сопоставления), переводятся только `role` / `personality`.
- `endOfChapterChoice.displayText` + `options` — то же число опций, тот же порядок.
- Имена (`firstName` / `fullName`) нигде не переводятся и не транслитерируются; смешивать алфавиты внутри слова нельзя.
- Канонические английские поля — источник правды; перевод только для отображения.
- Нет канонического опционального поля → нет и перевода.
  Перевод событий в `create-next-chapter.ts` **нефатален**: при ошибке пайплайн продолжается на английском. Извлекаются
  строки из `speak;`, `message;`, `choice;` (порядок: `displayText`, затем опции). `take()` подставляет оригинал, если
  перевода не хватает.

---

## 💾 Уровни кэша главы и восстановление после ошибок

Пайплайн генерации главы защищён **тремя независимыми уровнями** кэширования.

### Уровень 1: Per-call LLM-кэш (`llm-call-cache.ts`)

Кэширует **каждый отдельный** LLM-вызов `generateStructuredData` сразу после его успеха. Падение на любом батче
(портреты / классы / нарратив / музыка) не теряет уже сделанную работу соседних веток — повторный запуск мгновенно
проматывает всё, что уже посчитано.

```text
📁 server/data/llm-cache/<gameNid>/<chapterNumber>-<promptHash>/
├── genChapterIdea-<sha256>.json
├── choosePortraitsBatch-<sha256>.json
├── createUnitDatas-<sha256>.json
├── chooseMapAndMusic-<sha256>.json
├── batchGenerateNarrativeEvents-<sha256>.json
├── 🆕 genAppearanceDossier-<sha256>.json   (11 визуальных полей; промпт дописывается поверх кэша)
└── ...
interface LlmCacheContext {
gameNid: string;
chapterNumber: number;
promptKey: string;   // включает линейность главы
}
```

**Ключевые API:**
| Функция | Назначение |
|---------|------------|
| `runWithLlmCacheContext(ctx, fn)` | Оборачивает выполнение в `AsyncLocalStorage` контекст. Все вложенные LLM-вызовы
автоматически кэшируются |
| `resolveLlmCacheFile({ fnName, model, temperature, systemMessage, prompt })` | Путь к файлу кэша (SHA-256 от
параметров). `null`, если контекста нет |
| `readCachedValue(file)` / `writeCachedValue(file, value)` | Атомарные операции (`tmp` + `rename`); не бросают
исключений |
| `countCachedCalls(ctx)` | Сколько вызовов уже закэшировано — для UI при resume |
| `clearLlmCacheNamespace(ctx)` | Удаляет неймспейс после успешной записи главы |
| `pruneOldNamespaces()` | Чистит неймспейсы старше 7 дней (на старте каждой генерации) |
**Интеграция с `generate-structured-data.ts`:**

```text
1. 🆕 In-flight dedup: идентичный параллельный вызов присоединяется к уже летящему промису (без второго HTTP)
2. resolveLlmCacheFile() → если null (вне контекста главы) → обычный LLM-вызов
3. readCachedValue(cacheFile) → если ok и parseWithNullSalvage прошёл → return cached (skip LLM)
4. 3 попытки LLM-вызова; 🆕 ретрай на ошибке Zod/JSON несёт fix-ноту с текстом ошибки (не слепой повтор); ретраи на quota/429
5. 🆕 parseWithNullSalvage: строгий parse → при провале вырезание null-ключей → повторный parse той же схемой
6. При успехе → writeCachedValue(cacheFile, result) СРАЗУ, до возврата
7. При провале соседней ветки в Promise.allSettled — уже записанное остаётся на диске
```

### Уровень 2: Pending-кэш готовой главы (`pending-chapters/`)

Кэширует **полный** результат `genChapter()` после того, как все LLM-вызовы завершились. Если пайплайн упадёт **после**
`genChapter` (на переводе или записи в движок), повтор использует сохранённый результат целиком.
🆕 Досье внешности генерируется **ДО** `savePendingChapter`, поэтому при resume досье уже в кэше и не перегенерируется.

```text
📁 server/data/pending-chapters/<gameNid>.json   (не-word символы в nid → "_")
interface PendingChapter {
gameNid, chapterNumber, chapterPrompt (trim), result: GenChapterResult, savedAt
}
```

### Уровень 3: Approved-draft-store (структура драфта)

```text
📁 server/data/approved-drafts/<project>-<chapter>.json
interface ApprovedDraft {
projectName, chapterNumber,
idea: ChapterIdea,             // 🆕 полная структура (не только текст)
draftTextOriginal, draftText,  // то, что видел пользователь
narrativeOverview,             // 🆕 концепт кампании (для fallback)
savedAt
}
TTL = 24 часа. Если blueprint не менялся — gen-chapter использует idea как есть.
```

### Логика `create-next-chapter.ts`

1. `countCachedCalls(cacheContext)` — если `> 0`, прогресс сразу показывает:
   `"Resuming — N AI step(s) already completed"`.
2. Загружает `loadPendingChapter`: если `chapterNumber` **и** `promptKey` совпадают — LLM-генерация пропускается, шаг
   сразу `16` («Resuming saved chapter — writing to game engine»).
3. Иначе `runWithLlmCacheContext(cacheContext, () => genChapter(...))` — каждый внутренний LLM-вызов пишется на диск.
4. 🆕 `attachAppearanceDossiers` — досье внешности новых персонажей (параллельно, нефатально).
5. Результат сохраняется на диск **после** досье, **до** перевода и записи в движок.
6. Перевод событий (`translateStrings` + `applyTranslationsToEvents`) и 🆕 перевод лора (`translateCharacterLore`).
7. Запись (`writeChapter`/`writeStubChapter`).
8. 🆕 `mergeCharacters` — дедуп по nid при слиянии newCharacters в game.characters.
9. `insertGame` + `clearPendingChapter` + `clearLlmCacheNamespace` + `clearApprovedDraft` (все чистятся только при
   успехе).
10. При ошибке **все три кэша сохраняются**, в прогресс пишется `{ step: -1, message: "Error: …", error: true }`.

### Клиент: `ChapterGenerationModal`

При ошибке показывает ошибку (из `generationError` или `useGenerationProgress`) и кнопку **Try Again** с объяснением:
> *"Every completed AI step is saved to disk. «Try Again» reuses them and only re-runs what failed or never finished —
> nothing starts over from scratch."*
`handleRetryGeneration` всегда бьёт в `/generate-next-chapter` с тем же blueprint (в regenerate сервер уже удалил
старую главу, и pending содержит именно её номер).
`regenerate-current-chapter.ts` перед перезапуском: `removeLastLevel` → `removeEventsByLevelNid` → `chapters.pop()` +
**🆕 чистка orphan-персонажей из characters/usedPortraits/deadCharacters** + `insertGame` → `removeStubLevel` /
`removeStubEvent` / `deleteSuspendSave` → сброс прогресса.
Ошибки прогоняются через `toFriendlyError` → `{title}: {description}`.

### Почему `Promise.allSettled` в `gen-chapter.ts`

В batch-фазе (портреты / unit design / map+music / narrative) используется `Promise.allSettled`, а не `Promise.all`.
Если одна ветка падает, соседние **всё равно завершаются**, и их LLM-вызовы успевают записаться в per-call кэш. Иначе
первый reject обрывал ожидание и уже сделанная работа терялась. При следующем запуске эти ветки стартуют с готовыми
результатами, и пере-генерируется только упавшее.
---

## 🛡️ Надёжность structured-output: null-salvage, дедуп, коррекционные ретраи

Единая точка `generateStructuredData` (`server/ai/lib/generate-structured-data.ts`) защищена от трёх типовых
выходок LLM и от дублей запросов. Все фиксы — в одном файле + точечные `.default([])` в схемах генераторов;
типы и сигнатуры потребителей не менялись.

### Проблема 1: `null` в опциональных полях

Модель (особенно deepseek через прокси) ставит `"note": null` у covered `conceptBeats` вместо отсутствия ключа.
Zod `.optional()` принимает undefined/отсутствие ключа, но **НЕ null** → строгий `schema.parse` падал на всех
3 попытках (`expected string, received null`), драфт главы не создавался («Failed to draft the concept»).
**Fix — null-salvage (`parseWithNullSalvage` + `stripNullFieldsDeep`):**

1. Сначала строгий `schema.parse` (семантика не меняется).
2. Если упал — вырезаются null-значения **КЛЮЧЕЙ объектов** (null → ключ опущен), повторный parse **ТОЙ ЖЕ
   исходной схемой**. Результат принимается только если схема прошла.
3. Обязательные nullable-поля (`UnitData.variant: string | null`) после вырезания parse не проходят →
   возвращается исходная strict-ошибка (данные не портятся).
4. **Элементы массивов НЕ трогаются** — длины/порядок критичны (параллельные массивы переводов
   сопоставляются по индексу).
5. Применяется и к свежим ответам LLM, и к значениям из per-call кэша.
   Лог: `[generateStructuredData: <fn>] LLM returned null for N optional field(s) — normalized to omitted keys`.

### Проблема 2: опущенный обязательный массив

Когда рекрутируемых юнитов нет, модель опускает ключ `recruitableUnits` вместо `[]` →
`expected array, received undefined` × 3 попытки → падение расстановки юнитов
(`genBossAndPlayerAndRecruitableUnitCoords call 2`).
**Fix — в `gen-boss-and-player-and-recruitable-unit-coords.ts`:**

- `recruitableUnitRegions` и `recruitableUnits` → **`.default([])`**: отсутствие = пустой список, parse проходит
  с первой попытки; элемент массива задан инлайн `{nid, coords}` (импорт `RecruitableUnitSchema` убран);
- промпт: «ALWAYS include the recruitableUnits key — use [] when there are none»;
- фоллбэк региона: `recruitableUnitRegions.length > 0 ? [index % length] : (playerRegions[0] ?? bossRegion)`
  (раньше `index % 0` давало `undefined`);
- неизвестный nid от модели — **skip + warn вместо throw** (галлюцинация одного имени больше не убивает главу);
  дедуп nid через `seenRecruitableNids`;
- guard'ы: нет валидного тайла боссу — понятная ошибка; рекруту/ally — skip + warn.

### Проблема 3: слепые ретраи = дубли запросов

«По несколько запросов одного типа» в прокси (map+music / regions / coords) — это **3 одинаковых ретрая** при
провале парсинга (temperature 1 → модель повторяет ту же ошибку), а не разные вызовы пайплайна. Каждый тип
вызывается ровно один раз за генерацию; упавшие вызовы не кэшируются и повторяются на Try Again.
**Fix — три слоя:**

1. **Коррекционный ретрай (`validationHint`):** при ошибке Zod/битого JSON текст ошибки (≤2000 символов) уезжает
   в следующий attempt как fix-нота («PREVIOUS RESPONSE FAILED VALIDATION — FIX EXACTLY THESE PROBLEMS… Return the
   FULL corrected JSON… use [] for empty required arrays»). Ключ кэша считается от исходного промпта — идентичность
   вызова не ломается.
2. **In-flight dedup (`inFlightCalls`):** Map по SHA-256 от `(fnName, model, temperature, fullSystemMessage, prompt)`.
   Идентичный параллельный вызов присоединяется к уже летящему промису — второго HTTP-запроса нет. Запись живёт
   только до settle (утечки памяти нет); последовательные повторы внутри генерации гасит дисковый per-call кэш.
   Лог: `Identical call already in flight — joining it instead of a new LLM request`.
3. **Правила RESPONSE FORMAT:** (4) опциональные поля без значения — ОПУСКАТЬ, не занулять (null только там,
   где схема явно разрешает); (5) обязательные ключи не опускать, пустой обязательный массив = `[]`.
   В нормальном случае — **1 запрос на тип** (схема принимает ответ сразу); ретраи остаются только на реальную
   ошибку и теперь лечат её, а не дублируют.

---

## 📊 Прогресс генерации: маппинг и heartbeat

`create-next-chapter.ts` держит `Map<gameNid, { step, message, error? }>`; индексы совпадают с
`chapterGenerationSteps + generationPhaseSteps` в `chapter-generator-loader.tsx` (**0–16**).

```typescript
// genChapter reportProgress(0..6) → индекс UI-этапа
GEN_STEP_TO_UI = { 0:4, 1:5, 2:6, 3:11, 4:14, 5:16, 6:16 }
// Долгие фазы: медленно двигаем этапы, чтобы UI жил
GEN_HEARTBEAT = {
2: { start: 6,  end: 10, everyMs: 25000 },
3: { start: 11, end: 13, everyMs: 10000 },
4: { start: 14, end: 15, everyMs: 10000 },
}
```

🆕 Дополнительный шаг 16: `"Generating appearance dossiers"` (после `genChapter`, до `savePendingChapter`).
**Шаг 2 — Resume-индикатор:** если `countCachedCalls > 0`, шаг 2 устанавливается в
`"Resuming — N AI step(s) already completed"` вместо статичного «Analyzing previous chapter».
Создание игры: `GAME_CREATION_STEPS` **0–7** (дублируется в лоадере, должно совпадать).
| Хук / место | Интервал | Лимит |
|-------------|----------|-------|
| `useGenerationProgress` / `useGameCreationProgress` | 1s | — |
| `useGameDetail`: polling создания игры | 3s | 200 попыток (~10 мин) |
| `useGameDetail`: polling генерации главы | 3s | 400 попыток (~20 мин) |
`useGameDetail` дополнительно сам опрашивает `/generation-progress` и останавливается сразу при
`error === true || step === -1`, не дожидаясь таймаута. Модалка при ошибке **не закрывается**.
🆕 После успешного Translate (`handleTranslateLocale`) — refetch игры, чтобы карточки персонажей
сразу показали перевод лора без перезагрузки страницы.
Клампинг индекса в лоадере гарантирует, что `value` не выйдет за список шагов. Текст таймаута polling'а явно
говорит пользователю: *«if a generated draft was saved on the server, generation will resume from where it stopped
instead of starting over»*.
---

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
🆕 передаётся как **постоянный blueprint кампании** в `genChapterIdea` — разбивается на нумерированные этапы и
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
  🆕 **`appearanceDossier.portraitPrompt` НЕ является источником правды**: он пересобирается детерминированно
  (`normalizeGameDossiers`) при каждом чтении игры, поэтому старые сохранённые значения (атлас-спека) никогда
  не попадают ни в UI, ни в генерацию изображений.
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
// 🆕 server/ai/types/appearance-dossier.ts
// LLM-схема = 11 визуальных полей (без portraitPrompt); полный тип добавляет prompt.
interface AppearanceDossier {
summary: string; face: string; build: string; skin: string; hair: string;
eyes: string; clothing: string; accessories: string; distinctiveFeatures: string;
palette: string; vibe: string;
portraitPrompt: string;             // 🆕 детерминированный (build-portrait-prompt.ts), не от LLM
}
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

## 🎮 Incomplete Games System

**Игра считается incomplete, если `chapters.length === 0`.**
| Тип | Условие | Цвет | Отображение |
|-----|---------|------|-------------|
| **Interrupted** | `!worldSummary \|\| !initialGameIdea` | 🟡 | "Incomplete — creation was interrupted" + **Resume
Creation** |
| **Awaiting first chapter** | `!!worldSummary && !!initialGameIdea` | 🔵 | "Ready — generate first chapter to play" + *
*Generate Prologue** |
| Локация | Interrupted | Awaiting first chapter |
|---------|-------------|------------------------|
| `games-grid.tsx` | Янтарный текст под карточкой | Синий текст под карточкой |
| `GameDetailActions.tsx` | AlertCircle (amber) + Resume Creation | Sparkles (blue) + Generate Prologue |
| `WorldLorePanel.tsx` | Подсказка «resume creation to continue» | Бейдж **Pre-prologue**, панель раскрыта |
| `NewGameModal.tsx` | — | "...you'll generate the first chapter separately" |
| LT Maker | — | Проект открывается без глав, Test-экшены выключены |

### Polling создания игры (`useGameDetail.ts`)

Создание считается завершённым при **любом** из:

- `res.game.chapters.length > 0` (старый flow);
- `!!initialGameIdea && !!worldSummary && chapters.length === 0` (Вариант B).
  После этого — `navigate(/games/:nid, { replace: true })` + `window.location.reload()`.

---

## 👥 Characters Panel Grouping

| Секция | Цвет | Критерий |
|--------|------|----------|
| ⭐ Protagonist | Жёлтый | `unitData.nid === level.party` последней главы |
| 🟦 Main Party | Синий | `firstSeenAs === "ally"` |
| 🟩 Allies & NPCs | Зелёный | `"allied NPC"` / `"non-playable character"` |
| 🟥 Enemies & Bosses | Красный | `"boss"` / `"enemy non-boss"` |
| 💀 Fallen | Серый | Есть в `game.deadCharacters` (tolerant: `characterNid \|\| name \|\| firstName`) |
| 🟧 Generic Forces | Оранжевый | 🆕 Дженерики из `chapters[].level.units`, группа = `klass\|faction\|team`, ×N + Lv. X–Y + фракция; клик → `UnitDetailModal` |
| ⬜ Other Units | Slate | 🆕 Именованные юниты уровней, которых нет в `game.characters` (UnitData из `/game-roster`); клик → `UnitDetailModal` |

**5-level fallback для Protagonist:** `level.party` → первый `ally` в `chapters[0].newCharacters` → первый `ally`
среди всех → первый из `initialGameIdea.characterIdeas` → первый персонаж в списке.
Дополнительно:

- Персонажи **дедуплицируются по nid** (сервер иногда возвращал дубли между главами — 🆕 исправлено в `mergeCharacters`).
- Все персонажи проходят **гидратацию** живыми данными `/game-roster` (unitData из units.json) — см. «🪖 Ростер всех
  юнитов».
- Технические юниты `Wall*` / `Snag*` в ростер не попадают (`isObstacleKlass`).
- Gender-фильтр действует только на персонажей; поиск матчит также класс/фракцию дженериков.
- 🆕 После замены портрета (`handlePortraitChanged`): `rosterVersion + 1` → перезапрос ростера, `sessionVersion`
  bump → cache-bust всех URL; лицо обновляется синхронно.
- 🆕 Живое обновление: при изменении PNG в менеджере (даже без assign) шина `portrait-live-refresh`
  подставляет новый `?v=` всем `<img src*="/portraits/">` в DOM без перезагрузки страницы.
- 🆕 URL портрета несёт `project=<directory>` — сервер отдаёт PNG именно этого проекта (фикс залипшего портрета).

---

## 🌐 Slug / NID: обработка не-ASCII названий

`sluggify()` выбрасывает не-ASCII, поэтому русский title дал бы NID `_-`. Клиент передаёт **два названия**:
`title` (для UI, любой язык) и `originalTitle` (английский, для slug/NID/пути).

```typescript
// server/game-engine-io/initialize-project.ts
const projectSlug = sluggify(originalTitle || title);
const projectNid = projectSlug;
const newProjectNameEndingInDotLtProj = `_${projectSlug}.ltproj`;
```

`WorldLorePanel` показывает `originalTitle`, если оно отличается от `title`.
---

## 🚀 Запуск проекта

### Терминал 1 — Backend (Deno)

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno task server
# = deno run --allow-all --watch --watch-exclude=portrait-processing/all-portrait-options.ts server.ts
# (Deno 2.9.8 LTS)
# 🆕 Автоперезагрузка при изменении файлов (--watch), ИСКЛЮЧАЯ all-portrait-options.ts —
#    запись TS при автоэкспорте портретов НЕ рестартит сервер
# --allow-all обязателен: нативный пикер портретов спавнит powershell.exe (Deno.Command)
```

**Дополнительные deno-task'и и CLI (server/):**
| Таск / команда | Назначение |
|------|---------|
| `deno task server` | Dev-сервер с автоперезагрузкой |
| `deno task portraits:export-ts` | 🆕 Ручной экспорт runtime-оверлея в `all-portrait-options.ts`. Обычно не нужен —
автоэкспорт делает это сам на каждой мутации |
| `deno task portraits:sync-projects` | 🆕 Массовая раскатка портретов из библиотеки во все `*.ltproj` (PNG +
portraits.json). Автоматически запускается при assign из менеджера |
| `deno run --allow-all portrait-processing/optimize-portrait-png.ts [name] [--no-key]` | 🆕 Lossless-оптимизация всей
библиотеки (или одного портрета); **восстанавливает полное разрешение из `originals/`**, отменяя прежний ресайз;
`--no-key` — без правки фона |
| `deno run --allow-all portrait-processing/repair-portrait-refs.ts [--dry-run] [project.ltproj]` | 🆕 Починка ссылок:
PNG+manifest в проектах, валидность PNG по содержимому, регистрация PNG-сирот; не зависит от читаемости units.json |

### Терминал 2 — Frontend (Vite)

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npm run dev
# HMR + http://localhost:5173
```

### Терминал 3 — Mantella Proxy (LLM + Embeddings + 🆕 Images)

```powershell
cd P:\Users\Alexey\Desktop\mantella_deepseek
python main.py
# Flask на http://127.0.0.1:5000 (chat/completions + embeddings + 🆕 images/generations)
# 🆕 Генерация изображений: модель-селектор = qwen, авто-режим включён,
#    браузер подключён и авторизован в chat.qwen.ai (src/image_gen.py)
```

> **Python-окружения:** движок и редактор на Windows запускаются embedded-питоном
> `electron\python_embed\python.exe` (pygame-ce 2.3.2), **а не `.venv`**. В `.venv` (3.11.9) есть `fonttools`,
> но нет `pygame` — он только для шрифтовой тулзы. Превью шрифтов делать движковым интерпретатором.
---

## 📝 Логи

**Backend:** `server/_logs/ltproj/0.log` (pretty-print JSON), контекст задаётся
`setCurrentLogger({ projectName, chapterNumber })`.

```powershell
python C:\fe-infinity-lt-clone\read-logs.py "portrait,fallback,embedding,error" 30
```

**Фильтры:** `portrait`, `fallback`, `embedding`, `error`, `similarity`, `chapter`, `translate`, `klass`,
`approved-draft`, `reconcile`, `battle-beats`, `cast-allegiance`, `concept-coverage`
Полезные сообщения пайплайна:

- `Checkpoint saved: …`, `Resuming: skipping …`
- `Resuming from saved generated chapter — skipping LLM generation`
- `Resumed from cache — skipping LLM call`
- `[generateStructuredData: <fn>] Resumed from cache — skipping LLM call`
- 🆕 `[generateStructuredData: <fn>] LLM returned null for N optional field(s) — normalized to omitted keys`
- 🆕 `[generateStructuredData: <fn>] Identical call already in flight — joining it instead of a new LLM request`
- `Batch phase failed — completed branches are cached and will be reused on retry`
- `Translation failed — continuing with English only`
- `displayTranslation missing in LLM response — showing English draft`
- `[append-events] Applied "<lang>" translation to _source for N event(s)`
- `[append-events] Preserved English canon (_source_original) for N event(s)` 🆕
- `[resolve-klass] Unknown class "X" for <unit> -> fallback "Y" (role=...)`
- `[translate-locale] Compiled <po> -> <mo> using Python`
- `[translate-locale] Engine UI: N translations applied`
- `[translate-locale] Engine UI: all N strings already cached — no LLM call`
- `[translate-locale] Reusing N existing translations from <po>`
- `[translate-locale] Wrote events.json: N newly translated, M reused event(s) (applied to _source)`
- `[translate-character-lore] N character(s) already translated — skipped`
- `[translate-character-lore] Translated lore for N character(s) to <lang>`
- `[appearance-dossier] Attached N/M dossier(s) during chapter generation`
- `[appearance-dossier] Generated dossier for <name> (lang=<lang>)`
- `[translateStrings] Deduplicated: N -> M unique strings`
- `[translateStrings] Split into K chunk(s) (budget 8000 chars / 120 strings per chunk)`
- `[classes] Loaded N class nids from <project>`
- `[get-portrait] 🛡️ Class icon <klass>: cropped … → 80x72`
- `[get-portrait] ✗ Class icon NOT FOUND: <klass>`
- 🆕 `[get-portrait] ✓ Serving: <name>.png (from <project>) (N bytes)` — видно, какой проект отдал файл
- 🆕 `[get-portrait] 🖼️ Static portrait WxH — served as-is`
- 🆕 `[portrait-generate] <unit>: WxH, N KB (cached)` — генерация через прокси завершилась и закэширована
- `[game-roster] Error: …`
- 🆕 `[approved-draft] Blueprint was edited by the user — re-drafting from text`
- 🆕 `Using approved chapter draft — skipping second LLM draft`
- 🆕 `Reconciled initial roster roles against the concept` + `changes: [...]`
- 🆕 `[battle-beats] Compiled in-battle moments`
- 🆕 `[build-events] Prologue economy adapted to concept policy`
- 🆕 `[build-events] Weaponless start: granting scavenged weapon at battle start`
- 🆕 `[build-level] Non-party characters kept out of the player squad`
- 🆕 `[append-party] Created party for protagonist`
- 🆕 `[write-chapter] Restored level integrity` (fixes: [...])
- 🆕 `[genChapterIdea] Draft attempt N/3 failed fidelity checks`
- 🆕 `[genInitialGameIdea] Attempt N/3 failed the cast contract`
- 🆕 `[genInitialGameIdea] Normalized initial roster`
- 🆕 `[createUnitDatas] Duplicate character idea skipped`
- 🆕 `[unit-coords] Recruitable nid "X" is not in the provided list — skipped`
- 🆕 `[unit-coords] No valid tile for recruitable/ally "X" — skipped`
- 🆕 `[unit-coords] No valid tile found for the boss on this map`
  **🆕 Runtime-библиотека портретов (`portrait-library-store.ts`):**
- `[portrait-library] overlay applied: N upsert(s), M deletion(s)` — при старте, когда оверлей из
  `data/portrait-library.json` накатывается на in-memory массив
- `[portrait-library] auto-exported all-portrait-options.ts (N portraits)` — после мутации (add/update/delete) через
  дебаунс ~800 мс
- `[portrait-library] all-portrait-options.ts refreshed (N portraits)` — ручной `deno task portraits:export-ts`
- `[portrait-library] all-portrait-options.ts already up to date` — ручной экспорт, изменений не было
- `[portrait-library] N portraits (K upsert(s), L deletion(s) pending export)` — статистика store
  **🆕 Статичные портреты / оптимизация / rename / repair:**
- `[portrait-manager] added "<name>" WxH, N KB (static|atlas)` — итог добавления
- 🆕 `[portrait-optimize] <name>: …, protected N px` — пиксели персонажа сдвинуты от KEY (защита от дыр)
- `[portraits] static '<nid>' WxH -> frame w×h (smooth fit, bg keyed rgb(...), mini alpha-cut)` — движок собрал атлас
- `[portraits] static '<nid>' WxH -> FALLBACK atlas (nearest)` — аварийный путь (любые ошибки основного)
- `[portraits] static normalize failed for '<nid>': …` / `static fallback failed for '<nid>': …`
- `[icons] recovered portrait '<nid>' from PNG (missing catalog entry)` — prefab восстановлен на ходу
- `[icons] portraits dir recovered via <catalog>: <path>` — путь выведен из соседнего каталога (пустой каталог
  портретов)
- `[icons] chibi fallback failed for '<nid>': …`
- `[portrait-rename] "<old>" → "<new>" (N vector(s), M project(s))` + построчно по проектам
- `[portrait-optimize] <name>: WxH <format>, A KB → B KB, bg keyed N px (refreshed in M project(s))`
- `[portrait-optimize] done: N processed (K from originals), M already optimal, F unreadable, X MB saved`
- `[portrait-repair] <project> (N unit reference(s))` + `+ PNG restored: …` / `~ broken PNG replaced: …` /
  `+ portraits.json entry added: …` / `• orphan PNG registered: …` / `✗ NO VALID SOURCE PNG: …` / `i <note>`
  **🆕 Прокси генерации изображений (консоль mantella_deepseek):**
- `image_gen: картинка готова за Nс, скачиваю оригинал` / `image_gen: скачано N байт`
- `image_gen: транзиентная ошибка evaluate (навигация?): …` — Qwen перезагрузил страницу, опрос переживает
- `POST /v1/images/generations` с `{bytes, elapsed}` — итог HTTP-генерации
  **Нативный пикер (консоль Deno):** `[portrait-picker] spawning warm powershell picker…`,
  `[portrait-picker] warm powershell picker READY`, `[portrait-picker] pick requested, initial dir: …`,
  `[portrait-picker] dialog opened — waiting for user selection`, `[portrait-picker] picked: <path> (N bytes)`,
  `[portrait-picker] pick canceled`, `[portrait-picker] pick failed: …`, `[portrait-picker] powershell exited, code: …`,
  `[portrait-picker][powershell] <stderr>` — ошибки самого PowerShell.
  Диагностика шрифтов движка — отдельно: `LT_FONT_DEBUG=1` → строки калибровки `FONT …` в stdout движка +
  дампы глифов в `font_debug/` (см. «🔤 Кириллица и TTF-фоллбэк»).

---

## ⚙️ Конфигурация embedding

```typescript
// server/vector-db/create-embedding.ts
const localClient = new OpenAI({
baseURL: Deno.env.get("EMBEDDING_BASE_URL") ?? "http://127.0.0.1:5000/v1",
apiKey: Deno.env.get("EMBEDDING_API_KEY") ?? "dummy-key-for-local-proxy",
});
```

---

## 📦 Размеры seed-data файлов

| Файл | Размер | Описание |
|------|--------|----------|
| `items.json` | 36 KB | Предметы + векторы |
| `maps.json` | 4.8 MB | Карты + векторы |
| `music.json` | 6.2 MB | Треки + векторы |
| `portraits-female.json` | 7.6 MB | ~100 женских портретов |
| `portraits-male.json` | 11.7 MB | ~100 мужских портретов |
| `scene-backgrounds.json` | 18.6 MB | Фоны сцен + векторы |

**Общий размер seed-data:** ~49 MB
---

## 🆕 Последние изменения (полный список волн)

### 🆕 Волна 9: Генерация портретов через прокси + детерминированный промпт + color-key safety + UX менеджера

| Что | Где | Зачем |
|-----|-----|-------|
| **Детерминированный portraitPrompt (без LLM)** 🆕 | `server/ai/build-portrait-prompt.ts`, `ai/types/appearance-dossier.ts`, `ai/gen-appearance-dossier.ts` | Промпт = якорь стиля «GBA-style Fire Emblem painterly pixel-art» + `Art direction` из `game.tone` (стиль зависит от истории, без захардкоженного жанра) + выжимка полей досье + форматный хвост (плоский фон RGB(128,160,128), запрет цвета внутри персонажа, «будут ужимать»); LLM больше не пишет промпт; спека атласа 128×112 удалена (портреты статичные) |
| **Авто-обновление промптов при чтении** 🆕 | `server/db/games.ts`, `routes/appearance-dossier.ts` | `normalizeGameDossiers` в `getGameByNid`/`getAllGames` + нормализация в `/appearance-dossier`: старые атлас-промпты заменяются на лету, без Regenerate; при ближайшей записи persist'ятся |
| **Кнопка Generate portrait** 🆕 | `routes/portrait-manager-generate.ts`, `routes/index.ts`, `CharacterDetailModal.tsx` | `POST /portrait-manager/generate {gameNid,unitNid}` строит промпт сервером → прокси :5000 `/v1/images/generations` (Qwen в браузере) → PNG; job-кэш (memory + `data/generated-portraits/`) + дедуп; `GET /generate-result` восстанавливает превью/спиннер после закрытия карточки; превью + **Save & assign** (add + assign + живое обновление) |
| **Прокси: генерация изображений** 🆕 | `mantella_deepseek/src/image_gen.py`, `main.py`, `gui.py` | `/v1/images/generations` шлёт промпт в Qwen-чат, ждёт картинку в последнем ответе, вырезает `x-oss-process` и скачивает оригинал; `_safe_eval` переживает navigation Qwen; кнопка **🎨 ТЕСТ IMG** + topmost-превью с простым тест-промптом |
| **Color-key safety (фикс дыр в теле)** 🆕 | `portrait-processing/optimize-portrait-png.ts`, `lt-maker-fork/app/data/resources/portraits.py` | Сервер: flood tol **6…14** (было 24…60), кайма **1** проход tol **26** (было 62×2–8), **PROTECT_TOL=20** сдвигает пиксели персонажа от KEY; движок: `BG_TOL=14`, `HALO_TOL=26`, `HALO_PASSES=1` + protect-проход; лечит выеденные куски кожи/одежды у зеленокожих рас |
| **UX менеджера портретов** 🆕 | `portrait-card.tsx`, `portrait-manager.tsx`, `portrait-dossier.tsx` | Карандаш Edit по ховеру слева от корзины (сразу режим Edit); **Save changes / Rename & save возвращают к сетке**; футер кнопок **прилипнут** снизу (DialogContent flex-колонка, скролл отдельно) |

### 🆕 Волна 8: Статичные портреты + lossless-вес + rename + repair

| Что | Где | Зачем |
|-----|-----|-------|
| **Правило «≠128×112 → статик»** 🆕 | `portrait-metadata.ts` (`staticPortrait?`), `routes/portrait-manager.ts`, `get-portrait.ts`, `library-portrait-image.ts` | Любой не-атлас используется как есть: без кропа, без blink/talk, offsets `[0,0]`; флаг выводится сервером из IHDR |
| **Lossless-оптимизация веса** 🆕 | `portrait-processing/optimize-portrait-png.ts` | Снимает вес БЕЗ ресайза: indexed palette/RGB/gray + adaptive filters + zlib + strip metadata; фон → точный #80A080 flood-fill от краёв; оригинал → `originals/`; CLI восстанавливает полное разрешение |
| **Passthrough-загрузка** 🆕 | `client/.../optimize-portrait-png.ts` | Canvas и ресайз удалены: IHDR-размеры, лимит 24 МБ, исходные байты |
| **Синтез атласа в движке** 🆕 | `lt-maker-fork/app/data/resources/portraits.py` | Сеттер `PortraitPrefab.image` = единственная точка нормализации: ink-bbox → smoothscale вниз → flood-key → mini через alpha+жёсткий порог (без дрейфа ±1, ломавшего colorkey) → blink/mouth-патчи копиями мест назначения; fallback при любых ошибках |
| **Hardening `icons.py`** 🆕 | `lt-maker-fork/app/engine/icons.py` | Пустой каталог портретов больше не равен «все на иконках класса»: prefab восстанавливается из PNG (путь выводится из соседнего каталога); пустой чиби-слот заменяется кропом головы (nearest → точный colorkey) |
| **Static в редакторе** 🆕 | `portrait_editor/portrait_model.py`, `portrait_properties.py`, `unit_editor/unit_model.py` | Импорт любого размера, превью/чиби как в игре, offsets и анимации отключены для статика |
| **Rename** 🆕 | `portrait-processing/rename-portrait.ts`, `routes/portrait-manager.ts` (`rename:true`), клиент (досье/менеджер) | Имя больше не фиксировано: перенос сквозь библиотеку, векторы (reuse embedding), checkpoint и все *.ltproj (units/portraits/events); JSON-таб применяет имя как есть |
| **Repair CLI** 🆕 | `portrait-processing/repair-portrait-refs.ts` | Лечит рассогласования PNG↔manifest↔units (в т.ч. битые/0-байтовые PNG и шаблон default.ltproj); регистрация PNG-сирот |
| **Локальный current в пикере** 🆕 | `portrait-manager.tsx` | `selection.currentPortraitNid` — снапшот; менеджер ведёт свой current (оптимистично после assign), кнопка/чипы/кольцо обновляются сразу |

### 🆕 Волна 7: Project-scoped портреты + полный JSON-шаблон

| Что | Где | Зачем |
|-----|-----|-------|
| **`?project=` в URL портрета** 🆕 | `CharactersPanel.tsx` (`createGetPortraitUrl`), `unit-display.ts` (`unitPortraitUrl`) | Клиент шлёт `project=<game.directory>` — сервер резолвит units.json и ищет PNG сначала в этом проекте. Чужая старая копия того же имени больше не перекрывает свежую (фикс «залипшего» портрета Shnyr) |
| **Project-scoped резолв + поиск** 🆕 | `server/routes/get-portrait.ts` | Резолв `unitNid` и поиск PNG привязаны к `?project=`: свой проект → библиотека → другие проекты (крайний фоллбэк). Раньше скан всех проектов брал первое совпадение |
| **ETag с хэшем пути** 🆕 | `get-portrait.ts` (`servePng` + `pathTag`) | ETag = `"<mtime>-<size>-<pathHash>"` — разные копии одного имени не дают одинаковый ETag / ложный 304 |
| **Полный JSON-шаблон в досье** 🆕 | `portrait-manager/helpers.ts` (`formToFullMeta`), `portrait-dossier.tsx` | JSON-таб при добавлении/правке показывает ВСЕ поля (включая опциональные species/skinColor/headgear/facialHair/accessories/distinctiveFeatures пустыми строками), а не только базовые. Submit по-прежнему использует `formToMeta` (опускает пустые опциональные) |

### 🆕 Волна 6: Портретный промпт + runtime-overlay + цветной фон

| Что | Где | Зачем |
|-----|-----|-------|
| **`PORTRAIT_ATLAS_LAYOUT_SPEC`** 🆕 | `server/ai/gen-appearance-dossier.ts` | Каноническая спека атласа 128×112 (регионы 1–7, точные offset'ы, правила выравнивания 1:1) — дописывалась сервером к `portraitPrompt` после LLM-ответа. ⚠️ **УДАЛЕНА в Волне 9** — портреты стали статичными, промпт собирается детерминированно |
| **Фон RGB(128,160,128) / #80A080** 🆕 | `gen-appearance-dossier.ts` → 🆕 `build-portrait-prompt.ts` | Единственный плоский шалфейный фон — это `COLORKEY` движка (`lt-maker-fork/app/constants.py`), он становится прозрачным в игре. Сервер нормализует фон библиотеки к нему в `replace-background-color-in-portraits.ts` |
| **Color-key safety** 🆕 | `gen-appearance-dossier.ts` → 🆕 `build-portrait-prompt.ts` + `optimize-portrait-png.ts` | Фон не внутри персонажа; 🆕 в Волне 9 добавлен protect-сдвиг пикселей персонажа от KEY (раньше широкие допуски flood выедали куски) |
| **`portraitPrompt` в спойлере** 🆕 | `CharacterDetailModal.tsx` | Промпт свёрнут по умолчанию (`<details>`), кнопка **Copy prompt** копирует EN-канон, не раскрывая спойлер |
| **`portrait-library-store.ts` (runtime-overlay)** 🆕 | `server/portrait-processing/` | Runtime-оверлей `data/portrait-library.json` (`upserts`/`deleted`) + `applyPortraitLibraryOverlay` — правки из менеджера не трогают `all-portrait-options.ts` (который в графе модулей и рестартил `--watch`) |
| **Автоэкспорт TS** 🆕 | `portrait-library-store.ts` | После каждой мутации (add/update/delete) — `scheduleAutoExport` (дебаунс ~800 мс) → `exportPortraitLibraryToTsSource` → запись `all-portrait-options.ts`. Безопасно благодаря `--watch-exclude=portrait-processing/all-portrait-options.ts` в `deno.json`. Серия мутаций коалесится в одну запись |
| **`--watch-exclude` в `deno.json`** 🆕 | `server/deno.json` | `deno task server` = `deno run --allow-all --watch --watch-exclude=portrait-processing/all-portrait-options.ts server.ts` — запись TS больше не рестартит сервер |
| **`sync-portrait-to-projects.ts`** 🆕 | `server/portrait-processing/` | Раскатка PNG+offsets в `*.ltproj` (pushToProjects из add/update; task `portraits:sync-projects` для массового sync) — после add/update портрет сразу доступен в игре без re-assign |
| **Автодетект рот (96,64)** 🆕 | `auto-frame-portrait.ts` | Канонический источник рта — `(96,64)`, а не `(96,80)` (последний в каноне — unused-блок). Fallback на (96,80) только если (96,64) пустой/однородный (`isFlatPatch`) |
| **AtlasMap регионы 1–7** 🆕 | `atlas-map.tsx` | Схема 128×112 (×1.5) рисует все 7 регионов с нумерацией и названиями; в edit/new — сырой атлас целиком (не кроп); разделители кадров в рядах 6/7; unused-блок (96,80) пунктиром |
| **`merge-docs.py` без автооткрытия** 🆕 | `docs/merge-docs.py` | Убран `os.startfile` / `subprocess` автооткрытие; `--no-open` — no-op для совместимости |

### 🆕 Волна 5: Надёжность structured-output + раса из self-описания

| Что | Где | Зачем |
|-----|-----|-------|
| **null-salvage (`parseWithNullSalvage` / `stripNullFieldsDeep`)** 🆕 | `ai/lib/generate-structured-data.ts` | LLM пишет `null` в опциональных полях (`conceptBeats.note`) — строгий parse падал ×3 («Failed to draft the concept»); null-ключи вырезаются, parse повторяется той же схемой; массивы и обязательные nullable-поля защищены |
| **Коррекционные ретраи (`validationHint`)** 🆕 | `ai/lib/generate-structured-data.ts` | Ретрай несёт текст ошибки Zod/JSON вместо слепого повтора — 3 одинаковых запроса одного типа в прокси исчезают |
| **In-flight dedup (`inFlightCalls`)** 🆕 | `ai/lib/generate-structured-data.ts` | Идентичный параллельный вызов присоединяется к летящему промису — 1 HTTP-запрос на тип; запись живёт до settle |
| **RESPONSE FORMAT правила 4–5** 🆕 | `ai/lib/generate-structured-data.ts` | Опциональные поля — опускать, не занулять; обязательные массивы — всегда `[]` |
| **`.default([])` для recruitableUnits / recruitableUnitRegions** 🆕 | `ai/level/unit-placement/gen-boss-and-player-and-recruitable-unit-coords.ts` | Нет рекрутов = пустой список = провал парсинга (`expected array, received undefined` ×3); + фоллбэк региона (`index % 0` → undefined), skip неизвестных nid вместо throw, дедуп nid, guard'ы тайлов |
| **inferRace: поля по отдельности + контекст-фильтр** 🆕 | `client/src/lib/unit-display.ts` | Человек-имперец больше не «Ork (Goff)»: вражеские упоминания («contemptuous of orks», «fought the Goff clan») не считаются расой персонажа; physicalDescription приоритетнее backstory/personality |

### Волна 4: Живое обновление портретов без перезагрузки

| Что | Где | Зачем |
|-----|-----|-------|
| **`portrait-live-refresh.ts`** | `client/src/lib/` | BroadcastChannel + CustomEvent + MutationObserver + DOM-bump: подставляет новый `?v=` всем `<img src*="/portraits/">` без перезагрузки страницы |
| **`notifyPortraitsChanged` в `api-call.ts`** | `client/src/lib/api-call.ts` | После успешных мутаций `/portrait-manager/{add,update,delete,assign}` публикует событие — все открытые вкладки и модалки обновляются автоматически |
| **`/portrait-library-version`** | `server/routes/` | Эндпоинт версии библиотеки: максимальный mtime PNG в библиотеке и копиях `*.ltproj`. Клиентский polling раз в 5 с для живого обновления из других процессов |
| **`CharactersPanel` без перезагрузки** | `CharactersPanel.tsx` | После Save в менеджере карточки портретов на странице игры обновляют арт мгновенно; fallback-иконки `<User/>` для удалённых портретов тоже появляются без F5 |
| **`portrait-image.tsx` прозрачно обновляется** | `portrait-image.tsx` | DOM-bump живёт параллельно React-рендерам; собственный bump компонента никогда не откатывается назад |

### Волна 3A: Campaign blueprint + castOverrides

| Что | Где | Зачем |
|-----|-----|-------|
| **`CastOverrideSchema` + `campaignStageIndexes`** | `ai/types/chapter-idea.ts` | Явные поля для исправления ролей и трекинга этапов |
| **`narrativeOverview` → campaign blueprint** | `ai/gen-chapter-idea.ts` | Концепт передаётся как постоянный blueprint; `splitCampaignStages` режет его по "Уровень N" |
| **`castOverrides` + `campaignStageIndexes` в схемах** | `ai/gen-chapter-idea.ts` | Блок CAST ALLEGIANCE + STAGE SLICING в промпте |
| **`reconcileRoster` в gen-chapter** | `ai/gen-chapter/gen-chapter.ts` | Детерминированно снимает 'boss' с ростерных персонажей, применяет overrides |
| **HOSTILE_PROFILE-проверка** | `validate-cast-allegiance.ts` | Пропускает override для персонажей, чей профиль уже описывает вражду (rival/bully/bandit/...) |

### Волна 3B: Строгие правила начального ростера

| Что | Где | Зачем |
|-----|-----|-------|
| **Строгое описание `characterIdeas`** | `ai/types/initial-game-idea.ts` | Zod describe явно запрещает 'boss' и требует 'ally' |
| **CAST CONTRACT + STAGE PLAN в промпте** | `ai/gen-initial-game-idea.ts` | 7 правил каста + стейдж-план нумерированных концептов |
| **Валидатор + ретраи в genInitialGameIdea** | `ai/gen-initial-game-idea.ts` | `validateInitialCast` запускается до 3 раз; fix-нота передаётся модели |
| **Нормализация: дедуп + снятие 'boss'** | `ai/gen-initial-game-idea.ts` | После всех ретраев детерминированно убирает дубли и 'boss' с ростера |
| **STILL no 'ally' — громкий warn** | `ai/gen-initial-game-idea.ts` | Если 'ally' так и нет после ретраев, логируется явно |

### Волна 1: Чек-лист концепта и валидаторы

| Что | Где | Зачем |
|-----|-----|-------|
| **conceptBeats + battleBeats + initiationTrial + loadoutPolicy + economyPolicy + victoryCondition + surviveTurns** | `ai/types/chapter-idea.ts` | Структурированные поля вместо прозы, чтобы драфт можно было проверить алгоритмически |
| **`validate-concept-coverage.ts`** | `ai/validators/` | Чек-лист концепта: ≤25% dropped, причины валидны, все персонажи упомянуты, политики соответствуют концепту |
| **`validate-boss-allegiance.ts`** | `ai/validators/` | Босс — враг из enemyFaction; союзники-наставники уходят в initiationTrial |
| **`validate-cast-allegiance.ts`** | `ai/validators/` | Протагонист='ally', roster без 'boss', каждый 'enemy non-boss' обоснован, HOSTILE_PROFILE-проверка |
| **`validate-initial-cast.ts`** | `ai/validators/` | Ростер: есть 'ally', нет 'boss', каждый enemy обоснован, stage plan при наличии этапов |
| **Ретраи до MAX_DRAFT_ATTEMPTS=3** | `gen-chapter-idea.ts`, `gen-initial-game-idea.ts` | Валидаторы запускаются в цикле, ошибка передаётся модели как fix-нота |

### Волна 2A: Устранение двойного драфта + биты боя

| Что | Где | Зачем |
|-----|-----|-------|
| **`approved-draft-store.ts`** | `ai/lib/` | Хранилище полной ChapterIdea + концепта кампании. TTL 24ч. Ключ: `(project, chapter)` |
| **`assemble-battle-beat-events.ts`** | `ai/events/` | Компилятор battleBeats → события движка. `itemAction` через `processEventItems` с convoy-пробой |
| **`formatDraftText` с новыми секциями** | `routes/draft-chapter-idea.ts` | Рендер: Campaign Stage / In-Battle Moments / Initiation Trial / Cast Role Corrections / Chapter Rules / Concept Coverage |
| **`resolveApprovedIdea` в `gen-chapter.ts`** | `ai/gen-chapter/gen-chapter.ts` | Второй genChapterIdea НЕ вызывается — берётся сохранённая структура |

### Волна 2B: Победа по концепту + целостность уровня

| Что | Где | Зачем |
|-----|-----|-------|
| **`assemble-level.ts` читает `victoryCondition`** | `ai/level/assemble-level.ts` | Objective.win: defeat_boss/rout/survive/protect. Строки из ENGINE_UI_STRINGS |
| **`build-events.ts` под условия победы** | `ai/gen-chapter/build-events.ts` | `Defeat Boss` / `Defeat All Enemies` / `Survive Turns` / `Party dies` |
| **`protect_unit` учитывает имя защищённого** | `ai/gen-chapter/build-events.ts` | Условие проигрыша: `game.check_dead(protectedNid)` |
| **Безоружный старт по `loadoutPolicy`** | `ai/gen-chapter/build-events.ts` | `give_item` с базовым оружием по weapon ranks (страховка) |
| **Экономика под `economyPolicy`** | `ai/gen-chapter/build-events.ts` | convoy/market/money только если политика разрешает; teeth/none → без золота |
| **`append-party.ts`** | `game-engine-io/write-chapter/` | Создаёт запись в parties.json для `level.party` |
| **`write-chapter.ts` + `assertLevelIntegrity`** | `game-engine-io/write-chapter/write-chapter.ts` | После всех операций сверяет party/roam_unit/objective.win |

### Волна 2C: Дедупы и чистка

| Что | Где | Зачем |
|-----|-----|-------|
| **`get-level-units.ts` дедуп по nid** | `ai/level/get-level-units.ts` | Один персонаж = один юнит на карте; `placedNids` Set |
| **`create-unit-datas.ts` дедуп + loadoutPolicy** | `ai/create-unit-data/create-unit-datas.ts` | Принимает `loadoutPolicy`; weaponlessStart исключает оружие из starting_items |
| **`mergeCharacters` по nid** | `create-next-chapter.ts` | Ростер сливается, а не конкатенируется. Дубли с одинаковыми firstName обновляются |
| **Чистка orphan-персонажей при регенерации** | `routes/regenerate-current-chapter.ts` | Удаляет из characters/usedPortraits/deadCharacters только тех, кого нет в оставшихся главах |

### Предыдущие волны (до работы над верностью)

| Что | Где | Зачем |
|-----|-----|-------|
| **Карточка персонажа = только сгенерированная информация** | `CharacterDetailModal.tsx`, `unit-display.ts` | Убраны секция Appearance, Skin, портретный футер |
| **Перевод лора персонажей** | `translate-character-lore.ts`, `character.ts`, `create-next-chapter.ts` | `characterIdea_translated` + маркер языка, 13 полей |
| **Нативный OS-пикер PNG** | `native-portrait-picker.ts`, `portrait-file-picker.ts` | Тёплый PowerShell + WinForms; TopMost-owner НА ЭКРАНЕ; busy-guard, watchdog, abort-reset |
| **POST /portrait-manager/update + /assign** | `server/routes/portrait-manager.ts` | Редактирование без delete+re-add; assign в units.json + portraits.json + БД |
| **GET /game-roster** | `server/routes/get-game-roster.ts` | Живые units.json + classes.json + индекс портретов |
| **Pixelify Sans — текущий кириллический шрифт** | `resources/fonts/CyrillicFont.ttf`, `bmpfont.py` | `CYR_SIZE_DELTA=-2`, `CYR_CAP_HEIGHT=7` — чистый кегль |
| **Flow-автопагинация всех диалогов** | `dialog_box.py` | `\|` → пробелы, пагинация каждые N строк, wait только при полном боксе |
| **Контент-aware перевод событий** | `translate-locale.ts`, `append-events.ts` | Канон и перевод определяются по содержимому (кириллица/латиница) |
| **Granular per-call LLM кэш** | `llm-call-cache.ts`, `generate-structured-data.ts` | Атомарная запись (`tmp` + `rename`), auto-pruning >7 дней |
| **`Promise.allSettled` в gen-chapter** | `gen-chapter.ts` | Падение одной ветки не прерывает соседние |
| **Вариант B: двухфазное создание игры** | `create-game.ts`, `create-next-chapter.ts`, `useGameDetail.ts` | Игра создаётся БЕЗ пролога; пролог — отдельный клик |
| **`narrativeOverview`** | `Game`, `create-game.ts`, `create-story.tsx`, `GameDetailPage.tsx` | Полный концепт в БД как источник правды |
| **`originalTitle` для slug** | `create-game.ts`, `initialize-project.ts` | NID/путь из английского названия |
| **Pending-кэш главы** | `server/data/pending-chapters/` | Падение после genChapter не теряет главу |