# Project Structure Documentation

## Root Directory Overview

```text
C:\fe-infinity-lt-clone\fe-infinity-lt\
├── client/                  # Frontend: React + Vite + TypeScript
├── server/                  # Backend: Deno + TypeScript
├── electron/                # Electron-обёртка для десктопа
├── landing/                 # Landing page (Next.js)
├── lt-maker-fork/           # Fork of LT Maker editor (Lex Talionis)
└── README.md
```

---

## 1. **Frontend (`client/`)** — React + Vite + TypeScript

```text
client/
├── src/
│   ├── routes/
│   │   ├── home-page.tsx                        # Главная страница, сетка игр
│   │   ├── create-story.tsx                     # Форма создания новой игры (с narrativeOverview)
│   │   ├── settings-page.tsx                    # Настройки (API keys, тема)
│   │   └── game-detail-page/
│   │       ├── GameDetailPage.tsx               # Страница деталей игры (показывает narrativeOverview)
│   │       ├── useGameDetail.ts                 # Хук управления состоянием игры + двухшаговый chapter prompt
│   │       ├── types.ts                         # Локальные типы страницы (GameDetailState, GameDetailActions)
│   │       └── components/
│   │           ├── GameDetailHeader.tsx         # Заголовок + обложка
│   │           ├── GameDetailActions.tsx        # Кнопки: Play, Generate, Delete, Fix, Editor + 2 типа incomplete
│   │           ├── NewGameModal.tsx             # Модалка прогресса создания игры (только мир/персонажи/музыка)
│   │           ├── ChapterGenerationModal.tsx   # Модалка прогресса генерации главы
│   │           ├── ChapterPromptDialog.tsx      # 🆕 Двухшаговый редактор концепта главы
│   │           ├── ConfirmDialogs.tsx           # Диалоги подтверждения (delete, regenerate)
│   │           ├── FixGameBugsDialog.tsx        # Диалог автопочинки через AI
│   │           ├── CharactersPanel.tsx          # Галерея персонажей с группировкой и резолвом портретов
│   │           └── CharacterDetailModal.tsx     # Детальный просмотр персонажа
│   ├── components/
│   │   ├── ui/
│   │   │   ├── games-grid.tsx                   # Сетка карточек игр (+ incomplete с 2 статусами)
│   │   │   ├── game-idea-selector.tsx           # Выбор идеи игры
│   │   │   ├── portrait-image.tsx               # Обёртка для портретов (fallback + единый API)
│   │   │   ├── chapter-generator-loader.tsx     # Multi-step loader (отдельные шаги для game/chapter mode)
│   │   │   └── ...
│   │   ├── magicui/                             # Анимации и эффекты
│   │   └── settings/
│   │       └── api-key-settings.tsx             # Управление API-ключами
│   ├── lib/
│   │   ├── api-call.ts                          # HTTP-клиент с авторизацией
│   │   ├── use-generation-progress.ts           # Хуки polling прогресса
│   │   ├── use-portrait-frame.ts                # Хук для получения размеров фрейма портрета (HEAD)
│   │   ├── asset-path.ts                        # Функции путей к ассетам
│   │   └── game-ideas.ts                        # Пресеты игровых идей
│   ├── types/
│   │   └── game.ts                              # Общие типы (Character, PortraitMetadata, UnitData.portrait_nid, Game.narrativeOverview)
│   ├── App.tsx
│   └── main.tsx
├── package.json
├── vite.config.ts
└── tsconfig.json
```

### Ключевые фичи UI:

| Компонент | Функциональность |
|-----------|-----------------|
| `games-grid.tsx` | Отображает incomplete-игры с `opacity-60` + жёлтым "interrupted" или синим "awaiting first chapter" |
| `GameDetailActions.tsx` | Различает 2 incomplete-состояния: Resume Creation (amber) / Generate Prologue (blue) |
| `ChapterPromptDialog.tsx` | 🆕 Двухшаговый редактор концепта главы: AI генерирует черновик → пользователь редактирует → запускает генерацию |
| `CharactersPanel.tsx` | 5 цветных секций (Protagonist ⭐ / Main Party 🟦 / Allies 🟩 / Enemies 🟥 / Fallen 💀), резолв портретов через `unitData.portrait_nid` → `characterIdea.firstName` → `portraitMetadata.originalName` |
| `CharacterDetailModal.tsx` | Полный просмотр: портрет, статистика, firstSeenAs, death quote |
| `portrait-image.tsx` | Обёртка `<img>` с fallback на `<User />` иконку при отсутствии URL |
| `chapter-generator-loader.tsx` | Разные шаги для `mode="game"` (8 шагов создания) и `mode="chapter"` (17 шагов генерации) |

---

## 2. **Backend (`server/`)** — Deno + TypeScript

