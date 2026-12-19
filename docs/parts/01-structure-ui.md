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
```