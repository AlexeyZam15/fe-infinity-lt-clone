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
| `victoryCondition` / `surviveTurns` | defeat_boss · rout_all_enemies · survive_turns · protect_unit · seize_tile · reach_tile |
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

### Компиляция battleBeats

`assemble-battle-beat-events.ts`: `battle_start` → хвост intro; `turn` → `turn_change` + `turncount >= N`;
`after_combat` → `combat_end`; `enemy_death` → `unit_death`; `itemAction` → `give_item;<recipient>;<resolvedNid>`
(nid резолвится через `processEventItems` с convoy-пробой). Диалоги битов — **одним** вызовом
`batchGenerateNarrativeEvents` как `battleBeatConversations`.

### Победа, экономика, оружие

- `defeat_boss` → `game.check_dead(bossNid)` + `win_game`; `rout_all_enemies` / `protect_unit` →
  `len(game.get_enemy_units()) == 0`; `survive_turns` → `turn_change` + `turncount >= N`.
  Objective-строки из `ENGINE_UI_STRINGS` → переводимы.
- Экономика не шаблонная: `convoy !== false` → `_convoy`; `openMarket !== false && currency ∉ {none,teeth}` →
  магазин; `grantMoney` (0 при teeth/none) → `give_money`.
- `weaponlessStart` → юнит без оружия в `starting_items`; на старте боя выдаётся базовое оружие по weapon
  ranks (страховка проходимости), **если** battleBeat не выдаёт оружие в бою.

### Партия, целостность, дедупы

`append-party.ts` создаёт запись в `parties.json` для `level.party`. `write-chapter.ts` после всех операций
запускает `assertLevelIntegrity`: сверяет `party` / `roam_unit` / `objective.win` с каноном главы и
перезаписывает при расхождении (защита от перезаписи редактором LT).
`mergeCharacters` (по nid) вместо конкатенации; `get-level-units.ts` — один персонаж = один юнит;
`create-unit-datas.ts` — дедуп по имени. При `chapters.pop()` из characters / usedPortraits / deadCharacters
удаляются только те, кто больше нигде не используется.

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
`projectNameEndingInDotLtProj` протянут через `genChapter` / `build-level` / `build-new-characters`.

---
## 🔤 Кириллица и TTF-фоллбэк шрифта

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

###Propagation и текущий шрифт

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
| `dialog_shorthand.py` | `\|` → `{w}{br}`, `<br>` → `{br}`, SHIFT_NEWLINE → `{sub_break}`, `{semicolon}/{lt}/{gt}/{lcb}/{rcb}` |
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
- Диагностика — одним блоком PowerShell с выводом в один txt и `Invoke-Item`.
- WinForms-диалог из фонового процесса — см. «🖼️ Нативный выбор PNG».

---
## 🎨 Портреты: конвейеры и class icons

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

### Каноническая карта атласа 128×112 (GBA FE / Lex Talionis)

Источник правды — константы движка `lt-maker-fork/app/data/resources/portraits.py`
(`MINI_POS`, `CHIBI_POS`, `BLINK_SLOTS`, `MOUTH_SLOTS`) и сборщик клиента
`portrait-manager/atlas/atlas/assemble.ts`. **В промпт генерации не подставляется** — генерируются статики.

| # | Регион | Размер | Offset | Назначение |
|---|--------|--------|--------|------------|
| 1 | main | 96×80 | (0,0) | Главный кадр: глаза открыты, рот закрыт; эталон геометрии/палитры |
| 2 | mini | 32×32 | (96,0) | Мини-портрет (движок кладёт его первым) |
| 3 | chibi | 32×32 | (96,16) | Чиби поверх mini: перекрывает его нижнюю половину |
| 4 | eyes half-closed | 32×16 | (96,48) | Blink frame 1 |
| 5 | eyes closed | 32×16 | (96,64) | Blink frame 2 |
| 6 | default mouth | 32×16 | (96,80) | Закрытый рот (копия main в окне рта) |
| 7 | talk + smile | 3× 32×16 | (0,80),(32,80),(64,80) | Рот с улыбкой: открытый → полу → закрытый |
| 8 | talk neutral | 3× 32×16 | (0,96),(32,96),(64,96) | Рот без улыбки: открытый → полу → закрытый |
| — | unused | 32×16 | (96,96) | Не используется, залит точным COLORKEY |

⚠️ Регионы 2 и 3 накладываются: движок делает `blit(mini, (96,0))`, затем `blit(mini, (96,16))`,
поэтому фактически в (96,0..16) остаётся верхняя половина mini, а (96,16..48) занимает чиби.
Клиентский сборщик повторяет тот же порядок один в один.

Регионы 4–8 — патчи поверх main. `blinkingOffset` / `smilingOffset` в метаданных — **место назначения**
патча на main-кадре, а не координаты источника в атласе. Размер патча фиксирован движком: **32×16**
(`PATCH_W`/`PATCH_H`), один патч глаз и один патч рта на кадр.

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
исходного фона. Клиентский сборщик это делает (см. «Конвейер 7» → «Кейинг»).

### Автодетект offsets: content-driven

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
6. Фоллбэк рта: лучший score среди y ≥ 24 (при равенстве нижний) → "slot-minimum".
7. Ничего не найдено → КАНОНИЧЕСКИЕ (24,24)/(16,40), НЕ нули (нули клеили патчи в угол) → "canonical".
```

Возврат `{ blinkingOffset, smilingOffset, blinkSource?, mouthSource?, notes? }`,
`OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical"`.
Исключение бросается только если размер ≠ 128×112, не из-за «плохой картинки».

🆕 Для атласов, собранных кнопкой **Build atlas**, offsets известны заранее (окна патчей подобраны
сборщиком по фактической перекраске) и пишутся в форму сразу; серверный автодетект остаётся проверкой.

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

### Hardening `icons.py`

1. **Портрет не подменяется иконкой класса.** Битая/отсутствующая запись манифеста ломала каталог, и
   `get_portrait` уходил в generic-ветку. Теперь при отсутствии prefab PNG ищется прямо в `resources/portraits`
   и регистрируется на ходу (`_recover_portrait`). Путь к каталогу портретов выводится из **любого другого**
   ресурсного каталога (`icons80/icons32/icons16/tilemaps/panoramas/music` → sibling `portraits`), потому что
   в аварийном случае сам каталог портретов пуст.
2. **Чиби не пустой.** Пустой слот `(w-32, 16)` определяется через `get_bounding_rect()` и заменяется кропом
   головы из main (`_chibi_from_main`), масштабирование **nearest** (`transform_scale`) — пиксели и COLORKEY точные.
   `get_portrait` / `get_portrait_from_nid` проходят через `_main_view`: атлас → кроп (0,0,96,80);
   иной размер → вся картинка, вписанная nearest в 96×80 (низ-центр).

### Конвейер 4: Fill JSON — метаданные из картинки (vision-LLM)

```text
POST /portrait-manager/fill-json { imageBase64, originalName? }
1. Валидация payload (32 МБ base64) + PNG по структуре (сигнатура/IHDR/IEND) + размер из IHDR
2. ai/gen-portrait-metadata-from-image.ts:
   • АТЛАС 128×112 → в промпт карта атласа + вторым изображением кроп main (0,0,96,80) ×4 nearest;
   • СТАТИК → один кадр; >1024 px или >8 МБ — даунскейл ТОЛЬКО для копии модели;
   • species / skinColor / facialExpression / hairstyle — ОБЯЗАТЕЛЬНЫЕ ключи ("human" для людей не опускается);
     hairstyle = стрижка ОТДЕЛЬНО от цвета (2–6 слов; "bald"/"covered"), фоллбэк из hairColor;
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
  не-человеческий
  `species` — пакетный LLM **из существующего описания** (vibe/clothing/traits/headgear), chunks по 20, temperature 0.2,
  model "fast";
- 🆕 **hairstyle НЕ добирается текстовым LLM** — в библиотечном описании есть только цвет волос, стрижки нет,
  модель вернула бы `""` или выдумала `"covered"` из банданы. Реальные источники hairstyle: vision Fill JSON,
  Save & assign / games-pass из `appearanceDossier.hair`, ручная правка;
- 🆕 **cleanup-проход** (не gated маркером, по всей библиотеке): `sanitizeHairstyle` снимает ложный
  `hairstyle="covered"`, если `hairColor` не `"covered"`, и добирает `bald`/`covered` **только из `hairColor`**;
- запись: `upsertPortraitInLibrary` + checkpoint + пересчёт эмбеддинга **только если текст изменился**
  (`species="human"` строку не добавляет → векторы людей не инвалидируются);
- **игры**: детерминированно из `appearanceDossier` (`race`→species, read из `expression`→facialExpression,
  первый тон `skin`→skinColor, 🆕 стилевая часть `hair`→hairstyle через `hairParts`), `insertGame` только при изменениях;
- маркер `data/portrait-checkpoints/portrait-metadata-backfill.json` (**version 4**, `done[]`);
- запуск: авто — `scheduleMetadataBackfill()` из `GET /portrait-manager/list` (один раз на процесс,
  fire-and-forget через 5 с); вручную — `POST /portrait-manager/backfill-metadata` /
  `deno task portraits:backfill-metadata`. Ответ включает `hairstyleCleaned`.

### Конвейер 6: генерация изображения портрета

```text
POST /portrait-manager/generate { gameNid, unitNid, reroll? }
1. getGameByNid → character → appearanceDossier (нет досье и нет reroll → 400 «Generate appearance first»)
2. resolveUniverse(worldSummary.universe, narrativeOverview, world, tone)
3. reroll:true → genAppearanceDossier (новый ролл, knownRace, universe) + insertGame
4. refreshDossierSnapshot → при изменениях insertGame ДО хэширования
5. buildPortraitPrompt(dossier, { tone, worldName, worldDescription })  ← промпт СЕРВЕРОМ,
   любой клиентский промпт игнорируется
6. POST http://127.0.0.1:5000/v1/images/generations
   { prompt: "Generate an image.\n<промпт>", model: "qwen-image", n: 1, size: "1024x768" }
   (прокси size игнорирует — аспект задаёт сам промпт)
7. b64_json → bytes; не-PNG → imagescript decode→encode
8. job-кэш: memory Map + data/generated-portraits/<game>__<unit>.png/.json (promptHash)
9. Дедуп: job уже running → { running:true }, второй запрос в Qwen НЕ шлётся
GET /portrait-manager/generate-result → { status: idle|running|done|error, stale?, imageBase64?, … }
превью/спиннер восстанавливаются после закрытия карточки и рестарта сервера
Save & assign = POST /add (species=dossier.race, eyeColor="dark", headgear=dossier.accessories,
hairColor/hairstyle = splitHairDescription(dossier.hair)) → POST /assign
→ rosterVersion + sessionVersion bump → лицо обновляется живо
```

Прокси-модуль `mantella_deepseek/src/image_gen.py` шлёт промпт в чат, ждёт картинку в последнем ответе
ассистента, вырезает из URL `x-oss-process=image/resize…` и скачивает **оригинал**; все `page.evaluate`
обёрнуты в `_safe_eval` (переживает навигацию Qwen), baseline пересчитывается при перестройке DOM.

### 🆕 Конвейер 7: офлайн-сборка атласа 128×112 из любой картинки (клиент)

Кнопка **Build atlas 128×112** в досье портрета (режимы new/edit) — порт движка генератора
«Анимации любого изображения» (ENGINE_V 178) в клиентские TS-модули. **Ни одного сетевого запроса**:
детектор лица, живописцы кадров и сборка атласа работают в браузере.

```text
client/src/routes/portrait-manager/atlas/
├── auto-atlas.ts        оркестратор + AutoAtlasResult (file/dataUrl/offsets/coverage/notes)
├── frames.ts            buildPixelAnimations: blink / talk / talk-with-smile
├── smile-side.ts        smileSideForFace: сторона улыбки у повёрнутого лица
├── index.ts             публичные реэкспорты
├── core/                num (clamp, sanitizeBox, unionBox) · canvas (loadImgFromBlob,
│                        renderFlippedCanvas, normalizeSource, downscaleArea137, downscaleExact,
│                        mapBox, cloneWorking) · color (пробы тона, isSkinLike/Wide)
├── face/                px (интегральное изображение, компоненты, медианы) ·
│                        offline-face (детектор: глаза/рот/клыки/палитра/facing) ·
│                        analyze (кэш детекта на картинку, санитайз, detectMirrorForImage)
├── eyes/                refine (refineEyeBox) · aperture (зрачок+белок) · wedge (клин по белку) ·
│                        glow (маска свечения) · cleanup (доборка/страховки) · paint (оркестратор)
├── mouth/               anchors (линия губ, клыки, перенос пикселей) · ctx (общий контекст) ·
│                        closed (закрытая улыбка) · ticks (уголки) · lens (линза за клыком) ·
│                        erase-old-line (🆕 стирание остатков линии) · paint (оркестратор)
└── atlas/               crisp (анти-мыло) · key-background (🆕 кейинг в COLORKEY) ·
                         patch-window (🆕 подбор окон) · assemble (раскладка 128×112)
