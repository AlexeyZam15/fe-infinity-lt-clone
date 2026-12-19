# Project Structure Documentation

## Root Directory Overview

```text
C:\fe-infinity-lt-clone\fe-infinity-lt\
├── client/                  # Frontend: React + Vite + TypeScript
├── server/                  # Backend: Deno + TypeScript
├── electron/                # Electron-обёртка для десктопа + embedded Python движка
├── landing/                 # Landing page (Next.js)
├── lt-maker-fork/           # Fork of LT Maker editor (Lex Talionis) — отдельный git-репозиторий
├── docs/                    # 🆕 Тулза документации: сплиттер + склейщик + части
│   ├── split-docs.ps1       # PROJECT_STRUCTURE.md → docs/parts/01..13 (13 частей по группам H2)
│   ├── merge-docs.py        # docs/parts/*.md → PROJECT_STRUCTURE.md (перезапись; БЕЗ автооткрытия)
│   └── parts/               # 🆕 Рабочие части документации — правки вносить СЮДА
│       ├── 01-structure-ui.md
│       ├── 02-fidelity-i18n.md
│       ├── 03-engine-fonts-dialogs.md
│       ├── 04-portraits-conveyors.md
│       ├── 05-roster-dossier.md
│       ├── 06-portrait-manager.md
│       ├── 07-desktop-ltmaker.md
│       ├── 08-api-portraits.md
│       ├── 09-ai-pipeline-chapter.md
│       ├── 10-cache-reliability-progress.md
│       ├── 11-db-types.md
│       ├── 12-ops-logs.md
│       └── 13-changelog.md
├── PROJECT_STRUCTURE.md     # 🔑 ЕДИНСТВЕННЫЙ полный документ (склейка частей; дублей нет)
└── README.md
```

Шрифтовая тулза и логи-ридер лежат **на уровень выше**, в `C:\fe-infinity-lt-clone\`
(`install-cyr-font.ps1`, `font_mixer.py`, `read-logs.py`, `font_preview.png`, `font-diag.txt`) — см. раздел
«🛠️ Шрифтовая тулза». **Тулза документации, в отличие от них, живёт в репо** (`docs/`) и версионируется вместе с кодом.

### 🆕 Документация проекта: `docs/parts/`

Полный документ — **`PROJECT_STRUCTURE.md` в корне репо**. Он разрезан на **13 частей** в `docs/parts/`:
части — рабочие копии для правок, склейка **перезаписывает сам `PROJECT_STRUCTURE.md`** (второго полного файла нет).
| Часть | H2-секции |
|-------|-----------|
| `01-structure-ui.md` | Root Directory Overview · Frontend (`client/`) · World & Lore Panel · Backend (`server/`) |
| `02-fidelity-i18n.md` | 🎯 Верность концепту · 🌐 Переводы событий · 🔤 UI-строки движка · 🆕 Перевод лора персонажей · 🎯
Валидация классов |
| `03-engine-fonts-dialogs.md` | 🔤 Кириллица и TTF-фоллбэк · 🎨 Главное меню · 💬 Диалоги · 🛠️ Шрифтовая тулза |
| `04-portraits-conveyors.md` | 🎨 Портреты: конвейеры и class icons · 🆕 Статичные портреты |
| `05-roster-dossier.md` | 🪖 Ростер всех юнитов · 🆕 AI-досье внешности |
| `06-portrait-manager.md` | 🎨 Portrait Manager · 🆕 Живое обновление портретов · 🖼️ Нативный выбор PNG |
| `07-desktop-ltmaker.md` | Electron · Landing · LT Maker Fork |
| `08-api-portraits.md` | 📡 API Endpoints · 🎯 GET /portraits |
| `09-ai-pipeline-chapter.md` | 🧠 AI Pipeline · ✏️ Генерация главы · 🌐 Переводы канон+display |
| `10-cache-reliability-progress.md` | 💾 Уровни кэша · 🛡️ Надёжность structured-output · 📊 Прогресс |
| `11-db-types.md` | 🗄️ БД · 📊 Ключевые типы |
| `12-ops-logs.md` | 🎮 Incomplete Games · 👥 Characters Panel Grouping · 🌐 Slug/NID · 🚀 Запуск · 📝 Логи · ⚙️ embedding ·
📦 seed-data |
| `13-changelog.md` | 🆕 Последние изменения |

```powershell
# Правки в docs\parts\0X-*.md → склейка в PROJECT_STRUCTURE.md (без автооткрытия)
python C:\fe-infinity-lt-clone\fe-infinity-lt\docs\merge-docs.py
# Обратная нарезка PROJECT_STRUCTURE.md → docs\parts\ (перезаписывает части!)
powershell -NoProfile -File C:\fe-infinity-lt-clone\fe-infinity-lt\docs\split-docs.ps1
# Склейка со сверкой round-trip против исходника (exit 1 при расхождении)
python C:\fe-infinity-lt-clone\fe-infinity-lt\docs\merge-docs.py --source C:\fe-infinity-lt-clone\fe-infinity-lt\PROJECT_STRUCTURE.md
```

Правила и гарантии:

- Части — **чистые срезы** исходника, без служебных шапок/футеров; порядок задаётся префиксами `01..13`,
  поэтому конкатенация побайтово равна исходнику (`ROUND-TRIP: IDENTICAL`).
- Границы частей — по подстрокам H2-заголовков: `Верность концепту` · `Кириллица и TTF` · `Портреты: конвейеры` ·
  `Ростер всех юнитов` · `Portrait Manager` · `Electron` · `API Endpoints` · `AI Pipeline` · `Уровни кэша` ·
  `База данных` · `Incomplete Games` · `Последние изменения`. Ненайденный маркер → группа пропускается.
- H2 ищется **только вне code-fence** (с учётом длины fence), внешняя fence-обёртка из бэктиков снимается —
  иначе деревья каталогов и примеры кода рвали бы документ на ложные секции.
- Преамбула (H1 + текст до первого H2) уходит в часть 01; хвостовые `---` остаются в конце предыдущей части.
- Сплиттер **сам пишет `merge-docs.py`**, части пишутся UTF-8 без BOM, EOL сохраняются как есть.
  ⚠️ Шаблон `merge-docs.py` внутри сплиттера тоже должен быть **без автооткрытия**, иначе очередной сплит вернёт его.
- ⚠️ Повторный сплит **перезаписывает части**: перед ним склей правки и подай `PROJECT_STRUCTURE.md` как исходник.
- Склейщик: `--out <path>` (альтернативный вывод), `--source <path>` (сверка). 🆕 Автооткрытие удалено;
  `--no-open` принимается как no-op для совместимости со старыми командами.
- 🆕 После **намеренных правок** частей сверку `--source` против старого исходника давать не нужно — она
  закономерно вернёт `exit 1` (содержимое изменилось). Обычная склейка без `--source`.

---

## 1. **Frontend (`client/`)** — React + Vite + TypeScript

```text
client/
├── src/
│   ├── routes/
│   │   ├── home-page.tsx                        # Главная страница, сетка игр + кнопка-иконка Portrait Manager в шапке (справа, симметрично Settings)
│   │   ├── create-story.tsx                     # 🆕 Форма создания новой игры (с narrativeOverview + 🆕 universe с datalist-подсказками)
│   │   ├── settings-page.tsx                    # Настройки (API keys, тема)
│   │   ├── portrait-manager-page.tsx            # 🔑 Тонкая обёртка: страница /#/portraits + реэкспорт { PortraitManager } для пикера замены
│   │   ├── portrait-manager/                    # 🆕 🔑 Менеджер портретов, разнесённый по модулям
│   │   │   ├── portrait-manager.tsx             # Оркестратор: состояние, фильтры/сортировки, CRUD, selection-режим, editorApi (+ picking), 🆕 локальный currentPortrait (prop — снапшот), 🆕 rename-поток (confirm + rename:true + re-assign в selection), 🆕 quick-edit с карточки (карандаш), 🆕 Save возвращает к сетке, 🆕 Fill JSON (vision-LLM), 🆕 offsets сервера применяются (не залипают)
│   │   │   ├── types.ts                         # PortraitMeta (+ facialExpression) / PortraitEntry (addedAt, imageMtimeMs) / FormState (+ facialExpression) / DossierEditorApi (+ picking, fillJson, fillingJson, jsonFillToken/Note) / FillJsonResponse (+ offsetsSource) / AutoFrameResponse (+ blinkSource/mouthSource/notes) / OffsetSource
│   │   │   ├── constants.ts                     # EMPTY_FORM (+ facialExpression), SELECT_CLS/SELECT_SM_CLS, SCROLL_CLS, BACKEND_ORIGIN, VIEW_STORAGE_KEY, AGE_ORDER, VALID_SORTS
│   │   │   ├── helpers.ts                       # metaToForm / formToMeta / formToFullMeta / describeAppearance / isPngBytes / bytesToBase64 / backendOrigin / loadLibraryPng / formatAddedDate / 🆕 speciesKey/speciesLabel (канонический ключ вида для фильтра)
│   │   │   ├── optimize-portrait-png.ts         # 🆕 🔑 Подготовка PNG К ЗАГРУЗКЕ: passthrough — IHDR-размеры без декодирования, лимит 24 МБ, ИСХОДНЫЕ байты (canvas и ресайз удалены полностью); 🆕 note в трёх ветках: атлас 128×112 = lossless as-is, отдельный original не нужен / уже кадр 96×80 / статик → сервер запечёт кадр 96×80, оригинал статика в originals/; экспорт FRAME_W/FRAME_H
│   │   │   └── components/
│   │   │       ├── portrait-card.tsx            # Карточка сетки (+ ✓ quick assign в selection-режиме, current-подсветка, 🆕 static-чип, 🆕 justAssigned-кольцо/чип «assigned ✓», 🆕 карандаш Edit по ховеру слева от корзины)
│   │   │       ├── portrait-dossier.tsx         # 🔑 Досье = форма: просмотр / Edit / New, табы Fields/JSON, drop/click PNG, picking-спиннер, 🆕 originalName редактируемо (rename), 🆕 static-панель вместо offsets/AtlasMap, 🆕 прилипнутый футер кнопок (вне скролла), 🆕 dimsNote: атлас as-is без separate original / новый файл → будет запечён / готовый кадр 96×80 / статик → re-bake из originals/, 🆕 Fill JSON от картинки, 🆕 facialExpression в Features
│   │   │       ├── atlas-map.tsx                # 🆕 Схема атласа 128×112 **упрощена**: только main-контур + ДВЕ рамки-назначения eyes/mouth (offsets) + легенда с координатами; все регионы 1–7 / номера / подписи убраны. Для статика — картинка целиком + бейдж W×H + пояснение
│   │   │       └── rows.tsx                     # DetailRow / EditRow / StatusChip
│   │   └── game-detail-page/
│   │       ├── GameDetailPage.tsx               # Страница деталей: Story Overview + WorldLorePanel + Actions + Characters
│   │       ├── useGameDetail.ts                 # Хук состояния игры + фазовый chapter prompt (input → review) + retry + 🆕 refetch после Translate
│   │       ├── types.ts                         # GameDetailState / GameDetailActions / ChapterPromptPhase
│   │       └── components/
│   │           ├── GameDetailHeader.tsx         # Заголовок + обложка
│   │           ├── GameDetailActions.tsx        # Play, Generate, Delete, Fix, Editor + 2 типа incomplete
│   │           ├── NewGameModal.tsx             # Модалка прогресса создания игры (только мир/персонажи/музыка)
│   │           ├── ChapterGenerationModal.tsx   # Модалка прогресса генерации главы + ошибка + Try Again (resume из per-call кэша)
│   │           ├── ChapterPromptDialog.tsx      # Двухфазный редактор концепта: input → review + Re-draft + Back
│   │           ├── WorldLorePanel.tsx           # 🆕 World & Lore: мир (+ чип universe + строка Universe), предыстория, plot directions, заметки, музыка
│   │           ├── ConfirmDialogs.tsx           # Диалоги подтверждения (delete, regenerate)
│   │           ├── FixGameBugsDialog.tsx        # Диалог автопочинки через AI
│   │           ├── CharactersPanel.tsx          # 🔑 7 секций (герои + Generic Forces + Other Units), ростер всех юнитов, гидратация из /game-roster, rosterVersion bump после замены портрета, 🆕 ролл внешности (appearanceByNid = { dossier, translated }; ленивая дозаливка расы и species-канон в состоянии УДАЛЕНЫ), 🆕 handleRepickExpression(unitNid) → POST /appearance-dossier { pickExpression:true } (меняется только expression, возвращает expressionReason для карточки)
│   │           ├── CharacterDetailModal.tsx     # 🔑 Карточка только из сгенерированных данных + перевод лора (LoreText) + 🆕 Appearance (AI) = СНАПШОТ случайного ролла v20.3 (14 плотных полей, Palette-свотчи, Eye setting/Headwear подписи) + спойлер Portrait prompt (v20.3 blocks, N chars) + Copy prompt + Generate portrait (прокси→Qwen, 4:3 1K) + 🆕 Re-pick expression (Smile — LLM подбирает блок под характер, лицо не меняется, показывает reason) + 🆕 Re-roll look (Dices) + превью + Save & assign + восстановление после закрытия + Replace portrait; 🆕 Species-спойлер и кнопка Generate species УДАЛЕНЫ; 🆕 смена portraitPrompt сбрасывает превью в stale, polling обрабатывает idle; 🆕 пояснение что Save печёт кадр 96×80, оригинал статика остаётся в originals/
│   │           ├── PortraitPickerDialog.tsx     # 🆕 Пикер замены портрета = САМ PortraitManager в диалоге (selection-режим)
│   │           └── UnitDetailModal.tsx          # 🆕 Модалка дженерика/юнита без профиля: класс, фракция, ×N, статы класса
│   ├── components/
│   │   ├── ui/
│   │   │   ├── games-grid.tsx                   # Сетка карточек игр (+ incomplete с 2 статусами)
│   │   │   ├── game-idea-selector.tsx           # Выбор идеи игры
│   │   │   ├── portrait-image.tsx               # Обёртка для портретов (fallback + единый API); 🆕 object-contain для нестандартных кадров (legacy-статик), object-cover для 96×80 и 80×72
│   │   │   ├── chapter-generator-loader.tsx     # Multi-step loader (game: 8 шагов / chapter: 17 шагов) + клампинг
│   │   │   ├── multi-step-loader.tsx            # Базовый лоадер (value = индекс шага с сервера)
│   │   │   └── ...
│   │   ├── magicui/                             # Анимации и эффекты (BlurFade и др.)
│   │   └── settings/
│   │       └── api-key-settings.tsx             # Управление API-ключами
│   ├── lib/
│   │   ├── api-call.ts                          # 🆕 HTTP-клиент + шина живого обновления: после успешных мутаций /portrait-manager/{add,update,delete,assign} публикует событие portrait-library-changed
│   │   ├── portrait-live-refresh.ts             # 🆕 🔑 Живое обновление портретов без перезагрузки: BroadcastChannel + MutationObserver + DOM-bump + polling GET /portrait-library-version
│   │   ├── portrait-file-picker.ts              # 🆕 🔑 Выбор PNG: Electron IPC → серверный OS-диалог → FS API fallback; probe + явные ошибки
│   │   ├── use-generation-progress.ts           # useGenerationProgress + useGameCreationProgress (polling 1s)
│   │   ├── use-portrait-frame.ts                # Хук размеров фрейма портрета (HEAD) — legacy, не используется portrait-image.tsx
│   │   ├── asset-path.ts                        # Функции путей к ассетам
│   │   ├── unit-display.ts                      # 🆕 🔑 Хелперы юнитов: ранги оружия E–S, inferRace (только из текстов лора), classPortraitUrl, prettifyNid, isObstacleKlass, getApiBase
│   │   └── game-ideas.ts                        # Пресеты игровых идей
│   ├── types/
│   │   └── game.ts                              # 🆕 Game, WorldSummary (🆕 +universe), CharacterIdea, AppearanceDossier (🆕 v20.3: снапшот ролла, 14 полей + блочный portraitPrompt; race/raceTraits/expression опциональны; 🆕 expression = имя блока из 8 + видовой read; интерфейс RaceDossier УДАЛЁН), ClassInfo, GameRoster, EnemyFactionInfo, WeaponExperienceTuple, tolerant DeadCharacterRecord
│   ├── App.tsx
│   └── main.tsx                                 # 🆕 Хеш-роутер: добавлен роут `/portraits` → PortraitManagerPage
├── package.json
├── vite.config.ts
└── tsconfig.json
```

### Ключевые фичи UI:

| Компонент | Функциональность |
|-----------|-----------------|
| `games-grid.tsx` | Incomplete-игры с `opacity-60` + жёлтым "interrupted" или синим "awaiting first chapter" |
| `GameDetailActions.tsx` | 2 incomplete-состояния: Resume Creation (amber) / Generate Prologue (blue) |
| `GameDetailPage.tsx` | Порядок блоков: Header → Story Overview (`narrativeOverview`) → **World & Lore** → Actions + Characters |
| `WorldLorePanel.tsx` | 🆕 Раскрывающаяся панель лора: 🆕 чип вселенной в заголовке (indigo) + `Universe: <label>` в секции World / Backstory / Plot Directions / Additional Notes / Main Themes; перевод основным текстом, английский — под спойлером |
| `ChapterPromptDialog.tsx` | Фазы `input` (свой концепт, опционально) → `review` (обязательный AI-драфт, редактируемый) + Re-draft по фидбеку + Back |
| `ChapterGenerationModal.tsx` | Прогресс генерации; при ошибке — текст ошибки + «Try Again» (resume из pending-кэша **и** per-call LLM-кэша) |
| `CharactersPanel.tsx` | 7 секций: Protagonist ⭐ / Main Party 🟦 / Allies 🟩 / Enemies 🟥 / Fallen 💀 + **Generic Forces 🟧** (дженерики, ×N) + **Other Units** (именованные без профиля). Гидратация персонажей живыми данными `/game-roster`; резолв портретов через `unitData.portrait_nid` → `firstName` → `originalName`; после замены портрета — `handlePortraitChanged` (rosterVersion + sessionVersion bump). 🆕 Ролл внешности: `handleGenerateAppearance(unitNid, force?)` → `POST /appearance-dossier`, состояние `appearanceByNid = { dossier, translated }`. 🆕 **Точечный выбор выражения**: `handleRepickExpression(unitNid)` → `POST /appearance-dossier { pickExpression:true }` — сервер меняет только `expression` + промпт, панель обновляет тот же map и возвращает `expressionReason` в карточку. 🆕 **Ленивая дозаливка при открытии карточки удалена** (`appearanceEnsuredRef` больше нет) — открытие карточки не шлёт запросов на досье. 🆕 Портреты обновляются **живо** без перезагрузки страницы через шину `portrait-live-refresh` (DOM-bump + MutationObserver) |
| `CharacterDetailModal.tsx` | 🆕 **Только сгенерированная информация** (без данных портретов): все поля `characterIdea` + `unitData` (tags, stat_cap_modifiers, faction name/desc, class max_level/promotes_from). Перевод лора (`characterIdea_translated`) основным текстом, английский под спойлером «Original (English)». Секция **Appearance (AI)** — 🆕 **снапшот последнего случайного ролла v20.3** (14 плотных полей + Palette-свотчи; подписи `Eye setting (eyes locked dark)` и `Headwear`, 🆕 `Expression (character-fit block)`), с пояснением: характер и лор каноничны, жёстко соблюдаются только явные указания внешности из лора; кадр только бюст, глаза залочены, 🆕 EXPRESSION-блок подбирается **под характер персонажа**, а не выпадает кубиком. 🆕 Portrait prompt **скрыт спойлером** («Portrait prompt (EN — v20.3 blocks, N chars)», `whitespace-pre-wrap` + `max-h-64`), кнопки **Copy prompt** (🆕 копирует блочный EN-канон v20.3: плоский фронтальный свет, залоченные тёмные круги-глаза, EXPRESSION-блок из библиотеки со STRICTLY FORBIDDEN, бюст-онли 4:3 1K, строго 14 muted CRT цветов, плоский шалфейный фон #80A080) + **Generate portrait** (POST /portrait-manager/generate → прокси :5000 → Qwen, 4:3 1K; превью + **Save & assign** = add+assign+живое обновление; при открытии карточки превью/спиннер **восстанавливаются** через GET generate-result) + 🆕 **Re-pick expression** (иконка `Smile`, между Generate portrait и Re-roll look; свой спиннер `expressionBusy`; LLM выбирает один из 8 залоченных блоков по personality/role/backstory, меняются **только** `expression` и `portraitPrompt`, остальные 13 полей байт-в-байт; под кнопками изумрудная строка «Expression cast for this character: …» с reason от модели) + 🆕 **Re-roll look** (иконка `Dices`, `force:true` — новый случайный облик; характер/лор не меняются, раса sticky, видовая анатомия франшизная из общего канона; предметов/оружия в кадре не будет никогда). 🆕 Спойлер «Species canon» и кнопка «Generate species» **удалены**. 🆕 При смене `portraitPrompt` (новый ролл **или новое выражение**) превью сбрасывается и ставится `stale`; поллинг корректно обрабатывает `status:"idle"`. 🆕 Если кэш-превью сделано по прежнему промпту (`stale: true`) — янтарная подсказка «Generate portrait». 🆕 Блок превью поясняет: Save печёт кадр 96×80 (crop → area-average → palette-snap, фон #80A080), оригинал статика остаётся в `originals/`. 🆕 Метаданные сохраняемого портрета: `eyeColor: "dark"` (залочено v20.3), `headgear: d.accessories` (только головной убор), `accessories` не пишется. Ховер-оверлей «Replace portrait» → `PortraitPickerDialog` |
| `PortraitPickerDialog.tsx` | 🆕 Пикер замены = сам менеджер портретов в диалоге (`embedded` + `selection`): баннер «Replacing portrait for X», ✓ quick assign на карточке, «Use this portrait» в досье, подсветка current; монтируется только при открытии (свежий список) |
| `UnitDetailModal.tsx` | Дженерик/юнит без профиля: класс-инфо, фракция главы, ×N, уровни, главы, предметы, AI; статы реальные (UnitData) или классовые (с пометкой auto-level) |
| `portrait-manager/*` | 🆕 🔑 Полноценный менеджер библиотеки: фильтры (gender/age/species/issues-only), сортировки (name A–Z/Z–A, gender, age, species, **newest/oldest first**), поиск, сохранение вида в `localStorage`. **Досье = форма**: клик по карточке → просмотр (крупный рендер, AtlasMap или static-панель, appearance text, Identity/Features/Presentation, табы Fields/JSON, Copy JSON / Use as template / Delete, навигация ←/→); кнопка **Edit** превращает досье в форму (🆕 имя редактируемо = rename, картинка опциональна); **Add portrait** — то же досье в режиме new (PNG обязателен). 🆕 **Карандаш на карточке** (по ховеру, слева от корзины) открывает досье сразу в режиме Edit. 🆕 **Save changes / Rename & save возвращают к сетке** всех портретов. 🆕 **Футер кнопок прилипнут** снизу (DialogContent = flex-колонка: скролл-область + фиксированный футер). Drop/click PNG открывает **нативный OS-диалог в папке портретов**, paste JSON → Apply to fields (🆕 имя применяется как есть), автодетект offsets (`/auto-frame`, только 128×112), валидация. 🆕 Строка размеров превью (`dimsNote`) различает: атлас (as-is, без separate original) / новый файл (→ будет запечён в 96×80) / готовый кадр 96×80 (то, что рисует игра) / legacy-статик (re-bake при Save из originals/). 🆕 **Fill JSON from image** — уже загруженная картинка + промпт уходят в vision-LLM через `/v1/vision/chat/completions`; модель возвращает **ВСЕ** поля (включая species "human" для людей, skinColor, facialExpression); offsets считает сервер (auto-frame с fallback на канон); offsets источника сервера **применяются всегда** — прежний `keepOffsets` оставался только при fallback/static, поэтому библиотечные дефолты больше не «залипают». 🆕 Плашка после Fill JSON показывает `offsetsSource` (auto-frame / fallback / static) и сами координаты |
| `portrait-file-picker.ts` | 🆕 🔑 Цепочка выбора PNG: Electron IPC `dialog:open-portrait` → серверный OS-диалог (`POST /portrait-manager/pick-file`, тёплый PowerShell) → FS API / скрытый input. `probeServerPortraitPicker()` при монтировании менеджера; ошибки **не глотаются** (бросаются в status-alert); таймаут 3 мин; hidden-input не висит при потере user activation |
| `unit-display.ts` | Общие хелперы: `prettifyNid`, `STAT_KEYS`, `getUsableWeaponRanks`, `inferRace` (🆕 только из текстов лора — `portraitMetadata.species` НЕ используется), `isObstacleKlass`, `classPortraitUrl`/`unitPortraitUrl`, `getApiBase` (file:// → localhost:8000), `levelRangeLabel`, `chapterLabel`, `tierLabel`, `teamLabel` |
| `portrait-image.tsx` | Обёртка `<img>` с fallback на `<User />`; URL портрета содержит `?v=sessionVersion` для cache-bust, но дополнительно подхватывает DOM-bump от шины живого обновления. 🆕 `object-contain` для кадров, не равных 96×80 / 80×72 (legacy-статичные портреты любого размера), `object-cover` для стандартных |
| `chapter-generator-loader.tsx` | `mode="game"` — 8 шагов, `mode="chapter"` — 17 шагов; индекс клампится в `[0, steps.length-1]` |

---

## World & Lore Panel (`WorldLorePanel.tsx`)

Показывает **всё, что сгенерировалось на фазе 1** (создание игры, до пролога). Персонажи здесь не отображаются —
они появляются в `CharactersPanel` после генерации главы.

```text
World & Lore  [Universe: Warhammer 40,000]  [Pre-prologue badge]   ⌄ (клик по заголовку)
├── Original title: <game.originalTitle>   (если отличается от title)
├── 🌍 World            (emerald)  worldName + description
│                       🆕 под заголовком мира строка "Universe: <label>" если задан
├── 📜 Backstory        (amber)    initialGameIdea.backstory
├── 💡 Plot Directions  (purple)   initialGameIdea.plotDirections (список)
├── 💬 Additional Notes (gray)     initialGameIdea.additionalNotes
└── 🎵 Main Themes      (rose)     previousChapterMusic.flat() → уникальные, prettifyMusicName()
```

Правила отображения:

- **Свёрнутость:** раскрыта, пока `chapters.length === 0` (`isPrePrologue`), после генерации пролога — свёрнута.
- **Пустая панель:** если нет `worldSummary`, `initialGameIdea` и музыки — компонент возвращает `null`.
- **🆕 Вселенная:** чип в заголовке рядом с Pre-prologue badge; строка под заголовком мира; имя не переводится.
- **Переводы:** `LoreText` / `LoreList` показывают `*_translated` основным текстом, английский оригинал — в `<details>`
  «Original (English)». Для списков перевод сопоставляется **по индексу** с fallback на оригинал пункта.
- **Прерванное создание:** если `initialGameIdea` нет, а игра ещё pre-prologue — подсказка «resume creation to
  continue».
- `prettifyMusicName("memories-of-green")` → `"Memories Of Green"`.

---

## 2. **Backend (`server/`)** — Deno + TypeScript

```text
server/
├── main.ts                                 # Точка входа, старт HTTP-сервера
├── server.ts                               # Роутер
├── deno.json                               # Tasks: server (--watch --watch-exclude=portrait-processing/all-portrait-options.ts) + 🆕 portraits:export-ts + portraits:sync-projects + portraits:backfill-metadata
├── create-next-chapter.ts                  # 🔑 Пайплайн главы: per-call LLM-кэш → gen → 🎲 ролл внешности (+ общий канон расы, 🆕 + UNIVERSE CANON из worldSummary.universe) → pending-кэш → перевод событий + лора → запись → БД → runGame
├── run-game.ts                             # Запуск движка (fire-and-forget; Windows: electron\python_embed\python.exe + run_with_embedded_python.py)
├── run-editor.ts                           # Запуск LT Maker (fire-and-forget; тот же embedded Python + run_editor_with_embedded_python.py)
├── _logs/ltproj/0.log                      # Структурированные логи (JSON)
│
├── routes/
│   ├── index.ts                            # Главный роутер (+ /game-roster, /portrait-manager/*, /appearance-dossier, /portrait-library-version, 🆕 /portrait-manager/generate + /generate-result + 🆕 /portrait-manager/fill-json + 🆕 /portrait-manager/backfill-metadata)
│   ├── create-game.ts                      # POST /create-game (+ 🆕 universe), POST /resume-game (+ checkpoint'ы, прогресс, ошибки, 🆕 lazy-бэкфилл universe)
│   ├── get-portrait.ts                     # 🔑 GET /portraits/:name?unitNid=X (🆕 кроп ТОЛЬКО атласа 128×112 → 96×80; статик отдаётся целиком — в библиотеке это готовый кадр 96×80) + ?klass=X (class icons 80×72 из icons80)
│   ├── get-game-roster.ts                  # 🆕 GET /game-roster?directory=X — units.json + classes.json + индекс метаданных портретов
│   ├── portrait-manager.ts                 # 🆕 🔑 Portrait Manager: list / add / update (🆕 + rename) / delete (+ originals cleanup) / auto-frame / image / assign; мутации через portrait-library-store + sync-portrait-to-projects; 🆕 optimize-portrait-png (bake 96×80 для статиков) на add/update; originals только для статиков
│   ├── portrait-manager-fill-json.ts       # 🆕 🔑 POST /portrait-manager/fill-json: уже загруженная картинка + промпт → vision-LLM через `/v1/vision/chat/completions` → полный JSON метаданных (species, skinColor, facialExpression, extras); offsets считает сервер по пикселям (auto-frame с fallback на canonical (24,24)/(16,40)); ответ несёт `blinkingOffset/smilingOffset` на верхнем уровне + `offsetsSource` ("auto-frame" | "fallback" | "static") и `note` с координатами
│   ├── portrait-manager-generate.ts        # 🆕 🔑 POST /portrait-manager/generate {gameNid,unitNid,reroll?} + GET /portrait-manager/generate-result: промпт строится СЕРВЕРОМ (без LLM и без доверия клиенту, 🆕 **блочный v20.3**) → прокси :5000 /v1/images/generations (Qwen) → PNG; 🆕 size **1024x768** (4:3 1K, прокси игнорирует — аспект задаёт промпт); 🆕 reroll:true = сначала новый случайный ролл внешности (с учётом UNIVERSE CANON), потом картинка; refreshDossierSnapshot ДО хэширования (🆕 также нормализует expression/summary); 🆕 кэш (память + data/generated-portraits/) с promptHash + дедуп запущенных job; 🆕 GET отдаёт stale/idle если канон промпта сменился
│   ├── appearance-dossier.ts               # 🆕 POST /appearance-dossier — 🎲 случайный ролл внешности / отдача снапшота: force|reroll = новый ролл с нуля (прошлое досье игнорируется, имя расы sticky, 🆕 вселенная из игры), 🆕 forceRace = новый канон анатомии расы (франшизный) + применение ко ВСЕМ её персонажам (speciesUpdated), 🆕 pickExpression = LLM выбирает ТОЛЬКО выражение под характер (expressionKey/expressionReason в ответе), смена языка = только перевод; refreshDossierSnapshot + пересборка блочного промпта v20.3, insertGame только при изменениях; 🆕 устаревший/legacy канон расы перегенерируется САМ и применяется ко всей расе; 🆕 ответ включает universe
│   ├── portrait-library-version.ts         # 🆕 GET /portrait-library-version — версия библиотеки портретов (для живого polling)
│   ├── generate-next-chapter.ts            # POST /generate-next-chapter
│   ├── regenerate-current-chapter.ts       # POST /regenerate-current-chapter (снос уровня/событий/stub/suspend → createNextChapter)
│   ├── draft-chapter-idea.ts               # POST /draft-chapter-idea (ChapterIdea + displayTranslation, feedback)
│   ├── run-game.ts                         # POST /run-game
│   ├── run-editor.ts                       # POST /run-editor
│   ├── delete-game.ts                      # POST /delete-game
│   ├── repair-game.ts                      # POST /repair-game (AI-автопочинка багов)
│   ├── translate-locale.ts                 # POST /translate-locale (+ 🆕 перевод лора персонажей)
│   ├── translate-json.ts                   # POST /translate-json
│   └── generation-progress.ts              # GET /generation-progress, /game-creation-progress
│
├── ai/
│   ├── gen-game-idea.ts                    # Генерация идеи игры
│   ├── gen-world-summary.ts                # Описание мира (+ *_translated, 🆕 + universe; UNIVERSE CANON scope=world)
│   ├── gen-initial-game-idea.ts             # 🔑 Начальная концепция (+ *_translated), narrativeOverview = PRIMARY BLUEPRINT + CAST CONTRACT + STAGE PLAN + 🆕 UNIVERSE CANON scope=cast + валидатор + нормализация
│   ├── gen-chapter-idea.ts                 # 🔑 ChapterIdea: chapterPrompt + feedback + displayTranslation + 🆕 conceptBeats/battleBeats/castOverrides/campaignStageIndexes/policies + 🆕 UNIVERSE CANON scope=chapter + валидаторы + reconciliation
│   ├── gen-chapter.ts                        # Реэкспорт gen-chapter/gen-chapter.ts
│   ├── gen-and-save-title-image.ts         # Генерация обложки
│   ├── gen-portrait-metadata-from-image.ts # 🆕 🔑 Vision Fill JSON: картинка + промпт → прокси `/v1/vision/chat/completions` → полный JSON метаданных. Для атласа 128×112 отправляет и карту, и ×4-кроп main-фрейма (модели легче читать лицо). Требует species/skinColor/facialExpression ОБЯЗАТЕЛЬНЫМИ ключами ("human" для людей — больше не опускается). Один коррекционный ретрай при провале валидации. Offsets НЕ угадывает — их считает сервер
│   ├── 🆕 universe-canon.ts                # 🆕 🔑 Канон франшизы: UNIVERSE_CANONS[] (14 сеттингов), detectUniverse/resolveUniverse, universeCanonBlock(scope), universeLabel; чистый модуль (без IO, без LLM)
│   ├── 🆕 portrait-expression-library.ts   # 🆕 🔑 EXPRESSION-блоки v20.3 (🆕 8 шт.: +PROUD_CONTEMPT/NERVOUS_FEAR; у блока +bestFor и +shortNoTusks), 🆕 expressionMenu() для выбора моделью, 🆕 expressionPoolFor = все 8 для любой расы + preferredExpressionPoolFor (взвешенный fallback), 🆕 expressionFieldFor(key, hasTusks) — видовой read, raceFamilyOf, renderExpressionBlock (mouth-aware клыки; 🆕 форму носа блок НЕ диктует), 🆕 hasPermanentTusks (гоблиноид НЕ наследует бивни орка, понимает «no tusks»/«tuskless»), alignBuildToSpecies, skin/eye-хелперы; чистый модуль
│   ├── build-portrait-prompt.ts            # 🆕 🔑 Детерминированная сборка portraitPrompt БЕЗ LLM, 🆕 **БЛОЧНЫЙ канон v20.3** (8 блоков: OPENING/LIGHTING/EYES/EXPRESSION/Subject/SKIN TONE/DETAILS/RENDERING через пустую строку): плоский фронтальный свет (mood всегда из выражения, не из теней), залоченные тёмные круги-глаза (EYES_HEAD/TAIL с STRICTLY FORBIDDEN на все запрещённые формы), EXPRESSION из библиотеки (блки+рот+челюсть+narrative+🆕 mouth-aware клыки ПЕРЕД STRICTLY FORBIDDEN), NOTHING BUT THE BUST в RENDERING_TAIL; палитра-флавор из истории (только доб muted тонов, свет больше не зависит от бакета); hex-движок 6–8 записей + near-black + ivory при клыках; отталкивание тонов от #80A080 на 46; фон-ключ **#80A080 (128,160,128) напрямую**; clean-строка; PORTRAIT_PROMPT_MAX_CHARS=**6400** (блочный формат длиннее однострочного); 🆕 кэш расы НЕ читается (анатомия приходит в raceTraits), ctx gameNid/raceDossier/role/klass принимаются и игнорируются; 🆕 гигиена: дедуп клауз face/raceTraits/build, видовой РАЗМЕР сохраняется, видовая МАССА снимается при индивидуальном build, alignBrow (плоская→тяжёлая при тяжёлом надбровье), alignBuildToSpecies (грот не получает шею быка), garmentHint (броня/флак важнее лямок, understands harness/bare torso), шумовые хвосты «visible» снимаются; normalizeAppearanceDossier / normalizeGameDossiers (+ worldDescription)
│   ├── gen-villager-dialogue.ts
│   ├── gen-villager-dialogues-batch.ts     # Batch диалогов (~75% экономии токенов)
│   ├── translate-strings.ts                # 🔑 Пакетный перевод строк: дедупликация + бюджет символов (8000 / 120 строк)
│   ├── translate-locale.ts                 # 🔑 Перевод .pot → .po → .mo + events.json + translations.json + ENGINE_UI_STRINGS + 🆕 лор персонажей
│   ├── engine-ui-strings.ts                # 🔑 Курируемый список UI-строк движка + UI_TRANSLATION_OVERRIDES
│   ├── translate-character-lore.ts         # 🆕 Перевод лора персонажей (characterIdea_translated), идемпотентный, с маркером языка
│   ├── gen-appearance-dossier.ts           # 🆕 🔑 СЛУЧАЙНЫЙ РОЛЛ внешности v20.3 (14 плотных полей + universe): ROLL_TABLES (🆕 buildSmall/Big/Any, eyeSetHeavy/Any, wearIndustrial/headwearIndustrial, только headwear в аксессуарах) + crypto-seed → mulberry32 → 10 директив, temperature 1, ROLL SEED = nonce против per-call кэша/dedup; жёстко только явные указания лора (collectAppearanceConstraints + 🆕 stripPropPhrases для предметов); 🆕 race sticky (лор → knownRace → LLM один раз), raceTraits = ДОСЛОВНАЯ копия общего канона расы (speciesTraitsFromCanon, ≤240); 🆕 expression ВЫБИРАЕТ LLM под характер (EXPRESSION MENU + блок WHO THIS CHARACTER IS: personality/role/backstory; ролл — только fallback), read видовой; 🆕 pickExpressionForCharacter / repickExpression — точечный выбор выражения без смены лица (fnName pickCharacterExpression, temperature 0.4, возвращает reason); 🆕 sanitizeDossierSummary (glowing/amber eyes → dark eyes, предметы вырезаются, размер не спорит с видом, пунктуация чинится); eyes санитизируются до посадки (sanitizeEyeSetting); прошлое досье в промпт не подаётся; 🆕 refreshDossierSnapshot (без LLM: раса из лора + raceTraits по СВЕЖЕМУ канону + нормализация expression/summary + пересборка промпта v20.3, принимает universe); translateDossierFields (смена языка ≠ смена лица); attachAppearanceDossiers (🆕 ctx.universe, ролл на персонажа, 1 вызов на расу)
│   ├── gen-race-dossier.ts                 # 🆕 Общий канон расы (франшизный): genRaceDossier (LLM, 2 поля, temperature 0.6, 🆕 UNIVERSE CANON scope=species + 🆕 SPECIES_CANON_HINTS — видовые подсказки, чтобы грот не наследовал челюсть/бивни орка + 🆕 alignAnatomy — детерминированная зачистка массы/клыков у гоблиноидов) + ensureRaceDossier (🆕 свежий кэш → LLM → кэш, идемпотентно, in-flight dedup с вселенной в ключе, до-перевод без перегенерации, принимает universe, 🆕 устаревшую запись перегенерирует сам); ОДИН вызов на (игра, раса, вселенная, ревизия); anatomy ≤240
│   ├── race-dossier-store.ts               # 🆕 Дисковый кэш канонов рас: data/race-dossiers/<gameNid>.json; raceKeyOf ('Ork (Warboss)' / 'Orcs' → 'ork', 🆕 'Gretchin'/'Gretchen' → 'grot', 'Ork Boy'/'Ork Nob' → 'ork'), СИНХРОННОЕ чтение getCachedRaceEntry/getCachedRaceDossier (🆕 фильтр свежести: canonRev + universe; legacy без штампа НЕ отдаётся), 🆕 getStoredRaceEntry (сырая запись как фоллбэк), 🆕 noteGameUniverse (фиксирует вселенную игры в файле), атомарная запись (tmp+rename); НЕ в графе модулей → --watch не рестартит сервер
│   ├── infer-race.ts                       # 🆕 Серверное зеркало клиентского inferRace: раса из лора ДЕТЕРМИНИРОВАННО (поля по отдельности, специфичное раньше общего, фильтр вражеских упоминаний; + dossier.summary/raceTraits/skin) — без LLM
│   ├── choose-top-level-music.ts
│   ├── choose-portrait.ts / choose-portraits.ts / score-portrait-match.ts
│   ├── repair-game.ts
│   ├── test-monster-portraits.ts
│   │
│   ├── create-unit-data/                   # Дизайн юнитов и назначение классов
│   │   ├── create-unit-data.ts             # Единичный юнит (klass → валидация через resolveKlassNid)
│   │   ├── create-unit-datas.ts            # 🔑 Batch юнитов + дедуп по имени + loadoutPolicy (weaponless start)
│   │   ├── batch-design-units.ts           # Batch: класс + boons в одном LLM-вызове
│   │   ├── batch-decide-classes.ts         # Fallback: только классы
│   │   ├── batch-gen-stat-boons.ts
│   │   ├── decide-class-for-non-generic.ts
│   │   ├── decide-level.ts / decide-stats.ts
│   │   ├── gen-character-stat-boons.ts
│   │   ├── get-weapon-exp.ts
│   │   ├── unit-stats-lookup.ts
│   │   └── resolve-klass.ts                # 🔑 Валидация klass против classes.json проекта + фоллбэк
│   │
│   ├── lib/
│   │   ├── generate-structured-data.ts     # Единая точка structured-output вызовов (model: "strong" | ...) + per-call кэш + null-salvage + in-flight dedup
│   │   ├── llm-call-cache.ts               # Дисковый per-call кэш LLM-вызовов (AsyncLocalStorage контекст)
│   │   ├── generator-checker.ts            # genAndCheck (валидация/ретраи; 🆕 alias schemaForCalls сохраняет вывод T через instanceof-сужение zod 4)
│   │   └── approved-draft-store.ts         # 🔑 🆕 Хранилище утверждённого драфта + концепта кампании
│   │
│   ├── validators/
│   │   ├── validate-character-mentions.ts
│   │   ├── validate-distinct-new-characters.ts
│   │   ├── validate-no-reintroduced-characters.ts
│   │   ├── validate-player-in-intro.ts
│   │   ├── validate-concept-coverage.ts    # 🆕 🔑 Чек-лист conceptBeats (дроп ≤ 25%, валидные причины)
│   │   ├── validate-boss-allegiance.ts     # 🆕 🔑 Босс ≠ друг, босс из enemyFaction (🆕 читает boss.role после добавления поля в CharacterIdeaSchema)
│   │   ├── validate-cast-allegiance.ts     # 🆕 🔑 Протагонист='ally', roster без 'boss', overrides
│   │   └── validate-initial-cast.ts        # 🆕 🔑 Ростер: ally есть, boss нет, enemy обоснован
│   │
│   ├── types/
│   │   ├── chapter-idea.ts                 # 🔑 ChapterIdeaSchema + conceptBeats/battleBeats/castOverrides/campaignStageIndexes/policies/initiationTrial + WithTranslation
│   │   ├── initial-game-idea.ts            # 🔑 Строгие правила для characterIdeas (ally обязателен, boss запрещен)
│   │   ├── world-summary.ts                # 🆕 worldName / description / 🆕 universe (+ *_translated для worldName/description)
│   │   ├── character-idea.ts               # 🆕 + role?: string (было только на клиенте; validateBossAllegiance читает boss.role)
│   │   ├── enemy-faction.ts
│   │   ├── appearance-dossier.ts           # 🆕 AppearanceDossierSchema = 14 ПЛОТНЫХ визуальных полей от LLM (без portraitPrompt; словесные бюджеты в describe; 🆕 expression = ВЫБОР блока под характер из 8 имён + «— read», raceTraits ≤240, eyes = setting only, accessories = headwear only, palette = 6–8); AppearanceDossier = 14 полей + portraitPrompt (🆕 блочный v20.3); APPEARANCE_DOSSIER_FIELDS = 14 (prompt не переводится)
│   │   └── race-dossier.ts                 # 🆕 RaceDossierSchema = 2 поля (race + anatomy ≤~30 слов / 240 симв., только видовая анатомия) + 🆕 RACE_CANON_REV = 2 + RaceDossierEntry { race, key, dossier, translated?, lang?, updatedAt, 🆕 universe?: string|null, 🆕 canonRev?: number }
│   │
│   ├── gen-chapter/
│   │   ├── gen-chapter.ts                  # 🔑 Оркестратор: reconciliation ролей + Promise.allSettled + loadoutPolicy + battleBeatConversations
│   │   ├── types.ts                        # GenChapterParams (chapterPrompt, projectNameEndingInDotLtProj, approvedIdea, 🆕 initialGameIdea?), GenChapterResult
│   │   ├── build-events.ts                 # 🔑 Сборка событий: victoryCondition + battleBeatEvents + безоружный старт + экономика под концепт
│   │   ├── build-level.ts                  # 🔑 Определение protagonistNid (ТОЛЬКО 'ally')
│   │   └── build-new-characters.ts         # Сборка Character[] с portraitMetadata (Civilian → resolveKlassNid)
│   │
│   ├── level/
│   │   ├── assemble-level.ts               # 🔑 Objective из victoryCondition + party=protagonistNid
│   │   ├── get-level-units.ts              # 🔑 Дедуп по nid: один персонаж = один юнит на карте
│   │   └── unit-placement/…
│   │
│   └── events/
│       ├── batch-generate-narrative-events.ts   # 🔑 + battleBeatConversations (в одном LLM-вызове)
│       ├── assemble-battle-beat-events.ts       # 🆕 🔑 Компилятор внутримбоевых моментов → события
│       ├── gen-intro-event.ts
│       ├── gen-outro-event.ts
│       ├── process-event-items.ts               # 🔑 give_item резолв в валидный nid (convoy-проба)
│       └── convert-ai-event-to-event.ts
│
├── portrait-processing/                    # Обработка портретов
│   ├── all-portrait-options.ts             # 🔑 PortraitMetadata[] (git-источник; runtime-оверлей поверх него; + индекс для /game-roster)
│   ├── portrait-library-store.ts           # 🆕 🔑 Runtime-оверлей data/portrait-library.json (upserts/deleted) + applyPortraitLibraryOverlay + 🆕 автоэкспорт в TS (дебаунс ~800 мс, timer тип ReturnType<typeof setTimeout>)
│   ├── write-all-portrait-options.ts       # 🆕 Атомарная запись TS (tmp+rename, skip если не изменился); ручной/авто экспорт, НЕ вызывается на каждый чих
│   ├── sync-portrait-to-projects.ts        # 🆕 Раскатка PNG+offsets в *.ltproj (pushToProjects из add/update; task portraits:sync-projects)
│   ├── library-portrait-image.ts           # 🆕 Кэш сырых PNG библиотеки + invalidatePortraitImageCache; 🆕 crop=1 кропит ТОЛЬКО атлас 128×112; Response отдаёт Uint8Array<ArrayBuffer> копию (TS 5.7 BodyInit)
│   ├── optimize-portrait-png.ts          # 🆕 🔑 ЗАПЕКАНИЕ игрового кадра 96×80 для статиков (🆕 в т.ч. 4:3-исходников v20.3) + lossless-перекод атласов: двухуровневый кейинг (узкая затравка seedTol 6…16 от доминирующего цвета кромки + плавный рост шаг ≤5 / ≤45 + барьер по яркости тёмного контура), sanity-повтор (съели >92% или ink-bbox <18%), matting-деконтаминация каймы (a = d/dF, F = (C−(1−a)·bg)/a), снятие водяного знака (изолированные острова в правом нижнем углу), кроп (6:5 сверху если арт заполняет кадр, иначе ink-bbox) + 🆕 подрезка пустых нижних строк, area-average в premultiplied + порог a ≥ 0.5, 🆕 прижатие арта к нижней границе кадра, palette-snap к палитре исходника (≤256 цветов, фон→KEY, снап в фон запрещён), protect-сдвиг от KEY; 🆕 оригинал статика → assets/portraits/originals/, атлас 128×112 lossless as-is БЕЗ отдельного оригинала (legacy-оригинал атласа снимается); кейинг сеется от кромки → фон кадра всегда точный #80A080 независимо от цвета ключа исходника (в т.ч. шалфейного из генерации); CLI для всей библиотеки
│   ├── auto-frame-portrait.ts              # 🆕 🔑 Полностью переписанный детект offsets. Раньше: канонические адреса (96,48)/(96,64) + грубая сетка шага 8 + XOR — рот уезжал на щёку, блинк притягивался к брови/гогглам. Теперь:
│   │                                       #   1. среди ВСЕХ 32×16-слотов ВНЕ main-кадра ищет ТОЧНЫЕ копии (score ≤ 2) областей main;
│   │                                       #   2. рот = САМАЯ НИЖНЯЯ точная копия (а не канонический адрес);
│   │                                       #   3. глаза = точная копия строго над ртом по вертикали и рядом по X;
│   │                                       #   4. если точной копии глаз нет (канон хранит только half/closed) — ищет резкий глобальный минимум среди «глазных» слотов в полосе над ртом (UNIQUENESS ×2.5 от соседа);
│   │                                       #   5. третий эшелон: кожная маска + покрытие чернил (DARK_LUMA) с tie-break вниз;
│   │                                       #   6. полный фолбэк на прежний XOR;
│   │                                       #   7. канонические (24,24)/(16,40) — только если ничего не нашлось.
│   │                                       #   Возвращает `blinkSource` / `mouthSource`: "exact-copy" | "slot-minimum" | "band-mask" | "canonical"
│   ├── canonical-species.ts                # 🆕 🔑 Канонический ключ вида: нормализация орфографии и подвидов (ork/orcs/ork-boy → "orc", gretchin → "grot", пустота/"human"-синонимы → "human"). Используется и сервером, и клиентом (speciesKey/speciesLabel в helpers.ts)
│   ├── backfill-portrait-metadata.ts       # 🆕 🔑 Бэкапилл новых полей метаданных для уже созданных портретов:
│   │                                       #   • библиотека: пакетный LLM-прогон ИЗ СУЩЕСТВУЮЩЕГО описания (vibe/clothing/traits) → facialExpression/skinColor/не-человеческий species, chunks по 20, temperature 0.2;
│   │                                       #   • species детерминированно: пусто/"human"-синоним → "human" (без LLM);
│   │                                       #   • игры: детерминированно из appearanceDossier (race→species, expression→facialExpression, skin→skinColor);
│   │                                       #   • прогресс-маркер data/portrait-checkpoints/portrait-metadata-backfill.json (версионированный, повторный запуск обрабатывает только незаполненное);
│   │                                       #   • автозапуск из GET /portrait-manager/list (один раз на процесс, fire-and-forget через 5 сек);
│   │                                       #   • ручной запуск: POST /portrait-manager/backfill-metadata или deno task portraits:backfill-metadata
│   ├── rename-portrait.ts                  # 🆕 🔑 Переименование nid: библиотека PNG+originals (если original есть — у статика), checkpoint, added-dates, векторы (id+embedding переиспользуются), оверлей+автоэкспорт, и каждый *.ltproj (PNG, portraits.json, units.json, события _source/_source_original/_translations) + force-синк
│   ├── repair-portrait-refs.ts             # 🆕 🔑 CLI-починка ссылок: для каждого unit.portrait_nid и строки манифеста проверяет PNG (сигнатура+IHDR+IEND) и наличие строки в portraits.json; восстанавливает из библиотека→originals→другой проект; регистрирует PNG-сироты; не зависит от читаемости units.json (шаблон default.ltproj)
│   ├── process-all-portraits.ts / gen-portrait-metadata.ts
│   ├── replace-background-color-in-portraits.ts   # 🆕 replace-background = тонкая обёртка над optimizePortraitPng (legacy-CLI, originals только для статиков)
│   ├── save-vectors-for-all-portraits.ts
│   ├── manage-portrait-checkpoints.ts / portrait-metadata-checkpoint.ts
│   ├── build-portrait-embedding-text.ts    # Текст для эмбеддинга портрета (add/update). 🆕 Добавляет `Facial Expression:` строку только если поле есть — старые векторы без него остаются байт-в-байт идентичными
│   └── get-all-portrait-paths.ts / extract-creators.ts / test-*.ts
│   # ⚠️ normalize-static-portrait.ts (ранний destructive-ресайз в 96×80) УСТАРЕЛ и удалён из пайплайна —
│   #   его роль закрыли optimize-portrait-png.ts (bake кадра с сохранением оригинала статика) + движок (pre-baked passthrough).
│
├── map-processing/lib/save-vectors-for-all-maps.ts
├── music-processing/save-vectors-for-songs.ts
├── scene-background-processing/save-vectors-for-all-scene-backgrounds.ts
├── map-region-processing/
│   ├── get-houses-and-villages-for-map.ts
│   └── get-house-and-village-events-and-regions.ts
│
├── vector-db/
│   ├── similarity-search.ts / create-embedding.ts / generate-and-store-vector.ts
│   ├── vector-store.ts / init.ts / init-electron.ts / seed-vectors.ts
│   ├── save-vectors-for-{portraits,items,maps,music}.ts
│   ├── types/vector-type.ts
│   ├── data/                               # Runtime data (рабочие копии)
│   │   └── ui-translation-cache/          # 🔑 Кэш переводов UI-строк: <lang>.json
│   └── seed-data/                          # Seed data (исходники для git)
│
├── data/                                   # Runtime данные и checkpoint'ы
│   ├── portrait-library.json               # 🆕 🔑 Оверлей runtime-библиотеки портретов (upserts/deleted); НЕ в графе модулей → --watch не рестартит
│   ├── generated-portraits/                # 🆕 Кэш результатов генерации: <game>__<unit>.png + .json (width/height/promptHash/savedAt) — восстановление превью после закрытия карточки / рестарта; 🆕 promptHash не даёт показывать превью, сделанное по устаревшему канону (в т.ч. по канону до v20.3 или по прежнему EXPRESSION-блоку)
│   ├── race-dossiers/                      # 🆕 <gameNid>.json — ОБЩИЕ каноны анатомии рас (race + anatomy + display-перевод + 🆕 штамп universe и canonRev): один канон на (игра, раса, вселенная, ревизия), строка дословно копируется в raceTraits каждого её персонажа; 🆕 legacy-записи без штампа считаются устаревшими и перегенерируются сами; НЕ в графе модулей
│   ├── portrait-checkpoints/
│   │   ├── portrait-metadata.json          # 125 KB; + fallback-индекс для /game-roster
│   │   ├── portrait-added-dates.json       # 🆕 { name: ISO } — даты добавления для сортировки newest/oldest
│   │   └── portrait-metadata-backfill.json # 🆕 Маркер прогресса бэкапилла новых полей (versioned); повторный запуск бэкапилла обрабатывает только имена вне `done`
│   ├── pending-chapters/                   # <gameNid>.json — кэш готовой главы (post-genChapter, 🆕 включая снапшоты внешности)
│   ├── approved-drafts/                    # 🆕 <project>-<chapter>.json — утверждённый драфт главы + концепт кампании
│   └── llm-cache/                          # Per-call LLM кэш: <gameNid>/<chapterNumber>-<promptHash>/*.json
│
├── game-engine-io/
│   ├── initialize-project.ts               # Slug из originalTitle; ⚠️ font-логики НЕТ — шрифт наследуется из шаблона default.ltproj
│   ├── save-default-title-image.ts
│   ├── delete-suspend-save.ts
│   ├── read-or-create-json.ts
│   ├── get-project-class-nids.ts           # 🔑 Читает classes.json проекта (кэширован)
│   ├── repair-project.ts
│   ├── create-new-project.ts               # Копирует шаблон default.ltproj (включая resources/fonts/CyrillicFont.ttf)
│   ├── modify-constant.ts / modify-equation.ts / modify-item.ts
│   ├── write-chapter/
│   │   ├── write-chapter.ts                # 🔑 Протягивает targetLanguage до appendEvents + appendParty + assertLevelIntegrity
│   │   ├── append-events.ts                # 🔑 Применяет перевод к _source + сохраняет EN-канон даже без перевода
│   │   ├── append-level.ts                 # 🔑 Upsert (не append-duplicate) + fallback не теряет уровень
│   │   ├── append-party.ts                 # 🆕 🔑 Создание партии протагониста в parties.json
│   │   ├── append-translations.ts          # UI-строки в game_data/translations.json
│   │   ├── write-stub-chapter.ts           # Stub главы N+1 после пролога
│   │   ├── remove-level.ts / remove-events.ts
│   │   └── remove-stub-level.ts / remove-stub-event.ts
│   └── write-character/
│       ├── write-character.ts              # 🔑 Предохранитель: resolveKlassNid перед записью в units.json
│       ├── write-characters.ts
│       ├── append-portraits-json.ts
│       └── append-units.ts
│
├── types/
│   ├── game.ts / chapter.ts / dead-character-record.ts   # ⚠️ DeadCharacterRecord сервера = {name, role}
│   ├── fe8-class.ts                        # FE8ClassSchema + FE8ClassToLTNidMap
│   ├── events/event.ts                     # _source + _source_original + _translations
│   ├── character/character.ts              # 🆕 Character: characterIdea_translated + appearanceDossier (🆕 снапшот ролла v20.3; race sticky, raceTraits из общего канона расы) + 🆕 introducedInChapter?: number
│   ├── character/unit-data.ts
│   ├── level.ts                            # Level.units: дженерики несут klass/faction/level/items
│   └── portraits/portrait-metadata.ts      # 🆕 + staticPortrait? (выводится сервером из размера PNG) + 🆕 facialExpression? (что делает лицо: брови/рот/read в 2-6 словах)
│
├── db/games.ts                             # SQLite база игр (narrative_overview, original_title, 🆕 world_summary.universe); 🆕 normalizeGameDossiers при КАЖДОМ чтении (getGameByNid/getAllGames) — авто-пересборка portraitPrompt (блочный v20.3) без Re-roll; 🆕 кэш расы НЕ читается (общая анатомия уже лежит в raceTraits) → promptHash стабилен
│
├── lib/
│   ├── native-portrait-picker.ts           # 🆕 🔑 Тёплый PowerShell-пикер: OS-диалог в папке портретов (READY/OPEN/OK/CANCEL/ERR, watchdog, probe)
│   ├── short-uuid.ts / sluggify.ts
│   ├── current-logger.ts                   # setCurrentLogger({ projectName, chapterNumber })
│   ├── friendly-error.ts                   # toFriendlyError → { title, description } для UI
│   ├── remove-existing-game.ts
│   └── formatting/replace-bad-characters.ts
│
└── assets/                                 # portraits, generic-portraits (Man1..3/OldMan1/Woman1..2 — жители!), maps, music, items, tilesets, …
└── portraits/
├── <name>.png                      # 🆕 Библиотечный файл: атлас 128×112 = lossless as-is (сам файл и есть нетронутые пиксели); статик = ГОТОВЫЙ игровой кадр 96×80 (фон #80A080, бюст прижат к низу)
└── originals/<name>.png            # 🆕 ТОЛЬКО нетронутые аплоады статиков (≠128×112): единственное место с полным качеством, источник для re-bake/восстановления; атласы здесь НЕ хранятся
# ⚠️ кириллического TTF здесь НЕТ — единственный источник шрифта: *.ltproj/resources/fonts/
```## 🎯 Верность концепту: системные гарантии
Проблема: раньше пайплайн терял ~66% битов пользовательского концепта. Причины:
1. **Двойной драфт**: `/draft-chapter-idea` → review → `/generate-next-chapter` → внутри gen-chapter снова
`genChapterIdea` по плоскому тексту. Второй LLM-проход перепридумывал каст и роли.
2. **Проза вместо событий**: `ChapterIdea.battle` был только текстом, внутримбоевые моменты (трофей, отбор добычи)
физически не выполнялись движком.
3. **Шаблонный boilerplate**: `build-events.ts` жёстко добавлял `arrange_formation` + `_convoy` + 10×`add_market_item` +
`give_money;1000` независимо от концепта.
4. **Обязательный босс-слот**: любой крупный персонаж из концепта (даже дружественный варбосс) попадал в слот `boss` →
убивался через `win_game`.
5. **Инверсия ролей в ростере**: `genInitialGameIdea` мог выдать нобов-наставников как `boss`, без `ally` протагониста.
6. **Дубли в ростере**: `Krivach` и `Gorgutz` размножались при каждой перегенерации главы (`regenerate-current-chapter`
не чистил `newCharacters`).
### Контракт `ChapterIdea`
```typescript
interface ChapterIdea {
title, intro, battle, outro,
boss: CharacterIdea,                          // firstSeenAs='boss', всегда враг
newPlayableUnits?, newNonBattleCharacters?,
enemyFaction: EnemyFaction,
// 🆕 Верность концепту
conceptBeats?: ConceptBeat[]                  // Атомарный чек-лист требований концепта
battleBeats?: BattleBeat[]                    // Исполняемые внутримбоевые моменты
initiationTrial?: InitiationTrial             // Нелетальный ритуал с дружественным NPC
castOverrides?: CastOverride[]                // Исправление ролей персонажей из начального ростера
campaignStageIndexes?: number[]               // Какие этапы кампании покрывает глава
victoryCondition?: VictoryCondition           // defeat_boss | rout_all_enemies | survive_turns | protect_unit | seize_tile | reach_tile
surviveTurns?: number
loadoutPolicy?: { weaponlessStart?, scavengeWeaponInBattle? }
economyPolicy?: { currency?, grantMoney?, openMarket?, convoy? }
endOfChapterChoice?: { displayText, options } // Только нелинейные главы
displayTranslation?: ChapterDisplayTranslation
}
```
### Четыре валидатора с ретраями (MAX_DRAFT_ATTEMPTS = 3)
| Валидатор | Что проверяет |
|-----------|---------------|
| `validateConceptCoverage` | conceptBeats полный, ≤25% dropped, причины валидны, все персонажи упомянуты, политики соответствуют концепту |
| `validateBossAllegiance` | босс ≠ союзник, firstSeenAs='boss', профиль не «friendly gatekeeper» |
| `validateCastAllegiance` | есть 'ally' протагонист, ростер без 'boss', каждый 'enemy non-boss' обоснован, override валидны |
| `validatePlayerInIntro` | каждый 'ally' упомянут в intro |
### Approved-draft-store (устранение двойного драфта)
`server/data/approved-drafts/<project>-<chapter>.json` хранит **полную** `ChapterIdea` (со всеми новыми полями) +
концепт кампании. `gen-chapter.ts` ищет по `(projectName, chapterNumber)` и, если blueprint не менялся, **использует
структуру как есть** без второго LLM-вызова. TTL = 24 часа.
### Campaign Blueprint (постоянный концепт)
`game.narrativeOverview` передаётся в `genChapterIdea` как `narrativeOverview`. Драфтер:
- режет концепт на нумерованные этапы (`Уровень N` / `Level N` / `Stage N`);
- отслеживает какие этапы закрыты через `campaignStageIndexes` предыдущих глав;
- текущая глава обязана покрывать следующий открытый этап (пассивные этапы без боя склеиваются с соседними);
- `plotDirections` — системные направления (механики, эскалация, символический финал), **не** конкурирующий план глав.
### Reconciliation ролей
В `gen-chapter.ts` функция `reconcileRoster` перед дизайном юнитов применяет `castOverrides` к
`initialGameIdea.characterIdeas` и **детерминированно** снимает 'boss' с любого ростерного персонажа (кроме настоящего
босса главы). Это страховка для старых игр, где ростер уже сохранён с неверными ролями.
### Компиляция battleBeats
`assemble-battle-beat-events.ts` превращает `BattleBeat[]` в реальные события движка:
- `battle_start` → команды в хвост intro
- `turn` → событие `turn_change` с `game.turncount >= N`
- `after_combat` → `combat_end`
- `enemy_death` → `unit_death`
- `itemAction='give'/'take'` → `give_item;<recipient>;<resolvedNid>` (itemNid резолвится через `processEventItems` с
convoy-пробой, чтобы не затереть получателя)
Диалоги для битов генерируются в **одном** `batchGenerateNarrativeEvents`-вызове как `battleBeatConversations` (
Record<
nid, conversation>).
### Победа по концепту
`assembleLevel` и `buildEvents` читают `victoryCondition`:
- `defeat_boss` → `game.check_dead("${bossNid}")` + `win_game`
- `rout_all_enemies` / `protect_unit` → `len(game.get_enemy_units()) == 0`
- `survive_turns` → `turn_change` + `game.turncount >= N`
Objective-строки берутся из `ENGINE_UI_STRINGS` (`"Defeat boss"`, `"Defeat all enemies"`, `"Survive"`,
`"Party dies"`),
поэтому они переводимы.
### Экономика и оружие под концепт
В `build-events.ts` пролог больше не выдаёт шаблонный boilerplate безусловно:
- `economyPolicy.convoy !== false` → `game_var;_convoy;True`
- `economyPolicy.openMarket !== false && currency ∉ {none, teeth}` → магазин
- `economyPolicy.grantMoney` (или 0 если teeth/none) → `give_money`
В `create-unit-datas.ts` при `loadoutPolicy.weaponlessStart` содержит имя персонажа — у него **не выдаётся оружие**,
только неоружейные предметы. В `build-events.ts` такому юниту на старте выдаётся `give_item` с базовым оружием по его
weapon ranks (страховка проходимости), **если** battleBeat не выдаёт оружие в бою.
### Партия и целостность уровня
`append-party.ts` создаёт запись в `parties.json` для `level.party` (клонированием шаблона), чтобы ссылка не вела в
пустоту. `write-chapter.ts` после всех операций запускает `assertLevelIntegrity` — сверяет `party`/`roam_unit`/
`objective.win` в levels.json с каноном главы и перезаписывает при расхождении. Это защита от перезаписи файла
редактором LT.
### Чистка ростера при перегенерации
`regenerate-current-chapter.ts` при `chapters.pop()` теперь удаляет из `game.characters` и `game.usedPortraits` только
тех персонажей, кто **нигде больше не используется** (нет в оставшихся главах и на их картах). `deadCharacters` тоже
очищается от смертей удалённой главы. `create-next-chapter.ts` сливает ростер через `mergeCharacters` (по nid) вместо
конкатенации — дублей больше не возникает.
---
## 🌐 Переводы событий: `_source` как источник правды для движка
Движок Lex Talionis исполняет команды из `event._source` (через `EventPrefab.source`). Поле `_translations` **движок не
читает**. Поэтому чтобы игра реально показывала переведённый текст, перевод должен быть записан **в сам `_source`
файла `events.json`**. Английский канон сохраняется параллельно.
### Как это работает
```text
1. genChapter → события в памяти: _source = английский канон
2. createNextChapter → translateStrings → массив переводов
3. appendEvents:
├─ Если targetLanguage задан:
│   event._source_original = event._source   (английский канон)
│   event._source          = перевод          (движок исполнит это)
└─ В БД (game.chapters[i].events) сохраняется английский _source (канон)
```
### `append-events.ts` — ключевая функция
Принимает `targetLanguage` через `writeChapter`. Для каждого события **контент-aware** определяет, где английский канон,
а где перевод:
- Для кириллических языков (`ru`, `uk`, `bg`, `be`, `sr`, `mk`) собирает все три кандидата (`_source`,
`_source_original`, `_translations[lang]`) и выбирает:
- **EN-канон** = массив с латиницей и без кириллицы (`isEnglishLines`);
- **RU-перевод** = массив с кириллицей (`hasCyrillic`).
- Это само-лечит **инверсию полей**, которая могла произойти из-за старых багов (когда `_source` содержал английский,
`_source_original` — русский, а `_translations.ru` снова английский). Имена полей игнорируются, решение принимается
только по содержимому.
- Неконтентный фоллбэк (не кириллический язык) доверяет полям, как раньше.
- 🆕 **Если перевода нет** (targetLanguage не задан или упал переводчик), английский канон **всё равно сохраняется** в
`_source_original` — раньше он терялся, если перевод падал.
### Кнопка Translate для существующих игр
`translate-locale.ts::translateGameEvents` читает уже записанный `events.json` проекта и **контент-aware** находит канон
и существующий перевод:
- Собирает три кандидата из `_source`, `_source_original`, `_translations[lang]`.
- Переиспользует готовый перевод без LLM **только** если он действительно на целевом языке, параллелен канону и
отличается от него.
- 🆕 Если английского канона нет (потерялся из-за старых багов), но есть кириллический массив — событие переиспользуется
без LLM, `_source_original` НЕ затирается русским.
- Переводит **все** текстовые команды:
- `speak;<speaker>;<text>` → только `<text>`.
- `message;<text>` → `<text>`.
- `choice;<nid>;<displayText>;<opt1,opt2,...>` → `displayText` + **все** опции.
- `chapter_title`, `narrate`, `alert`, `banner`, `textbox` → их текстовый аргумент (таблица `GENERIC_TEXT_ARGS`).
- Хвостовые аргументы команд (позиция портрета, стиль, флаги choice и т.п.) **сохраняются** при пересборке — раньше они
терялись.
- Перезаписывает `_source` файла и кладёт перевод в `_translations[lang]` (для повторного перевода).
- Также компилирует `.po` → `.mo` через Babel (`%Y-%m-%d %H:%M` — Babel-совместимый формат даты) или fallback `msgfmt`.
- UI-строки пишутся в `game_data/translations.json` через `appendTranslations`.
### Правила перевода событий
- `speak;<speaker>;<text>` — переводится только `<text>`.
- `message;<text>` — переводится.
- `choice;<nid>;<displayText>;<opt1,opt2,...>` — переводятся `displayText` и **все** опции, в том же порядке.
- Функция `take()` безопасна: если перевод пустой или его не хватает — подставляется оригинал.
- Сбой перевода **не фатален**: пайплайн продолжается на английском, в логе
`Translation failed — continuing with English only`.
---
## 🔤 UI-строки движка: `translations.json` + ENGINE_UI_STRINGS
Движок ищет строки через `text_funcs.translate(key)` → `DB.translations.get(key).text`. Ключ = **точная английская
строка**. Перевод лежит в `game_data/translations.json`.
### Три источника переводов
1. **Родные записи `translations.json`** — те, что уже есть в файле (описания настроек, shop-строк, record headers и
т.п.). Редакторские строки из `base.pot` пропускаются.
2. **`ENGINE_UI_STRINGS`** (`engine-ui-strings.ts`) — курируемый список игровых меток: меню титульника, внутриигровое
меню, магазин, статы, типы оружия и т.д. ~200 строк.
3. **`UI_TRANSLATION_OVERRIDES`** — жёсткие переводы коротких меток поверх спрайтов фиксированной ширины (меню
New/Load/Restart/Continue/Extras, `press START`). Машинный перевод тут даёт слишком длинные слова, поэтому они
зафиксированы вручную.
### Оптимизация `translateStrings`
- **Дедупликация:** одинаковые строки переводятся один раз.
- **Бюджет символов:** чанки по 8000 символов / 120 строк (раньше было 30 строк независимо от длины — для коротких
меток это давало ~11 вызовов вместо 1–2).
- **Кэш на диске:** `server/vector-db/data/ui-translation-cache/<lang>.json` хранит английский канон и перевод;
повторный клик Translate не дёргает LLM.
- 🆕 **Кэширование идентичных переводов коротких токенов** (без пробелов, например «MVP», «HP»): модель оставляет
их как есть, и раньше условие `t !== s` не давало им попасть в кэш → повторный LLM каждый клик. Теперь короткие
идентичные переводы кэшируются.
### Повторный Translate
- `.pot` → `.po`: читает уже переведённое из messages.po, переводит только новое.
- UI-строки: берёт из кэша.
- События: если `_translations[lang]` уже есть и совпадает по длине с каноном — применяется без LLM.
- 🆕 Лор персонажей: поля, уже переведённые на тот же язык, пропускаются (без LLM).
---
## 🆕 Перевод лора персонажей: `characterIdea_translated`
### Механизм
Канон `characterIdea` остаётся английским. Перевод кладётся в отдельную
**display-only копию** `characterIdea_translated` + маркер языка `characterIdea_translated_lang`.
Фильтрация/группировка по `gender`/`firstSeenAs` продолжают работать по канону.
### Переводимые поля
`personality`, `classDirection`, `backstory`, `physicalDescription`, `inGameDescription`, `deathQuote`,
`role`, `description`, `motivation`, `gender`, `age`, `affinity`, `firstSeenAs`.
Имена (`firstName`, `fullName`) **никогда не переводятся**.
### Точки генерации
| Место | Когда |
|-------|-------|
| `create-next-chapter.ts` | При генерации главы для новых персонажей (нефатально, до перевода событий) |
| `routes/translate-locale.ts` | По кнопке Translate для существующих игр (идемпотентно по языку) |
### Идемпотентность
`translate-character-lore.ts` пропускает поля, уже переведённые на тот же язык
(`characterIdea_translated_lang === targetLanguage` + поле непустое и отличается от канона).
При смене языка — переводит заново. Повторный Translate **не дёргает LLM** для уже переведённого лора.
### Отображение в карточке
`CharacterDetailModal` использует паттерн `LoreText`: перевод основным текстом,
английский оригинал — под спойлером «Original (English)». Для коротких полей
(Gender/Age/Affinity/Class direction/Role) — просто переведённое значение.
---
## 🎯 Валидация классов: `resolveKlassNid` + `getProjectClassNids`
### Проблема (было)
- `build-new-characters.ts` хардкодил `klass: "Civilian"` для небоевых персонажей — такого класса нет в `classes.json`,
игра падала при загрузке.
- FE8ClassToLTNidMap + LLM могли выдавать имена, не присутствующие в реальном списке классов конкретного проекта (
кастомные `Wall25`, `Snag20` и т.п.).
- Фоллбэки в `batch-design-units.ts` (`"Cavalier"`, `"Monk"`, `"Bishop"`) были FE8-именами без сверки с проектом.
### Решение
**Единый валидатор `resolveKlassNid(candidate, validNids, opts)`** в `server/ai/create-unit-data/resolve-klass.ts`:
1. Точное совпадение с `validNids`.
2. Нормализованное совпадение (игнор регистра, пробелов, подчёркиваний).
3. Фоллбэк по роли из существующих классов:
- `civilian` → `Citizen → Recruit → Soldier → Fighter`
- `boss` → `General → Hero → Warrior → Berserker → ...`
- `combat` → `Fighter → Mercenary → Cavalier → Brigand → Archer → ...`
4. Крайний случай: первый класс из `validNids`.
5. Если `validNids` пуст (проект не передан / classes.json не читается) — best-effort, кандидат остаётся как есть.
Каждый фоллбэк логируется (`[resolve-klass] Unknown class "X" -> fallback "Y"`).
**`getProjectClassNids(projectNameEndingInDotLtProj)`** в `server/game-engine-io/get-project-class-nids.ts` читает
`game_data/classes.json` проекта и кэширует список nid'ов (файл не меняется во время генерации).
### Точки применения
| Место | Что было | Что стало |
|-------|----------|-----------|
| `create-unit-data.ts` | `klass: FE8ClassToLTNidMap[klass]` | `resolveKlassNid(FE8ClassToLTNidMap[klass], validNids, {role, unitName})` |
| `create-unit-datas.ts` | то же | то же |
| `get-level-units.ts` (дженерики) | `klass: FE8ClassToLTNidMap[ge.class]` | `resolveKlassNid(...)` |
| `build-new-characters.ts` (небоевые) | `klass: "Civilian"` | `resolveKlassNid("Civilian", validNids, { role: "civilian" })` → `Citizen` |
| `write-character.ts` | без предохранителя | `resolveKlassNid` перед `appendUnit` (страховка от любых путей) |
| `gen-chapter.ts`, `build-level.ts`, `build-new-characters.ts` | не принимали `projectName` | принимают `projectNameEndingInDotLtProj` и протягивают его через `genChapter` |
---
## 🔤 Кириллица и TTF-фоллбэк шрифта
### Проблема
Битмап-шрифты движка (`text.png`, `convo.png`, `bconvo.png` и т.д.) содержат только ASCII-глифы. При рендере кириллицы
`BmpFont` падал в ветку `unknown char` и рисовал ромбик с «?».
### Решение — авто-фоллбэк через TTF
`lt-maker-fork/app/engine/bmpfont.py` сам находит bundled `.ttf` рядом с листами шрифта (предпочитая
`CyrillicFont.ttf`, который лежит в `resources/fonts/` каждого проекта; сейчас это **Pixelify Sans** — пропорциональный
пиксельный шрифт) и использует его для глифов, отсутствующих в битмап-атласе.
```text
При инициализации BmpFont:
1. Попытка загрузить явно настроенный fallback_ttf ресурса (font_info.ttf_path()).
2. Если его нет — _discover_fallback_ttf(directory) ищет .ttf рядом с .idx/.png.
3. Приоритет: файлы с "cyrillic" в имени → любой .ttf.
4. Кэш _TTF_CACHE по (absPath, size) — TTF грузится один раз на (шрифт, размер).
5. Размер подбирается через _calibrate_ttf_size (CYR_SIZE_DELTA + CYR_CAP_HEIGHT, см. ниже).
При рендере (_get_char_from_surf / _get_stacked_char_from_surf):
1. Если char в chartable → обычный blit из атласа.
2. Иначе если fallback_font есть → render через pygame.font.Font (antialias=False):
- для outline-шрифтов: 1 px ring в secondary colour (4-offset blit)
- для обычных: один цвет
- для stacked: highlight = primary only, shadow = secondary baked at (+1,+1)
- готовые глифы кэшируются в _GLYPH_CACHE, цвета — в _INK_CACHE
3. Иначе — fallback-матрица 5×7 (контур только при scale ≥ 2, на scale 1 — никогда) или print("unknown char: ...")
```
### Размер TTF: калибровка по cap-height атласа + `CYR_SIZE_DELTA` / `CYR_CAP_HEIGHT`
Размер TTF подбирается через `_calibrate_ttf_size`:
- Цель: `target = max(5, min(CYR_CAP_HEIGHT, ref_cap + CYR_SIZE_DELTA))`, где `ref_cap` — cap-height эталонного
латинского глифа атласа (`H/A/E/M/N/O/X/h/a/e`, после снятия 1-px контура).
- **`CYR_SIZE_DELTA = -2`** — кириллица рисуется на 2 px **мельче/легче** латинского cap-height
(отрицательное = мельче, 0 = вровень с латиницей).
- **`CYR_CAP_HEIGHT = 7`** — потолок cap-height кириллицы во **ВСЕХ** шрифтах (`convo` / `nconvo` / `iconvo` /
`bconvo` / `text`). Pixelify Sans чисто растеризуется только на «родных» точках пиксельной сетки: size 13 (cap 9)
даёт правую палку «н» в 2 px против 1 px слева; size 10 (cap 7) — чистый, как в меню. Поэтому кириллица нигде
не поднимается выше cap 7 → size 10, чтобы не попадать в «грязный» кегль.
- Перебираются размеры `5 … height+6`; для каждого рендерятся пробы `Н` / `H` / `О` (без AA), выбирается размер
с cap-height, ближайшим к `target`; перебор останавливается, когда высота превысит `target` больше чем на 1.
Это гарантирует, что кириллица:
- не попадает в «грязный» кегль пиксельной сетки (чистые 1-px штрихи);
- вписывается в высоту ячейки (обычно 16 px);
- baseline совпадает с baseline латинских глифов.
### Vertical alignment: `face.get_ascent()`, а не bbox
**Каждый** TTF-глиф выравнивается по единому baseline — `self._ref_base - face.get_ascent()`. Это критично, потому что
выравнивание по нижнему краю собственного ink-bbox (`bbox.bottom`) поднимало буквы с descender'ами (`р, у, д, щ, ц`)
на высоту descender'а → «пляшущие» буквы разного роста в смешанных словах («ЗагРУзить», «ЕЩё», «игРа»).
Использование `get_ascent()` даёт стабильную baseline для всех глифов независимо от наличия нижних выносных
элементов.
### Отладка: `LT_FONT_DEBUG`
Переменная окружения `LT_FONT_DEBUG=1` включает шрифтовую диагностику:
- при инициализации каждого шрифта печатается строка калибровки:
`FONT <png>: cell=WxH ref_cap=… ref_base=… ttf=<file>@<size> matrix_scale=… stacked=… outline=…`;
- каждый отрендеренный TTF-глиф дамнится в `font_debug/<font>_<char>_l<layer>_ttf<size>.png`.
### Как шрифт попадает в проекты
- **`initialize-project.ts` НЕ содержит font-логики**, в `server/assets` кириллического TTF нет.
- Новые проекты получают `CyrillicFont.ttf` **копированием шаблона `default.ltproj`** (`create-new-project.ts`).
- Поэтому при смене шрифта обязательно обновлять **и `default.ltproj` тоже** — иначе каждая новая игра родится со
старым шрифтом. Это делает `install-cyr-font.ps1` (см. «🛠️ Шрифтовая тулза»).
### Текущий установленный шрифт
- **Pixelify Sans** — пропорциональный пиксельный шрифт (game pixel face). Чисто растеризуется только на «родных»
точках пиксельной сетки, поэтому кириллица держится на size 10 / cap 7 (`CYR_CAP_HEIGHT`). Устанавливается
установщиком во все `*.ltproj` (включая шаблон `default.ltproj`) с MD5-верификацией.
- Предыдущий выбор — **IBM Plex Sans, статический Regular**: инстанснут из variable `IBMPlexSans[wdth,wght].ttf` через
`fontTools.varLib.instancer` (все оси pinned к дефолту, `wght=400`); стоял во всех 5 проектов одинаковым файлом
(MD5-верифицировано). До него — Play / Press Start 2P (см. историю отбора).
- Цепочка бэкапов рядом с каждым `CyrillicFont.ttf`:
- `.bak` — самый ранний шрифт (79160 B, md5 `BC65CE966114D46D9861C623B9F7FD59`), **не затирается никогда**;
- `.bak2` — предыдущий установленный (при очередной смене шрифта текущий уходит сюда).
- История отбора и отсеянные семейства — в разделе «🛠️ Шрифтовая тулза».
### Преимущества подхода
- **Никаких правок `fonts.json`** — работает для всех существующих и будущих проектов автоматически.
- **Никаких новых ассетов** — `CyrillicFont.ttf` наследуется новыми проектами из шаблона `default.ltproj`.
- **Три уровня кэша** — `_TTF_CACHE` по (absPath, size): цветовой вариант шрифта (`text-white`, `text-yellow` и т.д.)
переиспользует тот же TTF-объект; `_GLYPH_CACHE` — готовые поверхности глифов по
(шрифт, цвет, символ, слой, размер, baseline, высота); `_INK_CACHE` — разобранные цвета (primary/outline).
- **`stacked`-шрифты тоже покрыты** — ранее `_get_stacked_char_from_surf` вообще не умел в fallback.
- **Стабильная baseline** — `_render_matrix` и `_ttf_glyph` используют одинаковое выравнивание по `self._ref_base`.
- **Матрица 5×7 — только last-resort** (нет TTF): контур применяется лишь при scale ≥ 2; на scale 1 контур никогда
не рисуется (старый случай «жирного блоба»).
### ⚠️ Физические ограничения рендера (выводы шрифтовых экспериментов)
- На ~10 px **без antialias** и с **1-px контуром** просветы (counters) шириной 1 px физически не выживают: контур
заполняет их → `ж щ ы ю в з е о а б ф д ё` могут сливаться. 1-px просвет + 1-px контур с двух сторон невозможны —
нужны открытые просветы ≥2 px, больший кегль или отказ от контура для кириллицы.
- **Пиксельный шрифт на «родной» сетке — практический выход:** Pixelify Sans спроектирован под малые кегли, на
size 10 (cap 7) рендер чистый. Поэтому `CYR_CAP_HEIGHT = 7` держит кириллицу всех шрифтов на чистом кегле, а
`CYR_SIZE_DELTA = -2` делает её чуть легче латиницы.
- **Превью в браузере (с AA) ≠ рендер в игре.** Любые сравнения шрифтов делать только движковым
`pygame-ce` c `antialias=False` (идеально — через реальный `BmpFont` с outline/stacked), иначе выбор будет по
неверной картинке.
- Копирование глифов между шрифтами через `fontTools`-пены **теряет хинтинг** — на 10 px без AA это заметно.
Лечение: `ttfautohint` после сборки или перевод кириллицы в битмап-атлас.
- Variable-шрифт pygame рендерит в **default-инстансе**, который не всегда Regular → перед установкой инстансить в
статический Regular (`ensure_regular.py`).
---
## 🎨 Главное меню: `TitleOption` и кириллица
### Проблема
Главное меню (New Game / Load / Continue / Extras) рисуется через `menus.Main` → `menu_options.TitleOption`.
`TitleOption.draw_text` рисует латиницу шрифтом `chapter` в **5 проходах** — 4 смещённых на ±1 px копии (тёмный
«контур»), перекрашенных в анимированный цвет + основная. В атласе латинский `chapter` stacked-шрифт имеет теневой слой
в виде **полого внешнего кольца** (`+...+` внутри пусто), поэтому 4 смещения дают ровное кольцо.
Но TTF-рендер кириллицы для stacked-шрифта рисует тень как **залитый смещённый силуэт**. Когда `TitleOption` применяет
4-смещённый трюк к залитому силуэту, объединение копий = **дилатация** всего глифа → все 1-2 px просветы заполняются
тёмным → белые «блобы» вместо читаемых букв.
### Решение (`lt-maker-fork/app/engine/game_menus/menu_options.py`)
Добавлен хелпер `_has_cyrillic(s)` и правки в `TitleOption.draw_text` / `ModeOption.draw_text`:
```python
def _has_cyrillic(s: str) -> bool:
return any('а' <= c <= 'я' or 'А' <= c <= 'Я' or c in 'ёЁ' for c in s)
```
- **Кириллица:** рисуется в **один проход** обычным шрифтом `text` (у которого свой 1-px контур и открытые просветы),
без 4-смещённого трюка. Цвет `white` для `TitleOption` и `grey/white` для `ModeOption` (в зависимости от `ignore`).
- **Латиница:** остаётся как было — анимированный 4-offset контур + основная копия.
- `ChapterSelectOption` чинится автоматически, так как наследует `TitleOption.draw_text`.
Результат: кириллица в главном меню того же веса, что и в диалогах, без слипшихся «блобов», с нормальной baseline.
---
## 💬 Диалоги: разбиение `dialog.py`, flow-автопагинация и портреты у края
### Разбиение `dialog.py` (тот же паттерн, что `title_screen.py`)
Исходный `dialog.py` разбит на **4 модуля по ролям**. Обратная совместимость сохранена: `dialog.py` теперь фасад,
реэкспортирующий публичный API (`__all__`), поэтому существующие импорты (`from app.engine import dialog`,
`from app.engine.dialog import Dialog, ...`) работают без правок.
| Модуль | Содержит |
|--------|----------|
| `dialog.py` | Реэкспорты: `MATCH_DIALOG_COMMAND_RE`, `process_dialog_shorthand`, `DialogState`, `Dialog`,
`DynamicDialogWrapper`, `LocationCard`, `Credits`, `Ending`, `PairedEnding` |
| `dialog_shorthand.py` | Препроцессинг диалогового текста: `MATCH_DIALOG_COMMAND_RE` + `process_dialog_shorthand` (
`\|` → `{w}{br}`, `<br>` → `{br}`, SHIFT_NEWLINE → `{sub_break}`, `{semicolon}/{lt}/{gt}/{lcb}/{rcb}`) |
| `dialog_box.py` | `DialogState`, `Dialog`, `DynamicDialogWrapper` — основной говорящий бокс (обёртка пересоздаёт
`Dialog`, если текст-функция вернула новое значение) |
| `dialog_overlays.py` | `LocationCard`, `Credits` — неговорящие оверлеи (карточка локации, титры) |
| `dialog_endings.py` | `Ending`, `PairedEnding` — экраны концовок (портрет + статистика K/D/H + диалог) |
### Flow-автопагинация (для ВСЕХ диалогов)
**Проблема:** генератор расставляет `|` (page-break) произвольно — ожидание ввода случалось посреди строки, даже когда
в боксе ещё есть место («...стану | БОЛЬШЕ!»).
**Решение** (`Dialog.__init__`, `self._flow = True` — включено для всех диалогов):
```text
1. '|' , '{w}{br}' и '{wait}{br}' в тексте заменяются на пробелы (нейтрализация breaks генератора).
2. Текст переносится по РЕАЛЬНОЙ ширине бокса (text_funcs.line_wrap).
3. _paginate_flow вставляет '{w}{br}' каждые num_lines строк:
wait происходит только когда бокс ПОЛОН или в самом конце — никогда преждевременно посреди строки.
4. Исключение: если в тексте есть явные '{br}' или стилизующие теги '<...>' —
автопагинация пропускается, спец-диалоги сохраняют старое поведение.
```
### Портретные диалоги — почти во всю ширину
- Бокс с портретом растягивается до **`WINWIDTH − 8`**; текст использует почти всю ширину.
- Внутренний горизонтальный padding `_text_pad`: **4 px** для портретных диалогов (строки идут ближе к краю рамки,
меньше пустого места справа), **8 px** — классический для всех остальных.
- Широкий бокс (`width ≥ WINWIDTH − 8`) прижат к `x = 4`; иначе центрируется относительно портрета
(`screen_positions.get_desired_center`), с клампингом в границы экрана.
### Левые портреты прижаты к краю с момента создания (`event_portrait.py`)
**Проблема:** левый говорящий портрет появлялся на MidLeft и «прыгал» к левому краю при открытии диалога.
**Решение:** прижатие происходит в `EventPortrait.__init__` (в момент `add_portrait`), а не при открытии диалога:
- Если `0 ≤ position.x ≤ 24` → `position.x = −ink_bbox.left` реально рисуемого лица.
- Арт имеет прозрачные поля, поэтому offset считается по **bounding box фактически нарисованного** (и, если нужно,
**отзеркаленного** — `mirror`) main-портрета, а не по номинальной ширине 96 px.
- Результат: портрет сразу стоит вплотную к левому краю экрана и **не двигается** при открытии диалога
(в `dialog_box.py` оставлен NOTE: left-pinning happens in `EventPortrait.__init__`).
### Встроенные speak-стили (`speak_style.py`)
Форк добавляет к стандартным стилям (`__default`, `__default_text`, `__default_help`, `noir`, `thought_bubble`,
`boss_convo_left` / `boss_convo_right`, `overworld_narration`) **пять новых встроенных стилей**:
| Стиль | Вид | Назначение |
|-------|-----|-----------|
| `hint` | `menu_bg_parchment`, по центру, ширина `WINWIDTH − 16`, 3 строки, без хвоста, `flags={'flow'}` | Интро /
hint-панель: почти во всю ширину; narration читается сплошняком, без рубки посреди предложения |
| `cinematic` | Без фона, по центру, серый, 5 строк, шрифт `chapter`, без курсора и хвоста | Кинематографичные вставки |
| `narration` | `menu_bg_base`, позиция `(4, 110)`, ширина `WINWIDTH − 8`, белый, без хвоста | Narration внизу экрана |
| `narration_top` | То же, позиция `(4, 2)` | Narration вверху экрана |
| `clear` | Без фона, белый, без курсора и хвоста | Прозрачный текст поверх сцены |
Флаг `flow` у `hint` означает «`|` генератора ведут себя как пробелы»; фактически автопагинация включена для всех
диалогов (`_flow = True` в `Dialog`), а `hint` дополнительно задаёт широкий пергаментный бокс на 3 строки.
---
## 🛠️ Шрифтовая тулза (вне репозитория, `C:\fe-infinity-lt-clone\`)
### Python-окружения — важно не путать
| Интерпретатор | Содержимое | Назначение |
|---------------|------------|------------|
| `fe-infinity-lt\electron\python_embed\python.exe` | **pygame-ce==2.3.2** | 🔑 Движок и редактор на Windows (`run-game.ts` / `run-editor.ts` → cwd `lt-maker-fork` → `run_with_embedded_python.py` / `run_editor_with_embedded_python.py`). Этим же питоном делать превью шрифтов |
| `fe-infinity-lt\electron\bin\python\python_embed\python.exe` | то же | Запасной путь (fallback в run-game.ts / run-editor.ts) |
| `C:\fe-infinity-lt-clone\.venv` (Python 3.11.9) | **fonttools есть, pygame НЕТ** | Инстансинг variable-шрифтов, font_mixer. Для превью не годится |
| macOS/Linux ветка run-game.ts | системный `python` | `run_engine_for_project.py` / `run_editor_for_project.py` (dev) |
### `install-cyr-font.ps1` — установщик кириллического шрифта
Идемпотентный PowerShell-скрипт (шрифт выбирается переменной `$Chosen`; текущий установленный — **Pixelify Sans**,
см. «Текущий установленный шрифт»). Шаги:
```text
1. Скачивание: google/fonts GitHub API (перебор лицензий ofl → ufl → apache),
приоритет: static Regular → static upright (не Italic) → variable upright.
Кэш %TEMP%\cyrfonts переиспользуется (повторный запуск = 0 API-запросов).
Опциональный $env:GITHUB_TOKEN против лимита 60 запросов/час.
1b. Variable → статический Regular: ensure_regular.py (fontTools.varLib.instancer,
все оси pinned к дефолту, wght=400) → <family>.reg.ttf.
Если fonttools недоступен — ставится как есть (default-инстанс) с предупреждением.
2. Установка (если $Chosen задан; '' = только превью):
цели = resources/fonts/CyrillicFont.ttf во ВСЕХ *.ltproj (включая default.ltproj — шаблон!)
+ рекурсивные сканы server/ и electron/ на мастер-копии.
Каталоги-бэкапы *.ltproj.bak.* НЕ трогаются.
Бэкап: .bak не затирается никогда; если .bak уже есть → текущий уходит в .bak2.
После копирования — MD5-верификация каждого целевого файла.
3. Превью: движковый python (python_embed → bin-вариант → .venv → PATH; если pygame нигде нет —
pip install pygame-ce==2.3.2 в .venv), sizes=[10], antialias=False,
sample «ЖЩжщ Жужелица Щука Ещё Загрузить 0123456789», апскейл ×5 nearest,
bg (24,32,40) / fg (248,248,248) → C:\fe-infinity-lt-clone\font_preview.png (Invoke-Item).
```
**Перед запуском закрыть игру и редактор** — pygame держит TTF открытым, залоченный файл не перезапишется.
Смена шрифта = поменять `$Chosen` и запустить снова (скачивание пропустится).
### Кэш шрифтов `%TEMP%\cyrfonts`
`<family>.ttf` (скачанный), `<family>.var.ttf` (сырой variable), `<family>.reg.ttf` (инстанснутый Regular),
`ensure_regular.py`, `preview.py`. Сырые `.var` и дубли при наличии `.reg` в списки не попадают.
### История отбора шрифта (вкус пользователя)
- Понравилось: **Play на 10 px**. Финалисты: `play`, `ubuntu`, `ptsanscaption`, `ibmplexsans` → был выбран IBM Plex
Sans.
- **Текущий шрифт — Pixelify Sans** (пропорциональный пиксельный): установлен после IBM Plex Sans; чисто
растеризуется на «родных» кеглях пиксельной сетки (size 10 / cap 7), кириллица держится на cap ≤ 7 во всех шрифтах.
- **Отсеяны (не предлагать снова без новых аргументов):** ptsans, ptsansnarrow, pressstart2p, tiny5, russoone,
ubuntucondensed, firasans, didactgothic, philosopher, ubuntumono, jetbrainsmono, golostext, roboto.
- **Не оценивались:** inter, lato, opensans, notosans, sourcesans3, manrope, onest, commissioner, rubik, exo2, cuprum,
jura, arimo, cantarell.
- Факты о `google/fonts`: IBM Plex Sans, Roboto, Open Sans, JetBrains Mono, Golos Text, Tiny5 — **только variable**;
статические Regular есть у Play, PT Sans (Caption), Ubuntu (Condensed/Mono), Fira Sans, Russo One, Press Start 2P,
Didact Gothic, Philosopher. У всех перечисленных семейств кириллица подтверждена по METADATA.pb.
- Загадка дампа: файл 118204 B (md5 CCB1…) = **Press Start 2P** — его ставил ранний прогон до Play/IBM Plex.
### `font_mixer.py` — эксперимент, ⚠️ ОТЛОЖЕН
Локальный веб-инструмент (`http.server` + `fontTools`, запуск `.venv`-питоном, порт 8765): весь алфавит клетками,
стрелки ▲▼ по ховеру листают шрифт **для отдельной буквы**, живая строка-пример сочетания, «Готово» собирает микс-TTF
(база = самый частый шрифт; глифы копируются `RecordingPen → TransformPen → TTGlyphPen` с нормализацией UPM и
пересчётом `hmtx`), «Установить» раскладывает по проектам с бэкапами и MD5.
**Почему отложен:** браузерное превью рендерит с antialiasing и не воспроизводит движковый mono-рендер с 1-px
контуром/stacked — выбор по такой картинке не соответствует игре. Плюс копирование глифов теряет хинтинг, а замена
базового глифа (напр. `И`) тянется в композиты (`Й`). Если возвращаться — сначала harness через реальный `BmpFont`,
потом `ttfautohint` или битмап-атлас. Артефакт сборки: `C:\fe-infinity-lt-clone\mixed_font.ttf`.
### PowerShell-грабли (проверено на практике)
- **Переменные регистронезависимы:** `$Pick` и `$pick` — одна переменная; цикл, пишущий `$pick`, затирал выбор `$Pick`
→ `unknown Pick: @{name=…}` и `Copy-Item : Path = NULL`.
- `$ErrorActionPreference = 'Stop'` + редирект stderr нативных команд (`2>&1`) даёт ложные ошибки → нативные команды
проверять по **`$LASTEXITCODE`**; `try/catch` падение нативной команды НЕ ловит.
- При paste в консоль каждый блок выполняется отдельно: `throw` убивает только текущий блок, следующие продолжают
выполняться (полу-выполненный скрипт).
- `Copy-Item` **сохраняет LastWriteTime источника** — mtime файла ≠ время установки (археология по датам врёт).
- GitHub API без токена: 60 запросов/час на IP; `skip … (API limit?)` → подождать час или задать `$env:GITHUB_TOKEN`.
- Диагностика — одним блоком PowerShell с выводом в один txt (`font-diag.txt`) и `Invoke-Item`.
- **`@() | ConvertTo-Json` возвращает `$null`** (пустой массив через pipe не даёт вывода) → последующий
`[Regex]::Replace($null, …)` падает с «Значение не может быть неопределенным. Имя параметра: input» и роняет весь
try-блок дампа. Хелперы форматирования JSON обязаны иметь null-guard.
- **PS 5.1 `ConvertTo-Json` эскейпит не-ASCII в `\uXXXX`** — кириллица в дампе нечитаема. Разэскейп:
`[Regex]::Replace($json, '\\u([0-9a-fA-F]{4})', { param($m) [char][Convert]::ToInt32($m.Groups[1].Value, 16) })`
(scriptblock как MatchEvaluator работает и в 5.1, и в 7).
- **WinForms-диалог из фонового процесса** — отдельные грабли видимости (owner должен быть показан И стоять на
экране) — см. «🖼️ Нативный выбор PNG».
---
## 🎨 Портреты: конвейеры и class icons

### Конвейер 1: Генерация портретов (build-time)

```text
1️⃣ ИСТОЧНИК ПРАВДЫ (TypeScript, человекочитаемый)
📄 server/portrait-processing/all-portrait-options.ts (114 KB)
└─ Массив PortraitMetadata[]: originalName, gender, age, species, skinColor, hairColor,
eyeColor, vibe, clothing, headgear, accessories, distinctiveFeatures,
blinkingOffset, smilingOffset, 🆕 staticPortrait?, 🆕 facialExpression?
│
▼ OpenAI Embeddings API
2️⃣ CHECKPOINT (кэшированные AI-метаданные)
📄 server/data/portrait-checkpoints/portrait-metadata.json (125 KB)
│
▼ Векторизация через create-embedding.ts
3️⃣ SEED DATA (исходные векторы в git)
📁 server/vector-db/seed-data/portraits-{male,female}.json
│
▼ Копируются в data/ при старте
4️⃣ RUNTIME DATA (рабочие копии для similarity search)
📁 server/vector-db/data/ → in-memory storage (vector-store.ts)
```

### Конвейер 2: Runtime resolution (при запросе портрета)

```text
GET /portraits/Snirk.png?unitNid=Snirk&project=_spore-to-warlord.ltproj&v=1733525443210
▼
server/routes/get-portrait.ts
1. Резолв через units.json ЗАПРОШЕННОГО проекта (?project=) → { nid: "Snirk", portrait_nid: "orc_portrait_gba" }
(если project не передан или юнита там нет — фоллбэк-скан остальных проектов)
2. Поиск PNG: 🥇 запрошенный проект → 🥈 server/assets/portraits/ (библиотека) → 🥉 другие *.ltproj
3. Чтение PNG header (IHDR) → детект размера
4. 🆕 Кроп imagescript ТОЛЬКО если это атлас 128×112 → 96×80 (левый верхний угол).
Любой другой размер = статичный портрет → отдаётся ЦЕЛИКОМ, без кропа.
В библиотеке статики уже запечены сервером в готовый кадр 96×80.
5. Single-frame PNG + ETag (mtime + размер + хэш пути файла) + Last-Modified
```

**Почему так:** Lex Talionis использует атласы 128×112 (main, blink, talk, smile), но показывает область 96×80 из
левого верхнего угла. Сервер повторяет это кропом, чтобы сайт показывал ровно то же, что и игра.
**🆕 Project-scoped резолв (фикс «залипшего» портрета):** раньше и резолв `unitNid`, и поиск PNG сканировали
**все** `*.ltproj` и брали **первое совпадение**. Если в другом проекте лежала старая копия того же имени
(например `Goblin.png`), она перекрывала свежую копию нужной игры — страница показывала старое лицо, хотя
менеджер и LT Maker показывали новое, а Ctrl+F5 / рестарт не помогали (сервер реально отдавал чужой файл).
Теперь клиент шлёт `?project=<directory>`, сервер резолвит `units.json` и ищет PNG **сначала в этом проекте**,
потом в библиотеке, и только потом в чужих проектах. ETag дополнительно солится хэшем пути файла, чтобы разные
копии одного имени не давали одинаковый ETag (ложный 304).

### 🆕 Каноническая карта атласа 128×112 (GBA FE / Lex Talionis)

Единый источник правды по регионам — используется в `AtlasMap` (клиент, как справочник) и ранее использовалась
в `auto-frame-portrait.ts` как адреса источников. 🆕 **В волне 16 детект больше не верит адресам** (см. ниже).
🆕 **В промпт карта БОЛЬШЕ не подставляется:** сгенерированные портреты — статичные (не атласы), поэтому
`PORTRAIT_ATLAS_LAYOUT_SPEC` удалён; карта осталась только как справочник для UI/автодетекта offsets.
Нумерация совпадает со схемой пользователя.
| # | Регион | Размер | Offset (x,y) | Назначение |
|---|--------|--------|--------------|------------|
| 1 | main | 96×80 | (0,0) | Главный портрет (голова+плечи), эталон геометрии/палитры; глаза открыты, рот закрыт |
| 2 | mini | 32×32 | (96,0) | Мини-портрет (иконка головы) |
| 3 | eyes half-closed | 32×16 | (96,32) | Полузакрытые глаза (blink frame 1) |
| 4 | eyes closed | 32×16 | (96,48) | Закрытые глаза (blink frame 2) |
| 5 | default mouth | 32×16 | (96,64) | Рот по умолчанию (закрытый, не говорит) |
| 6 | talk + smile | 3× 32×16 | (0,80),(32,80),(64,80) | Разговор **с улыбкой**: открытый → полузакрытый → закрытый
рот |
| 7 | talk neutral | 3× 32×16 | (0,96),(32,96),(64,96) | Разговор **без улыбки**: открытый → полузакрытый → закрытый
рот |
| — | unused | 32×32 | (96,80) | Не используется (плоский фон) |
Регионы 3–7 — это 32×16 патчи, которые движок приклеивает поверх main-фрейма (глаза для 3–4, рот для 5–7),
поэтому глаза/рот в них рисуются в той же позиции/масштабе/палитре, что и на главном портрете (копии 1:1, без зума).
`blinkingOffset`/`smilingOffset` в `PortraitMetadata` — это **место назначения** патча на main-фрейме
(куда клеить), а не координаты источника в атласе.
**Фон / colorkey:** весь фон атласа — ровно один плоский цвет **RGB(128,160,128) / #80A080** (шалфейный), opaque.
Это `COLORKEY` движка (`lt-maker-fork/app/constants.py`) — он становится прозрачным в игре; сервер нормализует фон
библиотеки к нему (`optimize-portrait-png.ts`, legacy-обёртка `replace-background-color-in-portraits.ts`).
🆕 **Color-key safety (фикс «дыр в теле»):** прежние широкие допуски протекали сквозь лаймовые хайлайты кожи и
оливковую одежду зеленокожих рас и выедали куски персонажа. Теперь серверный кейинг двухуровневый:

- **затравка** только от краёв, узкий допуск `seedTol 6…16` от доминирующего цвета кромки;
- **плавный рост** только через уже принятых соседей: шаг ≤ `GROW_STEP=5`, глобально ≤ `GROW_GLOBAL=45`;
- **барьер по яркости**: пиксель заметно темнее фона (тёмный контур/волосы) не кеится;
- **sanity-повтор**: съели >92% или ink-bbox схлопнулся <18% → строгий повтор без градиентного роста;
- **matting-деконтаминация каймы**: `a = d(px,bg)/d(F,body)`, `F = (C − (1−a)·bg)/a`;
- **PROTECT_TOL=20**: не-фоновые пиксели около точного KEY сдвигаются от него, чтобы движковый colorkey/flood не сделал
  дыру.
  Движок использует `BG_TOL=14`, `HALO_TOL=26`, `HALO_PASSES=1` + protect-проход в `_key_background`.
  Края — жёсткие пиксельные ступени, без anti-alias-ореолов.

### 🆕 Автодетект offsets: content-driven (волна 16)

**Проблема старого детекта:** канонические адреса источников `(96,48)`/`(96,64)` + грубая сетка шага 8 + XOR.
На реальных атласах это давало мусор: рот уезжал на щёку, блинк притягивало к брови/гогглам (закрытые глаза по XOR
принципиально не совпадают с открытыми), а шаг 8 не позволял попасть в реальную позицию. Диагностика по таблице
слотов показала: **рот в реальных атласах живёт в `(96,80)`** (score 0.00…1.03 — точная копия рта main), а не в
каноническом `(96,64)` (3.1…14.8); точной копии **глаз** не бывает почти никогда (закрытые ≠ открытые, 1.7…5.4),
но у глазного слота есть **резкий глобальный минимум** (1.7 против 19.1 у соседней позиции).
**Новый алгоритм (`server/portrait-processing/auto-frame-portrait.ts`):**

```text
1. Все 32×16-слоты ВНЕ main-кадра (x∈{0,32,64,96}, y∈{0,16,32,48,64,80,96}, кроме внутренних
и плоских/unused) читаются в Uint32Array; main — отдельно.
2. Для каждого слота: грубая сетка шага 4 по main (0..64, 0..64) + локальная доводка шагом 1 (±4)
→ best (ox, oy, score) + runner-up (второй локальный минимум вне окна ±3).
3. ТОЧНЫЕ КОПИИ (score ≤ EXACT_EPS=2):
├─ РОТ  = самая нижняя точная копия (oy ≥ 30) — адрес источника не важен;
└─ ГЛАЗА = точная копия строго над ртом (oy ∈ [mouth−34, mouth−6], |ox−mouth.ox| ≤ 12,
«чернила» в верхней половине патча) — редкий, но точный случай.
4. Если точной копии глаз нет — ОСНОВНОЙ ПУТЬ: среди слотов с «тонкой тёмной линией»
(inkUpper: чернила в верхней половине, высота bbox ≤ 9) ищем в полосе над ртом
резкий глобальный минимум: score ≤ 14, runner-up ≥ score × 2.5, score ≤ 1.6 × собственный
глобальный минимум слота. Берём лучший → blinkSource="slot-minimum".
5. Третий эшелон — кожная маска: тёмная линия патча не участвует в скоринге кожи,
≥60% её пикселей должны лечь на тёмные пиксели main; tie-break среди почти равных —
НИЖНИЙ вариант (гасит системное смещение к брови/гогглам) → blinkSource="band-mask".
6. Фолбэк рта: если точных копий нет — лучший по score слот среди y ≥ 24 (при равенстве —
нижний), а не «первый канонический» → mouthSource="slot-minimum".
7. Если ничего не найдено — КАНОНИЧЕСКИЕ (24,24)/(16,40), НЕ нули: нули клеили патчи
в левый верхний угол кадра → blinkSource/mouthSource="canonical" + notes.
```

Возврат: `{ blinkingOffset, smilingOffset, blinkSource?, mouthSource?, notes? }`,
`OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical"`.
Роуты `/portrait-manager/auto-frame` и `/portrait-manager/fill-json` пробрасывают источники; клиент показывает их
в статус-плашке («source: slot-minimum / exact-copy»). Детект **не бросает** исключение из-за плохой картинки —
только если размер не 128×112.

### Конвейер 3: Class icons — лица дженериков (как в движке)

У дженериков **нет `portrait_nid`.** Движок (`lt-maker-fork/app/engine/icons.py::get_portrait`) берёт им
**иконку класса** из `resources/icons80`:

```python
# icons.py (упрощённо)
image = RESOURCES.portraits.get(unit.portrait_nid)
if not image:  # Generic class portrait
klass = DB.classes.get(unit.klass)
image = RESOURCES.icons80.get(klass.icon_nid)
image = engine.subsurface(image.image, (klass.icon_index[0] * 80, klass.icon_index[1] * 72, 80, 72))
```

Сервер повторяет это в `get-portrait.ts` (ветка `?klass=`):

```text
GET /portraits/_class.png?klass=Soldier&project=_x.ltproj&v=T
1. loadClassIcons(project): classes.json → Map<nid, {icon_nid, icon_index}>; кэш по mtime файла
2. findClassIconFile: скан ВСЕХ *.ltproj (запрошенный проект — первым) → resources/icons80/<icon_nid>.png
3. Кроп imagescript: (icon_index[0]*80, icon_index[1]*72, 80, 72); единичная иконка ≤80×72 с индексом (0,0) — как есть
4. ETag + 304 + no-cache (общая servePng с обычными портретами); не найдено → прозрачный 1×1 (404)
```

- Именование листов: `Generic_Portrait_<ClassNid>` (`class_import.py`: `icon_nid = 'Generic_Portrait_%s' % nid`).
  **Имена могут содержать пробелы/скобки** — например, Mage имеет `icon_nid: "Generic_Portrait_Mage (1)"`; имя файла
  используется как есть (encodeURIComponent только в URL).
- Клиент строит URL через `classPortraitUrl(klass, game.directory, sessionVersion)` из `unit-display.ts`.
- ⚠️ `server/assets/generic-portraits/` (`Man1..3`, `OldMan1`, `Woman1..2`) — это портреты **жителей** (villager
  dialogues), а НЕ лица классов. Лица дженериков — только icons80.

### 🆕 Hardening `icons.py`: восстановление prefab и чиби-фоллбэк

Два отказа, которые закрывает `lt-maker-fork/app/engine/icons.py`:

1. **«Портрет подменился иконкой класса».** Каталог портретов строится по манифесту и требует валидный PNG;
   одна отсутствующая/битая запись ломает загрузку, и `get_portrait` уходил в ветку Generic class portrait.
   Теперь при отсутствии prefab ищется PNG прямо в `resources/portraits` и prefab **регистрируется на ходу**
   (`_recover_portrait`), чтобы его видели диалоги, info-меню и чиби.
   🆕 Путь к `resources/portraits` выводится из **любого другого** ресурсного каталога
   (`icons80/icons32/icons16/tilemaps/panoramas/music`: `.../resources/<kind>/...` → sibling `.../resources/portraits`),
   потому что в аварийном случае каталог портретов **пуст** и вывести путь из него самого невозможно.
2. **«Мини-иконка не показывается».** Чиби-слот `(w-32, 16)` у многих портретов пустой (однородный фон) — раньше
   возвращался прозрачный квадрат. Пустой слот определяется через `get_bounding_rect()` и заменяется кропом головы
   из главного кадра (`_chibi_from_main`). Масштабирование — **nearest** (`transform_scale`): точные значения
   пикселей сохраняются, COLORKEY остаётся точным, фон прозрачен.
   `get_portrait`/`get_portrait_from_nid` дополнительно проходят через `_main_view`: атлас → кроп (0,0,96,80);
   любой другой размер → вся картинка, вписанная nearest'ом в 96×80 (низ-центр) с точным COLORKEY.

### 🆕 Конвейер 4: Fill JSON — метаданные ИЗ КАРТИНКИ (vision-LLM, волна 16)

```text
Досье (Fields или JSON таб) → кнопка «Fill JSON from image» (Sparkles)
▼ POST /portrait-manager/fill-json { imageBase64, originalName? }
server/routes/portrait-manager-fill-json.ts
1. Валидация payload (32 МБ base64) + структурная валидация PNG (сигнатура/IHDR/IEND) + размер из IHDR
2. server/ai/gen-portrait-metadata-from-image.ts:
├─ АТЛАС 128×112: в промпт уходит КАРТА атласа (модель не принимает патчи за других персонажей)
│  + вторым изображением кроп main-фрейма (0,0,96,80), увеличенный ×4 nearest (лицо читабельнее);
├─ СТАТИК: один кадр; если > 1024 px по длинной стороне или > 8 МБ — даунскейл ТОЛЬКО для копии
│  модели (библиотечный файл и originals не трогаются);
└─ промпт требует ВСЕ поля: species/skinColor/facialExpression — ОБЯЗАТЕЛЬНЫЕ ключи
(«human» и реальный тон кожи больше не опускаются), offsets модель НЕ угадывает.
▼ POST http://127.0.0.1:5000/v1/vision/chat/completions (mantella_deepseek/src/vision_chat.py)
3. Прокси прикрепляет файл(ы) к чату chat.qwen.ai (цепочка стратегий, см. «📡 API Endpoints»),
ждёт превью вложений, шлёт промпт, валидирует structured output по схеме, 1 ретрай при провале.
▼ ответ модели → Zod-нормализация (синонимы пола/возраста, чистка «none/n/a», клампы,
species-синонимы → "human", один коррекционный ретрай с текстом ошибки)
4. OFFSETS считает СЕРВЕР: auto-frame-portrait.ts (content-driven, см. выше);
при провале детекта — КАНОНИЧЕСКИЕ (24,24)/(16,40) + warning (НЕ нули);
статик → [0,0] + staticPortrait=true.
▼ ответ { success, metadata (ПОЛНЫЙ), filled[], atlas, staticPortrait, width, height, imageCount,
blinkingOffset, smilingOffset, offsetsSource: "auto-frame"|"fallback"|"static", note (с числами), warnings[] }
Клиент: metaToForm → форма + formToFullMeta → JSON-таб; offsets сервера ПРИМЕНЯЮТСЯ
(не «залипают»); плашка показывает числа и источник; JSON-таб открывается сам.
```

Ничего не сохраняется: Fill JSON — это «заполни форму», решение принимает человек (Save — отдельно).
Требования к прокси: модель **qwen**, авто-режим включён, браузер авторизован в chat.qwen.ai.

### 🆕 Конвейер 5: бэкапилл новых полей для УЖЕ созданных портретов (волна 16)

`server/portrait-processing/backfill-portrait-metadata.ts` добирает `facialExpression` / `skinColor` /
не-человеческий `species` для записей, созданных до волны 16:

```text
БИБЛИОТЕКА (all-portrait-options + оверлей):
• цели = записи без species ИЛИ без facialExpression, вне маркера done;
• species пусто/"human"-синоним → детерминированно "human" (без LLM);
• facialExpression / skinColor / не-человеческий species — пакетным LLM-вызовом
ИЗ СУЩЕСТВУЮЩЕГО ОПИСАНИЯ портрета (vibe/clothing/traits/headgear…), chunks по 20,
temperature 0.2, model "fast" (generateStructuredData, схема { items[] });
• запись: upsertPortraitInLibrary + savePortraitMetadataToCheckpoint + пересчёт
детерминированного эмбеддинга (текст меняется только там, где дописались новые строки;
species="human" строку не добавляет → старые векторы людей не инвалидируются);
• прогресс-маркер data/portrait-checkpoints/portrait-metadata-backfill.json (version 2, done[]) —
повторный запуск обрабатывает только незаполненные имена.
ИГРЫ (db/games, персонажи с appearanceDossier):
• species ← dossier.race || "human"; facialExpression ← read из dossier.expression
(часть после «—»); skinColor ← первый тон dossier.skin; insertGame только при изменениях.
ЗАПУСК:
• автоматически: scheduleMetadataBackfill() из GET /portrait-manager/list — один раз на процесс,
fire-and-forget через 5 с после ответа (не блокирует список);
• вручную: POST /portrait-manager/backfill-metadata или deno task portraits:backfill-metadata.
```

---

## 🆕 Статичные портреты: правило «не 128×112», bake 96×80 и originals только для статиков

### Правило

**Любой PNG размером НЕ 128×112 — статичный портрет.** Он используется как один кадр лица, без моргания и
анимации рта. `blinkingOffset`/`smilingOffset` у статика принудительно `[0,0]`; в метаданных появляется
`staticPortrait: true` — флаг **выводится сервером из реального размера файла** (IHDR) на `list`/`add`/`update`,
клиент его не задаёт и не редактирует.
🆕 **Политика `originals/`:**

- **Атлас 128×112** проходит lossless as-is: размер и пиксели не меняются, библиотечный файл сам является
  нетронутым изображением. Отдельный оригинал ему **не нужен** и **не создаётся**. Legacy-оригинал атласа,
  если он остался от старых прогонов, снимается.
- **Статик (≠128×112)** запекается сервером в игровой кадр **96×80**, а **нетронутый аплоад полного разрешения**
  хранится в `server/assets/portraits/originals/<name>.png`. Это единственное место с полным качеством статика
  и источник для повторного bake / восстановления.
- 🆕 **Волна 14:** сгенерированные портреты приходят из прокси как **4:3 1024×768** (блочный канон промпта);
  бэйк вписывает их в 96×80 без изменений пайплайна (полный кадр по высоте, якорь низ-центр).

### Почему bake на сервере, а не клиентский canvas-ресайз

96×80 = 7680 пикселей. Уменьшать детализированный арт до этого размера необратимо, поэтому клиент больше
**не делает** canvas-даунскейл. Ранние версии пайплайна жали картинку на клиенте и теряли качество до сервера —
от этого отказались полностью:

- **Клиент** (`client/src/routes/portrait-manager/optimize-portrait-png.ts`) — чистый passthrough: читает размеры
  из IHDR (24 байта, без декодирования), проверяет лимит 24 МБ и отдаёт **исходные байты**; canvas не используется.
- **Сервер** (`server/portrait-processing/optimize-portrait-png.ts`) — осознанно запекает игровой кадр 96×80
  для статиков: кейинг фона, деконтаминация каймы, кроп, area-average, palette-snap, точный фон `#80A080`,
  прижатие бюста к нижней границе. Полный оригинал статика сохраняется отдельно, поэтому bake можно повторить.
- **Атлас** 128×112 не запекается и не ресайзится: только lossless-перекод контейнера, если он выигрывает по весу.
- **Движок** (`app/data/resources/portraits.py`) принимает готовый библиотечный кадр; для legacy-неатласов
  произвольного размера сохраняет аварийную нормализацию в памяти при загрузке.

### Серверная подготовка (`server/portrait-processing/optimize-portrait-png.ts`)

```text
АТЛАС 128×112:
1. анализ пикселей и минимальное представление (indexed / gray / RGB / RGBA);
2. адаптивная фильтрация строк + zlib;
3. сборка PNG вручную (IHDR/PLTE/tRNS/IDAT/IEND + CRC32), метаданные отбрасываются;
4. если перекод не выигрывает — возвращаются исходные байты;
5. размер и пиксели не меняются; отдельный original НЕ пишется, legacy-original снимается.
СТАТИК (любой размер ≠128×112) → БАЙК ИГРОВОГО КАДРА 96×80:
1. двухуровневый кейинг фона:
• затравка от краёв, seedTol 6…16;
• плавный рост шаг ≤5 / глобально ≤45;
• барьер по яркости тёмного контура;
• sanity: >92% съедено или ink-bbox <18% → строгий повтор;
2. matting-деконтаминация каймы;
3. снятие водяного знака (мелкие изолированные острова в правом нижнем углу);
4. кроп:
• GRID — арт заполняет кадр: 6:5 от верха (для 4:3-исходника из генерации — полный кадр по высоте)
+ подрезка пустых нижних строк;
• FIT — legacy-картинка с полями: ink-bbox;
5. area-average в premultiplied → un-premultiply → жёсткий порог a ≥ 0.5;
6. вписывание только вниз, якорь НИЗ-ЦЕНТР; финальное прижатие арта к нижней границе кадра;
7. palette-snap к палитре исходника (≤256), снап в цвет фона запрещён;
8. фон кадра = точный движковый #80A080 независимо от цвета ключа исходника;
9. protect-сдвиг не-фоновых пикселей от KEY;
10. минимальное PNG-представление + adaptive filters + zlib;
11. нетронутый аплоад → originals/<name>.png (перезаписывается только при новой картинке).
```

Для пиксель-арта lossless-перекод атласов обычно даёт **−70…90% веса без изменения пикселей**.
Для статиков библиотека хранит **готовый кадр 96×80**, а не полный аплоад; полный аплоад живёт только в `originals/`.

### 🆕 `originals/` — только статики

| Сценарий | Поведение |
|----------|-----------|
| Add статика | нетронутый аплоад → `originals/<name>.png`, библиотека ← bake 96×80 |
| Update статика с новой картинкой | original перезаписывается новым аплоадом, библиотека ← новый bake |
| Update статика без новой картинки | берётся original из `originals/` (если есть) и запекается заново |
| Add/update атласа 128×112 | original **не создаётся**; существующий legacy-original снимается |
| Delete | удаляется библиотечный PNG **и** original статика, если он был |
| Rename | переносится библиотечный PNG и original, если он существует (у статика) |
| Repair | источник восстановления: библиотека → `originals/` → другой проект |
| CLI optimize | статики re-bake из original; атласы lossless as-is, legacy-originals снимаются |

⚠️ Атласные «оригиналы» избыточны: библиотечный атлас и есть нетронутые пиксели. Их наличие в `originals/`
было legacy-поведением безусловной записи и исправлено центральным guard в `saveOriginalPortrait`.

### Движок: синтез атласа в памяти (`app/data/resources/portraits.py`)

Нормализация живёт в **сеттере `PortraitPrefab.image`** — единственной точке, через которую грузят картинку все
потребители (`event_portrait`, `icons`, `info_menu_portrait`, `simple_menu_wrapper`, `string_options`, `dialog_log`),
поэтому правок семи модулей не потребовалось:

```text
атлас 128×112          → сквозной путь, ноль операций;
готовый кадр 96×80     → используется как игровой кадр;
legacy-статик (иной размер) → одноразово (_normalize_done):
• обрезка пустых полей по ink-bbox (грубый скан с шагом ≤16k проб);
• вписывание в 96×80 ТОЛЬКО вниз, smoothscale (усреднение площадей), якорь низ-центр;
• 🆕 фон → точный COLORKEY flood-fill от краёв (BG_TOL=14) + 1 проход каймы (HALO_TOL=26)
+ protect-проход (PROTECT_TOL=18): не-ключевые пиксели около COLORKEY сдвигаются от него;
• mini/чиби 32×32 — ОТДЕЛЬНЫЙ пайплайн через alpha: colorkey → прозрачность, smoothscale по alpha,
наложение ЖЁСТКИМ ПОРОГОМ alpha ≥ 128 на канву COLORKEY (полутонов не бывает → ореол невозможен,
закрытые карманы фона чистые); мини создаётся БЕЗ colorkey, чтобы второй blit (96,16) полностью
перезаписывал регион (иначе строки 16..31 смешивали два наложения);
• blink/mouth-слоты = ТОЧНЫЕ КОПИИ пикселей main в местах назначения offsets → моргание/разговор
становятся визуально пустыми операциями при любых offsets;
• ЛЮБАЯ ошибка → аварийный fallback (nearest scale + обычные blit + глобальный snap фона),
портрет никогда не остаётся пустым; повторных попыток на кадрах нет.
Файл на диске и формат portraits.json не меняются.
```

### Редактор LT Maker

- `app/editor/portrait_editor/portrait_model.py`: импорт принимает **любой** размер (≠128×112 → статик, offsets
  `[0,0]`, файл НЕ перезаписывается; инфо-диалог со списком добавленных статиков); превью и чиби строятся тем же
  пайплайном (ink-bbox → smooth → flood-key; чиби — alpha + жёсткий порог); `auto_colorkey` умеет сплющивать
  PNG с alpha на COLORKEY; `auto_frame_portrait` для статика делает ранний выход.
- `app/editor/portrait_editor/portrait_properties.py`: для статика гасятся Smile/Talk/Blink, оба offset-бокса и
  Auto-guess; плашка «Static portrait — W×H»; превью рисуется целиком без наклейки рта/глаз (кэш по cacheKey).
- `app/editor/unit_editor/unit_model.py`: `get_chibi` делегирует в `portrait_model.get_chibi_pixmap`
  (единый чиби для атласа и статика, кэш по `cacheKey()`).

### Клиент (менеджер)

- Досье: бейдж `static` в заголовке и на карточке; вместо полей offsets и кнопки Auto-detect — панель
  «Static portrait — no offsets»; AtlasMap в static-режиме показывает картинку целиком + бейдж W×H + пояснение;
  строка размеров превью различает атлас as-is / новый файл под bake / готовый кадр 96×80 / legacy-статик под re-bake.
- 🆕 Пояснения про `originals/` относятся к **статикам**: полный оригинал статика хранится в `originals/`,
  атлас 128×112 отдельного оригинала не имеет.
- `portrait-image.tsx`: `object-contain` для нестандартных кадров, чтобы legacy-лицо вписывалось целиком;
  готовые 96×80 рендерятся как стандартный игровой кадр.

### Переименование (`rename-portrait.ts`) и починка ссылок (`repair-portrait-refs.ts`)

- **Rename** больше не запрещён: `originalName` в Edit редактируемо, JSON-таб применяет имя как есть
  (прежний кламп `next.originalName = meta.originalName`, молча откатывавший правку, удалён). Save с изменённым
  именем спрашивает подтверждение и шлёт `rename: true`; сервер переносит nid сквозь библиотеку PNG+originals
  (original переносится, если существует — у статика), checkpoint, added-dates, векторы (id и embedding
  **переиспользуются** — чистый rename не дёргает прокси :5000), оверлей+автоэкспорт и каждый `*.ltproj`
  (PNG, `portraits.json` с сохранением offsets, `portrait_nid` в `units.json`, ссылки в событиях
  `add_portrait/remove_portrait/move_portrait/bop_portrait/expression/speak/change_portrait`
  во всех `_source`, `_source_original`, `_translations`; совпадения только точные по аргументу). Коллизия имён →

409. В selection-режиме после rename клиент сразу делает re-assign, чтобы освежить БД.

- **Repair** — CLI-само-лечение рассогласований (прерванный rename, залоченный редактором файл, удалённая копия):
  для каждого `unit.portrait_nid` и каждой строки манифеста проверяет PNG **по содержимому**
  (сигнатура + IHDR + ненулевой размер + IEND; 0-байтовый/обрезанный файл тоже ломает каталог) и наличие строки в
  `portraits.json`; недостающее восстанавливается из библиотека → `originals/` → другой проект; PNG-сироты
  (файл есть, строки нет — движок такой файл не видит) регистрируются; `units.json` нечитаем (шаблон
  `default.ltproj`) → это note, а не error, и манифест/PNG всё равно проверяются. Запись атомарная (tmp+rename).## 🪖 Ростер всех юнитов: Generic Forces, Other Units и гидратация

Страница игры показывает **всех используемых юнитов**, а не только персонажей с профилями: именованные герои +
дженерики (солдаты/лучники/маги…) + именованные юниты уровней без профиля.

### Источники данных

| Источник | Что содержит | Особенность |
|----------|--------------|-------------|
| БД `game.chapters[].level.units` | ВСЕ юниты каждой главы | Дженерики: `generic: true`, `klass`, `faction`, `level`, `team`, `starting_items`, `ai`. Именованные: только `nid`/`team`/позиция (без klass/статов) |
| БД `game.characters[]` | Профили (characterIdea + unitData + portraitMetadata + 🆕 characterIdea_translated + appearanceDossier) | ⚠️ Снапшот на момент генерации — может расходиться с units.json |
| БД `chapters[].enemyFaction` | nid / name / desc / icon_nid фракции главы | Подпись фракции у дженериков + 🆕 имя/описание фракции в карточке персонажа |
| `GET /game-roster?directory=X` | Живые `units.json` + `classes.json` + метаданные фактических портретов | `units.json` — источник правды для portrait_nid/klass/статов (как для игры) |
| 🆕 `server/data/race-dossiers/<gameNid>.json` | 🆕 ОБЩАЯ анатомия вида (`RaceDossier` = `race` + `anatomy`, display-перевод) + 🆕 штамп вселенной и ревизии | Один канон на (игра, раса, 🆕 вселенная, 🆕 ревизия правил); строка `anatomy` дословно копируется в `raceTraits` каждого её персонажа; файл НЕ в графе модулей → `--watch` не рестартит сервер. 🆕 Запись без штампа `universe`/`canonRev` (legacy) считается устаревшей и перегенерируется сама |

### Гидратация персонажей (для отображения)

Гидратация обновляет `unitData` (статы/класс/предметы из живого `units.json`) и `portraitMetadata` (для резолва
изображения). **Но карточка персонажа показывает только сгенерированную информацию** (`characterIdea` + `unitData`),
НЕ данные портретов. `portraitMetadata` используется только функционально (подсветка CURRENT в пикере замены,
резолв изображения).

### Агрегация в `CharactersPanel.tsx`

- **`genericGroups`:** из `chapters[].level.units`, только `generic && klass && !isObstacleKlass(klass)`.
  Ключ группы = `klass|faction|team`; накапливаются `count` (×N), `levels[]` (→ Lv. X–Y), `chapters[]`,
  union `starting_items`, union `ai`. Сортировка: count desc, затем klass.
- **`isObstacleKlass`:** `/^(wall|snag)\d*$/i` — технические юниты уровня (Wall25, Snag20) в ростер не попадают.
- **`extraUnits`:** именованные юниты уровней (`!generic`), чей nid **не** входит в `game.characters`;
  UnitData берётся из `roster.units`, главы появления трекаются.
- **Поиск** матчит также klass/faction групп и nid/klass extra-юнитов; **gender-фильтр применяется только к
  персонажам** (у дженериков пола нет).
- Заголовок: `(N total · M troops · Lord · K fallen)`.
- Пустое состояние — только если нет ни персонажей, ни групп, ни extra-юнитов.

### 🆕 Генерация внешности (`handleGenerateAppearance`) и выбор выражения (`handleRepickExpression`)

`CharactersPanel` хранит `appearanceByNid` — записи 🆕 `{ dossier, translated }` поверх БД-снапшота.
Видового канона в состоянии панели больше нет: общая анатомия приходит прямо в поле `raceTraits` досье.
`handleGenerateAppearance(unitNid, force?)` → `POST /appearance-dossier { gameNid, unitNid, force }` → обновляет map.
🆕 `handleRepickExpression(unitNid)` → `POST /appearance-dossier { gameNid, unitNid, pickExpression: true }` →
обновляет тот же map и **возвращает `expressionReason`** (чем этот блок подходит персонажу) для показа в карточке.
Кнопки в карточке: **Generate appearance** (если досье нет) / 🆕 **Re-pick expression** (меняется ТОЛЬКО выражение) /
🆕 **Re-roll look** (`force` — новый случайный ролл внешности; характер и лор не меняются).
🆕 **Ленивая дозаливка при открытии карточки УДАЛЕНА** (`appearanceEnsuredRef` больше нет): раса выводится
детерминированно на сервере, общая анатомия выравнивается в `refreshDossierSnapshot`, промпт пересобирается в
`normalizeGameDossiers` при чтении БД. Открытие карточки не шлёт ни одного запроса на досье.

### `UnitDetailModal.tsx` (клик по дженерику / extra-юниту)

| Блок | Содержимое |
|------|-----------|
| Шапка | Портрет (class icon 80×72 или портрет юнита), ×N badge, TEAM badge (player/enemy/allied), Lv. X–Y |
| Overview | «N identical units on the battlefield», чипы глав (`Prologue` / `Ch. N`), фракция (name + desc из `chapter.enemyFaction`) |
| Description | `unitData.desc` или `classInfo.desc` |
| Class | name, tier (Special/Base class/Promoted), movement group, promotes to, learned skills (`Lv1 Canto`) |
| Stats | Именованный: реальные bases+growths. Дженерик: **Class bases (Lv 1) / Class growths** + пометка «Generic units auto-level from these class bases» |
| Weapon Proficiency | Ранги из `unitData.wexp_gain ?? classInfo.wexp_gain` |
| Equipment | Union предметов группы (droppable — зелёным «(drop)») |
| AI Behavior | Уникальные ai группы («Attack», «Guard», …) |
| Футер | Class nid / Unit nid |

### Раса: `inferRace` (`unit-display.ts`)

🆕 **Только из сгенерированных текстов лора** — `portraitMetadata.species` НЕ используется
(арт может не совпадать с лором персонажа).
🆕 **Два фикса против «человек записан в орки»** (раньше один склеенный текст + первое совпадение specific→general
позволяло упоминанию вражеского клана перебить явное «A human soldier» в physicalDescription):

1. **Поля сканируются ПО ОТДЕЛЬНОСТИ** в порядке само-описания:
   `physicalDescription → inGameDescription → unitData.desc → backstory → personality → fullName`.
   Первое поле с уверенным self-совпадением побеждает; вражеские упоминания в personality/backstory больше не
   участвуют, если physicalDescription уже дал расу.
2. **Контекст-фильтр** внутри поля (`raceFromField`): совпадение засчитывается, только если это НЕ упоминание
   чужой/вражеской расы:

- `HOSTILE_BEFORE` — окно ≤60 символов перед словом, маркер в той же клаузе (≤36 символов до слова):
  `against / versus / vs / anti / hates / hatred / contemptuous / despises / curses / cursing / purging /
  purification / burning / killing / slaying / slaughtering / hunting / fighting / fought / battling /
  war with|on|against / crusade against / cleansing / extermination / veteran of the / scarred from|by`;
- `ADJACENT_OTHER_BEFORE` — `by / from / among (+the)` вплотную (≤10 символов) перед расой;
- `OTHER_AFTER` — сразу после слова: `clan / horde / waaagh / warband / tribe / army / forces / invasion /
onslaught / assault / raids / attacks / purges`.
  «contemptuous of orks», «fought the Goff clan», «scarred by ork blades» — отбрасываются;
  «A human soldier», «An ork nob» — проходят. Границы предложений (`[^.!?;]`) не дают маркеру из соседней
  клаузы отбросить self-описание.
  Порядок внутри поля: от специфичного к общему (Grot раньше Orc, подвиды Ork раньше Ork):
  `hobgoblin → goblin → snotling → grot → squig → warboss/nob/mek/goff (→ Ork-подвиды) → ork → orc → ogryn → ogre →
  troll → dwarf → elf → gnome → halfling → kobold → lizardman → dragonborn → demon → tiefling → vampire → werewolf →
  beastkin → android → cyborg → automaton → robot → human`.
  Перебираются **все** совпадения паттерна (global-версии `RACE_PATTERNS_GLOBAL`), а не только первое.
  Ничего не найдено → строка Race скрывается (лучше скрыть, чем соврать).
  🆕 **Серверное зеркало — `server/ai/infer-race.ts`** (`inferRaceFromLore` / `inferRaceForCharacter`): те же правила
  (поля по отдельности, специфичное раньше общего, фильтр вражеских упоминаний), плюс в очередь полей добавлены
  `dossier.summary / raceTraits / skin`. Используется для дозаливки расы у старых досье — **без LLM**.
  В карточке строка Race показывает `appearanceDossier.race`, `inferRace` — fallback; `species` в метаданных
  сохраняемого портрета тоже берётся из досье.
  🆕 **Раса — sticky-канон персонажа** (волна 13): приоритет `лор → раса прошлого снапшота (knownRace) → LLM один раз`.
  Реролл внешности расу не меняет; подвиды (`Ork (Nob)`, `Ork (Warboss)`) сохраняются в `race` как есть, но
  нормализуются `raceKeyOf()` в общий ключ `ork` — видовая анатомия у них одна.
  🆕 **Алиасы `raceKeyOf` расширены** (волна 15): `Gretchin` / `Gretchen` → `grot`, `Ork Boy` / `Ork Nob` → `ork`,
  поэтому гретчин и грот делят один канон, а не плодят два.

### Ранги оружия (`getUsableWeaponRanks`)

`wexp_gain[weapon] = [Usable, Starting Exp, Max Exp]`, Max всегда 251. Пороги (Lex Talionis / FE8):
| Ранг | E | D | C | B | A | S |
|------|---|---|---|---|---|---|
| Exp ≥ | 1 | 31 | 71 | 121 | 181 | 251 |
Показываются только usable-типы (`tuple[0]` truthy и `value > 0`), сортировка по value desc; `Default` пропускается.
Citizen может иметь `[0, 0, 251]` (0 вместо false) — трактуется как unusable.
---

## 🆕 AI-досье внешности: v20.3 + UNIVERSE CANON + случайный ролл + выражение под характер

### 🆕 Семантика волн 14–15: что канон, что ролл, что фикс, что по характеру

Внешность **перестала быть постоянной**. Канон персонажа — характер/лор; всё визуальное рождается заново.
**Канон вселенной** (`game.worldSummary.universe`) задаёт **биологию видов и материалы/снарягу** — независимо от ролла.
🆕 **Волна 15:** выражение больше не выпадает кубиком — его выбирает LLM под характер (блоки по-прежнему залочены).
| Сущность | Поведение |
|----------|-----------|
| `characterIdea` (характер, лор, роль, класс) | **канон**, рероллом не трогается |
| 🆕 `worldSummary.universe` (франшиза) | **канон игры**: биология видов, фракции, ранги, валюта, материалы — из
`UNIVERSE_CANONS` |
| Явные указания внешности в лоре | **жёсткие ограничения** ролла (см. `collectAppearanceConstraints`) |
| Лицо, волосы, тон кожи, телосложение, одежда, метки, палитра | 🎲 **случайный ролл каждый раз** (в пределах биологии
вида и канона вселенной) |
| `race` (имя вида) | **sticky**: лор → прошлый снапшот → LLM один раз |
| `raceTraits` (видовая анатомия) | **общая для всей расы**: дословная копия канона `(игра, раса, вселенная, ревизия)` +
🆕 **франшизная** (
орк 40k ≠ орк Tolkien) |
| 🆕 `expression` | **имя блока библиотеки + видовой read**; 🆕 **ключ выбирает LLM по personality/role/backstory** (8
блоков), ролл/hash — только fallback; полный блок подставляется сборщиком |
| 🆕 `summary` | 🆕 прогоняется санитайзером `sanitizeDossierSummary` (глаза → «dark eyes», предметы вырезаются, размер не
спорит с видом, пунктуация чинится) |
| 🆕 `eyes` | **ТОЛЬКО посадка** (setting); цвет/форма/эмоция залочены фикс-блоком EYES |
| 🆕 `accessories` | **ТОЛЬКО headwear** (капюшон/шлем/гогглы/серьга/бандана); предметов в кадре нет |
| Запись `appearanceDossier` на персонаже | **снапшот последнего ролла**, а не канон: нужен для отображения и
стабильного `promptHash` |
| Смена языка UI | только перевод снапшота (`translateDossierFields`), **лицо не меняется** |
| Прошлое досье при реролле | в промпт **не подаётся вообще** (кроме имени расы) |

### Структура (14 полей от LLM + 1 детерминированное)

`summary`, `race`, `raceTraits`, `face`, `expression`, `build`, `skin`, `hair`, `eyes`, `clothing`,
`accessories`, `distinctiveFeatures`, `palette`, `vibe` — генерирует LLM (structured output) по словесным
бюджетам (`.describe` схемы). Бюджеты плотные: промпт v20.3 требует 14 цветов и cluster-shading.

- `summary` — одно предложение ≤22 слов: раса + роль + самая заметная визуальная черта **этого ролла**;
  🆕 после ответа прогоняется `sanitizeDossierSummary` (без LLM, идемпотентно);
- `race` — только имя вида (1–4 слова), 🆕 равно расе из лора/снапшота; `raceTraits` — 🆕 **дословная строка
  общего канона расы** (≤240 симв. после клампа — 🆕 поднят со 200, чтобы видовая анатомия с хвостом вселенной не
  резалась);
- `face` ≤26, 🆕 `expression` = «ИМЯ БЛОКА — read» (короткий, ≤12 слов, из библиотеки; 🆕 read **видовой** —
  безклыкий вид читает «bared teeth», а не «tusks»), `build` ≤14;
- 🆕 `eyes` ≤12 — **ТОЛЬКО посадка** (deep-set under heavy brow, close-set beneath a low brow, etc.);
- `skin` ≤30: база + undertones + фактура; 🆕 undertones вида дописываются детерминированно, если LLM не дал;
- `hair` ≤22 (силуэт + кластеры тонов), `clothing` ≤26 (материалы, цвета, повреждения, лямки);
- 🆕 `accessories` ≤14 — **ТОЛЬКО headwear** (rolled headwear пул зависит от вселенной: `wearIndustrial`/
  `headwearIndustrial` для 40k/Fallout/cyberpunk/halo);
- `distinctiveFeatures` ≤26: 🆕 **только метки на ПРАВОЙ скуле/виске** (вне глаз), широкими кластерами. Если ролл дал «no
  marks at all» — `none`;
- 🆕 `palette` — **6–8 записей `#RRGGBB name`**, muted CRT-тона, одна near-black, одна ivory (если видны зубы/клыки),
  один акцент персонажа; все тона чётко отстоят от `#80A080`;
- `vibe` — 2–6 слов.
  🆕 **Детерминированный кламп** (`compactDossierFields`) режет по символьным потолкам на границах клауз;
  `palette` режется **только по границам записей** — hex-код никогда не рвётся. Перевод палитры отбрасывается,
  если в нём потерялись hex-коды. Старые досье на чтении не режутся — только при новом ролле.

### 🆕 Санитайзер `summary` (`sanitizeDossierSummary`, волна 15)

Legacy-досье волны 12 писали в `summary` то, что канон v20.3 запрещает. Санитайзер детерминированный, без LLM,
идемпотентный; применяется **и при новом ролле, и при освежении снапшота**:
| Что было | Что становится | Правило |
|----------|----------------|---------|
| «with **glowing eyes** and fungal residue» | «with **dark eyes** and fungal residue» | `EYE_DESC`/`EYE_VERB` → «dark
eyes» (замена, а не вырезание — фраза остаётся грамматичной и правдивой: глаза залочены) |
| «wielding a crude club», «adorned with battle trophies» | вырезано | `stripPropPhrases` (кадр бюст-онли) |
| «A **diminutive** … ork novice» при видовой строке `large stature` | «A freshly spawned … ork novice» | размерный
эпитет снимается при конфликте с классом размера вида (`SPECIES_SMALL`/`SPECIES_BIG` + family) |
| «…dominates any space**,.**» | «…dominates any space**.**» | 🆕 гигиена пунктуации: `[,;]+\s*(?=[.!?])` и
`([.!?])\s*[,;]+` убирают осиротевшую запятую перед точкой и после неё |
`promptHash` при этом **не меняется** — `summary` в промпт не попадает, превью не сбрасываются.

### 🆕 Жёсткие ограничения из лора (`collectAppearanceConstraints`)

«Сохраняется только характер» ≠ «характер диктует лицо». Из лора берутся **только конкретные визуальные факты**:
| Источник | Правило отбора |
|----------|----------------|
| `physicalDescription` | целиком (это и есть указание внешности), обрезка до 700 символов |
| `inGameDescription`, `unitData.desc` | только предложения с `VISUAL_MARKER` (
hair/eyes/scar/tusk/skin/helmet/braids/jaw…) |
| `backstory`, `personality` | только предложения с `HARD_BODY_MARKER` — телесные факты (шрам, ожог, тату, отсутствующая
конечность, борода, лысина, татуировка, хромота…) |
🆕 **`stripPropPhrases` вырезает упоминания предметов** (посохи, мешки, tally stick, flamer tanks, аммуниция, знамёна,
оружие) из каждой фразы-кандидата — в кадре только бюст, пропсы не рисуются.
Итог — до 12 дословных строк, дедуп по lowercase. Фильтры узкие и проверены на примерах:
«counts teeth as currency», «short temper», «missing supplies», «contemptuous of orks» ограничениями
**не становятся**; «one-eyed veteran», «a burn left mottling across his jaw», «shaved head and a brass nose ring» —
становятся. В промпте они идут блоком `LORE APPEARANCE CONSTRAINTS (HARD — these override the roll)`.
Если лор о внешности молчит — блок содержит `none: everything is free`.
🆕 **Характер влияет на облик РОВНО В ОДНОМ месте** — выборе EXPRESSION-блока. Для этого в промпт добавлен блок
`WHO THIS CHARACTER IS (for the EXPRESSION choice ONLY — never a face/body template)`: personality (≤600),
narrative role, backstory (≤700). Всё остальное по-прежнему запрещено выводить из характера.

### 🆕 RANDOM ROLL (`rollAppearance(race?, universeKey?)`)

Серверные таблицы `ROLL_TABLES` + криптослучайный seed:

```text
crypto.getRandomValues(Uint32Array(1)) → seedNum → mulberry32 PRNG → pick() по таблицам:
hairColor · hairShape · eyeSet (Heavy|Any — по family) · skinTone · skinTexture ·
faceShape · build (Small|Big|Any — по family) · 🆕 expression FALLBACK (взвешенный пул family) ·
wear (Industrial — по вселенной, обычный — остальным) · marks · headwear (Industrial/обычный) · accent
→ 10 директив ("hair: jet black, greasy shoulder-length mane", "marks: no marks at all", …)
seed = seedNum.toString(16).padStart(8,"0")   // уходит в промпт как ROLL SEED и в лог
```

- `temperature: 1`, `model: "strong"`, `fnName: "genAppearanceDossier"`.
- 🆕 **`ROLL SEED` = nonce**: ключ per-call LLM-кэша и in-flight dedup считается от промпта, поэтому прошлый ролл
  физически не может быть возвращён повторно — каждый реролл реально новый.
- В промпте приоритеты заданы явно: `UNIVERSE CANON > LORE CONSTRAINTS > SPECIES CANON > RANDOM ROLL > фантазия модели`;
  запрещён «дефолтный мрачный воин», автоматические шрамы и капюшоны.
- Для нечеловеческих видов ролл сдвигает тон/насыщенность **внутри биологии вида** (орк остаётся зеленокожим
  и клыкастым), а не превращает персонажа в человека.
- 🆕 **Видовые пулы:** `buildSmall` (гоблиноиды: только wiry/skinny/stringy neck, narrow shoulders); `buildBig` (
  орки/бисты: thick/bull/massive neck, slab shoulders); `buildAny` (остальные). `eyeSetHeavy` — под тяжёлое надбровье;
  `eyeSetAny` — общий.
- 🆕 **Вселенские пулы:** для `warhammer40k`/`fallout`/`cyberpunk`/`halo` — `wearIndustrial` (scrap
  plate/flak/carapace/oilcloth, без gambeson/robe) и `headwearIndustrial` (dented helm, rebreather mask, scrap skullcap,
  goggles); для остальных `wear`/`headwear` обычные (furs, bone toggles, gambeson).
- 🆕 **Директива выражения стала fallback'ом:** `expression FALLBACK (use ONLY if no block in the menu clearly fits
the character): <KEY>`. Пул fallback'а — `preferredExpressionPoolFor(family)` (взвешенный: у орков чаще
  FEROCIOUS/BURNING, у гоблиноидов CUNNING/NERVOUS), а не равномерный по всем восьми.

### 🆕 Выражение под характер (волна 15): меню, выбор, точечная операция

Библиотека `portrait-expression-library.ts` — **8 залоченных блоков**:
`BURNING_FURY` · `DEAD_EMPTINESS` · `SORROWFUL_COLD_RESOLVE` · `CONTENTED_SATISFACTION` ·
`FEROCIOUS_BATTLE_GRIN` · `CUNNING_GREEDY_SMIRK` · 🆕 `PROUD_CONTEMPT` · 🆕 `NERVOUS_FEAR`.
У каждого блока: `short` (+ 🆕 `shortNoTusks` — видовой read), `block` (brows/mouth/jaw/narrative + STRICTLY FORBIDDEN),
`gaze`, `mood`/`moodSource`, `showsTeeth`, `mouthOpen`, 🆕 `bestFor` (каким персонажам подходит).

```text
При НОВОМ ролле (genAppearanceDossier):
промпт получает EXPRESSION MENU (expressionMenu(): имя + read + Best for)
+ блок WHO THIS CHARACTER IS (personality / role / backstory)
→ модель пишет имя блока в поле expression
→ resolveExpressionKey(raw, race, roll.seed, roll.expressionKey):
совпало имя → берём выбор модели; не совпало → fallback из ролла
→ expressionFieldFor(key, hasTusks) — видовой read
При ТОЧЕЧНОМ выборе (pickExpression:true):
pickExpressionForCharacter() — отдельный маленький LLM-вызов
fnName: "pickCharacterExpression", temperature 0.4, schema { expression, reason }
→ repickExpression() меняет ТОЛЬКО dossier.expression + пересобирает portraitPrompt
→ ответ API несёт expressionKey и expressionReason
```

- 🆕 **Пулы раз-gated:** `expressionPoolFor(family)` возвращает **все 8 блоков** для любой расы. Раньше
  `CONTENTED_SATISFACTION` был недоступен оркам/гротам, а `CUNNING_GREEDY_SMIRK` — людям. Правдоподобие зубов
  обеспечивает `renderExpressionBlock`, а не запрет эмоции.
- 🆕 **Видовой read:** `expressionFieldFor(key, hasTusks)` — у безклыкого вида FEROCIOUS читается
  «wide savage leer, **bared teeth** past the lip», у орка — «**tusks** past the upper lip». Ключ резолвится по имени,
  поэтому смена read ничего не ломает.
- 🆕 **Блок не владеет анатомией носа:** из CUNNING убрано «pointed nose», из FEROCIOUS — «broad flat nose».
  Форму носа задаёт видовая анатомия (`raceTraits`/`face`), иначе грот с `bulbous hooked nose` и человек с
  `prominent nose` получали противоречие внутри одного промпта.
- 🆕 **Карточка == промпт:** `refreshDossierSnapshot` нормализует `expression` **тем же резолвом и тем же видовым
  read**, что и сборщик → пустое/legacy-поле дозаполняется, и UI показывает ровно тот блок, который в промпте.

### 🆕 Общий канон расы: `RaceDossier` (2 поля, франшизный, вселенной-осознанный)

Волна 12 держала 9 полей (палитра, метки, волосы, глаза, кожа) и лочила «породу» всех орков мира.
Волна 13 оставляет **ровно одно общее** — строку видовой анатомии. 🆕 Волна 15 добавляет штамп вселенной/ревизии:

```text
server/ai/types/race-dossier.ts   RaceDossierSchema (2 поля): race, anatomy
🆕 RACE_CANON_REV = 2 — ревизия правил/промпта; запись с меньшей ревизией устарела
server/ai/gen-race-dossier.ts     genRaceDossier (LLM, temperature 0.6) + ensureRaceDossier
(идемпотентно: свежий кэш → LLM → кэш, in-flight dedup, до-перевод)
🆕 принимает universe, инжектит UNIVERSE CANON (scope=species)
🆕 + SPECIES_CANON_HINTS (видовые подсказки) + alignAnatomy (детерминированная зачистка)
server/ai/race-dossier-store.ts   дисковый кэш + СИНХРОННОЕ чтение
🆕 фильтр свежести: canonRev + universe; noteGameUniverse / getStoredRaceEntry
📁 server/data/race-dossiers/<gameNid>.json
{ version, updatedAt, 🆕 universe, races: { <slug>: RaceDossierEntry } }
```

- `anatomy` — одна плотная строка ≤~30 слов / **240 симв.**: череп, челюсть, надбровье, уши, нос, зубы/клыки, шея и
  плечи,
  typical size + собственная шкура/кожа вида. **Запрещены**: индивидуальные шрамы, причёска, цвет глаз, одежда,
  палитра, характер, имена кланов.
- 🆕 Вид **франшизный**: орк 40k — грибная биология, зелёная кожистая шкура, клыки нижние; орк Warhammer Fantasy — другая
  биология; орк Warcraft — ещё иная. `universeCanonBlock(canon, "species")` в промпте фиксирует анатомию под франшизу.
- 🆕 **`SPECIES_CANON_HINTS` — видовые подсказки поверх общей прозы франшизы.** Общая строка «orks are tusked brutes»
  протекала на гротов: гретчин получал орочьи бивни и шею быка. Теперь у грота/снотлинга/сквига/огрина/человека/эльда
  своя подсказка (40k), у гоблина/орка Fantasy — своя, у орков Tolkien/Warcraft — своя.
- 🆕 **`alignAnatomy` — детерминированная зачистка после LLM:** у гоблиноидов (
  `grot/gretchin/goblin/snotling/gremlin/hobgoblin`)
  вырезаются клаузы видовой МАССЫ (`thick muscular neck`, `broad shoulders`…), клыки заменяются на
  «small needle-sharp teeth, no tusks», гарантируются тонкая шея/узкие плечи и `diminutive stature`;
  орк 40k гарантированно клыкастый и грибной.
- `raceKeyOf()` нормализует имя: `'Ork (Goff-blooded)' → 'ork'`, `'Orcs' → 'ork'`, `'Ork (Warboss)' → 'ork'`,
  🆕 `'Gretchin' → 'grot'`, `'Ork Boy' → 'ork'`. Подвиды делят канон, `Grot` — отдельный ключ.
- 🆕 `RaceDossierEntry` = `{ race, key, dossier, translated?, lang?, updatedAt, universe?, canonRev? }`;
  запись атомарная (tmp+rename). `universe: undefined` = legacy до волны 15 → **не доверяем**.
- 🆕 **Само-лечение кэша:** `getCachedRaceEntry(gameNid, race, universe?)` отдаёт только свежую запись
  (rev совпал + вселенная совпала); `ensureRaceDossier` устаревшую перегенерирует сам, `getStoredRaceEntry`
  остаётся фоллбэком при провале LLM. Ручной `forceRace` больше не обязателен для миграции.
- 🆕 **Гарантия одинаковости**: канон уходит в промпт с требованием «copy VERBATIM into raceTraits», а после
  ответа модели поле **жёстко перезаписывается**: `compact.raceTraits = speciesTraitsFromCanon(canonEntry.dossier)`.
  Модель не может дать другой текст.
- 🆕 Перевод `raceTraits` тоже берётся из канона (`entry.translated.anatomy`), иначе строки разошлись бы по переводу.
- Один LLM-вызов на (игра, раса, вселенная, ревизия): пять орков главы = один вызов (`ensureRaceDossier` дедупит
  параллельные обращения; ключ in-flight теперь включает вселенную).
- 🆕 В промпт канон попадает **через поле `raceTraits` досье**, поэтому сборщику промпта кэш расы больше не нужен
  (`build-portrait-prompt.ts` не импортирует `race-dossier-store`), а `promptHash` стабилен между чтениями.

### 🆕 Освежение снапшота (`refreshDossierSnapshot`) — вместо `backfillDossierRace`

Никакого LLM. Вызывается в кэш-ветке `/appearance-dossier` и в `/portrait-manager/generate` **до хэширования**:

1. пустой `race` дозаливается из лора (`inferRaceForCharacter`, детерминированно);
2. 🆕 `raceTraits` **выравнивается по СВЕЖЕМУ канону** расы (`getCachedRaceEntry(gameNid, race, universe)`, синхронно) —
   устаревший/legacy канон **не подставляется**, чтобы не откатить видовую анатомию назад;
3. 🆕 `expression` нормализуется тем же резолвом + видовым read, что и сборщик (пустое поле дозаполняется,
   legacy-свободный текст приводится к имени блока);
4. 🆕 `summary` прогоняется `sanitizeDossierSummary`;
5. `portraitPrompt` пересобирается;
6. дозаполненные поля переводятся (1–2 строки), `raceTraits` — из перевода канона.
   Возвращает `{ dossier, changed, translatedPatch }`; `insertGame` только если `changed`.
   🆕 Сигнатура принимает `universe?: string | null` — роут пробрасывает канон вселенной игры; вызывающие без него
   (`/portrait-manager/generate`) используют вселенную, записанную в файл кэша (`noteGameUniverse`).
   **Ни одно индивидуальное поле внешности не перезаписывается** — новое лицо даёт только `force`/`reroll`,
   новое выражение — `pickExpression`.
   Если в лоре нет ни слова о виде и снапшота нет — расу назовёт LLM при первом ролле, дальше она sticky.

### 🆕 Блочный `portraitPrompt` v20.3 (`build-portrait-prompt.ts`)

**НЕ генерируется LLM.** Формат волны 14 — 🆕 **8 БЛОКОВ**, разделённых пустой строкой:

```text
Authentic 16-bit SNES-era pixel art game sprite portrait extracted from a dark grim 1995
tactical RPG cartridge and upscaled — visible chunky pixel grid, hard square pixels,
classic ordered dithering patterns. NOT a modern illustration, NOT smooth digital painting.
LIGHTING: flat even frontal lighting across the entire face and figure — NO deep black
shadow zones, NO chiaroscuro, NO dark swallowed areas. The whole character is clearly and
evenly lit so every feature is fully visible. Only minimal soft shading under <brow|chin>
and inside <armor|clothing> crevices to keep volume. <Mood> mood comes from the character's
<moodSource> — NOT from shadow. Background is flat uniform sage-green, exactly RGB
(128, 160, 128) / #80A080, clean and solid, no gradient, no texture.
EYES — ABSOLUTE TOP PRIORITY, SIZE AND SHAPE BOTH LOCKED: each eye is ONE SOLID DARK ROUND
MASS in a single flat near-black color — a plain dark circle, nothing inside it. NO white
highlight block, NO glint, NO sparkle, NO reflection of any kind — the eye is completely
uniform dark fill, edge to edge. NOT a white sclera with a dark lid on top. EYE SIZE IS
STRICTLY MODERATE: each eye roughly one-sixth of the face width, <eye setting>, normal
adult anime proportions like Der Langrisser or Front Mission — STRICTLY FORBIDDEN: oversized
bug eyes, giant cartoon eyes covering half the face, chibi eyes, huge dilated pupils, eyes
bigger than the mouth is wide. Equally FORBIDDEN: narrowed eyes, squinting, half-lowered
eyelids, eye slits, thin eye lines, angular eye shape, pointed corners, downward-slanting
upper lids, almond or cat-eye shape. Eye outline is round and soft-curved, eye shape always
neutral — ALL expression comes ONLY from brows and mouth, NEVER from eye shape. NO iris
detail, NO pupil dot, NO eyelash lines, NO white sclera dominance, NO white pixels inside
the eye. The plain dark round eyes <gaze>.
EXPRESSION — <NAME>: <full block из библиотеки — brows/mouth/jaw/narrative>
<🆕 tusk line if applicable — ПЕРЕД STRICTLY FORBIDDEN>
STRICTLY FORBIDDEN: <opposite expressions>.
Subject: <age> <gender> <race> with JRPG-anime face design like Der Langrisser or Front
Mission — <face>, <raceTraits>, <build>. <Hair>. Wearing <clothing><, headwear>. NOT cute
NOT chibi <NOT cartoonish | NOT sexualized>.
SKIN TONE: <skin + undertones> — <species exclusions>.
DETAILS: <marks on right cheek/temple, bold wide clusters> | Unmarked skin — no scars,
no tattoos, no war paint.
RENDERING: hard aliased stair-stepped edges, no anti-aliasing, no black ink outlines —
forms defined by color-block contrast. Oversized bold simple shapes with maximum contrast
between adjacent zones, readable at 64x64 downscale. Strictly 14 colors anchored in
<palette 6-8>, plus the fixed sage-green background RGB (128, 160, 128). Colors muted and
CRT-era, NOT vibrant. TIGHT HEAD-AND-SHOULDERS CLOSE-UP: the head fills most of the frame,
only the top of the shoulders and <garmentHint> visible at the bottom edge, cropped close
like a classic RPG dialogue portrait. Three-quarter view rotated so the character's RIGHT
side of the face turns toward the viewer and the gaze points toward the LEFT edge of the
image — the left side of the face partially turned away, right cheekbone and right profile
clearly visible<, viewExtra>. NOTHING BUT THE BUST: no weapons, no blades, no staves,
no clubs, no tools, no bags, no pouches, no cups, no banners, no shields, no instruments,
no hands or fingers anywhere in the frame — nothing held, nothing resting over a shoulder,
nothing poking in at the corners; only the head, neck, shoulders and the top of the garment.
Strong readable silhouette. Aspect ratio 4:3, 1K resolution. Clean unmarked image — no text,
letters, signature, logo or border.
```

- Лимит `PORTRAIT_PROMPT_MAX_CHARS = 6400` (было 3200); фикс-скелет ~3800 символов. Замерено: типовой ролл **~4700**
  симв., переводов строки между блоками — **1 пустая строка**.
- 🆕 **Фикс-блоки** (`OPENING`, `LIGHTING_HEAD/TAIL`, `EYES_HEAD/TAIL`, `RENDERING_HEAD/MID/VIEW/TAIL`) никогда не
  режутся. Переполнение лечится усечением `DETAILS → SKIN → Subject` до их минимальных длин.
- 🆕 **CHARACTER-блоки**: `LIGHTING` (mood/moodSource из expression library + место тени зависит от брони/вида), `EYES` (
  только setting + gaze из блока), `EXPRESSION` (целиком из библиотеки), `Subject` / `SKIN TONE` / `DETAILS` / строка
  палитры в `RENDERING`.
- 🆕 **Палитра-флавор из истории** (`PALETTE_FLAVORS`): grimdark/comedic/sci-fi/noir/cozy/epic/heroic → нейтральные
  доборы, если у досье мало тонов. Свет от истории больше не зависит — он фиксированный плоский.
- 🆕 **Гигиена Subject:** `dedupeClauses` убирает дубли между face/raceTraits/build; видовой РАЗМЕР сохраняется, видовая
  МАССА снимается при индивидуальном build; `alignBuildToSpecies` не даёт гроту шею быка.
- 🆕 **Mouth-aware клыки** (`renderExpressionBlock`): для блоков с `mouthOpen:true` (BURNING_FURY) — «framing the open
  snarl»; для closed-mouth — «stay visible past the closed lips … NOT bared teeth». Строка клыков вставляется **ПЕРЕД**
  STRICTLY FORBIDDEN. 🆕 У гуманоидов зубы описываются нейтрально, без «species dentition».
- 🆕 **Клыки не наследуются гоблиноидами:** `hasPermanentTusks` больше не возвращает `true` для goblinoid по умолчанию
  и понимает отрицания (`no tusks`, `tuskless`, `toothless`) — гретchin получает игольчатые зубы, а не бивни орка.
- 🆕 **Бровь в посадке глаз** (`alignBrow`): `flat/straight/low brow` → `heavy brow`, если raceTraits/face/anatomy
  говорят о тяжёлом надбровье.
- 🆕 **Фон-ключ — шалфейный #80A080 (128,160,128) НАПРЯМУЮ** (`GENERATION_KEY_HEX`): точный COLORKEY движка.
- 🆕 **NOTHING BUT THE BUST** жёстко вшито в `RENDERING_TAIL`: никакой предмет, никакая рука не могут появиться в кадре
  независимо от фантазии модели.
  ⚠️ Смена канона промпта (🆕 в т.ч. смена EXPRESSION-блока через `pickExpression`) меняет `promptHash` → старые
  кэш-превью в `data/generated-portraits/` штатно помечаются `stale` (янтарная подсказка «Generate portrait» в
  карточке).

### Авто-обновление промптов (без Re-roll)

Поскольку сборка чистая и дешёвая, промпт **пересчитывается при каждом чтении**:

- `server/db/games.ts`: `normalizeGameDossiers(game)` в `getGameByNid` и `getAllGames` — 🆕 без обращения к кэшу
  расы (общая анатомия уже лежит в `raceTraits`), только стиль истории + поля досье;
- `server/routes/appearance-dossier.ts`: `refreshDossierSnapshot` (раса + общая анатомия + 🆕 expression/summary +
  пересборка промпта) и `insertGame` только при реальных изменениях;
- `server/routes/portrait-manager-generate.ts`: освежение снапшота **до** хэширования, затем сборка промпта
  сервером, **игнорируя** любой клиентский промпт.

### Хранение на Character

```typescript
appearanceDossier?: AppearanceDossier;              // 🆕 СНАПШОТ последнего ролла (EN), 14 полей + portraitPrompt
appearanceDossier_translated?: Partial<AppearanceDossier>;  // display-only перевод (без prompt)
appearanceDossier_lang?: string;                    // язык перевода
```

🆕 `race` / `raceTraits` / `expression` в клиентском типе **опциональны** — у старых досье их нет до дозаливки.
Общий канон расы на персонаже не хранится: он в `data/race-dossiers/<gameNid>.json`, а на персонажа копируется
только строка `raceTraits`. Seed ролла в БД **не пишется** — только в лог и в ответ API.

### Генерация при создании главы

`attachAppearanceDossiers` вызывается в `create-next-chapter.ts` **ДО** `savePendingChapter`
(чтобы pending-кэш уже содержал досье и при resume они не перегенерировались).
Параллельно (`Promise.allSettled`), нефатально: упавший персонаж остаётся без досье.
Персонажи с уже существующим снапшотом пропускаются (их лицо нарисовано и назначено).
🆕 Каждый новый персонаж получает **свой случайный ролл**, но **общую видовую анатомию**: `ensureRaceDossier`
внутри генерации дедупит параллельные вызовы, поэтому N орков главы = 1 LLM-вызов на расу.
🆕 Выражение каждый новый персонаж получает **под свой характер** (меню + personality/role/backstory в промпте).
🆕 `universe` пробрасывается из `worldSummary.universe` в `attachAppearanceDossiers` и далее в `genAppearanceDossier`/
`ensureRaceDossier` — биология вида и одежда/материалы франшизные; вселенная фиксируется в файле кэша рас
(`noteGameUniverse`).

### Кнопки в карточке (Generate appearance / Re-pick expression / Re-roll look)

`POST /appearance-dossier { gameNid, unitNid, targetLanguage?, force?, reroll?, forceRace?, 🆕 pickExpression? }`:

- Язык перевода по умолчанию = `characterIdea_translated_lang` (язык лора).
- Нет снапшота → новый ролл (LLM).
- 🆕 `force=true` (или `reroll=true`) → **новый ролл с нуля**: прошлое досье игнорируется, seed новый,
  имя расы берётся из снапшота (sticky), `raceTraits` — из общего канона, выражение — под характер.
- Снапшот + тот же язык → отдаём как есть, только освежение расы/анатомии/🆕 expression/🆕 summary/промпта (**без LLM**).
- Снапшот + другой язык → 🆕 только перевод снапшота (`translateDossierFields`), лицо не меняется.
- 🆕 `pickExpression=true` → **точечный выбор выражения под характер**: один маленький LLM-вызов
  (`pickCharacterExpression`) меняет ТОЛЬКО `expression` (+ пересборка промпта); остальные 13 полей байт-в-байт.
  Ответ несёт `expressionKey` и `expressionReason`. С `force`/`reroll` не комбинируется.
- 🆕 `forceRace=true` → новый **общий канон анатомии расы** (🆕 с учётом вселенной) и применение его ко **ВСЕМ**
  персонажам этой расы
  в игре (индивидуальная внешность не трогается).
- 🆕 **Само-лечение:** если канон расы устарел (legacy без штампа `universe`/`canonRev`, другая вселенная или старая
  ревизия), он перегенерируется **автоматически** на любом вызове со снапшотом и применяется ко всей расе.
- Ответ:
  `{ success, cached, rerolled, seed?, universe?, dossier, dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled,
  🆕 expressionKey?, expressionReason? }`.

### Отображение в карточке

Секция **«Appearance (AI)»** (`Palette` иконка):

- 🆕 Пояснение сверху: это снапшот последнего случайного ролла под **v20.3 portrait canon** (бюст-онли, залоченные тёмные
  круги-глаза, EXPRESSION из библиотеки); 🆕 **EXPRESSION-блок подбирается под характер персонажа** (
  personality/role/lore),
  а не выпадает кубиком; характер и лор каноничны, жёстко соблюдаются только явные указания внешности из лора,
  остальное перерождается кнопкой **Re-roll look**, а выражение отдельно — **Re-pick expression**.
- `DossierRow` для каждого поля, порядок: Summary → Race → Species anatomy → Face → 🆕 **Expression (character-fit block)
  ** →
  Build → Skin → Hair → **Eye setting (eyes locked dark)** → Clothing/Armor → **Headwear** → Distinctive features →
  Palette → Vibe
  (перевод основным текстом, английский под спойлером).
- 🆕 **Palette со свотчами** (`PaletteRow`): hex-квадратики строятся из EN-канона (hex не переводится),
  подпись — имя цвета, ниже обычная строка с переводом.
- 🆕 **Спойлер «Species canon» и кнопка «Generate species» УДАЛЕНЫ**: видовая анатомия видна строкой
  «Species anatomy» и общая для всей расы; отдельный UI для канона не нужен (есть API `forceRace` + само-лечение).
- 🆕 **Portrait prompt скрыт спойлером** с заголовком «Portrait prompt (EN — v20.3 blocks, N chars)»; внутри —
  блоки через `whitespace-pre-wrap` и `max-h-64 overflow-y-auto`. При переоткрытии модалки спойлер снова свёрнут.
- Рядом кнопки **Copy prompt** (🆕 title перечисляет блоки v20.3) + **Generate portrait** +
  🆕 **Re-pick expression** (иконка `Smile`, между Generate portrait и Re-roll look; свой спиннер `expressionBusy`,
  не блокирует реролл навсегда) + 🆕 **Re-roll look** (иконка `Dices`; title поясняет,
  что характер/лор не меняются, а прошлый облик отбрасывается; 🆕 в кадре никогда не будет оружия или пропсов).
- 🆕 **Reason от модели:** после Re-pick expression под кнопками появляется изумрудная строка
  «**Expression cast for this character:** …» + подсказка, что всё кроме выражения не изменилось и нужно нажать
  Generate portrait. Ошибки обоих действий идут в общий `appearanceError`.
- Если досье нет: описание + кнопка **Generate appearance** (`Wand2`) + спиннер (`Loader2`).
- 🆕 При смене `portraitPrompt` (новый ролл **или новое выражение**) модалка сбрасывает превью и ставит `stale`,
  поллинг корректно обрабатывает `status: "idle"` (job исчез после рестарта или промпт сменился).

### Копирование промпта

Кнопка **Copy prompt** копирует **английский канон** `portraitPrompt` (детерминированный, 🆕 блочный v20.3),
**не раскрывая спойлер**; фидбек «Copied» ~1.5 с. Переведённый промпт в списке полей не показывается.

### 🆕 Генерация изображения портрета (кнопка Generate portrait)

```text
CharacterDetailModal «Generate portrait»
▼ POST /portrait-manager/generate { gameNid, unitNid, reroll? }
server/routes/portrait-manager-generate.ts
1. getGameByNid → character → appearanceDossier (без досье и без reroll → 400 «Generate appearance first»)
2. 🆕 resolveUniverse(worldSummary.universe, narrativeOverview, world, tone) — канон вселенной игры
3. 🆕 reroll:true → genAppearanceDossier (новый случайный ролл, knownRace из снапшота, universe из игры) + insertGame
4. 🆕 refreshDossierSnapshot: раса из лора (без LLM) + raceTraits из СВЕЖЕГО канона + expression/summary + пересборка промпта;
если что-то изменилось — insertGame ДО хэширования
5. buildPortraitPrompt(dossier, { tone, worldName, worldDescription })  ← промпт СЕРВЕРОМ, v20.3 блоки
6. fetch http://127.0.0.1:5000/v1/images/generations  (Mantella proxy → Qwen в браузере, Playwright)
body: { prompt: "Generate an image.
<промпт>", model: "qwen-image", n:1, size:"1024x768" }
// 🆕 4:3, 1K. Прокси size игнорирует — аспект задаёт сам промпт
7. b64_json → bytes; если не PNG → imagescript decode→encode (PNG)
8. job-кэш: memory Map + data/generated-portraits/<game>__<unit>.png/.json (promptHash)
9. Дедуп: если job уже running → { running:true } (второй запрос в Qwen НЕ шлётся)
▼ ответ { imageBase64, width, height }
CharacterDetailModal: превью + «Save & assign»
▼ POST /portrait-manager/add (metadata из досье, species = dossier.race,
eyeColor="dark", headgear = d.accessories) → POST /portrait-manager/assign
▼ onPortraitChanged() → rosterVersion+sessionVersion bump → лицо обновляется живо
GET /portrait-manager/generate-result?gameNid&unitNid → { status: idle|running|done|error, stale?, … }
— модалка при открытии восстанавливает превью (done) или спиннер+polling (running);
закрытие карточки НЕ теряет результат (генерация живёт на сервере).
```

Требования к прокси: модель **qwen**, авто-режим включён, браузер авторизован в chat.qwen.ai.
Прокси-модуль `mantella_deepseek/src/image_gen.py` шлёт промпт в чат, ждёт появления картинки в последнем
ответе ассистента, вырезает из URL превью `x-oss-process=image/resize…` и скачивает **оригинал**; все
`page.evaluate` обёрнуты в `_safe_eval` (navigation Qwen переживается), baseline пересчитывается при
перестройке DOM.

### 🆕 Миграция старых досье (волна 15: само-лечение + точечный выбор выражения)

Ручная трёхфазная миграция волны 13 больше не обязательна — канон расы лечится сам:

```text
A. любой POST /appearance-dossier со снапшотом (можно force:false)
→ refreshDossierSnapshot: раса из лора, expression нормализуется, summary санитайзером;
→ если канон расы устарел/legacy — ensureRaceDossier перегенерирует его и применит ко ВСЕЙ расе
B. POST /appearance-dossier { pickExpression:true } на каждого персонажа
→ LLM выбирает выражение под характер (лицо не меняется), в ответе expressionKey + expressionReason
C. проверка: GET /games/:nid → distinctTraits=1 по каждой расе; expression непустой у всех;
имя блока в dossier.expression == "EXPRESSION — NAME:" в portraitPrompt
```

🆕 Проверено на `_headbutt-warlords-path` (5 персонажей, вселенная `Warhammer 40,000`):

- **грот Shnyr** — канон стал франшизным: «small flat broad skull, heavy brow, huge oversized pointed ears,
  bulbous hooked nose, wide lipless mouth with small needle-sharp teeth no tusks, stringy thin neck,
  narrow bony shoulders, waist-high size, warty green fungal hide» (было: орк с обрезанным ростом —
  `jagged tusks, thick muscular neck, broad shoulders`);
- **орк** — грибная биология + нижние клыки + bull-thick neck/slab shoulders; **human** — baseline Imperial stock;
- `distinctTraits=1` по всем трём расам → **PASS**;
- выражения под характер: Vexx (имперский сержант-фанатик) → `PROUD_CONTEMPT`, Snag (буйный новичок Goff) →
  `FEROCIOUS_BATTLE_GRIN`, Krivach (ноб, иерархия) → `PROUD_CONTEMPT`, Burzok (варбосс, любит драку) →
  `FEROCIOUS_BATTLE_GRIN`, Shnyr (грот-бюрократ, считает зубы) → `CUNNING_GREEDY_SMIRK`;
- `UI==prompt`, `face intact`, `no tusks` (у не-орков) — 15/15 **PASS**;
- `summary` очищен: у Snag «glowing eyes» → «dark eyes», снят «diminutive» и дубина; у Burzok срезаны трофеи
  и починена пунктуация («…any space.»).
  Если у персонажа в лоре нет ни слова о виде — он остаётся без расы; нужен один **Re-roll look**
  (LLM назовёт вид один раз, дальше имя sticky и канон становится общим).

### 🆕 Логи волны 15

- `[appearance-dossier] expression re-picked for <name>: <KEY> — <reason>` — точечный выбор выражения;
-
`[appearance-dossier] species canon "<Race>" refreshed (stale/legacy cache) → applied to N character(s) of <gameNid> (universe=<label>)` —
само-лечение канона;
-
`[race-dossier] Shared species anatomy "<Race>" ready for <gameNid> (universe=<label>, rev=2, replaced stale/legacy canon)`;
- в логе ролла появился маркер выбора: `expression=<KEY>(character-fit)` или `(fallback)`;
- в итоговом логе роута — `expression=<NAME> [picked]`, если это был `pickExpression`.

### 🆕 Логи волны 14

- `Universe canon resolved for game creation { gameNid, universe, explicit }`
- `Universe canon backfilled for game { gameNid, universe }` (ленивый бэкфилл)
-

`[appearance-dossier] rolled a new look for <name> (seed=<hex8>, race=<Race>, universe=<label>, expression=<KEY>, species canon=shared|own, lore constraints=N, game=<gameNid>)`;

- `[appearance-dossier] <unit>: rerolled|snapshot|rolled (lang=…, race=…, universe=…, seed=…)`;
- `[appearance-dossier] species canon "<Race>" regenerated → applied to N character(s) of <gameNid> (universe=<label>)`;
- `[appearance-dossier] Attached N/M random-look dossier(s) during chapter generation (universe=<label>)`;
- `[race-dossier] Shared species anatomy "<Race>" ready for <gameNid> (universe=<label>)`;
- `[portrait-generate] <unit>: rerolled look (seed=…, universe=<label>) before image generation`;
- `[portrait-generate] <unit>: WxH (aspect …, want 1.333), N KB, prompt N chars (cached)`.

### 🆕 Логи волны 13

- `[race-dossier] Shared species anatomy "<Race>" ready for <gameNid>` — первый (и единственный) вызов на расу;
- `[race-dossier] cache write failed for <game>/<key>: …` — кэш не записался (нефатально);
- `[appearance-dossier] Appearance dossier translation failed — keeping English` / `… keeping previous display copy`;
- `[race-dossier] Race anatomy generation failed — continuing without shared canon` /
  `Race anatomy translation failed — keeping English`;
- `[portrait-generate] dossier refresh unavailable for <unit>: …` — освежение снапшота не удалось (нефатально).

---## 🎨 Portrait Manager: библиотека портретов через UI

**Страница:** `/#/portraits` (хеш-роутер), вход — кнопка-иконка картинки в правом верхнем углу главной
(`home-page.tsx`). Тот же компонент используется как **пикер замены портрета** в `PortraitPickerDialog`.
**Клиентский модуль:** `client/src/routes/portrait-manager/` (оркестратор + types/constants/helpers +
optimize-portrait-png + components); `portrait-manager-page.tsx` — тонкая обёртка со старыми точками импорта
(`default` для роутера, `{ PortraitManager }` для пикера).
**Серверный модуль:** `server/routes/portrait-manager.ts` — 7 эндпоинтов + нативный пикер в
`server/lib/native-portrait-picker.ts`. 🆕 Мутации идут через `portrait-library-store` (оверлей) +
`sync-portrait-to-projects` (раскатка в *.ltproj), а НЕ через прямую запись TS на каждый чих.

### 🆕 Runtime-библиотека: оверлей + автоэкспорт TS

`all-portrait-options.ts` входит в граф модулей → его запись рестартила `deno run --watch`. Поэтому:

- **Runtime-правки** живут в `server/data/portrait-library.json` (оверлей `{version, updatedAt, upserts[], deleted[]}`)
  через `portrait-library-store.ts`. Файл НЕ в графе модулей → watcher его не видит → сервер не рестартит.
- При старте `applyPortraitLibraryOverlay()` накатывает оверлей на импортированный массив **IN PLACE** —
  скоринг / LLM-выбор / `/game-roster` видят актуальную библиотеку без рестарта.
- 🆕 **Автоэкспорт:** после каждой мутации (`upsertPortraitInLibrary` / `removePortraitFromLibrary`) планируется
  дебаунс ~800 мс → `exportPortraitLibraryToTsSource()` сворачивает оверлей в `all-portrait-options.ts`
  (атомарно tmp+rename, skip если контент не изменился) и обнуляет оверлей. Это безопасно, потому что в
  `deno.json` у task `server` стоит `--watch-exclude=portrait-processing/all-portrait-options.ts`.
  Серия быстрых мутаций коалесится в одну запись TS. Рекурсии нет: сам export оверлей не планирует.
- **Ручной экспорт:** `deno task portraits:export-ts`; **массовая раскатка в проекты:**
  `deno task portraits:sync-projects`; **🆕 бэкапилл новых полей:** `deno task portraits:backfill-metadata`.
- `inTsSource` у новых портретов становится true после ближайшего автоэкспорта/reload списка; до этого портрет
  уже виден и usable (оверлей + checkpoint), флаг лишь индикатор «попал ли в git-источник».
- Логи: `[portrait-library] overlay applied: N upsert(s), M deletion(s)`,
  `[portrait-library] auto-exported all-portrait-options.ts (N portraits)`,
  `[portrait-library] all-portrait-options.ts refreshed / already up to date`.

### Эндпоинты

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-manager/list` | Список всех портретов с флагами `hasImage` / `hasVector` / `inTsSource` / `inCheckpoint` + `addedAt`. Мержит checkpoint + TS-источник + оверлей. 🆕 `staticPortrait` выводится из IHDR реального файла для каждой записи. 🆕 **Планирует бэкапилл** новых полей (`scheduleMetadataBackfill`, один раз на процесс, fire-and-forget через 5 с) |
| `POST` | `/portrait-manager/add` | Добавление: `{ metadata: PortraitMetadata, imageBase64: string }`. 🆕 PNG валидируется структурно (сигнатура/IHDR/IEND); статик запекается в 96×80, его оригинал → `originals/`; атлас 128×112 lossless as-is, отдельный оригинал не создаётся |
| `POST` | `/portrait-manager/update` | 🆕 Редактирование: `{ originalName, metadata, imageBase64?, rename? }` — картинка опциональна; 🆕 `metadata.originalName ≠ originalName` + `rename:true` = переименование (без флага — 400 с пояснением); 🆕 без новой картинки статик re-bake из `originals/`, атлас игнорирует/снимает legacy-original |
| `POST` | `/portrait-manager/delete` | Удаление: `{ originalName: string }` — удаляет библиотечный PNG и original статика из `originals/`, если он был |
| `POST` | `/portrait-manager/auto-frame` | Автодетект offsets: `{ imageBase64 }` → `{ blinkingOffset, smilingOffset, 🆕 blinkSource, mouthSource, notes }` (только для 128×112). 🆕 **Волна 16:** content-driven детект (точные копии слотов → рот = нижняя копия; глаза = резкий минимум глазного слота в полосе над ртом / кожная маска; фолбэк — канонические (24,24)/(16,40), НЕ нули); источники возвращаются клиенту для плашки. 🆕 Для статика — 400 с пояснением, что offsets не нужны |
| `POST` | `/portrait-manager/fill-json` | 🆕 **Fill JSON:** `{ imageBase64, originalName? }` → vision-LLM → ПОЛНЫЙ JSON метаданных (species/skinColor/facialExpression обязательны) + offsets сервера; ответ несёт offsets и `offsetsSource` на верхнем уровне + `note` с числами |
| `POST` | `/portrait-manager/backfill-metadata` | 🆕 **Ручной бэкапилл** новых полей для уже созданных портретов/персонажей; возвращает `{ portraitsUpdated, vectorsRefreshed, gamesUpdated, charactersUpdated, chunks, remaining }` |
| `GET` | `/portrait-manager/image?name=X` | 🆕 Сырой PNG библиотеки **без кропа** (для Edit-превью полного атласа), `Cache-Control: no-store` |
| `GET` | `/portrait-manager/image?name=X&crop=1` | 🆕 Первый фрейм 96×80 **только для атласа 128×112**; статик отдаётся целиком |
| `POST` | `/portrait-manager/pick-file` | 🆕 Нативный OS-диалог выбора PNG (тёплый PowerShell); `?probe=1` — проверка готовности без диалога |
| `POST` | `/portrait-manager/assign` | 🆕 Назначение портрета юниту игры: копия PNG в проект + portraits.json + units.json + БД |
| `POST` | `/portrait-manager/generate` | 🆕 Генерация картинки: `{ gameNid, unitNid, reroll? }` → 🆕 волна 14: промпт строится СЕРВЕРОМ по **блочному канону v20.3** (бюст-онли, 4:3 1K, 14 цветов, залоченные глаза, EXPRESSION из библиотеки, UNIVERSE CANON из игры); 🆕 `reroll:true` сначала роллит новую случайную внешность (имя расы sticky, видовая анатомия франшизная из общего канона), потом рисует по ней; иначе текущий снапшот досье + `refreshDossierSnapshot` до хэширования; прокси :5000 (Qwen) → `{ imageBase64, width, height }`; 🆕 размер запроса **1024x768** (прокси игнорирует — аспект 4:3 задаёт сам промпт); дедуп запущенных job (`{ running:true }`) |
| `GET` | `/portrait-manager/generate-result` | 🆕 Статус генерации: `{ status: idle\|running\|done\|error, imageBase64?, width?, height?, error?, stale? }` — восстановление превью после закрытия карточки / рестарта (читает job-кэш и `data/generated-portraits/`); 🆕 `stale:true` + `status:"idle"` — результат есть, но сделан по прежнему `promptHash` (новый ролл внешности или смена канона промпта, напр. переход на v20.3); клиентский поллинг обрабатывает `idle` |

### Пайплайн добавления (`handlePortraitManagerAdd`)

**Порядок операций критичен** — если что-то падает до записей, ничего не сохраняется:

```text
1. Валидация:
├─ PortraitMetadataSchema.safeParse(metadata) — Zod-схема из types/portraits/portrait-metadata.ts
├─ cleanName(originalName) — запрет / \ .. \0
└─ allPortraitOptions.some(m => m.originalName === name) → 409 Conflict
2. 🆕 Валидация PNG по байтам (сигнатура + IHDR первым чанком + IEND) + размеры из IHDR;
лимит base64 32 МБ (~24 МБ файла); imagescript больше НЕ декодирует картинку ради размеров
3. 🆕 ПОДГОТОВКА (optimize-portrait-png):
├─ СТАТИК (≠128×112): оригинал → assets/portraits/originals/<name>.png,
│  библиотека ← bake 96×80 (кейинг, matting, кроп, area-average, palette-snap, фон #80A080)
├─ АТЛАС 128×112: lossless-перекод as-is; отдельный оригинал НЕ создаётся,
│  legacy-оригинал атласа снимается центральным guard
└─ если перекод не выигрывает — хранятся исходные байты; note уходит в warnings
4. 🆕 STATIC RULE: размер ≠ 128×112 → staticPortrait=true, offsets=[0,0]
5. ⚡ ЭМБЕДДИНГ (до записей!)
└─ createEmbedding({ text: buildPortraitEmbeddingText(meta) })
Если прокси на :5000 не отвечает → 502, НИЧЕГО не сохранено
6. PNG → server/assets/portraits/<name>.png
└─ ensureDir + Deno.writeFile + invalidatePortraitImageCache
7. Вектор → vector-db/data/ + seed-data/
├─ vectorStore.addVector(type, shortUuid(), embedding, text, metadata)   // runtime
└─ дописать в seed-data/portraits-{male,female}.json                    // переживёт рестарт/упаковку
8. Checkpoint → data/portrait-checkpoints/portrait-metadata.json
└─ savePortraitMetadataToCheckpoint(`${name}.png`, meta) — для /game-roster
9. 🆕 Оверлей → upsertPortraitInLibrary(meta) (in-memory + data/portrait-library.json)
└─ скоринг и LLM-выбор видят портрет СРАЗУ, без рестарта
10. addedAt → data/portrait-checkpoints/portrait-added-dates.json ({ name: ISO })
11. 🆕 Автоэкспорт TS (дебаунс ~800 мс) + 🆕 pushToProjects(name, meta, true) — раскатка PNG+offsets в *.ltproj
├─ TS-источник освежается благодаря --watch-exclude (без рестарта сервера)
└─ sync.warnings собираются в ответ
12. 🆕 После успешной записи api-call публикует событие `portrait-library-changed`
через BroadcastChannel + CustomEvent → все открытые страницы игры обновляют
портреты **без перезагрузки** (DOM-bump `?v=` у `<img src*="/portraits/">`).
```

### 🆕 Пайплайн редактирования (`handlePortraitManagerUpdate`)

```text
1. cleanName + Zod; 🆕 rename разрешён ТОЛЬКО при явном rename:true (клиент спрашивает подтверждение)
2. Портрет должен существовать (TS-источник / PNG / checkpoint / оверлей) — иначе 404
3. 🆕 RENAME (если metadata.originalName ≠ originalName запроса):
├─ rename-portrait.ts: библиотека PNG+originals (если original есть), checkpoint, added-dates,
│  векторы (reuse id+embedding), оверлей+автоэкспорт, каждый *.ltproj + force-синк
└─ отчёт строками уходит в warnings; дальнейшие шаги работают уже под НОВЫМ именем
4. imageBase64 ОПЦИОНАЛЕН:
├─ есть → валидация + подготовка:
│        статик: original overwrite + bake 96×80
│        атлас: lossless as-is, original не создаётся / legacy снимается
└─ 🆕 нет → читается текущий файл:
статик: при наличии originals/<name>.png берётся ОРИГИНАЛ и re-bake;
атлас: original не читается, legacy-original снимается;
перезапись только если байты отличаются
5. Эмбеддинг:
├─ если текст вектора === buildPortraitEmbeddingText(meta) → reuse существующего embedding (без прокси)
└─ иначе createEmbedding (падение → 502, ничего не сохранено)
6. Старые векторы (оба gender-типа) удаляются из runtime + seed-data; новый добавляется (oldId переиспользуется)
7. Checkpoint + 🆕 upsertPortraitInLibrary(meta) (оверлей + in-memory)
8. 🆕 Автоэкспорт TS (дебаунс) + 🆕 pushToProjects(name, meta, imageChanged || renamed)
9. 🆕 api-call публикует событие `portrait-library-changed` — живые страницы
игры и модалки показывают новый арт без перезагрузки
```

### 🆕 Пайплайн удаления (`handlePortraitManagerDelete`)

```text
1. 🆕 removePortraitFromLibrary(name) (оверлей deleted + in-memory splice)
2. Удаление PNG из server/assets/portraits/ + 🆕 invalidatePortraitImageCache(name)
3. 🆕 Удаление original статика из originals/, если он был (removeOriginalPortrait)
4. Удаление векторов из vector-db/data/ и seed-data/ (filter по metadata.originalName)
5. Удаление из checkpoint (deletePortraitMetadataFromCheckpoint) + addedAt
6. 🆕 Автоэкспорт TS (дебаунс) — TS-источник больше не содержит удалённый портрет
7. 🆕 Публикация события `portrait-library-changed` — все открытые вкладки
увидят, что портрета больше нет (URL даст 404 → fallback на `<User/>`)
```

⚠️ Копии портрета внутри существующих *.ltproj НЕ трогаются при delete — работающие игры продолжают работать.
Если портрет назначен юниту через редактор, он остаётся в units.json.

### 🆕 Пайплайн назначения (`handlePortraitManagerAssign`)

```text
1. Валидация: directory (*.ltproj, anti-traversal), unitNid, portraitName (cleanName)
2. Проект существует; PNG библиотеки существует (иначе 404)
3. findLibraryMetadata(name): TS-источник → оверлей → checkpoint (offsets для portraits.json)
4. units.json проекта: найти юнита; portrait_nid уже = name → { unchanged:true, gameUpdated:false }
5. Копия PNG: server/assets/portraits/<name>.png → <project>/resources/portraits/<name>.png
6. portraits.json проекта: upsert { nid: name, blinking_offset, smiling_offset, info_offset: 0 }
7. units.json: unit.portrait_nid = name → запись файла
8. БД (если передан gameNid): characters[].unitData.portrait_nid + portraitMetadata = meta,
usedPortraits add(name) / remove(previous, если больше не используется) → insertGame
9. Ответ: { portraitNid, metadata, gameUpdated, previousPortraitNid }
10. 🆕 После ответа api-call публикует событие → живая страница игры обновляется
```

Клиент после assign: `onAssigned` → `handlePortraitChanged` (CharactersPanel) → `rosterVersion + 1` +
`sessionVersion = Date.now()` → перезапрос ростера + cache-bust → лицо обновляется синхронно.
🆕 **Локальный current в selection-режиме:** `selection.currentPortraitNid` — снапшот родителя на момент открытия
пикера и после assign не обновляется, поэтому менеджер ведёт собственный `currentPortrait`: оптимистично ставит его
сразу после ответа assign и подхватывает внешние изменения prop через ref-guard (не затирая более свежий локальный
assign). Сравнение — нормализованное (без `.png`, без регистра). После успешного assign кнопка досье становится
«Assigned — current», карточка получает изумрудное кольцо и чип «assigned ✓» на 2.4 с, в заголовке — чип current;
исключение в родительском `onAssigned` больше не превращает успешный assign в «Replace failed».

### 🆕 Fill JSON из картинки (vision-LLM, волна 16)

Кнопка **«Fill JSON from image»** (`Sparkles`) живёт в двух местах досье: под превью в Fields-табе и в тулбаре
JSON-таба (перед Reset/Apply). Disabled без загруженной картинки (`hasImageBase64`), во время `fillingJson`
и пока картинка грузится; спиннер + подсказка «the model is looking at the picture — usually 20–60 s».

```text
1. POST /portrait-manager/fill-json { imageBase64, originalName? }
2. Сервер: валидация PNG → vision-промпт (карта атласа + ×4-кроп main ИЛИ статик ≤1024 px)
→ прокси /v1/vision/chat/completions (файл прикрепляется к чату chat.qwen.ai)
→ Zod-нормализация: ВСЕ поля (species="human" для людей, skinColor = реальный тон,
facialExpression = что делает лицо) + один коррекционный ретрай при провале схемы
3. Offsets: auto-frame (content-driven) → offsetsSource="auto-frame";
провал детекта → канонические (24,24)/(16,40), offsetsSource="fallback" + warning;
статик → [0,0], offsetsSource="static"
4. Клиент: metaToForm(res.metadata) → форма; formToFullMeta → JSON-таб;
JSON-таб открывается сам + плашка «JSON filled from the image» с note сервера
(числа offsets и источник видны сразу)
```

**Offsets больше не «залипают»:** раньше в Edit-режиме любые ненулевые offsets формы (в т.ч. библиотечные
дефолты 24,24/16,40) сохранялись (`keepOffsets`), и детект сервера молча выбрасывался — «ничего не менялось».
Теперь `keepOffsets` срабатывает **только** когда сервер НЕ смог детектить (`offsetsSource ≠ "auto-frame"`);
при успешном детекте числа сервера применяются всегда. Кнопка **«Auto-detect offsets»** тоже всегда
перезаписывает оба offsets и показывает в плашке их источник (`source: slot-minimum / exact-copy / …`).
Имя (`originalName`) Fill JSON **не перезаписывает** никогда.

### 🆕 Бэкапилл новых полей (волна 16)

Уже созданные портретЫ и персонажи игр получают `facialExpression` / `skinColor` / явный `species` без ручного
редактирования: автозапуск при первом `GET /portrait-manager/list` (один раз на процесс), ручной запуск —
запросом `POST /portrait-manager/backfill-metadata` или `deno task portraits:backfill-metadata`.
Маркер `data/portrait-checkpoints/portrait-metadata-backfill.json` не даёт перемалывать заполненное; векторы
пересчитываются только там, где текст эмбеддинга реально изменился (детерминированный embedding прокси).
Подробности конвейера — в «🎨 Портреты: конвейеры» → «Конвейер 5».

### Клиентский модуль (`client/src/routes/portrait-manager/`)

**Фильтры и сортировки** (клиентские, сервер не дёргается):

- **Поиск** по
  `originalName / gender / age / species / vibe / hairColor / eyeColor / clothing / skinColor / distinctiveFeatures`
- **Gender:** all / male / female
- **Age:** all / child / young adult / mature adult / elderly (с сортировкой по `AGE_ORDER`)
- **Species:** all / human (incl. unspecified) / динамический список из данных. 🆕 **Волна 16:** опции и матчинг
  строятся через канонический ключ вида `speciesKey()` (`helpers.ts`, зеркало серверного `canonical-species.ts`):
  `orc`/`Ork`/`Ork (Warboss)` сворачиваются в одну опцию `orc`, `gretchin`→`grot`, пустой species и `human` — в
  `human (incl. unspecified)`; дубли в выпадающем списке больше не появляются
- **Issues only:** тумблер — показать только портреты без картинки / вектора / записи в TS
- **Sort:** Name A–Z / Name Z–A / Gender / Age / Species (human first) / **Newest first / Oldest first**
  (`addedAt` из `portrait-added-dates.json`, fallback — mtime PNG)
- **Reset** — появляется при отклонении от дефолта
- **Сохранение вида** в `localStorage` (`portrait-manager-view-v1`) — фильтры и сортировка переживают перезаход
  **Сетка:** адаптивная grid (`2 → 3 → 4 → 6` колонок), cache-busting по mtime конкретного портрета.
  Карточка (`portrait-card.tsx`): превью, gender/age/species-чипы, 🆕 static-чип, issues-строка, Delete;
  🆕 **карандаш Edit** по ховеру слева от корзины (открывает досье сразу в режиме Edit);
  в selection-режиме — ✓ quick assign (слева) и подсветка `current` / 🆕 `assigned ✓`.
  **Досье = форма (`portrait-dossier.tsx`):**
- **Просмотр** (клик по карточке): крупный рендер с cache-busting и graceful fallback при 404;
  🆕 **AtlasMap упрощён (волна 16):** вместо семи пронумерованных регионов — контур main-кадра + **ДВЕ рамки-
  назначения** `eyes` (blinkingOffset) и `mouth` (smilingOffset) + легенда с координатами; прочие слоты — еле
  заметная сетка без подписей; **надписей внутри рамок нет** (текст перекрывал лицо). Для статика — картинка
  целиком + бейдж W×H + пояснение «no blink/talk; original in originals/»;
  блок `describeAppearance()` (🆕 + строка `Face: <facialExpression>.`); разделы **Identity** / **Features** /
  **Presentation** (DetailRow; 🆕 строка `facialExpression` в Features); **status chips** image/vector/TS source/
  checkpoint; навигация ←/→ (кнопки + клавиши, игнорируется при фокузе в input);
  **Copy JSON** / **Use as template** (`_copy`-суффикс) / **Delete** (confirm) / **Edit**.
- 🆕 **Прилипнутый футер:** DialogContent = flex-колонка (`overflow-hidden`), внутри скролл-область
  (`flex-1 overflow-y-auto`) + `shrink-0 border-t` футер с кнопками — кнопки всегда видны и в просмотре,
  и в редактировании, не уезжают со скроллом.
- 🆕 **Save changes / Rename & save → возврат к сетке:** после успеха вызывается `closeDossier()`
  (в пикере — возврат к сетке внутри диалога); re-assign после rename в selection-режиме сохранён.
- **Табы Fields / JSON** (вместо старого спойлера): JSON-таб показывает `metadata.json` со статусом
  `in sync` / `unapplied` / `invalid` (+ 🆕 `rename pending`), кнопки **Reset** и **Apply to fields**
  (парсит → заполняет форму через `metaToForm`; 🆕 имя применяется КАК ЕСТЬ — прежний кламп, молча откатывавший
  правку originalName, удалён; при смене имени Apply показывает плашку «rename pending» с описанием последствий).
  🆕 **Полный JSON-шаблон по умолчанию:** при добавлении/правке JSON-таб строится через `formToFullMeta(form)`
  (`helpers.ts`) и показывает **ВСЕ поля**, включая дополнительные опциональные — `species`, `skinColor`,
  🆕 `facialExpression`, `headgear`, `facialHair`, `accessories`, `distinctiveFeatures` — пустыми строками, а не
  только базовые. Порядок ключей совпадает с формой (Identity → Features → Presentation). После **Apply to fields**
  JSON остаётся полным. **На сохранение это не влияет:** submit использует `formToMeta(form)`, который опускает
  пустые опциональные поля (чистые данные, как ожидает Zod-схема и скоринг). Форма (Fields-таб) и так
  показывает все строки без скрытия.
- **Edit** (кнопка в досье): досье превращается в форму — DetailRow → EditRow (инпуты/селекты), картинка загружается
  с `GET /portrait-manager/image` (сырой атлас, base64 → preview). 🆕 **originalName редактируемо**: инпут + строка
  `старое → новое` + янтарный бейдж `renaming` + предупреждающая плашка о том, что будет перенесено; кнопка Save
  меняет label на **«Rename & save»**. Картинка опциональна. **Save changes** → `/portrait-manager/update`.
- **Add portrait**: то же досье в режиме `new` — PNG обязателен, имя редактируемое, **Add to library** → `/add`.
- **Drop/click PNG**: клик открывает **нативный OS-диалог в папке портретов** (см. «🖼️ Нативный выбор PNG»);
  drag & drop с валидацией MIME; во время открытия диалога — спиннер «Opening OS file dialog…» + подсказка
  «Not visible? Check the taskbar», повторный клик заблокирован (`editor.picking`).
  🆕 Загрузка файла — passthrough (`optimize-portrait-png.ts`): размеры из IHDR, лимит 24 МБ, исходные байты;
  статус «Image ready for upload» с размером и пояснением: клиент не ресайзит, сервер запечёт статик в 96×80,
  атлас останется as-is.
- **Auto-detect offsets** — `POST /portrait-manager/auto-frame` (только 128×112 атласы); 🆕 для статика скрыт;
  🆕 всегда перезаписывает оба offsets и показывает в плашке их источник (`source: … / …`).
- **🆕 Fill JSON from image** — `POST /portrait-manager/fill-json`; см. «🆕 Fill JSON из картинки» выше.
- **Preview** с размерами: ✓ atlas as-is / ✓ static portrait — будет запечён в 96×80, original статика в originals/;
  🆕 AtlasMap в edit/new рисует **сырой атлас целиком** в натуральную величину с якорем (0,0) — рамки eyes/mouth
  ложатся точно на лицо.
- Валидация обязательных полей и числовых offsets; после успеха `scheduleReload` (автоэкспорт TS успевает
  отработать, а `--watch-exclude` не рестартит сервер).
  **Selection-режим (пикер замены):** баннер «Replacing portrait for <unit>» + current nid (🆕 из локального
  `currentPortrait`, а не из снапшота); ✓ на карточке = быстрый assign; в досье — «Use this portrait»
  (disabled если current/без картинки) / «Assigned — current»; Cancel закрывает диалог.
  **Нюансы рендера:**
- Нативные `<select>` в тёмной теме: фон `bg-background` + `[&>option]:bg-popover [&>option]:text-popover-foreground` —
  иначе Windows-Chrome рисует попап белым, а текст наследуется светлый (белое по белому).
- `SCROLL_CLS` для скроллбаров модалок — тонкие, в цветах темы.
- **`BACKEND_ORIGIN` (`constants.ts`) / `backendOrigin()` (`helpers.ts`)** — прямые fetch'и в `http://localhost:8000`
  МИМО Vite-proxy: относительный `/portrait-manager/image` в dev получает SPA-fallback (index.html, 200) → битая
  картинка. `isPngBytes()` проверяет 8-байтовую PNG-сигнатуру и явно сообщает, если ответ — не PNG.

---

## 🆕 Живое обновление портретов без перезагрузки страницы

### Проблема

`CharactersPanel` и модалки ставят URL портрета один раз при монтировании:

```
/portraits/<name>.png?unitNid=<unit>&project=<directory>&v=<sessionVersion>
```

`sessionVersion` бампится **только** при assign'е (`handlePortraitChanged`). Если пользователь заменяет
**сам PNG** в Portrait Manager, файл на диске новый, ETag новый, но URL в DOM не меняется → браузер
держит старую картинку. Раньше требовался F5, чтобы увидеть новый арт.

### Решение — шина `portrait-live-refresh`

Архитектура не требует правок `CharactersPanel`, `CharacterDetailModal`, `portrait-image.tsx` и других
потребителей портретов. Все работают на существующем `?v=`-паттерне, шина дописывает новые версии прямо в DOM.

```text
🆕 client/src/lib/portrait-live-refresh.ts (синглтон)
│
├── BroadcastChannel('portrait-library') — синхронизация между вкладками
├── CustomEvent('portrait-library-changed') — синхронизация внутри вкладки
├── MutationObserver — ловит картинки, смонтированные после события
│                      (открытие модалок, ленивые сетки)
└── Polling GET /portrait-library-version каждые 5 с
— ловит правки из других процессов (CLI-синк, Electron, другой браузер)
и изменения копий в *.ltproj
```

**Триггеры публикации события:**

- `api-call.ts` — после успешного `POST /portrait-manager/{add,update,delete,assign}` автоматически публикует
  событие через `notifyPortraitsChanged(names)`.
- `window.__refreshPortraits()` — ручной триггер из консоли разработчика.
  **Применение новой версии:**

1. Событие `portrait-library-changed` приходит с `version = max(Date.now(), targetVersion + 1)`.
2. Шина ищет все `<img>` в DOM, у которых `src` содержит `/portraits/`.
3. Парсит `?v=<current>` из URL; если current < target → подменяет на `?v=<target>` (остальные query-параметры,
   включая `project=`, сохраняются через `URLSearchParams`).
4. Браузер видит новый URL → запрашивает новую картинку у сервера (ETag mismatch → 200 вместо 304).
5. Для изображений, которые появятся **позже** (открытие модалки через 200 мс), MutationObserver
   применит ту же версию при вставке в DOM.
   **Коллизия с `sessionVersion`:** React не переписывает `src` атрибут, пока проп не изменился. Поэтому
   DOM-правка шины живёт до следующего собственного bump'а компонента (после assign), который всегда ≥ targetVersion.

### Эндпоинт `/portrait-library-version`

```
GET /portrait-library-version?since=<ms>&directory=_spore-to-warlord.ltproj
→ {
success: true,
version: <max mtime всех PNG>,
since: <повтор query>,
count: <число PNG>,
dirs: <число отсканированных директорий>,
changed: [<имена, чей mtime > since>]   // без .png
}
```

Сканирует:

- `server/assets/portraits/` (библиотека — всегда);
- `<lt-maker-dir>/*.ltproj/resources/portraits/` (копии проектов);
- если передан `directory` — только указанный проект + библиотека.
  **Клиентский поллинг (в `portrait-live-refresh.ts`):**
- интервал 5 с, только когда вкладка видимая (`visibilityState === 'visible'`);
- фокус и возвращение из background запускают немедленный poll;
- первый ответ = базовая линия (не бампим ничего);
- если `changed.length > 0` → `targetVersion = max(targetVersion, data.version, Date.now())` → DOM-bump.

### Что покрывает

| Сценарий | Результат |
|----------|-----------|
| Замена картинки в пикере поверх страницы игры | ✅ мгновенно |
| Менеджер в соседней вкладке того же браузера | ✅ мгновенно (BroadcastChannel) |
| Менеджер в Electron / другом браузере, CLI-синк | ✅ ≤5 с (polling) |
| Портрет назначен другому юниту (assign) | ✅ (свой bump + шина) |
| Модалка персонажа/дженерика, открытая **после** замены | ✅ (MutationObserver) |
| Портрета раньше **не было** → карточка показывала `<User/>` | ❌ `<img>` в DOM нет, бампить нечего |

Последний случай лечится только подпиской компонента на шину через `useSyncExternalStore` (ре-рендер вместо
DOM-правки) — требует правок потребителя.
---

## 🖼️ Нативный выбор PNG: OS-диалог в папке портретов

Клик по drop-зоне в досье (Edit/New) открывает **настоящий OS-диалог**, стартующий в
`server/assets/portraits` — даже из обычного браузера (сервер на той же машине).

### Цепочка выбора (`client/src/lib/portrait-file-picker.ts`)

```text
1. Electron → IPC dialog:open-portrait (main.js: dialog.showOpenDialog, defaultPath = resolvePortraitsDir)
2. Браузер Windows → POST /portrait-manager/pick-file → тёплый PowerShell + WinForms OpenFileDialog
(InitialDirectory = server/assets/portraits) → { canceled, filePath, fileName, base64 } → File
3. Fallback (не-Windows / серверный путь недоступен) → File System Access API → скрытый <input type=file>
```

### Протокол тёплого процесса (`server/lib/native-portrait-picker.ts`)

Один PowerShell (`-NoProfile -STA -Command`) живёт при сервере; прогрев `warmNativePortraitPicker()` при старте
(холодный старт ~1–3 с happens один раз, не на каждый клик). Обмен по stdin/stdout:

```text
stdin  (Deno → PS): строка = base64(UTF-8 initialDir); 'EXIT' — завершение
stdout (PS → Deno): READY                — процесс готов
OPEN                 — диалог вызван (ShowDialog пошёл)
OK <base64 path>     — файл выбран
CANCEL               — пользователь отменил
ERR <base64 message> — ошибка PowerShell
```

Base64 с обеих сторон — никаких проблем с кодировками консоли и пробелами/кириллицей в путях.
stderr PowerShell дренируется в консоль сервера (`[portrait-picker][powershell] …`).

### ⚠️ Грабли видимости диалога (FIX «не открывается / висит»)

1. **Фоновый процесс не получает foreground.** PowerShell — дитя Deno; Windows открывает его диалог **ПОЗАДИ**
   окон браузера. Трюк `$owner.TopMost = $true` **без `$owner.Show()` не работает** (handle не создан/не показан).
   Диалог есть, но невидим → fetch висит вечно → очередь пиков клинит.
2. **Owner за экраном уводит диалог за экран.** Попытка спрятать owner в `(-32000, -32000)` ломает видимость:
   стандартный `OpenFileDialog` позиционируется **ОТНОСИТЕЛЬНО owner** → диалог тоже открывается за экраном.
3. **ФИНАЛЬНЫЙ FIX:** owner невидим, но **НА ЭКРАНЕ** — `1×1`, `Opacity = 0`, `FormBorderStyle = None`,
   `ShowInTaskbar = false`, `Location` = центр `PrimaryScreen.WorkingArea`, обязательно `Show()` + `Activate()`,
   `TopMost = $true`. Owned-окно всегда выше своего topmost-owner → **диалог по центру поверх всех окон**.
   После выбора owner закрывается/Dispose.

### Надёжность серверной части

- **OPEN-маркер с таймаутом 20 с** — отличает «stdin не дошёл до PowerShell» от «диалог невидим»; в консоли сервера
  видно `dialog opened — waiting for user selection`.
- **Watchdog выбора 5 мин** (`PICK_TIMEOUT_MS`) — зависший диалог не держит очередь вечно.
- **Busy-guard:** второй параллельный клик → `409 { success:false, busy:true }` (не плодим диалоги).
- **Само-сброс при обрыве:** `req.signal` abort (клиент отвалился / timeout / вкладка закрыта) → `resetChild()`
  (kill PowerShell, очистка буфера) → следующий клик поднимет процесс заново.
- **`?probe=1`** — `ensureChild` БЕЗ открытия диалога → `{ supported:true }` или `{ supported:false, error }`;
  клиент пробует при монтировании менеджера и заранее знает, рабочая ли серверная ветка.
- Прогрев/смерть процесса логируются; `resetChild` на exit — следующий вызов поднимет заново.

### Клиентская часть

- **`probeServerPortraitPicker()`** при монтировании менеджера (25 с таймаут) → `serverSupport: yes/no/unknown`;
  на клике сразу идём по рабочей ветке, не тратя user activation на мёртвый fallback.
- **Ошибки НЕ глотаются:** `pickServer` бросает `Error` → менеджер показывает красный alert **«File dialog failed»**
  с текстом ошибки + подсказкой про drag & drop. Busy (409) пробрасывается без fallback-диалога.
- **`picking`-состояние** (`DossierEditorApi.picking`): досье показывает спиннер «Opening OS file dialog…» +
  «Not visible? Check the taskbar», курсор `wait`, повторный клик заблокирован.
- **Таймаут серверного диалога 3 мин** (AbortController) — при любой проблеме пользователь получает видимую ошибку,
  а не вечную «прогрузку».
- **Скрытый input не висит:** если за 1.5 с фокус не ушёл (`document.hasFocus()` всё ещё true) — браузер заблокировал
  диалог (истёк user activation после await) → явная ошибка «Click again or drag & drop»; событие `cancel`
  поддерживается; `showOpenFilePicker` SecurityError → input, AbortError → null.

### Electron-ветка

- `main.js`: `ipcMain.handle('dialog:open-portrait')` → `resolvePortraitsDir(hint)` (кандидаты dev/packaged +
  fallback `app.getPath('pictures')`) → `dialog.showOpenDialog(win, { filters: PNG, properties: ['openFile'] })` →
  `{ canceled, filePath, fileName, base64 }`.
- `preload.js`: `'dialog:open-portrait'` в whitelist `invoke`.

### Диагностика

- `deno task server` =
  `deno run --allow-all --watch --watch-exclude=portrait-processing/all-portrait-options.ts server.ts`
  (Deno 2.9.8 LTS) — `--allow-all` покрывает `Deno.Command("powershell.exe")`; при урезанных правах пикер упадёт на
  spawn (ошибка видна в probe/alert).
- Probe без диалога:
  `Invoke-WebRequest -Method POST 'http://localhost:8000/portrait-manager/pick-file?probe=1' -UseBasicParsing`
  → `{"success":true,"supported":true,"probe":true}`.
- Реальный тест: тот же URL без `?probe=1` — диалог должен появиться **по центру поверх всех окон**; запрос висит,
  пока пользователь выбирает/отменяет (это нормально).
- Логи сервера: `[portrait-picker] spawning warm powershell picker…` / `warm powershell picker READY` /
  `pick requested, initial dir: …` / `dialog opened — waiting for user selection` / `picked: <path> (N bytes)` /
  `pick canceled` / `pick failed: …` / `powershell exited, code: …`.## 3. **Electron (`electron/`)** — Desktop-обёртка

```text
electron/
├── main.js                                    # Electron main process (+ ipcMain.handle('dialog:open-portrait') — нативный пикер PNG)
├── preload.js                                 # contextBridge whitelist (+ 'dialog:open-portrait' в invoke)
├── api-key-manager.js                         # Менеджер API-ключей (localStorage)
└── python_embed/                              # 🔑 Embedded Python + pygame-ce 2.3.2 — им запускаются движок и редактор на Windows
└── python.exe                             # fallback-путь: electron/bin/python/python_embed/python.exe
```

`run-game.ts` / `run-editor.ts` делают `Deno.chdir(ltMakerPath)` и спавнят `..\electron\python_embed\python.exe`
с обёрткой `run_with_embedded_python.py` / `run_editor_with_embedded_python.py` (fire-and-forget). **Не `.venv`!**
**Нативный пикер портретов:** `dialog:open-portrait` → `resolvePortraitsDir(hint)` (dev:
`<repo>/electron/../server/assets/portraits`,
packaged: `resources/server/...` + hint от renderer) → `dialog.showOpenDialog` → PNG читается в base64 и возвращается
renderer'у. Renderer-цепочка и fallback — см. «🖼️ Нативный выбор PNG».
---

## 4. **Landing (`landing/`)** — Next.js маркетинговая страница

```text
landing/
├── app/
│   ├── page.tsx
│   └── layout.tsx
└── package.json
```

---

## 5. **LT Maker Fork (`lt-maker-fork/`)** — Редактор Lex Talionis

Форк LT Maker, используемый для:

- Открытия проектов через `POST /run-editor`
- Тестирования сгенерированных глав
- Редактирования карт, юнитов и событий

```text
lt-maker-fork/
├── run_with_embedded_python.py               # Windows-обёртка запуска движка (embedded Python)
├── run_editor_with_embedded_python.py        # Windows-обёртка запуска редактора
├── run_engine_for_project.py / run_editor_for_project.py / run_editor.py   # dev-запуск (macOS/Linux)
├── requirements_engine.txt / requirements_editor.txt / requirements_dev.txt  # pygame-ce==2.3.2, PyQt5, pyinstaller, …
├── app/
│   ├── editor/main_editor.py                  # 🔑 Главное окно редактора (поддержка проектов без глав)
│   ├── editor/portrait_editor/
│   │   ├── portrait_model.py                  # 🆕 🔑 Static-поддержка: импорт любого размера (≠128×112 → статик, offsets [0,0], файл не перезаписывается), auto_colorkey с alpha-сплющиванием, единый чиби (get_chibi_pixmap: атлас → (w-32,16), статик → кроп головы через alpha+жёсткий порог, кэш по cacheKey)
│   │   ├── portrait_properties.py             # 🆕 Static-режим панели: плашка «Static portrait — W×H», гасятся Smile/Talk/Blink и offsets, превью рисуется целиком без наклейки рта/глаз (кэш по cacheKey+info_offset)
│   │   └── portrait_tab.py                    # вкладка Unit Portrait
│   ├── editor/unit_editor/
│   │   └── unit_model.py                      # 🆕 get_chibi делегирует в portrait_model.get_chibi_pixmap (единый чиби для атласа и статика, кэш по cacheKey)
│   ├── data/resources/
│   │   └── portraits.py                       # 🆕 🔑 PortraitPrefab: сеттер image = единственная точка нормализации статика (ink-bbox → smoothscale вниз → flood-key фона BG_TOL14/HALO26×1 + protect → mini через alpha+жёсткий порог → blink/mouth-патчи копиями мест назначения); аварийный fallback; атлас 128×112 проходит насквозь
│   ├── engine/
│   │   ├── bmpfont.py                         # 🔑 Битмап-шрифт + авто-TTF-фоллбэк (кириллица, Pixelify Sans) + CYR_SIZE_DELTA/CYR_CAP_HEIGHT + baseline-калибровка + LT_FONT_DEBUG
│   │   ├── icons.py                           # 🔑 get_portrait: generic → иконка класса из icons80 (80×72 по icon_index) — сервер повторяет в get-portrait.ts; 🆕 восстановление prefab из PNG при пустом/неполном каталоге + чиби-фоллбэк из главного кадра + _main_view для не-атласов
│   │   ├── dialog.py                          # 📦 Фасад: реэкспорт всех dialog-* модулей
│   │   ├── dialog_box.py                      # 🔑 Dialog / DialogState / DynamicDialogWrapper + flow-автопагинация + широкие портретные боксы (pad 4px)
│   │   ├── dialog_shorthand.py                # Препроцессинг диалогового текста (| → {w}{br}, <br> → {br}, …)
│   │   ├── dialog_overlays.py                 # LocationCard / Credits
│   │   ├── dialog_endings.py                  # Ending / PairedEnding
│   │   ├── title_screen.py                    # 📦 Фасад: реэкспорт всех title-* состояний
│   │   ├── title_start_state.py               # TitleStartState (press START + логотип)
│   │   ├── title_main_state.py                # TitleMainState (New/Load/Restart/Continue/Extras)
│   │   ├── title_mode_state.py                # TitleModeState (выбор сложности/permadeath/growths)
│   │   ├── title_load_state.py                # TitleLoadState (TitleRestartState, TitleAllSavesState)
│   │   ├── title_new_state.py                 # TitleNewState (TitleNewChildState, build_new_game())
│   │   ├── title_extras_state.py              # TitleExtrasState (Options/Credits/Sound Room/Achievements)
│   │   └── title_save_state.py                # TitleSaveState (in-chapter), TitleWaitState
│   ├── engine/game_menus/
│   │   └── menu_options.py                    # 🔑 Option-классы меню; TitleOption/ModeOption с _has_cyrillic
│   ├── events/
│   │   ├── event_portrait.py                  # 🔑 EventPortrait: левые портреты прижаты к краю при создании (ink-bbox, с учётом mirror)
│   │   └── speak_style.py                     # 🔑 SpeakStyle / SpeakStyleLibrary: встроенные стили + hint/cinematic/narration/narration_top/clear
│   └── ...
├── locale/                                    # gettext-переводы UI движка
│   ├── base.pot                                # Канон (английский)
│   └── <lang>/LC_MESSAGES/messages.{po,mo}     # Сгенерированные переводы
├── default.ltproj/                            # 🔑 Шаблон новых проектов — источник CyrillicFont.ttf для будущих игр
├── testing_proj.ltproj/                       # Тестовый проект
├── _spore-to-warlord.ltproj/                  # Сгенерированные игровые проекты
├── _sporeborn-legacy.ltproj/
├── autosave_spore-to-warlord.ltproj/          # Автосохранение (тоже *.ltproj — шрифт обновляется и в нём)
├── autosave_-.ltproj.bak.20261207-112016/     # Каталог-бэкап — установщик шрифта его НЕ трогает
├── *.ltproj/                                  # Сгенерированные игровые проекты
│   ├── game_data/
│   │   ├── units.json                         # 🔑 portrait_nid + klass (валидируется resolveKlassNid); источник правды для сайта через /game-roster
│   │   ├── classes.json                       # 🔑 Источник правды для resolveKlassNid + icon_nid/icon_index для лиц дженериков
│   │   ├── parties.json                       # 🆕 🔑 Партии (append-party.ts создаёт запись для level.party)
│   │   ├── events.json                        # 🔑 _source (движок исполняет), _source_original, _translations
│   │   ├── levels.json                        # units уровней: дженерики с klass/faction/level/items
│   │   ├── translations.json                  # UI-строки для text_funcs.translate (перевод из ENGINE_UI_STRINGS)
│   │   └── ...
│   └── resources/
│       ├── portraits/                         # Именованные портреты (копии выбранных + orc_portrait и т.п.) + portraits.json (offsets)
│       ├── icons80/                           # 🔑 Листы иконок классов Generic_Portrait_*.png — лица дженериков (кроп 80×72)
│       └── fonts/
│           ├── CyrillicFont.ttf               # 🔑 TTF-фоллбэк для кириллицы (сейчас: Pixelify Sans)
│           ├── CyrillicFont.ttf.bak           # Самый ранний бэкап (79160 B) — никогда не затирается
│           └── CyrillicFont.ttf.bak2          # Предыдущий установленный шрифт
└── ...
```

**Важно:** когда пользователь переназначает портрет юниту в LT Maker **(или через пикер на сайте —
`/portrait-manager/assign`)**, меняется `portrait_nid` в `units.json` — игра и сайт после этого используют новое имя
файла. Сайт дополнительно **гидратирует** `unitData` персонажа по фактическому `portrait_nid`
(см. «🪖 Ростер всех юнитов») и шлёт `?project=<directory>` в URL портрета, чтобы сервер брал PNG именно этого
проекта. 🆕 Но карточка показывает только сгенерированную информацию — не данные портретов.

### Проекты без глав (pre-prologue) — `app/editor/main_editor.py`

С Вариантом B сервер создаёт проект **без единого уровня** до генерации пролога. Редактор теперь это переживает:
| Место | Было | Стало |
|-------|------|-------|
| `__init__` | `if len(DB.levels) == 0: self.level_menu.create_initial_level()` + выбор `DB.levels[0].nid` | Только
`self.auto_open(project_path)`. Фоллбэк удалён: у `MainEditor` **нет** атрибута `level_menu` → `AttributeError` на любом
пустом проекте |
| `_open()` | Безусловный broadcast `selected_level = DB.levels[0].nid` | `if DB.levels:` → broadcast; иначе статус-бар
«no chapters yet», **без** broadcast `selected_level`/`ui_refresh_signal` (подписчики вроде
`region_painter_menu.set_current_level` падают на `None`) |
| `_open()` | Test-экшены всегда активны | `has_levels = len(DB.levels) > 0` → `test_current_act` / `test_load_act` /
`test_full_act` включаются только при наличии глав |
| `new()` | Безусловный `DB.levels[0].nid` | Выбор первого уровня только `if DB.levels:` |
| `test_play_current` / `test_play` / `test_play_load` | Падали на пустом проекте | Guard `if not DB.levels:` →
`QMessageBox.warning("No Chapters", "…Generate the prologue before testing.")` + `return` |
**Принцип:** редактор **не создаёт уровни сам** — нумерация глав принадлежит серверу.

### Разбиение `title_screen.py`

Исходный `title_screen.py` (~1000 строк, все состояния в одном файле) разбит на 8 модулей по ролям.
Обратная совместимость сохранена: `title_screen.py` теперь фасад, реэкспортирующий все классы, поэтому
`state_machine.py` и прочие клиенты (`from app.engine import title_screen; state_machine.TitleExtrasState`) работают
без правок.
| Модуль | Содержит |
|--------|----------|
| `title_screen.py` | Реэкспорты всех State-классов (`__all__`) |
| `title_start_state.py` | TitleStartState — «press START» + логотип |
| `title_main_state.py` | TitleMainState — главное меню (New/Load/Restart/Continue/Extras) |
| `title_mode_state.py` | TitleModeState — выбор сложности/permadeath/growths |
| `title_load_state.py` | TitleLoadState, TitleRestartState, TitleAllSavesState — выбор слотов |
| `title_new_state.py` | TitleNewState, TitleNewChildState, build_new_game() |
| `title_extras_state.py` | TitleExtrasState — Options / Credits / Sound Room / Achievements |
| `title_save_state.py` | TitleSaveState (in-chapter save), TitleWaitState |
При разбиении был обнаружен и исправлен **циклический импорт** `icons → fonts → … → text_renderer → icons`:
`text_renderer.py` теперь импортирует `draw_icon_by_alias` лениво внутри `render_text()` (как уже было сделано в
`tagged_text.py`).

### Разбиение `dialog.py`

Аналогично `title_screen.py`, `dialog.py` разбит на 4 модуля (`dialog_shorthand` / `dialog_box` / `dialog_overlays` /
`dialog_endings`) + фасад с реэкспортами. Подробности и новые поведения (flow-автопагинация, широкие портретные боксы,
прижатие левых портретов, новые speak-стили) — в разделе «💬 Диалоги».
---## 📡 API Endpoints (Backend)

### Games

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/games` | Список всех игр |
| `GET` | `/games/:nid` | Детали игры (+ `creationError`, если создание упало) |
| `GET` | `/game-roster?directory=X.ltproj` | 🆕 Живой ростер проекта: `{ units: UnitData[], classes: ClassInfo[], portraits: Record<nid, PortraitMetadata> }` для расширенных карточек и гидратации |
| `POST` | `/create-game` | Создание игры: `title`, `originalTitle`, `description`, `narrativeOverview`, 🆕 `universe`, `tone`, `targetLanguage`. 🆕 `universe` — явное имя сеттинга («Warhammer 40,000», «Fallout», …); пусто → детерминированный детект по концепту (`resolveUniverse`). Канон фиксируется сервером и пишется в `worldSummary.universe` |
| `POST` | `/resume-game` | Возобновление incomplete игры по `gameNid` (пропуск сохранённых checkpoint'ов). 🆕 Принимает `universe`; если `worldSummary.universe` пуст — дозаливается детерминированно (без LLM) и сразу сохраняется checkpoint'ом |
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
| `GET` | `/portraits/:name?unitNid=X&project=Y.ltproj&v=T` | 🆕 Кроп **только атласа 128×112** → 96×80 с резолвом через units.json **запрошенного проекта** (`project=`); статик отдаётся целиком (в библиотеке это готовый кадр 96×80); поиск PNG: свой проект → библиотека → другие проекты |
| `GET` | `/portraits/_class.png?klass=X&project=Y.ltproj&v=T` | 🆕 Лицо дженерика: иконка класса из icons80, кроп 80×72 по icon_index (как `icons.py::get_portrait`) |
| `POST` | `/appearance-dossier` | 🆕 **v20.3 + канон вселенной + волна 15**: случайный ролл внешности + общий канон расы + 🆕 выражение под характер. `{ gameNid, unitNid, targetLanguage?, force?, reroll?, forceRace?, pickExpression? }` → `{ success, cached, rerolled, seed?, universe?, dossier, dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled, expressionKey?, expressionReason? }`. Нет снапшота → ролл (LLM); `force`/`reroll` → **новый ролл с нуля** (прошлое досье игнорируется, `ROLL SEED` = nonce против per-call кэша, имя расы sticky); снапшот + тот же язык → отдача без LLM + выравнивание `raceTraits` по канону расы + 🆕 нормализация `expression`/`summary` + пересборка **блочного** промпта; снапшот + другой язык → только перевод (`translateDossierFields`), лицо не меняется; `forceRace` → новый канон анатомии расы (**франшизный**) + применение ко **всем** её персонажам в игре (`speciesUpdated`); 🆕 `pickExpression` → LLM выбирает **только expression** под personality/role/backstory (остальные 13 полей байт-в-байт), возвращает `expressionKey`/`expressionReason`. 🆕 Устаревший канон расы (legacy без штампа `universe`/`canonRev`, другая вселенная или старая ревизия) **перегенерируется автоматически** при первом касании и применяется ко всей расе. Вселенная резолвится из `worldSummary.universe` (или детектится по лору) и пробрасывается в канон расы и в ролл; при отсутствии — lazy-бэкфилл в БД |

### 🆕 Канон вселенной (`universe`) в запросах

Вселенная — **отдельная сущность**, а не примесь в тексте мира. Клиент её не «доказывает»: сервер резолвит сам.

```text
resolveUniverse(explicit, ...texts)   // server/ai/universe-canon.ts, без LLM
1. explicit  = body.universe (create/resume) | game.worldSummary.universe (остальные роуты)
2. детект    = detectUniverse(narrativeOverview, worldName, worldDescription, tone)
маркеры: Imperium / Armageddon / Goff / waaagh / promethium / Space Marine → 40k;
Bretonnia / Skaven / Old World → Fantasy; sigmarite / stormcast → AoS; и т.д.
3. неизвестное явное имя уважается как custom-сеттинг; ничего не найдено → null (блока нет)
```

| Куда инжектится | Скоуп блока | Что фиксирует |
|----------------|-------------|---------------|
| `genWorldSummary` | `world` | сеттинг нельзя подменить generic fantasy; первая фраза описания называет вселенную; **engine-talk запрещён** в тексте мира |
| `genInitialGameIdea` | `cast` | виды, фракции, ранги, валюта, вера — франшизные |
| `genChapterIdea` | `chapter` | фракции/ранги/валюта/лут-флавор главы |
| `genRaceDossier` | `species` | биология вида (орк 40k грибный и клыкастый, грот — мелкий рант) |
| `genAppearanceDossier` | `appearance` | материалы, покрой, головное снаряжение, палитра-акценты |

**ENGINE ≠ UNIVERSE:** классы, типы оружия, предметы и статы остаются ванильными FE8 всегда — вселенная
меняет лор, виды, фракции, имена, материалы и арт, но не список классов движка.
**Хранение:** `worldSummary.universe` (JSON-блоб `world_summary`) → **миграции БД нет**. Старые игры получают
вселенную lazy-бэкфиллом при первой генерации главы (`create-next-chapter.ts`) или при любом действии с досье
(`/appearance-dossier`) — без LLM и без реролла.

### 🆕 Волна 15: выражение по характеру + само-лечение канона расы

- **`expression` больше не выпадает кубиком.** При новом ролле LLM выбирает ключ из меню 8 залоченных блоков
  (`BURNING_FURY` / `DEAD_EMPTINESS` / `SORROWFUL_COLD_RESOLVE` / `CONTENTED_SATISFACTION` /
  `FEROCIOUS_BATTLE_GRIN` / `CUNNING_GREEDY_SMIRK` / 🆕 `PROUD_CONTEMPT` / 🆕 `NERVOUS_FEAR`) по
  personality/role/backstory; ролл даёт только fallback. Текст блока по-прежнему не сочиняется моделью.
- **`pickExpression:true`** — точечная операция над готовым снапшотом: один маленький LLM-вызов меняет
  **только** `expression` (+ пересборка промпта), остальные поля не трогаются. Ответ несёт
  `expressionKey` и `expressionReason` (чем этот блок подходит персонажу). С `force`/`reroll` не комбинируется
  (новый ролл и так выбирает выражение под характер).
- **Кэш расы вселенной-осознанный.** Запись несёт `universe` (label канона, `null` = франшиза не определена)
  и `canonRev`; legacy-записи без штампа считаются устаревшими. `getCachedRaceEntry` отдаёт только свежую
  запись; `ensureRaceDossier` перегенерирует устаревшую сам, без ручного `forceRace`.
- **`summary` санитайзер** (`sanitizeDossierSummary`) на освежении/ролле: «glowing/amber eyes» → «dark eyes»,
  предметы вырезаются (`stripPropPhrases`), размерный эпитет снимается при конфликте с биологией вида,
  осиротевшая запятая перед точкой убирается. Идемпотентно, без LLM; `promptHash` не меняется.

### 🆕 Vision-чат прокси: `/v1/vision/chat/completions` (волна 16)

Отдельный эндпоинт на импортированном Flask app (`mantella_deepseek/src/vision_chat.py`, регистрируется в
`main.py` импортом модуля — как `image_gen.py`). Обычный `/v1/chat/completions` картинки **не умеет**
(prompt_builder схлопывает content-парты в текст), поэтому vision живёт отдельно и ничего не ломает в
текстовом чате и генерации изображений.

```text
POST /v1/vision/chat/completions
{ model?, system?, prompt?, images: [dataUrl | {name, dataUrl}], response_format? }
или OpenAI messages с content-партами type=image_url
▼ проверки: auto_mode ON (409 auto_mode_off), browser ready + авторизован (503),
модель-селектор GUI = qwen (409 wrong_model), чат не занят (409 busy),
картинки ≤4 и ≤16 МБ каждая (400)
▼ прикрепление к чату chat.qwen.ai, ПО ОДНОМУ файлу, цепочка стратегий:
1. clipboard-paste (JS)  — ClipboardEvent('paste') c DataTransfer(File)
2. drag-drop (JS)        — DragEvent dragenter/dragover/drop c тем же File
3. clipboard-paste (OS)  — PowerShell WinForms Clipboard::SetImage + Ctrl+V
4. menu-plus-upload      — «+» (div.mode-select-open) → «Загрузить вложение»
5. input[type=file]      — прямой set_input_files (последний шанс)
▼ верификация после КАЖДОГО файла: счётчик вложений (div.vision-item-container /
img.vision-item-image) + имя из alt/title/aria-label + «загрузка ещё идёт»;
хвосты прошлой попытки снимаются кнопкой «Удалить файл» ДО начала;
если файл с таким именем уже прикреплён — повтор не добавляется
▼ отправка промпта штатным manager._send_once + валидация structured output
по схеме клиента (json_schema/json_object) + 1 ретрай с повторным прикреплением
▼ ответ OpenAI-совместимый chat.completion; картинки НЕ логируются никогда
Ошибки: 400 no_images/invalid_image · 409 auto_mode_off/wrong_model/busy ·
429 quota_exhausted · 502 invalid_structured_output · 503 browser_not_ready/
browser_automation_failed (в т.ч. «изображение не прикрепилось»)
GET /v1/vision/chat/completions — probe: { ready, vision_model, auto_mode, max_images,
max_image_mb, attach_strategies, attach_verify, hint }
```

Потребитель: `server/ai/gen-portrait-metadata-from-image.ts` (Fill JSON). Требования: модель **qwen**,
авто-режим включён, браузер авторизован в chat.qwen.ai.

### Portrait Manager

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/portrait-manager/list` | Список всех портретов с флагами `hasImage` / `hasVector` / `inTsSource` / `inCheckpoint` + `addedAt`. Мержит checkpoint + TS-источник + 🆕 runtime-оверлей; 🆕 `staticPortrait` выводится из IHDR файла; 🆕 **планирует бэкапилл** новых полей (`scheduleMetadataBackfill`, один раз на процесс, fire-and-forget через 5 с) |
| `POST` | `/portrait-manager/add` | Добавление: `{ metadata: PortraitMetadata, imageBase64 }` — валидация Zod + 🆕 структурная валидация PNG; 🆕 статик: bake 96×80 + оригинал → `originals/`; атлас 128×112: lossless as-is, отдельный оригинал не создаётся; эмбеддинг, запись в 4 места (assets + vectors + checkpoint + 🆕 runtime-оверлей); 🆕 TS-источник обновляется автоэкспортом (дебаунс ~800 мс, watcher не рестартит сервер thanks to `--watch-exclude`); 🆕 sync PNG+offsets в *.ltproj через `sync-portrait-to-projects` |
| `POST` | `/portrait-manager/update` | 🆕 Редактирование: `{ originalName, metadata, imageBase64?, rename? }` — картинка опциональна; 🆕 `rename:true` + отличающееся `metadata.originalName` = переименование сквозь библиотеку/векторы/все *.ltproj (без флага — 400 с пояснением); 🆕 без картинки статик re-bake из `originals/`, атлас игнорирует/снимает legacy-original; эмбеддинг переиспользуется при неизменном тексте; 🆕 оверлей + sync в проекты при изменении картинки/rename |
| `POST` | `/portrait-manager/delete` | Удаление: `{ originalName }` — 🆕 оверлей `deleted[]` + PNG + original статика из `originals/` (если был) + векторы (data/ + seed-data/) + checkpoint; автоэкспорт TS через дебаунс; копии в *.ltproj **не трогаются** |
| `POST` | `/portrait-manager/auto-frame` | 🆕 Автодетект: `{ imageBase64 }` → `{ blinkingOffset, smilingOffset, 🆕 blinkSource, mouthSource, notes }` для атласов 128×112. 🆕 **Волна 16:** content-driven (точные копии слотов вне main → рот = нижняя копия; глаза = точная копия над ртом ИЛИ резкий глобальный минимум глазного слота в полосе над ртом ИЛИ кожная маска с tie-break вниз; фолбэк — канонические (24,24)/(16,40), НЕ нули); `OffsetSource = exact-copy\|slot-minimum\|band-mask\|canonical`; 🆕 статик → 400 «offsets не нужны» |
| `POST` | `/portrait-manager/fill-json` | 🆕 **Fill JSON (волна 16):** `{ imageBase64, originalName? }` → vision-LLM через прокси `/v1/vision/chat/completions` → ПОЛНЫЙ JSON метаданных. Модель возвращает **все** поля: species (`"human"` для людей — больше не опускается), skinColor (реальный тон), 🆕 facialExpression, + обязательные gender/age/hairColor/eyeColor/vibe/clothing и опциональные extras; offsets модель НЕ угадывает — их считает сервер (auto-frame, фолбэк канон). Ответ: `{ success, metadata, filled[], atlas, staticPortrait, width, height, imageCount, 🆕 blinkingOffset, smilingOffset, offsetsSource: "auto-frame"\|"fallback"\|"static", note (с числами), warnings[] }`. Ничего не сохраняется |
| `POST` | `/portrait-manager/backfill-metadata` | 🆕 **Бэкапилл (волна 16):** ручной прогон доборa `facialExpression`/`skinColor`/`species` для уже созданных портретов (LLM-батчи из существующего описания, chunks 20, temp 0.2) и персонажей игр (детерминированно из `appearanceDossier`); species пусто → `"human"` без LLM; маркер прогресса `data/portrait-checkpoints/portrait-metadata-backfill.json`; ответ `{ success, portraitsUpdated, vectorsRefreshed, gamesUpdated, charactersUpdated, chunks, remaining }` |
| `GET` | `/portrait-manager/image?name=X` | 🆕 Сырой PNG без кропа (`no-store`) — Edit-превью полного атласа |
| `GET` | `/portrait-manager/image?name=X&crop=1` | 🆕 Первый фрейм 96×80 **только для атласа**; статик — целиком (сетка/досье) |
| `POST` | `/portrait-manager/pick-file` | 🆕 Нативный OS-диалог выбора PNG (тёплый PowerShell, старт в папке портретов) → `{ canceled, filePath, fileName, base64 }`; `?probe=1` — готовность без диалога; busy → 409; non-Windows → `{ unsupported:true }` |
| `POST` | `/portrait-manager/assign` | 🆕 Назначение юниту: `{ directory, gameNid, unitNid, portraitName }` → копия PNG в проект + portraits.json (offsets) + units.json (`portrait_nid`) + БД (characters, usedPortraits) |
| `POST` | `/portrait-manager/generate` | 🆕 Генерация картинки портрета: `{ gameNid, unitNid, reroll? }` → промпт строится СЕРВЕРОМ (`buildPortraitPrompt` из снапшота досье + tone, 🆕 **блочный канон v20.3**: opening / LIGHTING / EYES / EXPRESSION / Subject / SKIN TONE / DETAILS / RENDERING, без LLM и без доверия клиентскому промпту) → прокси :5000 `/v1/images/generations` (Qwen в браузере) → сырой PNG → `{ success, imageBase64, width, height }`. 🆕 `REQUEST_SIZE = 1024x768` (**4:3, 1K**; прокси size игнорирует — аспект задан в самом промпте). 🆕 `reroll:true` — сначала новый случайный ролл внешности (имя расы sticky, `raceTraits` из общего канона, **вселенная из игры**), потом картинка по нему; без флага — текущий снапшот + `refreshDossierSnapshot` до хэширования (🆕 также нормализует `expression`/`summary`). Дедуп: повторный POST при running-job → `{ success:true, running:true }` (второй запрос в Qwen не шлётся). Ошибки прокси маппятся в понятные тексты (wrong model / busy / quota / browser not ready) |
| `GET` | `/portrait-manager/generate-result?gameNid&unitNid` | 🆕 Статус и результат генерации: `{ success, status: "idle"\|"running"\|"done"\|"error", imageBase64?, width?, height?, error?, stale? }`. Читает job-кэш (memory), при отсутствии — дисковый кэш `data/generated-portraits/<game>__<unit>.png/.json`. 🆕 `stale:true` + `status:"idle"` — результат есть, но сделан по прежнему `promptHash` (новый ролл внешности, 🆕 смена expression-блока или смена канона промпта). Используется модалкой для восстановления превью/спиннера после закрытия карточки и после рестарта сервера |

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
   Любой другой размер = статичный портрет → отдаётся **целиком, как есть**. В библиотеке статики уже запечены
   сервером в готовый игровой кадр 96×80; legacy-неатласы произвольного размера тоже отдаются целиком.
   Раньше кропали всё, что больше 96×80, — статик резался углом.
4. **Кэш:** 🆕 `ETag` = `"<mtime>-<size>-<pathHash>"` (хэш пути файла, чтобы разные копии одного имени не давали
   одинаковый ETag / ложный 304), `Cache-Control: no-cache, must-revalidate, max-age=0`, 304 при `If-None-Match`.

```text
[get-portrait] 🎯 Snirk → orc_portrait_gba (from _spore-to-warlord.ltproj)
[get-portrait] ✂️  Cropped 128x112 → 96x80 (from 0,0)
[get-portrait] 🖼️  Static portrait 96x80 — served as-is
[get-portrait] ✓ Serving: orc_portrait_gba.png (from _spore-to-warlord.ltproj) (3421 bytes)
[get-portrait] 🛡️  Class icon Soldier: cropped 320x72 → 80x72 (from 0,0)
[get-portrait] ✗ Class icon NOT FOUND: SomeCustomClass
```## 🧠 AI Pipeline: создание игры (Вариант B)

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

---## 💾 Уровни кэша главы и восстановление после ошибок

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
├── 🆕 genAppearanceDossier-<sha256>.json      (14 визуальных полей; промпт собирается поверх кэша)
├── 🆕 genRaceDossier-<sha256>.json            (общая анатомия расы: race + anatomy)
├── 🆕 pickCharacterExpression-<sha256>.json   (точечный выбор выражения: expression + reason)
└── ...
interface LlmCacheContext {
gameNid: string;
chapterNumber: number;
promptKey: string;   // включает линейность главы
}
```

🆕 **Внешность и кэш (волна 13):** в промпт `genAppearanceDossier` подставляется случайный `ROLL SEED`, поэтому
ключ кэша каждый раз новый — **прошлый ролл не может быть воспроизведён из кэша**, каждый реролл реально новый.
Это осознанное исключение из логики «идентичный вызов = кэш»: внешность больше не канон.
🆕 **Выбор выражения (волна 15) кэшируется обычным образом:** `pickCharacterExpression` **не** кладёт nonce в
промпт, поэтому повторный `pickExpression` для того же персонажа с неизменным характером — идентичный вызов
(кэш / in-flight dedup) и вернёт тот же блок. Это осознанно: операция должна быть повторяемой, а не рулеткой.
Канон расы (`genRaceDossier`), наоборот, кэшируется обычным образом и дополнительно защищён дисковым каноном
`data/race-dossiers/<gameNid>.json` + in-flight dedup в `ensureRaceDossier`: 🆕 **один вызов на
(игра, раса, вселенная, ревизия канона)**, пять орков главы = один LLM-вызов на расу.
🆕 **Дисковый канон расы стал вселенной-осознанным:** запись несёт `universe` (label; `null` = франшиза не
определена) и `canonRev`; файл помнит текущую вселенную игры (`noteGameUniverse`). Legacy-запись без штампа или
запись другой вселенной/ревизии **не отдаётся** `getCachedRaceEntry` → `ensureRaceDossier` перегенерирует её сам.
Ключ in-flight dedup включает вселенную, поэтому смена сеттинга не склеивается со старым вызовом.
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
🆕 Если падение случилось **между** роллом внешности и `savePendingChapter`, роллы не сохранены — при повторе
персонажи получат **новые** случайные облики. Это ожидаемо: внешность не канон, а канон расы (общая анатомия)
переживает повтор в дисковом кэше расы.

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
4. 🆕 `attachAppearanceDossiers` — 🎲 случайный ролл внешности новых персонажей (параллельно, нефатально);
   общая анатомия расы берётся/создаётся один раз на (расу, вселенную, ревизию) (`ensureRaceDossier`, in-flight dedup);
   🆕 выражение выбирается под характер каждого персонажа.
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
   🆕 **Исключение — ролл внешности:** `genAppearanceDossier` намеренно кладёт в промпт случайный `ROLL SEED`,
   поэтому его вызовы никогда не считаются идентичными. Несколько запросов этого типа в прокси — **не дубли**,
   а разные персонажи/разные роллы. Канон расы (`genRaceDossier`) при этом дедупится нормально.
   🆕 `pickCharacterExpression` тоже дедупится нормально (без nonce): повторный Re-pick expression для того же
   персонажа — идентичный вызов, а не новый запрос в прокси.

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
---## 🗄️ База данных (SQLite)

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
"worldSummary": { "worldName": "...", "description": "...", "universe": "Warhammer 40,000", "worldName_translated": "...", "description_translated": "..." },
"initialGameIdea": { "backstory": "...", "backstory_translated": "...", "characterIdeas": [], "plotDirections": [], "plotDirections_translated": [], "additionalNotes": "..." },
"previousChapterMusic": [["memories-of-green", "..."]],
"createdAt": "2026-12-07T10:00:00Z"
}
```

**`narrativeOverview`:** полный концепт от пользователя; источник правды для `genWorldSummary` и `genInitialGameIdea`;
🆕 передаётся как **постоянный blueprint кампании** в `genChapterIdea` — разбивается на нумерованные этапы и
используется для автоматической нарезки глав. Показывается на `GameDetailPage` в блоке «Story Overview»;
TEXT-колонка `narrative_overview`.
🆕 **`worldSummary.universe` — канон сеттинга/франшизы** («Warhammer 40,000», «Fallout», «Middle-earth (Tolkien)»…).
Отдельная сущность, а не примесь в тексте: задаётся при создании игры (`body.universe`) либо выводится
детерминированно (`resolveUniverse` / `detectUniverse` по концепту, миру и тону) и **перезаписывается сервером**
поверх ответа LLM. Хранится внутри JSON-блоба `world_summary` → **новой колонки и миграции БД НЕТ**,
`db/games.ts` не менялся. Поле автоматически доезжает до всех генераторов, получающих `worldSummary` целиком
(`genInitialGameIdea`, `genChapterIdea`); строковые консьюмеры (`genRaceDossier`, `genAppearanceDossier`) получают
его отдельным параметром либо резолвят детектом.
🆕 **Lazy-бэкфилл старых игр:** `create-next-chapter.ts` и `/appearance-dossier` дозаливают пустой
`worldSummary.universe` при первом касании (`insertGame`, без LLM и без реролла лица). Чип вселенной появляется
в World & Lore. 🆕 **Волна 15:** устаревший канон расы (legacy без штампа `universe`/`canonRev`, другая вселенная
или старая ревизия) перегенерируется **автоматически** при первом касании `/appearance-dossier` и применяется
ко всей расе — ручной `forceRace` больше не обязателен.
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
  🆕 Каждый персонаж также несёт: `characterIdea_translated` (+ `_lang`), `appearanceDossier` (+ `_translated`, `_lang`),
  `introducedInChapter` (глава первого появления; пишется `mergeCharacters`).
  🆕 **Канон персонажа — только `characterIdea`.** `appearanceDossier` — **снапшот последнего случайного
  ролла внешности**, а не канон: он нужен для отображения и стабильного `promptHash`, но при `force`/`reroll`
  полностью отбрасывается (в промпт не подаётся). Исключения — `race` (sticky: лор → прошлый снапшот → LLM один раз)
  и `raceTraits` (дословная копия общего канона расы, одинаковая у всех её персонажей).
  🆕 **`appearanceDossier.portraitPrompt` НЕ является источником правды**: он пересобирается детерминированно
  (`normalizeGameDossiers`) при каждом чтении игры, поэтому старые сохранённые значения никогда
  не попадают ни в UI, ни в генерацию изображений. Формат — 🆕 **блочный канон v20.3** (opening / LIGHTING /
  EYES / EXPRESSION / Subject / SKIN TONE / DETAILS / RENDERING, блоки через пустую строку).
  🆕 **Поля досье** (см. «🪖 Ростер всех юнитов»): кламп применяется при ролле, старые досье на чтении не режутся;
  `expression` хранит **имя блока библиотеки + короткий read** (🆕 блок выбирается LLM под характер, ролл/hash —
  fallback; read видовой — безклыкий вид не читает «tusks»), `eyes` — **только посадку**, `accessories` —
  **только головной убор**, `palette` — **6–8** именованных muted-тонов, `raceTraits` — ≤240 симв.
  🆕 **`summary` санитайзер** (`sanitizeDossierSummary`, волна 15): на освежении/ролле приводит legacy-строки к
  канону v20.3 — «glowing/amber eyes» → «dark eyes», предметы вырезаются, размерный эпитет снимается при конфликте
  с биологией вида, осиротевшая запятая перед точкой убирается. Идемпотентно, без LLM; `promptHash` не меняется.
  🆕 Seed ролла в БД **не хранится** — только в логе и в ответе API (`seed`).
  **`/portrait-manager/assign` обновляет БД сам** (portrait_nid + portraitMetadata + usedPortraits).
  🆕 **Rename и БД:** `usedPortraits`/`characters[].portraitMetadata` освежаются ближайшим assign
  (в selection-режиме менеджер делает его сам сразу после rename); отображение на сайте корректно сразу,
  потому что карточки гидратируются из живого `units.json`.
  🆕 **Бэкапилл новых полей и БД (волна 16):** `backfill-portrait-metadata.ts` читает `getAllGames()` и для персонажей
  с `appearanceDossier` детерминированно добирает `portraitMetadata.species` (← `dossier.race` || `"human"`),
  `facialExpression` (← read из `dossier.expression`, часть после «—») и `skinColor` (← первый тон `dossier.skin`);
  `insertGame` вызывается только при реальных изменениях. Библиотечные записи бэкапиллятся через оверлей +
  checkpoint (см. «🎨 Портреты: конвейеры» → «Конвейер 5»).
- `deadCharacters` сервер исторически пишет как `{name, role}`; клиент резолвит tolerant
  (`characterNid || name || firstName`).

---

## 📊 Ключевые типы (TypeScript)

```typescript
// server/ai/types/world-summary.ts
interface WorldSummary {
worldName: string;
description: string;
universe?: string;                  // 🆕 КАНОН сеттинга («Warhammer 40,000»); сервер фиксирует детерминированно
worldName_translated?: string;      // display-only
description_translated?: string;    // display-only
}
// 🆕 server/ai/universe-canon.ts — канон франшизы (чистый модуль: без IO, без LLM, без импортов проекта)
type UniverseKey =
| "warhammer40k" | "warhammerFantasy" | "ageOfSigmar" | "fireEmblem" | "fallout"
| "starWars" | "starTrek" | "tolkien" | "cyberpunk" | "dnd" | "warcraft" | "souls"
| "massEffect" | "halo" | "custom" | "generic";
type CanonScope = "world" | "cast" | "species" | "appearance" | "chapter";
interface UniverseCanon {
key: UniverseKey;
label: string;                      // каноническое имя → лежит в worldSummary.universe
test: RegExp;                       // маркеры детекта (Imperium/Armageddon/Goff/waaagh/promethium…)
species: string;                    // биология видов (для genRaceDossier)
cast: string;                       // фракции, ранги, валюта, вера
gear: string;                       // материалы, снаряга, фактуры
palette: string;                    // палитра-подсказка (muted CRT)
forbidden: string;                  // жёсткие «нельзя»
}
detectUniverse(...texts: (string|undefined)[]): UniverseCanon | null
resolveUniverse(explicit?: string, ...texts: (string|undefined)[]): UniverseCanon | null
universeCanonBlock(canon: UniverseCanon|null|undefined, scope: CanonScope): string  // "" если не определена
universeLabel(canon?: UniverseCanon|null): string                                   // "—" если нет
// ENGINE_NOTE в каждом блоке: классы/типы оружия/предметы/статы остаются ванильными FE8 —
// вселенная меняет лор, виды, фракции, имена, материалы и арт, но не список классов движка.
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
// server/ai/types/character-idea.ts (zod)
interface CharacterIdea {
firstName: string; fullName: string;
gender: "male" | "female";
personality: string; affinity: Affinity; classDirection: string;
age: "child" | "young adult" | "mature adult" | "elderly";
backstory: string; firstSeenAs: FirstSeenAs;
role?: string;                      // 🆕 нарративная роль (не класс и не firstSeenAs); была только на клиенте
physicalDescription: string; inGameDescription: string; deathQuote: string;
}
// ⚠️ describe схемы больше НЕ говорит «Must be human» — вид задаётся каноном вселенной и лором.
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
worldSummary, chapterNumber, tone,   // 🆕 вселенная берётся из worldSummary.universe (scope=chapter)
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
worldSummary; tone; chapterNumber;
initialGameIdea?: InitialGameIdea;      // 🆕 ОПЦИОНАЛЬНО: incomplete-игра живёт без начальной идеи
usedPortraitsSoFar?; existingCharacters?; existingChapters?;
allDeadCharacters?; newlyDeadThisChapter?;
choiceQuestion?; playerChoice?;
onProgress?; previousChapterMusic?;
chapterPrompt?;
nonlinear?: boolean;
approvedIdea?: ChapterIdea;             // 🆕 утверждённый драфт (явный обход store)
}
// 🆕 gen-chapter.ts: при отсутствии initialGameIdea используется пустая база
// { backstory: "", characterIdeas: [], plotDirections: [] } — каст целиком из ChapterIdea.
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
// 🆕 волна 16: что делает лицо (брови/рот/read, 2-6 слов). Заполняют vision Fill JSON
// и бэкапилл (из описания портрета / из appearanceDossier). В эмбеддинг-текст строка
// `Facial Expression:` дописывается ТОЛЬКО при наличии поля → старые векторы валидны.
facialExpression?: string;
blinkingOffset: [number, number]; smilingOffset: [number, number];
staticPortrait?: boolean;              // 🆕 выводится сервером из размера PNG (≠128×112)
}
// 🆕 Семантика species/skinColor после волны 16: vision Fill JSON и бэкапилл пишут species
// ВСЕГДА ("human" для людей — синонимы нормализуются серверным canonical-species.ts);
// skinColor = реальный видимый тон (человеческие тона больше не вырезаются). Legacy-записи
// могут не иметь этих полей — читатели трактуют отсутствие species как "human".
// 🆕 При Save & assign сгенерированного портрета: eyeColor = "dark" (глаза залочены),
// headgear = dossier.accessories (только головной убор), аксессуары в поле accessories не пишутся.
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
// 🆕 server/ai/types/appearance-dossier.ts (v20.3 + волна 15)
// LLM-схема = 14 визуальных полей (без portraitPrompt); полный тип добавляет промпт.
// Досье = СНАПШОТ последнего случайного ролла; race — sticky, raceTraits — общий канон расы.
// 🆕 expression выбирается LLM под характер (ролл/hash — fallback); read видовой.
interface AppearanceDossier {
summary: string;
race?: string;                      // имя вида: лор → прошлый снапшот → LLM один раз
raceTraits?: string;                // ДОСЛОВНАЯ копия RaceDossier.anatomy (общая для всей расы, ≤240 симв.)
face: string;
expression?: string;                // 🆕 "ИМЯ БЛОКА — read"; блок выбран под характер (8 блоков библиотеки)
build: string; skin: string; hair: string;
eyes: string;                       // 🆕 ТОЛЬКО посадка (setting): глаза залочены — тёмный круг без бликов
clothing: string;
accessories: string;                // 🆕 ТОЛЬКО головной убор / украшение на голове и ушах
distinctiveFeatures: string;        // 🆕 метки на ПРАВОЙ скуле/виске, вне глаз, широкими кластерами
palette: string;                    // 🆕 6–8 записей "#RRGGBB name" (muted CRT); всего 14 цветов в кадре
vibe: string;
portraitPrompt: string;             // 🆕 детерминированный БЛОЧНЫЙ EN-канон v20.3
}
// 🆕 server/ai/portrait-expression-library.ts — библиотека EXPRESSION-блоков v20.3 + волна 15
type ExpressionKey =
| "BURNING_FURY" | "DEAD_EMPTINESS" | "SORROWFUL_COLD_RESOLVE"
| "CONTENTED_SATISFACTION" | "FEROCIOUS_BATTLE_GRIN" | "CUNNING_GREEDY_SMIRK"
| "PROUD_CONTEMPT" | "NERVOUS_FEAR";                    // 🆕 +2 архетипа (надменные / трусливые)
type RaceFamily = "human" | "ork" | "goblinoid" | "undead" | "daemon" | "construct" | "beast" | "other";
interface ExpressionBlock {
key: ExpressionKey;
name: string;                       // попадает в "EXPRESSION — NAME:"
short: string;                      // ≤12 слов для поля досье и карточки
shortNoTusks?: string;              // 🆕 видовой read для безклыких видов (человек не «с бивнями»)
block: string;                      // brows + mouth + jaw + narrative + STRICTLY FORBIDDEN (форму носа НЕ диктует)
gaze: string;                       // финальная gaze-фраза блока EYES (форму глаз НЕ меняет)
mood: string; moodSource: string;   // настроение для LIGHTING (всегда из выражения/цвета)
showsTeeth: boolean;
mouthOpen: boolean;                 // 🆕 формулировка клыков зависит от того, открыт рот
bestFor: string;                    // 🆕 подсказка модели: каким персонажам блок подходит
}
resolveExpressionKey(raw, race, seed?, fallbackKey?): ExpressionKey   // fallback из взвешенного видового пула
renderExpressionBlock(key, family, gender?, hasTusks?): string        // клыки ПЕРЕД списком запретов
expressionFieldFor(key, hasTusks?): string;                           // 🆕 видовой read
expressionPoolFor(family): ExpressionKey[];                           // 🆕 все 8 блоков доступны всем расам
preferredExpressionPoolFor(family): ExpressionKey[];                  // 🆕 взвешенный fallback-пул
expressionMenu(): string;                                             // 🆕 меню выбора для промпта
raceFamilyOf(race?): RaceFamily;    isMonsterFamily(family): boolean
hasPermanentTusks(family, ...texts): boolean                    // 🆕 гоблиноид НЕ наследует бивни; понимает «no tusks»
alignBuildToSpecies(build, family): string                      // грот не получает шею быка
skinExclusionsFor / skinFallbackFor / speciesUndertoneFor / eyeSettingFallbackFor (family): string
// 🆕 server/ai/types/race-dossier.ts — общий канон расы (только анатомия) + штамп вселенной
const RACE_CANON_REV = 2;             // 🆕 ревизия правил/промпта; ниже = запись устарела
interface RaceDossier {
race: string;                       // каноническое имя вида, 1-3 слова
anatomy: string;                    // одна строка ≤~30 слов / 240 симв.: череп/челюсть/бровь/уши/нос/зубы/шея/плечи + шкура вида
}
interface RaceDossierEntry {
race: string; key: string;          // key = raceKeyOf(race): 'Ork (Warboss)' → 'ork', 'Gretchin' → 'grot'
dossier: RaceDossier;
translated?: Partial<RaceDossier>;
lang?: string;
updatedAt: number;
universe?: string | null;           // 🆕 штамп вселенной (label; null = франшиза не определена; undefined = legacy)
canonRev?: number;                  // 🆕 RACE_CANON_REV на момент записи
}
// 🆕 server/ai/race-dossier-store.ts — вселенной-осознанный кэш
raceKeyOf(race?): string                                   // + алиасы gretchin/gretchen → grot, ork-boy/ork-nob → ork
getCachedRaceEntry(gameNid?, race?, universe?): RaceDossierEntry | undefined   // только свежая запись
getStoredRaceEntry(gameNid?, race?): RaceDossierEntry | undefined              // 🆕 сырая запись (фоллбэк)
getCachedRaceDossier(gameNid?, race?, universe?): RaceDossier | undefined
noteGameUniverse(gameNid, universe: string|null): void     // 🆕 фиксирует вселенную игры в файле кэша
putRaceEntry(gameNid, race, entry): void                   // атомарная запись (tmp+rename)
// 🆕 server/ai/build-portrait-prompt.ts — публичные константы и API (v20.3)
PORTRAIT_PROMPT_MAX_CHARS = 6400;                 // блочный канон длиннее однострочного (3200)
GENERATION_KEY_HEX = "#80A080";                   // точный COLORKEY движка
PORTRAIT_ART_W = 96;  PORTRAIT_ART_H = 80;        // игровой кадр библиотеки (bake)
PORTRAIT_GEN_W = 1024; PORTRAIT_GEN_H = 768;      // 🆕 канвас генерации 4:3 1K
interface PortraitPromptContext {
tone?; worldName?; worldDescription?; maxChars?;
age?; gender?;                      // 🆕 из characterIdea — строка Subject и адаптация блока
race?;                              // явное имя вида (иначе dossier.race)
role?; klass?; gameNid?; raceDossier?;   // @deprecated: принимаются и игнорируются
}
buildPortraitPrompt(dossier, ctx?): string        // блоки через "\n\n"; фикс-блоки не режутся
promptContextForCharacter(character?, game?): PortraitPromptContext
sanitizeEyeSetting(raw): string                   // 🆕 только посадка глаз
stripPropPhrases(raw): string                     // 🆕 вырезает упоминания предметов (бюст-онли)
normalizeAppearanceDossier(dossier, tone?, worldName?, worldDescription?, opts?): AppearanceDossier
normalizeGameDossiers<T>(game: T): T              // на границе чтения БД, чисто и синхронно
// 🆕 server/ai/gen-appearance-dossier.ts — публичный API
genAppearanceDossier({
characterIdea, unitDesc?, worldName?, worldDescription?, tone?, targetLanguage?, gameNid?,
knownRace?,                         // имя расы из прошлого снапшота (sticky)
universe?,                          // 🆕 канон вселенной (иначе детект по миру/описанию/тону)
}): Promise<{ dossier; dossierTranslated?; lang?; seed? }>
refreshDossierSnapshot({ dossier, characterIdea?, unitDesc?, gameNid?, worldName?, worldDescription?, tone?, targetLanguage?, universe? })
: Promise<{ dossier; changed; translatedPatch? }>   // без LLM; 🆕 нормализует expression/summary, universe-фильтр кэша
translateDossierFields(dossier, lang?): Promise<Partial<AppearanceDossier> | undefined>
rollAppearance(race?, universeKey?): { seed; directives; expressionKey }   // 🆕 expressionKey = fallback
collectAppearanceConstraints(characterIdea?, unitDesc?): string[]    // только явные факты внешности
speciesTraitsFromCanon(canon?): string                               // кламп anatomy под raceTraits (≤240)
sanitizeDossierSummary(raw, race?, raceTraits?): string              // 🆕 legacy-summary → канон v20.3 (без LLM)
pickExpressionForCharacter({ characterIdea, unitDesc?, race?, raceTraits?, face?, current?, universe? })
: Promise<{ key; field; reason }>                                    // 🆕 LLM выбирает только выражение
repickExpression({ dossier, characterIdea, unitDesc?, worldName?, worldDescription?, tone?, targetLanguage?, universe? })
: Promise<{ dossier; changed; key; reason; translatedPatch? }>       // 🆕 меняет ТОЛЬКО expression
attachAppearanceDossiers(characters, ctx /* + universe? */): Promise<number>
// 🆕 server/ai/gen-race-dossier.ts
genRaceDossier({ race, worldName?, worldDescription?, tone?, universe? }): Promise<RaceDossier>
ensureRaceDossier({ gameNid, race, worldName?, worldDescription?, tone?, targetLanguage?, force?, universe? })
: Promise<RaceDossierEntry | null>   // 🆕 кэш свежий только при совпадении universe+canonRev; устаревший перегенерируется сам
// 🆕 server/portrait-processing/canonical-species.ts (волна 16) — канонический ключ вида
canonicalSpecies(raw?): string       // trim+lowercase, скобки-подвиды и хвосты после ","/";" отброшены,
// таблица алиасов (ork/orcs/ork-boy→"orc", gretchin→"grot", human-синонимы→"human"), пусто→"human"
isHumanSpecies(raw?): boolean
// client/src/routes/portrait-manager/helpers.ts (волна 16) — зеркало для фильтра
speciesKey(raw?): string             // тот же канонический ключ на клиенте
speciesLabel(key): string            // "human" → "human (incl. unspecified)"
// Character (финальный)
interface Character {
characterIdea: CharacterIdea;
unitData: UnitData;
portraitMetadata: PortraitMetadata;
introducedInChapter?: number;       // 🆕 есть и на сервере (пишет mergeCharacters), не только на клиенте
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
worldSummary?: WorldSummary;        // 🆕 включая universe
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
// client: 🆕 AppearanceDossier зеркалит серверный v20.3 (race/raceTraits/expression опциональны —
// у старых досье их нет); интерфейс RaceDossier с клиента УДАЛЁН.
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
imageMtimeMs?: number | null;
}
interface PortraitSelectionTarget {
unitNid: string; unitName: string; gameNid: string; directory: string;
currentPortraitNid?: string;
onAssigned: (portraitNid: string) => void;
onCancel?: () => void;
}
// 🆕 волна 16: источники offsets
type OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical";
type FillJsonOffsetsSource = "auto-frame" | "fallback" | "static";
interface AutoFrameResponse {
success: boolean;
blinkingOffset?: [number, number]; smilingOffset?: [number, number];
staticPortrait?: boolean;
blinkSource?: OffsetSource; mouthSource?: OffsetSource; notes?: string[];   // 🆕
error?: string;
}
interface FillJsonResponse {
success: boolean;
metadata?: PortraitMeta;            // ПОЛНАЯ мета (все поля + offsets + staticPortrait)
filled?: string[]; atlas?: boolean; staticPortrait?: boolean;
width?: number; height?: number; imageCount?: number;
blinkingOffset?: [number, number]; smilingOffset?: [number, number];  // 🆕 дубль на верхнем уровне
offsetsSource?: FillJsonOffsetsSource;                                 // 🆕 откуда числа
note?: string; warnings?: string[]; error?: string;
}
interface DossierEditorApi {
form: FormState; set: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
jsonText: string; setJsonText: (v: string) => void; applyJson: () => void;
previewUrl: string | null; dims: ImageDims | null; setDims: (d: ImageDims | null) => void;
loadingImage: boolean;
picking: boolean;
hasImageBase64: boolean;
autoFraming: boolean; autoFrame: () => void;
fillJson: () => void; fillingJson: boolean;          // 🆕 волна 16
jsonFillToken: number; jsonFillNote: string | null;  // 🆕 волна 16 (плашка + авто-переключение на JSON-таб)
submit: () => void; submitting: boolean; cancel: () => void;
pickImage: () => void; onFile: (file: File) => void; onPreviewError: () => void;
}
// client: FormState (волна 16: + facialExpression)
interface FormState {
originalName: string; gender: "male" | "female"; age: PortraitMeta["age"];
species: string; skinColor: string; hairColor: string; eyeColor: string;
facialExpression: string;                     // 🆕
vibe: string; clothing: string; distinctiveFeatures: string;
headgear: string; facialHair: string; accessories: string;
blinkX: string; blinkY: string; smileX: string; smileY: string;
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
```## 🎮 Incomplete Games System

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
- 🆕 **Внешность — случайный ролл, а не канон**: кнопка **Re-roll look** в карточке перерождает лицо/волосы/одежду/
  палитру; характер и лор не меняются. Раса **sticky** (лор → прошлый снапшот), а видовая анатомия (`raceTraits`)
  **одинакова у всех персонажей одной расы** — дословная копия общего канона `data/race-dossiers/<gameNid>.json`.
- 🆕 **Выражение — под характер, а не кубик** (волна 15): кнопка **Re-pick expression** (иконка `Smile`) шлёт
  `POST /appearance-dossier { pickExpression:true }` — LLM выбирает один из 8 залоченных блоков по
  personality/role/backstory и возвращает `expressionReason`; меняются **только** `expression` и `portraitPrompt`,
  остальные 13 полей байт-в-байт. Превью при этом штатно становится `stale`.
- 🆕 Открытие карточки **не шлёт запросов** на досье (ленивая дозаливка расы удалена): раса и промпт освежаются
  на сервере при чтении БД и при нажатии кнопок.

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
| 🆕 `deno task portraits:backfill-metadata` | 🆕 **Волна 16:** ручной прогон бэкапилла новых полей метаданных
(`facialExpression` / `skinColor` / `species`) для уже созданных портретов библиотеки и персонажей игр;
маркер прогресса не даёт перемалывать заполненное |
| `deno run --allow-all portrait-processing/optimize-portrait-png.ts [name] [--no-key] [--no-bake]` | 🆕 Подготовка всей
библиотеки или одного портрета: статики запекаются в 96×80 из `originals/` (если есть) или текущего файла; атласы
128×112 проходят lossless as-is, legacy-оригиналы атласов снимаются; `--no-key` — без правки фона; `--no-bake` — без
bake статиков |
| `deno run --allow-all portrait-processing/repair-portrait-refs.ts [--dry-run] [project.ltproj]` | 🆕 Починка ссылок:
PNG+manifest в проектах, валидность PNG по содержимому, регистрация PNG-сирот; не зависит от читаемости units.json |
| 🆕 `deno run --allow-all portrait-processing/auto-frame-portrait.ts [path.png]` | 🆕 Волна 16: прогон content-driven
детекта offsets на конкретном атласе с печатью `{ blinkingOffset, smilingOffset, blinkSource, mouthSource, notes }` |
| 🆕
`deno check ai/universe-canon.ts ai/portrait-expression-library.ts ai/types/appearance-dossier.ts ai/types/race-dossier.ts ai/race-dossier-store.ts ai/build-portrait-prompt.ts ai/gen-appearance-dossier.ts ai/gen-race-dossier.ts routes/appearance-dossier.ts routes/portrait-manager-generate.ts routes/portrait-manager-fill-json.ts portrait-processing/backfill-portrait-metadata.ts portrait-processing/canonical-species.ts portrait-processing/auto-frame-portrait.ts` |
Проверка типов конвейера внешности, выражений, канона вселенной и 🆕 vision/backfill/автодетекта после правок (🆕
запускать **из `server/`**) |
🆕 **Миграция старых досье** — не deno-task, а вызовы поверх HTTP API. С волны 15 канон расы **лечится сам**
(устаревший/legacy перегенерируется при первом касании `/appearance-dossier`), поэтому обязательны только два шага:
A: любой `POST /appearance-dossier` со снапшотом (освежение расы/анатомии/expression/summary) →
B: `POST /appearance-dossier { pickExpression:true }` на каждого персонажа (выражение под характер) →
C: проверка `distinctTraits=1` и «имя блока в досье == EXPRESSION — NAME: в промпте».
`forceRace:true` остаётся для **принудительной** перегенерации канона расы.
Полный PowerShell-скрипт и разобранный пример — в «🪖 Ростер всех юнитов» → «Миграция старых досье».

### Терминал 2 — Frontend (Vite)

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npm run dev
# HMR + http://localhost:5173
```

### Терминал 3 — Mantella Proxy (LLM + Embeddings + 🆕 Images + 🆕 Vision)

```powershell
cd P:\Users\Alexey\Desktop\mantella_deepseek
python main.py
# Flask на http://127.0.0.1:5000 (chat/completions + embeddings + 🆕 images/generations + 🆕 vision/chat/completions)
# 🆕 Генерация изображений: модель-селектор = qwen, авто-режим включён,
#    браузер подключён и авторизован в chat.qwen.ai (src/image_gen.py)
# 🆕 Vision-чат (src/vision_chat.py, импорт регистрирует маршрут в main.py):
#    модель-селектор = qwen, авто-режим включён, браузер авторизован в chat.qwen.ai;
#    картинки прикрепляются к чату цепочкой стратегий (paste JS → drop JS → буфер Windows+Ctrl+V
#    → меню «+» → input[type=file]) с верификацией по DOM после каждого файла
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
`approved-draft`, `reconcile`, `battle-beats`, `cast-allegiance`, `concept-coverage`,
🆕 `appearance-dossier`, 🆕 `race-dossier`, 🆕 `portrait-generate`, 🆕 `universe`,
🆕 `fill-json`, 🆕 `backfill`, 🆕 `vision`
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
- `[translateStrings] Deduplicated: N -> M unique strings`
- `[translateStrings] Split into K chunk(s) (budget 8000 chars / 120 strings per chunk)`
- `[classes] Loaded N class nids from <project>`
- `[get-portrait] 🛡️ Class icon <klass>: cropped … → 80x72`
- `[get-portrait] ✗ Class icon NOT FOUND: <klass>`
- 🆕 `[get-portrait] ✓ Serving: <name>.png (from <project>) (N bytes)` — видно, какой проект отдал файл
- 🆕 `[get-portrait] 🖼️ Static portrait WxH — served as-is`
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
  **🆕 Канон вселенной (волна 14):**
- `Universe canon resolved for game creation { gameNid, universe, explicit }` — при `POST /create-game`
- `Universe canon backfilled for game { gameNid, universe }` — lazy-бэкфилл в `create-next-chapter.ts`
- `Universe canon backfilled for game { gameNid, universe }` — lazy-бэкфилл в `/appearance-dossier`
- `Game Created (Incomplete — awaiting prologue) { gameNid, duration, universe }`
  **🆕 Выражение под характер + само-лечение канона расы (волна 15):**
- `[appearance-dossier] expression re-picked for <name>: <KEY> — <reason>` — точечный выбор выражения
  (`pickExpression:true`); `reason` — чем этот блок подходит персонажу
-

`[appearance-dossier] species canon "<Race>" refreshed (stale/legacy cache) → applied to N character(s) of <gameNid> (universe=<label>)` —
канон расы был устаревшим/legacy и перегенерировался **сам**, без ручного `forceRace`

-

`[race-dossier] Shared species anatomy "<Race>" ready for <gameNid> (universe=<label>, rev=2, replaced stale/legacy canon)` —
хвост `replaced stale/legacy canon` появляется только когда старая запись была заменена

- в логе ролла: `expression=<KEY>(character-fit)` — блок выбрала модель под характер;
  `expression=<KEY>(fallback)` — сработал fallback из ролла
- в итоговом логе роута: `expression=<NAME> [picked]` — это был точечный `pickExpression`
  **🆕 Внешность: блочный промпт v20.3 + канон вселенной (волна 14):**
-

`[appearance-dossier] rolled a new look for <name> (seed=<hex8>, race=<Race>, universe=<label>, expression=<KEY>, species canon=shared|own, lore constraints=N, game=<gameNid>)`
— новый ролл; `seed` = nonce ролла (в БД не хранится), `universe` = канон франшизы, `expression` = ключ блока
библиотеки, `lore constraints` — сколько явных указаний внешности взято из лора

- `[appearance-dossier] <unit>: rerolled|snapshot|rolled (lang=…, race=…, universe=…, seed=…)` — итог
  `POST /appearance-dossier`
-

`[appearance-dossier] species canon "<Race>" regenerated → applied to N character(s) of <gameNid> (universe=<label>)` —
bulk `forceRace`

- `[appearance-dossier] Attached N/M random-look dossier(s) during chapter generation (universe=<label>)` — этап главы
- `[appearance-dossier] Appearance dossier translation failed — keeping English` / `… keeping previous display copy`
- `[race-dossier] Shared species anatomy "<Race>" ready for <gameNid> (universe=<label>)` — первый (и единственный)
  LLM-вызов на расу
- `[race-dossier] Race anatomy generation failed — continuing without shared canon` /
  `Race anatomy translation failed — keeping English`
- `[race-dossier] cache write failed for <game>/<key>: …` — кэш не записался (нефатально)
- `[portrait-generate] <unit>: rerolled look (seed=…, universe=<label>) before image generation` — `reroll:true`
- `[portrait-generate] dossier refresh unavailable for <unit>: …` — освежение снапшота не удалось (нефатально)
- `[portrait-generate] <unit>: WxH (aspect …, want 1.333), N KB, prompt N chars (cached)` — генерация через прокси
  завершилась и закэширована; `prompt N chars` — длина **блочного** промпта (лимит 6400)
  ⚠️ Несколько вызовов `genAppearanceDossier` в прокси — **не дубли**: у каждого свой `ROLL SEED`, поэтому
  per-call кэш и in-flight dedup их намеренно не склеивают. `genRaceDossier`, наоборот, дедупится: один вызов на расу.
  🆕 `pickCharacterExpression` тоже дедупится нормально (без nonce) — повторный Re-pick expression для того же
  персонажа не шлёт второй запрос в прокси.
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
- 🆕 `[portrait-optimize] <name>: dropped redundant original (atlas is lossless as-is)` — legacy-оригинал атласа снят
- `[portraits] static '<nid>' WxH -> frame w×h (smooth fit, bg keyed rgb(...), mini alpha-cut)` — движок собрал атлас
- `[portraits] static '<nid>' WxH -> FALLBACK atlas (nearest)` — аварийный путь (любые ошибки основного)
- `[portraits] static normalize failed for '<nid>': …` / `static fallback failed for '<nid>': …`
- `[icons] recovered portrait '<nid>' from PNG (missing catalog entry)` — prefab восстановлен на ходу
- `[icons] portraits dir recovered via <catalog>: <path>` — путь выведен из соседнего каталога (пустой каталог
  портретов)
- `[icons] chibi fallback failed for '<nid>': …`
- `[portrait-rename] "<old>" → "<new>" (N vector(s), M project(s))` + построчно по проектам
- `[portrait-optimize] <name>: WxH <format>, A KB → B KB, bg keyed N px (refreshed in M project(s))`
-

`[portrait-optimize] done: N processed (K baked to 96×80, T bottom-trimmed, R from originals, S strict-keying fallback(s), W watermark px removed), M already optimal, F unreadable, X MB saved`

- `[portrait-repair] <project> (N unit reference(s))` + `+ PNG restored: …` / `~ broken PNG replaced: …` /
  `+ portraits.json entry added: …` / `• orphan PNG registered: …` / `✗ NO VALID SOURCE PNG: …` / `i <note>`
  **🆕 Fill JSON / автодетект offsets / бэкапилл (волна 16):**
- `[portrait-fill-json] atlas|static WxH, N image(s), prompt N chars, M field(s) in N ms (attempt K)` — итог vision-
  вызова и нормализации; `attempt 2` = сработал коррекционный ретрай
- `[portrait-fill-json] attempt N failed validation: …` — схема не прошла, причина уйдёт в ретрай
- `[portrait-fill-json] atlas WxH: N field(s), blink=(x,y) smile=(x,y) (source=auto-frame|fallback)` — offsets и их
  источник в ответе
- `[portrait-fill-json] auto-frame failed: …` — детект упал, роут ставит канонические (24,24)/(16,40) + warning
- `[portrait-manager] auto-frame: blink=(x,y) smile=(x,y) sources=<blink>/<mouth>` — ручной Auto-detect offsets
-
`[portrait-backfill] done: N portrait(s) updated, M vector(s) refreshed, K game(s) / L character(s) backfilled from dossiers` —
итог прогона
- `[portrait-backfill] auto-run: N portrait(s), M character(s) filled` — фоновый автозапуск после первого
  `GET /portrait-manager/list`
- `[portrait-backfill] chunk K LLM failed — deterministic part only: …` — батч упал, species="human" всё равно
  проставлен
- `[portrait-backfill] vector refresh failed for "<name>": …` / `marker write failed: …` — нефатальные сбои записей
  **🆕 Прокси генерации изображений (консоль mantella_deepseek):**
- `image_gen: картинка готова за Nс, скачиваю оригинал` / `image_gen: скачано N байт`
- `image_gen: транзиентная ошибка evaluate (навигация?): …` — Qwen перезагрузил страницу, опрос переживает
- `POST /v1/images/generations` с `{bytes, elapsed}` — итог HTTP-генерации
  **🆕 Прокси vision-чата (консоль mantella_deepseek, волна 16):**
- `POST /v1/vision/chat/completions` с `{images:[{name,bytes}], prompt_len, schema}` — входящий запрос; **base64 и
  data URL не логируются никогда**, только имена и размеры
- `vision_chat: снято хвостовых вложений прошлой попытки: N` / `vision_chat: baseline вложений=N, scope=…, name_trust=…`
- `vision_chat[clipboard-paste(JS)]: <file> → dispatch (targets=N, preventDefault=True)` — событие ушло в DOM
- `vision_chat[<strategy>]: <file> прикреплён (count=N, items=N, imgs=N, alt=да|нет, за Nс)` — верификация по DOM
- `vision_chat: все N вложения на месте (count=N, names=M/N, alts=[…]) за Nс` — фаза прикрепления завершена
- `vision_chat: во вложениях N файлов вместо M — в чате остались лишние файлы, сними их вручную` — предупреждение
- `=== ДИАГНОСТИКА VISION-ПРИКРЕПЛЕНИЯ ===` — дамп селекторов/счётчиков при провале прикрепления
- `vision_chat: ответ готов {images, answer_len, elapsed}` — итог; ошибки браузера → `browser_automation_failed`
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

🆕 **Волна 16:** embedding детерминированный (SHA-256 прокси), поэтому бэкапилл пересчитывает вектор только там,
где текст эмбеддинга реально изменился (дописалась строка `Facial Expression:` / `Skin Color:` / `Species:`);
`species="human"` строку не добавляет → векторы людей не инвалидируются.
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

**Общий размер seed-data:** ~49 MB## 🆕 Последние изменения (полный список волн)

### 🆕 Волна 16: Fill JSON через vision-LLM + полное описание + бэкапилл + content-driven автодетект

| Что | Где | Зачем |
|-----|-----|-------|
| **Fill JSON из картинки** 🆕 | `server/routes/portrait-manager-fill-json.ts` (new), `server/routes/index.ts`, `client/.../portrait-manager.tsx` (`handleFillJson`), `client/.../portrait-dossier.tsx` (кнопки в Fields и JSON-табах), `client/.../types.ts` (`FillJsonResponse`) | Уже загруженная картинка + промпт уходят в vision-LLM и возвращают **полный** JSON метаданных; ничего не сохраняется — решение принимает человек. Кнопка disabled без картинки; спиннер + подсказка «20–60 s»; после успеха JSON-таб открывается сам с плашкой и числами offsets |
| **Vision-эндпоинт прокси** 🆕 | `mantella_deepseek/src/vision_chat.py` (new), `mantella_deepseek/main.py` (импорт регистрирует маршрут) | Обычный `/v1/chat/completions` картинки не умеет (content-парты схлопываются в текст). Отдельный `/v1/vision/chat/completions` прикрепляет файл(ы) к чату chat.qwen.ai цепочкой стратегий (paste JS → drop JS → буфер Windows+Ctrl+V → меню «+» → `input[type=file]`), верифицирует по DOM **после каждого файла** (счётчик `vision-item-container`/`img.vision-item-image` + имя из `alt`), снимает хвосты прошлой попытки кнопкой «Удалить файл», не добавляет дубликаты; structured output валидируется по схеме клиента + 1 ретрай с повторным прикреплением. Картинки не логируются никогда |
| **Vision возвращает ВСЕ поля** 🆕 | `server/ai/gen-portrait-metadata-from-image.ts` (new) | Прежние правила «опускай species/skinColor для людей» удалены: `species` (`"human"` для людей, синонимы нормализуются), `skinColor` (реальный видимый тон) и 🆕 `facialExpression` — **обязательные ключи** схемы и промпта; offsets модель не угадывает. Для атласа в промпт уходит карта регионов + ×4-кроп main-фрейма; статик даунскейлится ≤1024 px только для копии модели |
| **🆕 Поле `facialExpression`** 🆕 | `server/types/portraits/portrait-metadata.ts`, `server/portrait-processing/build-portrait-embedding-text.ts`, `client/.../types.ts`, `constants.ts`, `helpers.ts`, `portrait-dossier.tsx` | Что делает лицо (брови/рот/read, 2–6 слов). Заполняют vision Fill JSON и бэкапилл; редактируемо в Fields-табе и в JSON-шаблоне; `describeAppearance` печатает `Face: …`; в эмбеддинг-текст строка дописывается **только при наличии** поля → старые векторы валидны |
| **Бэкапилл новых полей** 🆕 | `server/portrait-processing/backfill-portrait-metadata.ts` (new), `server/routes/index.ts`, `server/deno.json` (task), `server/routes/portrait-manager.ts` (schedule из list) | Уже созданные портретЫ и персонажи получают `facialExpression`/`skinColor`/`species` без ручного редактирования: библиотека — пакетным LLM-прогоном **из существующего описания** (chunks 20, temp 0.2), игры — детерминированно из `appearanceDossier`; `species` пусто → `"human"` без LLM; маркер `data/portrait-checkpoints/portrait-metadata-backfill.json`; автозапуск один раз на процесс из `GET /portrait-manager/list` (fire-and-forget через 5 с) + `POST /portrait-manager/backfill-metadata` + `deno task portraits:backfill-metadata` |
| **Канонический ключ вида** 🆕 | `server/portrait-processing/canonical-species.ts` (new), `client/.../helpers.ts` (`speciesKey`/`speciesLabel`) | Дубли в фильтре Species (`orc`/`Ork`/`Ork (Warboss)`, `human (no species)`+`human`) устранены: орфография и подвиды сворачиваются в один ключ, пустота и human-синонимы → `"human"`; сервер и клиент используют одну таблицу алиасов |
| **Content-driven автодетект offsets** 🆕 | `server/portrait-processing/auto-frame-portrait.ts` (переписан) | Старый детект верил каноническим адресам `(96,48)/(96,64)` и сетке шага 8 → рот уезжал на щёку, блинк к брови. Новый: точные копии слотов вне main (рот = самая нижняя копия), глаза = точная копия над ртом ИЛИ **резкий глобальный минимум** глазного слота в полосе над ртом (runner-up ≥ ×2.5) ИЛИ кожная маска с tie-break вниз; шаг 4 + доводка шагом 1; фолбэк — канонические (24,24)/(16,40), **не нули**; возврат `blinkSource`/`mouthSource`/`notes` |
| **Offsets гарантированы и видны** 🆕 | `server/routes/portrait-manager-fill-json.ts`, `server/routes/portrait-manager.ts` (auto-frame), `client/.../portrait-manager.tsx` | Ответ fill-json несёт offsets **и внутри metadata, и на верхнем уровне** + `offsetsSource` (`auto-frame`/`fallback`/`static`) + `note` с числами; клиент применяет offsets сервера всегда при успешном детекте — прежний `keepOffsets` (сохранявший любые ненулевые, включая библиотечные дефолты, и молча выбрасывавший детект) оставлен только для fallback/static; Auto-detect всегда перезаписывает оба offsets и показывает источник |
| **AtlasMap упрощён** 🆕 | `client/.../components/atlas-map.tsx` | Персонажу нужны только глаза и рот: вместо семи пронумерованных регионов — контур main-кадра + ДВЕ рамки-назначения `eyes`/`mouth` + легенда с координатами; прочие слоты — еле заметная сетка; **надписи внутри рамок убраны** (перекрывали лицо) |
| **esbuild-фикс `??`/`‖`** 🆕 | `client/.../helpers.ts`, `server/portrait-processing/canonical-species.ts` | Смешивание `??` и `||` без скобок — parse-error esbuild/TS; фолбэк сгруппирован: `?? (base || "human")` |
| **Документация волны 16** 🆕 | `docs/parts/01,04,06,08,11,12,13` | Обновлены дерево и таблица UI (Fill JSON, AtlasMap, facialExpression, species-дедуп), конвейеры 4/5 и автодетект, эндпоинты fill-json/backfill/vision, типы (`facialExpression`, `OffsetSource`, `FillJsonResponse`, `DossierEditorApi`), логи vision/fill-json/backfill и таблица волн |

### 🆕 Волна 15: Выражение под характер + вселенной-осознанный канон расы + санитайзер summary

| Что | Где | Зачем |
|-----|-----|-------|
| **Выражение выбирается ПОД ХАРАКТЕР, а не кубиком** 🆕 | `server/ai/portrait-expression-library.ts` (`expressionMenu`, `bestFor`), `server/ai/gen-appearance-dossier.ts`, `server/ai/types/appearance-dossier.ts` | Раньше ключ блока брал серверный ролл из пула семейства расы, а модели было запрещено выбирать («copy this NAME verbatim») — характер персонажа на выражение не влиял вообще. Теперь промпт получает **EXPRESSION MENU** (имя + read + `Best for`) и блок `WHO THIS CHARACTER IS` (personality ≤600 / role / backstory ≤700), и **LLM выбирает** блок; директива ролла стала `expression FALLBACK (use ONLY if no block clearly fits)`. Текст блока по-прежнему **залочен** библиотекой — замок результата v20.3 не сломан. Характер влияет на облик **ровно в одном месте** — в выборе выражения |
| **Библиотека 6 → 8 блоков** 🆕 | `portrait-expression-library.ts` (`PROUD_CONTEMPT`, `NERVOUS_FEAR`) | Не хватало архетипов: надменный ноб/офицер (`PROUD CONTEMPT` — холодная ухмылка, одна бровь вверх, подбородок поднят) и трусливый грот/призывник (`NERVOUS FEAR` — сжатый рот, внутренние концы бровей подняты и сведены, напряжённая челюсть). У каждого блока появилось поле `bestFor` — подсказка модели, кому он подходит |
| **Пулы раз-gated + взвешенный fallback** 🆕 | `portrait-expression-library.ts` (`expressionPoolFor`, 🆕 `preferredExpressionPoolFor`) | Раньше `CONTENTED_SATISFACTION` был недоступен оркам/гротам, `CUNNING_GREEDY_SMIRK` — людям, `FEROCIOUS_BATTLE_GRIN` — только ork/beast: довольный орк и хитрый человек были физически невозможны. Теперь валидный набор = **все 8 блоков для любой расы**, а правдоподобие зубов обеспечивает `renderExpressionBlock`. Случайный fallback берётся из **взвешенного видового пула** (`preferredExpressionPoolFor`), а не равномерно по всем восьми |
| **Видовой read выражения** 🆕 | `portrait-expression-library.ts` (`expressionFieldFor(key, hasTusks)`, `shortNoTusks`), `gen-appearance-dossier.ts` (`tusksOf`) | Короткий read печатался одинаково для всех видов → у имперского сержанта в карточке стояло «FEROCIOUS BATTLE GRIN — **tusks** past the upper lip». Теперь безклыкий вид читает «**bared teeth** past the lip», орк — «tusks». Ключ резолвится по имени блока, поэтому смена read ничего не ломает |
| **Блок выражения больше не спорит с видовой анатомией** 🆕 | `portrait-expression-library.ts` (`CUNNING_GREEDY_SMIRK`, `FEROCIOUS_BATTLE_GRIN`, `hasPermanentTusks`, `renderExpressionBlock`) | CUNNING диктовал «Wrinkled **pointed** nose» (спорил с гротом `bulbous hooked nose`), FEROCIOUS — «**broad flat** nose» (спорил с человеком `prominent nose`). Форма носа убрана из обоих блоков: **EXPRESSION владеет только бровями, ртом, челюстью, щеками и шеей**, форму носа задаёт `raceTraits`/`face`. Плюс `hasPermanentTusks` больше **не** возвращает `true` для goblinoid по умолчанию (гретчин = игольчатые зубы, а не бивни орка) и понимает отрицания (`no tusks`, `tuskless`, `toothless`) — раньше regex ловил даже фразу «no tusks» и объявлял гроту орочьи бивни. У гуманоидов зубы описываются нейтрально, без «species dentition» |
| **API `pickExpression` — точечный выбор выражения** 🆕 | `server/routes/appearance-dossier.ts`, `gen-appearance-dossier.ts` (`pickExpressionForCharacter`, `repickExpression`) | `POST /appearance-dossier { pickExpression:true }` — один маленький LLM-вызов (`fnName: pickCharacterExpression`, temperature 0.4, схема `{ expression, reason }`) меняет **только** `expression` + пересобирает `portraitPrompt`; остальные 13 полей байт-в-байт, лицо не перерождается. Ответ несёт `expressionKey` и `expressionReason` (чем блок подходит персонажу). С `force`/`reroll` не комбинируется — новый ролл и так выбирает выражение под характер. В отличие от ролла, этот вызов **дедупится нормально** (без nonce): повторный Re-pick для того же персонажа не шлёт второй запрос в прокси |
| **Кнопка Re-pick expression в карточке** 🆕 | `client/.../CharacterDetailModal.tsx`, `client/.../CharactersPanel.tsx` | Иконка `Smile` (не `Drama` — есть в любой версии lucide-react), между **Generate portrait** и **Re-roll look**; свой спиннер `expressionBusy`, взаимная блокировка с рероллом. `handleRepickExpression(unitNid)` в панели шлёт `pickExpression:true`, обновляет `appearanceByNid` и возвращает `expressionReason`; под кнопками появляется изумрудная строка «**Expression cast for this character:** …». Подпись поля `Expression (library block)` → **`Expression (character-fit block)`**, пояснение секции переписано. Смена промпта штатно сбрасывает превью в `stale` |
| **Карточка == промпт (нормализация expression)** 🆕 | `gen-appearance-dossier.ts` (`refreshDossierSnapshot`) | Найден рассинхрон: у 4 из 5 персонажей поле `expression` было пустым (досье волн 12–13), но сборщик всё равно вызывал `resolveExpressionKey(undefined, race)` и молча подставлял блок по хэшу — в картинке выражение было, в карточке пусто. Теперь refresh нормализует поле **тем же резолвом и тем же видовым read**, что и сборщик: пустое дозаполняется, legacy-свободный текст приводится к имени блока. Идемпотентно, без LLM |
| **Кэш расы стал вселенной-осознанным** 🆕 | `server/ai/types/race-dossier.ts` (`RACE_CANON_REV = 2`, `universe?`, `canonRev?`), `server/ai/race-dossier-store.ts`, `server/ai/gen-race-dossier.ts` | **Корневая причина «грота не из 40k»**: канон грота был записан 17.12, за сутки до появления `universe-canon.ts` (18.12), а `ensureRaceDossier` отдавал кэш как есть — в записи не было поля вселенной, сверять было нечем. Теперь запись несёт `universe` (label; `null` = франшиза не определена) и `canonRev`, файл помнит вселенную игры (`noteGameUniverse`), а `getCachedRaceEntry` отдаёт **только свежую** запись. Legacy без штампа = устарела → `undefined`. Добавлен `getStoredRaceEntry` (сырая запись как фоллбэк при провале LLM), ключ in-flight dedup включает вселенную |
| **Само-лечение канона расы в роуте** 🆕 | `server/routes/appearance-dossier.ts` | Устаревший канон (legacy без штампа, другая вселенная, старая ревизия) перегенерируется **автоматически** на любом вызове со снапшотом и применяется ко **всем** персонажам расы (`speciesUpdated`), с логом `refreshed (stale/legacy cache)`. Ручной `forceRace` больше не обязателен для миграции — он остался для принудительной перегенерации. `refreshDossierSnapshot` при этом **не** подставляет протухший канон в `raceTraits`, чтобы не откатить анатомию назад |
| **Видовые подсказки + детерминированная зачистка анатомии** 🆕 | `server/ai/gen-race-dossier.ts` (`SPECIES_CANON_HINTS`, `alignAnatomy`), `server/ai/race-dossier-store.ts` (`raceKeyOf`) | Общая проза франшизы «orks are tusked brutes» протекала на гротов: гретчин получал орочьи бивни, шею быка и широкие плечи. Теперь у грота/снотлинга/сквига/огрина/человека/эльда свои подсказки (40k), у гоблина/орка Fantasy — свои, у орков Tolkien/Warcraft — свои; плюс **детерминированная** зачистка после LLM: у гоблиноидов вырезаются клаузы видовой массы, клыки заменяются на «small needle-sharp teeth, no tusks», гарантируются тонкая шея/узкие плечи и `diminutive stature`; орк 40k гарантированно клыкастый и грибной. Алиасы `raceKeyOf` расширены: `Gretchin`/`Gretchen` → `grot`, `Ork Boy`/`Ork Nob` → `ork` |
| **Лимиты anatomy / raceTraits 200 → 240** 🆕 | `gen-race-dossier.ts`, `gen-appearance-dossier.ts`, `types/race-dossier.ts`, `types/appearance-dossier.ts` | Документация обещала 240, код держал 200 — видовая строка с грибной биологией и хвостом вселенной резалась. Кламп по-прежнему режет по границам клауз, палитра — только по границам записей |
| **Санитайзер `summary` + гигиена пунктуации** 🆕 | `gen-appearance-dossier.ts` (`sanitizeDossierSummary`) | Legacy-досье волны 12 врали в карточке: «glowing eyes» (глаза залочены), «wielding a crude club» (кадр бюст-онли), «diminutive ork» при видовой строке `large stature`. Санитайзер детерминированный, без LLM, идемпотентный, работает и при ролле, и при освежении: глаза → «dark eyes» (замена, а не вырезание — фраза остаётся грамматичной), предметы вырезаются `stripPropPhrases`, размерный эпитет снимается при конфликте с классом размера вида. 🆕 Отдельно починена пунктуация: `stripPropPhrases` оставлял хвост «…, .», а правило `([,;])\s*([,;])` точку не ловило → у Burzok было «…any space**,.**». Добавлены `[,;]+\s*(?=[.!?])` и `([.!?])\s*[,;]+`. `promptHash` не меняется — `summary` в промпт не попадает |
| **Проверка волны 15** 🆕 | `_headbutt-warlords-path` (5 персонажей, `Warhammer 40,000`) | Грот Shnyr стал франшизным: «small flat broad skull, heavy brow, huge oversized pointed ears, bulbous hooked nose, wide lipless mouth with small needle-sharp teeth no tusks, stringy thin neck, narrow bony shoulders, waist-high size, warty green fungal hide»; орк — грибной с нижними клыками; `distinctTraits=1` по всем трём расам. Выражения под характер: Vexx → `PROUD_CONTEMPT`, Snag → `FEROCIOUS_BATTLE_GRIN`, Krivach → `PROUD_CONTEMPT`, Burzok → `FEROCIOUS_BATTLE_GRIN`, Shnyr → `CUNNING_GREEDY_SMIRK`; `UI==prompt` / `face intact` / `no tusks` — **15/15 PASS**. `deno check` exit 0, `tsc --noEmit` exit 0, санитайзер summary — **ALL PASS** |
| **Логи волны 15** 🆕 | `gen-appearance-dossier.ts`, `gen-race-dossier.ts`, `routes/appearance-dossier.ts` | `[appearance-dossier] expression re-picked for <name>: <KEY> — <reason>`; `species canon "<Race>" refreshed (stale/legacy cache) → applied to N character(s)`; `[race-dossier] … (universe=<label>, rev=2, replaced stale/legacy canon)`; в логе ролла `expression=<KEY>(character-fit)` или `(fallback)`; в итоговом логе роута `expression=<NAME> [picked]` |
| **Документация волны 15** 🆕 | `docs/parts/01,05,08,09,10,11,12,13` | Обновлены дерево и таблица UI (кнопка Re-pick expression, 8 блоков), семантика досье (выражение по характеру, санитайзер, авто-лечение канона), API (`pickExpression`, `expressionKey`/`expressionReason`), кэши (`pickCharacterExpression` дедупится, канон расы — на (игра, раса, вселенная, ревизия)), типы (`RACE_CANON_REV`, `universe`/`canonRev`, `bestFor`/`shortNoTusks`, сигнатуры `repickExpression`/`refreshDossierSnapshot`), логи и команда `deno check` |

### 🆕 Волна 14: Master Prompt System v20.3 + UNIVERSE CANON + бюст-онли + 4:3 1K

| Что | Где | Зачем |
|-----|-----|-------|
| **Master Prompt System v20.3 (блочный промпт)** 🆕 | `server/ai/build-portrait-prompt.ts` (полная переделка), `🆕 server/ai/portrait-expression-library.ts` | Промпт больше не одна строка: **8 блоков** через пустую строку — `OPENING` / `LIGHTING` / `EYES` / `EXPRESSION` / `Subject` / `SKIN TONE` / `DETAILS` / `RENDERING`. Фикс-блоки одинаковы во всех промптах (плоский фронтальный свет, фон `#80A080`, залоченные глаза, 4:3 1K, `NOTHING BUT THE BUST`); character-блоки меняются per character. `PORTRAIT_PROMPT_MAX_CHARS` 3200 → **6400**. Блоки никогда не режутся бюджетом; при переполнении урезаются только DETAILS → SKIN → Subject |
| **EXPRESSION библиотека (замок результата)** 🆕 | `server/ai/portrait-expression-library.ts` | 6 фиксированных блоков: `BURNING_FURY` / `DEAD_EMPTINESS` / `SORROWFUL_COLD_RESOLVE` / `CONTENTED_SATISFACTION` / `FEROCIOUS_BATTLE_GRIN` / `CUNNING_GREEDY_SMIRK`. Каждый блок — brows + mouth + jaw + narrative + **STRICTLY FORBIDDEN** (список противоположных эмоций, реально запирающий результат). LLM **не сочиняет** выражение: ролл выбирает ключ, поле `expression` = «ИМЯ БЛОКА — read», сборщик подставляет полный текст + gaze + mood. ⚠️ **В Волне 15** блоков стало **8**, ключ выбирает **LLM под характер** (ролл — только fallback), пулы раз-gated, read стал видовым |
| **Глаза залочены (тёмный круг, без бликов, ~1/6 ширины лица)** 🆕 | `build-portrait-prompt.ts`, `portrait-expression-library.ts`, `gen-appearance-dossier.ts`, `AppearanceDossierSchema` | Поле `eyes` превращено в **eye setting** (только посадка — `set deep under a heavy brow ridge`). Цвет, форма, эмоция, sclera, highlights, iris/pupil **запрещены** схемой и вырезаются санитайзером `sanitizeEyeSetting`. Фикс-блок EYES гарантирует: plain dark round mass, neutral shape, expression comes ONLY from brows and mouth |
| **Клыки — постоянная анатомия, не выражение** 🆕 | `portrait-expression-library.ts` (`hasPermanentTusks`, `renderExpressionBlock`), `build-portrait-prompt.ts` | У ork/goblinoid клыки есть всегда. Для блоков с **открытым** ртом (BURNING_FURY) — «framing the open snarl»; для блоков с **закрытым** ртом — «stay visible past the closed lips; they are NOT bared teeth». Декларация клыков вставляется **ПЕРЕД** STRICTLY FORBIDDEN, чтобы список запретов всегда замыкал блок. ⚠️ **В Волне 15** гоблиноид больше **не** наследует бивни орка (гретчин = игольчатые зубы), а `hasPermanentTusks` понимает отрицания «no tusks» |
| **NOTHING BUT THE BUST (кадр = только голова, шея, плечи)** 🆕 | `build-portrait-prompt.ts` (RENDERING_TAIL), `gen-appearance-dossier.ts` (`stripPropPhrases`, ROLL_TABLES.wear/headwear), `AppearanceDossierSchema.accessories` | В кадре **запрещены** оружие, посохи, инструменты, сумки, кружки, знамёна, руки. `accessories` в досье теперь **только headwear** (капюшон/шлем/гогглы/серьга/бандана); `gear` ролла переименован в `headwear`, предметы вырезаны из лор-констрейнтов (`stripPropPhrases`) и из `clothing`/`summary`/`distinctiveFeatures` после ответа LLM |
| **Метки только на ПРАВОЙ скуле/виске, широкими кластерами** 🆕 | `build-portrait-prompt.ts` (`marksText`, `CLUSTER_TAIL`+`CLUSTER_CLAUSE`), `ROLL_TABLES.marks`, `AppearanceDossierSchema.distinctiveFeatures` | Правило v20.3: правая сторона лица (обращённая к зрителю в 3/4), вне глаз, bold wide pixel clusters. Фильтр снимает с клауз LLM как союзные хвосты (`as bold wide pixel clusters`), так и бессоюзные (`bold wide pixel cluster`); дубль правила в деталях больше не появляется |
| **Видовое телосложение согласуется с биологией** 🆕 | `portrait-expression-library.ts` (`alignBuildToSpecies`, `SMALL_FOLK_HEAVY`), `gen-appearance-dossier.ts` (`buildSmall/buildBig/buildAny`, `eyeSetHeavy/eyeSetAny`) | Грот/гоблин не получает «bull neck, slab shoulders» (мелкий народец → только `wiry thin neck, narrow bony shoulders`); орк/бист не получает «skinny hunched frame». Ролл `build` и `eyeSet` теперь **зависит от family**. Видовая МАССА (шея/плечи) снимается при наличии индивидуального `build`, видовой РАЗМЕР (`diminutive stature`, `large stature`) — сохраняется |
| **Бровь в посадке глаз согласуется с видом** 🆕 | `build-portrait-prompt.ts` (`alignBrow`) | Плоская/прямая бровь в eye-setting автоматически заменяется на `heavy`, если raceTraits/face/anatomy говорят о тяжёлом надбровье (ork/goblinoid/beast или явное `heavy brow` в анатомии) |
| **UNIVERSE CANON — франшиза как отдельная сущность** 🆕 | `🆕 server/ai/universe-canon.ts`, `server/ai/types/world-summary.ts`, `server/routes/create-game.ts`, `server/ai/gen-{world-summary,initial-game-idea,chapter-idea,race-dossier,appearance-dossier}.ts`, `server/create-next-chapter.ts` | «Warhammer 40k» больше не живёт только в прозе мира. Новая таблица **14 сеттингов** (40k / Fantasy / AoS / Fire Emblem / Fallout / Star Wars / Star Trek / Tolkien / Cyberpunk / D&D / Warcraft / Souls / Mass Effect / Halo + custom/generic); у каждого — `test` (маркеры детекта), `species`, `cast`, `gear`, `palette`, `forbidden`. `detectUniverse` находит франшизу по маркерам (Imperium/Armageddon/Goff/waaagh/promethium/…), `resolveUniverse` приоритет: явное имя → детект → custom → null. `universeCanonBlock(scope)` даёт компактный BINDING-блок в промпт; скоупы: `world` / `cast` / `species` / `appearance` / `chapter`. ENGINE ≠ UNIVERSE: классы/оружие/предметы FE8 остаются ванильными всегда |
| **`worldSummary.universe` в БД** 🆕 | `ai/types/world-summary.ts`, `client/src/types/game.ts`, `client/.../WorldLorePanel.tsx`, `client/.../create-story.tsx` | Поле персистится вместе с JSON-блобом `world_summary` → **миграции БД нет**. Форма создания игры: новое поле `Universe / setting` с datalist-подсказками + пояснением, что пусто = автодетект. `WorldLorePanel`: чип вселенной в заголовке + строка `Universe: <label>` в секции World. Lazy-бэкфилл старых игр при первой генерации главы или любом действии с досье (без LLM) |
| **4:3 1K канвас вместо 6:5 1536×1280** 🆕 | `build-portrait-prompt.ts` (`PORTRAIT_GEN_W=1024`, `PORTRAIT_GEN_H=768`), `server/routes/portrait-manager-generate.ts` (`REQUEST_SIZE = "1024x768"`) | Аспект генерации **1.333**, а не 1.200. Прокси по-прежнему игнорирует `size` — аспект зашит в самом промпте (`Aspect ratio 4:3, 1K resolution`). Bake в 96×80 работает без изменений: 4:3-исходник заполняет кадр по высоте целиком (`factor = min(96/1024, 80/768, 1) = 0.104`), якорь низ-центр, пустых нижних строк нет |
| **Гигиена промпта: дедуп, имена тонов, броня > лямка** 🆕 | `build-portrait-prompt.ts` | `dedupeClauses` убирает дубли между `face` × `raceTraits` × `build` (видовая анатомия не повторяется); имена тонов палитры берутся из таблицы `COLOR_NAMES`, а не из обрывков фраз skin/clothing; `garmentHint` проверяет броню/флак **раньше** лямок (`stamped flak scraps … frayed straps` → `armor collar`, а не `harness strap`); шумовые хвосты `visible/showing/present` снимаются с клауз Subject |
| **Mouth-aware клыки, список запретов замыкает блок** 🆕 | `portrait-expression-library.ts` (`renderExpressionBlock`, `mouthOpen`) | Выражения помечены `mouthOpen: true|false`. Для closed-mouth блоков `NO teeth showing` переписывается в `NO teeth bared`; декларация клыков вставляется **ПЕРЕД** STRICTLY FORBIDDEN, чтобы список запретов всегда был последним (раньше клыки добавлялись после, создавая самопротиворечие «open snarl» + «closed lips») |
| **`characterIdea.role?: string` на сервере** 🆕 | `server/ai/types/character-idea.ts` | Поле всегда было на клиенте и в `displayTranslation`, но серверная Zod-схема его не знала → `validateBossAllegiance` падал при чтении `boss.role`. Теперь серверная схема включает `role?` с описанием «нарративная роль, не класс и не firstSeenAs». Describe схемы `CharacterIdea` больше не говорит «Must be human» — вид задаётся каноном вселенной |
| **`Character.introducedInChapter` на сервере** 🆕 | `server/types/character/character.ts` | Поле было только в клиентском типе, поэтому `mergeCharacters` в `create-next-chapter.ts` писал его с TS-ошибкой. Теперь есть и на сервере; пишет `introducedInChapter = nc.introducedInChapter ?? chapterNumber` |
| **`GenChapterParams.initialGameIdea?` (optional)** 🆕 | `server/ai/gen-chapter/types.ts`, `server/ai/gen-chapter/gen-chapter.ts` | Incomplete-игра может жить без начальной идеи. `gen-chapter.ts` подставляет пустую базу `{ backstory: "", characterIdeas: [], plotDirections: [] }` и собирает каст целиком из `ChapterIdea`. Ростер без протагониста = громкий `warn`, но не падение |
| **`stub-characters.ts` получили `characterIdea`** 🆕 | `server/test-data/stub-characters.ts` | Тестовые стабы Cedric/Elara получили валидный `characterIdea` (firstName, fullName, gender, personality, affinity, classDirection, age, role, backstory, firstSeenAs='ally', physicalDescription, inGameDescription, deathQuote) — согласованный с их `unitData` |
| **`generator-checker.ts`: alias `schemaForCalls`** 🆕 | `server/ai/lib/generator-checker.ts` | Zod 4 сужает `ZodSchema<T>` через `instanceof ZodObject` до `ZodObject<$ZodLooseShape>` и теряет `T`. Введён алиас `schemaForCalls: ZodSchema<T>` **до** проверки — все вызовы `generateStructuredData` идут через него, вывод `T` восстанавливается. Поведение не меняется |
| **Клиент: карточка v20.3** 🆕 | `CharacterDetailModal.tsx` | Подпись поля `Eyes` → `Eye setting (eyes locked dark)`; `Accessories` → `Headwear`; метаданные сохраняемого портрета: `eyeColor: "dark"` (залочено), `headgear: d.accessories` (только то, что на голове), `accessories` не пишется. Спойлер промпта: `whitespace-pre-wrap` + `max-h-64` (блоки видны), заголовок «Portrait prompt (EN — v20.3 blocks, N chars)». Title Copy prompt перечисляет блоки |
| **Логи волны 14** 🆕 | все затронутые модули | `[appearance-dossier] rolled … (universe=<label>)`; `[race-dossier] Shared species anatomy "<Race>" ready for <gameNid> (universe=<label>)`; `Universe canon resolved/backfilled for game`; `[portrait-generate] WxH (aspect …, want 1.333)` |

### 🆕 Волна 13: Внешность = случайный ролл + общий канон только анатомии расы + однострочный промпт

| Что | Где | Зачем |
|-----|-----|-------|
| **Внешность больше не канон** 🆕 | `server/ai/gen-appearance-dossier.ts`, `server/ai/types/appearance-dossier.ts` | Канон персонажа — только характер/лор (`characterIdea`). Лицо/волосы/глаза/тон кожи/телосложение/выражение/одежда/метки/снаряга/палитра рождаются **заново при каждой генерации**. Запись `appearanceDossier` на персонаже — **снапшот последнего ролла** (для отображения и стабильного `promptHash`), а не канон: при `force`/`reroll` прошлое досье **не подаётся в промпт вообще** |
| **RANDOM ROLL на сервере** 🆕 | `gen-appearance-dossier.ts` (`ROLL_TABLES`, `rollAppearance`, `makeRng`) | `crypto.getRandomValues` → seed → mulberry32 → 10 директив из таблиц (hairColor/hairShape/eyeColor/eyeSet/skinTone/skinTexture/faceShape/build/expression/wear/marks/gear/accent). Комбинаторика ~10^10: двух одинаковых персонажей не будет. `temperature` 0.7 → **1**. В промпте жёсткий приоритет: LORE > SPECIES CANON > ROLL > фантазия модели; запрещены «дефолтный мрачный воин», автоматические шрамы и капюшоны |
| **`ROLL SEED` = nonce против кэшей** 🆕 | `gen-appearance-dossier.ts` + `ai/lib/generate-structured-data.ts` (без правок) | Ключ per-call LLM-кэша и in-flight dedup считается от промпта; случайный seed в промпте делает каждый ролл уникальным вызовом → прошлый ролл физически не может быть возвращён из кэша. Seed уходит в лог и в ответ API (`seed`), в БД **не пишется** |
| **Жёсткие ограничения — только явные указания лора** 🆕 | `gen-appearance-dossier.ts` (`collectAppearanceConstraints`, `VISUAL_MARKER`, `HARD_BODY_MARKER`) | «Сохраняется характер» ≠ «характер диктует лицо». `physicalDescription` целиком (≤700 симв.); `inGameDescription`/`unitData.desc` — только предложения с визуальными маркерами; `backstory`/`personality` — только телесные факты (шрам/ожог/тату/отсутствующая конечность/борода/лысина). ≤12 дословных строк. «counts teeth as currency», «short temper», «missing supplies», «contemptuous of orks» ограничениями **не становятся** (проверено 9/9 тест-фраз) |
| **`RaceDossier` урезан 9 → 2 поля** 🆕 | `server/ai/types/race-dossier.ts`, `server/ai/gen-race-dossier.ts` | Общий для расы — **только `anatomy`** (одна строка ≤~28 слов: череп/челюсть/бровь/уши/нос/зубы/шея/плечи + шкура вида). Палитра, метки, причёска, глаза, кожа, renderNotes из канона **удалены** — они больше не лочат «породу» всех орков мира. Запрещены индивидуальные шрамы, одежда, характер, имена кланов. `race-dossier-store.ts` **не менялся**; старые файлы кэша совместимы (поле `anatomy` в них было). ⚠️ **В Волне 15** лимит поднят до 240, а кэш стал вселенной-осознанным — legacy-совместимость заменена на авто-инвалидацию |
| **Гарантия идентичности видовой строки** 🆕 | `gen-appearance-dossier.ts` (`speciesTraitsFromCanon`) | Канон уходит в промпт с требованием «copy VERBATIM into raceTraits», а после ответа LLM поле **жёстко перезаписывается**: `compact.raceTraits = speciesTraitsFromCanon(canonEntry.dossier)`. Модель не может дать другой текст. Перевод `raceTraits` тоже берётся из канона (`entry.translated.anatomy`) — иначе строки разошлись бы по переводу |
| **Sticky-раса** 🆕 | `gen-appearance-dossier.ts` (`knownRace`), оба роута | Приоритет `лор → раса прошлого снапшота → LLM один раз`. Реролл внешности расу не меняет. `raceKeyOf()` нормализует подвиды: `Ork (Nob)` / `Ork (Warboss)` / `Orcs` → ключ `ork` (общая анатомия), при этом личная метка `race` у персонажа сохраняется |
| **`refreshDossierSnapshot` вместо `backfillDossierRace`** 🆕 | `gen-appearance-dossier.ts`, `routes/appearance-dossier.ts`, `routes/portrait-manager-generate.ts` | Никакого LLM: раса дозаливается из лора, `raceTraits` **выравнивается по общему канону** из кэша (синхронно), промпт пересобирается, дозаполненное переводится. `insertGame` только при `changed`. Ни одно индивидуальное поле не перезаписывается — новое лицо даёт только `force`/`reroll`. ⚠️ **В Волне 15** additionally нормализует `expression` и `summary` и принимает `universe` (протухший канон не подставляется) |
| **Смена языка ≠ смена лица** 🆕 | `gen-appearance-dossier.ts` (`translateDossierFields`), `routes/appearance-dossier.ts` | Раньше смена языка UI перегенерировала досье (лицо менялось!). Теперь снапшот только переводится; `raceTraits` — из перевода канона |
| **Сборщик промпта больше не читает кэш расы** 🆕 | `build-portrait-prompt.ts` | Канон попадает в промпт через поле `raceTraits` досье → импорт `race-dossier-store` удалён, `normalizeGameDossiers` остаётся чистым/синхронным, `promptHash` стабилен. Контекст `gameNid`/`raceDossier` **принимается и игнорируется** — благодаря этому `db/games.ts` и `create-next-chapter.ts` править не пришлось |
| **API: force / reroll / forceRace** 🆕 | `server/routes/appearance-dossier.ts` | Нет снапшота → ролл; `force`\|`reroll` → новый ролл с нуля; снапшот + тот же язык → отдача без LLM + выравнивание канона; другой язык → только перевод; **`forceRace` → новый канон анатомии расы + применение ко ВСЕМ её персонажам в игре**. Ответ: `{ success, cached, rerolled, seed?, dossier, dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled }` |
| **`reroll` в генерации картинки** 🆕 | `server/routes/portrait-manager-generate.ts` | `POST /portrait-manager/generate { gameNid, unitNid, reroll? }`: `reroll:true` сначала роллит новую внешность (имя расы sticky, анатомия из канона), потом рисует по ней; иначе текущий снапшот + `refreshDossierSnapshot` **до** хэширования |
| **Клиент: Species-UI удалён, Re-roll look** 🆕 | `CharacterDetailModal.tsx`, `CharactersPanel.tsx`, `client/src/types/game.ts` | Спойлер «Species canon» и кнопка «Generate/Regenerate species» удалены (видовая строка видна как «Species anatomy»); `AppearanceEntry = { dossier, translated }`; **ленивая дозаливка при открытии карточки удалена** (`appearanceEnsuredRef` больше нет — открытие карточки не шлёт запросов); `Regenerate` → **Re-roll look** (иконка `Dices`); при смене `portraitPrompt` превью сбрасывается в `stale`; поллинг обрабатывает `status:"idle"`; интерфейс `RaceDossier` с клиента удалён |
| **Миграция старых досье (bulk `forceRace`)** 🆕 | PowerShell A/B/C-скрипт + `routes/appearance-dossier.ts` | A: `force:false` каждому без расы (раса из лора, без LLM) → B: один `forceRace:true` на расу (канон + применение ко всем её персонажам) → C: проверка `distinctTraits=1`. Проверено на `_headbutt-warlords-path` (5 персонажей): `human` — Vexx (183 симв.), `ork` — Snag/Krivach/Burzok (184), `grot` — Shnyr (200); все три **PASS**. Строка ровно в 200 симв. — не обрезка: кламп режет по границе запятой (≤198). ⚠️ **В Волне 15** канон расы лечится **сам** (штамп вселенной/ревизии), обязательны только освежение снапшота и `pickExpression` для legacy-выражений |
| **Следствие: смена канона промпта** 🆕 | `server/data/generated-portraits/` | `promptHash` изменился → все кэш-превью штатно `stale` (янтарная подсказка «Generate portrait»). Перегенерировать досье для этого не нужно |
| **Логи волны 13** 🆕 | `gen-appearance-dossier.ts`, `gen-race-dossier.ts`, оба роута | `rolled a new look for <name> (seed=…, race=…, species canon=shared\|own, lore constraints=N)`; `<unit>: rerolled\|snapshot\|rolled`; `species canon "<Race>" regenerated → applied to N character(s)`; `Shared species anatomy "<Race>" ready for <gameNid>`; `Attached N/M random-look dossier(s)`; `[portrait-generate] <unit>: rerolled look (seed=…)` |

### 🆕 Волна 12 (задокументирована ретроактивно): плотное досье + видовой канон расы + канон кадрирования

| Что | Где | Зачем |
|-----|-----|-------|
| **Досье 11 → 14 плотных полей** 🆕 | `ai/types/appearance-dossier.ts`, `ai/gen-appearance-dossier.ts` | Добавлены `race`, `raceTraits`, `expression`; бюджеты подняты (summary ≤22 слов, skin ≤30 с базой/десатурацией/тенями/хайлайтами/фактурой, clothing ≤26, distinctiveFeatures ≤26 с расположением меток) — промпт требует cluster-shading на 24–32 тона, прежнего «≤12 слов» не хватало. ⚠️ В Волне 13 досье стало снапшотом случайного ролла; в Волне 14 `expression` стал блоком библиотеки, `eyes` — посадкой, `accessories` — только headwear, палитра 6–8 записей |
| **`RaceDossier` (9 полей) + кэш мира** 🆕 | `ai/types/race-dossier.ts`, `ai/gen-race-dossier.ts`, `ai/race-dossier-store.ts` | Видовой канон на (игра, раса): race/summary/anatomy/skin/hair/eyes/marks/palette/renderNotes; один LLM-вызов на расу, дисковый кэш `data/race-dossiers/<gameNid>.json`, синхронное чтение для DB-read path, in-flight dedup. ⚠️ **В Волне 13 урезано до 2 полей** (race + anatomy): палитра/метки/причёска больше не лочат породу |
| **`backfillDossierRace` + ленивая дозаливка** 🆕 | `ai/gen-appearance-dossier.ts`, `routes/appearance-dossier.ts`, `CharactersPanel.tsx` | Старые 11-полевые досье получали расу из лора без LLM, канон расы догенерировался, промпт пересобирался; панель один раз дёргала `force:false` при открытии карточки. ⚠️ **Заменено в Волне 13** на `refreshDossierSnapshot` (без LLM) и удалено с клиента |
| **Канон кадрирования и грида** 🆕 | `ai/build-portrait-prompt.ts` | 6:5, **1536×1280**, спрайт **96×80 ×16** nearest (вместо ×21/2048), экстремальный крупняк: голова cols 24–72, глаза row ~36, подбородок row ~60, плечи с row 64 на **ВСЮ** ширину 0–95 до row 79, фон только в двух верхних углах; `PORTRAIT_PROMPT_MAX_CHARS` 1200 → **3200**. ⚠️ В Волне 14 заменено на 4:3 1024×768 и блочный формат |
| **Палитра — детерминированный hex-движок** 🆕 | `ai/build-portrait-prompt.ts` | Записи `#RRGGBB name` + `COLOR_NAMES` для доборa из skin/clothing/hair, дедуп по каналовой дистанции (<14), обязательный near-black, потолок 6; **отталкивание от ключа**: тон ближе 46 единиц к `#80A080` затемняется ×0.78 — кейинг не выедает кожу/одежду зеленокожих. В Волне 13 из пула убрана палитра канона расы; в Волне 14 потолок поднят до 6–8, имена тонов берутся из таблицы, а не из обрывков фраз |
| **Стиль-бакет задаёт свет и тональный бюджет** 🆕 | `ai/build-portrait-prompt.ts` | Бакет определяет не только строку стиля, но и LIGHT/SHADING/чернильный тон: grimdark — chiaroscuro 24–32 тона / 6–8 на материал; comedic — мягкий свет 14–20 / 3–5; sci-fi — cyan rim; noir — low key; cozy — тёплый bounce; epic — золотой rim. ⚠️ В Волне 14 свет **фиксированный плоский фронтальный**, стиль-бакеты влияют только на палитру-флавор (mood всегда из выражения, не из света) |

### 🆕 Волна 11: Краткое досье внешности + стиль промпта из истории + шалфейный ключ напрямую

| Что | Где | Зачем |
|-----|-----|-------|
| **КРАТКОЕ досье (без абзацев)** 🆕 | `server/ai/gen-appearance-dossier.ts`, `server/ai/types/appearance-dossier.ts` | summary — ОДНО предложение ≤18 слов; остальные 10 полей — однострочные заметки ≤12 слов (цвета/формы/материалы); `palette` — 3–5 цветов; `vibe` — 2–5 слов. Словесные бюджеты в `.describe` схемы + детерминированный кламп `compactDossierFields` (резка по границам клауз, снятие висящих предлогов) — защита от разговорчивой модели. Старые длинные досье укорачиваются по **Regenerate** (на чтении кэнон не режется) |
| **Стиль промпта ИЗ ИСТОРИИ** 🆕 | `server/ai/build-portrait-prompt.ts`, `server/routes/appearance-dossier.ts`, `server/routes/portrait-manager-generate.ts` | Захардкоженный жанровый якорь убран: арт-направление выводится из `game.tone` (приоритет), при отсутствии сигналов — из `worldName`+`worldDescription`; бакеты `comedic → grimdark → sci-fi → noir → cozy → epic` + дефолт «16-bit fantasy». Технический канон (спрайт 96×80, nearest×21 на 2048, плоские блоки, 6:5, bust-ландмарки) неизменен. `worldDescription` протянут во все точки сборки (`normalizeAppearanceDossier` / `normalizeGameDossiers`). ⚠️ В Волне 14 стиль-бакеты влияют только на палитру-флавор, свет фиксированный плоский |
| **Фон-ключ = шалфей #80A080 напрямую** 🆕 | `server/ai/build-portrait-prompt.ts` (`GENERATION_KEY_HEX`, `TAIL_SPEC`), `CharacterDetailModal.tsx` | Маджента #FF00FF убрана: промпт запрашивает ровный шалфейный фон — точный COLORKEY движка. Защита зеленокожих заложена в промпт: зелёные тона персонажа темнее/насыщеннее фона + замкнутый тёмный контур. Серверный кейинг сеется от доминирующего цвета кромки и всегда пишет точный #80A080 → `optimize-portrait-png.ts` не менялся |
| **Следствие: смена канона промпта** 🆕 | `server/data/generated-portraits/` | promptHash изменился → старые кэш-превью штатно помечаются `stale` (янтарная подсказка «Generate portrait» в карточке); поля досье при этом не трогались — LLM-перегенерация не нужна, промпт пересобирается сам при чтении |

### 🆕 Волна 10: originals только для статиков + atlas guard + разовая зачистка + чистый deno check

| Что | Где | Зачем |
|-----|-----|-------|
| **`originals/` хранит только статики** 🆕 | `server/portrait-processing/optimize-portrait-png.ts`, `server/routes/portrait-manager.ts` | Атлас 128×112 проходит lossless as-is: библиотечный файл сам является нетронутыми пикселями, отдельный backup избыточен. Полный оригинал нужен только статику (≠128×112), который запекается в 96×80 |
| **Центральный guard `saveOriginalPortrait`** 🆕 | `optimize-portrait-png.ts` | Если IHDR = 128×112 → original не пишется, а существующий legacy-original снимается. Чинит сразу все пути: add / update / CLI / legacy replace-bg |
| **`removeOriginalPortrait` + delete cleanup** 🆕 | `optimize-portrait-png.ts`, `routes/portrait-manager.ts` | Delete удаляет и original статика, чтобы не копились сироты; update без новой картинки для атласа не читает legacy-original и не воскрешает старый арт |
| **CLI atlas-aware** 🆕 | `optimize-portrait-png.ts` | Для атласа `source = current`, legacy-original снимается; для статика re-bake из originals. CLI больше не создаёт оригиналы атласов при прогоне всей библиотеки |
| **`optimizeNote` больше не обещает original для атласа** 🆕 | `optimize-portrait-png.ts` | Ветка lossless as-is сообщает: atlas pixels untouched, library file itself is the original, no separate backup is kept |
| **Разовая зачистка legacy atlas originals** 🆕 | PowerShell-скрипт (удаление только при orig=128×112 и lib=128×112 + IEND) | Удалено 306 избыточных оригиналов атласов; осталось 5 оригиналов статиков (2048×2048). Библиотека не тронута: 313 PNG / 308 атласов / 0 атласов с original |
| **TS 5.7+ BodyInit fix** 🆕 | `optimize-portrait-png.ts` (`zlibDeflate`), `library-portrait-image.ts` | `new Response(new Uint8Array(bytes))` — копия с собственным `ArrayBuffer` даёт `Uint8Array<ArrayBuffer>`, совместимый с `BodyInit`; рантайм-поведение идентично |
| **setTimeout type fix** 🆕 | `portrait-library-store.ts` | `exportTimer: ReturnType<typeof setTimeout>` вместо `number` — работает и с DOM-типом, и с NodeJS.Timeout из node-совместимости |
| **Проверка** 🆕 | `deno check` + guard-маркеры + инвентарь originals | 9/9 guard-маркеров PASS; originals = 5 statics / 0 atlases; `deno check` exit 0 |

### 🆕 Волна 9: Генерация портретов через прокси + детерминированный промпт + color-key safety + UX менеджера

| Что | Где | Зачем |
|-----|-----|-------|
| **Детерминированный portraitPrompt (без LLM)** 🆕 | `server/ai/build-portrait-prompt.ts`, `ai/types/appearance-dossier.ts`, `ai/gen-appearance-dossier.ts` | Промпт = якорь стиля «GBA-style Fire Emblem painterly pixel-art» + `Art direction` из `game.tone` (стиль зависит от истории, без захардкоженного жанра) + выжимка полей досье + форматный хвост (плоский фон, запрет цвета внутри персонажа, «будут ужимать»); LLM больше не пишет промпт; спека атласа 128×112 удалена (портреты статичные). ⚠️ В Волне 11 якорь заменён на стиль из истории (бакеты), фон — шалфей #80A080 напрямую. ⚠️ В Волне 14 формат заменён на блочный v20.3 |
| **Авто-обновление промптов при чтении** 🆕 | `server/db/games.ts`, `routes/appearance-dossier.ts` | `normalizeGameDossiers` в `getGameByNid`/`getAllGames` + нормализация в `/appearance-dossier`: старые атлас-промпты заменяются на лету, без Regenerate; при ближайшей записи persist'ятся |
| **Кнопка Generate portrait** 🆕 | `routes/portrait-manager-generate.ts`, `routes/index.ts`, `CharacterDetailModal.tsx` | `POST /portrait-manager/generate {gameNid,unitNid}` строит промпт сервером → прокси :5000 `/v1/images/generations` (Qwen в браузере) → PNG; job-кэш (memory + `data/generated-portraits/`) + дедуп; `GET /generate-result` восстанавливает превью/спиннер после закрытия карточки; превью + **Save & assign** (add + assign + живое обновление) |
| **Прокси: генерация изображений** 🆕 | `mantella_deepseek/src/image_gen.py`, `main.py`, `gui.py` | `/v1/images/generations` шлёт промпт в Qwen-чат, ждёт картинку в последнем ответе ассистента, вырезает `x-oss-process` и скачивает оригинал; `_safe_eval` переживает navigation Qwen; кнопка **🎨 ТЕСТ IMG** + topmost-превью с простым тест-промптом |
| **Color-key safety (фикс дыр в теле)** 🆕 | `portrait-processing/optimize-portrait-png.ts`, `lt-maker-fork/app/data/resources/portraits.py` | Сервер: двухуровневый кейинг (узкая затравка от кромки + плавный рост + барьер по яркости), движок: `BG_TOL=14`, `HALO_TOL=26`, `HALO_PASSES=1` + protect-проход; лечит выеденные куски кожи/одежды у зеленокожих рас |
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
| **Автодетект рот (96,64)** 🆕 | `auto-frame-portrait.ts` | Канонический источник рта — `(96,64)`, а не `(96,80)` (последний в каноне — unused-блок). Fallback на (96,80) только если (96,64) пустой/однородный (`isFlatPatch`). ⚠️ **В Волне 16** детект переписан на content-driven: адреса больше не приоритетны, рот = самая нижняя точная копия, фолбэк — лучший score |
| **AtlasMap регионы 1–7** 🆕 | `atlas-map.tsx` | Схема 128×112 (×1.5) рисует все 7 регионов с нумерацией и названиями; в edit/new — сырой атлас целиком (не кроп); разделители кадров в рядах 6/7; unused-блок (96,80) пунктиром. ⚠️ **В Волне 16** упрощена до контура main + двух рамок eyes/mouth без подписей внутри |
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
| **CAST CONTRACT + STAGE PLAN в промпте** | `ai/gen-initial-game-idea.ts` | 7 правил каста + стейдж-план нумерованных концептов |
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
| **`resolveApprovedIdea` в gen-chapter.ts** | `ai/gen-chapter/gen-chapter.ts` | Второй genChapterIdea НЕ вызывается — берётся сохранённая структура |

### Волна 2B: Победа по концепту + целостность уровня

| Что | Где | Зачем |
|-----|-----|-------|
| **`assemble-level.ts` читает `victoryCondition`** | `ai/level/assemble-level.ts` | Objective.win: defeat_boss/rout/survive/protect. Строки из ENGINE_UI_STRINGS |
| **`build-events.ts` под условия победы** | `ai/gen-chapter/build-events.ts` | `Defeat Boss` / `Defeat All Enemies` / `Survive Turns` / `Party dies` |
| **`protect_unit` учитывает имя защищённого** | `ai/gen-chapter/build-events.ts` | Условие проигрыша: `game.check_dead(protectedNid)` |
| **Безоружный старт по `loadoutPolicy`** | `ai/gen-chapter/build-events.ts` | `give_item` с базовым оружием по weapon ranks (страховка) |
| **Экономика под `economyPolicy`** | `ai/gen-chapter/build-events.ts` | convoy/market/money только если политика разрешает; teeth/none → без золота |
| **`append-party.ts`** | `game-engine-io/write-chapter/` | Создаёт запись в parties.json для `level.party` |
| **`write-chapter.ts` + `assertLevelIntegrity`** | `game-engine-io/write-chapter/write-chapter.ts` | После всех операций сверяет party/roam_unit/objective.win в levels.json с каноном главы и перезаписывает при расхождении |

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