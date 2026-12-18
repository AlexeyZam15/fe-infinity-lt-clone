## 🧠 AI Pipeline: создание игры (Вариант B)

Создание игры разделено на две фазы: автоматическая подготовка мира и генерация пролога по клику пользователя.

```text
=== ФАЗА 1: _runGameCreationPipeline (автоматически, server/routes/create-game.ts) ===
0. INITIALIZE_PROJECT      → initialize-project.ts
└─ slug/NID/путь из originalTitle; title (переведённый) — отображаемое имя
└─ insertGame(partialGame) с chapters: [], characters: []
🆕 UNIVERSE CANON (до шага 1) → resolveUniverse(body.universe | resume.worldSummary.universe,
└─ worldDescription, tone, projectName) — детерминированно, без LLM; лог «Universe canon resolved»
1. CREATE_WORLD            → gen-world-summary.ts
├─ worldDescription = narrativeOverview?.trim() || description
├─ 🆕 universe: имя сеттинга + блок UNIVERSE CANON (scope=world): подмена сеттинга generic fantasy
│   запрещена, первая фраза описания называет вселенную, engine-talk («adapted for FE8») запрещён
├─ 🆕 поле universe перезаписывается сервером (canon.label) — модели имя не отдаётся на откуп
└─ checkpoint: game.worldSummary (+ universe, + *_translated)
🆕 resume: если worldSummary уже есть, но universe пуст — бэкфилл + checkpoint (без LLM)
2. SELECT_MUSIC            → (UI-шаг)
3. DESIGN_WORLD_MAP        → choose-top-level-music.ts
└─ checkpoint: game.previousChapterMusic = [topLevelMusics]
4. GENERATE_STORYLINE      → gen-initial-game-idea.ts
├─ narrativeOverview = PRIMARY BLUEPRINT + CAST CONTRACT + STAGE PLAN
├─ 🆕 UNIVERSE CANON (scope=cast): виды/фракции/ранги/валюта/вера франшизные; строка «Universe / setting:»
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
├─ 🆕 UNIVERSE CANON (scope=chapter) из worldSummary.universe: фракции/ранги/валюта/лут-флавор
├─ 🆕 Чек-лист conceptBeats + battleBeats + policies
├─ 🆕 4 валидатора с ретраями
└─ 🆕 saveApprovedDraft (полная ChapterIdea + narrativeOverview)
└─ formatDraftText рендерит: Campaign Stage / Intro / Battle / In-Battle Moments / Initiation Trial /
Boss / Enemy Faction / New Playable / Non-Battle / Outro / Cast Role Corrections / Chapter Rules /
Concept Coverage / End of Chapter Choice
└─ { draftText, draftTextOriginal, chapterNumber } → ChapterPromptDialog (фаза review)
9. POST /generate-next-chapter → createNextChapter
├─ 🆕 UNIVERSE CANON: resolveUniverse(worldSummary.universe, narrativeOverview, world, tone);
│   если universe пуст — записывается в game.worldSummary + insertGame (lazy-бэкфилл, без LLM)
├─ 🆕 resolveApprovedIdea — использует утверждённый ChapterIdea ЦЕЛИКОМ (без второго LLM)
├─ runWithLlmCacheContext → genChapter:
│   ├─ 🆕 reconcileRoster (castOverrides + детермин. снятие 'boss')
│   ├─ createUnitDatas (с loadoutPolicy + дедуп)
│   ├─ batchGenerateNarrativeEvents (с battleBeatConversations)
│   └─ buildEvents (victoryCondition + battleBeatEvents + экономика под концепт + безоружный старт)
├─ 🆕 attachAppearanceDossiers(ctx.universe) — 🎲 СЛУЧАЙНЫЙ РОЛЛ внешности каждого нового персонажа
│   (жёстко только явные указания внешности из лора; ROLL SEED = nonce против per-call кэша;
│   🆕 race sticky из лора, raceTraits = ДОСЛОВНАЯ копия общего канона расы — один LLM-вызов
│   на (игра, раса, вселенная, ревизия) через ensureRaceDossier, канон франшизный;
│   🆕 expression = блок библиотеки (8 шт.), ВЫБРАННЫЙ LLM ПОД ХАРАКТЕР персонажа
│   (меню + personality/role/backstory в промпте; ролл — только fallback),
│   eyes = только посадка, accessories = headwear;
│   🆕 summary прогоняется санитайзером (глаза → dark eyes, предметы вырезаются, размер по виду);
│   🆕 portraitPrompt собирается детерминированно БЛОКАМИ v20.3 (бюст 4:3 1K, 14 цветов),
│   без LLM и без спеки атласа)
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
и отдаётся клиенту как `creationError`. 🆕 Вселенная при resume берётся из `body.universe` →
`existingGame.worldSummary.universe` → детект по концепту.

### 🆕 UNIVERSE CANON: сеттинг как отдельная сущность

**Проблема, которую это лечит:** «Warhammer 40k» жил только внутри прозы (`narrativeOverview` /
`worldSummary.description`). До генератора расы и внешности доезжали лишь **первые 1200 символов** пересказа
сюжета, где франшизы могло не быть вовсе, а рядом лежало «adapted for the Fire Emblem 8 engine» → модель
считала вселенной Fire Emblem и рисовала орка как фэнтезийного гуманоида.
**Решение** — `server/ai/universe-canon.ts` (чистый модуль: без Deno-IO, без LLM, без импортов проекта):

```text
UNIVERSE_CANONS[]  — 14 сеттингов: warhammer40k · warhammerFantasy · ageOfSigmar · fireEmblem ·
fallout · starWars · starTrek · tolkien · cyberpunk · dnd · warcraft ·
souls · massEffect · halo   (+ custom / generic)
каждый: { key, label, test (маркеры детекта), species, cast, gear, palette, forbidden }
detectUniverse(...texts)              → первое совпадение по маркерам (специфичное раньше общего);
«warhammer» без уточнения → 40k
resolveUniverse(explicit, ...texts)   → явное имя → детект → custom-канон → null
universeCanonBlock(canon, scope)      → компактный BINDING-блок; "" если вселенная не определена
scope: world | cast | species | appearance | chapter
```

- **Приоритет в промптах:** `UNIVERSE CANON > LORE CONSTRAINTS > SPECIES CANON > RANDOM ROLL > фантазия модели`.
- **ENGINE ≠ UNIVERSE** (строка `ENGINE_NOTE` в каждом мире/касте/главе): классы, типы оружия
  (Sword/Lance/Axe/Bow/Anima/Light/Dark/Staff), предметы и статы остаются ванильными FE8; вселенная меняет лор,
  виды, фракции, имена, материалы и арт. Engine-talk в тексте мира запрещён.
- **Хранение:** `worldSummary.universe` — персистится вместе с JSON-блобом `world_summary`, поэтому
  **новой колонки и миграции БД нет**, а поле автоматически доезжает до всех генераторов, получающих
  `worldSummary` целиком (`genInitialGameIdea`, `genChapterIdea`).
- **Строковые консьюмеры** (`genRaceDossier`, `genAppearanceDossier`, роуты) получают `universe` отдельным
  параметром; если вызывающий его не передал — резолвят детектом из `worldName`/`worldDescription`/`tone`.
- **Lazy-бэкфилл старых игр:** `create-next-chapter.ts` и `/appearance-dossier` дозаливают
  `worldSummary.universe` при первом же касании (без LLM, без реролла лица) → чип вселенной появляется
  в World & Lore. 🆕 **Волна 15:** видовая анатомия становится франшизной **автоматически** — кэш расы несёт
  штамп `universe` + `canonRev`, legacy/чужая вселенная считается устаревшей и перегенерируется при первом
  касании `/appearance-dossier` (ручной `forceRace` остаётся только для принудительной перегенерации).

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
│   • 🆕 UNIVERSE CANON (scope=chapter) из worldSummary.universe   │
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
│     🆕 🎲 ролл внешности (v20.3, канон вселенной, выражение      │
│     под характер) → перевод → запись                            │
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
- 🆕 Канон вселенной ограничивает **фракции, ранги, валюту, веру и материалы**, но не отменяет концепт:
  предметы-награды остаются ванильными FE8-nid, а их флавор в тексте — франшизным.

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
| Мир | `gen-world-summary.ts` | `worldName_translated`, `description_translated`; 🆕 `universe` — канон, **не
переводится** (имя франшизы) |
| Начальная идея | `gen-initial-game-idea.ts` | `backstory_translated`, `plotDirections_translated` (тот же
порядок/длина), `additionalNotes_translated`; `characterIdeas` **не переводятся** |
| Концепт главы | `gen-chapter-idea.ts` + `ChapterIdeaWithTranslationSchema` | объект `displayTranslation` |
| 🆕 Лор персонажей | `translate-character-lore.ts` | `characterIdea_translated` + `characterIdea_translated_lang` (13
полей, имена не переводятся) |
| События главы (движок) | `create-next-chapter.ts` + `appendEvents` | перевод в `_source` файла events.json; английский
канон в `_source_original` и в БД |
| UI-строки движка | `translate-locale.ts` + `ENGINE_UI_STRINGS` | `translations.json` (ключ = английская строка,
значение = перевод); overrides для коротких меток поверх спрайтов |
| 🆕 Досье внешности | `gen-appearance-dossier.ts` (`translateDossierFields`) | `appearanceDossier_translated` +
`appearanceDossier_lang`; переводятся **14 визуальных полей** — `portraitPrompt` НЕ переводится (детерминированный
EN-канон, 🆕 **блочный формат v20.3**). 🆕 `raceTraits` берётся из перевода **общего канона расы**
(`entry.translated.anatomy`), чтобы строка была идентична у всех персонажей вида. 🆕 Смена языка = только перевод
снапшота, **без нового ролла**. 🆕 При `pickExpression` переводится **одно поле** `expression` (одна строка),
остальные переводы не трогаются |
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