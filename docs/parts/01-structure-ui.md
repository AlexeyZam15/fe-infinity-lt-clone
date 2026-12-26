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

⚠️ Кириллического TTF в `server/assets` нет — единственный источник шрифта: `*.ltproj/resources/fonts/`.