```text
server/
├── main.ts                                 # Точка входа, старт HTTP-сервера
├── server.ts                               # Hono/Oak роутер
├── deno.json                               # Tasks: server, test
├── create-next-chapter.ts                  # Генерация следующей главы с переводом
├── _logs/ltproj/0.log                      # Структурированные логи (JSON)
│
├── routes/                                 # HTTP endpoints
│   ├── index.ts                            # Главный роутер
│   ├── create-game.ts                      # POST /create-game, POST /resume-game
│   ├── get-portrait.ts                     # GET /portraits/:name?unitNid=X (серверный кроп 96×80)
│   ├── generate-next-chapter.ts            # POST /generate-next-chapter
│   ├── regenerate-current-chapter.ts       # POST /regenerate-current-chapter
│   ├── draft-chapter-idea.ts               # 🆕 POST /draft-chapter-idea (быстрый LLM-вызов ChapterIdea)
│   ├── run-game.ts                         # POST /run-game (fire-and-forget)
│   ├── run-editor.ts                       # POST /run-editor (LT Maker, fire-and-forget)
│   ├── delete-game.ts                      # POST /delete-game
│   ├── repair-game.ts                      # POST /repair-game (AI-автопочинка)
│   ├── translate-locale.ts                 # POST /translate-locale
│   ├── translate-json.ts                   # POST /translate-json
│   └── generation-progress.ts              # GET /generation-progress, /game-creation-progress
│
├── ai/                                     # AI-логика (все LLM-запросы и эвристики)
│   ├── gen-game-idea.ts                    # Генерация идеи игры (с narrativeOverview)
│   ├── gen-world-summary.ts                # Генерация описания мира
│   ├── gen-chapter-idea.ts                 # Генерация ChapterIdea (используется и в draft и в full)
│   ├── gen-chapter.ts                      # Реэкспорт gen-chapter/gen-chapter.ts
│   ├── gen-initial-game-idea.ts            # Начальная концепция
│   ├── gen-villager-dialogue.ts            # Один диалог жителя
│   ├── gen-villager-dialogues-batch.ts     # Batch диалогов (~75% экономии токенов)
│   ├── translate-strings.ts                # Пакетный перевод строк
│   ├── translate-locale.ts                 # Перевод .pot файлов
│   ├── choose-top-level-music.ts           # Выбор музыки топ-уровня
│   ├── choose-portrait.ts                  # Семантический подбор портрета (LLM)
│   ├── score-portrait-match.ts             # Детерминированный эвристический скоринг портретов
│   ├── choose-portraits.ts                 # Batch подбор портретов для главы
│   ├── repair-game.ts                      # AI-анализ и починка багов
│   ├── test-monster-portraits.ts           # Тесты подбора портретов для монстров (orc, goblin)
│   │
│   ├── gen-chapter/
│   │   ├── gen-chapter.ts                  # Оркестратор полной генерации главы
│   │   ├── types.ts                        # GenChapterParams (включает chapterPrompt)
│   │   ├── build-level.ts                  # Определение protagonistNid
│   │   └── build-new-characters.ts         # Сборка Character[] с portraitMetadata
│   │
│   ├── level/
│   │   ├── assemble-level.ts               # Принимает protagonistNid → level.party
│   │   └── unit-placement/
│   │       ├── gen-boss-and-player-and-recruitable-unit-coords.ts
│   │       ├── assemble-unit-placement.ts
│   │       ├── correct-unit-placement.ts
│   │       ├── get-player-unit-placement.ts
│   │       └── get-terrain-grid-size.ts
│   │
│   └── events/
│       ├── gen-intro-event.ts
│       ├── gen-outro-event.ts
│       └── convert-ai-event-to-event.ts
│
├── portrait-processing/                    # Обработка портретов
│   ├── all-portrait-options.ts             # 🔑 TypeScript массив PortraitMetadata[] (ИСТОЧНИК ПРАВДЫ)
│   ├── process-all-portraits.ts
│   ├── gen-portrait-metadata.ts
│   ├── replace-background-color-in-portraits.ts
│   ├── save-vectors-for-all-portraits.ts
│   ├── auto-frame-portrait.ts
│   ├── extract-creators.ts
│   ├── manage-portrait-checkpoints.ts
│   ├── portrait-metadata-checkpoint.ts
│   ├── get-all-portrait-paths.ts
│   ├── write-all-portrait-options.ts
│   ├── test-portrait-checkpoint.ts
│   └── test-write-all-portraits-to-test-game.ts
│
├── map-processing/
│   └── lib/
│       └── save-vectors-for-all-maps.ts
│
├── music-processing/
│   └── save-vectors-for-songs.ts
│
├── scene-background-processing/
│   └── save-vectors-for-all-scene-backgrounds.ts
│
├── map-region-processing/
│   ├── get-houses-and-villages-for-map.ts
│   └── get-house-and-village-events-and-regions.ts
│
├── vector-db/                              # Векторная БД для similarity search
│   ├── similarity-search.ts
│   ├── create-embedding.ts
│   ├── generate-and-store-vector.ts
│   ├── vector-store.ts
│   ├── init.ts
│   ├── init-electron.ts
│   ├── seed-vectors.ts
│   ├── save-vectors-for-portraits.ts
│   ├── save-vectors-for-items.ts
│   ├── save-vectors-for-maps.ts
│   ├── save-vectors-for-music.ts
│   ├── types/
│   │   └── vector-type.ts
│   ├── data/                               # Runtime data (рабочие копии)
│   │   ├── portraits-male.json    (11.7 MB)
│   │   └── portraits-female.json  (7.6 MB)
│   └── seed-data/                          # Seed data (исходники для git)
│       ├── items.json              (36 KB)
│       ├── maps.json               (4.8 MB)
│       ├── music.json              (6.2 MB)
│       ├── portraits-female.json   (7.6 MB)
│       ├── portraits-male.json     (11.7 MB)
│       └── scene-backgrounds.json  (18.6 MB)
│
├── data/                                   # Runtime данные и checkpoint'ы
│   └── portrait-checkpoints/
│       └── portrait-metadata.json (125 KB)
│
├── game-engine-io/
│   ├── initialize-project.ts               # Использует originalTitle для slug
│   ├── write-chapter/write-chapter.ts
│   └── read-or-create-json.ts
│
├── types/
│   ├── events/event.ts
│   ├── game.ts                             # Game (с narrativeOverview)
│   ├── chapter.ts
│   ├── character/character.ts
│   └── portraits/portrait-metadata.ts
│
├── db/
│   └── games.ts                            # SQLite база игр (включая narrative_overview)
│
├── lib/
│   ├── short-uuid.ts
│   ├── sluggify.ts                         # Slug только из ASCII → использовать originalTitle
│   └── current-logger.ts
│
├── assets/
│   ├── portraits/                          # ~200+ пользовательских PNG-портретов
│   ├── generic-portraits/                  # Стандартные fallback (Man1, Woman1, OldMan1...)
│   ├── default-title-background/
│   ├── items/
│   ├── maps/
│   ├── music/
│   ├── scene-backgrounds/
│   ├── test/
│   ├── tiled-tilesets/
│   └── tilesets/
│
└── create-next-chapter.ts
```

