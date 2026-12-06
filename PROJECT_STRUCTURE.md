# Project Structure Documentation

## Root Directory Overview

```

C:\fe-infinity-lt-clone\fe-infinity-lt\
├── client/ # Frontend: React + Vite + TypeScript
├── server/ # Backend: Deno + TypeScript
├── electron/ # Electron-обёртка для десктопа
├── landing/ # Landing page (Next.js)
├── lt-maker-fork/ # Fork of LT Maker editor (Lex Talionis)
└── README.md

```

---

## 1. **Frontend (`client/`)** — React + Vite + TypeScript

```

client/
├── src/
│ ├── routes/
│ │ ├── home-page.tsx # Главная страница, сетка игр
│ │ ├── create-story.tsx # Форма создания новой игры
│ │ ├── settings-page.tsx # Настройки (API keys, тема)
│ │ └── game-detail-page/
│ │ ├── GameDetailPage.tsx # Страница деталей игры
│ │ ├── useGameDetail.ts # Хук управления состоянием игры
│ │ ├── types.ts # Локальные типы страницы
│ │ └── components/
│ │ ├── GameDetailHeader.tsx # Заголовок + обложка
│ │ ├── GameDetailActions.tsx # Кнопки: Play, Generate, Delete, Fix, Editor
│ │ ├── NewGameModal.tsx # Модалка прогресса создания игры
│ │ ├── ChapterGenerationModal.tsx # Модалка прогресса генерации главы
│ │ ├── ConfirmDialogs.tsx # Диалоги подтверждения (delete, regenerate)
│ │ ├── FixGameBugsDialog.tsx # Диалог автопочинки через AI
│ │ ├── CharactersPanel.tsx # Галерея персонажей с группировкой
│ │ └── CharacterDetailModal.tsx # Детальный просмотр персонажа
│ ├── components/
│ │ ├── ui/
│ │ │ ├── games-grid.tsx # Сетка карточек игр (+ incomplete)
│ │ │ ├── game-idea-selector.tsx # Выбор идеи игры
│ │ │ └── ...
│ │ ├── magicui/ # Анимации и эффекты
│ │ └── settings/
│ │ └── api-key-settings.tsx # Управление API-ключами
│ ├── lib/
│ │ ├── api-call.ts # HTTP-клиент с авторизацией
│ │ ├── use-generation-progress.ts # Хуки polling прогресса
│ │ ├── asset-path.ts # Функции путей к ассетам
│ │ └── game-ideas.ts # Пресеты игровых идей
│ ├── types/
│ │ └── game.ts # Общие типы (Character, PortraitMetadata, ...)
│ ├── App.tsx
│ └── main.tsx
├── package.json
├── vite.config.ts
└── tsconfig.json

```

### Ключевые фичи UI:

| Компонент | Функциональность |
|-----------|-----------------|
| `games-grid.tsx` | Отображает incomplete-игры с `opacity-60` и желтым предупреждением |
| `GameDetailActions.tsx` | Кнопки Play / Generate / Delete / Fix Bugs / Open in Editor / Translate |
| `CharactersPanel.tsx` | 5 цветных секций: Protagonist ⭐ / Main Party 🟦 / Allies 🟩 / Enemies 🟥 / Fallen 💀 |
| `CharacterDetailModal.tsx` | Полный просмотр: портрет, статистика, firstSeenAs, death quote |

---

## 2. **Backend (`server/`)** — Deno + TypeScript

