# Project Structure Documentation

Документ описывает **текущее состояние** системы. История изменений не ведётся.

## Root Directory Overview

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
| `01-structure-ui.md` | Деревья репо/client/server, World & Lore, спойлеры страницы |
| `02-fidelity-i18n.md` | Верность концепту, переводы, валидация классов |
| `03-engine-fonts-dialogs.md` | Кириллица/TTF, меню, диалоги, шрифтовая тулза |
| `04-portraits-conveyors.md` | Конвейеры портретов, class icons, статики, hairstyle, 🆕 офлайн-сборка атласа |
| `05-roster-dossier.md` | Ростер юнитов, AI-досье внешности, карточка/спойлеры |
| `06-portrait-manager.md` | Менеджер, живое обновление, нативный пикер, 🆕 Build atlas |
| `07-desktop-ltmaker.md` | Electron, Landing, LT Maker Fork |
| `08-api-portraits.md` | API Endpoints, GET /portraits |
| `09-ai-pipeline-chapter.md` | AI Pipeline, генерация главы, канон вселенной |
| `10-cache-reliability-progress.md` | Кэши, structured-output, прогресс |
| `11-db-types.md` | БД и серверные типы (hairstyle) |
| `12-ops-logs.md` | Incomplete games, группировка, запуск, логи |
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
│   │   ├── atlas/                       # 🆕 офлайн-сборка атласа 128×112 (порт движка страницы)
│   │   │   ├── auto-atlas.ts            # оркестратор: зеркало → детект → кадры → атлас → File
│   │   │   ├── frames.ts                # buildPixelAnimations: 3 анимации из кадров
│   │   │   ├── smile-side.ts            # smileSideForFace: сторона улыбки у повёрнутого лица
│   │   │   ├── index.ts                 # публичные реэкспорты модуля
│   │   │   ├── core/                    # num.ts (clamp/боксы) · canvas.ts (I/O, normalizeSource,
│   │   │   │                            #   downscaleArea137/downscaleExact) · color.ts (пробы/предикаты)
│   │   │   ├── face/                    # px.ts (интеграл/компоненты) · offline-face.ts (детектор)
│   │   │   │                            #   · analyze.ts (кэш детекта, санитайз, зеркало)
│   │   │   ├── eyes/                    # refine · aperture · wedge · glow · cleanup · paint
│   │   │   ├── mouth/                   # anchors · ctx · closed · ticks · lens · paint
│   │   │   │                            #   · erase-old-line.ts (🆕 стирание остатков линии губ)
│   │   │   └── atlas/                   # crisp.ts (анти-мыло) · key-background.ts (🆕 кейинг)
│   │   │                                #   · patch-window.ts (🆕 окна патчей) · assemble.ts
│   │   └── components/                  # portrait-card / portrait-dossier (🆕 Build atlas) /
│   │                                    # atlas-map / rows
│   └── game-detail-page/
│       ├── GameDetailPage.tsx           # Header → Story Overview (спойлер) → World & Lore → Actions + Characters
│       ├── useGameDetail.ts             # состояние, фазы chapter prompt, retry, polling
│       ├── types.ts
│       └── components/                  # GameDetailHeader / GameDetailActions / ConfirmDialogs /
│                                        # FixGameBugsDialog / NewGameModal / ChapterGenerationModal /
│                                        # ChapterPromptDialog / WorldLorePanel / CharactersPanel /
│                                        # CharacterDetailModal / PortraitPickerDialog / UnitDetailModal
├── components/ui/                       # games-grid, game-idea-selector, portrait-image, лоадеры
├── components/magicui/ · components/settings/api-key-settings.tsx
├── lib/
│   ├── api-call.ts                      # HTTP + публикация portrait-library-changed после мутаций
│   ├── portrait-live-refresh.ts         # шина живого обновления портретов
│   ├── portrait-file-picker.ts          # Electron IPC → серверный OS-диалог → FS API
│   ├── use-generation-progress.ts       # polling 1 с
│   ├── unit-display.ts                  # ранги E–S, inferRace, classPortraitUrl, isObstacleKlass
│   └── asset-path.ts / game-ideas.ts / use-portrait-frame.ts (legacy)
├── types/game.ts                        # клиентские зеркала серверных типов (PortraitMetadata.hairstyle)
└── App.tsx / main.tsx                   # хеш-роутер (+ /portraits)
```

Поведение компонентов описано в профильных частях: панель персонажей и карточка — «🪖 Ростер всех юнитов»;
менеджер и пикер — «🎨 Portrait Manager»; 🆕 офлайн-сборка атласа — «🎨 Портреты: конвейеры» → «Конвейер 7»;
фазы концепта — «✏️ Генерация главы»; retry — «💾 Уровни кэша»;
incomplete-состояния — «🎮 Incomplete Games».

Специфика рендера:

- **`portrait-image.tsx`** — `<img>` с fallback `<User/>`, `?v=sessionVersion` + DOM-bump шины;
  `object-contain` для кадров ≠ 96×80 / 80×72, `object-cover` для стандартных.
  🆕 Опциональный `onMissing` срабатывает при ошибке загрузки ИЛИ когда сервер отдал прозрачный 1×1
  (PNG не найден) — потребитель показывает явное «портрета нет»; прежнее поведение (скрытие битой картинки /
  `onError`) не меняется.
- **Спойлеры страницы игры** — сворачиваемые блоки: `Story Overview` (раскрыт до пролога, свёрнут после),
  панель `Characters` целиком и каждая роль-группа внутри, секции `World & Lore`, секции карточек персонажа/юнита.
  Паттерн один: кнопка-шапка с иконкой + заголовок + шеврон `ChevronDown` (`rotate-180` когда раскрыто),
  `aria-expanded`, содержимое рендерится только при `open`. По умолчанию секции раскрыты.
- **`chapter-generator-loader.tsx`** — `mode="game"` 8 шагов, `mode="chapter"` 17; индекс клампится.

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
- 🆕 Каждая секция внутри (`LoreSection`) — отдельный спойлер, раскрыта по умолчанию; клик по шапке сворачивает.
- Имя вселенной не переводится. `LoreText` / `LoreList`: `*_translated` основным текстом, английский
  в спойлере «Original (English)»; списки сопоставляются **по индексу** с fallback на оригинал.
- Прерванное создание (нет `initialGameIdea`) — подсказка «resume creation to continue».

---

## 2. **Backend (`server/`)** — Deno + TypeScript

```text
server/
├── main.ts / server.ts / deno.json      # вход, роутер, tasks (--watch-exclude=all-portrait-options.ts)
│                                        # 🆕 server.ts прогревает нативный пикер ПОСЛЕ serve()
├── create-next-chapter.ts               # пайплайн главы (см. «💾 Уровни кэша»)
├── run-game.ts / run-editor.ts          # embedded Python, fire-and-forget
├── _logs/ltproj/0.log                   # JSON-логи
├── routes/
│   ├── index.ts                         # роутер (🆕 без top-level прогрева пикера)
│   ├── create-game.ts                   # create/resume + checkpoint'ы + прогресс
│   ├── get-portrait.ts / get-game-roster.ts
│   ├── portrait-manager.ts              # list/add/update/delete/assign/auto-frame/image/pick-file
│   ├── portrait-manager-fill-json.ts / portrait-manager-generate.ts
│   ├── appearance-dossier.ts / portrait-library-version.ts
│   ├── generate-next-chapter.ts / regenerate-current-chapter.ts / draft-chapter-idea.ts
│   ├── run-game.ts / run-editor.ts / delete-game.ts / repair-game.ts
│   └── translate-locale.ts / translate-json.ts / generation-progress.ts
├── ai/
│   ├── gen-game-idea.ts / gen-world-summary.ts / gen-initial-game-idea.ts / gen-chapter-idea.ts
│   ├── gen-and-save-title-image.ts / choose-top-level-music.ts / repair-game.ts
│   ├── choose-portrait.ts / choose-portraits.ts / score-portrait-match.ts
│   ├── universe-canon.ts                # 14 сеттингов, resolveUniverse (чистый модуль)
│   ├── portrait-expression-library.ts   # 8 EXPRESSION-блоков (чистый модуль)
│   ├── build-portrait-prompt.ts         # детерминированный промпт v20.3
│   ├── gen-appearance-dossier.ts        # ролл, refreshDossierSnapshot, repickExpression
│   ├── gen-race-dossier.ts / race-dossier-store.ts / infer-race.ts
│   ├── gen-portrait-metadata-from-image.ts   # vision Fill JSON (hairstyle — обязательный ключ)
│   ├── translate-strings.ts / translate-locale.ts / engine-ui-strings.ts / translate-character-lore.ts
│   ├── gen-villager-dialogue.ts / gen-villager-dialogues-batch.ts
│   ├── create-unit-data/                # дизайн юнитов, batch-вызовы, resolve-klass
│   ├── lib/                             # generate-structured-data, llm-call-cache, generator-checker,
│   │                                    # approved-draft-store
│   ├── validators/                      # concept-coverage, boss/cast-allegiance, initial-cast, player-in-intro, …
│   ├── types/                           # chapter-idea, initial-game-idea, world-summary, character-idea,
│   │                                    # appearance-dossier, race-dossier, enemy-faction
│   ├── gen-chapter/                     # оркестратор + build-events / build-level / build-new-characters
│   ├── level/                           # assemble-level, get-level-units, unit-placement/
│   └── events/                          # narrative-events, battle-beat-events, intro/outro, process-event-items
├── portrait-processing/
│   ├── all-portrait-options.ts          # git-источник PortraitMetadata[]
│   ├── portrait-library-store.ts        # оверлей + автоэкспорт TS
│   ├── write-all-portrait-options.ts / sync-portrait-to-projects.ts
│   ├── library-portrait-image.ts        # кэш сырых PNG; crop=1 только для атласа
│   ├── optimize-portrait-png.ts         # bake 96×80 / lossless + CLI
│   ├── auto-frame-portrait.ts / canonical-species.ts / backfill-portrait-metadata.ts  # v4 + гигиена hairstyle
│   ├── rename-portrait.ts / repair-portrait-refs.ts
│   ├── build-portrait-embedding-text.ts / save-vectors-for-all-portraits.ts
│   └── process-all-portraits.ts / gen-portrait-metadata.ts / manage-portrait-checkpoints.ts
├── map-processing/ music-processing/ scene-background-processing/ map-region-processing/
├── vector-db/                           # similarity-search, create-embedding, vector-store,
│                                        # seed-data/ (git) → data/ (runtime), ui-translation-cache/
├── data/                                # portrait-library.json, generated-portraits/, race-dossiers/,
│                                        # portrait-checkpoints/, pending-chapters/, approved-drafts/, llm-cache/
├── game-engine-io/
│   ├── initialize-project.ts            # slug из originalTitle; font-логики НЕТ
│   ├── create-new-project.ts            # копия шаблона default.ltproj (включая CyrillicFont.ttf)
│   ├── get-project-class-nids.ts / repair-project.ts / delete-suspend-save.ts / modify-*.ts
│   ├── write-chapter/                   # write-chapter, append-events/level/party/translations, stub, remove-*
│   └── write-character/                 # write-character(s), append-portraits-json, append-units
├── types/                               # game, chapter, character/, events/event, level, portraits/, fe8-class
├── db/games.ts                          # SQLite + normalizeGameDossiers при каждом чтении
├── lib/                                 # native-portrait-picker (🆕 EncodedCommand + ретраи прогрева),
│                                        # sluggify, current-logger, friendly-error, …
└── assets/
    ├── portraits/<name>.png             # атлас 128×112 as-is ИЛИ готовый кадр 96×80 (статик)
    ├── portraits/originals/<name>.png   # только нетронутые аплоады статиков
    └── generic-portraits/               # Man1..3 / OldMan1 / Woman1..2 — жители, НЕ лица классов
```

⚠️ Кириллического TTF в `server/assets` нет — единственный источник шрифта: `*.ltproj/resources/fonts/`.