---

## 🎨 Портреты: два конвейера

### Конвейер 1: Генерация портретов (build-time)

```text
1️⃣ ИСТОЧНИК ПРАВДЫ (TypeScript, человекочитаемый)
   📄 server/portrait-processing/all-portrait-options.ts (114 KB)
   └─ Массив PortraitMetadata[] с полями:
      originalName, gender, age, species, skinColor, hairColor, eyeColor, vibe,
      clothing, headgear, accessories, distinctiveFeatures, blinkingOffset, smilingOffset
   └─ Сюда добавляются новые портреты при разработке
   └─ Используется для кодогенерации JSON файлов

              │
              ▼ OpenAI Embeddings API

2️⃣ CHECKPOINT (кэшированные AI-метаданные)
   📄 server/data/portrait-checkpoints/portrait-metadata.json (125 KB)
   └─ Результат AI-анализа всех PNG через gen-portrait-metadata.ts
   └─ Управляется через portrait-metadata-checkpoint.ts

              │
              ▼ Векторизация через create-embedding.ts

3️⃣ SEED DATA (исходные векторы в git)
   📁 server/vector-db/seed-data/
   ├─ portraits-male.json    (11.7 MB, ~100 портретов)
   └─ portraits-female.json  (7.6 MB, ~100 портретов)
   └─ Формат: [{ name, metadata, vector: [0.12, -0.34, ...] }]

              │
              ▼ Копируются в data/ при старте

4️⃣ RUNTIME DATA (рабочие копии для similarity search)
   📁 server/vector-db/data/
   ├─ portraits-male.json    (11.7 MB)
   └─ portraits-female.json  (7.6 MB)
   └─ Загружаются в in-memory storage через vector-store.ts
```

### Конвейер 2: Runtime resolution (при запросе портрета)

```text
┌─────────────────────────────────────────────────────────────────┐
│ Браузер                                                         │
│ GET /portraits/Snirk.png?unitNid=Snirk&v=1733525443210          │
└──────────────────────┬──────────────────────────────────────────┘
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│ server/routes/get-portrait.ts                                   │
│                                                                 │
│ 1. Резолв через units.json:                                     │
│    📄 lt-maker-fork/_-.ltproj/game_data/units.json              │
│    Находит: { nid: "Snirk", portrait_nid: "orc_portrait_gba" }  │
│                                                                 │
│ 2. Поиск PNG в проектах LT Maker:                               │
│    📁 lt-maker-fork/*/resources/portraits/orc_portrait_gba.png  │
│    Fallback: server/assets/portraits/                           │
│                                                                 │
│ 3. Чтение PNG header → детект атласа (width/height > 1.3)      │
│                                                                 │
│ 4. Серверный кроп через imagescript:                            │
│    Исходный атлас: 128×112 (несколько фреймов)                  │
│    Видимая область: 96×80 (левый верхний угол, как в игре)      │
│                                                                 │
│ 5. Возврат single-frame PNG с ETag + Last-Modified              │
└─────────────────────────────────────────────────────────────────┘
```