```

Пайплайн (`buildAutoAtlas`):

```text
1. Источник: dataUrl / Blob / HTMLImageElement. Уже-атлас 128×112 → кроп main (0,0,96,80)
   как источник пересборки.
2. Зеркало: offlineDetectClean(facing). facing="right" && confidence ≥ 0.45 →
   renderFlippedCanvas (канон проекта — персонаж смотрит ВЛЕВО). Мелкий пиксель-арт
   (≤200 px) для детекта integer-апскейлится nearest до ~400 px.
3. Детект лица: analyzeFaceAndPalette → боксы 0..1000, палитра, клыки, mouthSmiling.
   Нет полного лица (оба глаза + рот) → понятная ошибка, атлас НЕ собирается.
4. normalizeSource: пиксель-арт (≤200 px) — целый множитель nearest (96×80 → ×4 = 384×320);
   фото — area-average до 480 px по длинной стороне.
5. buildPixelAnimations(src, face, { mouthPastFang: true }) → 8 вариантов кадра:
   base, eyesHalf, eyesClosed, talkSmall, talkWide, smileClosed, smileSmall, smileWide.
6. atlasFramesFromList → buildAtlas128({ pixelArt, crisp: true, source }):
   анти-мыло → кейинг → подбор окон → обрезка кадров → раскладка.
7. PNG (canvas.toBlob) → File → editor.onFile (штатный passthrough) + offsets из окон.
   Сохранение идёт обычным add/update: сервер видит 128×112 по IHDR и хранит lossless as-is.
```

#### Анти-мыло (`atlas/crisp.ts`)

Три причины размытия и их лечение:

1. **Дробный даунскейл.** 480×360 → 96×80 даёт 360/80 = 4.5 — каждая строка мешала 4.5 исходных.
   Лечится кропом 6:5 с **целым** множителем: `k = max(1, floor(min(w/96, h/80)))`, кроп `96k × 80k`
   (якорь верх-центр), затем `downscaleExact` — точный box-average без дробных весов.
   Пиксель-арт уменьшается nearest (ступени не плывут).
2. **Двойной ресемпл.** Финальный кадр считался из рабочего холста 480 px (уже смешанного
   area-average из исходника). Теперь main берётся **одношаговым** area-average прямо из исходника
   по тому же кропу (`frameFromSourceRect`, premultiplied → un-premultiply).
3. **Палитра из смешанных кадров.** Прежняя версия собирала палитру из уже уменьшенных кадров —
   промежуточные цвета попадали в неё сами, и снап был no-op. Теперь палитра ≤256 строится
   **с исходника** (`buildPaletteFromDrawable`, частотность + дедуп ≤2), как в серверном bake,
   и к ней снапятся main и все патчи. Ближайший к COLORKEY вход палитры снимается
   (`reserveKeyInPalette`) — снап в ключ пробивал бы «дырки» в коже/одежде.

Варианты глаз/рта накладываются **только изменёнными пикселями** поверх чёткого main
(как GIF в движке): нетронутые области попиксельно равны main. Альфа режется порогом 0.5
на точный ключ; мини-иконка — nearest.

#### Кейинг (`atlas/key-background.ts`)

Порт серверного двухуровневого кейинга — обязателен, потому что атлас проходит насквозь
и прозрачным становится только точный `#80A080`:

```text
detectBackground  → доминирующий цвет кромки (5-битные корзины) + seedTol 6…16 / bgTol 10…48
buildMask         → затравка с кромки в узком допуске → рост через принятого соседа
                    (шаг ≤5, глобально ≤45) → барьер по яркости (lum < 0.62·lum(bg))
                    → sanity: съедено >92% или ink-bbox <18% → строгий повтор без роста
keyFrame          → фон = точный KEY; matting каймы a = d(px,bg)/d(F,body),
                    F = (C − (1−a)·bg)/a, a < 0.5 → KEY, иначе непрозрачный F
copyBackground    → маска и кайма считаются ОДИН раз по main и копируются во ВСЕ кадры
                    (фон попиксельно одинаков → патчи согласованы, мерцания нет)
protectKeyEdges   → не-фоновые пиксели в пределах PROTECT_TOL=20 от KEY отодвигаются от него
```

#### Окна патчей (`atlas/patch-window.ts`)

Патч вырезался по **фиксированному** канону (24,24)/(24,40): если рот конкретного портрета лежит
ниже/правее, часть нарисованного рта оставалась вне патча (её никто не перекрывал), а часть родной
линии губ не попадала в патч → на экране **две линии рта**.

```text
1. buildChangedMask   — пиксели, изменившиеся хоть в одном кадре группы
                       (глаза: half+closed; рот: talk small/wide + smile closed/small/wide).
2. bestPatchWindow    — окно 32×16 скользит по всему кадру (интегральное изображение, O(1)
                       на позицию), берёт МАКСИМУМ покрытых изменённых пикселей;
                       при равенстве — ближайшее к центроиду перекраски.
3. confineFrameToWindow — кадр = базовый кадр + окно варианта: вне окна пиксели базовые
                       попиксельно, внутри — ровно вариант.
4. Патчи режутся из того же окна; offsets = его начало.
```

**Инвариант: `вариант == main + патч` точно.** Coverage (<100%) попадает в `notes` — размер патча
32×16 задан движком и не меняется.

#### Мини-иконка и рот

- **Мини** (`computeMiniCrop`) — квадратный кроп **по лицу вплотную**: верх = сама бровь
  (`detectBrowTop`, отступ 0–2 px), низ = сразу под ртом (+1–2 px), ширина = размах глаз ×1.06
  либо рот ×1.5. Лицо в иконке 32×32 крупнее прежнего «лоб+подбородок» кропа на ~25–30%.
  Кроп не режет подбородок: если окно не дотягивается до низа рта, оно сдвигается вниз.
  Иконка кладётся и в (96,0), и в (96,16) — как в сборке движка.
- **Овал разговора без клыков** уменьшен по высоте на ~20–25% (`0.14 + 0.16·a²` вместо
  `0.17 + 0.20·a²`; принятый прогон — `0.14 + 0.22·a²`).
- **Остатки старой линии губ** (`erase-old-line.ts`) стираются в smile-кадрах: только тёмные
  пиксели исходной линии, которые канвас не тронул, и только в столбцах, где рядом легла новая
  краска; замена — ближайший светлый пиксель исходника сверху того же столбца. Кремовые
  пиксели клыков/зубов не трогаются, ниже `Ax + 0.60·Ux` (нижняя тень губы) не спускаемся.

Диагностика сборки возвращается в `AutoAtlasResult.notes` (и в плашке досье): цвет обнаруженного
фона и число закеенных/деконтаминированных пикселей, строгий фоллбэк кейинга, число отодвинутых
от ключа пикселей, покрытие окон глаз/рта.

---

## 🖼️ Статичные портреты: правило «не 128×112» и bake 96×80

**Любой PNG размером ≠ 128×112 — статичный портрет**: один кадр лица, без моргания и анимации рта.
Offsets принудительно `[0,0]`, `staticPortrait: true` **выводится сервером из IHDR** на list/add/update —
клиент его не задаёт и не редактирует.

Политика `originals/`:

- **атлас 128×112** — lossless as-is, сам библиотечный файл и есть нетронутые пиксели; отдельный оригинал
  не создаётся, legacy-оригинал снимается центральным guard `saveOriginalPortrait`;
- **статик** — запекается в игровой кадр **96×80**, нетронутый аплоад полного разрешения лежит в
  `server/assets/portraits/originals/<name>.png` (единственное место с полным качеством, источник re-bake);
- сгенерированные портреты приходят как **4:3 1024×768** — bake вписывает их без изменений пайплайна.

**Почему bake на сервере:** 96×80 = 7680 пикселей, уменьшение необратимо. Клиент
(`client/.../optimize-portrait-png.ts`) — чистый passthrough: размеры из IHDR (24 байта, без декодирования),
лимит 24 МБ, **исходные байты**, canvas не используется.
🆕 Исключение — кнопка **Build atlas**: она сама рисует кадры в canvas и отдаёт готовый атлас 128×112,
который дальше идёт тем же passthrough и хранится lossless.

### Серверная подготовка (`server/portrait-processing/optimize-portrait-png.ts`)

```text
АТЛАС 128×112:
1. анализ пикселей → минимальное представление (indexed / gray / RGB / RGBA);
2. адаптивная фильтрация строк + zlib; сборка PNG вручную (IHDR/PLTE/tRNS/IDAT/IEND + CRC32), метаданные долой;
3. перекод не выигрывает → исходные байты; размер и пиксели не меняются;
4. отдельный original НЕ пишется, legacy-original снимается.

СТАТИК (≠128×112) → БАЙК КАДРА 96×80:
1. двухуровневый кейинг (см. «COLORKEY») + sanity-повтор;
2. matting-деконтаминация каймы;
3. снятие водяного знака (мелкие изолированные острова в правом нижнем углу);
4. кроп: GRID (арт заполняет кадр) — 6:5 от верха + подрезка пустых нижних строк;
   FIT (legacy с полями) — ink-bbox;
5. area-average в premultiplied → un-premultiply → жёсткий порог a ≥ 0.5;
6. вписывание ТОЛЬКО вниз, якорь НИЗ-ЦЕНТР + финальное прижатие арта к нижней границе;
7. palette-snap к палитре исходника (≤256 цветов), снап в цвет фона запрещён;
8. фон кадра = точный #80A080 независимо от цвета ключа исходника;
9. protect-сдвиг не-фоновых пикселей от KEY;
10. минимальное PNG-представление + adaptive filters + zlib;
11. нетронутый аплоад → originals/<name>.png (перезапись только при новой картинке).
```

Lossless-перекод атласов обычно даёт **−70…90% веса без изменения пикселей**.

| Сценарий | Поведение |
|----------|-----------|
| Add статика | аплоад → `originals/`, библиотека ← bake 96×80 |
| Update статика с новой картинкой | original перезаписывается, библиотека ← новый bake |
| Update статика без картинки | берётся original из `originals/` и запекается заново |
| Add/update атласа | original не создаётся, legacy-original снимается |
| 🆕 Build atlas → Save | атлас 128×112 → lossless as-is, offsets = окна патчей |
| Delete | удаляется библиотечный PNG **и** original статика |
| Rename | переносится PNG и original (если есть) |
| Repair | источник восстановления: библиотека → `originals/` → другой проект |
| CLI optimize | статики re-bake из original; атласы lossless as-is |

### Движок: синтез атласа в памяти (`app/data/resources/portraits.py`)

Нормализация живёт в **сеттере `PortraitPrefab.image`** — единственной точке загрузки картинки для всех
потребителей (`event_portrait`, `icons`, `info_menu_portrait`, `simple_menu_wrapper`, `string_options`, `dialog_log`).

```text
атлас 128×112      → сквозной путь, ноль операций (кейинга НЕТ — фон обязан быть точным KEY)
готовый кадр 96×80 → используется как есть
legacy-статик      → одноразово (_normalize_done):
  • обрезка пустых полей по ink-bbox (грубый скан, ≤16k проб);
  • вписывание в 96×80 ТОЛЬКО вниз, smoothscale, якорь низ-центр;
  • фон → точный COLORKEY: flood-fill от краёв (BG_TOL=14) + 1 проход каймы (HALO_TOL=26)
    + protect (PROTECT_TOL=18);
  • mini/чиби 32×32 — ОТДЕЛЬНЫЙ путь через alpha: colorkey → прозрачность, smoothscale по alpha,
    наложение ЖЁСТКИМ ПОРОГОМ alpha ≥ 128 на канву COLORKEY (ореол невозможен); мини создаётся БЕЗ colorkey,
    чтобы второй blit (96,16) полностью перезаписывал регион;
  • blink/mouth-слоты = ТОЧНЫЕ КОПИИ пикселей main в местах назначения offsets;
  • ЛЮБАЯ ошибка → аварийный fallback (nearest + обычные blit + глобальный snap фона), портрет не пустеет.
```