```

server/
├── main.ts # Точка входа, старт HTTP-сервера
├── server.ts # Hono/Oak роутер
├── deno.json # Tasks: server, test
├── create-next-chapter.ts # Генерация следующей главы с переводом
├── _logs/ltproj/0.log # Структурированные логи (JSON)
│
├── routes/ # HTTP endpoints
│ ├── index.ts # Главный роутер
│ ├── create-game.ts # POST /create-game, POST /resume-game
│ ├── get-portrait.ts # GET /portraits/:name (PNG + 404 fallback)
│ ├── generate-next-chapter.ts # POST /generate-next-chapter
│ ├── regenerate-current-chapter.ts # POST /regenerate-current-chapter
│ ├── run-game.ts # POST /run-game (запуск Lex Talionis)
│ ├── run-editor.ts # POST /run-editor (LT Maker)
│ ├── delete-game.ts # POST /delete-game
│ ├── repair-game.ts # POST /repair-game (AI-автопочинка)
│ ├── translate-locale.ts # POST /translate-locale
│ ├── translate-json.ts # POST /translate-json
│ └── generation-progress.ts # GET /generation-progress, /game-creation-progress
│
├── ai/ # AI-логика (все LLM-запросы)
│ ├── gen-game-idea.ts # Генерация идеи игры
│ ├── gen-world-summary.ts # Генерация описания мира
│ ├── gen-chapter.ts # Генерация главы (оркестратор)
│ ├── gen-initial-game-idea.ts # Начальная концепция
│ ├── gen-villager-dialogue.ts # Один диалог жителя
│ ├── gen-villager-dialogues-batch.ts # 🚀 Batch диалогов (~75% экономии токенов)
│ ├── translate-strings.ts # Пакетный перевод строк
│ ├── translate-locale.ts # Перевод .pot файлов
│ ├── choose-top-level-music.ts # Выбор музыки топ-уровня
│ ├── choose-portrait.ts # Семантический подбор портрета (similarity)
│ ├── choose-portraits.ts # Batch подбор портретов для главы
│ ├── repair-game.ts # AI-анализ и починка багов
│ │
│ ├── gen-chapter/
│ │ ├── build-level.ts # Определение protagonistNid
│ │ └── build-new-characters.ts # Сборка Character[] с portraitMetadata
│ │
│ ├── level/
│ │ ├── assemble-level.ts # Принимает protagonistNid → level.party
│ │ └── unit-placement/
│ │ ├── gen-boss-and-player-and-recruitable-unit-coords.ts
│ │ ├── assemble-unit-placement.ts
│ │ ├── correct-unit-placement.ts
│ │ ├── get-player-unit-placement.ts
│ │ └── get-terrain-grid-size.ts
│ │
│ └── events/
│ ├── gen-intro-event.ts
│ ├── gen-outro-event.ts
│ └── convert-ai-event-to-event.ts
│
├── portrait-processing/ # Обработка портретов
│ ├── all-portrait-options.ts # 🔑 TypeScript массив PortraitMetadata[] (ИСТОЧНИК ПРАВДЫ)
│ ├── process-all-portraits.ts # Обработка всех PNG
│ ├── gen-portrait-metadata.ts # AI-извлечение метаданных из изображений
│ ├── replace-background-color-in-portraits.ts
│ ├── save-vectors-for-all-portraits.ts # Векторизация для similarity search
│ ├── auto-frame-portrait.ts # Авто-кадрирование
│ ├── extract-creators.ts # Извлечение авторов портретов
│ ├── manage-portrait-checkpoints.ts # Управление чекпоинтами
│ ├── portrait-metadata-checkpoint.ts # Кэширование метаданных
│ ├── get-all-portrait-paths.ts # Сканирование путей
│ ├── write-all-portrait-options.ts # Запись массива опций
│ ├── test-portrait-checkpoint.ts # Тесты чекпоинтов
│ └── test-write-all-portraits-to-test-game.ts
│
├── map-processing/ # Обработка карт
│ └── lib/
│ └── save-vectors-for-all-maps.ts # Векторизация карт
│
├── music-processing/ # Обработка музыки
│ └── save-vectors-for-songs.ts # Векторизация музыкальных треков
│
├── scene-background-processing/ # Обработка фонов сцен
│ └── save-vectors-for-all-scene-backgrounds.ts # Векторизация фонов
│
├── map-region-processing/ # Регионы карт (события деревень)
│ ├── get-houses-and-villages-for-map.ts
│ └── get-house-and-village-events-and-regions.ts
│
├── vector-db/ # Векторная БД для similarity search
│ ├── similarity-search.ts # API поиск (OpenAI embeddings)
│ ├── create-embedding.ts # HTTP → http://127.0.0.1:5000/v1/embeddings
│ ├── generate-and-store-vector.ts # Запись вектора в БД
│ ├── vector-store.ts # In-memory storage
│ ├── init.ts # Инициализация хранилища при старте
│ ├── init-electron.ts # Инициализация для Electron
│ ├── seed-vectors.ts # Seed-скрипт
│ ├── save-vectors-for-portraits.ts # Векторизация портретов
│ ├── save-vectors-for-items.ts # Векторизация предметов
│ ├── save-vectors-for-maps.ts # Векторизация карт
│ ├── save-vectors-for-music.ts # Векторизация музыки
│ ├── types/
│ │ └── vector-type.ts # Типы векторов
│ │
│ ├── data/ # 🔧 Runtime data (рабочие копии)
│ │ ├── portraits-male.json    (11.7 MB)
│ │ └── portraits-female.json  (7.6 MB)
│ │
│ └── seed-data/ # 📦 Seed data (исходники для git)
│ ├── items.json              (36 KB)    # Предметы инвентаря
│ ├── maps.json               (4.8 MB)   # Карты мира
│ ├── music.json              (6.2 MB)   # Музыкальные треки
│ ├── portraits-female.json   (7.6 MB)   # Женские портреты + векторы
│ ├── portraits-male.json     (11.7 MB)  # Мужские портреты + векторы
│ └── scene-backgrounds.json  (18.6 MB)  # Фоны сцен
│
├── data/ # 💾 Runtime данные и checkpoint'ы
│ └── portrait-checkpoints/
│ └── portrait-metadata.json (125 KB)    # Кэшированные метаданные всех портретов
│
├── game-engine-io/ # I/O для Lex Talionis
│ ├── write-chapter/write-chapter.ts
│ └── read-or-create-json.ts
│
├── types/ # Общие типы
│ ├── events/event.ts
│ ├── game.ts # Game, Chapter, ...
│ ├── chapter.ts
│ ├── character/character.ts # Character, CharacterIdea
│ └── portraits/portrait-metadata.ts # PortraitMetadata schema (zod)
│
├── db/
│ └── games.ts # SQLite база игр
│
├── lib/
│ ├── short-uuid.ts
│ └── current-logger.ts # Logger-контекст
│
├── assets/ # Все игровые ассеты (source of truth)
│ ├── portraits/ # ~200+ пользовательских PNG-портретов
│ ├── generic-portraits/ # Стандартные fallback (Man1, Woman1, OldMan1...)
│ ├── default-title-background/ # Фоновые изображения для заставок
│ ├── items/ # Иконки предметов (инвентарь, лут)
│ ├── maps/ # Карты игрового мира и сцен
│ ├── music/ # Музыкальные треки (OST, амбиент, боевая)
│ ├── scene-backgrounds/ # Фоны для диалоговых сцен и катсцен
│ ├── test/ # Тестовые ассеты для разработки
│ ├── tiled-tilesets/ # Тайлсеты в формате Tiled Map Editor (.tsx)
│ └── tilesets/ # Тайлсеты для уровней и карт (PNG)
│
└── create-next-chapter.ts # Генерация следующей главы с переводом

```