**Почему так:** Lex Talionis использует атласы 128×112 с несколькими выражениями лица (main, blink, talk, smile), но на
экране показывает только область 96×80 из левого верхнего угла. Сервер делает то же самое кропом, чтобы сайт показывал
ровно то же, что и игра.

### Приоритет имён портретов на клиенте (CharactersPanel.tsx)

```typescript
function getPortraitUrl(character: Character): string {
  const unitNid = character.unitData?.nid || character.characterIdea?.firstName;
  const portraitName =
    character.unitData?.portrait_nid ||           // 1. Источник правды (из units.json)
    character.characterIdea?.firstName ||          // 2. Fallback по имени персонажа
    character.portraitMetadata?.originalName ||    // 3. Fallback из AI БД
    character.unitData?.nid ||                     // 4. Последний fallback
    "Unknown";
  
  return `/portraits/${encodeURIComponent(portraitName)}.png?unitNid=${encodeURIComponent(unitNid)}&v=${sessionVersion}`;
}
```

**Зачем `?unitNid=`:** Позволяет серверу прочитать `units.json` и найти реальное имя файла, если клиентская БД
устарела (например, пользователь переназначил портрет в LT Maker).

**Зачем `?v=timestamp`:** Cache-busting — `sessionVersion = Date.now()` генерируется при монтировании компонента,
обеспечивает свежий запрос после hard-refresh.

---

## 3. **Electron (`electron/`)** — Desktop-обёртка

```text
electron/
├── main.js                                    # Electron main process
├── preload.js
└── api-key-manager.js                         # Менеджер API-ключей (localStorage)
```

---

## 4. **Landing (`landing/`)** — Next.js маркетинговая страница

```text
landing/
├── app/
│   ├── page.tsx                               # Главная landing page
│   └── layout.tsx
└── package.json
```

---

## 5. **LT Maker Fork (`lt-maker-fork/`)** — Редактор Lex Talionis

Форк LT Maker (редактор для движка Lex Talionis), используемый для:

- Открытия проектов через `POST /run-editor`
- Тестирования сгенерированных глав
- Редактирования карт, юнитов и событий

```text
lt-maker-fork/
├── default.ltproj/                            # Шаблон проекта по умолчанию
├── testing_proj.ltproj/                       # Тестовый проект
├── autosave_-.ltproj/                         # Автосохранения
├── _-.ltproj/                                 # Активный проект (основной источник портретов)
├── *.ltproj/                                  # Сгенерированные игровые проекты
│   ├── game_data/
│   │   ├── units.json                         # 🔑 Юниты с portrait_nid (источник правды для резолва)
│   │   ├── levels.json
│   │   └── events.json
│   └── resources/portraits/                   # PNG-файлы портретов (актуальные версии)
└── ...
```

**Важно:** Когда пользователь в LT Maker переназначает портрет юниту, меняется поле `portrait_nid` в `units.json`. Игра
и сайт после этого используют новое имя файла.

---

## 📡 API Endpoints (Backend)

### Games

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/games` | Список всех игр |
| `GET` | `/games/:nid` | Детали конкретной игры |
| `POST` | `/create-game` | Создание новой игры (принимает `originalTitle`, `narrativeOverview`) |
| `POST` | `/resume-game` | Возобновление incomplete игры |
| `POST` | `/generate-next-chapter` | Генерация следующей главы (принимает `chapterPrompt`) |
| `POST` | `/regenerate-current-chapter` | Перегенерация текущей главы (принимает `chapterPrompt`) |
| `POST` | `/draft-chapter-idea` | 🆕 Быстрая генерация черновика ChapterIdea для редактирования |
| `POST` | `/delete-game` | Удаление игры |

### Game Actions

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/run-game` | Запуск Lex Talionis (fire-and-forget, не блокирует UI) |
| `POST` | `/run-editor` | Открытие LT Maker (fire-and-forget) |
| `POST` | `/repair-game` | AI-автопочинка багов |
| `POST` | `/translate-locale` | Перевод всех строк |
| `GET` | `/portraits/:name?unitNid=X&v=T` | Серверный кроп PNG-атласа 128×112 → 96×80 с резолвом через units.json |