Файл на диске и формат portraits.json не меняются.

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
  и шлёт `rename: true`. Сервер переносит nid сквозь: библиотеку PNG + originals, checkpoint, added-dates,
  векторы (**id и embedding переиспользуются**, прокси не дёргается), оверлей + автоэкспорт, и каждый `*.ltproj`
  (PNG, `portraits.json` с сохранением offsets, `portrait_nid` в `units.json`, ссылки в событиях
  `add_portrait/remove_portrait/move_portrait/bop_portrait/expression/speak/change_portrait` во всех
  `_source`, `_source_original`, `_translations`; совпадения только точные по аргументу). Коллизия имён → 409.
  В selection-режиме клиент сразу делает re-assign.
- **`repair-portrait-refs.ts`** — CLI-само-лечение (прерванный rename, залоченный файл, удалённая копия):
  для каждого `unit.portrait_nid` и строки манифеста проверяет PNG **по содержимому** (сигнатура + IHDR +
  ненулевой размер + IEND) и наличие строки в `portraits.json`; восстанавливает из библиотека → `originals/` →
  другой проект; регистрирует PNG-сироты; нечитаемый `units.json` (шаблон `default.ltproj`) — note, не error.
  Запись атомарная (tmp+rename).### C:\fe-infinity-lt-clone\fe-infinity-lt\docs\parts\05-roster-dossier.md

## 🪖 Ростер всех юнитов: Generic Forces, Other Units и гидратация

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

**Гидратация** обновляет `unitData` и `portraitMetadata` из живого `units.json`, но карточка показывает
**только сгенерированную информацию** (`characterIdea` + `unitData`). `portraitMetadata` используется
функционально: резолв изображения и подсветка CURRENT в пикере.

### Агрегация в `CharactersPanel.tsx`

- **`genericGroups`**: только `generic && klass && !isObstacleKlass(klass)`. Ключ = `klass|faction|team`;
  накапливаются `count` (×N), `levels[]` (→ Lv. X–Y), `chapters[]`, union `starting_items` и `ai`.
  Сортировка: count desc, затем klass.
- **`isObstacleKlass`**: `/^(wall|snag)\d*$/i` — технические юниты (Wall25, Snag20) в ростер не попадают.
- **`extraUnits`**: именованные юниты уровней, чей nid не входит в `game.characters`; UnitData из ростера.
- Поиск матчит также klass/faction групп и nid/klass extra-юнитов; **gender-фильтр — только для персонажей**.
- Заголовок `(N total · M troops · Lord · K fallen)`; пустое состояние — только если нет ничего из трёх.
- После замены портрета: `rosterVersion + 1` (перезапрос ростера) + `sessionVersion = Date.now()` (cache-bust).
- 🆕 **Спойлеры**: вся панель сворачивается кликом по заголовку (счётчики видны и в свёрнутом виде);
  каждая роль-группа (`RoleSection`) — отдельный спойлер с числом карточек в шапке, раскрыта по умолчанию.

### Ролл внешности из панели

`appearanceByNid` — записи `{ dossier, translated }` поверх БД-снапшота (видового канона в состоянии нет —
анатомия приходит прямо в поле `raceTraits`). `handleGenerateAppearance(unitNid, force?)` и
`handleRepickExpression(unitNid)` шлют `POST /appearance-dossier` и обновляют этот map; второй возвращает
`expressionReason` для карточки.
**Ленивая дозаливка при открытии карточки удалена**: раса выводится детерминированно на сервере, анатомия
выравнивается в `refreshDossierSnapshot`, промпт пересобирается в `normalizeGameDossiers` при чтении БД.
Открытие карточки не шлёт ни одного запроса на досье.

### `UnitDetailModal.tsx` (дженерик / extra-юнит)

Шапка — class icon 80×72 или портрет юнита, ×N, TEAM, Lv. X–Y; overview — число одинаковых юнитов, чипы глав,
фракция (name + desc из `chapter.enemyFaction`); описание — `unitData.desc` || `classInfo.desc`; класс — name,
tier, movement group, promotes to, learned skills.
**Статы:** именованный — реальные bases+growths; дженерик — классовые bases/growths с пометкой auto-level.
**Оружие:** `unitData.wexp_gain ?? classInfo.wexp_gain`. **Предметы:** union группы (droppable помечаются).
**AI:** уникальные ai группы. Футер — class nid / unit nid.
🆕 Каждая секция модалки — спойлер (клик по шапке), раскрыта по умолчанию.

### Раса: `inferRace` (`unit-display.ts`)

Только из **текстов лора**; `portraitMetadata.species` не используется (арт может не совпадать с лором).

1. **Поля сканируются ПО ОТДЕЛЬНОСТИ** в порядке само-описания:
   `physicalDescription → inGameDescription → unitData.desc → backstory → personality → fullName`.
   Первое поле с уверенным self-совпадением побеждает.
2. **Контекст-фильтр** внутри поля (`raceFromField`) — совпадение не засчитывается, если это упоминание чужой расы:

- `HOSTILE_BEFORE` — маркер в окне ≤60 символов и в той же клаузе (≤36 символов до слова):
  `against / versus / vs / anti / hates / hatred / contemptuous / despises / curses / cursing / purging /
  purification / burning / killing / slaying / slaughtering / hunting / fighting / fought / battling /
  war with|on|against / crusade against / cleansing / extermination / veteran of the / scarred from|by`;
- `ADJACENT_OTHER_BEFORE` — `by / from / among (+the)` вплотную (≤10 символов);
- `OTHER_AFTER` — сразу после слова: `clan / horde / waaagh / warband / tribe / army / forces / invasion /
onslaught / assault / raids / attacks / purges`.
- Границы предложений `[^.!?;]` не дают маркеру из соседней клаузы отбросить self-описание.
  «contemptuous of orks», «fought the Goff clan», «scarred by ork blades» — отбрасываются;
  «A human soldier», «An ork nob» — проходят.

3. **Порядок внутри поля** — от специфичного к общему, перебираются **все** совпадения
   (`RACE_PATTERNS_GLOBAL`): `hobgoblin → goblin → snotling → grot → squig → warboss/nob/mek/goff (Ork-подвиды) →
ork → orc → ogryn → ogre → troll → dwarf → elf → gnome → halfling → kobold → lizardman → dragonborn →
demon → tiefling → vampire → werewolf → beastkin → android → cyborg → automaton → robot → human`.
4. Ничего не найдено → строка Race скрывается (лучше скрыть, чем соврать).
   **Серверное зеркало** — `server/ai/infer-race.ts` (`inferRaceFromLore` / `inferRaceForCharacter`): те же правила
   плюс очередь полей `dossier.summary / raceTraits / skin`. Без LLM.
   **Раса — sticky-канон персонажа**: приоритет `лор → раса прошлого снапшота (knownRace) → LLM один раз`.
   Реролл внешности расу не меняет. Подвиды (`Ork (Nob)`, `Ork (Warboss)`) сохраняются в `race` как есть,
   но `raceKeyOf()` сводит их к ключу `ork`; `Gretchin`/`Gretchen` → `grot`, `Ork Boy`/`Ork Nob` → `ork`.
   В карточке Race = `appearanceDossier.race`, `inferRace` — fallback; `species` сохраняемого портрета тоже из досье.

### Ранги оружия (`getUsableWeaponRanks`)

`wexp_gain[weapon] = [Usable, Starting Exp, Max Exp]`, Max всегда 251. Пороги Lex Talionis / FE8:
| Ранг | E | D | C | B | A | S |
|------|---|---|---|---|---|---|
| Exp ≥ | 1 | 31 | 71 | 121 | 181 | 251 |
Показываются только usable-типы (`tuple[0]` truthy и `value > 0`), сортировка по value desc, `Default` пропускается.
`[0, 0, 251]` (0 вместо false) трактуется как unusable.
---

## 🎭 AI-досье внешности: v20.3 + канон вселенной + случайный ролл

### Что канон, что ролл, что фикс

| Сущность | Поведение |
|----------|-----------|
| `characterIdea` (характер, лор, роль, класс) | **канон**, рероллом не трогается |
| `worldSummary.universe` (франшиза) | **канон игры**: биология видов, фракции, ранги, валюта, материалы |
| Явные указания внешности в лоре | **жёсткие ограничения** ролла (`collectAppearanceConstraints`) |
| Лицо, волосы, тон кожи, телосложение, одежда, метки, палитра | 🎲 **случайный ролл каждый раз** (в пределах биологии вида и канона вселенной) |
| `race` | **sticky**: лор → прошлый снапшот → LLM один раз |
| `raceTraits` | **общая для всей расы**: дословная копия канона (игра, раса, вселенная, ревизия), франшизная |
| `expression` | имя блока библиотеки + видовой read; **ключ выбирает LLM под характер**, ролл — только fallback |
| `eyes` | **только посадка** (setting); цвет/форма/эмоция залочены фикс-блоком EYES |
| `accessories` | **только headwear**; предметов в кадре нет |
| `hair` | 🆕 формат RANDOM ROLL «цвет, стрижка» — Save & assign сплитит на `hairColor` + `hairstyle` |
| `summary` | прогоняется `sanitizeDossierSummary` |
| Запись `appearanceDossier` | **снапшот последнего ролла**, а не канон (для отображения и стабильного `promptHash`) |
| Смена языка UI | только перевод снапшота, **лицо не меняется** |
| Прошлое досье при реролле | в промпт **не подаётся** (кроме имени расы) |

### Структура: 14 полей от LLM + 1 детерминированное

`summary`, `race`, `raceTraits`, `face`, `expression`, `build`, `skin`, `hair`, `eyes`, `clothing`,
`accessories`, `distinctiveFeatures`, `palette`, `vibe` + детерминированный `portraitPrompt`.

- `summary` — одно предложение ≤22 слов: раса + роль + самая заметная черта этого ролла;
- `race` — имя вида 1–4 слова; `raceTraits` — дословная копия канона расы, ≤240 симв.;
- `face` ≤26; `expression` = «ИМЯ БЛОКА — read» (≤12 слов, read видовой); `build` ≤14; `eyes` ≤12 (посадка);
- `skin` ≤30 (база + undertones + фактура; undertones вида дописываются детерминированно);
- `hair` ≤22 (🆕 «цвет, стрижка»); `clothing` ≤26; `accessories` ≤14 (только headwear, пул зависит от вселенной);
- `distinctiveFeatures` ≤26 — **только метки на ПРАВОЙ скуле/виске**, вне глаз, широкими кластерами; «none» допустимо;
- `palette` — **6–8 записей `#RRGGBB name`**, muted CRT, одна near-black, одна ivory при видимых зубах,
  один акцент; все тона отстоят от `#80A080`; `vibe` — 2–6 слов.
  **Кламп** `compactDossierFields` режет по символьным потолкам на границах клауз; `palette` — только по границам
  записей (hex не рвётся). Перевод палитры отбрасывается, если потерялись hex-коды. Старые досье на чтении не режутся.
  **Санитайзер `summary`** (без LLM, идемпотентен, при ролле и при освежении): `glowing/amber eyes` → `dark eyes`
  (замена, не вырезание); предметы вырезаются `stripPropPhrases`; размерный эпитет снимается при конфликте с
  классом размера вида; чинится пунктуация (`[,;]+\s*(?=[.!?])`, `([.!?])\s*[,;]+`).
  `promptHash` не меняется — `summary` в промпт не попадает.

### Жёсткие ограничения из лора (`collectAppearanceConstraints`)

| Источник | Правило отбора |
|----------|----------------|
| `physicalDescription` | целиком, обрезка до 700 символов |
| `inGameDescription`, `unitDesc` | только предложения с `VISUAL_MARKER` (hair/eyes/scar/tusk/skin/helmet/braids/jaw…) |
| `backstory`, `personality` | только предложения с `HARD_BODY_MARKER` — телесные факты (шрам, ожог, тату, отсутствующая конечность, борода, лысина, хромота) |

`stripPropPhrases` вырезает предметы (посохи, мешки, tally stick, flamer tanks, знамёна, оружие) из каждой фразы.
Итог — до 12 дословных строк, дедуп по lowercase. «counts teeth as currency», «short temper», «missing supplies»,
«contemptuous of orks» ограничениями **не становятся**; «one-eyed veteran», «a burn left mottling across his jaw» —
становятся. В промпте — блок `LORE APPEARANCE CONSTRAINTS (HARD — these override the roll)`, при пустоте
`none: everything is free`.
**Характер влияет на облик ровно в одном месте** — выборе EXPRESSION-блока: в промпт уходит блок
`WHO THIS CHARACTER IS (for the EXPRESSION choice ONLY)` с personality (≤600), role, backstory (≤700).

