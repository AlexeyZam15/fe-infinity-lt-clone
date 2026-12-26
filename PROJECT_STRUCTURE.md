# Root Directory Overview

```text
C:\fe-infinity-lt-clone\fe-infinity-lt\
├── client/                  # React + Vite + TypeScript
├── server/                  # Deno + TypeScript
├── electron/                # Electron-обёртка + embedded Python движка
├── landing/                 # Next.js landing
├── lt-maker-fork/           # Форк LT Maker (Lex Talionis), отдельный git-репозиторий
├── docs/                    # merge-docs.py + parts/01..13
├── PROJECT_STRUCTURE.md     # Единственный полный документ (склейка частей)
└── README.md
```

Шрифтовая тулза и логи-ридер — **на уровень выше**, в `C:\fe-infinity-lt-clone\`
(`install-cyr-font.ps1`, `font_mixer.py`, `read-logs.py`, `font_preview.png`).

### Документация: `docs/parts/`

Правки вносятся в части, склейка **перезаписывает `PROJECT_STRUCTURE.md`** (второго полного файла нет).
| Часть | Содержание |
|-------|------------|
| `01-structure-ui.md` | Деревья репо/client/server, World & Lore, 🆕 Chapter Story, спойлеры страницы |
| `02-fidelity-i18n.md` | Верность концепту, 🆕 тайминг/порядок battleBeats и семантика take, переводы, валидация
классов |
| `03-engine-fonts-dialogs.md` | Кириллица/TTF, меню, диалоги, 🆕 letterbox дисплея и колесо мыши, шрифтовая тулза |
| `04-portraits-conveyors.md` | Конвейеры портретов, class icons, статики, hairstyle, офлайн-сборка атласа,
авто-генерация + portrait fit, pre-atlas исходник и защита от дублей |
| `05-roster-dossier.md` | Ростер юнитов, портрет-фит %, AI-досье внешности, карточка/спойлеры, пакетный проход
портретов |
| `06-portrait-manager.md` | Менеджер, живое обновление, нативный пикер, Build atlas |
| `07-desktop-ltmaker.md` | Electron, Landing, LT Maker Fork |
| `08-api-portraits.md` | API Endpoints, GET /portraits, /portrait-match, 🆕 GET /game-chapter-story, originalImageBase64
и идемпотентный add |
| `09-ai-pipeline-chapter.md` | AI Pipeline, генерация главы, канон вселенной, скоринг портретов, финальная стадия
портретов |
| `10-cache-reliability-progress.md` | Кэши, structured-output, прогресс |
| `11-db-types.md` | БД и серверные типы (hairstyle, portrait fit, LoadingAction "portraits", PortraitPrepState) |
| `12-ops-logs.md` | Incomplete games, группировка, запуск, логи, 🆕 CLI перекомпоновки битов, чистка сирот и PS-грабли
JSON |
| `13-summary.md` | Сводка возможностей |

```powershell
python C:\fe-infinity-lt-clone\fe-infinity-lt\docs\merge-docs.py
# опции: --out <path> (альтернативный вывод), --source <path> (сверка, exit 1 при расхождении)
```

- Склейщик = конкатенация `parts/*.md` по сортировке имён; порядок задают префиксы `01..13`.
- Части — UTF-8 без BOM, каждая заканчивается переводом строки (иначе строки склеиваются).
- Автооткрытия нет; `--no-open` — no-op. После намеренных правок `--source` против старого исходника не нужен.
- ⚠️ Обратной нарезки нет: `docs/split-docs.ps1` на диске отсутствует. Источник правок — **части**.

---

## 1. **Frontend (`client/`)** — React + Vite + TypeScript

```text
client/src/
├── routes/
│   ├── home-page.tsx / create-story.tsx / settings-page.tsx
│   ├── portrait-manager-page.tsx        # обёртка /#/portraits + реэкспорт { PortraitManager }
│   ├── portrait-manager/
│   │   ├── portrait-manager.tsx         # оркестратор: CRUD, фильтры, selection, rename
│   │   ├── types.ts / constants.ts / helpers.ts   # helpers: splitHairDescription, speciesKey
│   │   ├── optimize-portrait-png.ts     # passthrough: IHDR, лимит 24 МБ, исходные байты
│   │   ├── atlas/                       # офлайн-сборка атласа 128×112 (порт движка страницы)
│   │   │   ├── auto-atlas.ts            # оркестратор: зеркало → детект → кадры → атлас → File
│   │   │   ├── frames.ts                # buildPixelAnimations: 3 анимации из кадров
│   │   │   ├── smile-side.ts            # smileSideForFace: сторона улыбки у повёрнутого лица
│   │   │   ├── index.ts                 # публичные реэкспорты модуля
│   │   │   ├── core/ · face/ · eyes/ · mouth/ · atlas/
│   │   └── components/                  # portrait-card / portrait-dossier (Build atlas) /
│   │                                    # atlas-map / rows
│   └── game-detail-page/
│       ├── GameDetailPage.tsx           # Header → Story Overview → World & Lore → 🆕 Chapter Story → Actions + Characters
│       ├── useGameDetail.ts             # состояние, фазы chapter prompt, retry, polling, стадия портретов
│       ├── types.ts                     # LoadingAction "portraits" | null, PortraitPrepState
│       └── components/                  # GameDetailHeader / GameDetailActions / ConfirmDialogs /
│                                        # FixGameBugsDialog / NewGameModal / ChapterGenerationModal /
│                                        #   PortraitPrepPanel (внутри модала) /
│                                        # ChapterPromptDialog / галка Generate portraits + порог /
│                                        # WorldLorePanel / 🆕 ChapterStoryPanel /
│                                        # CharactersPanel (фильтр главы + Score portraits + % бейджи) /
│                                        # CharacterDetailModal (портрет-фит + авто-генерация) /
│                                        # PortraitPickerDialog / UnitDetailModal
├── components/ui/                       # games-grid, game-idea-selector, portrait-image, лоадеры
├── components/magicui/ · components/settings/api-key-settings.tsx
├── lib/
│   ├── api-call.ts                      # HTTP + публикация portrait-library-changed после мутаций
│   ├── portrait-live-refresh.ts         # шина живого обновления портретов
│   ├── portrait-file-picker.ts          # Electron IPC → серверный OS-диалог → FS API
│   ├── use-generation-progress.ts       # polling 1 с
│   ├── unit-display.ts                  # ранги E–S, inferRace, classPortraitUrl, isObstacleKlass
│   ├── portrait-auto-pipeline.ts        # headless-конвейер 6→7→6.1→8: генерация → атлас → save/update → assign → %
│   └── asset-path.ts / game-ideas.ts / use-portrait-frame.ts (legacy)
├── types/game.ts                        # клиентские зеркала серверных типов (+ portrait fit типы)
└── App.tsx / main.tsx                   # хеш-роутер (+ /portraits)
```

Поведение компонентов описано в профильных частях: панель персонажей и карточка — «🪖 Ростер всех юнитов»;
менеджер и пикер — «🎨 Portrait Manager»; офлайн-сборка атласа — «🎨 Портреты: конвейеры» → «Конвейер 7»;
портрет-фит и авто-генерация — «Конвейер 8» и «🪖 Ростер»; пакетный проход портретов при создании главы —
«✏️ Генерация главы» → «Финальная стадия: портреты»; фазы концепта — «✏️ Генерация главы»;
retry — «💾 Уровни кэша»; incomplete-состояния — «🎮 Incomplete Games».
Специфика рендера:

- **`portrait-image.tsx`** — `<img>` с fallback `<User/>`, `?v=sessionVersion` + DOM-bump шины;
  `object-contain` для кадров ≠ 96×80 / 80×72, `object-cover` для стандартных.
  Опциональный `onMissing` срабатывает при ошибке загрузки ИЛИ когда сервер отдал прозрачный 1×1
  (PNG не найден) — потребитель показывает явное «портрета нет»; прежнее поведение (скрытие битой картинки /
  `onError`) не меняется.
- **Спойлеры страницы игры** — сворачиваемые блоки: `Story Overview` (раскрыт до пролога, свёрнут после),
  🆕 `Chapter Story` (раскрыта, когда есть главы) и каждая сцена внутри, панель `Characters` целиком
  и каждая роль-группа внутри, секции `World & Lore`, секции карточек персонажа/юнита.
  Паттерн один: кнопка-шапка с иконкой + заголовок + шеврон `ChevronDown` (`rotate-180` когда раскрыто),
  `aria-expanded`, содержимое рендерится только при `open`. По умолчанию секции раскрыты.
- **`chapter-generator-loader.tsx`** — `mode="game"` 8 шагов, `mode="chapter"` 17; индекс клампится.
  Стадия портретов НЕ является шагом серверного лоадера: она рисуется отдельной панелью
  `PortraitPrepPanel` поверх модала (см. «✏️ Генерация главы»).

---

## World & Lore Panel (`WorldLorePanel.tsx`)

Показывает всё, что сгенерировалось на фазе 1 (до пролога). Персонажи здесь не отображаются.

```text
World & Lore  [Universe: <label>]  [Pre-prologue badge]
├── Original title (если отличается от title)
├── 🌍 World            worldName + description + строка "Universe: <label>"
├── 📜 Backstory        initialGameIdea.backstory
├── 💡 Plot Directions  initialGameIdea.plotDirections
├── 💬 Additional Notes initialGameIdea.additionalNotes
└── 🎵 Main Themes      previousChapterMusic.flat() → уникальные, prettifyMusicName()
```

- Раскрыта, пока `chapters.length === 0`; после пролога свёрнута. Нет данных → `null`.
- Каждая секция внутри (`LoreSection`) — отдельный спойлер, раскрыта по умолчанию; клик по шапке сворачивает.
- Имя вселенной не переводится. `LoreText` / `LoreList`: `*_translated` основным текстом, английский
  в спойлере «Original (English)»; списки сопоставляются **по индексу** с fallback на оригинал.
- Прерванное создание (нет `initialGameIdea`) — подсказка «resume creation to continue».

---

## 🆕 Chapter Story Panel (`ChapterStoryPanel.tsx`)

Читалка истории **конкретной главы** — то, чего раньше в интерфейсе не было вообще: текст главы жил только
в `events.json` проекта и в БД, а сайт показывал лишь концепт кампании (`Story Overview`) и лор мира.

```text
Chapter Story  [N chapters]
├── табы глав: Prologue / Chapter N — <title>   + кнопка Refresh (перечитать events.json)
├── Objective: <level.objective.simple>
├── 📜 Intro     idea.intro   (+ displayTranslation)
├── ⚔️ Battle    idea.battle  (+ displayTranslation)
├── 💬 Outro     idea.outro   (+ displayTranslation)
├── Dialogue script [M scenes]   ← ЖИВОЙ events.json проекта
│   └── сцена = спойлер: <name> [trigger] · if: <condition>
│       ├── реплики (speak / narrate / textbox / choice с опциями)
│       ├── Original (English) — весь сценарий сцены из _source_original
│       └── Raw event script (N lines) — сырой _source
└── 💀 Death quotes & global events (свёрнута)
```

- **Два независимых источника.** Проза (`intro/battle/outro`) берётся из `chapter.idea` уже загруженной игры;
  сценарий диалогов — `GET /game-chapter-story?directory=X.ltproj` (см. «📡 API Endpoints»). Поэтому при ошибке
  эндпоинта проза всё равно читается, а блок сценария показывает alert с «Try again».
- **Перевод прозы — толерантный резолв.** Форма `idea.displayTranslation` исторически менялась, поэтому
  `translatedField()` пробует `displayTranslation.<field>`, `<field>_translated`, `displayTranslation.fields.<field>`,
  `displayTranslation.idea.<field>`, `displayTranslation.<lang>.<field>` и `idea.<field>_translated`; перевод,
  совпадающий с каноном, считается отсутствующим. Нет перевода → показывается английский канон (панель не ломается).
- **Ленивая загрузка**: запрос только когда панель раскрыта; зависимости — `directory` и `chapters.length`
  (новая глава → перечитывание), плюс ручной **Refresh** после Translate или правок в LT Maker.
- Активная глава: последняя, пока пользователь не выбрал другую; выбор не сбрасывается эффектом.
- Сцены: первая раскрыта, остальные свёрнуты; `Death quotes & global events` свёрнуты всегда.
- Если сценарий без кириллицы — подсказка «English only — press Translate…».
- Панель возвращает `null`, пока `chapters.length === 0`.

---

## 2. **Backend (`server/`)** — Deno + TypeScript

```text
server/
├── main.ts / server.ts / deno.json      # вход, роутер, tasks (--watch-exclude=all-portrait-options.ts)
│                                        # server.ts прогревает нативный пикер ПОСЛЕ serve()
├── create-next-chapter.ts               # пайплайн главы (см. «💾 Уровни кэша») + скоринг портретов
├── run-game.ts / run-editor.ts          # embedded Python, fire-and-forget
├── _logs/ltproj/0.log                   # JSON-логи
├── routes/
│   ├── index.ts                         # роутер; горячие роуты (game-roster, game-chapter-story,
│   │                                    #    portrait-match) — СТАТИЧЕСКИЕ импорты (фикс паники module map)
│   ├── create-game.ts                   # create/resume + checkpoint'ы + прогресс
│   ├── get-portrait.ts / get-game-roster.ts
│   ├── 🆕 get-chapter-story.ts          # сценарий главы из живого events.json (читалка Chapter Story)
│   ├── portrait-manager.ts              # list/add/update/delete/assign/auto-frame/image/pick-file
│   ├── portrait-manager-fill-json.ts / portrait-manager-generate.ts
│   ├── portrait-match.ts                # портрет-фит: GET / POST / record / score-chapter
│   ├── appearance-dossier.ts / portrait-library-version.ts
│   ├── generate-next-chapter.ts / regenerate-current-chapter.ts / draft-chapter-idea.ts
│   ├── run-game.ts / run-editor.ts / delete-game.ts / repair-game.ts
│   └── translate-locale.ts / translate-json.ts / generation-progress.ts
├── ai/
│   ├── gen-game-idea.ts / gen-world-summary.ts / gen-initial-game-idea.ts / gen-chapter-idea.ts
│   ├── gen-and-save-title-image.ts / choose-top-level-music.ts / repair-game.ts
│   ├── choose-portrait.ts / choose-portraits.ts / score-portrait-match.ts
│   ├── portrait-match.ts                # портрет-фит: скоринг + дисковый стор
│   ├── universe-canon.ts                # 14 сеттингов, resolveUniverse (чистый модуль)
│   ├── portrait-expression-library.ts   # 8 EXPRESSION-блоков (чистый модуль)
│   ├── build-portrait-prompt.ts         # детерминированный промпт v20.3
│   ├── gen-appearance-dossier.ts        # ролл, refreshDossierSnapshot, repickExpression
│   ├── gen-race-dossier.ts / race-dossier-store.ts / infer-race.ts
│   ├── gen-portrait-metadata-from-image.ts   # vision Fill JSON (hairstyle — обязательный ключ)
│   ├── translate-strings.ts / translate-locale.ts / engine-ui-strings.ts / translate-character-lore.ts
│   ├── gen-villager-dialogue.ts / gen-villager-dialogues-batch.ts
│   ├── create-unit-data/ · lib/ · validators/ · types/ · gen-chapter/ · level/
│   └── events/                          # assemble-battle-beat-events · 🆕 item-transfer-commands
│                                        # 🆕 reapply-battle-beats (CLI) · batch-generate-narrative-events
├── portrait-processing/
│   ├── all-portrait-options.ts          # git-источник PortraitMetadata[]
│   ├── portrait-library-store.ts        # оверлей + автоэкспорт TS
│   ├── write-all-portrait-options.ts / sync-portrait-to-projects.ts
│   ├── library-portrait-image.ts        # кэш сырых PNG; crop=1 только для атласа
│   ├── optimize-portrait-png.ts         # bake 96×80 / lossless + CLI + originals guard
│   ├── auto-frame-portrait.ts / canonical-species.ts / backfill-portrait-metadata.ts
│   ├── rename-portrait.ts / repair-portrait-refs.ts
│   ├── build-portrait-embedding-text.ts / save-vectors-for-all-portraits.ts
│   └── process-all-portraits.ts / gen-portrait-metadata.ts / manage-portrait-checkpoints.ts
├── map-processing/ music-processing/ scene-background-processing/ map-region-processing/
├── vector-db/                           # similarity-search, create-embedding, vector-store,
│                                        # seed-data/ (git) → data/ (runtime), ui-translation-cache/
├── data/                                # portrait-library.json, generated-portraits/, race-dossiers/,
│                                        # portrait-checkpoints/, pending-chapters/, approved-drafts/, llm-cache/,
│                                        # portrait-matches/
├── game-engine-io/                      # initialize/create/get-class-nids/repair/write-chapter/write-character
├── types/                               # game, chapter, character/, events/event, level, portraits/, fe8-class
├── db/games.ts                          # SQLite + normalizeGameDossiers при каждом чтении
├── lib/                                 # native-portrait-picker (EncodedCommand + ретраи прогрева),
│                                        # sluggify, current-logger, friendly-error, …
└── assets/
├── portraits/<name>.png             # атлас 128×112 as-is ИЛИ готовый кадр 96×80 (статик)
├── portraits/originals/<name>.png   # нетронутый аплоад СТАТИКА
├── portraits/originals/<name>.source.png  # нетронутый pre-atlas исходник ГЕНЕРАЦИИ
└── generic-portraits/               # Man1..3 / OldMan1 / Woman1..2 — жители, НЕ лица классов
```

⚠️ Кириллического TTF в `server/assets` нет — единственный источник шрифта: `*.ltproj/resources/fonts/`.## 🎯 Верность концепту: системные гарантии

Концепт исполняется буквально: драфт проверяется алгоритмически, внутримбоевые моменты компилируются
в события движка, роли каста сверяются с концептом.

### Контракт `ChapterIdea`

Полный тип — в «📊 Ключевые типы». Поля верности:
| Поле | Назначение |
|------|------------|
| `conceptBeats[]` | Атомарный чек-лист: `kind`, `where`, `status` (covered/adapted/dropped) + `note` |
| `battleBeats[]` | Исполняемые моменты: `when` = battle_start / turn / after_combat / enemy_death, `itemAction` |
| `initiationTrial` | Нелетальный ритуал с дружественным NPC вместо убийства «босса-наставника» |
| `castOverrides[]` | Исправление ролей персонажей начального ростера |
| `campaignStageIndexes[]` | Какие этапы кампании покрывает глава |
| `victoryCondition` / `surviveTurns` | defeat_boss · rout_all_enemies · survive_turns · protect_unit · seize_tile ·
reach_tile |
| `loadoutPolicy` | `weaponlessStart` (имена) + `scavengeWeaponInBattle` |
| `economyPolicy` | `currency` (gold/teeth/none), `grantMoney`, `openMarket`, `convoy` |

### Валидаторы с ретраями (`MAX_DRAFT_ATTEMPTS = 3`)

| Валидатор | Что проверяет |
|-----------|---------------|
| `validateConceptCoverage` | чек-лист полный, ≤25% dropped, причины валидны, персонажи упомянуты, политики соответствуют концепту |
| `validateBossAllegiance` | босс ≠ союзник, `firstSeenAs='boss'`, не «friendly gatekeeper», из enemyFaction |
| `validateCastAllegiance` | есть 'ally'-протагонист, ростер без 'boss', каждый 'enemy non-boss' обоснован |
| `validatePlayerInIntro` | каждый 'ally' упомянут в intro |
| `validateInitialCast` | начальный ростер: ally есть, boss нет, enemy обоснован (в `genInitialGameIdea`) |

Ошибка валидатора уходит модели как fix-нота на следующем attempt.

### Approved-draft-store

`data/approved-drafts/<project>-<chapter>.json` хранит **полную** `ChapterIdea` + концепт кампании.
`gen-chapter.ts` по `(projectName, chapterNumber)` использует структуру как есть, если blueprint не менялся, —
второго вызова `genChapterIdea` нет. TTL 24 часа.

### Campaign Blueprint

`game.narrativeOverview` — постоянный концепт кампании: режется на нумерованные этапы (`Уровень N` /
`Level N` / `Stage N`), закрытые этапы трекаются через `campaignStageIndexes` прошлых глав, глава обязана
покрыть следующий открытый этап (пассивные склеиваются с соседними). `plotDirections` — системные
направления (механики, эскалация, финал), **не** конкурирующий план глав.

### Reconciliation ролей

`reconcileRoster` до дизайна юнитов применяет `castOverrides` и детерминированно снимает 'boss' с любого
ростерного персонажа, кроме настоящего босса главы (страховка для старых игр).

### 🆕 Компиляция battleBeats: время, порядок, приоритеты

`assemble-battle-beat-events.ts`. **Порядок исполнения задаётся `priority`, а не порядком в файле:**
движок сортирует события **по возрастанию** (`lt-maker-fork/app/events/event_manager.py:51` —
`sorted(triggered_events, key=lambda x: x.priority)`), при равных приоритетах порядок отдан на волю
обхода `DB.events` и **не гарантирован**. Outro и win-события генерятся с `priority: 20`.
| `when` | Триггер / условие | priority | Смысл |
|--------|-------------------|----------|-------|
| `battle_start` | хвост intro (`introTailCommands`) | — | ритуал/реплика до боя |
| `turn` | `turn_change` + `game.turncount >= N` | `20 + idx` | внутрибоевой момент на ходу N |
| `enemy_death` | `unit_death` + `unit.team == 'enemy'` | `20 + idx` | момент при гибели врага |
| `after_combat` / `battle_end` | **`level_end`** + `True` | **`10 + idx`** | **финал главы**, строго ДО outro |

- ⚠️ `after_combat` больше **не** компилируется в `combat_end` + `True`: такое событие срабатывало в конце
  **первого же боя**, а не главы. Финальные биты живут в `level_end` с приоритетами `10, 11, 12…`
  **по порядку в массиве `battleBeats`** — трофей → конфискация → сцена у костра.
- `battle_end` принимается компилятором как явный синоним финала (для ручных/старых идей); в Zod-схеме
  `BattleBeatSchema.when` по-прежнему четыре значения, модель пишет `after_combat`.
- Индексы приоритетов считаются отдельно внутри каждой группы триггеров (плотные, предсказуемые).
- Все биты `only_once: true`; диалоги битов — **одним** вызовом `batchGenerateNarrativeEvents`
  как `battleBeatConversations`.
- Лог `[battle-beats] Compiled in-battle moments` содержит `order` (`Beat_x@level_end:p10`), счётчики
  `finaleBeats / turnBeats / enemyDeathBeats`, `grantedItems` и `holders`.

### 🆕 Передача предмета: give / take (конфискация)

Резолв имени (`resolveItemNid`) не доверяет `chooseItem` слепо: probe через `processEventItems` с `convoy`
(он принудительно переписывает адресата), затем сверка с каноном FE8 → нормализация регистра/разделителей →
семантический фоллбэк (`helm/trophy → Red_Gem`, `axe → Iron_Axe`, …). Возвращается **валидный** nid.
Семантику адресата собирает **`item-transfer-commands.ts`**:

```text
give → give_item;<получатель>;<nid>
take → move_item;<кто теряет>;<кто забирает>;<nid>          (атомарно, без дубля и без баннеров)
       fallback: remove_item;<loser>;<nid>;no_banner + give_item;<taker>;<nid>;no_choice
```

- **Держатель отслеживается по предыдущим выдачам** (`holders: itemNid → unit`), а не по трактовке
  `itemOwner`: схема описывает его как «кто теряет», модель одинаково часто пишет туда **забирающего**.
  Забирающий = участник ≠ держатель (приоритет у `itemOwner`, если он валидный участник).
  Прежний код при `itemOwner="Krivach"` выдавал предмет **обратно жертве** (`give_item;Snag;…`).
- Порядок аргументов `remove_item` **читается из движка во время выполнения**
  (`app/events/event_commands.py`, `keywords` / `keyword_types` класса команды) — не хардкодится.
  Нераспознанная сигнатура → удаление пропускается с явным warning, событие остаётся рабочим.
- `move_item` предпочтителен: один предмет, один переход, без двух баннеров и без пауз посреди катсцены.
  Если инвентарь получателя полон — движок залогирует предупреждение, предмет останется у жертвы (не краш).
- ⚠️ Грабли парсинга сигнатур: атрибут называется **`keywords`** (без подчёркивания), а `_flags` — с ним;
  `optional_keywords` содержит подстроку `keywords`, поэтому регексп обязан быть заякорен `^\s*_?keywords`.
  Иначе парсер читает `["Party"]` из optional и решает, что команда принимает только партию.

### 🆕 grantedItems: список, а не один слот

`AssembleBattleBeatsResult.grantedItems: Record<string, string[]>` — **все** валидные ниды, выданные юниту
**во время боя** (`battle_start` / `turn` / `enemy_death`), с учётом отобранного (`take` снимает нид у жертвы
и добавляет забирающему). Финальные (`level_end`) выдачи **не учитываются** — они играют после боя и юнита
не вооружают.
Баг «двойной топор»: раньше это был один слот на юнита, и следующая не-оружейная выдача перезатирала оружие
(`Iron_Axe` → `Secret_Book`) → страховка безоружного старта считала юнита безоружным и выдавала **второй**
`Iron_Axe` уже в интро, хотя бит давал его на 1-м ходу.

### Победа, экономика, оружие

- `defeat_boss` → `game.check_dead(bossNid)` + `win_game`; `rout_all_enemies` / `protect_unit` →
  `len(game.get_enemy_units()) == 0`; `survive_turns` → `turn_change` + `turncount >= N`.
  Objective-строки из `ENGINE_UI_STRINGS` → переводимы.
- Экономика не шаблонная: `convoy !== false` → `_convoy`; `openMarket !== false && currency ∉ {none,teeth}` →
  магазин; `grantMoney` (0 при teeth/none) → `give_money`.
- 🆕 `weaponlessStart` → юнит без оружия в `starting_items`; страховка проходимости в `build-events.ts`
  спрашивает **«есть ли среди выданного ВО ВРЕМЯ боя хотя бы одно валидное оружие»**
  (`grantedItems[name] ∪ grantedItems[unitNid]`, пересечение с `WEAPON_NIDS`), а не «был ли какой-то give».
  Персонаж ищется по `unitData.nid`, затем по `characterIdea.firstName` (`weaponlessStart` хранит firstName,
  nid может отличаться после дедупа имён); команда выдаётся по **nid**. Если оружия в бою не будет —
  выдаётся базовое по weapon ranks с warning `no usable weapon is granted during the battle`.

### Партия, целостность, дедупы

`append-party.ts` создаёт запись в `parties.json` для `level.party`. `write-chapter.ts` после всех операций
запускает `assertLevelIntegrity`: сверяет `party` / `roam_unit` / `objective.win` с каноном главы и
перезаписывает при расхождении (защита от перезаписи редактором LT).
`mergeCharacters` (по nid) вместо конкатенации; `get-level-units.ts` — один персонаж = один юнит;
`create-unit-datas.ts` — дедуп по имени. При `chapters.pop()` из characters / usedPortraits / deadCharacters
удаляются только те, кто больше нигде не используется.
🆕 Уже записанную главу приводит к этим правилам CLI `ai/events/reapply-battle-beats.ts`
(тайминг/приоритеты, порядок, семантика take, дедуп дублей, снятие лишней выдачи в интро) —
см. «🔧 Перекомпоновка уже записанных битов» в части 12. Регенерация главы не требуется.
---

## 🌐 Переводы событий: `_source` как источник правды

Движок исполняет `event._source` и **не читает** `_translations`, поэтому перевод пишется в сам `_source`
файла `events.json`, английский канон сохраняется параллельно.

```text
genChapter → _source = EN-канон → translateStrings → appendEvents:
_source_original = EN-канон, _source = перевод;  в БД остаётся английский _source
```

**`append-events.ts`** — контент-aware: для кириллических языков (`ru`, `uk`, `bg`, `be`, `sr`, `mk`) собирает
три кандидата (`_source`, `_source_original`, `_translations[lang]`) и выбирает EN-канон по латинице,
перевод — по кириллице. Имена полей игнорируются → инверсия полей от старых багов самолечится.
Для некириллических языков — доверие полям. Без перевода EN-канон всё равно сохраняется в `_source_original`.
**Кнопка Translate** (`translateGameEvents`) читает записанный `events.json`, так же контент-aware находит
канон и перевод, переиспользует готовый перевод без LLM только если он на целевом языке, параллелен канону
и отличается от него. Если EN-канона нет, а кириллический массив есть — событие переиспользуется,
`_source_original` русским не затирается.
🆕 **Читалка Chapter Story** читает именно живой файл проекта (не БД), поэтому показывает переведённый
сценарий; EN-канон берётся из `_source_original` и сопоставляется **по индексу**, при несовпадении длин
оригинал не подставляется. Тот же контент-aware обмен при инверсии полей.

### Правила перевода

- `speak;<speaker>;<text>` — только `<text>`; `message;<text>` — текст.
- `choice;<nid>;<displayText>;<opt1,opt2,…>` — `displayText` и **все** опции в том же порядке.
- `chapter_title`, `narrate`, `alert`, `banner`, `textbox` — текстовый аргумент (`GENERIC_TEXT_ARGS`).
- Хвостовые аргументы (позиция портрета, стиль, флаги) сохраняются при пересборке.
- `take()` подставляет оригинал при нехватке перевода. Сбой **нефатален**:
  `Translation failed — continuing with English only`.
- `.po` → `.mo` через Babel (дата `%Y-%m-%d %H:%M`) или fallback `msgfmt`.

---

## 🔤 UI-строки движка: `translations.json` + ENGINE_UI_STRINGS

Движок: `text_funcs.translate(key)` → `DB.translations.get(key).text`, ключ = **точная английская строка**.
Три источника: родные записи `translations.json` (редакторские строки из `base.pot` пропускаются) →
`ENGINE_UI_STRINGS` (~200 курируемых игровых меток) → `UI_TRANSLATION_OVERRIDES` (жёсткие короткие метки
поверх спрайтов фиксированной ширины: New/Load/Restart/Continue/Extras, `press START`).
**`translateStrings`:** дедупликация; чанки по 8000 символов / 120 строк; дисковый кэш
`vector-db/data/ui-translation-cache/<lang>.json`, включая идентичные короткие токены («MVP», «HP»).
**Повторный Translate:** `.po` переводит только новое; UI-строки из кэша; события с готовым
`_translations[lang]` той же длины — без LLM; лор с тем же языком пропускается.
---

## 🌐 Перевод лора персонажей

Канон `characterIdea` остаётся английским; перевод — display-only `characterIdea_translated` + маркер
`characterIdea_translated_lang`. Группировка и фильтры работают по канону.
Переводимые поля: `personality`, `classDirection`, `backstory`, `physicalDescription`, `inGameDescription`,
`deathQuote`, `role`, `description`, `motivation`, `gender`, `age`, `affinity`, `firstSeenAs`.
Имена (`firstName`, `fullName`) **никогда** не переводятся.
Точки генерации: `create-next-chapter.ts` (новые персонажи, нефатально, до перевода событий) и
`translate-locale.ts` (кнопка Translate, идемпотентно по языку). В карточке — паттерн `LoreText`.
---

## 🎯 Валидация классов

`getProjectClassNids(projectNameEndingInDotLtProj)` читает `game_data/classes.json` проекта и кэширует nid'ы.
**`resolveKlassNid(candidate, validNids, opts)`** (`ai/create-unit-data/resolve-klass.ts`):
точное совпадение → нормализованное (регистр/пробелы/подчёркивания) → фоллбэк по роли:
`civilian` → Citizen → Recruit → Soldier → Fighter; `boss` → General → Hero → Warrior → Berserker;
`combat` → Fighter → Mercenary → Cavalier → Brigand → Archer → первый класс из `validNids`.
Пустой `validNids` → кандидат остаётся как есть. Каждый фоллбэк логируется.
Применяется в `create-unit-data.ts`, `create-unit-datas.ts`, `get-level-units.ts` (дженерики),
`build-new-characters.ts` (`Civilian` → `Citizen`) и в `write-character.ts` перед `appendUnit`.
`projectNameEndingInDotLtProj` протянут через `genChapter` / `build-level` / `build-new-characters`.## 🔤 Кириллица и TTF-фоллбэк шрифта

Битмап-атласы движка (`text.png`, `convo.png`, `bconvo.png` …) содержат только ASCII.
`lt-maker-fork/app/engine/bmpfont.py` подставляет TTF для отсутствующих глифов.

```text
Инициализация: явный fallback_ttf ресурса → иначе _discover_fallback_ttf(directory)
(.ttf рядом с .idx/.png, приоритет имени с "cyrillic") → кэш _TTF_CACHE по (absPath, size).
Рендер: char в chartable → blit из атласа; иначе pygame.font.Font(antialias=False):
outline — 1 px ring в secondary colour (4-offset blit); stacked — highlight primary, shadow (+1,+1);
кэш _GLYPH_CACHE / _INK_CACHE. Нет TTF → матрица 5×7 (контур только при scale ≥ 2).
```

### Размер и baseline

- `target = max(5, min(CYR_CAP_HEIGHT, ref_cap + CYR_SIZE_DELTA))`, `ref_cap` — cap-height эталонного
  латинского глифа атласа (`H/A/E/M/N/O/X/h/a/e`, после снятия 1-px контура).
- **`CYR_SIZE_DELTA = -2`** — кириллица на 2 px мельче латинского cap-height.
- **`CYR_CAP_HEIGHT = 7`** — потолок для **всех** шрифтов. Pixelify Sans чист только на «родных» точках
  сетки: size 13 (cap 9) даёт правую палку «н» в 2 px, size 10 (cap 7) — чистый. Перебор `5 … height+6`
  по пробам `Н` / `H` / `О` без AA.
- **Baseline — `self._ref_base - face.get_ascent()`**, не `bbox.bottom`: иначе буквы с descender'ами
  (`р у д щ ц`) подпрыгивали бы («ЗагРУзить», «игРа»).

### Propagation и текущий шрифт

`initialize-project.ts` font-логики не содержит: новые проекты получают `CyrillicFont.ttf` **копированием
шаблона `default.ltproj`** → при смене шрифта обновлять и шаблон (это делает `install-cyr-font.ps1`).
Правки `fonts.json` не нужны.
**Текущий шрифт — Pixelify Sans**, size 10 / cap 7, во всех `*.ltproj` с MD5-верификацией.
Бэкапы рядом: `.bak` — самый ранний (79160 B, md5 `BC65CE966114D46D9861C623B9F7FD59`), **не затирается
никогда**; `.bak2` — предыдущий установленный.
**Отладка:** `LT_FONT_DEBUG=1` → строка `FONT <png>: cell=… ref_cap=… ref_base=… ttf=<file>@<size> …`
на каждый шрифт + дампы глифов в `font_debug/`.

### ⚠️ Физические ограничения рендера

- На ~10 px без AA и с 1-px контуром просветы шириной 1 px не выживают: `ж щ ы ю в з е о а б ф д ё`
  сливаются. Нужны просветы ≥2 px, больший кегль или отказ от контура.
- Пиксельный шрифт на «родной» сетке — практический выход (отсюда `CYR_CAP_HEIGHT = 7`).
- **Превью в браузере (с AA) ≠ рендер в игре.** Сравнивать только движковым `pygame-ce` с `antialias=False`.
- Копирование глифов через `fontTools`-пены теряет хинтинг → нужен `ttfautohint` или битмап-атлас.
- Variable-шрифт pygame рендерит в default-инстансе → перед установкой инстансить в статический Regular.

---

## 🎨 Главное меню: `TitleOption` и кириллица

`TitleOption.draw_text` рисует латиницу шрифтом `chapter` в 5 проходов (4 смещения ±1 px + основная).
У stacked-атласа тень — полое кольцо, поэтому смещения складываются в контур. TTF-тень — **залитый силуэт**,
и те же смещения дают дилатацию: просветы заполняются, буквы превращаются в «блобы».
Фикс в `game_menus/menu_options.py` — хелпер `_has_cyrillic(s)`: кириллица рисуется **в один проход**
шрифтом `text` (свой 1-px контур), цвет `white` для `TitleOption`, `grey/white` для `ModeOption`;
латиница — как раньше. `ChapterSelectOption` чинится наследованием.
---

## 💬 Диалоги

`dialog.py` — фасад с реэкспортами (`MATCH_DIALOG_COMMAND_RE`, `process_dialog_shorthand`, `DialogState`,
`Dialog`, `DynamicDialogWrapper`, `LocationCard`, `Credits`, `Ending`, `PairedEnding`); реализация разнесена:
| Модуль | Содержит |
|--------|----------|
| `dialog_shorthand.py` | `\|` → `{w}{br}`, `<br>` → `{br}`, SHIFT_NEWLINE → `{sub_break}`,
`{semicolon}/{lt}/{gt}/{lcb}/{rcb}` |
| `dialog_box.py` | `DialogState`, `Dialog`, `DynamicDialogWrapper` + flow-автопагинация |
| `dialog_overlays.py` | `LocationCard`, `Credits` |
| `dialog_endings.py` | `Ending`, `PairedEnding` (портрет + статистика K/D/H) |
**Flow-автопагинация** (`self._flow = True`, для всех диалогов): `'|'`, `'{w}{br}'`, `'{wait}{br}'` заменяются
пробелами → перенос по реальной ширине бокса (`text_funcs.line_wrap`) → `_paginate_flow` вставляет `{w}{br}`
каждые `num_lines` строк. Ожидание ввода только когда бокс полон или в конце. Исключение: явные `{br}`
или стилизующие теги `<...>`.
**Геометрия:** портретный бокс растягивается до `WINWIDTH − 8`, внутренний padding `_text_pad` = 4 px
(у остальных 8 px); широкий бокс прижат к `x = 4`, иначе центрируется по портрету с клампингом.
**Левые портреты** прижимаются в `EventPortrait.__init__` (момент `add_portrait`), а не при открытии диалога:
если `0 ≤ position.x ≤ 24` → `position.x = −ink_bbox.left` реально рисуемого (и, при необходимости,
отзеркаленного) лица. Портрет не «прыгает».
**Встроенные speak-стили** (`speak_style.py`) поверх стандартных (`__default*`, `noir`, `thought_bubble`,
`boss_convo_left/right`, `overworld_narration`):
| Стиль | Вид |
|-------|-----|
| `hint` | `menu_bg_parchment`, по центру, `WINWIDTH − 16`, 3 строки, без хвоста, `flags={'flow'}` |
| `cinematic` | Без фона, по центру, серый, 5 строк, шрифт `chapter`, без курсора/хвоста |
| `narration` | `menu_bg_base`, `(4, 110)`, `WINWIDTH − 8`, белый, без хвоста |
| `narration_top` | То же, `(4, 2)` |
| `clear` | Без фона, белый, без курсора и хвоста |
---

## 🆕 🖥️ Дисплей: letterbox вместо растяжения

Кадр движка — **240×160 (3:2)** (`app/constants.py`). На 16:9 мониторе такого видеорежима нет, и
`set_mode(size, FULLSCREEN)` без `SCALED` заставлял SDL2 упасть в «fullscreen desktop» и **растянуть**
кадр по горизонтали; сверху `push_display` тянул его `transform.scale` по обеим осям независимо.
**`app/engine/engine.py`** теперь делает letterbox сам:

```text
build_display(size):
  fullscreen → pygame.display.set_mode(<native desktop>, FULLSCREEN)   # без смены видеорежима
  windowed   → pygame.display.set_mode(size)                           # как раньше, k×240×160
  fallback   → legacy set_mode → окно k×240 → 2×240 → 1×240 (с logging.warning)
push_display(surf, size, new_surf):
  целой масштаб k = min(dw//sw, dh//sh) (дробный, только если окно меньше кадра)
  offset = ((dw − sw*k)//2, (dh − sh*k)//2); полосы заливаются чёрным ОДИН раз на (surface, geometry)
  scale в кэшированный буфер → blit по offset (при k=1 — прямой blit)
```

- Аргумент `size` сохранён для совместимости, но реальный прямоугольник считается по двум поверхностям —
  рассинхрон невозможен. Пример: 1920×1080 → кадр **1440×960**, полосы **240 px** по бокам и **60 px** сверху/снизу.
- Геометрия кэшируется (`_display_geom`), буфер пересоздаётся только при её смене; `_filled_key` сбрасывается
  в `build_display`, поэтому смена режима всегда перекрашивает полосы.
- Хелперы: `get_display_scale()` (единый множитель по обеим осям), `get_display_offset()`,
  **`window_to_game(pos)`** → координаты кадра или `None`, если курсор над полосой.
- ⚠️ **Почему не `pygame.SCALED`:** проба на pygame-ce 2.3.2 / SDL 2.26.5 показала, что запрос
  `set_mode((240,160), SCALED)` даёт окно **1440×960** — SDL сам раздувает окно до максимального целого
  кратного под десктоп. В оконном режиме это схлопнуло бы Screen Size 1/2/3 в одно и то же окно.
  Поэтому оконный режим оставлен байт-в-байт прежним, а letterbox считается вручную.

---

## 🆕 🖱️ Ввод: колесо мыши = один пункт

**`app/engine/input_manager.py`**. Ветка `event.button == 4/5` была мертва: SDL2 отдаёт колесо отдельным
событием **`pygame.MOUSEWHEEL` (1027)** со знаковым `.y` / `.x`. При этом pygame 2 **дополнительно**
репортит то же самое колесо как `MOUSEBUTTONDOWN` с кнопками 4/5 (обратная совместимость) — учёт обоих
давал **два пункта на щелчок**.

```text
process_input(events):
  MOUSEBUTTONDOWN: 1→SELECT, 3→BACK, 2→INFO; кнопки 4/5 ИГНОРИРУЮТСЯ как дубль
  MOUSEWHEEL:      накопить wheel_y / wheel_x (sign = −1 при event.flipped)
  конец кадра:     вся сумма → ОДИН шаг ('UP'/'DOWN', иначе 'RIGHT'/'LEFT') в очередь
  потребление:     1 шаг за кадр, пауза WHEEL_MIN_STEP_MS = 40, очередь ≤ WHEEL_MAX_QUEUE = 3
                 смена направления сбрасывает очередь; SELECT/BACK/INFO/START её очищают
                 реальные клавиши/геймпад всегда важнее колеса
```

- **Почему меню вообще двигаются:** `FluidScroll.update()` реагирует на `just_pressed()`, т.е. на
  `key_down_events`, а не только на `is_pressed()`. Однокадрового импульса достаточно — повтора нет,
  один щелчок = один пункт. `keys_pressed` для колеса не выставляется (иначе пошёл бы авто-повтор).
- **Hover не дёргает выбор назад:** `get_mouse_position()` возвращает `None`, пока колесо крутится
  (`WHEEL_HOVER_BLOCK_MS = 200` + непустая очередь). Через эту одну точку hover подавляется сразу во всех
  меню (`menus.Simple`, `settings`, `base`, `prep`, `party_transfer`, `turnwheel`, `info_menu`, `grid_choice`) —
  `settings.py` / `settings_menu.py` / `menus.py` править не пришлось.
- `screen_denominator()` возвращает **единый** множитель `engine.get_display_scale()` по обеим осям;
  `get_real_mouse_position()` отдаёт `None` над полосами letterbox и при потере фокуса мыши.
- Горизонтальное колесо / shift+wheel меняет значение опции (`LEFT`/`RIGHT`), у громкости слышно сразу.

---

## 🛠️ Шрифтовая тулза (вне репозитория, `C:\fe-infinity-lt-clone\`)

### Python-окружения — не путать

| Интерпретатор | Содержимое | Назначение |
|---------------|------------|------------|
| `electron\python_embed\python.exe` | **pygame-ce==2.3.2** | Движок и редактор на Windows; им же делать превью шрифтов |
| `electron\bin\python\python_embed\python.exe` | то же | Запасной путь в run-game.ts / run-editor.ts |
| `C:\fe-infinity-lt-clone\.venv` (3.11.9) | fonttools есть, **pygame НЕТ** | Инстансинг variable-шрифтов, font_mixer |
| системный `python` (macOS/Linux) | — | dev-ветка run-game.ts / run-editor.ts |

### `install-cyr-font.ps1`

Идемпотентный установщик (шрифт задаётся `$Chosen`; `''` = только превью):
скачивание из google/fonts API (ofl → ufl → apache; static Regular → static upright → variable upright),
кэш `%TEMP%\cyrfonts` (повторный запуск = 0 запросов), опционально `$env:GITHUB_TOKEN` → variable
инстансится в статический Regular (`ensure_regular.py`, `wght=400`) → установка `resources/fonts/CyrillicFont.ttf`
во **все** `*.ltproj` (**включая шаблон `default.ltproj`**) + рекурсивные сканы `server/` и `electron/`;
каталоги `*.ltproj.bak.*` не трогаются; бэкапы `.bak` / `.bak2`; MD5-верификация каждой цели → превью
движковым питоном (`sizes=[10]`, `antialias=False`, апскейл ×5 nearest) в `font_preview.png`.
⚠️ **Перед запуском закрыть игру и редактор** — pygame держит TTF открытым.
**Вкус пользователя:** понравилось — Play на 10 px; текущий — Pixelify Sans.
**Отсеяны (не предлагать снова):** ptsans, ptsansnarrow, pressstart2p, tiny5, russoone, ubuntucondensed,
firasans, didactgothic, philosopher, ubuntumono, jetbrainsmono, golostext, roboto.
`font_mixer.py` (микс глифов по буквам, порт 8765) — **отложен**: браузерное превью с AA не отражает
движковый моно-рендер, копирование глифов теряет хинтинг и тянется в композиты (`И` → `Й`).

### PowerShell-грабли (проверено на практике)

- **Переменные регистронезависимы:** `$Pick` и `$pick` — одна переменная (цикл затирал выбор → `Path = NULL`).
- `$ErrorActionPreference='Stop'` + `2>&1` у нативных команд даёт ложные ошибки → проверять **`$LASTEXITCODE`**;
  `try/catch` падение нативной команды не ловит.
- При paste в консоль каждый блок выполняется отдельно: `throw` убивает только текущий блок.
- `Copy-Item` сохраняет LastWriteTime источника → археология по датам врёт.
- GitHub API без токена: 60 запросов/час на IP.
- **`@() | ConvertTo-Json` возвращает `$null`** → последующий `[Regex]::Replace($null, …)` роняет try-блок;
  JSON-хелперы обязаны иметь null-guard.
- **PS 5.1 эскейпит не-ASCII в `\uXXXX`**. Разэскейп:
  `[Regex]::Replace($json, '\\u([0-9a-fA-F]{4})', { param($m) [char][Convert]::ToInt32($m.Groups[1].Value, 16) })`.
- 🆕 **PS 5.1 читает UTF-8 как cp1252** при `Get-Content` без `-Encoding`: русские комментарии в дампах
  приходят mojibake (`рџ†•`, `вЂ”`). Читать `[System.IO.File]::ReadAllLines/ReadAllText`; иначе восстановленные
  по дампу файлы получат битые комментарии. `Invoke-RestMethod` тоже mojibake'ит UTF-8 JSON без charset —
  это артефакт дампа, а не порча данных.
- Диагностика — одним блоком PowerShell с выводом в один txt и `Invoke-Item`.
- WinForms-диалог из фонового процесса — см. «🖼️ Нативный выбор PNG».## 🎨 Портреты: конвейеры и class icons

### Конвейер 1: метаданные и векторы (build-time)

```text
portrait-processing/all-portrait-options.ts   PortraitMetadata[] — git-источник (+ runtime-оверлей поверх)
▼ OpenAI Embeddings API
data/portrait-checkpoints/portrait-metadata.json   кэш метаданных (+ fallback-индекс для /game-roster)
▼
vector-db/seed-data/portraits-{male,female}.json   векторы в git → копируются в data/ при старте
▼
vector-store.ts (in-memory similarity search)
```

### Конвейер 2: runtime resolution

`GET /portraits/<name>.png?unitNid&project&v` → резолв имени по `units.json` **запрошенного** проекта →
поиск PNG (свой проект → библиотека → другие проекты) → кроп 96×80 **только для атласа 128×112** →
ETag с хэшем пути. Детали и обоснования — в «🎯 GET /portraits».

### Каноническая карта атласа 128×112 (GBA FE / Lex Talionis, ENGINE_V 246 / Раунды 222–226)

Источник правды — клиентский сборщик `portrait-manager/atlas/atlas/assemble.ts` (`buildAtlas128`)
и расчёт окон `atlas/atlas/offsets.ts` (`computeAtlasOffsets`). **В промпт генерации не подставляется** —
генерируются статики.
| # | Регион | Размер | Offset | Назначение |
|---|--------|--------|--------|------------|
| 1 | main | 96×80 | (0,0) | Главный кадр: глаза открыты, рот закрыт; эталон геометрии/палитры |
| 2 | mini | 32×32 | (96,16) | Мини-иконка: квадратный кроп по лицу (`computeMiniCrop`), со сглаживанием |
| 3 | eyes half-closed | 32×16 | (96,48) | Blink frame 1 → кроп по `blinkingOffset` |
| 4 | eyes closed | 32×16 | (96,64) | Blink frame 2 → кроп по `blinkingOffset` |
| 5 | default mouth | 32×16 | (96,80) | Закрытый рот (копия main в окне рта) → кроп по `smilingOffset` |
| 6 | talk + smile | 3× 32×16 | (0,80),(32,80),(64,80) | Рот с улыбкой: открытый → полу → закрытый |
| 7 | talk neutral | 3× 32×16 | (0,96),(32,96),(64,96) | Рот без улыбки: открытый → полу → закрытый |
| — | bg corners | 32×16 | (96,0),(96,96) | Не используются, залиты точным COLORKEY (в opt-out режиме — sampled-фон) |
⚠️ Мини кладётся **только в (96,16)**; (96,0) — фон, НЕ дубль мини. Регионы 3–7 — патчи поверх main.
`blinkingOffset` / `smilingOffset` в метаданных — **место назначения** патча на main-кадре, а не координаты
источника в атласе. Размер патча фиксирован движком: **32×16** (`PATCH_W`/`PATCH_H`), один патч глаз и один
патч рта на кадр. Патч вырезается из кадра-источника ровно по окну оффсета, поэтому наложенный обратно
в свою точку ложится на main пиксель-в-пиксель.

### COLORKEY и защита от «дыр в теле»

Фон — ровно один плоский opaque-цвет **#80A080 = RGB(128,160,128)**, это `COLORKEY` движка
(`lt-maker-fork/app/constants.py`), в игре становится прозрачным.
Серверный кейинг (`optimize-portrait-png.ts`) двухуровневый — широкие допуски выедали лаймовые хайлайты кожи
и оливковую одежду зеленокожих:

- **затравка** только от кромки, `seedTol 6…16` от доминирующего цвета краёв;
- **рост** только через принятых соседей: шаг ≤ `GROW_STEP=5`, глобально ≤ `GROW_GLOBAL=45`;
- **барьер по яркости**: заметно более тёмный пиксель (контур, волосы) не кеится;
- **sanity-повтор**: съедено >92% или ink-bbox <18% → строгий повтор без градиентного роста;
- **matting-деконтаминация каймы**: `a = d(px,bg)/d(F,body)`, `F = (C − (1−a)·bg)/a`;
- **`PROTECT_TOL=20`**: не-фоновые пиксели около точного KEY сдвигаются от него.
  Движок: `BG_TOL=14`, `HALO_TOL=26`, `HALO_PASSES=1` + protect-проход в `_key_background`.
  Края — жёсткие пиксельные ступени, без AA-ореолов.
  ⚠️ **Атлас 128×112 движок и сервер НЕ кеят** (`PortraitPrefab.image`: размер == 128×112 → сквозной путь;
  `optimizePortraitPng`: lossless as-is). Прозрачным становится только **точный** COLORKEY, поэтому фон
  обязан быть выложен этим цветом ещё в сборщике атласа — иначе в игре вокруг лица виден прямоугольник
  исходного фона. Клиентский сборщик это делает **по умолчанию** (см. «Конвейер 7» → «Кейинг»);
  opt-out `{crisp:false, keyBackground:false}` оставляет sampled-фон страницы (для сравнения с эталоном,
  в игре такой атлас покажет прямоугольник фона).

### Оффсеты зон глаз и рта: по фактической перекраске (computeAtlasOffsets)

Оффсеты **не хардкод** и не ищутся по готовому атласу на клиенте. Сборщик считает их по кадрам
(`atlas/atlas/offsets.ts`, порт `computeAtlasOffsets`, Раунд 222):

```text
1. Кадры уменьшаются до 96×80 (area-average, кэш smallFrame164).
2. Маска перекраски зоны = пиксели, где вариант отличается от базы (сумма |dRGB| > 6):
глаза — eyesHalf+eyesClosed; рот — talkSmall+talkWide+smileClosed+smileSmall+smileWide.
3. Окно 32×16 двигается по 96×80 (bestPatchWindow): максимум накрытых пикселей маски;
при равенстве — центр окна ближе к центроиду маски.
4. Левый верхний угол окна = оффсет зоны. Нет перекраски → фолбэк глаза (24,24), рот (24,40).
```

⚠️ Оффсеты считаются по **сырым перекрашенным кадрам** (до кейинга/снапа к палитре): снап к ≤256 цветам
исходника схлопывает тонкую перекраску век обратно в базовую кожу — пустая маска давала бы fallback.
Покрасочная обработка одинакова во всех кадрах, поэтому обработанная перекраска ⊆ сырой и окно по сырой
маске накрывает и финальные пиксели атласа. Возврат `{ blinkingOffset, smilingOffset, talkingOffset,
eyeWindow, mouthWindow }` + алиасы `blinkOffset`/`smileOffset` и coverage. Для атласов, собранных кнопкой
**Build atlas** или автогенерацией, offsets известны сразу и пишутся в форму сразу; серверный
автодетект остаётся проверкой.
⚠️ **Единое координатное пространство (Раунд 226):** и оффсеты, и зоны атласа берутся из
`smallFrame164` — area-даунскейл **полного** кадра в 96×80 **без кропа**. Старый путь
`crisp.toFrame/frameCrop` (кроп 6:5 с целым множителем) давал рассинхрон пространств: окна из одного
пространства применялись к кадрам другого — патчи резались мимо рта/глаз. В путях сборки
(`assemble.ts`, `offsets.ts`, `auto-atlas.ts`) вызовов `toFrame/frameCrop/frameFromSourceRect` быть
не должно (допустимы только их определения в `crisp.ts` как мёртвый код). `srcRect` — float-координаты
без округления, `ctx.imageSmoothingEnabled = !pixelArt` — как на эталоне.

### Автодетект offsets (сервер): content-driven, проверка

Адреса источников ненадёжны: в реальных атласах **рот живёт в (96,80)** (score 0.00…1.03 — точная копия рта
main), а не в каноническом (96,64) (3.1…14.8). Точной копии **глаз** почти не бывает (закрытые ≠ открытые),
но у глазного слота есть резкий глобальный минимум (1.7 против 19.1 у соседа).
`server/portrait-processing/auto-frame-portrait.ts`:

```text
1. Все 32×16-слоты ВНЕ main (x∈{0,32,64,96}, y∈{0,16,…,96}, кроме внутренних и плоских) → Uint32Array.
2. Каждый слот: сетка шага 4 по main (0..64, 0..64) + доводка шагом 1 (±4)
→ best (ox, oy, score) + runner-up (второй минимум вне окна ±3).
3. ТОЧНЫЕ КОПИИ (score ≤ EXACT_EPS=2): РОТ = самая нижняя (oy ≥ 30);
ГЛАЗА = копия строго над ртом (oy ∈ [mouth−34, mouth−6], |Δox| ≤ 12, чернила в верхней половине).
4. Нет точной копии глаз (основной путь): слоты с тонкой тёмной линией (inkUpper, высота bbox ≤ 9),
в полосе над ртом резкий минимум: score ≤ 14, runner-up ≥ score × 2.5,
score ≤ 1.6 × собственного минимума слота → blinkSource="slot-minimum".
5. Третий эшелон — кожная маска: ≥60% пикселей тёмной линии патча ложатся на тёмные пиксели main;
tie-break среди почти равных — НИЖНИЙ вариант → "band-mask".
6. Фолбэк рта: лучший score среди y ≥ 24 (при равенстве нижний) → "slot-minimum".
7. Ничего не найдено → КАНОНИЧЕСКИЕ (24,24)/(16,40), НЕ нули (нули клеили патчи в угол) → "canonical".
```

Возврат `{ blinkingOffset, smilingOffset, blinkSource?, mouthSource?, notes? }`,
`OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical"`.
Исключение бросается только если размер ≠ 128×112, не из-за «плохой картинки».
На атласе, собранном текущим сборщиком, exact-copy рта обязан вернуть тот же `smilingOffset`, что и сборка.
Канонический фолбэк сервера (16,40 по рту) — крайний случай «детект не удался»; фолбэк сборщика при
отсутствии перекраски — (24,40), это разные механизмы.

### Конвейер 3: class icons — лица дженериков

У дженериков **нет `portrait_nid`**: движок (`app/engine/icons.py::get_portrait`) берёт иконку класса —
`RESOURCES.icons80.get(klass.icon_nid)` → кроп `(icon_index[0]*80, icon_index[1]*72, 80, 72)`.
Сервер повторяет это в ветке `?klass=`: classes.json проекта (кэш по mtime) → `icon_nid` / `icon_index` →
лист `resources/icons80/<icon_nid>.png` (скан всех проектов, запрошенный первым) → кроп; единичная иконка
≤80×72 с индексом (0,0) — как есть; ETag/304; не найдено → прозрачный 1×1.

- Именование листов `Generic_Portrait_<ClassNid>`; **имена бывают с пробелами/скобками**
  (`Generic_Portrait_Mage (1)`) — имя файла используется как есть, `encodeURIComponent` только в URL.
- Клиент: `classPortraitUrl(klass, directory, sessionVersion)` из `unit-display.ts`.
- ⚠️ `server/assets/generic-portraits/` (`Man1..3`, `OldMan1`, `Woman1..2`) — портреты **жителей**, не лица классов.

### Конвейер 4: Fill JSON — метаданные из картинки (vision-LLM)

```text
POST /portrait-manager/fill-json { imageBase64, originalName? }
1. Валидация payload (32 МБ base64) + PNG по структуре (сигнатура/IHDR/IEND) + размер из IHDR
2. ai/gen-portrait-metadata-from-image.ts:
• АТЛАС 128×112 → в промпт карта атласа + вторым изображением кроп main (0,0,96,80) ×4 nearest;
• СТАТИК → один кадр; >1024 px или >8 МБ — даунскейл ТОЛЬКО для копии модели;
• species / skinColor / facialExpression / hairstyle — ОБЯЗАТЕЛЬНЫЕ ключи ("human" для людей не опускается);
hairstyle = стрижка ОТДЕЛЬНО от цвета (2–6 слов; "bald"/"covered"), фолбэк из hairColor;
offsets модель НЕ угадывает.
3. Прокси /v1/vision/chat/completions прикрепляет файлы к чату, валидирует structured output, 1 ретрай
4. Zod-нормализация (синонимы пола/возраста, чистка «none/n/a», клампы, species → "human")
+ один коррекционный ретрай с текстом ошибки
5. OFFSETS считает СЕРВЕР: auto-frame → при провале канонические (24,24)/(16,40) + warning; статик → [0,0]
```

Ничего не сохраняется — это «заполни форму», решение принимает человек. Клиент применяет offsets сервера
**всегда** при успешном детекте (`keepOffsets` только для fallback/static) и показывает их источник.
Форма ответа — в «📡 API Endpoints». Требования к прокси: модель **qwen**, авто-режим, авторизация в chat.qwen.ai.

### Конвейер 5: бэкапилл новых полей (v4) + гигиена hairstyle

`portrait-processing/backfill-portrait-metadata.ts`:

- **библиотека**: цели — записи без `species` / без `facialExpression` / с не-каноническим `species`, вне маркера
  `done`;
  `species` пусто/human-синоним → `"human"` детерминированно (без LLM); `facialExpression` / `skinColor` /
  не-человеческий `species` — пакетный LLM **из существующего описания** (vibe/clothing/traits/headgear),
  chunks по 20, temperature 0.2, model "fast";
- **hairstyle НЕ добирается текстовым LLM** — в библиотечном описании есть только цвет волос, стрижки нет,
  модель вернула бы `""` или выдумала `"covered"` из банданы. Реальные источники hairstyle: vision Fill JSON,
  Save & assign / games-pass из `appearanceDossier.hair`, ручная правка;
- **cleanup-проход** (не gated маркером, по всей библиотеке): `sanitizeHairstyle` снимает ложный
  `hairstyle="covered"`, если `hairColor` не `"covered"`, и добирает `bald`/`covered` **только из `hairColor`**;
- запись: `upsertPortraitInLibrary` + checkpoint + пересчёт эмбеддинга **только если текст изменился**
  (`species="human"` строку не добавляет → векторы людей не инвалидируются);
- **игры**: детерминированно из `appearanceDossier` (`race`→species, read из `expression`→facialExpression,
  первый тон `skin`→skinColor, стилевая часть `hair`→hairstyle через `hairParts`), `insertGame` только при изменениях;
- маркер `data/portrait-checkpoints/portrait-metadata-backfill.json` (**version 4**, `done[]`);
- запуск: авто — `scheduleMetadataBackfill()` из `GET /portrait-manager/list` (один раз на процесс,
  fire-and-forget через 5 с); вручную — `POST /portrait-manager/backfill-metadata` /
  `deno task portraits:backfill-metadata`. Ответ включает `hairstyleCleaned`.

### Конвейер 6: генерация изображения портрета

```text
Кнопка «Generate portrait» в карточке персонажа (левая колонка):
1. POST /portrait-manager/generate { gameNid, unitNid, reroll? }
2. resolveUniverse + при необходимости ролл досье + промпт сервером
3. Резолв генератора: env PORTRAIT_IMAGE_GENERATOR → GET-проба прокси → выбор прокси
4. POST прокси /v1/images/generations { prompt, generator, n, size, response_format } (БЕЗ model!)
5. b64_json → PNG → кэш → авто-сборка атласа (Конвейер 7, офлайн)
6. авто-сохранение и назначение (Конвейер 6.1)
7. авто-пересчёт портрет-фит % (Конвейер 8)
```

Генератор больше не подменяется чатом. Раньше в теле уходило `model: "qwen-image"` без `generator`.
У прокси (`image_gen.py::_generator_from_request`) правило «без generator — по model, а алиас `qwen*` → `qwen_chat`»,
поэтому выбранный в GUI **Studio** игнорировался и картинка рисовалась в чате. Теперь:

- `model` **не отправляется**;
- `generator` берётся из `PORTRAIT_IMAGE_GENERATOR` (env-override: `qwen_studio` / `qwen_chat`) либо из
  дешёвой GET-пробы `/v1/images/generations` (текущий выбор GUI); проба недоступна → поле опускается, решает GUI;
- фактический `generator`/`model` из ответа прокси логируются, возвращаются клиенту и пишутся в кэш;
  расхождение «запросили ≠ получили» — `console.warn`;
- кэш превью версионирован (`CACHE_VERSION = 2`): превью, сделанные прежним «чатовым» путём,
  помечаются `stale`, чтобы после фикса не выдаваться как готовые.

### Конвейер 6.1: авто-сохранение и авто-назначение (update вместо add)

После генерации изображения и офлайн-сборки атласа (или при её провале — статика) сохранение идёт автоматически.
Правило имени и выбора операции:

```text
base = (unitNid || name) без .png, слеши и ".." → "_", пробелы СОХРАНЯЮТСЯ
неймспейс = [base, base_ai, base_ai2, base_ai3, base_ai4, base_ai5]
owned    = текущий portrait_nid персонажа, если он попадает в неймспейс
```

- **`owned` найден** → `POST /portrait-manager/update` ПОВЕРХ него (`originalName = owned`,
  `metadata.originalName = owned`, новая картинка). Новая запись в библиотеке НЕ создаётся —
  повторные генерации больше не плодят `_ai2 / _ai3 / …`.
- **`owned` не найден** (портрета нет или он чужой библиотечный) → `POST /portrait-manager/add`
  с перебором кандидатов неймспейса до первого свободного. Чужой портрет никогда не перезаписывается.
- Если update вернул «not found» (запись удалили/переименовали между чтением и сохранением) — fallback в add.
- После save → `POST /portrait-manager/assign` → `POST /portrait-match/score-chapter { unitNid }` **без force**:
  для нового имени записи ещё нет → сервер посчитает один раз; свежая запись пропустится по `inputHash`.
- UI карточки показывает, куда ляжет сохранение, ДО нажатия: плашка «Will replace «X» in place — no duplicate
  library entry» либо «Will be saved as a new library entry `base`»; кнопка меняет подпись
  **«Replace & assign»** / **«Save & assign»**.
  Весь пайплайн виден в левой колонке под портретом. Ручная кнопка остаётся как повтор, если автосохранение упало.

### Конвейер 6.2: pre-atlas исходник (`originals/<name>.source.png`) и защита от дублей

У **сгенерированного** портрета «оригинал» — это НЕ атлас, а дорисованный прокси кадр 1024×768:
атлас — производный артефакт (даунскейл в 96×80, снап палитры, кейинг, дорисованные blink/talk-кадры),
восстановить из него исходник нельзя. Поэтому:

- клиент шлёт в add/update **`originalImageBase64`** = сырой base64 генерации (только когда на диск ляжет
  атлас, а не сам исходник);
- сервер кладёт его в `assets/portraits/originals/<name>.source.png`;
- если явного поля нет, сервер берёт сырой PNG из кэша `data/generated-portraits/<game>__<unit>.png`
  (сравнение имён приведено к стему кэша: `cacheStem()` = `[^a-zA-Z0-9_-] → "_"`, иначе
  `"Sergeant Vexx"` никогда не совпало бы с `"Sergeant_Vexx"`);
- исходник, сам являющийся атласом 128×112, отбрасывается (это не исходник);
- `.source.png` **не трогают** ни CLI `optimize-portrait-png` (он удаляет только `<name>.png` у атласов),
  ни `saveOriginalPortrait`, ни `repair-portrait-refs` — источник переживает любые проходы;
- rename переносит `.source.png` за именем; delete удаляет и `.png`, и `.source.png`.
  Защита от дублей библиотеки — три независимых слоя:

1. **consumed-флаг кэша генерации.** `markPortraitGenerationConsumed(name)` вызывается из add/update и
   помечает кэш юнита `consumed:true`; `generate-result` для consumed отдаёт `status:"idle"`, и карточка не
   восстанавливает превью / не повторяет save при каждом открытии. Сравнение имён нормализовано
   (`sanitizeStem`), иначе для имён с пробелами флаг не ставился **никогда** — это и была петля дублей.
2. **library-mtime self-heal.** `generate-result` дополнительно проверяет: есть ли в библиотеке PNG этого
   юнита (`base` / `base_aiN`) с mtime ≥ `savedAt` кэша (допуск 2 с). Есть → ответ `idle` и кэш
   самолечится (`consumed:true`), даже если флаг потерялся. Работает без участия add.
3. **Идемпотентный add.** Если под именем уже лежит **байт-в-байт тот же** PNG (повторное сохранение той же
   генерации: вторая вкладка, залипший кэш, повторный клик), add возвращает успех с `unchanged:true` на
   существующем имени, а не 409 — клиентский перебор не уходит в `_ai`. Сравнение идёт по подготовленным
   байтам (после `optimizePortraitPng`), а не по сырым.

### Конвейер 7: офлайн-сборка атласа 128×112 из любой картинки (клиент)

Кнопка **Build atlas 128×112** в досье портрета (режимы new/edit) — порт движка генератора
«Анимации любого изображения» (**ENGINE_V 246, Раунды 222–226**) в клиентские TS-модули. **Ни одного сетевого
запроса**: детектор лица, живописцы кадров и сборка атласа работают в браузере.
Та же сборка запускается автоматически после генерации портрета (Конвейер 6) и в пакетном проходе главы.

```text
Пайплайн (buildAutoAtlas):
1. Источник: dataUrl / Blob / HTMLImageElement. Вход 128×112 НЕ кропится в main — как на эталоне,
любой вход обрабатывается как обычная картинка (ветка cropMainFromAtlas удалена).
2. Зеркало: facing="right" && confidence ≥ 0.40 → зеркало (канон — персонаж смотрит ВЛЕВО).
3. Детект лица: глаза/рот/клыки/палитра (MIRROR_RULES_V 4). Нет полного лица → понятная ошибка, атлас НЕ собирается.
4. Кадры: buildPixelAnimations (живописцы ENGINE_V 246) → atlasFramesFromList.
5. Оффсеты: computeAtlasOffsets по СЫРЫМ перекрашенным кадрам (маска |dRGB|>6 → окно 32×16),
ДО кейинга/палитры; единое пространство smallFrame164 (без кропа).
6. FE-обработка ПО УМОЛЧАНИЮ (opt-out {crisp:false,keyBackground:false}): flatten альфы + кейинг
в точный COLORKEY #80A080 (+matting каймы, copyBackground во все кадры), палитра ≤256 с исходника,
protectKeyEdges по всем кадрам (без «дыр в теле»).
7. Сборка: углы точным KEY (opt-out — sampled-фон), мини по закеенному 96×80 base (opt-out — по полному f.base),
зоны режутся из обработанных кадров по окнам сырой перекраски.
8. Атлас 128×112 → File → offsets из окон (пишутся в форму сразу) + coverage в notes.
```

**Детектор (ENGINE_V 246 / MIRROR_RULES_V 4).** Раунд 223: штраф высокого узкого острова рта
(`w<0.8h` — складка щеки/шрам, не рот). Раунд 224: `whiteFrac`-бонус пары настоящих белков
(склеры 0.65/0.70 против блика щеки 0.00) + гейт рта `cy ≤ 2.05·sepY` (остров подбородка ниже рта
больше не кандидат). Штамп `MIRROR_RULES_V` пробрасывается в `detectMirrorForImage`.
**Живописцы глаз (Раунд 225/225б/225в).** `findEyeAperture` мержит осколки белка по другую сторону
зрачка в пару (полоса пары, перекрытие ≥40%, зазор ≤ max(3, 0.35×ширины зрачка)); `paintEyeWedge`
принимает боковые осколки рядом с удержанным белком (зазор ≤ max(5, 0.5w), перекрытие ≥50%) и диапазон
колонок покрывает фактические столбцы удержанного белка; бокс осколков (`fragBox225`/`_fragBox225`)
едет в `extra193`-клип Раунда 193 — иначе клип откатывал краску осколков к исходнику.
**Рот/клыки/`frames.ts`/`smile-side.ts`** — порт v241, сверены с 246: не менялись (243 = атлас/оффсеты/GIF,
246 = только глаза).
**Даунскейл (Раунд 226).** `downscaleArea137` предрасчитывает веса строк/столбцов один раз (та же арифметика
и порядок суммирования — результат бит-в-бит прежний). `canvasToBlobPromise` под `@ts-nocheck` типизируется
как `Promise<{}>` — результат кастуется `as Blob | null`.
Полное описание подэтапов (кейинг, окна патчей, мини-иконка, рот, стирание старой линии губ)
и структура модулей `client/src/routes/portrait-manager/atlas/` — как прежде; диагностика сборки
возвращается в `AutoAtlasResult.notes`. Модуль `atlas/atlas/offsets.ts` экспортирует `computeAtlasOffsets`
(порт Раунда 222); `atlas/atlas/patch-window.ts` — `buildChangedMask`/`bestPatchWindow`/`confineFrameToWindow`.

### Конвейер 8: портрет-фит — процент соответствия портрета персонажу

`server/ai/portrait-match.ts` + `server/routes/portrait-match.ts`. Оценивает, насколько портрет
(или кандидат из библиотеки) подходит описанию персонажа: **0–100% + причины + вердикт**.

```text
Детерминированный префильтр (score-portrait-match.ts: вид/возраст/цвета/вайб)
→ ОДИН батч-вызов generateStructuredData (fnName scorePortraitFit / scorePortraitFitBatch,
model "fast", temperature 0) ставит каждому кандидату балл/причины/вердикт
→ при отказе LLM — детерминированный fallback (heuristicPercent из префильтр-балла)
→ Большие ростеры режутся на чанки по 10 персонажей на LLM-вызов
→ Хранение: server/data/portrait-matches/<gameNid>.json (вне графа модулей, атомарная запись,
синхронное чтение); запись протухает по inputHash (лор + досье + метаданные портрета)
```

Потребители:

- **штатная генерация главы** — после досье `create-next-chapter.ts` вызывает
  `scoreChapterPortraitMatches()` для новых персонажей; % появляется на карточках ростера;
- **пакетный проход портретов** (галка перед главой) — клиентский `runPortraitPrep()` скорит скоуп главы
  (`force:false`), отбирает персонажей ниже порога и прогоняет каждого через Конвейеры 6→7→6.1→8;
- **кнопка «Auto-pick portrait»** в карточке — ранжирует кандидатов библиотеки (`POST /portrait-match`);
- **кнопка «Score current portrait»** — пересчитывает % для фактически назначенного портрета;
- **панель персонажей** — «Score portraits» / «Re-score» скорят скоуп (глава/весь ростер).
  Карточка персонажа **автоматически** пересчитывает % после `Save & assign`
  (`POST /portrait-match/score-chapter { unitNid, force:true }`), чтобы процент относился
  к новому портрету, а не к прежнему.

## 🖼️ Статичные портреты: правило «не 128×112» и bake 96×80

**Любой PNG размером ≠ 128×112 — статичный портрет**: один кадр лица, без моргания и анимации рта.
Offsets принудительно `[0,0]`, `staticPortrait: true` **выводится сервером из IHDR** на list/add/update —
клиент его не задаёт и не редактирует.
Политика `originals/`:

- **атлас 128×112** — lossless as-is, сам библиотечный файл и есть нетронутые пиксели; отдельный оригинал
  `<name>.png` не создаётся, legacy-оригинал снимается центральным guard `saveOriginalPortrait`;
  нетронутый **исходник генерации** хранится рядом как `<name>.source.png` (Конвейер 6.2);
- **статик** — запекается в игровой кадр **96×80**, нетронутый аплоад полного разрешения лежит в
  `server/assets/portraits/originals/<name>.png` (единственное место с полным качеством, источник re-bake);
- сгенерированные портреты приходят как **4:3 1024×768** — bake вписывает их без изменений пайплайна.
  **Почему bake на сервере:** 96×80 = 7680 пикселей, уменьшение необратимо. Клиент
  (`client/.../optimize-portrait-png.ts`) — чистый passthrough: размеры из IHDR (24 байта, без декодирования),
  лимит 24 МБ, **исходные байты**, canvas не используется. Исключение — кнопка **Build atlas** и автогенерация:
  они сами рисуют кадры в canvas и отдают готовый атлас 128×112, который дальше идёт тем же passthrough
  и хранится lossless.

### Движок: синтез атласа в памяти (`app/data/resources/portraits.py`)

Нормализация живёт в **сеттере `PortraitPrefab.image`** — единственной точке загрузки картинки для всех
потребителей. атлас 128×112 → сквозной путь, ноль операций (кейинга НЕТ — фон обязан быть точным KEY);
готовый кадр 96×80 → используется как есть; legacy-статик → одноразовая нормализация
(обрезка полей по ink-bbox, вписывание в 96×80 вниз с якорем низ-центр, фон → точный COLORKEY,
mini/чиби через alpha-порог, аварийный fallback). Файл на диске и формат portraits.json не меняются.

### Редактор LT Maker

- `portrait_editor/portrait_model.py`: импорт любого размера (≠128×112 → статик, offsets `[0,0]`, файл
  не перезаписывается); превью и чиби тем же пайплайном; `auto_colorkey` сплющивает alpha на COLORKEY;
  `auto_frame_portrait` для статика — ранний выход.
- `portrait_editor/portrait_properties.py`: для статика гасятся Smile/Talk/Blink, оба offset-бокса и Auto-guess;
  превью целиком, без наклейки рта/глаз.
- `unit_editor/unit_model.py`: `get_chibi` делегирует в `portrait_model.get_chibi_pixmap` (кэш по `cacheKey()`).
  Клиент: для статика вместо offsets и Auto-detect — панель «Static portrait — no offsets» с подсказкой
  про Build atlas, AtlasMap показывает картинку целиком с бейджем W×H; `object-fit` портретов — см. «1. Frontend».

### Rename и Repair

- **`rename-portrait.ts`** — `originalName` редактируемо; Save с изменённым именем спрашивает подтверждение
  и шлёт `rename: true`. Сервер переносит nid сквозь: библиотеку PNG + originals (включая `.source.png`),
  checkpoint, added-dates, векторы (**id и embedding переиспользуются**, прокси не дёргается), оверлей + автоэкспорт,
  и каждый `*.ltproj` (PNG, `portraits.json` с сохранением offsets, `portrait_nid` в `units.json`, ссылки в событиях
  во всех `_source`, `_source_original`, `_translations`). Коллизия имён → 409. В selection-режиме клиент сразу делает
  re-assign.
- **`repair-portrait-refs.ts`** — CLI-само-лечение (прерванный rename, залоченный файл, удалённая копия):
  для каждого `unit.portrait_nid` и строки манифеста проверяет PNG **по содержимому** и наличие строки в
  `portraits.json`; восстанавливает из библиотека → `originals/` → другой проект; регистрирует PNG-сироты;
  нечитаемый `units.json` (шаблон `default.ltproj`) — note, не error. Запись атомарная (tmp+rename).
  `.source.png` repair не подставляет как портрет (это исходник атласа, не игровой кадр).## 🪖 Ростер всех юнитов: Generic Forces, Other Units и гидратация

Страница игры показывает **всех используемых юнитов**: именованные герои + дженерики + именованные юниты
уровней без профиля.

### Источники данных

| Источник | Что содержит | Особенность |
|----------|--------------|-------------|
| БД `chapters[].level.units` | ВСЕ юниты главы | Дженерики: `generic:true`, `klass`, `faction`, `level`, `team`, `starting_items`, `ai`. Именованные: только nid/team/позиция |
| БД `game.characters[]` | Профили: characterIdea + unitData + portraitMetadata + переводы + appearanceDossier | ⚠️ Снапшот на момент генерации, может расходиться с units.json |
| БД `chapters[].enemyFaction` | nid / name / desc / icon_nid | Подпись фракции у дженериков и в карточке персонажа |
| `GET /game-roster?directory=X.ltproj` | Живые units.json + classes.json + метаданные портретов | Источник правды для portrait_nid/klass/статов |
| `data/race-dossiers/<gameNid>.json` | Общий канон анатомии расы + штамп вселенной/ревизии | Один канон на (игра, раса, вселенная, ревизия); не в графе модулей |
| `data/portrait-matches/<gameNid>.json` | Процент соответствия портрета персонажу | Один процент на (персонаж, портрет); протухает по `inputHash` |

**Гидратация** обновляет `unitData` и `portraitMetadata` из живого `units.json`, но карточка показывает
**только сгенерированную информацию** (`characterIdea` + `unitData`). `portraitMetadata` используется
функционально: резолв изображения и подсветка CURRENT в пикере.

### 🆕 Фильтр по главе и массовый скоринг портретов (`CharactersPanel.tsx`)

- **Селект главы**: «Все главы» / «Пролог» / «Глава N — <title>». Фильтрует и отображение ростера,
  и скоуп массового скоринга. Атрибуция персонажа главе: `introducedInChapter` → `newCharacters` главы.
- **Кнопки «Score portraits» и «Re-score»**: один запрос `POST /portrait-match/score-chapter` считает
  % для всех портретов скоупа. `Re-score` форсирует пересчёт даже свежих записей (`force: true`).
  Портрет берётся из **живого** `units.json`, поэтому после assign скорится именно новый файл.
- **Бейдж %** на карточке персонажа: только если запись скорена для **фактического** портрета
  (`matchFor` сравнивает `portraitNid` записи с `effectivePortraitNid`). Цвет по диапазону:
  ≥80 зелёный, 55–79 янтарный, <55 красный.
- Счётчик `<scored>/<scorable> scored` показывает покрытие скоупа.
- 🆕 **Ремount после пакетного прохода портретов**: `GameDetailPage` рендерит панель с
  `key={\`roster-${portraitsVersion}\`}`. После авто-генерации живой `units.json` и стор процентов меняются,
  а кэш ростера привязан к `chapters.length` (не меняется) — ремount перечитывает и то, и другое, иначе
  stale `portrait_nid` перекрыл бы новые %. Фильтры/скролл панели при этом сбрасываются (осознанный trade-off).

### Агрегация в `CharactersPanel.tsx`

- **`genericGroups`**: только `generic && klass && !isObstacleKlass(klass)`. Ключ = `klass|faction|team`;
  накапливаются `count` (×N), `levels[]` (→ Lv. X–Y), `chapters[]`, union `starting_items` и `ai`.
  Сортировка: count desc, затем klass.
- **`isObstacleKlass`**: `/^(wall|snag)\d*$/i` — технические юниты (Wall25, Snag20) в ростер не попадают.
- **`extraUnits`**: именованные юниты уровней, чей nid не входит в `game.characters`; UnitData из ростера.
- Поиск матчит также klass/faction групп и nid/klass extra-юнитов; **gender-фильтр — только для персонажей**.
- Заголовок `(N total · M troops · Lord · K fallen)`; пустое состояние — только если нет ничего из трёх.
- После замены портрета: `rosterVersion + 1` (перезапрос ростера) + `sessionVersion = Date.now()` (cache-bust).
- **Спойлеры**: вся панель сворачивается кликом по заголовку (счётчики видны и в свёрнутом виде);
  каждая роль-группа (`RoleSection`) — отдельный спойлер с числом карточек в шапке, раскрыта по умолчанию.

### Ролл внешности из панели

`appearanceByNid` — записи `{ dossier, translated }` поверх БД-снапшота. `handleGenerateAppearance(unitNid, force?)`
и `handleRepickExpression(unitNid)` шлют `POST /appearance-dossier` и обновляют этот map; второй возвращает
`expressionReason` для карточки. Ленивая дозаливка при открытии карточки удалена.

### `UnitDetailModal.tsx` (дженерик / extra-юнит)

Шапка — class icon 80×72 или портрет юнита, ×N, TEAM, Lv. X–Y; overview — число одинаковых юнитов, чипы глав,
фракция; описание — `unitData.desc` || `classInfo.desc`; класс — name, tier, movement group, promotes to,
learned skills. **Статы:** именованный — реальные bases+growths; дженерик — классовые с пометкой auto-level.
**Оружие:** `unitData.wexp_gain ?? classInfo.wexp_gain`. **Предметы:** union группы (droppable помечаются).
**AI:** уникальные ai группы. Футер — class nid / unit nid. Каждая секция модалки — спойлер, раскрыта по умолчанию.

### Раса: `inferRace` (`unit-display.ts`)

Только из **текстов лора**; `portraitMetadata.species` не используется. Поля сканируются по отдельности в порядке
само-описания; контекст-фильтр отбрасывает упоминания чужой расы; порядок внутри поля — от специфичного к общему;
ничего не найдено → строка Race скрывается. **Серверное зеркало** — `server/ai/infer-race.ts`.
**Раса — sticky-канон персонажа**: приоритет `лор → раса прошлого снапшота (knownRace) → LLM один раз`.
Подвиды (`Ork (Nob)`) сохраняются в `race` как есть, но `raceKeyOf()` сводит их к ключу `ork`.
В карточке Race = `appearanceDossier.race`, `inferRace` — fallback; `species` сохраняемого портрета тоже из досье.

### Ранги оружия (`getUsableWeaponRanks`)

`wexp_gain[weapon] = [Usable, Starting Exp, Max Exp]`, Max всегда 251. Пороги:
| Ранг | E | D | C | B | A | S |
|------|---|---|---|---|---|---|
| Exp ≥ | 1 | 31 | 71 | 121 | 181 | 251 |
Показываются только usable-типы, сортировка по value desc, `Default` пропускается.

---

## 🎭 Карточка персонажа: портрет-фит и авто-генерация

### 🆕 Секция «Portrait fit (AI)»

- Показывает % текущего портрета (`liveMatch`): балл, цветная полоса, вердикт, список причин, источник
  (`LLM-judged` / `metadata estimate`). Если сохранённый % относится к **другому** портрету (`matchIsStale`) —
  явная пометка и кнопка пересчёта.
- **Кнопки**: «Score current portrait» (пересчёт для фактического портрета) и «Auto-pick from library»
  (ранжирование кандидатов с возможностью назначить в один клик).
- 🆕 После успешного `Save & assign` карточка **автоматически** пересчитывает % для нового портрета
  и показывает «scoring…»-бейдж на портрете слева.

### 🆕 Авто-генерация портрета (левая колонка)

Кнопки в левой колонке под портретом: **Assign portrait** → **Auto-pick portrait** → **Generate portrait**.
Весь конвейер генерации виден **здесь же**, где кнопка, а не внизу:

​```text
Генерация (прокси) → офлайн-сборка атласа → автоматическое сохранение и назначение → авто-пересчёт %
​```

- Прогресс-блок показывает этапы: генерация / сборка атласа / сохранение и назначение / пересчёт %.
- 🆕 Плашка цели сохранения: «Will replace «<owned>» in place — no duplicate library entry» (если текущий
  портрет — свой сгенерированный) либо «Will be saved as a new library entry <base>»; рядом пометка, что
  исходник 1024×768 уйдёт в `originals/<name>.source.png`.
- 🆕 Кнопка сохранения меняет подпись: **«Replace & assign»** (update своего портрета) / **«Save & assign»**
  (новая запись). Сообщение об успехе начинается с «Replaced «X» in place (no duplicate entry)» или
  «Saved «X» to the library» и содержит размеры исходника и путь `.source.png`.
- Превью атласа (главный кадр 96×80 + полный атлас 128×112), координаты окон патчей, покрытие, заметки.
- Ручная кнопка **Save & assign** остаётся как повтор, если автосохранение упало; **Retry atlas build** —
  повторная офлайн-сборка после провала детекта.
- Кнопка **Generate portrait** дублируется и в секции «Appearance (AI)» — та же логика.

### Ролл внешности и досье

Секция **«Appearance (AI)»** — снапшот ролла под каноном v20.3. Порядок строк: Summary → Race → Species anatomy →
Face → Expression (character-fit block) → Build → Skin → Hair → Eye setting → Clothing/Armor → Headwear →
Distinctive features → Palette → Vibe (перевод основным текстом, английский под спойлером). `PaletteRow` рисует
hex-свотчи из EN-канона. Промпт — под спойлером «Portrait prompt (EN — v20.3 blocks, N chars)», кнопка
**Copy prompt** копирует EN-канон не раскрывая спойлер.
Все секции карточки — спойлеры, раскрыты по умолчанию; сворачивание не размонтирует логику
(поллинг генерации продолжает работать).
**Портрет слева**: отдельная всегда видимая кнопка **Assign portrait** под картинкой открывает пикер; работает и
когда портрета нет. `PortraitImage.onMissing` включает плейсхолдер «No portrait» + подсказку; сброс по новому
URL (`sessionVersion`). Бейдж % соответствия на портрете (см. «Портрет-фит»).
Кнопки: **Generate appearance** (если досье нет) · **Generate portrait** (авто-пайплайн) ·
**Re-pick expression** (свой спиннер, показывает `expressionReason`) · **Re-roll look** (`force:true`).
**Save & assign** сплитит `dossier.hair` через `splitHairDescription`: `hairColor` = цветовая часть,
`hairstyle` = стилевая.
При смене `portraitPrompt` превью сбрасывается в `stale`, поллинг корректно обрабатывает `status:"idle"`.
Миграция старых досье — см. «🚀 Запуск проекта».

---

## 🎭 AI-досье внешности: v20.3 + канон вселенной + случайный ролл

### Что канон, что ролл, что фикс

| Сущность | Поведение |
|----------|-----------|
| `characterIdea` (характер, лор, роль, класс) | **канон**, рероллом не трогается |
| `worldSummary.universe` (франшиза) | **канон игры**: биология видов, фракции, ранги, валюта, материалы |
| Явные указания внешности в лоре | **жёсткие ограничения** ролла (`collectAppearanceConstraints`) |
| Лицо, волосы, тон кожи, телосложение, одежда, метки, палитра | 🎲 **случайный ролл каждый раз** |
| `race` | **sticky**: лор → прошлый снапшот → LLM один раз |
| `raceTraits` | **общая для всей расы**: дословная копия канона |
| `expression` | имя блока библиотеки + видовой read; **ключ выбирает LLM под характер**, ролл — только fallback |
| `eyes` | **только посадка** (setting); цвет/форма/эмоция залочены фикс-блоком EYES |
| `accessories` | **только headwear**; предметов в кадре нет |
| `hair` | формат RANDOM ROLL «цвет, стрижка» — Save & assign сплитит на `hairColor` + `hairstyle` |
| `summary` | прогоняется `sanitizeDossierSummary` |
| Запись `appearanceDossier` | **снапшот последнего ролла**, а не канон |
| Смена языка UI | только перевод снапшота, **лицо не меняется** |
| Прошлое досье при реролле | в промпт **не подаётся** (кроме имени расы) |

Полное описание структуры (14 полей + промпт), жёстких ограничений из лора, RANDOM ROLL, выражения под характер,
общего канона расы (`RaceDossier`), освежения снапшота и блочного `portraitPrompt` v20.3 — без изменений
относительно текущей версии части; автогенерация и портрет-фит описаны выше и в «Конвейер 6/8».

---

## 🆕 Пакетный проход портретов при создании главы (клиент)

Галка **«Generate portraits for weak fits»** стоит в диалоге главы **до** запуска генерации
(`ChapterPromptDialog`), рядом с линейностью; там же селект порога (30/40/55/70/80, по умолчанию 55).
Значения живут в `localStorage` (`fe-infinity:chapter-auto-portraits`, `fe-infinity:chapter-portrait-threshold`).

Сама работа идёт **финальной стадией того же модала** после записи главы сервером: сборщик атласа браузерный
(Конвейер 7), сервер собрать атлас не может, поэтому проход исполняет клиент
(`client/src/lib/portrait-auto-pipeline.ts`, оркестрация в `useGameDetail.startPortraitPrep`).

​```text

1. Глава записана → polling увидел chapters.length > oldChapterCount
2. галка ON → loadingAction="portraits", модал НЕ закрывается, открывается PortraitPrepPanel
   галка OFF → прежнее поведение (модал закрывается)
3. POST /portrait-match/score-chapter { gameNid, chapterNumber, force:false } → текущие %
4. отбор: нет портрета / нет записи / % < порога; сортировка худшие первыми; лимит 12 за проход
5. для каждого: generate → buildAutoAtlas → update(свой)/add(новый) → assign → score-chapter { unitNid }
6. итог: прогресс-бар, список результатов (имя, имя файла, replaced/new, atlas/static, offsets, старый% → новый%),
   кнопки «Skip remaining» (останов после текущего) и «Done» (закрыть сводку)
7. после прохода: portraitsVersion+1 (ремount ростера) + refetch игры
   ​```

- Ошибка одного персонажа не роняет проход и не трогает главу — она попадает в список красной строкой.
- `targets === 0` → модал закрывается сам (нечего генерировать).
- Для пролога игра уже запущена сервером до прохода — панель честно пишет «restart the game to see the new faces».
- Скоуп — только новые персонажи создаваемой главы (`chapter.newCharacters` + `introducedInChapter`);
  весь ростер пакетным проходом не обрабатывается (для него есть «Score portraits» + ручная генерация).## 🎨 Portrait Manager: библиотека портретов через UI

**Страница** `/#/portraits`, вход — иконка в шапке главной; тот же компонент работает как пикер назначения
в `PortraitPickerDialog` (открывается кнопкой **Assign portrait** в карточке персонажа). **Клиент**
`client/src/routes/portrait-manager/` (оркестратор + types/constants/helpers + optimize-portrait-png +
atlas/ + components), `portrait-manager-page.tsx` — обёртка (`default` для роутера, `{ PortraitManager }`
для пикера). **Сервер** `server/routes/portrait-manager.ts` + `lib/native-portrait-picker.ts`.
Мутации идут через оверлей + раскатку, а не прямой записью TS. Эндпоинты — «📡 API Endpoints».

### Runtime-библиотека: оверлей + автоэкспорт TS

- `all-portrait-options.ts` в графе модулей → его запись рестартила `deno run --watch`. Поэтому runtime-правки
  живут в `data/portrait-library.json` (`{version, updatedAt, upserts[], deleted[]}`) вне графа модулей.
- При старте `applyPortraitLibraryOverlay()` накатывает оверлей на импортированный массив **IN PLACE** —
  скоринг / LLM-выбор / `/game-roster` видят актуальную библиотеку без рестарта.
- **Автоэкспорт:** после каждой мутации дебаунс ~800 мс → `exportPortraitLibraryToTsSource()` сворачивает оверлей
  в TS (атомарно tmp+rename, skip если контент не изменился) и обнуляет оверлей. Безопасно благодаря
  `--watch-exclude=portrait-processing/all-portrait-options.ts`. Серия мутаций коалесится; рекурсии нет.
- `inTsSource` — лишь индикатор «попал в git-источник»; до автоэкспорта портрет уже виден и usable.
- Ручные команды: `portraits:export-ts`, `portraits:sync-projects`, `portraits:backfill-metadata`.

### Инварианты мутаций

**Add** — порядок критичен: падение до записей не оставляет частичных данных.
Валидация (Zod + `cleanName`) → PNG по байтам (сигнатура/IHDR/IEND, лимит 32 МБ base64) →
подготовка (статик: original + bake 96×80; атлас: lossless as-is) → static rule (≠128×112 → offsets `[0,0]`) →
**эмбеддинг ДО записей** (прокси :5000 недоступен → 502, ничего не сохранено) → PNG + `invalidatePortraitImageCache`
→ вектор в `data/` **и** `seed-data/` → checkpoint → оверлей → `addedAt` → автоэкспорт + `pushToProjects`
(warnings в ответ) → публикация `portrait-library-changed`.

- 🆕 **Идемпотентность:** коллизия имени проверяется ПОСЛЕ подготовки байтов. Если под именем уже лежит
  байт-в-байт тот же PNG — ответ `200 { success:true, unchanged:true, portrait:<existing> }`, новая запись не
  создаётся (повторное сохранение той же генерации не плодит `_ai`). Иначе — прежний `409 already exists`.
- 🆕 **Источник атласа:** `body.originalImageBase64` (или сырой PNG кэша генерации) пишется в
  `originals/<name>.source.png` только для атласов; у статиков нетронутый аплоад и так лежит в `<name>.png`.
- 🆕 После успеха вызывается `markPortraitGenerationConsumed(name)` — кэш генерации юнита помечается consumed.
  **Update** — rename только при явном `rename:true` (иначе 400 с пояснением); отсутствие портрета → 404.
  Rename выполняется первым (`rename-portrait.ts`, отчёт → warnings), дальше всё под **новым** именем;
  🆕 `.source.png` переносится за именем. Картинка опциональна: статик без картинки re-bake из `originals/`,
  атлас legacy-original снимает; перезапись только если байты отличаются. 🆕 При новой картинке-атласе
  `originalImageBase64` обновляет `.source.png`; при смене атласа на статик старый `.source.png` удаляется.
  Эмбеддинг переиспользуется при неизменном тексте (иначе 502 до записей); старые векторы обоих gender-типов
  удаляются, `oldId` переиспользуется. Затем checkpoint + оверлей + автоэкспорт + `pushToProjects(...)` + шина.
  🆕 Update с новой картинкой тоже вызывает `markPortraitGenerationConsumed(name)`.
  **Delete** — оверлей `deleted[]` + in-memory splice → PNG + invalidate → original статика (`removeOriginalPortrait`)
  → 🆕 `.source.png` (`removeGeneratedSource`) → векторы из `data/` и `seed-data/` → checkpoint + `addedAt` →
  автоэкспорт → шина (URL даст 404 → fallback `<User/>`).
  ⚠️ Копии внутри существующих `*.ltproj` **не трогаются** — работающие игры продолжают работать.
  **Assign** — валидация (`*.ltproj`, anti-traversal) → проект и библиотечный PNG существуют (иначе 404) →
  метаданные: TS → оверлей → checkpoint → если `portrait_nid` уже равен имени → `{unchanged:true, gameUpdated:false}`
  → копия PNG в проект → `portraits.json` upsert (`blinking_offset`, `smiling_offset`, `info_offset: 0`) →
  `units.json` `portrait_nid` → БД при переданном `gameNid` (`characters[].unitData.portrait_nid` + `portraitMetadata`,
  `usedPortraits` add/remove предыдущего если больше не используется) → ответ
  `{ portraitNid, metadata, gameUpdated, previousPortraitNid }` → шина.
  Клиент: `onAssigned` → `rosterVersion + 1` + `sessionVersion = Date.now()`.

### Fill JSON и бэкапилл

Конвейеры — «🎨 Портреты: конвейеры» (4 и 5). Поведение формы: Fill JSON disabled без картинки, применяет
**полный** JSON (включая `hairstyle` — обязательный ключ vision) и **всегда** offsets сервера при успешном
детекте (`keepOffsets` только для `fallback`/`static`), показывает `offsetsSource`; `originalName` не перезаписывает
никогда. Бэкапилл (v4) запускается сам при первом `GET /portrait-manager/list` (один раз на процесс);
`hairstyle` текстовым LLM не добирается — только гигиена и games-pass (см. Конвейер 5).

### 🆕 Build atlas 128×112: офлайн-сборка атласа в досье

Кнопка **Build atlas 128×112** рядом с Fill JSON (в табах Fields и JSON, режимы new/edit). Работает
**полностью офлайн** — ни LLM, ни серверных вызовов; движок и его модули описаны в
«🎨 Портреты: конвейеры» → «Конвейер 7» (ENGINE_V 246 / Раунды 222–226; детектор MIRROR_RULES_V 4,
живописцы глаз синхронны по Раунды 225/225б/225в, рот/клыки/`frames.ts`/`smile-side.ts` сверены с 246 без изменений).
Поведение:

- Активна, когда загружена картинка (`editor.previewUrl`), и не идёт загрузка/пик/submit. Вход 128×112
  **не кропится** в main (ветка `cropMainFromAtlas` удалена): уже-атлас обрабатывается как обычная картинка —
  детектор смотрит на весь кадр вместе с патчами, поэтому пересобирать сохранённый атлас бессмысленно
  (старая геометрия запечена в его пикселях); для пересборки грузят исходник (`originals/<name>.source.png`
  или свежую генерацию).
- Прогресс показывается в том же status-alert («Loading the portrait…» → «Checking facing…» →
  «Detecting eyes, mouth and fangs…» → «Painting blink / talk / smile frames…» →
  «Fitting the eye/mouth patch windows and assembling the atlas…»).
- Результат уходит в форму **штатным `editor.onFile(File)`** — тот же passthrough, что и у обычной загрузки
  (`preparePortraitPng` читает IHDR → 128×112 → «stored as-is»), превью и `dims` обновляются, AtlasMap
  сразу показывает новую разметку.
- **Offsets берутся из результата сборки** (`res.blinkOffset` / `res.smileOffset`), а не из канонических
  констант: окна патчей подобраны по фактической перекраске (`computeAtlasOffsets` по СЫРЫМ кадрам,
  до кейинга/палитры), кадры обрезаны по окнам, поэтому `вариант == main + патч` и второй линии рта не остаётся.
- 🆕 **FE-обработка по умолчанию (игровой атлас без фона в редакторе и игре):** flatten альфы + кейинг фона
  в точный COLORKEY #80A080 (маска/кайма копируются во все кадры — фон попиксельно одинаков, без мерцания),
  палитра ≤256 с исходника, protectKeyEdges по всем кадрам (без «дыр в теле»), углы (96,0)/(96,96) залиты
  точным KEY, мини-иконка — по закеенному 96×80 base. Opt-out `{crisp:false, keyBackground:false}`
  (только для попиксельной сверки с эталонной страницей) — sampled-фон углов, сохранённая альфа, мини по
  полному `f.base`; такой атлас в игре/редакторе даст прямоугольник фона вокруг лица. Флаги пробрасываются
  вызывающим явно; ни один потребитель не включает и не выключает их молча.
- 🆕 **JSON-таб синхронизируется сразу после сборки**: `editor.setJsonText(formToFullMeta(nextForm))`, где
  `nextForm` = текущая форма + новые offsets. Без этого textarea держал СТАРЫЙ снимок → горел «unapplied»,
  и «Apply to fields» парсил старые offsets и возвращал их поверх только что подобранных. После синка
  `jsonText === canonicalJson` → бейдж «in sync», «Apply to fields» неактивна, в JSON сразу новые координаты.
- В плашке результата: было ли зеркало, координаты окон, предупреждение при покрытии <100%
  (размер патча 32×16 задан движком), подсказка проверить карту и сохранить.
- Кнопки Cancel/Save заблокированы на время сборки; `atlasBusy` отражается в подсказке футера
  («Building the atlas offline — nothing is saved yet»).
- Панель «Static portrait — no offsets» теперь прямо предлагает нажать Build atlas, чтобы превратить
  статик в анимированный атлас.
  Сборка **ничего не сохраняет**: решение принимает человек, Save идёт обычным add/update.
  🆕 Save собранного атласа из досье НЕ шлёт `originalImageBase64` (источника генерации тут нет) —
  `.source.png` для таких атласов появится только если портрет позже пересохранят из карточки/пакетного прохода.

### 🆕 AtlasMap: раскладка Раунда 222 (оффсеты — по перекраске, Раунды 222–226)

`components/atlas-map.tsx` показывает картинку, контур main 96×80 и ДВЕ рамки-назначения
(blinkingOffset / smilingOffset) без надписей поверх арта; прочие слоты — тонкая нейтральная сетка.
Сетка слотов соответствует новой раскладке: mini 32×32 в (96,16); фон-углы 32×16 в (96,0)/(96,96);
глаза (96,48)/(96,64); рот (96,80); улыбка (0/32/64,80); talk (0/32/64,96). STATIC — картинка целиком с бейджем W×H.

### Клиент: поведение

- Фильтры/сортировки **клиентские**, сервер не дёргается: поиск по имени/полу/возрасту/виду/vibe/цветам/одежде/
  меткам; gender, age (`AGE_ORDER`), species через канонический `speciesKey()` (дубли видов свёрнуты,
  пусто и human → `human (incl. unspecified)`), issues-only; сортировки name/gender/age/species/newest/oldest
  (`addedAt`, fallback — mtime PNG). Вид сохраняется в `localStorage` (`portrait-manager-view-v1`).
- **Досье = форма**: просмотр / Edit / New, табы Fields/JSON. JSON строится `formToFullMeta(form)` (все поля,
  включая пустые опциональные и `hairstyle`), **submit использует `formToMeta`** (пустые опциональные опускаются).
  Поле `hairstyle` в блоке Features (под `hairColor`) и в просмотре досье; `describeAppearance` показывает
  «цвет hair — стрижка». Apply to fields применяет имя **как есть**; смена имени → статус `rename pending`,
  Save → «Rename & save». Save возвращает к сетке (`closeDossier()`); в selection после rename делается re-assign.
- Дефолты offsets в `EMPTY_FORM` = фолбэки сборщика (Раунд 222): глаза (24,24), рот (24,40).
  После Build atlas / авто-генерации перезаписываются окнами по перекраске.
- Картинка грузится с `GET /portrait-manager/image` (сырой атлас). Загрузка — passthrough: размеры из IHDR,
  лимит 24 МБ, исходные байты. Auto-detect только для 128×112, всегда перезаписывает оба offsets и показывает
  источник; для статика offsets и Auto-detect скрыты.
- **Selection**: `selection.currentPortraitNid` — снапшот родителя, поэтому менеджер ведёт свой `currentPortrait`
  (оптимистично после ответа assign, внешние изменения prop через ref-guard). Сравнение нормализованное
  (без `.png`, без регистра). Исключение в родительском `onAssigned` не превращает успешный assign в ошибку.
- **`BACKEND_ORIGIN` / `backendOrigin()`** — прямые fetch'и в `http://localhost:8000` МИМО Vite-proxy:
  относительный `/portrait-manager/image` в dev получает SPA-fallback (index.html, 200) → битая картинка.
  `isPngBytes()` проверяет 8-байтовую сигнатуру. Нативные `<select>` в тёмной теме требуют
  `[&>option]:bg-popover [&>option]:text-popover-foreground` (иначе белое по белому в Windows-Chrome).

---

## 🔄 Живое обновление портретов без перезагрузки

URL портрета ставится при монтировании (`?v=sessionVersion`), а `sessionVersion` бампится только при assign.
Замена **самого PNG** меняет файл и ETag, но не URL в DOM → браузер держал старую картинку.
**Шина `portrait-live-refresh.ts`** (синглтон, правок потребителей не требует):
`BroadcastChannel('portrait-library')` между вкладками · `CustomEvent('portrait-library-changed')` внутри вкладки ·
`MutationObserver` для картинок, смонтированных позже (модалки, ленивые сетки) · polling
`GET /portrait-library-version` каждые 5 с для правок из других процессов (CLI-синк, Electron, другой браузер).
Триггеры: `api-call.ts` после успешных `add/update/delete/assign` → `notifyPortraitsChanged(names)`;
вручную `window.__refreshPortraits()`.
Применение: `version = max(Date.now(), targetVersion + 1)` → всем `<img>` с `/portraits/` в `src` парсится `?v=`,
и если current < target — подменяется (прочие параметры, включая `project=`, сохраняются через `URLSearchParams`)
→ ETag mismatch → 200. MutationObserver применяет ту же версию к появившимся позже картинкам. DOM-правка живёт
до следующего собственного bump'а компонента (он всегда ≥ target), поэтому коллизий с React нет.
`GET /portrait-library-version?since=<ms>&directory=X.ltproj` → `{ version: <max mtime PNG>, since, count, dirs,
changed[] }`; сканирует библиотеку всегда и `*.ltproj/resources/portraits/` (при `directory` — только этот проект).
Поллинг: только при видимой вкладке, фокус/возврат из background → немедленный poll, первый ответ = базовая линия.
Покрытие: замена в пикере поверх страницы игры и соседняя вкладка — мгновенно; Electron/другой браузер/CLI — ≤5 с;
assign — свой bump + шина; модалка, открытая после замены — MutationObserver.
❌ Не покрыто: портрета раньше не было и карточка показывала `<User/>` — `<img>` в DOM нет; лечится только
подпиской компонента через `useSyncExternalStore`. Частично закрыто `onMissing` + кнопкой Assign portrait:
карточка показывает «No portrait» и даёт назначить портрет без перезагрузки.
---

## 🖼️ Нативный выбор PNG: OS-диалог в папке портретов

**Цепочка** (`lib/portrait-file-picker.ts`): Electron → IPC `dialog:open-portrait`; браузер Windows →
`POST /portrait-manager/pick-file` (тёплый PowerShell + WinForms `OpenFileDialog`, старт в `server/assets/portraits`)
→ `{canceled, filePath, fileName, base64}` → `File`; fallback → File System Access API → скрытый `<input type=file>`.
**Протокол тёплого процесса** (`lib/native-portrait-picker.ts`): один PowerShell живёт при сервере;
прогрев `warmNativePortraitPicker()` (~1–3 с один раз).

```text
spawn:  powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -EncodedCommand <b64>
stdin  (Deno → PS): base64(UTF-8 initialDir); 'EXIT'
stdout (PS → Deno): READY | OPEN | OK <base64 path> | CANCEL | ERR <base64 message>
```

Base64 с обеих сторон — никаких проблем с кодировками консоли и пробелами/кириллицей в путях;
stderr дренируется в консоль сервера.

### FIX «warm failed: picker response timeout» + «powershell exited, code: 1»

Диагностика показала: сам PowerShell + WinForms + handshake исправен (READY за ~1.4 с, probe живого
сервера — 200 за ~1.2 с). Ломался **прогрев на импорте модулей**:

1. **Прогрев перенесён в `server.ts` ПОСЛЕ `serve()`** (`setTimeout(..., 300)`).
   Раньше `warmNativePortraitPicker()` вызывался top-level в `routes/index.ts`, т.е. во время построения
   графа модулей и инициализации БД/библиотеки портретов: event loop был занят синхронной работой,
   `READY` не успевал прочитаться, watchdog ронял прогрев по таймауту, а `resetChild()` убивал процесс
   (отсюда «exited, code: 1»). В `routes/index.ts` top-level вызова больше нет.
2. **Скрипт передаётся через `-EncodedCommand`** (UTF-16LE → base64, `encodePowerShellCommand`):
   многострочный скрипт с кириллицей больше не зависит от квотинга аргументов Windows/PowerShell.
   Именно этот способ проверен диагностикой.
3. **`-NonInteractive -ExecutionPolicy Bypass` + `$ProgressPreference='SilentlyContinue'`** — CLIXML-запись
   «Подготовка модулей к первому использованию» больше не засоряет stderr дочернего процесса.
4. **Прогрев ретраится**: `WARM_TIMEOUT_MS = 45 s`, паузы `[3 s, 10 s]` (3 попытки), отказ не фатален —
   пикер поднимется по требованию. READY логируется с фактической задержкой.
5. **Сброс аккуратный**: `resetChild()` закрывает stdin-writer и помечает kill как ожидаемый
   (`intentionalKills`), в консоли — «powershell stopped (server reset)» вместо пугающего «exited, code: 1»;
   `ensureChild` чистит состояние сам при провале (полумёртвый child не остаётся «готовым»).
6. **Осиротевшие процессы не копятся**: `unload` + `SIGINT` убивают дочерний PowerShell
   (`installShutdownHook`, exit 130 на Ctrl+C).

### ⚠️ Грабли видимости диалога

1. **Фоновый процесс не получает foreground**: PowerShell — дитя Deno, Windows открывает диалог позади браузера.
   `$owner.TopMost = $true` **без `$owner.Show()` не работает** (handle не создан) → диалог есть, но невидим →
   fetch висит вечно → очередь пиков клинит.
2. **Owner за экраном уводит диалог за экран**: `OpenFileDialog` позиционируется относительно owner,
   поэтому спрятать его в `(-32000, -32000)` нельзя.
3. **Рабочее решение**: owner невидим, но **НА ЭКРАНЕ** — `1×1`, `Opacity = 0`, `FormBorderStyle = None`,
   `ShowInTaskbar = false`, `Location` = центр `PrimaryScreen.WorkingArea`, обязательно `Show()` + `Activate()`,
   `TopMost = $true`. Owned-окно всегда выше topmost-owner → диалог по центру поверх всех окон; затем Dispose.

### Надёжность

**Сервер:** OPEN-маркер с таймаутом 20 с (отличает «stdin не дошёл» от «диалог невидим»); watchdog выбора 5 мин
(`PICK_TIMEOUT_MS`); busy-guard — второй параллельный клик → `409 {busy:true}`; само-сброс при `req.signal` abort →
`resetChild()`; `?probe=1` — `ensureChild` без диалога; смерть процесса логируется и поднимается заново.
**Клиент:** `probeServerPortraitPicker()` при монтировании (**50 с** — под серверный прогрев 45 с, прежние
25 с обрывали probe раньше ответа) → `serverSupport: yes/no/unknown`; ошибки **не глотаются** —
alert «File dialog failed» + подсказка про drag & drop; провал probe оставляет `unknown` (клик всё равно
попробует серверный путь) и пишется в `console.warn`; busy без fallback; состояние `picking`
(спиннер, курсор wait, повторный клик заблокирован); таймаут диалога 3 мин (AbortController); скрытый input
не висит — если за 1.5 с фокус не ушёл (`document.hasFocus()`), браузер заблокировал диалог (истёк user activation)
→ явная ошибка; `showOpenFilePicker` SecurityError → input, AbortError → null.
**Electron:** `main.js` — `resolvePortraitsDir(hint)` (dev/packaged кандидаты + fallback `app.getPath('pictures')`)
→ `dialog.showOpenDialog` (фильтр PNG) → base64; `preload.js` — канал в whitelist `invoke`.
**Диагностика:** `deno task server` идёт с `--allow-all` — он покрывает `Deno.Command("powershell.exe")`;
при урезанных правах пикер падает на spawn (видно в probe/alert). Probe:

```powershell
Invoke-WebRequest -Method POST 'http://localhost:8000/portrait-manager/pick-file?probe=1' -UseBasicParsing
```

Реальный тест — тот же URL без `?probe=1`: запрос висит, пока пользователь выбирает/отменяет (это нормально).
Ожидаемая последовательность в консоли после рестарта: `Listening on http://localhost:8000/` →
`[portrait-picker] spawning warm powershell picker…` → `[portrait-picker] warm powershell picker READY (~1200 ms)`.## 3. **Electron (`electron/`)** — Desktop-обёртка

```text
electron/
├── main.js              # main process + ipcMain.handle('dialog:open-portrait')
├── preload.js           # contextBridge whitelist (+ 'dialog:open-portrait' в invoke)
├── api-key-manager.js   # API-ключи (localStorage)
└── python_embed/        # embedded Python + pygame-ce 2.3.2 (запасной путь: bin/python/python_embed/)
```

`run-game.ts` / `run-editor.ts` делают `Deno.chdir(ltMakerPath)` и спавнят `..\electron\python_embed\python.exe`
с обёрткой `run_with_embedded_python.py` / `run_editor_with_embedded_python.py` (fire-and-forget). **Не `.venv`.**
Нативный пикер: `resolvePortraitsDir(hint)` → `dialog.showOpenDialog` → PNG в base64 (см. «🖼️ Нативный выбор PNG»).

---

## 4. **Landing (`landing/`)** — Next.js

`app/page.tsx` · `app/layout.tsx` · `package.json`.

---

## 5. **LT Maker Fork (`lt-maker-fork/`)** — редактор Lex Talionis

Открытие проектов (`POST /run-editor`), тестирование глав, правка карт/юнитов/событий.

```text
lt-maker-fork/
├── run_with_embedded_python.py / run_editor_with_embedded_python.py   # Windows-обёртки
├── run_engine_for_project.py / run_editor_for_project.py / run_editor.py   # dev (macOS/Linux)
├── requirements_{engine,editor,dev}.txt      # pygame-ce==2.3.2, PyQt5, pyinstaller
├── app/
│   ├── editor/main_editor.py                 # главное окно; переживает проект без глав
│   ├── editor/portrait_editor/               # portrait_model (static-импорт, auto_colorkey, единый чиби),
│   │                                         # portrait_properties (static-режим), portrait_tab
│   ├── editor/unit_editor/unit_model.py      # get_chibi → portrait_model.get_chibi_pixmap
│   ├── data/resources/portraits.py           # PortraitPrefab.image — точка нормализации статика
│   ├── engine/bmpfont.py                     # битмап + TTF-фоллбэк кириллицы
│   ├── engine/icons.py                       # generic → icons80; recover prefab; чиби-фоллбэк; _main_view
│   ├── engine/dialog.py + dialog_{shorthand,box,overlays,endings}.py
│   ├── engine/engine.py + driver.py          # 🆕 ESC не выходит из игры; handle_escape() маршрутизирует ESC
│   ├── engine/esc_option_menu.py             # 🆕 subclass 'option_menu': Quit Game всегда + lite для заставок
│   ├── engine/state_machine.py               # 🆕 'option_menu' → EscOptionMenuState (имя сохранено)
│   ├── engine/title_screen.py + title_{start,main,mode,load,new,extras,save}_state.py
│   ├── engine/game_menus/menu_options.py     # TitleOption / ModeOption + _has_cyrillic
│   ├── events/event_portrait.py              # левые портреты прижаты при создании
│   ├── events/event_state.py                 # 🆕 turnwheel-лок переживает pause/resume (ESC-пауза)
│   └── events/speak_style.py                 # SpeakStyleLibrary + 5 новых стилей
├── locale/base.pot + <lang>/LC_MESSAGES/messages.{po,mo}
├── default.ltproj/                           # шаблон новых проектов — источник CyrillicFont.ttf
├── testing_proj.ltproj/ · _*.ltproj/ · autosave_*.ltproj/   # проекты и автосейвы (шрифт ставится и в них)
└── *.ltproj/
    ├── game_data/  units.json (portrait_nid, klass) · classes.json (nid, icon_nid/icon_index) ·
    │               parties.json · events.json (_source/_source_original/_translations) ·
    │               levels.json (дженерики) · translations.json (UI-строки)
    └── resources/  portraits/ (+portraits.json offsets) · icons80/ (Generic_Portrait_*.png) ·
                    fonts/CyrillicFont.ttf (+.bak ранний, +.bak2 предыдущий)
```

Каталоги-бэкапы `*.ltproj.bak.*` установщиком шрифта не трогаются.

Переназначение портрета (в редакторе или через `/portrait-manager/assign`) меняет `portrait_nid` в `units.json` —
игра и сайт используют новое имя файла; сайт дополнительно гидратирует `unitData` и шлёт `?project=<directory>`.
Карточка при этом показывает только сгенерированную информацию.

### Проекты без глав (pre-prologue) — `main_editor.py`

Сервер создаёт проект **без единого уровня** до пролога, редактор это переживает:

- `__init__` — только `auto_open(project_path)`; фоллбэк `create_initial_level()` удалён
  (у `MainEditor` нет атрибута `level_menu` → был `AttributeError`);
- `_open()` — broadcast `selected_level` только `if DB.levels:`, иначе статус-бар «no chapters yet»
  (подписчики вроде `region_painter_menu.set_current_level` падали на `None`);
- Test-экшены (`test_current_act` / `test_load_act` / `test_full_act`) активны только при наличии глав;
- `new()` — выбор первого уровня только `if DB.levels:`;
- `test_play_current` / `test_play` / `test_play_load` — guard `if not DB.levels:` →
  `QMessageBox.warning("No Chapters", "…Generate the prologue before testing.")`.

**Принцип:** редактор не создаёт уровни сам — нумерация глав принадлежит серверу.

### Разбиение `title_screen.py`

Фасад с реэкспортами (`__all__`) — `state_machine.py` и прочие клиенты работают без правок.

| Модуль | Содержит |
|--------|----------|
| `title_start_state.py` | «press START» + логотип |
| `title_main_state.py` | New/Load/Restart/Continue/Extras + 🆕 Quit Game (подтверждение `option_child`) |
| `title_mode_state.py` | сложность / permadeath / growths |
| `title_load_state.py` | TitleLoadState, TitleRestartState, TitleAllSavesState |
| `title_new_state.py` | TitleNewState, TitleNewChildState, `build_new_game()` |
| `title_extras_state.py` | Options / Credits / Sound Room / Achievements |
| `title_save_state.py` | TitleSaveState (in-chapter), TitleWaitState |

При разбиении исправлен **циклический импорт** `icons → fonts → … → text_renderer → icons`:
`text_renderer.py` импортирует `draw_icon_by_alias` лениво внутри `render_text()` (как в `tagged_text.py`).
`dialog.py` разбит аналогично — подробности в «💬 Диалоги».

### 🆕 ESC-меню и выход из игры

**Правило:** ESC **никогда не закрывает игру** (в т.ч. в debug-режиме). Выход — только через пункт
**Quit Game** с подтверждением Yes/No (`engine.fast_quit`) или крестиком окна. Soft-reset
SELECT+BACK+START, скриншоты и FPS-оверлей не тронуты.

| Файл | Правка |
|------|--------|
| `app/engine/engine.py` | из `get_events()` убран ESC→`terminate()` (срабатывал при `cf.SETTINGS['debug']`); в `key_map` добавлен `"escape"` |
| `app/engine/driver.py` | `esc_pressed()` + `handle_escape()` — ESC транслируется по текущему состоянию до `state.update()` |
| 🆕 `app/engine/esc_option_menu.py` | `EscOptionMenuState(OptionMenuState)` — Quit Game всегда + lite-режим для заставок |
| `app/engine/state_machine.py` | `'option_menu'` → `EscOptionMenuState`; **имя состояния не менялось** → сейвы/саспенды совместимы |
| `app/engine/title_main_state.py` | пункт **Quit Game** в главном меню + подтверждение через `option_child` |
| `app/events/event_state.py` | `previous_turnwheel_lock` инициализируется только при первом старте события — pause/resume не сбрасывает лок |

`general_states.py` **не переписывался** — всё поведение добавлено subclass'ом и маршрутизацией в driver.

**Маршрутизация ESC (`driver.handle_escape`):**

| Текущее состояние | Действие |
|-------------------|----------|
| `free` / `free_roam` | открыть `option_menu` (полное меню, теперь всегда с Quit Game) |
| `event` / `player_choice` / `chapter_title` **внутри боя** | открыть `option_menu` в **lite**-режиме: Resume / Options / Quit Game |
| `base_main` / `prep_main` | сразу `settings_menu` (точная копия ветки 'Options', через `transition_to`) |
| открытые меню: `option_menu`, `option_child`, `settings_menu`, `objective_menu`, `unit_menu`, `info_menu`, `dialog_log`, `minimap`, юнит-флоу (`move` / `menu` / `item` / таргетинг / trade), магазины, `turnwheel`, base/prep-подменю, `title_extras` | inject `BACK` = закрыть/отмена → ESC работает как toggle |
| боевые анимации, `phase_change`, `ai`, level-up, титульники, Credits/base-конво | ESC игнорируется |

Guard'ы: `game.state.temp_state` непуст → ESC игнорируется в этом кадре; заставка считается боевой только
если `game.level` загружен и в стеке нет состояний `title*` / `base*` / `overworld*` (титровые Credits и
base-конво тоже идут как `event`, но без боевой карты — MapState-пауза там не открывается).

**`EscOptionMenuState`:**

- зарегистрирован под ванильным именем `'option_menu'` → Quit Game появляется и в ESC-меню, и в обычном
  меню по SELECT на пустую клетку / START в roam (ванилла показывала его только в fullscreen);
- Quit Game вставляется после 'Options'; подтверждение — штатный `OptionChildState`
  (Yes → `engine.fast_quit = True`); `info_desc = None` у Quit Game/Resume — INFO не показывает сырой `*_desc`;
- **lite-режим**: driver ставит `game.memory['esc_pause_lite'] = True`, `start()` читает и сбрасывает флаг;
  `_populate_options()` возвращает только **Resume / Options / Quit Game** — без End / Turnwheel / Suspend / Save,
  чтобы нельзя было сломать скрипт события; `Resume` → `game.state.back()`; флаг не сохраняется — после загрузки
  сейва меню снова полное;
- пауза поверх события безопасна: тот же паттерн, что `dialog_log` по INFO; `EventState.begin()` при возврате
  не переинициализирует лок turnwheel (фикс в `event_state.py`).

**Главное меню (`title_main_state.py`):** `options.append('Quit Game')` — последний пункт после Extras.
SELECT → `option_child` с `game.memory['option_menu'] = ('center', WINHEIGHT // 2 - 16)` — **tuple, не объект
меню**: у `menus.Main` нет атрибута `topleft`, передача его как родителя роняет `Choice.get_topleft`.
Yes → выход, No / ESC → назад в меню.

**Переводы:** `"Quit Game": "Выход"` и `"Resume"` уже есть в `ENGINE_UI_STRINGS`; в `translations.json`
проекта они появятся после очередного **Translate** (до этого пункты подписаны по-английски).## 📡 API Endpoints (Backend)

### Games

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/games` | Список игр |
| `GET` | `/games/:nid` | Детали (+ `creationError`, если создание упало) |
| `GET` | `/game-roster?directory=X.ltproj` | `{ units, classes, portraits }` — **статический импорт** в роутере |
| 🆕 `GET` | `/game-chapter-story?directory=X.ltproj` | Сценарий глав из живого `events.json` (читалка Chapter Story) |
| `POST` | `/create-game` | `title`, `originalTitle`, `description`, `narrativeOverview`, `universe`, `tone`, `targetLanguage` |
| `POST` | `/resume-game` | Возобновление incomplete по `gameNid`; пустой канон вселенной дозаливается детерминированно |
| `POST` | `/generate-next-chapter` | `{ directory, gameNid, chapterPrompt, targetLanguage, nonlinear? }` |
| `POST` | `/regenerate-current-chapter` | То же (снос уровня/событий/stub/suspend → createNextChapter) |
| `POST` | `/draft-chapter-idea` | `{ gameNid, mode, chapterPrompt?, targetLanguage?, feedback? }` → `{ draftText, draftTextOriginal, chapterNumber }` |
| `POST` | `/test-chapter-generation` | `{ gameNid }` |
| `POST` | `/delete-game` | Удаление игры |

### Game Actions

| Method | Path | Описание |
|--------|------|----------|
| `POST` | `/run-game` / `/run-editor` | Запуск движка / редактора (fire-and-forget) |
| `POST` | `/repair-game` | AI-автопочинка багов |
| `POST` | `/translate-locale` | base.pot → po/mo + events.json + translations.json + лор персонажей |
| `GET` | `/portraits/:name?unitNid&project&v` | Портрет юнита (см. ниже) |
| `GET` | `/portraits/_class.png?klass&project&v` | Лицо дженерика: icons80, кроп 80×72 по `icon_index` |
| `POST` | `/appearance-dossier` | `{ gameNid, unitNid, targetLanguage?, force?, reroll?, forceRace?, pickExpression? }` |
| `GET` | `/portrait-match?gameNid=X` | Все сохранённые проценты соответствия игры (без LLM) |
| `POST` | `/portrait-match` | Auto-pick: ранжирование кандидатов библиотеки |
| `POST` | `/portrait-match/record` | Фиксация процента после assign |
| `POST` | `/portrait-match/score-chapter` | Массовый скоринг: ростер / глава / один персонаж |

**`/appearance-dossier` — семантика флагов:** нет снапшота → ролл (LLM); `force`/`reroll` → новый ролл с нуля
(имя расы sticky); снапшот + тот же язык → отдача без LLM + освежение; другой язык → только перевод;
`pickExpression` → меняется **только** `expression`; `forceRace` → новый канон расы + применение ко всем её персонажам.
Устаревший канон расы перегенерируется **автоматически**. Ответ: `{ success, cached, rerolled, seed?, universe?,
dossier, dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled, expressionKey?, expressionReason? }`.

### Portrait fit: `/portrait-match`

Процент соответствия портрета описанию персонажа (0–100). Детерминированный префильтр
(`prefilterPortraits` — вид/возраст/цвета/вайб) отбирает кандидатов, затем **один батч-LLM-вызов**
(`generateStructuredData`, `fnName: scorePortraitFit / scorePortraitFitBatch`, `model:"fast"`, `temperature:0`)
ставит каждому кандидату балл, причины и вердикт. При отказе LLM — детерминированный fallback
(`heuristicPercent` из префильтр-балла). Хранение — `server/data/portrait-matches/<gameNid>.json`
(вне графа модулей, атомарная запись, синхронное чтение); запись протухает по `inputHash`
(лор + досье + метаданные портрета). Большие ростеры режутся на чанки по 10 персонажей на LLM-вызов.
| Method | Path | Тело | Ответ |
|--------|------|------|-------|
| `GET` | `/portrait-match` | `?gameNid=X` | `{ success, matches: Record<unitNid, PortraitMatchRecord>, updatedAt }` |
| `POST` | `/portrait-match` | `{ gameNid, unitNid, limit? }` |
`{ success, unitNid, currentPortraitNid, candidates[], recordedCurrent }` |
| `POST` | `/portrait-match/record` | `{ gameNid, unitNid, portraitNid, score, reasons?, verdict?, source? }` |
`{ success, record }` |
| `POST` | `/portrait-match/score-chapter` | `{ gameNid, chapterNumber?, unitNid?, unitNids?, force? }` |
`{ success, scored, skipped, llm, average, total, matches }` |

- **Auto-pick** (`POST /portrait-match`): скорит топ-`limit` (3–12, по умолчанию 8) свободных портретов + текущий;
  возвращает кандидатов с `{ portrait, score, reasons[], verdict?, source, prefilterScore, usedByOther, isCurrent }`,
  отсортированных по убыванию балла. Текущий портрет при этом **сразу фиксируется** в сторе (`recordedCurrent`).
- **score-chapter** скоуп (по приоритету): `unitNid`/`unitNids` → конкретные персонажи; `chapterNumber` → персонажи
  главы (`newCharacters` главы + `introducedInChapter`); ничего → весь ростер. Портрет берётся из **живого**
  `units.json`, поэтому после assign скорится именно новый файл. `force:true` обходит «уже посчитано».
- Карточка персонажа вызывает `score-chapter { unitNid, force:true }` **автоматически после Save & assign**;
  🆕 пакетный проход главы вызывает `score-chapter { chapterNumber, force:false }` перед отбором и
  `score-chapter { unitNid }` (без force) после каждого assign.

### Генерация изображения: генератор больше не подменяется чатом

`POST /portrait-manager/generate` раньше слал `model: "qwen-image"` без `generator`. У прокси
(`image_gen.py::_generator_from_request`) правило «без generator — по model, а алиас `qwen*` → `qwen_chat`»,
поэтому выбранный в GUI **Studio** игнорировался и картинка рисовалась в чате. Теперь:

- `model` **не отправляется**;
- `generator` берётся из `PORTRAIT_IMAGE_GENERATOR` (env-override: `qwen_studio` / `qwen_chat`) либо из
  дешёвой GET-пробы `/v1/images/generations` (текущий выбор GUI); проба недоступна → поле опускается, решает GUI;
- фактический `generator`/`model` из ответа прокси логируются, возвращаются клиенту и пишутся в кэш;
  расхождение «запросили ≠ получили» — `console.warn`;
- кэш превью версионирован (`CACHE_VERSION = 2`): превью, сделанные прежним «чатовым» путём,
  помечаются `stale`.
  🆕 **`GET /portrait-manager/generate-result` — закрытие петли авто-сохранения.** Ответ `status:"idle"`
  (без картинки), когда кэш помечен `consumed` **ИЛИ** когда в библиотеке уже лежит PNG этого юнита
  (`base` / `base_aiN`) с mtime ≥ `savedAt` кэша (допуск 2 с) — во втором случае кэш самолечится
  (`consumed:true`, лог `cache marked consumed … (self-heal)`). `stale:true` — картинка от старого промпта/образа.

### 🎯 GET /portraits — детальная логика

**Ветка 0 (class icons):** `?klass=` → classes.json проекта (кэш по mtime) → `icon_nid` / `icon_index` → лист
`resources/icons80/<icon_nid>.png` → кроп `(idx0*80, idx1*72, 80, 72)` → ETag/304; не найдено → прозрачный 1×1.
**Именованные портреты:**

1. **Резолв имени:** при `?project=` читается `units.json` **этого** проекта → `portrait_nid`; иначе фолбэк-скан
   остальных `*.ltproj`.
2. **Поиск PNG:** 🥇 запрошенный проект → 🥈 `server/assets/portraits/` → 🥉 другие `*.ltproj` → прозрачный 1×1.
3. **Кроп:** 96×80 из (0,0) **только при размере ровно 128×112**; любой другой размер = статик → целиком.
4. **Кэш:** `ETag = "<mtime>-<size>-<pathHash>"`, `Cache-Control: no-cache, must-revalidate, max-age=0`, 304 при
   `If-None-Match`.
   Прозрачный 1×1 клиент детектит через `PortraitImage.onMissing` и показывает «No portrait» + Assign portrait.

### Portrait Manager

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-manager/list` | Флаги `hasImage/hasVector/inTsSource/inCheckpoint` + `addedAt`/`imageMtimeMs`; `staticPortrait` из IHDR; планирует бэкапилл |
| `POST` | `/portrait-manager/add` | `{ metadata, imageBase64, originalImageBase64? }` — см. инварианты Add |
| `POST` | `/portrait-manager/update` | `{ originalName, metadata, imageBase64?, originalImageBase64?, rename? }` |
| `POST` | `/portrait-manager/delete` | `{ originalName }` |
| `POST` | `/portrait-manager/auto-frame` | `{ imageBase64 }` → offsets + `blinkSource`/`mouthSource`; только 128×112 |
| `POST` | `/portrait-manager/fill-json` | `{ imageBase64, originalName? }` → метаданные + `offsetsSource` |
| `POST` | `/portrait-manager/backfill-metadata` | Ручной добор полей (v4) + гигиена `hairstyle` |
| `GET` | `/portrait-manager/image?name=X` | Сырой PNG, `no-store`; `&crop=1` — кадр 96×80 только для атласа |
| `POST` | `/portrait-manager/pick-file` | OS-диалог → `{ canceled, filePath, fileName, base64 }`; `?probe=1` |
| `POST` | `/portrait-manager/assign` | `{ directory, gameNid, unitNid, portraitName }` |
| `POST` | `/portrait-manager/generate` | `{ gameNid, unitNid, reroll? }` → генератор прокси → `{ imageBase64, width, height, generator }` |
| `GET` | `/portrait-manager/generate-result?gameNid&unitNid` | `{ status, imageBase64?, width?, height?, error?, stale?, generator? }` |

🆕 **`originalImageBase64`** (add/update, опционально): нетронутый pre-atlas исходник генерации.
Пишется в `originals/<name>.source.png` только когда сохраняемый артефакт — атлас 128×112; если поле пусто,
сервер берёт сырой PNG из кэша `data/generated-portraits` (сравнение имён нормализовано к стему кэша).
Исходник размером 128×112 отбрасывается. Успех add/update добавляет warning
«Pre-atlas source kept untouched in assets/portraits/originals/<name>.source.png …».
🆕 **Идемпотентный add:** если под именем уже лежит байт-в-байт тот же подготовленный PNG →
`200 { success:true, unchanged:true, portrait:<existing>, warnings:[…] }` без создания записи и без 409.
**Сборка атласа — БЕЗ эндпоинта** (офлайн в браузере, `client/.../atlas/`). После генерации атлас собирается
**автоматически**, а результат **автоматически сохраняется и назначается** (update своего портрета либо add) —
см. Конвейер 6/6.1.

### 🆕 GET /game-chapter-story — сценарий главы для чтения

**`server/routes/get-chapter-story.ts`**. Отдаёт текст главы **ровно в том виде, в котором его исполнит движок**:
читает живой `game_data/events.json` проекта (в БД `_source` остаётся английским каноном, поэтому БД для
чтения не годится) и `levels.json` ради заголовков.

```text
1. Валидация directory: обязателен *.ltproj, без "..", "/", "\" (anti-traversal, как /game-roster)
2. events.json → для каждого события: name/trigger/condition + _source (перевод) и _source_original (EN)
   ⚠️ в сохранённом events.json `commands` пуст — весь текст лежит в _source, парсим строки скрипта
3. Разбор строк: speak (спикер + текст, tolerate speak-стиль первым аргументом), narrate/narration,
   textbox/message/alert/banner/title_card/center_text, choice (displayText + опции через запятую)
   Служебные команды (move_unit, give_item, win_game, …) в читаемый текст НЕ попадают — доступны в raw
4. Чистка диалоговой разметки: |, {br}, {sub_break}, <br> → перенос; {w}/{wait}/{clear} снимаются;
   {semicolon}/{lt}/{gt}/{lcb}/{rcb} разэскейпиваются; стилевые теги <red>… убираются
5. Перевод: main = _source, original = _source_original, сопоставление ПО ИНДЕКСУ и по kind;
   content-aware обмен, если в main латиница, а в original кириллица (инверсия полей самолечится);
   при несовпадении длин оригинал не подставляется
6. Группировка: level_nid → глава; события без level_nid → globalScenes (death quotes), дедуп по имени;
   события `stub` и уровни без текстовых строк пропускаются; уровни-сироты не теряются
```

Ответ (`Cache-Control: no-store`, `Content-Type: application/json; charset=utf-8`):

```typescript
{
  success: true,
  directory: "_x.ltproj",
  eventCount: number,
  chapters: [{
    levelNid: string, number: number | null, title: string,
    scenes: [{
      name: string, trigger: string, condition: string,
      lines: [{ kind: "speak" | "narrate" | "text" | "choice",
                speaker?: string, text: string, textOriginal?: string,
                options?: string[], optionsOriginal?: string[],
                raw: string, rawOriginal?: string }],
      source: string[], sourceOriginal: string[]      // для «Raw event script»
    }]
  }],
  globalScenes: StoryScene[]                          // death quotes / глобальные события
}
```

Ошибки: `400` невалидный `directory`, `500` прочее (`{ success:false, error }`). Отсутствие/битый
`events.json` не фатально — пустые `chapters`. Проза главы (`intro/battle/outro`) приходит с `GET /games/:nid`
в `chapters[].idea`, этот эндпоинт её не дублирует.
**Роут зарегистрирован в `routes/index.ts`** через **статический импорт** `handleGetChapterStory` —
обязательное требование для горячих роутов (фикс паники `RefCell already borrowed` в Deno 2.9.8 при
параллельных динамических импортах с пересекающимися графами).

### Portrait Live Refresh и Progress

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-library-version` | Max mtime PNG; `{ version, since, count, dirs, changed[] }` |
| `GET` | `/generation-progress?gameNid=X` | `{ progress: { step, message, error? } }`; `step:-1`+`error:true` = провал |
| `GET` | `/game-creation-progress?gameNid=X` | То же для создания игры (шаги 0–7) |## 🧠 AI Pipeline: создание игры (Вариант B)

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
генераторы получают `universe` параметром либо резолвят детектом.## 💾 Уровни кэша главы и восстановление после ошибок

Пайплайн защищён **тремя независимыми уровнями** кэширования.

### Уровень 1: Per-call LLM-кэш (`llm-call-cache.ts`)

Кэширует **каждый** LLM-вызов `generateStructuredData` сразу после успеха: падение одного батча не теряет работу
соседних веток, повторный запуск проматывает уже посчитанное.

```text
server/data/llm-cache/<gameNid>/<chapterNumber>-<promptHash>/
├── genChapterIdea-<sha256>.json / choosePortraitsBatch / createUnitDatas / chooseMapAndMusic
├── batchGenerateNarrativeEvents / genAppearanceDossier / genRaceDossier / pickCharacterExpression
interface LlmCacheContext { gameNid; chapterNumber; promptKey }  // promptKey включает линейность главы
```

| Функция | Назначение |
|---------|------------|
| `runWithLlmCacheContext(ctx, fn)` | `AsyncLocalStorage`: все вложенные LLM-вызовы кэшируются автоматически |
| `resolveLlmCacheFile({ fnName, model, temperature, systemMessage, prompt })` | Путь (SHA-256 параметров); `null` вне контекста |
| `readCachedValue` / `writeCachedValue` | Атомарно (tmp + rename), не бросают исключений |
| `countCachedCalls(ctx)` | Сколько закэшировано — для UI при resume |
| `clearLlmCacheNamespace(ctx)` | Удаление неймспейса после успешной записи главы |
| `pruneOldNamespaces()` | Чистка неймспейсов старше 7 дней на старте генерации |

Интеграция с `generate-structured-data.ts`:

```text
1. In-flight dedup: идентичный параллельный вызов присоединяется к летящему промису (без второго HTTP)
2. resolveLlmCacheFile() → null (вне контекста главы) → обычный LLM-вызов
3. readCachedValue → ok и parseWithNullSalvage прошёл → return cached (skip LLM)
4. 3 попытки; ретрай на ошибке Zod/JSON несёт fix-ноту; отдельные ретраи на quota/429
5. parseWithNullSalvage: строгий parse → вырезание null-ключей → повторный parse той же схемой
6. Успех → writeCachedValue СРАЗУ, до возврата
7. Падение соседней ветки в Promise.allSettled не удаляет уже записанное
```

**Исключения из «идентичный вызов = кэш»:**

- `genAppearanceDossier` кладёт в промпт случайный **`ROLL SEED`** → ключ каждый раз новый, прошлый ролл
  физически не может вернуться из кэша. Несколько таких вызовов в прокси — **не дубли**, а разные персонажи/роллы.
- `pickCharacterExpression` nonce **не** кладёт → повторный Re-pick для того же персонажа с тем же характером
  идентичен (кэш / dedup) и вернёт тот же блок: операция повторяемая, а не рулетка.
- `genRaceDossier` дедупится нормально и защищён дисковым каноном `data/race-dossiers/<gameNid>.json`
    + in-flight dedup в `ensureRaceDossier`: **один вызов на (игра, раса, вселенная, ревизия)**. Запись несёт
      `universe` + `canonRev`; legacy/чужая вселенная/старая ревизия не отдаётся `getCachedRaceEntry`.
      Ключ in-flight включает вселенную.

### Уровень 2: Pending-кэш готовой главы

```text
server/data/pending-chapters/<gameNid>.json      (не-word символы в nid → "_")
interface PendingChapter { gameNid, chapterNumber, chapterPrompt (trim), result: GenChapterResult, savedAt }
```

Кэширует **полный** результат `genChapter()`: падение после генерации (на переводе или записи) не требует новой
генерации. Досье генерируется **до** `savePendingChapter`, поэтому при resume они уже в кэше. Падение **между**
роллом и сохранением pending → персонажи получат новые облики (внешность не канон), а канон расы переживает
повтор в дисковом кэше.

### Уровень 3: Approved-draft-store

```text
server/data/approved-drafts/<project>-<chapter>.json
interface ApprovedDraft { projectName, chapterNumber, idea: ChapterIdea,
                          draftTextOriginal, draftText, narrativeOverview?, savedAt }
TTL = 24 часа. Blueprint не менялся → gen-chapter использует idea как есть.
```

### Логика `create-next-chapter.ts`

1. `countCachedCalls > 0` → прогресс сразу: `"Resuming — N AI step(s) already completed"`.
2. `loadPendingChapter`: совпали `chapterNumber` **и** `promptKey` → LLM-генерация пропускается, шаг сразу `16`.
3. Иначе `runWithLlmCacheContext(ctx, () => genChapter(...))`.
4. `attachAppearanceDossiers` — параллельно, нефатально; канон расы один на (раса, вселенная, ревизия);
   выражение под характер каждого персонажа.
5. Результат пишется на диск **после** досье, **до** перевода и записи в движок.
6. Перевод событий (`translateStrings` + `applyTranslationsToEvents`) и лора (`translateCharacterLore`).
7. Запись (`writeChapter` / `writeStubChapter`) → `mergeCharacters` (дедуп по nid).
8. `insertGame` + `clearPendingChapter` + `clearLlmCacheNamespace` + `clearApprovedDraft` — **только при успехе**.
9. При ошибке все три кэша сохраняются, в прогресс `{ step: -1, message: "Error: …", error: true }`.

### Клиент и `Promise.allSettled`

`ChapterGenerationModal` при ошибке показывает текст и **Try Again**: «Every completed AI step is saved to disk.
«Try Again» reuses them and only re-runs what failed or never finished — nothing starts over from scratch».
`handleRetryGeneration` всегда бьёт в `/generate-next-chapter` с тем же blueprint.

`regenerate-current-chapter.ts` перед перезапуском: `removeLastLevel` → `removeEventsByLevelNid` → `chapters.pop()`

+ чистка orphan-персонажей из characters/usedPortraits/deadCharacters → `insertGame` → `removeStubLevel` /
  `removeStubEvent` / `deleteSuspendSave` → сброс прогресса. Ошибки через `toFriendlyError`.

В batch-фазе используется `Promise.allSettled`: падение одной ветки не обрывает ожидание, соседние завершаются
и успевают записаться в кэш → при следующем запуске перегенерируется только упавшее.

---

## 🛡️ Надёжность structured-output

Единая точка `generateStructuredData` защищена от трёх типовых выходок LLM и от дублей запросов;
типы и сигнатуры потребителей не менялись.

**1. `null` в опциональных полях.** Модель ставит `"note": null` вместо отсутствия ключа; Zod `.optional()`
не принимает null → строгий parse падал на всех 3 попытках. Фикс `parseWithNullSalvage` + `stripNullFieldsDeep`:
строгий parse → при провале вырезаются null-значения **ключей объектов** → повторный parse **той же** схемой;
обязательные nullable-поля (`UnitData.variant: string | null`) после вырезания не проходят → возвращается
исходная strict-ошибка (данные не портятся); **элементы массивов не трогаются** (длины/порядок критичны для
сопоставления переводов по индексу); применяется и к свежим ответам, и к значениям из кэша.

**2. Опущенный обязательный массив.** Нет рекрутов → модель опускает `recruitableUnits` →
`expected array, received undefined` × 3. Фикс в `gen-boss-and-player-and-recruitable-unit-coords.ts`:
`recruitableUnitRegions` / `recruitableUnits` → `.default([])`; промпт требует всегда включать ключ (`[]` если пусто);
фоллбэк региона `length > 0 ? [index % length] : (playerRegions[0] ?? bossRegion)`; неизвестный nid — skip + warn
вместо throw; дедуп nid; guard «нет валидного тайла боссу» — понятная ошибка.

**3. Слепые ретраи = дубли запросов.** «Несколько запросов одного типа» в прокси — это 3 одинаковых ретрая
при провале парсинга (temperature 1 → та же ошибка). Три слоя фикса:

- **коррекционный ретрай (`validationHint`)**: текст ошибки Zod/JSON (≤2000 симв.) уезжает в следующий attempt
  как fix-нота («PREVIOUS RESPONSE FAILED VALIDATION — FIX EXACTLY THESE PROBLEMS… Return the FULL corrected
  JSON… use [] for empty required arrays»); ключ кэша считается от исходного промпта;
- **in-flight dedup (`inFlightCalls`)**: Map по SHA-256 `(fnName, model, temperature, fullSystemMessage, prompt)`,
  запись живёт до settle; последовательные повторы гасит дисковый кэш;
- **правила RESPONSE FORMAT**: опциональные поля без значения — опускать, не занулять; обязательные ключи
  не опускать, пустой обязательный массив = `[]`.

В норме — **1 запрос на тип**. Исключения по nonce — см. «Уровень 1».

---

## 📊 Прогресс генерации: маппинг и heartbeat

`create-next-chapter.ts` держит `Map<gameNid, { step, message, error? }>`; индексы совпадают с
`chapterGenerationSteps + generationPhaseSteps` в `chapter-generator-loader.tsx` (**0–16**).

```typescript
GEN_STEP_TO_UI = { 0:4, 1:5, 2:6, 3:11, 4:14, 5:16, 6:16 }   // genChapter reportProgress(0..6) → UI-этап
GEN_HEARTBEAT = {                                            // долгие фазы двигают этапы, чтобы UI жил
  2: { start: 6,  end: 10, everyMs: 25000 },
  3: { start: 11, end: 13, everyMs: 10000 },
  4: { start: 14, end: 15, everyMs: 10000 },
}
```

- Шаг 16 — `"Generating appearance dossiers"` (после `genChapter`, до `savePendingChapter`).
- Шаг 2 при `countCachedCalls > 0` — `"Resuming — N AI step(s) already completed"`.
- Создание игры: `GAME_CREATION_STEPS` **0–7** (дублируется в лоадере, должно совпадать).

| Хук / место | Интервал | Лимит |
|-------------|----------|-------|
| `useGenerationProgress` / `useGameCreationProgress` | 1 s | — |
| `useGameDetail`: polling создания игры | 3 s | 200 попыток (~10 мин) |
| `useGameDetail`: polling генерации главы | 3 s | 400 попыток (~20 мин) |

`useGameDetail` сам опрашивает `/generation-progress` и останавливается сразу при `error === true || step === -1`;
модалка при ошибке не закрывается. Индекс в лоадере клампится в `[0, steps.length-1]`.
После успешного Translate — refetch игры (перевод лора виден без перезагрузки).

---
## 🗄️ База данных (SQLite)

**Файл:** `server/db/games.ts` — одна запись на игру, вложенные сущности лежат JSON-блобами.

- **`nid` / `directory`** из `originalTitle` через `sluggify()`; `title` — на языке пользователя.
- **`narrativeOverview`** (TEXT-колонка) — источник правды для `genWorldSummary` / `genInitialGameIdea`
  и **постоянный blueprint кампании** для `genChapterIdea` (нарезка на этапы). Блок «Story Overview» (спойлер).
- **`worldSummary.universe`** — канон сеттинга, **перезаписывается сервером** поверх ответа LLM. Живёт внутри
  JSON-блоба → **новой колонки и миграции нет**; старые игры получают lazy-бэкфилл (без LLM).
- **Checkpoint'ы фазы 1** пишутся сразу после каждого шага — основа Resume.
- **`chapters[].level.units`** — все юниты, включая дженериков; ростер Generic Forces строится прямо из БД.
- **`chapters[].enemyFaction`** — nid/name/desc/icon_nid; **`chapters[].idea`** — полная `ChapterIdea`.
- **`characters[]` — снапшот на момент генерации:** `unitData` / `portraitMetadata` могут расходиться с живым
  `units.json`. Отображение лечится гидратацией через `/game-roster`; сама БД гидратацией не перезаписывается.
- **Канон персонажа — только `characterIdea`.** `appearanceDossier` — снапшот последнего ролла; при
  `force`/`reroll` отбрасывается целиком. Исключения: `race` (sticky) и `raceTraits` (копия канона расы).
- **`portraitPrompt` — не источник правды:** пересобирается `normalizeGameDossiers` при каждом чтении игры.
- **`/portrait-manager/assign` обновляет БД сам**; после rename `usedPortraits` / `portraitMetadata` освежаются
  ближайшим assign. **Бэкапилл (v4)** добирает `species` / `facialExpression` / `skinColor` из досье и
  `hairstyle` из стилевой части `dossier.hair`, `insertGame` только при изменениях.
- **`deadCharacters`** сервер пишет как `{name, role}`; клиент резолвит tolerant
  (`characterNid || name || firstName`). `introducedInChapter` пишет `mergeCharacters`.

### Хранилище портрет-фит процентов

**Файл:** `server/data/portrait-matches/<gameNid>.json` (вне графа модулей, атомарная запись, синхронное чтение).
Один процент на (персонаж, портрет). Запись протухает по `inputHash` (лор + досье + метаданные портрета) —
после смены облика или портрета следующий скоринг пересчитывает её. Не входит в SQLite и не в граф модулей
(по образцу `race-dossiers/` и `portrait-library.json`).

### 🆕 Файловые артефакты портретного конвейера (вне БД)

| Путь | Что | Кто пишет / читает |
|------|-----|--------------------|
| `server/data/generated-portraits/<game>__<unit>.{png,json}` | сырой кадр генерации + метаданные кэша (`version, width, height, promptHash, generator, savedAt, consumed`) | пишет `portrait-manager-generate`; читают `generate-result`, `portrait-manager` (fallback источника) |
| `server/assets/portraits/originals/<name>.png` | нетронутый аплоад **статика** | `saveOriginalPortrait`; читают re-bake и repair |
| `server/assets/portraits/originals/<name>.source.png` | 🆕 нетронутый pre-atlas **исходник генерации** | `portrait-manager` add/update (явный `originalImageBase64` или кэш); не трогается CLI/repair/saveOriginalPortrait |
| `*.ltproj/resources/portraits/portraits.json` | offsets назначенных портретов | `portrait-manager-assign`; 🆕 осиротевшие строки чистятся вручную/скриптом (см. «🎮 Incomplete Games» → чистка) |

---

## 📊 Ключевые типы (TypeScript)

Серверные схемы и константы — источник правды. Клиентские зеркала (`Game`, `Chapter`, `CharacterIdea`,
`ClassInfo`, `GameRoster`, `PortraitEntry`, `FormState`, `DossierEditorApi`, `AutoFrameResponse`,
`FillJsonResponse` и `PortraitMatch*`) живут в `client/src/types/game.ts` и
`client/src/routes/portrait-manager/types.ts` — здесь не дублируются.

​```typescript
// ── портрет-фит: запись процента соответствия
interface PortraitMatchRecord {
unitNid: string;
portraitNid: string;
score: number; // 0..100
reasons: string[];
verdict?: string;
source: "llm" | "heuristic";
scoredAt: string;
inputHash: string;
}
// Кандидат авто-подбора (не сохраняется, возвращается клиенту)
interface ScoredPortraitCandidate {
portrait: PortraitMetadata;
score: number;
reasons: string[];
verdict?: string;
source: "llm" | "heuristic";
prefilterScore: number;
usedByOther: boolean;
isCurrent: boolean;
}
// ── types/portraits/portrait-metadata.ts
interface PortraitMetadata {
originalName: string;
gender: "male" | "female";
age: "child" | "young adult" | "mature adult" | "elderly";
species?: string; skinColor?: string; // отсутствие species читатели трактуют как "human"
hairColor: string;
hairstyle?: string; // стрижка ОТДЕЛЬНО от цвета (2–6 слов; "bald"/"covered")
eyeColor: string; vibe: string; clothing: string;
headgear?: string; facialHair?: string; accessories?: string; distinctiveFeatures?: string;
facialExpression?: string; // что делает лицо (2–6 слов); в эмбеддинг только при наличии
blinkingOffset: [number, number]; smilingOffset: [number, number];
staticPortrait?: boolean; // выводится сервером из размера PNG (≠128×112)
}
// Save & assign сгенерированного портрета: eyeColor="dark", headgear=dossier.accessories,
// hairColor/hairstyle = splitHairDescription(dossier.hair) (цвет + стрижка отдельно).

// ── 🆕 game-detail-page/types.ts: состояние финальной стадии портретов
type LoadingAction =
| "play" | "generate" | "regenerate" | "delete" | "editor"
| "repair" | "translate" | "test"
| "portraits"   // финальная стадия создания главы: пакетный проход портретов в браузере
| null; // штатное «ничего не выполняется»; useState<LoadingAction>(null) легален

interface PortraitPrepState {
threshold: number; // порог % из галки
prologue: boolean; // глава была прологом (игра уже запущена)
total: number; done: number;
current?: string; // имя персонажа в работе
stage: PortraitStage; // score | generate | atlas | save | rescore | done | error
message: string;
results: PortraitPipelineResult[];
finished: boolean; cancelled: boolean;
skipped: number; // персонажей с фитом ≥ порога
}

// ── 🆕 lib/portrait-auto-pipeline.ts: результат одного персонажа
interface PortraitPipelineResult {
unitNid: string; name: string; ok: boolean;
portraitNid?: string;
replaced?: boolean; // true = update своего портрета, false = новая запись (add)
atlasBuilt: boolean;
blinkOffset?: [number, number]; smileOffset?: [number, number];
score?: number | null; previousScore?: number | null;
reason?: string; error?: string; notes: string[];
}
// ── типы досье, выражений, канона расы, персонажа, главы, событий — как в текущей версии части;
// дополнены только полями выше.
​```## 🎮 Incomplete Games System

**Игра incomplete, если `chapters.length === 0`.**
| Тип | Условие | Цвет | Отображение |
|-----|---------|------|-------------|
| **Interrupted** | `!worldSummary \|\| !initialGameIdea` | 🟡 | «Incomplete — creation was interrupted» + **Resume
Creation** |
| **Awaiting first chapter** | `!!worldSummary && !!initialGameIdea` | 🔵 | «Ready — generate first chapter to play» + *
*Generate Prologue** |
`games-grid.tsx` — подпись под карточкой; `GameDetailActions.tsx` — AlertCircle (amber) / Sparkles (blue);
`WorldLorePanel.tsx` — подсказка «resume creation to continue» либо бейдж **Pre-prologue**;
LT Maker открывает проект без глав, Test-экшены выключены.
**Polling создания** считает создание завершённым при любом из: `chapters.length > 0` или
`initialGameIdea && worldSummary && chapters.length === 0`. Затем `navigate(/games/:nid, { replace: true })`

+ `window.location.reload()`.

---

## 👥 Characters Panel Grouping

| Секция | Цвет | Критерий |
|--------|------|----------|
| ⭐ Protagonist | жёлтый | `unitData.nid === level.party` последней главы |
| 🟦 Main Party | синий | `firstSeenAs === "ally"` |
| 🟩 Allies & NPCs | зелёный | `"allied NPC"` / `"non-playable character"` |
| 🟥 Enemies & Bosses | красный | `"boss"` / `"enemy non-boss"` |
| 💀 Fallen | серый | есть в `deadCharacters` (tolerant) |
| 🟧 Generic Forces | оранжевый | дженерики, группа `klass\|faction\|team`, ×N + Lv. X–Y |
| ⬜ Other Units | slate | именованные юниты уровней, которых нет в `game.characters` |

**5-level fallback протагониста:** `level.party` → первый `ally` в `chapters[0].newCharacters` → первый `ally`
среди всех → первый из `initialGameIdea.characterIdeas` → первый персонаж списка.
Персонажи дедуплицируются по nid и гидратируются из `/game-roster`; `Wall*` / `Snag*` в ростер не попадают;
gender-фильтр только для персонажей. 🆕 Фильтр по главе, кнопки «Score portraits» / «Re-score» и бейджи %
описаны в «🪖 Ростер всех юнитов». Панель и каждая секция — сворачиваемые спойлеры; по умолчанию раскрыты.
---

## 🌐 Slug / NID: не-ASCII названия

`sluggify()` выбрасывает не-ASCII, поэтому клиент передаёт **два названия**: `title` (UI, любой язык) и
`originalTitle` (английский, для slug/NID/пути).

```typescript
// game-engine-io/initialize-project.ts
const projectSlug = sluggify(originalTitle || title);
const newProjectNameEndingInDotLtProj = `_${projectSlug}.ltproj`;
```

---

## 🚀 Запуск проекта

```powershell
# Терминал 1 — Backend (Deno 2.9.8 LTS)
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno task server
# = deno run --allow-all --watch --watch-exclude=portrait-processing/all-portrait-options.ts server.ts
# прогрев пикера идёт ПОСЛЕ serve() (server.ts), а не на импорте routes/index.ts
# Терминал 2 — Frontend (Vite, HMR)
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npm run dev # http://localhost:5173
# Терминал 3 — Mantella Proxy (chat + embeddings + images + vision)
cd P:\Users\Alexey\Desktop\mantella_deepseek
python main.py # Flask http://127.0.0.1:5000, генератор = qwen_studio в GUI
```

⚠️ Движок и редактор на Windows запускаются embedded-питоном `electron\python_embed\python.exe`, **не `.venv`**.
Ожидаемая последовательность консоли после старта (пикер здоров):

```text
Listening on http://localhost:8000/
[portrait-picker] spawning warm powershell picker…
[portrait-picker] warm powershell picker READY (1237 ms)
```

Для генерации портретов через Studio: в GUI прокси выбран генератор `qwen_studio`, авто-режим включён.
Опциональный жёсткий фикс на стороне сервера: `$env:PORTRAIT_IMAGE_GENERATOR = "qwen_studio"` перед
`deno task server` (иначе сервер уважает выбор в GUI прокси).

### Проверка типов (после правок портретного конвейера)

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno check routes/portrait-match.ts routes/portrait-manager-generate.ts routes/index.ts `
  ai/portrait-match.ts create-next-chapter.ts routes/generation-progress.ts `
  routes/get-portrait.ts routes/translate-locale.ts routes/portrait-manager.ts
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npx tsc --noEmit -p tsconfig.app.json
```

⚠️ Известная предсуществующая ошибка клиента (не регрессия правок): `auto-atlas.ts` — `Type '{}' is not
assignable to 'BlobPart'` ( `canvasToBlobPromise` лежит под `@ts-nocheck` и возвращает `Promise<{}>`;
лечится аннотацией `as Blob | null` на результате). Ошибка `useState<LoadingAction>(null)` устранена
включением `null` в union `LoadingAction` (см. «📊 Ключевые типы»).

### Прочие таски и CLI — без изменений относительно текущей версии части

(`portraits:export-ts`, `portraits:sync-projects`, `portraits:backfill-metadata`,
`optimize-portrait-png.ts`, `repair-portrait-refs.ts`, `auto-frame-portrait.ts`).
---

## 🧹 Чистка артефактов портретного конвейера (runbook)

### Сироты в проекте (`*.ltproj/resources/portraits`)

После удалений/замен в библиотеке в проекте остаются PNG и строки `portraits.json`, на которые никто не
ссылается. Удалять вслепую **нельзя**: портрет может быть назван прямо в командах событий. Проверка:

```text
ссылка = имя встречается в game_data/*.json (кроме portraits.json) с границами имени
(?<![A-Za-z0-9_])<name>(?![A-Za-z0-9_])   ← чтобы "Snag_ai" не матчился внутри "Snag_ai2"
```

- `units.json` / события не ссылаются → PNG переносится в бэкап-папку, строка `portraits.json` удаляется;
  `portraits.json` перед правкой копируется в `portraits.json.bak-<stamp>`.
- `Man1..3 / OldMan1 / Woman1..2` в проекте — **не сироты по смыслу**: это портреты жителей для
  villager-диалогов; отсутствие ссылки в текущих events ничего не доказывает. Не удалять.

### Дубли оригиналов в `originals/`

Исторически у атласов могли лежать пары `<name>.png` + `<name>.source.png` с одинаковыми байтами
(legacy-оригинал статика + добитый из кэша исходник). Дедуп: при совпадении MD5 и размере библиотеки
128×112 legacy `<name>.png` переносится в бэкап (атласу достаточно `.source.png`); для статиков наоборот
оставляется `<name>.png`, а `.source.png` убирается.

### Ремонт `portraits.json` после сбойного скрипта

Если файл оказался вложенным массивом (`[[…]]`) или строки не удалились: источник правды — ближайший
`portraits.json.bak-<stamp>` (снимается до каждой правки). Чтение/запись в PowerShell 5.1 — см. грабли ниже.

### 🆕 PowerShell-грабли JSON (добавлено к списку из «🛠️ Шрифтовая тулза»)

- **`ConvertFrom-Json` в PS 5.1 не разворачивает массив в пайплайне**: он отдаёт его ОДНИМ объектом.
  `@($raw | ConvertFrom-Json)` даёт массив из одного элемента — самого массива; `$rows.Count` = 1, фильтры по
  `$_.nid` работают по всему списку разом, а `ConvertTo-Json` пишет `[[…]]`.
  **Правило:** сначала присвоить (`$p = $raw | ConvertFrom-Json`), затем разворачивать
  (`while ($p -is [array] -and $p.Count -eq 1 -and $p[0] -is [array]) { $p = $p[0] }`), и только потом `@($p)`.
- **`ConvertTo-Json`**: `-InputObject` (не пайплайн) держит массив массивом; обязательный `-Depth 10`
  (иначе offset-массивы обрежутся); пустой список писать литералом `[]` (`@() | ConvertTo-Json` = `$null`).
- Запись файлов — `[System.IO.File]::WriteAllText($p, $json, (New-Object Text.UTF8Encoding($false)))`
  (UTF-8 без BOM); чтение — `ReadAllText`.

---

## 🔧 Перекомпоновка уже записанных битов (`ai/events/reapply-battle-beats.ts`)

Детерминированный CLI, который чинит **уже записанный** `events.json` проекта без регенерации главы.
Портреты, ростер, переводы и тексты реплик не трогаются. Снимается бэкап `events.json.bak-<stamp>`.

### Запуск

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno check ai/events/item-transfer-commands.ts ai/events/assemble-battle-beat-events.ts ai/events/reapply-battle-beats.ts
deno run --allow-all ai/events/reapply-battle-beats.ts --game=<gameNid> --dry-run
deno run --allow-all ai/events/reapply-battle-beats.ts --game=<gameNid> [--chapter=N] [--prune-stale]
```

### Что делает (4 независимых операции, все идемпотентны)

**1. Время / приоритеты.** Финальные биты (`after_combat`) переезжают с `combat_end + True + priority 20`
на `level_end + True + priority 10, 11, 12…` (строго ДО outro с priority 20), внутрибоевые получают явные
приоритеты по индексу в группе триггеров. Это лечит «финал главы играет в конце первого же боя».
**2. Порядок в файле.** Биты с одинаковым триггером сортируются по порядку в массиве `battleBeats` идеи —
панель Chapter Story и порядок исполнения движка (через `priority`) совпадают.
**3. Семантика take (конфискация).** `give_item;<жертва\|грабитель>;<nid>` заменяется на **`move_item;
<кто теряет>;<кто забирает>;<nid>`** — атомарно, без дубля и без баннеров. Держатель предмета берётся
из предыдущих выдач (`loot_helmet` выдавал `Secret_Book` Снагу → Снаг держатель), а не из трактовки
`itemOwner` схемы. Порядок аргументов `remove_item` читается из движка (`keywords`/`keyword_types`
класса команды); нераспознанная сигнатура → `remove` пропускается с warning.
**4. Интро.** Снимается лишняя выдача того же предмета, если бит на 1-м ходу уже выдаёт оружие юниту
из `weaponlessStart`. Дубли death-событий (одинаковые `trigger + condition`) схлопываются до одного.

### Диагностика сигнатур в старте CLI

```text
engine command signatures:
give_item: keywords=[GlobalUnitOrConvoy, Item] optional=[Party] types=[] flags=[no_banner, no_choice, droppable]
remove_item: keywords=[GlobalUnitOrConvoy, Item] optional=[Party] types=[] flags=[no_banner] → order=unit-item
move_item: keywords=[Giver, Receiver] optional=[Item] types=[GlobalUnitOrConvoy, GlobalUnitOrConvoy, Item] flags=[] → take=move_item
```

Если `remove_item` показывает `order=unknown` — парсер не распознал сигнатуру, и скрипт откажется писать
`remove_item` (оставит только `give_item` забирающему), чтобы не сломать событие. В этом случае проверить
`app/events/event_commands.py` в форке: класс `RemoveItem` должен иметь `keywords = ["GlobalUnitOrConvoy", "Item"]`
(без подчёркивания) — именно так, как в текущей версии форка.

### Пример отчёта

```text
1 item transfer(s) fixed:
Beat_krivach_confiscation: give_item;Krivach;Secret_Book → move_item;Snag;Krivach;Secret_Book
1 intro grant(s) removed:
Spore Birth: снята лишняя give_item;Snag;Iron_Axe — Snag стартует без оружия, предмет выдаётся битом на 1-м ходу
3 duplicate event(s) removed:
DeathSnag, DeathKrivach, DeathBurzok — удалены ранние копии, оставлены свежие
```

### Ограничения

- `--prune-stale` удаляет death-события с `unit.nid == '<name>'`, когда такого юнита нет в `units.json`.
  Без флага — только отчёт. `DeathVexx` (босс называется `Sergeant Vexx`, а не `Vexx`) помечается.
- `.source.png` repair-скрипт не подставляет как портрет — это исходник атласа, не игровой кадр.

---

## 📝 Логи

**Backend:** `server/_logs/ltproj/0.log` (pretty-print JSON), контекст —
`setCurrentLogger({ projectName, chapterNumber })`.

```powershell
python C:\fe-infinity-lt-clone\read-logs.py "portrait,fallback,embedding,error" 30
```

**Фильтры:** `portrait`, `fallback`, `embedding`, `error`, `similarity`, `chapter`, `translate`, `klass`,
`approved-draft`, `reconcile`, `battle-beats`, `cast-allegiance`, `concept-coverage`, `appearance-dossier`,
`race-dossier`, `portrait-generate`, `universe`, `fill-json`, `backfill`, `vision`, `portrait-fit`.
Опорные сообщения (что искать при разборе):

```text
кэш / resume:      Resuming from saved generated chapter — skipping LLM generation
                   [generateStructuredData: <fn>] Resumed from cache — skipping LLM call
драфт / верность:  Using approved chapter draft — skipping second LLM draft
классы / портреты: [resolve-klass] Unknown class "X" for <unit> -> fallback "Y" (role=…)
                   [get-portrait] ✓ Serving: <name>.png (from <project>) / 🖼️ Static portrait — served as-is
внешность:         [appearance-dossier] rolled a new look for <name> (seed=…, race=…, universe=…)
                   [portrait-generate] <unit>: generator=qwen_studio [gui-probe], prompt N chars
                   [portrait-generate] <unit>: WxH (aspect …, want 1.333), N KB, generator=qwen_studio (…) — cached
портрет-фит:       Portrait fit scoring finished { gameNid, scope, scored, skipped, llm, average, force }
                   Portrait fit candidates scored { unitNid, count, best, bestScore }
🆕 originals:      [portrait-manager] <name>: pre-atlas source saved (1182×886, N KB, explicit|generation cache)
🆕 идемпотентность:[portrait-manager] add "<name>": identical PNG already in the library — reused, no duplicate
🆕 self-heal:      [portrait-generate] <unit>: cache marked consumed — «<name>.png» already in the library (self-heal)
🆕 consumed warn:  [portrait-generate] consumed mark matched no cache for «<name>» (looked for: …) — library-mtime guard will cover it
авто-генерация:    пайплайн виден в консоли клиента (этапы в левой колонке карточки / в PortraitPrepPanel)
библиотека:        [portrait-library] overlay applied / auto-exported all-portrait-options.ts
пикер:             [portrait-picker] warm powershell picker READY (N ms) / powershell stopped (server reset)
```

⚠️ Несколько вызовов `genAppearanceDossier` в прокси — **не дубли**: у каждого свой `ROLL SEED`.
`genRaceDossier` и `pickCharacterExpression` дедупятся нормально.
Прокси (консоль mantella_deepseek): `image_gen: картинка готова за Nс` / `скачано N байт`; для генерации
портретов ожидается вход в Studio (`create.qwen.com`), а не в чат. **Если картинка уходит в чат вместо
Studio — прокси резолвит генератор по `model`; сервер больше `model` не шлёт (см. Конвейер 6).**
Портрет-фит и офлайн-сборка атласа серверных логов почти не пишут (фит — один `logger.info` на скоринг,
атлас — в `AutoAtlasResult.notes` и плашке досье); пакетный проход главы логируется только клиентом.
---

## ⚙️ Конфигурация embedding

```typescript
// vector-db/create-embedding.ts
const localClient = new OpenAI({
  baseURL: Deno.env.get("EMBEDDING_BASE_URL") ?? "http://127.0.0.1:5000/v1",
  apiKey:  Deno.env.get("EMBEDDING_API_KEY")  ?? "dummy-key-for-local-proxy",
});
```

Embedding детерминированный (SHA-256 на прокси), поэтому вектор пересчитывается только при реальном изменении
текста; `species="human"` строку не добавляет → векторы людей не инвалидируются.
`build-portrait-embedding-text` дописывает `Hairstyle: …` отдельной строкой в самом конце и только при
наличии поля → текст меняется лишь у записей, которым реально проставили стрижку.
---

## 📦 Размеры seed-data

| Файл | Размер | | Файл | Размер |
|------|--------|-|------|--------|
| `items.json` | 36 KB | | `portraits-female.json` | 7.6 MB |
| `maps.json` | 4.8 MB | | `portraits-male.json` | 11.7 MB |
| `music.json` | 6.2 MB | | `scene-backgrounds.json` | 18.6 MB |

**Итого:** ~49 MB.## 📌 Сводка возможностей системы

**Игра и главы:** двухфазное создание с Resume по checkpoint'ам; концепт пользователя — PRIMARY BLUEPRINT
кампании (этапы, `conceptBeats`, исполняемые `battleBeats`, политики экономики/оружия, условия победы,
нелетальный initiation trial); обязательный review + Re-draft; 5 валидаторов с ретраями; утверждённая
структура переиспользуется без второго драфта; канон франшизы (14 сеттингов + custom) при ванильных FE8-классах.
**Финальная стадия создания главы — пакетный проход портретов**: галка «Generate portraits for weak fits»
и порог % ставятся до запуска; после записи главы клиент скорит новых персонажей, генерирует лица ниже порога
(худшие первыми, ≤12 за проход), собирает атлас офлайн, сохраняет/назначает и пересчитывает % — всё в том же
модале, с прогрессом, сводкой и «Skip remaining».
**Верность battleBeats:** компилятор ставит финальным битам (`after_combat`) `trigger = level_end` с
приоритетами `10, 11, 12…` (строго ДО outro), внутрибоевым — явные приоритеты по группе триггеров.
`take`-передача (конфискация) использует **`move_item`** (атомарно, без дубля, без баннеров), а не пару
`remove_item + give_item`; порядок аргументов `remove_item` читается из движка. Держатель предмета
отслеживается по предыдущим выдачам — трактовка `itemOwner` больше не важна.
**Читалка Chapter Story:** панель на странице игры, два источника — проза главы из `chapter.idea`
(БД, intro/battle/outro) и живой сценарий диалогов из `events.json` проекта через `GET /game-chapter-story`
(перевод основным текстом, EN-канон под спойлером, raw-скрипт доступен).
**Персонажи:** ростер всех юнитов с гидратацией; фильтр по главе и массовый скоринг портретов;
досье = снапшот случайного ролла (14 полей) под каноном вселенной и жёсткими указаниями лора; раса sticky,
видовая анатомия — общий франшизный канон; выражение под характер из 8 залоченных блоков (+ точечный Re-pick);
детерминированный блочный промпт v20.3, пересобирается при чтении игры.
**Портреты:** менеджер с rename сквозь проекты и векторы, Fill JSON из картинки (vision, включая `hairstyle`),
бэкапилл полей (v4) с гигиеной `hairstyle`, нативный OS-пикер; статик bake 96×80 + оригинал; оффсеты по
фактической перекраске (`computeAtlasOffsets`, **ENGINE_V 246** / **MIRROR_RULES_V 4**): маска |dRGB|>6 →
окно 32×16 (максимум покрытия, тай-брейк по центроиду), фолбэк (24,24)/(24,40); раскладка — mini 32×32
только в (96,16), фон-углы (96,0)/(96,96).
**Офлайн-сборка атласа 128×112** (кнопка Build atlas и автогенерация):

- **FE-обработка по умолчанию (игровой атлас без фона):** flatten альфы + кейинг фона в точный COLORKEY #80A080 (
  +matting каймы, copyBackground во все кадры без мерцания), палитра ≤256 с исходника, protectKeyEdges (без «дыр в
  теле»), углы точным KEY, мини по закеенному base.
- **Opt-out `{crisp:false, keyBackground:false}`** для попиксельной сверки с эталонной страницей (sampled-фон углов,
  сохранённая альфа, мини по полному `f.base`).
- **Синхронизация живописцев (Раунды 225/225б/225в):** `findEyeAperture` мержит осколки белка по другую сторону зрачка в
  пару, `paintEyeWedge` принимает боковые осколки и покрывает их столбцами, бокс осколков едет в `extra193`-клип (иначе
  клип откатывал краску). Это закрыло баг «закрывается только один глаз» у повёрнутых лиц.
  Живое обновление без F5; лица дженериков — иконки классов; отдельная всегда доступная кнопка **Assign portrait** и
  детект отсутствующего портрета.
  **Автогенерация портрета**: генератор резолвится по выбору в прокси (не подменяется чатом), после генерации
  атлас собирается офлайн, портрет сохраняется и назначается автоматически, процент пересчитывается.
  **Без дублей и с исходником**: свой сгенерированный портрет (неймспейс `base / base_aiN`) заменяется через
  `update` — повторные генерации не плодят `_ai2/_ai3`; идемпотентный `add` переиспользует байт-в-байт тот же PNG
  (`unchanged:true`) вместо 409; кэш генерации помечается `consumed` с нормализованным сравнением имён и
  самолечится по mtime библиотеки; нетронутый pre-atlas исходник генерации хранится в
  `originals/<name>.source.png` и переживает CLI-проходы и repair.
  **Портрет-фит**: процент соответствия портрета описанию персонажа (0–100% + причины + вердикт) —
  детерминированный префильтр + батч-вызов `generateStructuredData`, fallback на эвристику, чанки по 10,
  хранение в `data/portrait-matches/`, авто-скоринг в генерации главы, в пакетном проходе и после назначения.
  **Локализация:** канон English + display-only копии (мир, идея, глава, лор, досье); перевод событий в `_source`;
  UI-строки движка с дисковым кэшем.
  **Надёжность:** три уровня кэша главы + дисковый канон расы; null-salvage, коррекционные ретраи, in-flight
  dedup, `Promise.allSettled`; прогресс с heartbeat и resume; статические импорты горячих роутов в
  `routes/index.ts` (фикс паники module map); repair CLI и `assertLevelIntegrity`.
  **Движок и десктоп:** кириллица через TTF-фоллбэк (cap ≤ 7), читаемое меню, flow-автопагинация диалогов,
  5 новых speak-стилей; ESC-меню: ESC не закрывает игру — в бою и заставках открывает меню с настройками
  и Quit Game (в заставках lite: Resume / Options / Quit Game), пункт Quit Game есть в главном меню
  (подтверждение Yes/No); **fullscreen-режим без растяжения** (letterbox + чёрные полосы через ручной
  целочисленный масштаб и offset; 3:2 кадр вписывается в 16:9 монитор без искажения пикселей);
  **колесо мыши = ровно один пункт меню** (pygame `MOUSEWHEEL` со знаком, SDL1-совместимые кнопки 4/5
  игнорируются как дубль, hover-перехват подавляется на 200 мс после щелчка); редактор переживает проект
  без глав и статичные портреты; Electron с embedded Python.