### Progress

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/generation-progress?gameNid=X` | Прогресс генерации главы |
| `GET` | `/game-creation-progress?gameNid=X` | Прогресс создания игры |

---

## 🎯 GET /portraits/:name — детальная логика

**Endpoint:** `GET /portraits/:name?unitNid=X&v=timestamp`

**Pipeline:**

1. **Резолв имени файла:**
    - Если передан `unitNid`, читает `lt-maker-fork/*/game_data/units.json`
    - Находит юнита по `nid` → берёт `portrait_nid` (источник правды для игры)
    - Иначе использует имя из URL

2. **Поиск PNG (приоритет):**
    - 🥇 `lt-maker-fork/<project>.ltproj/resources/portraits/<name>.png` (актуальные версии из редактора)
    - 🥈 `server/assets/portraits/<name>.png` (общий пул от AI)
    - 🥉 Прозрачный 1×1 PNG как 404 fallback

3. **Серверный кроп:**
    - Чтение PNG header → размеры (без декодирования всего файла)
    - Если `width / height > 1.3` → это атлас с несколькими фреймами
    - Через `imagescript` вырезает область **96×80** из левого верхнего угла (0,0)
    - Возвращает single-frame PNG

4. **Кэширование:**
    - `ETag` на основе `mtime + размер`
    - `Cache-Control: no-cache, must-revalidate, max-age=0`
    - 304 Not Modified при совпадении `If-None-Match`

**Пример лога:**

```text
[get-portrait] 🎯 Snirk → orc_portrait_gba (from _-.ltproj)
[get-portrait] ✂️  Cropped 128x112 → 96x80 (from 0,0)
[get-portrait] ✓ Serving: orc_portrait_gba.png (3421 bytes)
```

---

## 🧠 AI Pipeline: создание игры (Вариант B)

Создание игры разделено на две фазы. Первая фаза — автоматическая подготовка мира, вторая — генерация пролога по клику
пользователя.

```text
=== ФАЗА 1: _runGameCreationPipeline (автоматически) ===

1. INITIALIZE_PROJECT      → initialize-project.ts
   └─ использует originalTitle для slug (NID, путь проекта)
   └─ title (переведённый) сохраняется в БД как отображаемое имя

2. CREATE_WORLD            → gen-world-summary.ts
   └─ принимает narrativeOverview как основной источник
   └─ checkpoint: game.worldSummary

3. SELECT_MUSIC            → choose-top-level-music.ts
   └─ выбирает main theme + game over music
   └─ (UI шаг без задержки)

4. DESIGN_WORLD_MAP        → choose-top-level-music.ts
   └─ checkpoint: game.previousChapterMusic

5. GENERATE_STORYLINE      → gen-initial-game-idea.ts
   └─ принимает narrativeOverview для влияния на персонажей
   └─ checkpoint: game.initialGameIdea
   └─ includes: characterIdeas[]

6. SETUP_CONDITIONS        → задержка 1s
   └─ пауза перед созданием артефактов

7. CREATE_TITLE_IMAGE      → gen-and-save-title-image.ts / saveDefaultTitleImage
   └─ генерирует или копирует обложку

8. FINALIZE                → insertGame(...)
   └─ сохраняет игру с chapters: [], characters: []
   └─ НЕ запускает runGame — ждёт клика пользователя

=== ФАЗА 2: Пользователь нажимает "Generate Prologue" ===

9. POST /draft-chapter-idea  → draft-chapter-idea.ts
   └─ быстрый LLM-вызов → возвращает draftText
   └─ открывается ChapterPromptDialog для редактирования

10. POST /generate-next-chapter → create-next-chapter.ts
    └─ gen-chapter.ts (chapter 0, принимает chapterPrompt)
    └─ build-level.ts определяет protagonistNid
    └─ writeChapter + writeStubChapter(1)
    └─ runGame(project) ← автозапуск игры
```

---

## ✏️ Двухшаговый процесс генерации главы

Чтобы дать пользователю контроль над сюжетом каждой главы, используется двухшаговый процесс:

```text
┌──────────────────────────────────────────────────────────────────┐
│ Шаг 1: Пользователь жмёт "Generate Next Chapter"                 │
│         (или "Generate Prologue" для incomplete игры)            │
└──────────────────────┬───────────────────────────────────────────┘
                       ▼
┌──────────────────────────────────────────────────────────────────┐
│ Шаг 2: Клиент показывает ChapterPromptDialog + спиннер           │
│         POST /draft-chapter-idea { gameNid, mode: "next" }       │
└──────────────────────┬───────────────────────────────────────────┘
                       ▼
┌──────────────────────────────────────────────────────────────────┐
│ Сервер: genChapterIdea() — ОДИН LLM-вызов, только ChapterIdea    │
│         БЕЗ уровня, юнитов, событий, портретов, музыки           │
│         Возвращает: { draftText, chapterNumber, rawIdea }        │
└──────────────────────┬───────────────────────────────────────────┘
                       ▼
┌──────────────────────────────────────────────────────────────────┐
│ Шаг 3: Клиент заполняет textarea отформатированным текстом       │
│         (# Chapter N: Title, ## Intro, ## Battle, ## Boss, ...)  │
│         Пользователь редактирует как хочет                       │
└──────────────────────┬───────────────────────────────────────────┘
                       ▼
┌──────────────────────────────────────────────────────────────────┐
│ Шаг 4: Пользователь жмёт "Generate Chapter"                      │
│         POST /generate-next-chapter                              │
│         { gameNid, chapterPrompt: <edited text>, targetLanguage }│
└──────────────────────┬───────────────────────────────────────────┘
                       ▼
┌──────────────────────────────────────────────────────────────────┐
│ Сервер: полная генерация через genChapter()                      │
│   → genChapterIdea использует chapterPrompt как PRIMARY BLUEPRINT│
│   → createUnitDatas, chooseMapAndMusic, batchGenerateNarrative   │
│   → writeChapter → run-game                                      │
└──────────────────────────────────────────────────────────────────┘
```

### Ключевые правила для `chapterPrompt`

- **НЕ пересказывается** в тексте главы — AI следует ему молча, как будто это её собственный план
- **PRIMARY BLUEPRINT** — AI не должен заменять пользовательскую идею своей
- Допустимые отклонения: только для исправления логических противоречий с миром или заполнения пробелов

---

## 🗄️ База данных (SQLite)

**Файл:** `server/db/games.ts`

### Таблица `games`

```json
{
  "nid": "orc-warlord-cycle",
  "title": "Цикл Орочьего Варлорда",
  "directory": "_orc-warlord-cycle.ltproj",
  "description": "A comedic tactical RPG set in the Warhammer 40k wilderness...",
  "narrativeOverview": "История рассказывает о карьерном пути орка во вселенной Warhammer 40k — от споры до Варлорда...",
  "tone": "Comedic, Epic Adventure, Wilderness",
  "chapters": [Chapter, Chapter, ...],
  "characters": [Character, ...],
  "usedPortraits": ["Ephraim", "Franz", "orc_portrait_gba", ...],
  "deadCharacters": [{characterNid, firstName, chapter, cause}],
  "worldSummary": "...",
  "initialGameIdea": {...},
  "previousChapterMusic": "...",
  "createdAt": "2026-12-07T10:00:00Z"
}
```

**Поле `narrativeOverview` (новое):**

- Полное описание концепта игры, введённое пользователем
- Используется как источник правды для `genWorldSummary` и `genInitialGameIdea`
- Отображается на `GameDetailPage` в блоке "Story Overview"
- Хранится в БД как TEXT-колонка `narrative_overview`

**Поле `nid` vs `title`:**

- `nid` (и путь `directory`) создаётся из `originalTitle` (английского) через `sluggify()` — чтобы избежать проблем с
  кириллицей
- `title` хранится в выбранном пользователем языке и отображается в UI

---

## 📊 Ключевые типы (TypeScript)

```typescript
// server/types/portraits/portrait-metadata.ts (zod schema)
interface PortraitMetadata {
  originalName: string;
  gender: "male" | "female";
  age: "child" | "young adult" | "mature adult" | "elderly";
  species?: string;              // Вид существа ("orc", "goblin", "human")
  skinColor?: string;            // Цвет кожи ("green")
  hairColor: string;
  eyeColor: string;
  vibe: string;                  // "mysterious, regal, enigmatic"
  clothing: string;
  headgear?: string;
  facialHair?: string;
  accessories?: string;
  distinctiveFeatures?: string;  // Отличительные черты ("tusks, pointed ears")
  blinkingOffset: [number, number];
  smilingOffset: [number, number];
}

// CharacterIdea (сгенерированная AI)
interface CharacterIdea {
  firstName: string;
  fullName?: string;
  gender: "male" | "female";
  age?: string;
  personality?: string;
  role?: string;
  physicalDescription?: string;
  firstSeenAs?: "ally" | "allied NPC" | "enemy non-boss" | "boss" | "non-playable character";
  affinity?: string;         // Fire, Wind, Thunder, Anima, Light, Dark
  classDirection?: string;
  deathQuote?: string;
}

// UnitData (данные юнита в Lex Talionis)
interface UnitData {
  nid: string;
  name?: string;
  klass?: string;
  faction?: string;
  level?: number;
  portrait_nid?: string;     // Имя файла портрета (источник правды, как в units.json)
  starting_items?: [string, boolean][];
  starting_skills?: string[];
  bases?: any;
  growths?: any;
}

// Character (финальный, с портретом и unit-данными)
interface Character {
  characterIdea: CharacterIdea;
  unitData: UnitData;
  portraitMetadata: PortraitMetadata;
  introducedInChapter?: number;
}

// Game (полная сущность игры)
interface Game {
  nid: string;
  title: string;
  directory: string;
  description: string;
  narrativeOverview?: string;   // 🆕 Полный концепт игры
  tone: string;
  chapters: Chapter[];
  characters: Character[];
  usedPortraits: string[];
  deadCharacters?: DeadCharacterRecord[];
  worldSummary?: WorldSummary;
  initialGameIdea?: InitialGameIdea;
  previousChapterMusic?: string[][];
}

// GenChapterParams (параметры оркестратора genChapter)
interface GenChapterParams {
  worldSummary: WorldSummary;
  initialGameIdea: InitialGameIdea;
  tone: string;
  chapterNumber: number;
  usedPortraitsSoFar?: string[];
  existingCharacters?: Character[];
  existingChapters?: Chapter[];
  allDeadCharacters?: DeadCharacterRecord[];
  newlyDeadThisChapter?: DeadCharacterRecord[];
  choiceQuestion?: string;
  playerChoice?: string;
  onProgress?: ProgressCallback;
  previousChapterMusic?: string[][];
  chapterPrompt?: string;       // 🆕 Концепт главы от пользователя
}
```

---

## 🎮 Incomplete Games System

**Игра считается incomplete, если `chapters.length === 0`.**

Различаются **два типа** incomplete состояния:

| Тип | Условие | Цвет | Отображение |
|-----|---------|------|-------------|
| **Interrupted** | `!worldSummary \|\| !initialGameIdea` | 🟡 Жёлтый | "Incomplete — creation was interrupted" + кнопка **Resume Creation** |
| **Awaiting first chapter** | `!!worldSummary && !!initialGameIdea` | 🔵 Синий | "Ready — generate first chapter to play" + кнопка **Generate Prologue** |

### UI отображение:

| Локация | Interrupted | Awaiting first chapter |
|---------|-------------|------------------------|
| `games-grid.tsx` | Янтарный текст под карточкой | Синий текст под карточкой |
| `GameDetailActions.tsx` | Блок AlertCircle (amber) + Resume Creation | Блок Sparkles (blue) + Generate Prologue |
| `NewGameModal.tsx` | — | Описание: "...you'll generate the first chapter separately" |

### Checkpoints (сохраняются в БД):

1. `worldSummary` после CREATE_WORLD
2. `previousChapterMusic` после DESIGN_WORLD_MAP
3. `initialGameIdea` после GENERATE_STORYLINE

При resume сервер пропускает шаги с уже заполненными checkpoint'ами.

### Polling создание игры (`useGameDetail.ts`):

Клиент считает создание **завершённым**, когда выполняется ЛЮБОЕ из:

- `res.game.chapters.length > 0` (устаревшие игры, созданные по старому flow)
- `!!initialGameIdea && !!worldSummary && chapters.length === 0` (Вариант B — мир готов, пролог ждёт)

---

## 👥 Characters Panel Grouping

| Секция | Цвет | Критерий |
|--------|------|----------|
| ⭐ Protagonist | Жёлтый | `unitData.nid === level.party` последней главы |
| 🟦 Main Party | Синий | `firstSeenAs === "ally"` |
| 🟩 Allies & NPCs | Зелёный | `firstSeenAs === "allied NPC"` или `"non-playable character"` |
| 🟥 Enemies & Bosses | Красный | `firstSeenAs === "boss"` или `"enemy non-boss"` |
| 💀 Fallen | Серый | Есть в `game.deadCharacters` |

**5-level fallback для Protagonist:**

1. `level.party` из последней главы
2. Первый `ally` в `chapters[0].newCharacters`
3. Первый `ally` среди всех персонажей
4. Первый из `initialGameIdea.characterIdeas`
5. Первый персонаж в списке

---

## 🌐 Slug / NID: обработка не-ASCII названий

**Проблема:** функция `sluggify()` удаляет все не-ASCII символы (кириллица, иероглифы), оставляя только латиницу и
цифры. Если передать русский title `"Цикл Орочьего Варлорда"`, slug получится `"-"`, что приводит к некорректному NID
`_-` и ошибкам при запросах.

**Решение:** клиент передаёт **два названия** в `/create-game`:

- `title` — для отображения в UI (может быть на любом языке)
- `originalTitle` — английское, для slug/NID/пути проекта

**Файл:** `server/game-engine-io/initialize-project.ts`

```typescript
const projectSlug = sluggify(originalTitle || title);
const projectNid = projectSlug;
const newProjectNameEndingInDotLtProj = `_${projectSlug}.ltproj`;
```

---

## 🚀 Запуск проекта

### Терминал 1 — Backend (Deno)

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno task server
# Автоперезагрузка при изменении файлов (--watch)
```

### Терминал 2 — Frontend (Vite)

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npm run dev
# HMR + http://localhost:5173
```

### Терминал 3 — Mantella Proxy (LLM + Embeddings)

```powershell
cd P:\Users\Alexey\Desktop\mantella_deepseek
python main.py
# Flask на http://127.0.0.1:5000 (chat/completions + embeddings)
```

---

## 📝 Логи

**Backend логи:** `server/_logs/ltproj/0.log` (pretty-print JSON)

**Чтение логов:**

```powershell
python C:\fe-infinity-lt-clone\read-logs.py "portrait,fallback,embedding,error" 30
```

**Фильтры:** `portrait`, `fallback`, `embedding`, `error`, `similarity`, `chapter`

---

## ⚙️ Конфигурация embedding

**Файл:** `server/vector-db/create-embedding.ts`

```typescript
const localClient = new OpenAI({
  baseURL: Deno.env.get("EMBEDDING_BASE_URL") ?? "http://127.0.0.1:5000/v1",
  apiKey: Deno.env.get("EMBEDDING_API_KEY") ?? "dummy-key-for-local-proxy",
});
```

---

## 📦 Размеры seed-data файлов (для справки)

| Файл | Размер | Описание |
|------|--------|----------|
| `items.json` | 36 KB | Предметы инвентаря + векторы |
| `maps.json` | 4.8 MB | Карты мира + векторы |
| `music.json` | 6.2 MB | Музыкальные треки + векторы |
| `portraits-female.json` | 7.6 MB | ~100 женских портретов + векторы |
| `portraits-male.json` | 11.7 MB | ~100 мужских портретов + векторы |
| `scene-backgrounds.json` | 18.6 MB | Фоны сцен + векторы |

**Общий размер seed-data:** ~49 MB

---

## 🆕 Последние изменения

| Что | Где | Зачем |
|-----|-----|-------|
| **Вариант B: двухфазное создание игры** | `create-game.ts`, `create-next-chapter.ts`, `useGameDetail.ts` | Игра создаётся БЕЗ пролога; пролог генерируется отдельным кликом через тот же механизм что и следующие главы |
| **Два типа incomplete** | `games-grid.tsx`, `GameDetailActions.tsx` | Различение "создание прервано" (amber) vs "ожидание пролога" (blue) с разными действиями |
| **Двухшаговый chapter prompt** | `draft-chapter-idea.ts` + `ChapterPromptDialog.tsx` | Пользователь сначала видит AI-сгенерированный концепт главы, редактирует его, затем запускает полную генерацию |
| **`narrativeOverview`** | `Game`, `create-game.ts`, `create-story.tsx`, `GameDetailPage.tsx` | Полное описание концепта игры сохраняется в БД и используется как источник правды для `genWorldSummary` и `genInitialGameIdea` |
| **`originalTitle` для slug** | `create-game.ts`, `initialize-project.ts` | NID/путь проекта строятся из английского названия, чтобы не было проблем с кириллицей |
| **Chapter prompt в `genChapterIdea`** | `gen-chapter-idea.ts`, `gen-chapter.ts` | Пользовательский концепт главы используется как PRIMARY BLUEPRINT без пересказа |
| **Fire-and-forget spawn** | `server/run-game.ts`, `server/run-editor.ts` | Запуск Lex Talionis / LT Maker не блокирует UI |
| **Unit portrait resolution** | `CharactersPanel.tsx` → `get-portrait.ts` | Сайт читает `portrait_nid` из `units.json` как игра — синхронизация портретов |
| **Server-side portraits cropping** | `server/routes/get-portrait.ts` | Кроп атласа 128×112 → 96×80 через imagescript, совпадает с рендером Lex Talionis |
| **PortraitImage component** | `client/src/components/ui/portrait-image.tsx` | Единая обёртка с fallback-иконкой при отсутствии URL |
| **Cache-busting `?v=timestamp`** | `CharactersPanel.tsx` | Гарантирует свежий запрос после hard-refresh |
| **UnitData.portrait_nid** | `client/src/types/game.ts` | Поле — источник правды для имени файла портрета |
| **Deterministic portrait scoring** | `server/ai/score-portrait-match.ts` | Эвристический скоринг по виду, возрасту, цветам, вайбу и чертам перед LLM-выбором |
| **Monster portrait metadata** | `portrait-metadata.json` | Поля `species`, `skinColor`, `distinctiveFeatures` для orc/goblin портретов |
| **Monster portrait tests** | `server/ai/test-monster-portraits.ts` | Скрипт для валидации корректного подбора портретов монстров |
| **Отдельные шаги loader для game/chapter** | `chapter-generator-loader.tsx` | 8 шагов для создания мира vs 17 шагов для генерации главы |
| **Resume Game flow** | `create-game.ts`, `GameDetailActions.tsx` | Кнопка Resume для прерванных игр — пропускает уже сохранённые checkpoint'ы |