### RANDOM ROLL (`rollAppearance(race?, universeKey?)`)

```text
crypto.getRandomValues(Uint32Array(1)) → seedNum → mulberry32 → pick() по ROLL_TABLES:
hairColor · hairShape · eyeSet(Heavy|Any по family) · skinTone · skinTexture · faceShape ·
build(Small|Big|Any по family) · expression FALLBACK (взвешенный пул family) ·
wear(Industrial по вселенной) · marks · headwear · accent
→ 10 директив; seed = seedNum.toString(16).padStart(8,"0") → в промпт как ROLL SEED и в лог
```

- `temperature: 1`, `model: "strong"`, `fnName: "genAppearanceDossier"`.
- **`ROLL SEED` = nonce**: ключ per-call кэша и in-flight dedup считается от промпта → прошлый ролл
  физически не может вернуться из кэша.
- Приоритеты в промпте: `UNIVERSE CANON > LORE CONSTRAINTS > SPECIES CANON > RANDOM ROLL > фантазия модели`.
  Запрещены «дефолтный мрачный воин», автоматические шрамы и капюшоны.
- Видовые пулы: `buildSmall` (гоблиноиды — wiry/skinny, narrow shoulders), `buildBig` (орки/бисты — bull neck,
  slab shoulders), `buildAny`; `eyeSetHeavy` / `eyeSetAny`.
- Вселенские пулы: `warhammer40k` / `fallout` / `cyberpunk` / `halo` → `wearIndustrial` (scrap plate/flak/carapace,
  без gambeson/robe) и `headwearIndustrial` (dented helm, rebreather, goggles); остальным — обычные.
- Ролл сдвигает тон/насыщенность **внутри биологии вида**, а не превращает орка в человека.

### Выражение под характер

Библиотека `portrait-expression-library.ts` — **8 залоченных блоков**: `BURNING_FURY` · `DEAD_EMPTINESS` ·
`SORROWFUL_COLD_RESOLVE` · `CONTENTED_SATISFACTION` · `FEROCIOUS_BATTLE_GRIN` · `CUNNING_GREEDY_SMIRK` ·
`PROUD_CONTEMPT` · `NERVOUS_FEAR`. У блока: `short` / `shortNoTusks` (видовой read), `block`
(brows/mouth/jaw/narrative + STRICTLY FORBIDDEN), `gaze`, `mood`/`moodSource`, `showsTeeth`, `mouthOpen`, `bestFor`.

```text
Новый ролл: промпт получает EXPRESSION MENU (имя + read + Best for) + WHO THIS CHARACTER IS
→ модель пишет имя блока в поле expression
→ resolveExpressionKey(raw, race, seed, fallbackKey): имя совпало → выбор модели, иначе fallback ролла
→ expressionFieldFor(key, hasTusks) — видовой read
Точечно (pickExpression:true): pickExpressionForCharacter() — маленький LLM-вызов
(fnName pickCharacterExpression, temperature 0.4, схема { expression, reason })
→ repickExpression() меняет ТОЛЬКО expression + пересобирает промпт → expressionKey/expressionReason в ответе
```

- **Пулы раз-gated**: `expressionPoolFor(family)` = все 8 блоков для любой расы; правдоподобие зубов обеспечивает
  `renderExpressionBlock`, а не запрет эмоции. Fallback — из взвешенного `preferredExpressionPoolFor`.
- **Видовой read**: безклыкий вид читает «bared teeth past the lip», орк — «tusks past the upper lip».
- **Блок не владеет анатомией носа** — форму задают `raceTraits`/`face`.
- **Клыки не наследуются гоблиноидами**: `hasPermanentTusks` не возвращает true для goblinoid по умолчанию
  и понимает отрицания (`no tusks`, `tuskless`, `toothless`).
- **Карточка == промпт**: `refreshDossierSnapshot` нормализует `expression` тем же резолвом и видовым read.

### Общий канон расы: `RaceDossier`

```text
ai/types/race-dossier.ts    RaceDossierSchema = { race, anatomy }; RACE_CANON_REV = 2
ai/gen-race-dossier.ts      genRaceDossier (LLM, temperature 0.6, UNIVERSE CANON scope=species
+ SPECIES_CANON_HINTS + alignAnatomy) + ensureRaceDossier (идемпотентно, in-flight dedup)
ai/race-dossier-store.ts    дисковый кэш + СИНХРОННОЕ чтение, фильтр свежести canonRev + universe
data/race-dossiers/<gameNid>.json  { version, updatedAt, universe, races: { <slug>: RaceDossierEntry } }
```

- `anatomy` — одна плотная строка ≤~30 слов / **240 симв.**: череп, челюсть, надбровье, уши, нос, зубы/клыки,
  шея и плечи, typical size, шкура вида. **Запрещены** индивидуальные шрамы, причёска, цвет глаз, одежда,
  палитра, характер, имена кланов.
- Вид **франшизный**: орк 40k — грибная биология, зелёная кожистая шкура, нижние клыки; орк Fantasy и Warcraft — иные.
- `SPECIES_CANON_HINTS` — видовые подсказки поверх общей прозы франшизы (грот/снотлинг/сквиг/огрин/человек/эльдар
  в 40k; гоблин/орк Fantasy; орки Tolkien/Warcraft), иначе «orks are tusked brutes» протекала на гротов.
- `alignAnatomy` — детерминированная зачистка после LLM: у гоблиноидов вырезаются клаузы видовой массы,
  клыки → «small needle-sharp teeth, no tusks», гарантируются тонкая шея / узкие плечи / `diminutive stature`;
  орк 40k гарантированно клыкастый и грибной.
- `RaceDossierEntry = { race, key, dossier, translated?, lang?, updatedAt, universe?, canonRev? }`,
  запись атомарная (tmp+rename). `universe: undefined` = legacy → **не доверяем**.
- **Само-лечение**: `getCachedRaceEntry(gameNid, race, universe?)` отдаёт только свежую запись; устаревшую
  `ensureRaceDossier` перегенерирует сам; `getStoredRaceEntry` — сырой фоллбэк при провале LLM.
- **Гарантия одинаковости**: канон уходит в промпт с «copy VERBATIM into raceTraits», а после ответа поле
  **жёстко перезаписывается**: `compact.raceTraits = speciesTraitsFromCanon(canonEntry.dossier)`.
  Перевод `raceTraits` тоже берётся из канона (`entry.translated.anatomy`).
- Один LLM-вызов на (игра, раса, вселенная, ревизия): пять орков главы = один вызов.
- В промпт канон попадает **через поле `raceTraits`**, поэтому сборщику кэш расы не нужен → `promptHash` стабилен.

### Освежение снапшота (`refreshDossierSnapshot`) — без LLM

Вызывается в кэш-ветке `/appearance-dossier` и в `/portrait-manager/generate` **до хэширования**:

1. пустой `race` дозаливается из лора (`inferRaceForCharacter`);
2. `raceTraits` выравнивается по **свежему** канону расы (устаревший не подставляется);
3. `expression` нормализуется тем же резолвом + видовым read;
4. `summary` прогоняется санитайзером;
5. `portraitPrompt` пересобирается;
6. дозаполненные поля переводятся (1–2 строки), `raceTraits` — из перевода канона.
   Возвращает `{ dossier, changed, translatedPatch }`; `insertGame` только при `changed`.
   **Ни одно индивидуальное поле внешности не перезаписывается** — новое лицо даёт только `force`/`reroll`,
   новое выражение — `pickExpression`. Сигнатура принимает `universe?: string | null`.

### Блочный `portraitPrompt` v20.3 (`build-portrait-prompt.ts`)

**НЕ генерируется LLM.** 8 блоков через пустую строку; фикс-скелет ~3800 симв., типовой промпт ~4700:
| Блок | Что фиксирует |
|------|---------------|
| `OPENING` | 16-bit SNES-era pixel art sprite, chunky pixel grid, ordered dithering; NOT modern illustration |
| `LIGHTING` | плоский фронтальный свет, без chiaroscuro; минимальная тень под бровью/подбородком и в складках; **mood
из expression library, не из тени**; фон ровно RGB(128,160,128) / #80A080 |
| `EYES` | один сплошной тёмный круг, ~1/6 ширины лица, нейтральная форма; запрещены блики, sclera, iris/pupil, ресницы,
а также щур/узкие/миндалевидные/угольные формы; вся эмоция — только брови и рот |
| `EXPRESSION` | полный текст блока библиотеки + mouth-aware строка клыков **ПЕРЕД** `STRICTLY FORBIDDEN` |
| `Subject` | age/gender/race + JRPG-anime face (Der Langrisser / Front Mission) +
face/raceTraits/build/hair/clothing/headwear; NOT cute/chibi |
| `SKIN TONE` | skin + undertones + видовые исключения |
| `DETAILS` | метки на правой скуле/виске широкими кластерами, либо «Unmarked skin» |
| `RENDERING` | hard aliased edges, без AA и чернильных контуров, читаемость на 64×64, строго 14 цветов + фон; TIGHT
HEAD-AND-SHOULDERS, 3/4 разворот правой стороной к зрителю, взгляд влево; **NOTHING BUT THE BUST**; 4:3, 1K; без
текста/логотипа/рамки |

- `PORTRAIT_PROMPT_MAX_CHARS = 6400`; фикс-блоки (`OPENING`, `LIGHTING_HEAD/TAIL`, `EYES_HEAD/TAIL`,
  `RENDERING_HEAD/MID/VIEW/TAIL`) **никогда не режутся** — переполнение лечится усечением `DETAILS → SKIN → Subject`.
- `PALETTE_FLAVORS` (grimdark/comedic/sci-fi/noir/cozy/epic/heroic) влияет **только на добор тонов**, не на свет.
- Гигиена: `dedupeClauses` между face/raceTraits/build; видовой РАЗМЕР сохраняется, видовая МАССА снимается
  при индивидуальном build; `alignBuildToSpecies`; `alignBrow` (плоская → тяжёлая при тяжёлом надбровье);
  `garmentHint` (броня/флак важнее лямок); шумовые хвосты «visible/showing/present» снимаются.
- `GENERATION_KEY_HEX = "#80A080"`; `PORTRAIT_ART_W/H = 96/80`, `PORTRAIT_GEN_W/H = 1024/768`.
- ⚠️ Смена канона промпта (в т.ч. смена EXPRESSION-блока) меняет `promptHash` → старые кэш-превью
  в `data/generated-portraits/` штатно помечаются `stale`.
  **Авто-обновление промптов:** `normalizeGameDossiers(game)` в `getGameByNid` / `getAllGames` (чисто, синхронно,
  без чтения кэша расы); `refreshDossierSnapshot` в роутах; `/portrait-manager/generate` собирает промпт сам.

### Хранение и генерация

```typescript
appearanceDossier?: AppearanceDossier;                      // снапшот ролла (EN), 14 полей + portraitPrompt
appearanceDossier_translated?: Partial<AppearanceDossier>;  // display-only, без prompt
appearanceDossier_lang?: string;
```

`race` / `raceTraits` / `expression` опциональны (у старых досье их нет до дозаливки). Seed ролла в БД
**не пишется** — только в лог и ответ API. Общий канон расы на персонаже не хранится.
`attachAppearanceDossiers` вызывается в `create-next-chapter.ts` **ДО** `savePendingChapter`, параллельно
(`Promise.allSettled`), нефатально; персонажи с готовым снапшотом пропускаются. Каждый новый персонаж получает
свой ролл, но общую видовую анатомию (`ensureRaceDossier` дедупит) и выражение под свой характер;
`universe` пробрасывается из `worldSummary.universe`.

### Карточка персонажа