---

## 🎨 Портреты: 4-уровневая цепочка хранения описаний

### Pipeline работы с описаниями портретов:

```

1️⃣ ИСТОЧНИК ПРАВДЫ (TypeScript, человекочитаемый)
📄 server/portrait-processing/all-portrait-options.ts (114 KB)
└─ Массив PortraitMetadata[] с полями:
originalName, gender, age, hairColor, eyeColor, vibe,
clothing, headgear, accessories, blinkingOffset, smilingOffset
└─ Сюда добавляются новые портреты при разработке
└─ Используется для кодогенерации JSON файлов

           │
           ▼ OpenAI Embeddings API

2️⃣ CHECKPOINT (кэшированные AI-метаданные)
📄 server/data/portrait-checkpoints/portrait-metadata.json (125 KB)
└─ Результат AI-анализа всех PNG через gen-portrait-metadata.ts
└─ Управляется через portrait-metadata-checkpoint.ts
└─ Ускоряет повторные запуски (не нужно пересчитывать метаданные)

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
└─ Используются для поиска в реальном времени

```

### Как работает выбор портрета при генерации главы:

```typescript
// 1. AI генерирует CharacterIdea
const character = {
  firstName: "Aldric",
  physicalDescription: "старый мудрый маг в синей мантии с серебряной бородой"
};

// 2. choose-portrait.ts конвертирует описание в embedding-вектор
POST http://127.0.0.1:5000/v1/embeddings
{ input: character.physicalDescription }

// 3. similarity-search.ts ищет ближайший вектор среди ~200 портретов
const similar = await similaritySearch(embedding, "portraits-male");

// 4. Возвращается PortraitMetadata с наивысшим cosine similarity score
// → chosenPortraitName = "Raymond OC 2"
```

### Fallback-логика (если все top-5 портреты заняты):

1. Увеличить `limit` до 10, 20, 40, 50
2. Если `limit > 50` → взять случайный из `assets/generic-portraits/`

---

## 3. **Electron (`electron/`)** — Desktop-обёртка

```
electron/
├── main.js                                    # Electron main process
├── preload.js
└── api-key-manager.js                         # Менеджер API-ключей (localStorage)
```