Секция **«Appearance (AI)»** — снапшот ролла под каноном v20.3. Порядок строк: Summary → Race → Species anatomy →
Face → **Expression (character-fit block)** → Build → Skin → Hair → **Eye setting (eyes locked dark)** →
Clothing/Armor → **Headwear** → Distinctive features → Palette → Vibe (перевод основным текстом, английский
под спойлером). `PaletteRow` рисует hex-свотчи из EN-канона. Промпт — под спойлером «Portrait prompt
(EN — v20.3 blocks, N chars)», кнопка **Copy prompt** копирует EN-канон не раскрывая спойлер.
🆕 Все секции карточки — спойлеры (клик по шапке), раскрыты по умолчанию; сворачивание не размонтирует
логику (поллинг генерации продолжает работать).
🆕 **Портрет слева**: отдельная всегда видимая кнопка **Assign portrait** под картинкой (вместо hover-оверлея
«Replace») открывает пикер; работает и когда портрета нет. `PortraitImage.onMissing` (ошибка загрузки или
прозрачный 1×1) включает плейсхолдер «No portrait» + янтарную подсказку; сброс по новому URL (`sessionVersion`).
Кнопки: **Generate appearance** (если досье нет) · **Generate portrait** → превью → **Save & assign** ·
**Re-pick expression** (свой спиннер, показывает `expressionReason`) · **Re-roll look** (`force:true`).
🆕 **Save & assign** сплитит `dossier.hair` через `splitHairDescription`: `hairColor` = цветовая часть,
`hairstyle` = стилевая (запятая — основной разделитель формата RANDOM ROLL; эвристика по ключевым словам стрижки).
Флаги и формы ответов — в «📡 API Endpoints»; конвейер генерации — в «🎨 Портреты: конвейеры» → «Конвейер 6».
При смене `portraitPrompt` превью сбрасывается в `stale`, поллинг корректно обрабатывает `status:"idle"`.
Миграция старых досье — см. «🚀 Запуск проекта» (канон расы лечится сам, ручного `forceRace` не требует).
---## 🎨 Portrait Manager: библиотека портретов через UI

**Страница** `/#/portraits`, вход — иконка в шапке главной; тот же компонент работает как пикер назначения
в `PortraitPickerDialog` (открывается кнопкой **Assign portrait** в карточке персонажа). **Клиент**
`client/src/routes/portrait-manager/` (оркестратор + types/constants/helpers + optimize-portrait-png +
🆕 atlas/ + components), `portrait-manager-page.tsx` — обёртка (`default` для роутера, `{ PortraitManager }`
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
Валидация (Zod + `cleanName`, дубль имени → 409) → PNG по байтам (сигнатура/IHDR/IEND, лимит 32 МБ base64) →
подготовка (статик: original + bake 96×80; атлас: lossless as-is) → static rule (≠128×112 → offsets `[0,0]`) →
**эмбеддинг ДО записей** (прокси :5000 недоступен → 502, ничего не сохранено) → PNG + `invalidatePortraitImageCache`
→ вектор в `data/` **и** `seed-data/` → checkpoint → оверлей → `addedAt` → автоэкспорт + `pushToProjects`
(warnings в ответ) → публикация `portrait-library-changed`.

**Update** — rename только при явном `rename:true` (иначе 400 с пояснением); отсутствие портрета → 404.
Rename выполняется первым (`rename-portrait.ts`, отчёт → warnings), дальше всё под **новым** именем.
Картинка опциональна: статик без картинки re-bake из `originals/`, атлас legacy-original снимает; перезапись
только если байты отличаются. Эмбеддинг переиспользуется при неизменном тексте (иначе 502 до записей);
старые векторы обоих gender-типов удаляются, `oldId` переиспользуется. Затем checkpoint + оверлей + автоэкспорт

+ `pushToProjects(name, meta, imageChanged || renamed)` + шина.

**Delete** — оверлей `deleted[]` + in-memory splice → PNG + invalidate → original статика (`removeOriginalPortrait`)
→ векторы из `data/` и `seed-data/` → checkpoint + `addedAt` → автоэкспорт → шина (URL даст 404 → fallback `<User/>`).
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
**полный** JSON (включая 🆕 `hairstyle` — обязательный ключ vision) и **всегда** offsets сервера при успешном
детекте (`keepOffsets` только для `fallback`/`static`), показывает `offsetsSource`; `originalName` не перезаписывает
никогда. Бэкапилл (v4) запускается сам при первом `GET /portrait-manager/list` (один раз на процесс);
`hairstyle` текстовым LLM не добирается — только гигиена и games-pass (см. Конвейер 5).

### 🆕 Build atlas 128×112: офлайн-сборка атласа в досье

Кнопка **Build atlas 128×112** рядом с Fill JSON (в табах Fields и JSON, режимы new/edit). Работает
**полностью офлайн** — ни LLM, ни серверных вызовов; движок и его модули описаны в
«🎨 Портреты: конвейеры» → «Конвейер 7».

Поведение:

- Активна, когда загружена картинка (`editor.previewUrl`), и не идёт загрузка/пик/submit. Для уже-атласа
  подпись «Rebuild the atlas from its main 96×80 frame» — пересборка идёт из кропа main.
- Прогресс показывается в том же status-alert («Loading the portrait…» → «Checking facing…» →
  «Detecting eyes, mouth and fangs…» → «Painting blink / talk / smile frames…» →
  «Fitting the eye/mouth patch windows and assembling the atlas…»).
- Результат уходит в форму **штатным `editor.onFile(File)`** — тот же passthrough, что и у обычной загрузки
  (`preparePortraitPng` читает IHDR → 128×112 → «stored as-is»), превью и `dims` обновляются, AtlasMap
  сразу показывает новую разметку.
- **Offsets берутся из результата сборки** (`res.blinkOffset` / `res.smileOffset`), а не из канонических
  констант: окна патчей подобраны по фактической перекраске, кадры обрезаны по окнам, поэтому
  `вариант == main + патч` и второй линии рта не остаётся.
- В плашке результата: было ли зеркало, координаты окон, предупреждение при покрытии <100%
  (размер патча 32×16 задан движком), подсказка проверить карту и сохранить.
- Кнопки Cancel/Save заблокированы на время сборки; `atlasBusy` отражается в подсказке футера
  («Building the atlas offline — nothing is saved yet»).
- Панель «Static portrait — no offsets» теперь прямо предлагает нажать Build atlas, чтобы превратить
  статик в анимированный атлас.

Сборка **ничего не сохраняет**: решение принимает человек, Save идёт обычным add/update.

### Клиент: поведение

- Фильтры/сортировки **клиентские**, сервер не дёргается: поиск по имени/полу/возрасту/виду/vibe/цветам/одежде/
  меткам; gender, age (`AGE_ORDER`), species через канонический `speciesKey()` (дубли видов свёрнуты,
  пусто и human → `human (incl. unspecified)`), issues-only; сортировки name/gender/age/species/newest/oldest
  (`addedAt`, fallback — mtime PNG). Вид сохраняется в `localStorage` (`portrait-manager-view-v1`).
- **Досье = форма**: просмотр / Edit / New, табы Fields/JSON. JSON строится `formToFullMeta(form)` (все поля,
  включая пустые опциональные и 🆕 `hairstyle`), **submit использует `formToMeta`** (пустые опциональные опускаются).
  🆕 Поле `hairstyle` в блоке Features (под `hairColor`) и в просмотре досье; `describeAppearance` показывает
  «цвет hair — стрижка». Apply to fields применяет имя **как есть**; смена имени → статус `rename pending`,
  Save → «Rename & save». Save возвращает к сетке (`closeDossier()`); в selection после rename делается re-assign.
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
до следующего собственного bump'а компонента (он всегда ≥ target), поэтому коллизии с React нет.

`GET /portrait-library-version?since=<ms>&directory=X.ltproj` → `{ version: <max mtime PNG>, since, count, dirs,
changed[] }`; сканирует библиотеку всегда и `*.ltproj/resources/portraits/` (при `directory` — только этот проект).
Поллинг: только при видимой вкладке, фокус/возврат из background → немедленный poll, первый ответ = базовая линия.

Покрытие: замена в пикере поверх страницы игры и соседняя вкладка — мгновенно; Electron/другой браузер/CLI — ≤5 с;
assign — свой bump + шина; модалка, открытая после замены — MutationObserver.
❌ Не покрыто: портрета раньше не было и карточка показывала `<User/>` — `<img>` в DOM нет; лечится только
подпиской компонента через `useSyncExternalStore`. 🆕 Частично закрыто `onMissing` + кнопкой Assign portrait:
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

### 🆕 FIX «warm failed: picker response timeout» + «powershell exited, code: 1»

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

**Клиент:** `probeServerPortraitPicker()` при монтировании (🆕 **50 с** — под серверный прогрев 45 с, прежние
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
│   ├── engine/title_screen.py + title_{start,main,mode,load,new,extras,save}_state.py
│   ├── engine/game_menus/menu_options.py     # TitleOption / ModeOption + _has_cyrillic
│   ├── events/event_portrait.py              # левые портреты прижаты при создании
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
| `title_main_state.py` | New/Load/Restart/Continue/Extras |
| `title_mode_state.py` | сложность / permadeath / growths |
| `title_load_state.py` | TitleLoadState, TitleRestartState, TitleAllSavesState |
| `title_new_state.py` | TitleNewState, TitleNewChildState, `build_new_game()` |
| `title_extras_state.py` | Options / Credits / Sound Room / Achievements |
| `title_save_state.py` | TitleSaveState (in-chapter), TitleWaitState |

При разбиении исправлен **циклический импорт** `icons → fonts → … → text_renderer → icons`:
`text_renderer.py` импортирует `draw_icon_by_alias` лениво внутри `render_text()` (как в `tagged_text.py`).
`dialog.py` разбит аналогично — подробности в «💬 Диалоги».

---
## 📡 API Endpoints (Backend)

### Games

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/games` | Список игр |
| `GET` | `/games/:nid` | Детали (+ `creationError`, если создание упало) |
| `GET` | `/game-roster?directory=X.ltproj` | `{ units: UnitData[], classes: ClassInfo[], portraits: Record<nid, PortraitMetadata> }` |
| `POST` | `/create-game` | `title`, `originalTitle`, `description`, `narrativeOverview`, `universe`, `tone`, `targetLanguage` |
| `POST` | `/resume-game` | Возобновление incomplete по `gameNid` (пропуск checkpoint'ов); пустой канон вселенной дозаливается детерминированно |
| `POST` | `/generate-next-chapter` | `{ directory, gameNid, chapterPrompt, targetLanguage, nonlinear? }` |
| `POST` | `/regenerate-current-chapter` | То же (снос уровня/событий/stub/suspend → createNextChapter) |
| `POST` | `/draft-chapter-idea` | `{ gameNid, mode: "next"\|"regenerate", chapterPrompt?, targetLanguage?, feedback? }` → `{ draftText, draftTextOriginal, chapterNumber }` |
| `POST` | `/test-chapter-generation` | `{ gameNid }` |
| `POST` | `/delete-game` | Удаление игры |

### Game Actions

| Method | Path | Описание |
|--------|------|----------|
| `POST` | `/run-game` / `/run-editor` | Запуск движка / редактора (fire-and-forget; редактор работает и без глав) |
| `POST` | `/repair-game` | AI-автопочинка багов |
| `POST` | `/translate-locale` | base.pot → po/mo + events.json + translations.json + лор персонажей (`charactersTranslated`) |
| `GET` | `/portraits/:name?unitNid&project&v` | Портрет юнита (см. ниже) |
| `GET` | `/portraits/_class.png?klass&project&v` | Лицо дженерика: icons80, кроп 80×72 по `icon_index` |
| `POST` | `/appearance-dossier` | `{ gameNid, unitNid, targetLanguage?, force?, reroll?, forceRace?, pickExpression? }` |

**`/appearance-dossier` — семантика флагов:** нет снапшота → ролл (LLM); `force`/`reroll` → новый ролл с нуля
(прошлое досье игнорируется, имя расы sticky); снапшот + тот же язык → отдача без LLM + освежение
расы/анатомии/expression/summary/промпта; другой язык → только перевод; `pickExpression` → меняется **только**
`expression` (+ промпт), с `force`/`reroll` не комбинируется; `forceRace` → новый канон расы + применение ко всем
её персонажам. Устаревший канон расы перегенерируется **автоматически** на любом вызове со снапшотом.
Ответ: `{ success, cached, rerolled, seed?, universe?, dossier, dossierTranslated, speciesCanon?, speciesUpdated?,
raceBackfilled, expressionKey?, expressionReason? }`. Подробности — «🎭 AI-досье внешности».

**`universe` в запросах.** Клиент вселенную не «доказывает»: сервер резолвит сам (`resolveUniverse`: явное имя →
детект по концепту/миру/тону → custom → null) и пишет в `worldSummary.universe`. Хранится в JSON-блобе →
миграции БД нет; старые игры получают lazy-бэкфилл при первой генерации главы или любом действии с досье.
Скоупы и правила — «🧠 AI Pipeline».

### Vision-чат прокси: `/v1/vision/chat/completions`

Отдельный эндпоинт на импортированном Flask app (`mantella_deepseek/src/vision_chat.py`, маршрут регистрируется
импортом в `main.py`). Обычный `/v1/chat/completions` картинки не умеет — prompt_builder схлопывает content-парты.

```text
POST { model?, system?, prompt?, images: [dataUrl | {name, dataUrl}], response_format? }
(или OpenAI messages с content-партами type=image_url)
▼ проверки: auto_mode ON (409) · browser ready + авторизован (503) · модель-селектор = qwen (409 wrong_model)
  · чат не занят (409 busy) · ≤4 картинок и ≤16 МБ каждая (400)
▼ прикрепление ПО ОДНОМУ файлу, цепочка стратегий:
  1 clipboard-paste (JS ClipboardEvent + DataTransfer(File))
  2 drag-drop (JS dragenter/dragover/drop)
  3 clipboard-paste (OS: PowerShell WinForms Clipboard::SetImage + Ctrl+V)
  4 menu-plus-upload («+» div.mode-select-open → «Загрузить вложение»)
  5 input[type=file] (set_input_files — последний шанс)
▼ верификация ПОСЛЕ КАЖДОГО файла: счётчик div.vision-item-container / img.vision-item-image + имя из
  alt/title/aria-label + «загрузка ещё идёт»; хвосты прошлой попытки снимаются кнопкой «Удалить файл»
  ДО начала; дубликаты по имени не добавляются
▼ отправка manager._send_once + валидация structured output по схеме клиента + 1 ретрай с повторным прикреплением
▼ OpenAI-совместимый chat.completion; картинки НЕ логируются никогда
Ошибки: 400 no_images/invalid_image · 409 auto_mode_off/wrong_model/busy · 429 quota_exhausted ·
        502 invalid_structured_output · 503 browser_not_ready/browser_automation_failed
GET — probe: { ready, vision_model, auto_mode, max_images, max_image_mb, attach_strategies, attach_verify, hint }
```

Потребитель: `gen-portrait-metadata-from-image.ts` (Fill JSON). Требования: модель **qwen**, авто-режим,
браузер авторизован в chat.qwen.ai.

### Portrait Manager

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-manager/list` | Флаги `hasImage` / `hasVector` / `inTsSource` / `inCheckpoint` + `addedAt` / `imageMtimeMs`; мержит checkpoint + TS + оверлей; `staticPortrait` из IHDR. Планирует бэкапилл (раз на процесс, через 5 с) |
| `POST` | `/portrait-manager/add` | `{ metadata, imageBase64 }` — см. инварианты Add в «🎨 Portrait Manager» |
| `POST` | `/portrait-manager/update` | `{ originalName, metadata, imageBase64?, rename? }` — rename только с `rename:true`, картинка опциональна |
| `POST` | `/portrait-manager/delete` | `{ originalName }` — PNG + original статика + векторы + checkpoint; копии в проектах не трогаются |
| `POST` | `/portrait-manager/auto-frame` | `{ imageBase64 }` → `{ blinkingOffset, smilingOffset, blinkSource, mouthSource, notes }`; только 128×112 (статик → 400); фолбэк — канонические (24,24)/(16,40), не нули |
| `POST` | `/portrait-manager/fill-json` | `{ imageBase64, originalName? }` → `{ success, metadata (вкл. hairstyle), filled[], atlas, staticPortrait, width, height, imageCount, blinkingOffset, smilingOffset, offsetsSource: "auto-frame"\|"fallback"\|"static", note, warnings[] }`. Ничего не сохраняется |
| `POST` | `/portrait-manager/backfill-metadata` | `{ portraitsUpdated, vectorsRefreshed, gamesUpdated, charactersUpdated, chunks, remaining, hairstyleCleaned }` |
| `GET` | `/portrait-manager/image?name=X` | Сырой PNG без кропа, `no-store`; `&crop=1` — кадр 96×80 **только для атласа**, статик целиком |
| `POST` | `/portrait-manager/pick-file` | OS-диалог → `{ canceled, filePath, fileName, base64 }`; `?probe=1` — готовность; busy → 409; non-Windows → `{ unsupported:true }`. 🆕 Прогрев тёплого PowerShell — 45 с с ретраями, клиентский probe ждёт 50 с |
| `POST` | `/portrait-manager/assign` | `{ directory, gameNid, unitNid, portraitName }` → PNG в проект + portraits.json + units.json + БД |
| `POST` | `/portrait-manager/generate` | `{ gameNid, unitNid, reroll? }` → промпт **сервером** → прокси `/v1/images/generations` (`qwen-image`, `size: "1024x768"`, прокси size игнорирует) → `{ imageBase64, width, height }`; повтор при running-job → `{ running:true }` |
| `GET` | `/portrait-manager/generate-result?gameNid&unitNid` | `{ status: idle\|running\|done\|error, imageBase64?, width?, height?, error?, stale? }`; job-кэш → дисковый `data/generated-portraits/`. `stale:true` + `idle` = результат по прежнему `promptHash` |

🆕 **Сборка атласа — БЕЗ эндпоинта.** Кнопка **Build atlas 128×112** работает целиком в браузере
(`client/src/routes/portrait-manager/atlas/`): офлайн-детектор лица, живописцы кадров, анти-мыло, кейинг
в точный COLORKEY, подбор окон патчей. Результат — обычный PNG-файл, который уходит в форму штатным
`onFile` и сохраняется через `add`/`update` (атлас 128×112 → lossless as-is). Ни LLM, ни прокси,
ни новых роутов; подробнее — «🎨 Портреты: конвейеры» → «Конвейер 7».

### Portrait Live Refresh и Progress

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-library-version` | Max mtime PNG библиотеки и копий проектов; query `since`, `directory`; ответ `{ version, since, count, dirs, changed[] }` |
| `GET` | `/generation-progress?gameNid=X` | `{ progress: { step, message, error? } }`; `step: -1` + `error: true` = провал |
| `GET` | `/game-creation-progress?gameNid=X` | То же для создания игры (шаги 0–7) |

---

## 🎯 GET /portraits — детальная логика

**Ветка 0 (class icons):** `?klass=` → classes.json проекта (кэш по mtime) → `icon_nid` / `icon_index` → лист
`resources/icons80/<icon_nid>.png` (скан всех проектов, запрошенный первым) → кроп `(idx0*80, idx1*72, 80, 72)`
→ ETag/304; не найдено → прозрачный 1×1.

**Именованные портреты:**

1. **Резолв имени:** при `?project=` читается `units.json` **этого** проекта → `portrait_nid`; юнита там нет
   (или `project` не передан) → фоллбэк-скан остальных `*.ltproj`. Иначе имя из URL.
2. **Поиск PNG:** 🥇 запрошенный проект → 🥈 `server/assets/portraits/` → 🥉 другие `*.ltproj` → прозрачный 1×1.
   Без project-scoping чужая старая копия того же имени перекрывала свежую («залипший портрет»).
3. **Кроп:** IHDR → 96×80 из (0,0) **только если размер ровно 128×112**. Любой другой размер = статик → целиком
   (в библиотеке статики уже запечены в 96×80).
4. **Кэш:** `ETag = "<mtime>-<size>-<pathHash>"` (хэш пути не даёт разным копиям одного имени ложный 304),
   `Cache-Control: no-cache, must-revalidate, max-age=0`, 304 при `If-None-Match`.

🆕 Прозрачный 1×1 (портрет не найден) клиент детектит через `PortraitImage.onMissing` (`naturalWidth/Height ≤ 1`)
и показывает «No portrait» + кнопку Assign portrait, а не пустую рамку.## 🧠 AI Pipeline: создание игры (Вариант B)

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
## 💾 Уровни кэша главы и восстановление после ошибок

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
### C:\fe-infinity-lt-clone\fe-infinity-lt\docs\parts\11-db-types.md

## 🗄️ База данных (SQLite)

**Файл:** `server/db/games.ts` — одна запись на игру, вложенные сущности лежат JSON-блобами.

```json
{
  "nid": "orc-warlord-cycle",
  "title": "Цикл Орочьего Варлорда",
  "originalTitle": "Orc Warlord Cycle",
  "directory": "_orc-warlord-cycle.ltproj",
  "description": "...",
  "narrativeOverview": "полный концепт пользователя",
  "tone": "Comedic, Epic Adventure",
  "chapters": [],
  "characters": [],
  "usedPortraits": [],
  "deadCharacters": [],
  "worldSummary": {
    "worldName": "...",
    "description": "...",
    "universe": "Warhammer 40,000",
    "worldName_translated": "...",
    "description_translated": "..."
  },
  "initialGameIdea": {
    "backstory": "...",
    "characterIdeas": [],
    "plotDirections": [],
    "additionalNotes": "..."
  },
  "previousChapterMusic": [
    [
      "memories-of-green"
    ]
  ],
  "createdAt": "2026-12-07T10:00:00Z"
}
```

- **`nid` / `directory`** из `originalTitle` через `sluggify()`; `title` — на языке пользователя.
- **`narrativeOverview`** (TEXT-колонка) — источник правды для `genWorldSummary` / `genInitialGameIdea`
  и **постоянный blueprint кампании** для `genChapterIdea` (нарезка на этапы). Блок «Story Overview» (спойлер).
- **`worldSummary.universe`** — канон сеттинга, **перезаписывается сервером** поверх ответа LLM. Живёт внутри
  JSON-блоба → **новой колонки и миграции нет**; старые игры получают lazy-бэкфилл (без LLM).
- **Checkpoint'ы фазы 1** пишутся сразу после каждого шага — основа Resume.
- **`chapters[].level.units`** — все юниты, включая дженериков (`klass`, `faction`, `level`, `team`,
  `starting_items`, `generic:true`); ростер Generic Forces строится прямо из БД.
- **`chapters[].enemyFaction`** — nid/name/desc/icon_nid; **`chapters[].idea`** — полная `ChapterIdea`.
- **`characters[]` — снапшот на момент генерации:** `unitData` / `portraitMetadata` могут расходиться с живым
  `units.json`. Отображение лечится гидратацией через `/game-roster`; сама БД гидратацией не перезаписывается —
  остаётся каноном для следующих глав.
- **Канон персонажа — только `characterIdea`.** `appearanceDossier` — снапшот последнего ролла; при
  `force`/`reroll` отбрасывается целиком. Исключения: `race` (sticky) и `raceTraits` (копия канона расы).
  Семантика полей — «🎭 AI-досье внешности».
- **`portraitPrompt` — не источник правды:** пересобирается `normalizeGameDossiers` при каждом чтении игры.
- **`/portrait-manager/assign` обновляет БД сам**; после rename `usedPortraits` / `portraitMetadata` освежаются
  ближайшим assign. **Бэкапилл (v4)** добирает `species` / `facialExpression` / `skinColor` из досье и
  🆕 `hairstyle` из стилевой части `dossier.hair`, `insertGame` только при изменениях.
- **`deadCharacters`** сервер пишет как `{name, role}`; клиент резолвит tolerant
  (`characterNid || name || firstName`). `introducedInChapter` пишет `mergeCharacters`.

---

## 📊 Ключевые типы (TypeScript)

Серверные схемы и константы — источник правды. Клиентские зеркала (`Game`, `Chapter`, `CharacterIdea`
с индексной сигнатурой, `ClassInfo`, `GameRoster`, `PortraitEntry`, `PortraitSelectionTarget`, `FormState`,
`DossierEditorApi`, `AutoFrameResponse`, `FillJsonResponse`) живут в `client/src/types/game.ts` и
`client/src/routes/portrait-manager/types.ts` — здесь не дублируются.

```typescript
// ── ai/types/world-summary.ts
interface WorldSummary {
  worldName: string; description: string;
  universe?: string;                       // канон сеттинга, фиксируется сервером
  worldName_translated?: string; description_translated?: string;   // display-only
}
// ── ai/universe-canon.ts (чистый модуль)
type UniverseKey = "warhammer40k" | "warhammerFantasy" | "ageOfSigmar" | "fireEmblem" | "fallout"
  | "starWars" | "starTrek" | "tolkien" | "cyberpunk" | "dnd" | "warcraft" | "souls"
  | "massEffect" | "halo" | "custom" | "generic";
type CanonScope = "world" | "cast" | "species" | "appearance" | "chapter";
interface UniverseCanon {
  key: UniverseKey; label: string;         // label → worldSummary.universe
  test: RegExp;                            // маркеры детекта
  species: string; cast: string; gear: string; palette: string; forbidden: string;
}
// ── ai/types/initial-game-idea.ts (characterIdeas.min(3))
interface InitialGameIdea {
  backstory: string; backstory_translated?: string;
  characterIdeas: CharacterIdea[];         // 4–7, ОБЯЗАТЕЛЬНО с 'ally', БЕЗ 'boss'
  plotDirections: string[]; plotDirections_translated?: string[];
  additionalNotes?: string; additionalNotes_translated?: string;
}
// ── ai/types/character-idea.ts
interface CharacterIdea {
  firstName: string; fullName: string;
  gender: "male" | "female";
  age: "child" | "young adult" | "mature adult" | "elderly";
  personality: string; affinity: Affinity; classDirection: string;
  backstory: string; firstSeenAs: FirstSeenAs;
  role?: string;                           // нарративная роль (не класс и не firstSeenAs)
  physicalDescription: string; inGameDescription: string; deathQuote: string;
}
// describe схемы НЕ говорит «Must be human» — вид задаётся каноном вселенной и лором.
// ── ai/types/chapter-idea.ts
interface ConceptBeat {
  beat: string;
  kind: "scene" | "character" | "mechanic" | "setting" | "reward" | "tone";
  where: "intro" | "battle" | "outro" | "battleBeat" | "cast" | "initiationTrial";
  status: "covered" | "adapted" | "dropped";
  note?: string;                           // причина для adapted/dropped
}
interface BattleBeat {
  nid: string;                             // "first_trophy"
  when: "battle_start" | "turn" | "after_combat" | "enemy_death";
  turn?: number;                           // только при when="turn"
  participants: string[];                  // firstNames
  scene: string;                           // 1–3 предложения
  itemAction?: "none" | "give" | "take"; itemNid?: string; itemOwner?: string;
}
interface InitiationTrial { mentorFirstName: string; description: string;
  where: "intro" | "battle" | "outro"; outcome: string }
interface CastOverride { firstName: string; firstSeenAs: FirstSeenAs; reason: string }
interface LoadoutPolicy { weaponlessStart?: string[]; scavengeWeaponInBattle?: boolean }
interface EconomyPolicy { currency?: "gold"|"teeth"|"none"; grantMoney?: number;
  openMarket?: boolean; convoy?: boolean }
type VictoryCondition = "defeat_boss" | "rout_all_enemies" | "survive_turns"
  | "protect_unit" | "seize_tile" | "reach_tile";
interface ChapterIdea {
  title: string; intro: string; battle: string; outro: string;
  boss: CharacterIdea;                     // firstSeenAs='boss'
  newPlayableUnits?: CharacterIdea[]; newNonBattleCharacters?: CharacterIdea[];
  enemyFaction: EnemyFaction;              // nid, name, desc, icon_nid
  endOfChapterChoice?: { displayText: string; options: string[] };
  conceptBeats?: ConceptBeat[]; battleBeats?: BattleBeat[];
  initiationTrial?: InitiationTrial; castOverrides?: CastOverride[];
  campaignStageIndexes?: number[];
  victoryCondition?: VictoryCondition; surviveTurns?: number;
  loadoutPolicy?: LoadoutPolicy; economyPolicy?: EconomyPolicy;
  displayTranslation?: ChapterDisplayTranslation;   // display-only
}
// ChapterIdeaWithTranslationSchema = ChapterIdeaSchema.extend({ displayTranslation: …optional() })
// ChapterDisplayTranslation: полные title/intro/battle/outro + boss{role,personality} + enemyFaction{name,desc}
// + массивы по firstName для новых персонажей + endOfChapterChoice + battleBeats{nid,scene}
// + initiationTrial + castOverrides{firstName,reason} + conceptBeats{beat,note}. Имена не переводятся.
// ── ai/gen-chapter/types.ts
interface GenChapterParams {
  projectNameEndingInDotLtProj?: string;   // для resolveKlassNid
  worldSummary; tone; chapterNumber;
  initialGameIdea?: InitialGameIdea;       // incomplete-игра живёт без начальной идеи:
  // база { backstory:"", characterIdeas:[], plotDirections:[] }
  usedPortraitsSoFar?; existingCharacters?; existingChapters?;
  allDeadCharacters?; newlyDeadThisChapter?; choiceQuestion?; playerChoice?;
  onProgress?; previousChapterMusic?; chapterPrompt?; nonlinear?: boolean;
  approvedIdea?: ChapterIdea;              // утверждённый драфт (явный обход store)
}
interface GenChapterResult { chapter: Chapter; usedPortraits: string[]; musicToCopy: string[] }
// ── кэши
interface LlmCacheContext { gameNid: string; chapterNumber: number;
  promptKey: string }                      // trim(chapterPrompt) + [linearity:linear|nonlinear]
interface ApprovedDraft { projectName: string; chapterNumber: number; idea: ChapterIdea;
  draftTextOriginal: string; draftText: string; narrativeOverview?: string; savedAt: string }
// ── types/portraits/portrait-metadata.ts
interface PortraitMetadata {
  originalName: string;
  gender: "male" | "female";
  age: "child" | "young adult" | "mature adult" | "elderly";
  species?: string; skinColor?: string;    // отсутствие species читатели трактуют как "human"
  hairColor: string;
  hairstyle?: string;                      // 🆕 стрижка ОТДЕЛЬНО от цвета (2–6 слов; "bald"/"covered")
  eyeColor: string; vibe: string; clothing: string;
  headgear?: string; facialHair?: string; accessories?: string; distinctiveFeatures?: string;
  facialExpression?: string;               // что делает лицо (2–6 слов); в эмбеддинг только при наличии
  blinkingOffset: [number, number]; smilingOffset: [number, number];
  staticPortrait?: boolean;                // выводится сервером из размера PNG (≠128×112)
}
// Save & assign сгенерированного портрета: eyeColor="dark", headgear=dossier.accessories,
// hairColor/hairstyle = splitHairDescription(dossier.hair) (цвет + стрижка отдельно).
// ── types/character/unit-data.ts
type WeaponExperience = [boolean, number, number];   // [Usable, Starting Exp, Max Exp=251]
// ранги: E=1, D=31, C=71, B=121, A=181, S=251
interface UnitData {
  nid: string; name: string; desc: string;
  variant: string | null;                  // null = male, "Female" = female
  level: number; klass: string; tags: string[];    // Boss tag у боссов
  bases: StatValues; growths: StatValues;
  starting_items: [string, boolean][];
  wexp_gain: Record<string, WeaponExperience>;
  affinity: Affinity | null; portrait_nid: string;
  stat_cap_modifiers?: Record<string, number>;
}
// ── ai/types/appearance-dossier.ts
// LLM-схема = 14 визуальных полей (без portraitPrompt); полный тип добавляет промпт.
interface AppearanceDossier {
  summary: string;
  race?: string;                           // лор → прошлый снапшот → LLM один раз (sticky)
  raceTraits?: string;                     // ДОСЛОВНАЯ копия RaceDossier.anatomy (≤240 симв.)
  face: string;
  expression?: string;                     // "ИМЯ БЛОКА — read"; блок под характер, read видовой
  build: string; skin: string; hair: string;   // hair = "цвет, стрижка" (RANDOM ROLL)
  eyes: string;                            // ТОЛЬКО посадка (глаза залочены: тёмный круг без бликов)
  clothing: string;
  accessories: string;                     // ТОЛЬКО headwear
  distinctiveFeatures: string;             // метки на ПРАВОЙ скуле/виске, вне глаз
  palette: string;                         // 6–8 записей "#RRGGBB name"; всего 14 цветов в кадре
  vibe: string;
  portraitPrompt: string;                  // детерминированный блочный EN-канон v20.3
}
const APPEARANCE_DOSSIER_FIELDS = 14;      // prompt не переводится
// ── ai/portrait-expression-library.ts
type ExpressionKey = "BURNING_FURY" | "DEAD_EMPTINESS" | "SORROWFUL_COLD_RESOLVE"
  | "CONTENTED_SATISFACTION" | "FEROCIOUS_BATTLE_GRIN" | "CUNNING_GREEDY_SMIRK"
  | "PROUD_CONTEMPT" | "NERVOUS_FEAR";
type RaceFamily = "human"|"ork"|"goblinoid"|"undead"|"daemon"|"construct"|"beast"|"other";
interface ExpressionBlock {
  key: ExpressionKey; name: string;        // name → "EXPRESSION — NAME:"
  short: string; shortNoTusks?: string;    // видовой read для безклыких видов
  block: string;                           // brows/mouth/jaw/narrative + STRICTLY FORBIDDEN (без носа)
  gaze: string; mood: string; moodSource: string;
  showsTeeth: boolean; mouthOpen: boolean; bestFor: string;
}
// ── ai/types/race-dossier.ts
const RACE_CANON_REV = 2;                  // ниже = запись устарела
interface RaceDossier { race: string; anatomy: string }   // anatomy ≤~30 слов / 240 симв.
interface RaceDossierEntry {
  race: string; key: string;               // key = raceKeyOf(race)
  dossier: RaceDossier; translated?: Partial<RaceDossier>; lang?: string;
  updatedAt: number;
  universe?: string | null;                // undefined = legacy → не доверяем
  canonRev?: number;
}
// ── ai/build-portrait-prompt.ts
PORTRAIT_PROMPT_MAX_CHARS = 6400;
GENERATION_KEY_HEX = "#80A080";
PORTRAIT_ART_W = 96;   PORTRAIT_ART_H = 80;      // игровой кадр библиотеки (bake)
PORTRAIT_GEN_W = 1024; PORTRAIT_GEN_H = 768;     // канвас генерации 4:3 1K
interface PortraitPromptContext {
  tone?; worldName?; worldDescription?; maxChars?; age?; gender?; race?;
  role?; klass?; gameNid?; raceDossier?;         // @deprecated: принимаются и игнорируются
}
// ── portrait-processing/canonical-species.ts (+ клиентское зеркало speciesKey/speciesLabel)
canonicalSpecies(raw?): string             // орфография/подвиды → один ключ; пусто → "human"
isHumanSpecies(raw?): boolean
// ── Character
interface Character {
  characterIdea: CharacterIdea; unitData: UnitData; portraitMetadata: PortraitMetadata;
  introducedInChapter?: number;
  characterIdea_translated?: Partial<CharacterIdea>; characterIdea_translated_lang?: string;
  appearanceDossier?: AppearanceDossier;
  appearanceDossier_translated?: Partial<AppearanceDossier>; appearanceDossier_lang?: string;
}
// ── types/events/event.ts
interface Event {
  name: string; trigger: TriggerEnum; level_nid: string | null;
  condition: []; commands: []; only_once: boolean; priority: number;
  _source: string[];                       // 🔑 движок исполняет именно это
  _source_original?: string[];             // английский канон
  _translations?: Record<string, string[]>;
}
// ── клиентские союзы, важные для контрактов API
type OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical";
type FillJsonOffsetsSource = "auto-frame" | "fallback" | "static";
```

---## 🎮 Incomplete Games System

**Игра incomplete, если `chapters.length === 0`.**

| Тип | Условие | Цвет | Отображение |
|-----|---------|------|-------------|
| **Interrupted** | `!worldSummary \|\| !initialGameIdea` | 🟡 | «Incomplete — creation was interrupted» + **Resume Creation** |
| **Awaiting first chapter** | `!!worldSummary && !!initialGameIdea` | 🔵 | «Ready — generate first chapter to play» + **Generate Prologue** |

`games-grid.tsx` — подпись под карточкой; `GameDetailActions.tsx` — AlertCircle (amber) / Sparkles (blue);
`WorldLorePanel.tsx` — подсказка «resume creation to continue» либо бейдж **Pre-prologue**;
LT Maker открывает проект без глав, Test-экшены выключены.

**Polling создания** (`useGameDetail.ts`) считает создание завершённым при любом из: `chapters.length > 0`
(старый flow) или `initialGameIdea && worldSummary && chapters.length === 0` (Вариант B).
Затем `navigate(/games/:nid, { replace: true })` + `window.location.reload()`.

---

## 👥 Characters Panel Grouping

| Секция | Цвет | Критерий |
|--------|------|----------|
| ⭐ Protagonist | жёлтый | `unitData.nid === level.party` последней главы |
| 🟦 Main Party | синий | `firstSeenAs === "ally"` |
| 🟩 Allies & NPCs | зелёный | `"allied NPC"` / `"non-playable character"` |
| 🟥 Enemies & Bosses | красный | `"boss"` / `"enemy non-boss"` |
| 💀 Fallen | серый | есть в `deadCharacters` (tolerant: `characterNid \|\| name \|\| firstName`) |
| 🟧 Generic Forces | оранжевый | дженерики, группа `klass\|faction\|team`, ×N + Lv. X–Y |
| ⬜ Other Units | slate | именованные юниты уровней, которых нет в `game.characters` |

**5-level fallback протагониста:** `level.party` → первый `ally` в `chapters[0].newCharacters` → первый `ally`
среди всех → первый из `initialGameIdea.characterIdeas` → первый персонаж списка.
Персонажи дедуплицируются по nid и гидратируются из `/game-roster`; `Wall*` / `Snag*` в ростер не попадают;
gender-фильтр только для персонажей. Агрегация, ролл внешности и кнопки — «🪖 Ростер всех юнитов».
🆕 Панель и каждая секция таблицы — сворачиваемые спойлеры (клик по шапке, шеврон, счётчики в шапке);
по умолчанию раскрыты. Story Overview и World & Lore — тоже спойлеры (см. «1. Frontend»).

---

## 🌐 Slug / NID: не-ASCII названия

`sluggify()` выбрасывает не-ASCII (русский title дал бы `_-`), поэтому клиент передаёт **два названия**:
`title` (UI, любой язык) и `originalTitle` (английский, для slug/NID/пути).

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
#   --watch-exclude: автоэкспорт портретов НЕ рестартит сервер
#   --allow-all обязателен: нативный пикер спавнит powershell.exe (Deno.Command)
#   🆕 прогрев пикера идёт ПОСЛЕ serve() (server.ts), а не на импорте routes/index.ts

# Терминал 2 — Frontend (Vite, HMR)
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npm run dev            # http://localhost:5173

# Терминал 3 — Mantella Proxy (chat + embeddings + images + vision)
cd P:\Users\Alexey\Desktop\mantella_deepseek
python main.py         # Flask http://127.0.0.1:5000
#   модель-селектор = qwen, авто-режим включён, браузер авторизован в chat.qwen.ai
```

⚠️ Движок и редактор на Windows запускаются embedded-питоном `electron\python_embed\python.exe`
(pygame-ce 2.3.2), **не `.venv`** — см. «🛠️ Шрифтовая тулза».

🆕 Ожидаемая последовательность консоли после старта (пикер здоров):

```text
Listening on http://localhost:8000/
[portrait-picker] spawning warm powershell picker…
[portrait-picker] warm powershell picker READY (1237 ms)
```

`warm failed` / `exited, code: 1` больше не должны появляться при обычном старте; при медленной машине
прогрев ретраится (`warm attempt N failed (retrying)`), и в худшем случае пишет
`warm gave up — the picker will start on demand` — сервер и библиотека при этом работают.

### Deno-таски и CLI (из `server/`)

| Команда | Назначение |
|---------|------------|
| `deno task server` | Dev-сервер с автоперезагрузкой |
| `deno task portraits:export-ts` | Ручной экспорт оверлея в TS (обычно не нужен — есть автоэкспорт) |
| `deno task portraits:sync-projects` | Массовая раскатка портретов во все `*.ltproj` |
| `deno task portraits:backfill-metadata` | Ручной добор `facialExpression` / `skinColor` / `species` + гигиена `hairstyle` (v4) |
| `deno run --allow-all portrait-processing/optimize-portrait-png.ts [name] [--no-key] [--no-bake]` | Статики re-bake в 96×80 из `originals/`, атласы lossless as-is |
| `deno run --allow-all portrait-processing/repair-portrait-refs.ts [--dry-run] [project.ltproj]` | Починка PNG ↔ portraits.json ↔ units.json, регистрация сирот |
| `deno run --allow-all portrait-processing/auto-frame-portrait.ts [path.png]` | Прогон детекта offsets с печатью источников |
| `deno check ai/universe-canon.ts ai/portrait-expression-library.ts ai/types/appearance-dossier.ts ai/types/race-dossier.ts ai/race-dossier-store.ts ai/build-portrait-prompt.ts ai/gen-appearance-dossier.ts ai/gen-race-dossier.ts routes/appearance-dossier.ts routes/portrait-manager-generate.ts routes/portrait-manager-fill-json.ts portrait-processing/backfill-portrait-metadata.ts portrait-processing/canonical-species.ts portrait-processing/auto-frame-portrait.ts` | Проверка типов конвейера внешности после правок |

🆕 Модули офлайн-сборки атласа (`client/src/routes/portrait-manager/atlas/**`) — **клиентские**:
их собирает Vite/esbuild, `deno check` к ним не применяется. Порты живописцев помечены `// @ts-nocheck`
(дословный порт выверенного движка), публичные типы — в `auto-atlas.ts`.

**Миграция старых досье** — не deno-task, а HTTP: **A** любой `POST /appearance-dossier` со снапшотом
(освежение расы/анатомии/expression/summary) → **B** `{ pickExpression:true }` на персонажа → **C** проверка
`distinctTraits=1` и «имя блока в досье == `EXPRESSION — NAME:` в промпте». Канон расы лечится сам;
`forceRace:true` — только для принудительной перегенерации. Если в лоре нет ни слова о виде — нужен один
**Re-roll look** (LLM назовёт вид один раз, дальше sticky).

---

## 📝 Логи

**Backend:** `server/_logs/ltproj/0.log` (pretty-print JSON), контекст —
`setCurrentLogger({ projectName, chapterNumber })`.

```powershell
python C:\fe-infinity-lt-clone\read-logs.py "portrait,fallback,embedding,error" 30
```

**Фильтры:** `portrait`, `fallback`, `embedding`, `error`, `similarity`, `chapter`, `translate`, `klass`,
`approved-draft`, `reconcile`, `battle-beats`, `cast-allegiance`, `concept-coverage`, `appearance-dossier`,
`race-dossier`, `portrait-generate`, `universe`, `fill-json`, `backfill`, `vision`.

Опорные сообщения (что искать при разборе):

```text
кэш / resume:      Resuming from saved generated chapter — skipping LLM generation
                   [generateStructuredData: <fn>] Resumed from cache — skipping LLM call
                   … LLM returned null for N optional field(s) — normalized to omitted keys
                   … Identical call already in flight — joining it instead of a new LLM request
драфт / верность:  Using approved chapter draft — skipping second LLM draft
                   [approved-draft] Blueprint was edited by the user — re-drafting from text
                   [genChapterIdea] Draft attempt N/3 failed fidelity checks
                   [battle-beats] Compiled in-battle moments / [write-chapter] Restored level integrity
переводы:          Translation failed — continuing with English only
                   [append-events] Applied "<lang>" translation to _source for N event(s)
                   [translate-locale] Engine UI: all N strings already cached — no LLM call
классы / портреты: [resolve-klass] Unknown class "X" for <unit> -> fallback "Y" (role=…)
                   [get-portrait] ✓ Serving: <name>.png (from <project>) / 🖼️ Static portrait — served as-is
внешность:         Universe canon resolved / backfilled for game { gameNid, universe }
                   [appearance-dossier] rolled a new look for <name> (seed=…, race=…, universe=…,
                     expression=<KEY>(character-fit|fallback), lore constraints=N)
                   [appearance-dossier] expression re-picked for <name>: <KEY> — <reason>
                   [appearance-dossier] species canon "<Race>" refreshed (stale/legacy cache) → applied to N
                   [race-dossier] Shared species anatomy "<Race>" ready (universe=…, rev=2)
                   [portrait-generate] <unit>: WxH (aspect …, want 1.333), N KB, prompt N chars (cached)
библиотека:        [portrait-library] overlay applied / auto-exported all-portrait-options.ts
                   [portrait-optimize] … protected N px / dropped redundant original
                   [portrait-rename] "<old>" → "<new>" (N vector(s), M project(s))
                   [portrait-repair] + PNG restored / ~ broken PNG replaced / • orphan registered
                   [portrait-fill-json] atlas|static WxH, M field(s) (attempt K) / auto-frame failed: …
                   [portrait-backfill] done: N portrait(s), H hairstyle(s) cleaned, M vector(s), K game(s) / L character(s)
пикер:             [portrait-picker] spawning warm powershell picker…
                   [portrait-picker] warm powershell picker READY (N ms)
                   [portrait-picker] warm attempt N failed (retrying): … / warm gave up — …on demand
                   [portrait-picker] pick requested, initial dir: … / dialog opened — waiting for user selection
                   [portrait-picker] picked: <path> (N bytes) / pick canceled
                   [portrait-picker] powershell stopped (server reset)   ← ожидаемый kill, не падение
                   [portrait-picker] powershell exited, code: N          ← неожиданная смерть ребёнка
                   [portrait-picker][powershell] <stderr>                ← дренаж stderr дочернего PS
```

⚠️ Несколько вызовов `genAppearanceDossier` в прокси — **не дубли**: у каждого свой `ROLL SEED`.
`genRaceDossier` и `pickCharacterExpression` дедупятся нормально.

Прокси (консоль mantella_deepseek): `image_gen: картинка готова за Nс` / `скачано N байт`;
`vision_chat[<strategy>]: <file> прикреплён (count=…)` / `все N вложения на месте` /
`=== ДИАГНОСТИКА VISION-ПРИКРЕПЛЕНИЯ ===`. **Base64 и data URL картинок не логируются никогда.**

Диагностика шрифтов движка — `LT_FONT_DEBUG=1` (строки `FONT …` + дампы глифов в `font_debug/`).

🆕 **Офлайн-сборка атласа серверных логов не пишет** (всё в браузере). Диагностика возвращается
в `AutoAtlasResult.notes` и показывается в плашке досье:

```text
Background rgb(R,G,B) keyed to the engine COLORKEY #80A080 (N px, M edge px decontaminated).
Source has no flat border background — only transparent pixels were keyed to #80A080.
Strict keying fallback was used to protect the character's own colors.
N near-key pixels pushed away from #80A080 (no holes in the body).
Eye patch covers X/Y repainted px (32×16 is the engine's patch size).
Mouth patch covers X/Y repainted px (32×16 is the engine's patch size).
```

Ошибки детекта («could not find a full face (both eyes + mouth)») — тоже клиентские, в alert досье.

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
🆕 `build-portrait-embedding-text` дописывает `Hairstyle: …` отдельной строкой в самом конце и только при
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

**Персонажи:** ростер всех юнитов с гидратацией; досье = снапшот случайного ролла (14 полей) под каноном
вселенной и жёсткими указаниями лора; раса sticky, видовая анатомия — общий франшизный канон; выражение
под характер из 8 залоченных блоков (+ точечный Re-pick); детерминированный блочный промпт v20.3
(бюст-онли 4:3 1K, залоченные глаза, 14 тонов, фон #80A080), пересобирается при чтении игры.

**Портреты:** менеджер с rename сквозь проекты и векторы, Fill JSON из картинки (vision, включая `hairstyle`),
бэкапилл полей (v4) с гигиеной `hairstyle`, нативный OS-пикер (тёплый PowerShell, прогрев после старта HTTP
с ретраями); атлас 128×112 lossless as-is, статик bake 96×80 + оригинал; content-driven offsets с указанием
источника; 🆕 **офлайн-сборка атласа кнопкой Build atlas** (детектор лица, моргание/разговор/улыбка,
анти-мыло с палитрой исходника, кейинг в точный COLORKEY, окна патчей по фактической перекраске —
без второй линии рта, увеличенное мини-лицо); генерация через прокси с job-кэшем и дедупом;
живое обновление без F5; лица дженериков — иконки классов; отдельная всегда доступная кнопка
**Assign portrait** и детект отсутствующего портрета (`onMissing` / «No portrait»).

**UI:** сворачиваемые спойлеры страницы игры (Story Overview, Characters, роль-группы, World & Lore) и секций
карточек персонажа/юнита; причёска (`hairstyle`) хранится отдельно от цвета волос и участвует в эмбеддинге.

**Локализация:** канон English + display-only копии (мир, идея, глава, лор, досье); перевод событий в `_source`;
UI-строки движка с дисковым кэшем.

**Надёжность:** три уровня кэша главы + дисковый канон расы; null-salvage, коррекционные ретраи, in-flight
dedup, `Promise.allSettled`; прогресс с heartbeat и resume; repair CLI и `assertLevelIntegrity`.

**Движок и десктоп:** кириллица через TTF-фоллбэк (cap ≤ 7), читаемое меню, flow-автопагинация диалогов,
5 новых speak-стилей; редактор переживает проект без глав и статичные портреты; Electron с embedded Python.