---

## 4. **Landing (`landing/`)** — Next.js маркетинговая страница

```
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

```
lt-maker-fork/
├── default.ltproj/                            # Шаблон проекта по умолчанию
├── testing_proj.ltproj/                       # Тестовый проект
├── *.ltproj/                                  # Сгенерированные игровые проекты
└── resources/portraits/                       # Копии портретов для редактора
```

---

## 📡 API Endpoints (Backend)

### Games

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/games` | Список всех игр |
| `GET` | `/games/:nid` | Детали конкретной игры |
| `POST` | `/create-game` | Создание новой игры |
| `POST` | `/resume-game` | Возобновление incomplete игры |
| `POST` | `/generate-next-chapter` | Генерация следующей главы |
| `POST` | `/regenerate-current-chapter` | Перегенерация текущей главы |
| `POST` | `/delete-game` | Удаление игры |

### Game Actions

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/run-game` | Запуск в Lex Talionis |
| `POST` | `/run-editor` | Открытие в LT Maker |
| `POST` | `/repair-game` | AI-автопочинка багов |
| `POST` | `/translate-locale` | Перевод всех строк |
| `GET` | `/portraits/:name` | Отдача PNG портрета |

### Progress

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/generation-progress?gameNid=X` | Прогресс генерации главы |
| `GET` | `/game-creation-progress?gameNid=X` | Прогресс создания игры |

---

## 🧠 AI Pipeline: генерация игры

```
1. CREATE_WORLD           → gen-world-summary.ts
   └─ checkpoint: game.worldSummary

2. DESIGN_WORLD_MAP       → choose-top-level-music.ts
   └─ checkpoint: game.previousChapterMusic

3. GENERATE_STORYLINE     → gen-initial-game-idea.ts
   └─ checkpoint: game.initialGameIdea
   └─ includes: characterIdeas[]

4. BATCH_CHARACTERS       → choose-portraits.ts + build-new-characters.ts
   └─ выбирает портреты через similarity search
   └─ определяет firstSeenAs (ally/boss/NPC)

5. GENERATE_PROLOGUE      → gen-chapter.ts (chapter 0)
   └─ build-level.ts определяет protagonistNid
   └─ assemble-level.ts → level.party, level.roam_unit

6. NARRATIVE_EVENTS       → batchGenerateNarrativeEvents
   └─ intro/outro/recruitment/bossFight conversations
```

---

## 🗄️ База данных (SQLite)

**Файл:** `server/db/games.ts`

### Таблица `games`

```json
{
  "nid": "abc123",
  "title": "Orcish Spore Saga",
  "directory": "_orcish-spore-saga.ltproj",
  "chapters": [Chapter, Chapter, ...],
  "characters": [Character, ...],
  "usedPortraits": ["Ephraim", "Franz", ...],
  "deadCharacters": [{characterNid, firstName, chapter, cause}],
  "worldSummary": "...",
  "initialGameIdea": {...},
  "previousChapterMusic": "...",
  "createdAt": "2026-12-06T10:00:00Z"
}
```

---

## 📊 Ключевые типы (TypeScript)

```typescript
// server/types/portraits/portrait-metadata.ts (zod schema)
interface PortraitMetadata {
  originalName: string;
  gender: "male" | "female";
  age: "child" | "young adult" | "mature adult" | "elderly";
  hairColor: string;
  eyeColor: string;
  vibe: string;              // "mysterious, regal, enigmatic"
  clothing: string;
  headgear?: string;
  facialHair?: string;
  accessories?: string;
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

// Character (финальный, с портретом и unit-данными)
interface Character {
  characterIdea: CharacterIdea;
  unitData: UnitData;        // Lex Talionis unit definition
  portraitMetadata: PortraitMetadata;
  introducedInChapter?: number;
}
```

---

## 🎮 Incomplete Games System

**Игра считается incomplete, если `chapters.length === 0`.**

| Локация | Отображение |
|---------|-------------|
| `games-grid.tsx` | Полупрозрачная карточка + "Incomplete — creation was interrupted" |
| `GameDetailActions.tsx` | Желтый блок AlertCircle + кнопка "Resume Creation" |

**Checkpoints** (сохраняются в БД):

1. `worldSummary` после CREATE_WORLD
2. `previousChapterMusic` после DESIGN_WORLD_MAP
3. `initialGameIdea` после GENERATE_STORYLINE

При resume сервер пропускает шаги с уже заполненными checkpoint'ами.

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