client/
├── src/
│   ├── routes/
│   │   ├── create-story.tsx                  # Страница создания новой игры
│   │   ├── home-page.tsx                     # Главная страница
│   │   ├── settings-page.tsx                 # Настройки
│   │   └── game-detail-page/
│   │       ├── GameDetailPage.tsx            # Страница деталей игры
│   │       ├── useGameDetail.ts              # Хук для управления состоянием
│   │       ├── types.ts                      # TypeScript типы
│   │       └── components/
│   │           ├── GameDetailActions.tsx     # UI кнопок действий
│   │           ├── GameDetailHeader.tsx      # Заголовок страницы
│   │           ├── NewGameModal.tsx          # Модалка создания игры
│   │           ├── ConfirmDialogs.tsx        # Диалоги подтверждения
│   │           ├── ChapterGenerationModal.tsx # Модалка прогресса генерации
│   │           ├── FixGameBugsDialog.tsx     # Диалог автопочинки
│   │           ├── CharactersPanel.tsx       # 🆕 Галерея персонажей с группировкой
│   │           └── CharacterDetailModal.tsx  # 🆕 Модалка детального просмотра персонажа
│   ├── components/
│   │   ├── ui/
│   │   │   ├── games-grid.tsx                # Сетка карточек игр
│   │   │   ├── game-idea-selector.tsx        # Выбор идеи игры
│   │   │   └── ...                           # Другие UI компоненты
│   │   ├── magicui/                          # Анимации и эффекты
│   │   └── settings/                         # Компоненты настроек
│   ├── lib/
│   │   ├── api-call.ts                       # HTTP клиент для API
│   │   ├── use-generation-progress.ts        # Хук для отслеживания прогресса
│   │   ├── asset-path.ts                     # Функции для путей к ассетам
│   │   └── game-ideas.ts                     # Пресеты игровых идей
│   └── types/
│       └── game.ts                           # Общие типы (🆕 Character, PortraitMetadata)
├── package.json
└── vite.config.ts
```

**Ключевые файлы:**

- `src/routes/home-page.tsx` — главная страница с сеткой игр
- `src/components/ui/games-grid.tsx` — рендеринг карточек игр (включая incomplete)
- `src/routes/game-detail-page/useGameDetail.ts` — хук со всей логикой управления игрой
- `src/routes/game-detail-page/components/GameDetailActions.tsx` — кнопки Play, Generate, Delete и т.д.
- `src/routes/game-detail-page/components/CharactersPanel.tsx` — 🆕 галерея персонажей с умной группировкой и
  дедупликацией
- `src/routes/game-detail-page/components/CharacterDetailModal.tsx` — 🆕 детальная модалка персонажа
- `src/lib/use-generation-progress.ts` — хуки `useGenerationProgress` и `useGameCreationProgress` для polling прогресса

---

## 2. **Полный список API Endpoints**

### GET /games

Получение списка всех игр.

**Response:**

```json
{
  "success": true,
  "games": [
    {
      "nid": "abc123",
      "title": "Orcish Spore Saga",
      "directory": "_orcish-spore-saga.ltproj",
      "chapters": [...]
    }
  ]
}
```

### GET /games/:nid

Получение деталей конкретной игры.

**Response:**

```json
{
  "success": true,
  "game": {
    "nid": "abc123",
    "title": "Orcish Spore Saga",
    "directory": "_orcish-spore-saga.ltproj",
    "chapters": [...],
    "characters": [...],
    "usedPortraits": [...],
    "deadCharacters": [...],
    "createdAt": "2026-12-06T10:00:00Z"
  }
}
```

### 🆕 GET /portraits/:name

Отдача PNG-файла портрета персонажа. Используется UI для отображения портретов в галерее и модалке.

**Параметры:**

- `:name` — имя портрета (без расширения, URL-encoded)

**Response:**

- `200 OK` — `image/png` файл с `Cache-Control: public, max-age=31536000, immutable`
- `404` — прозрачный 1×1 PNG как fallback

**Безопасность:**

- Защита от directory traversal (`..`, `/`, `\`)
- Принудительное расширение `.png`

### POST /create-game

Создание новой игры.

**Request:**

```json
{
  "title": "Orcish Spore Saga",
  "description": "A dark fantasy adventure",
  "tone": "epic",
  "generateCustomImage": true
}
```

**Response:**

```json
{
  "success": true,
  "gameNid": "abc123",
  "message": "Game creation started"
}
```

### POST /resume-game

Возобновление создания incomplete игры (прерванной на раннем этапе). Использует checkpoint'ы для продолжения с того
места, где остановилось.

**Request:**

```json
{
  "gameNid": "abc123"
}
```

**Response:**

```json
{
  "success": true,
  "gameNid": "abc123",
  "message": "Resuming game creation"
}
```

### POST /generate-next-chapter

Генерация следующей главы для существующей игры.

**Request:**

```json
{
  "directory": "_orcish-spore-saga.ltproj",
  "gameNid": "abc123",
  "targetLanguage": "ru"
}
```

**Response:**

```json
{
  "success": true,
  "message": "Chapter generation started"
}
```

### POST /regenerate-current-chapter

Перегенерация текущей (последней) главы.

**Request:**

```json
{
  "directory": "_orcish-spore-saga.ltproj",
  "gameNid": "abc123"
}
```

### POST /run-game

Запуск игры в Lex Talionis.

**Request:**

```json
{
  "directory": "_orcish-spore-saga.ltproj"
}
```

### POST /run-editor

Открытие игры в LT Maker редакторе.

**Request:**

```json
{
  "projectName": "_orcish-spore-saga.ltproj"
}
```

### POST /delete-game

Удаление игры.

**Request:**

```json
{
  "nid": "abc123",
  "directory": "_orcish-spore-saga.ltproj"
}
```

### POST /repair-game

Автопочинка багов игры через AI.

**Request:**

```json
{
  "projectName": "_orcish-spore-saga.ltproj"
}
```

**Response:**

```json
{
  "success": true,
  "message": "Repair finished",
  "fixedItems": ["missing_event.json", "broken_unit.json"],
  "errors": []
}
```

### POST /translate-locale

Перевод всех строк игры на целевой язык.

**Request:**

```json
{
  "targetLocale": "ru"
}
```

**Response:**

```json
{
  "success": true,
  "translatedCount": 649,
  "message": "Translation completed",
  "poFilePath": "locale/ru/LC_MESSAGES/messages.po",
  "moFilePath": "locale/ru/LC_MESSAGES/messages.mo"
}
```

### GET /generation-progress

Получение прогресса генерации главы.

**Request:**

```
GET /generation-progress?gameNid=abc123
```

**Response:**

```json
{
  "step": 5,
  "message": "Generating intro dialogue",
  "total": 12
}
```

### GET /game-creation-progress

Получение прогресса создания игры. Возвращает `null` когда создание не запущено или завершено.

**Request:**

```
GET /game-creation-progress?gameNid=abc123
```

**Response (во время создания):**

```json
{
  "success": true,
  "progress": {
    "step": 3,
    "message": "Designing world map layout"
  }
}
```

**Response (при ошибке):**

```json
{
  "success": true,
  "progress": {
    "step": 0,
    "message": "Failed to generate world summary",
    "error": true
  }
}
```

**Response (создание не запущено/завершено):**

```json
{
  "success": true,
  "progress": null
}
```

---

## 3. **Раздел "Логика работы с Incomplete играми"**

Игра считается **incomplete** (незавершенной), если в ней нет глав:

```typescript
const isIncomplete = !game.chapters || game.chapters.length === 0;
```

### Определение в UI

**На главной странице (`games-grid.tsx`):**

- Incomplete игры отображаются с полупрозрачной картинкой (`opacity-60`)
- Добавляется желтый текст: "Incomplete — creation was interrupted"
- Карточка кликабельна и ведет на страницу деталей

**На странице деталей (`GameDetailActions.tsx`):**

- Отображается желтый блок-предупреждение с иконкой `AlertCircle`
- Кнопка **"Resume Creation"** вызывает `handleResumeCreation` → POST `/resume-game`
- Кнопки **Play** и **Generate Next Chapter** отключены
- Кнопки **Delete**, **Fix Bugs**, **Open in Editor** остаются доступными

### Flow работы с incomplete игрой

1. Пользователь создает игру → процесс прерывается → игра сохраняется с `chapters: []` и частичными checkpoint'ами (
   `worldSummary`, `initialGameIdea`, `previousChapterMusic`)
2. Пользователь видит карточку с пометкой "Incomplete" на главной странице
3. Кликает на карточку → открывается полная страница деталей
4. Видит предупреждение и может:
    - **Resume Creation** → вызывает `handleResumeCreation`:
        - Делает POST `/resume-game` с существующим `gameNid`
        - Сервер читает checkpoint'ы из БД и продолжает pipeline с пропуском завершённых шагов
        - Открывается модалка `NewGameModal` с polling `/game-creation-progress`
        - Polling работает для `(isNew || isIncomplete) && newGameModalOpen`
    - **Delete Game** → удалить недоделанную игру
    - **Fix Bugs** → попытаться починить проект
    - **Open in Editor** → открыть в LT Maker
5. После успешного завершения создания страница перезагружается и показывает полный UI

### Checkpoint система

Сервер сохраняет checkpoint'ы в БД на ключевых этапах создания:

| Этап | Поле в Game | Что сохраняется |
|------|-------------|-----------------|
| CREATE_WORLD | `worldSummary` | Описание игрового мира |
| DESIGN_WORLD_MAP | `previousChapterMusic` | Выбранная музыка топ-уровня |
| GENERATE_STORYLINE | `initialGameIdea` | Начальная концепция игры |

При resume сервер проверяет наличие этих полей и пропускает уже выполненные шаги.

---

## 4. **🆕 Раздел "Панель персонажей (Characters Panel)"**

Панель `CharactersPanel` отображается на странице деталей игры **только для завершённых игр** (не incomplete).
Показывает всех персонажей игры с группировкой по ролям, портретами и детальным просмотром.

### Группировка персонажей

Персонажи разделяются на 5 цветных секций:

| Секция | Цвет | Критерий |
|--------|------|----------|
| ⭐ **Protagonist** | Жёлтый | `unitData.nid === level.party` последней главы |
| 🟦 **Main Party** | Синий | `characterIdea.firstSeenAs === "ally"` |
| 🟩 **Allies & NPCs** | Зелёный | `firstSeenAs === "allied NPC"` или `"non-playable character"` |
| 🟥 **Enemies & Bosses** | Красный | `firstSeenAs === "boss"` или `"enemy non-boss"` |
| 💀 **Fallen** | Серый | Есть в массиве `game.deadCharacters` |

### Умное определение протагониста (5 уровней fallback)

Фронтенд использует каскад эвристик для определения главного героя:

```typescript
function detectProtagonistNid(characters, chapters, game) {
  // 1. level.party из последней главы (если реально есть в characters)
  if (characterNids.has(lastChapter.level.party)) return lastChapter.level.party;
  
  // 2. Первый "ally" из chapters[0].newCharacters (пролог)
  const firstAlly = chapters[0]?.newCharacters?.find(c => c.firstSeenAs === "ally");
  if (firstAlly) return firstAlly.nid;
  
  // 3. Первый "ally" среди всех персонажей
  const anyAlly = characters.find(c => c.firstSeenAs === "ally");
  if (anyAlly) return anyAlly.nid;
  
  // 4. Первый персонаж из initialGameIdea.characterIdeas
  if (game.initialGameIdea?.characterIdeas?.[0]) {
    return game.initialGameIdea.characterIdeas[0].firstName;
  }
  
  // 5. Крайний fallback — первый персонаж в списке
  return characters[0].nid;
}
```

### Дедупликация персонажей

На бэкенде возможен баг, когда один и тот же персонаж попадает в `game.characters` несколько раз (дубликаты между
главами). Фронтенд автоматически дедуплицирует:

```typescript
function deduplicateCharacters(characters) {
  const seen = new Set();
  return characters.filter((c) => {
    const nid = getUnitNid(c);
    if (!nid || seen.has(nid)) return false;
    seen.add(nid);
    return true;
  });
}
```

### Визуальные маркеры

- 👑 **Корона** на карточке и в модалке протагониста
- 🎨 **Цветная рамка** вокруг карточки в зависимости от роли
- 🏷️ **Бейдж "BOSS"** на вражеских боссах
- 💀 **Grayscale + плашка "Fallen"** на погибших персонажах
- 📜 **Полное имя** (`fullName`) под коротким именем в модалке (если отличается)

### Фильтры

- 🔍 **Поиск** по имени, классу, vibe, clothing, firstSeenAs
- ♂️♀️ **Фильтр по полу** (All / Male / Female)

---

## 5. **🆕 Раздел "Определение протагониста на бэкенде"**

При генерации каждой главы сервер определяет главного героя и записывает его nid в `level.party` и `level.roam_unit`.

### Файлы

| Файл | Назначение |
|------|-----------|
| `server/ai/gen-chapter/build-level.ts` | Определяет `protagonistNid` из живых персонажей |
| `server/ai/level/assemble-level.ts` | Принимает `protagonistNid` и записывает в `level.party` |

### Логика определения (в `build-level.ts`)

```typescript
const protagonistIdea =
  // 1. Первый "ally" среди всех живых player-персонажей
  allLivingPlayerCharacterIdeas.find(c => c.firstSeenAs === "ally") ??
  // 2. Первый "ally" среди новых персонажей
  newCharacterIdeas.find(c => c.firstSeenAs === "ally") ??
  // 3. Любой живой персонаж
  allLivingPlayerCharacterIdeas[0] ??
  // 4. Любой новый персонаж
  newCharacterIdeas[0];

const protagonistNid = protagonistIdea?.firstName ?? "Eirika";
```

### Передача в `assembleLevel`

```typescript
const level = assembleLevel({
  chapterIdea,
  chapterNumber,
  chosenMapName,
  units,
  playerPhaseMusic,
  enemyPhaseMusic,
  regions,
  protagonistNid,  // 🆕
});
```

### Результат в БД

У каждой сгенерированной главы теперь есть корректное поле:

```json
{
  "level": {
    "party": "Rook",        // nid протагониста (а не хардкод "Eirika")
    "roam_unit": "Rook",    // тот же nid для карты мира
    "roam": true,
    ...
  }
}
```

---

## 6. **Раздел "Типы и State Management"**

### LoadingAction

Типы действий, которые могут быть в процессе выполнения:

```typescript
type LoadingAction =
  | "play"           // Запуск игры
  | "generate"       // Генерация следующей главы
  | "regenerate"     // Перегенерация текущей главы
  | "delete"         // Удаление игры
  | "editor"         // Открытие в редакторе
  | "repair"         // Автопочинка
  | "translate"      // Перевод UI
  | "test";          // Тестовая генерация
```

### GameDetailState

Состояние страницы деталей игры:

```typescript
interface GameDetailState {
  data: { success: boolean; game?: Game; error?: string } | null;
  loading: boolean;
  creationError: string | null;
  loadingAction: LoadingAction | null;
  newGameModalOpen: boolean;
  dialogOpen: boolean;
  confirmNextChapterOpen: boolean;
  confirmRegenerateOpen: boolean;
  generatingChapterModalOpen: boolean;
  generationError: string | null;
  oldChapterCount: number | null;
  deletingFailedGame: boolean;
  fixGameBugsModalOpen: boolean;
  selectedLanguage: string;
}
```

### 🆕 Типы Character и PortraitMetadata (фронтенд)

```typescript
export type FirstSeenAs =
  | "ally"
  | "allied NPC"
  | "enemy non-boss"
  | "boss"
  | "non-playable character";

export interface PortraitMetadata {
  gender: string;
  age: string;
  hairColor: string;
  eyeColor: string;
  vibe: string;
  clothing: string;
  originalName: string;
  headgear?: string;
  facialHair?: string;
  accessories?: string;
  blinkingOffset: [number, number];
  smilingOffset: [number, number];
}

export interface CharacterIdea {
  firstName: string;
  fullName?: string;
  gender: "male" | "female";
  age?: string;
  personality?: string;
  role?: string;
  description?: string;
  backstory?: string;
  motivation?: string;
  firstSeenAs?: FirstSeenAs;
  affinity?: string;
  classDirection?: string;
  physicalDescription?: string;
  inGameDescription?: string;
  deathQuote?: string;
  [key: string]: any;
}

export interface Character {
  characterIdea: CharacterIdea;
  unitData: UnitData;
  portraitMetadata: PortraitMetadata;
  introducedInChapter?: number;
}

export interface DeadCharacterRecord {
  characterNid: string;
  firstName: string;
  chapter: number;
  cause?: string;
}
```

### Хук useGameDetail

Основной хук для управления состоянием страницы деталей игры:

**Возвращает:**

- `state` - текущее состояние
- `actions` - функции для изменения состояния
- `derived` - вычисляемые значения (`disabled`, `isNew`)
- `nid` - ID игры из URL

**Ключевые функции:**

- `handlePlay()` — запуск игры
- `handleGenerateNextChapter()` — открытие модалки подтверждения генерации
- `handleConfirmNextChapter()` — запуск генерации после подтверждения
- `handleConfirmDelete()` — удаление игры
- `handleAutoRepair()` — автопочинка через AI
- `handleTranslateLocale()` — перевод UI строк
- `handleResumeCreation()` — возобновление создания incomplete игры (POST `/resume-game`)

**Polling логика:**

- При открытии модалки создания → polling `/game-creation-progress` каждую 1 сек (через `useGameCreationProgress`)
- Параллельно polling `/games/${nid}` каждые 3 сек для проверки завершения (появление глав)
- При запуске генерации → polling каждые 3 сек для проверки новых глав

---

## 7. **Backend структура**

### Backend (`C:\fe-infinity-lt-clone\fe-infinity-lt\server\`)

```
server/
├── routes/
│   ├── index.ts                          # Главный роутер
│   ├── create-game.ts                    # POST /create-game и /resume-game
│   ├── get-portrait.ts                   # 🆕 GET /portraits/:name
│   ├── generate-next-chapter.ts          # POST /generate-next-chapter
│   ├── regenerate-current-chapter.ts     # POST /regenerate-current-chapter
│   ├── run-game.ts                       # POST /run-game
│   ├── run-editor.ts                     # POST /run-editor
│   ├── delete-game.ts                    # POST /delete-game
│   ├── repair-game.ts                    # POST /repair-game
│   ├── translate-locale.ts               # POST /translate-locale
│   ├── translate-json.ts                 # POST /translate-json
│   └── generation-progress.ts            # GET /generation-progress и /game-creation-progress
├── ai/
│   ├── gen-game-idea.ts                  # Генерация идеи игры через LLM
│   ├── gen-world-summary.ts              # Генерация описания мира
│   ├── gen-chapter.ts                    # Генерация главы
│   ├── gen-initial-game-idea.ts          # Генерация начальной концепции
│   ├── gen-villager-dialogue.ts          # Генерация одного диалога жителя
│   ├── gen-villager-dialogues-batch.ts   # 🚀 Batch генерация всех диалогов (~75% экономии токенов)
│   ├── translate-strings.ts              # Пакетный перевод строк
│   ├── translate-locale.ts               # Перевод .pot файлов
│   ├── choose-top-level-music.ts         # Выбор музыки
│   ├── choose-portrait.ts               # Семантический подбор портрета (similarity search)
│   ├── choose-portraits.ts              # Batch подбор портретов для всей главы
│   ├── repair-game.ts                    # AI анализ и починка багов
│   ├── gen-chapter/
│   │   ├── build-level.ts               # 🆕 Определение protagonistNid при сборке уровня
│   │   └── build-new-characters.ts      # Сборка Character[] с portraitMetadata
│   ├── level/
│   │   ├── assemble-level.ts            # 🆕 Принимает protagonistNid (было party: "Eirika")
│   │   └── unit-placement/
│   │       ├── gen-boss-and-player-and-recruitable-unit-coords.ts
│   │       ├── assemble-unit-placement.ts
│   │       ├── correct-unit-placement.ts
│   │       ├── get-player-unit-placement.ts
│   │       └── get-terrain-grid-size.ts
│   └── events/
│       ├── gen-intro-event.ts
│       ├── gen-outro-event.ts
│       └── convert-ai-event-to-event.ts
├── portrait-processing/
│   ├── all-portrait-options.ts          # Сгенерированный массив PortraitMetadata[]
│   ├── process-all-portraits.ts         # Обработка всех PNG из assets/portraits/
│   ├── gen-portrait-metadata.ts         # AI-извлечение метаданных
│   ├── replace-background-color-in-portraits.ts
│   ├── save-vectors-for-all-portraits.ts # Сохранение векторов в БД
│   └── portrait-metadata-checkpoint.ts  # Кэш метаданных
├── map-region-processing/
│   ├── get-houses-and-villages-for-map.ts
│   └── get-house-and-village-events-and-regions.ts
├── game-engine-io/
│   ├── write-chapter/
│   │   └── write-chapter.ts
│   └── read-or-create-json.ts
├── types/
│   ├── events/event.ts
│   ├── game.ts
│   ├── chapter.ts
│   ├── character/character.ts
│   └── portraits/portrait-metadata.ts
├── vector-db/
│   ├── similarity-search.ts              # Семантический поиск по векторам
│   ├── seed-data/portraits-male.json
│   └── seed-data/portraits-female.json
├── db/
│   └── games.ts                          # База данных игр (SQLite)
├── assets/
│   ├── portraits/                        # Все PNG портреты (источник правды)
│   └── generic-portraits/                # Стандартные Man1, Woman1, OldMan1...
├── create-next-chapter.ts
└── main.ts
```

**Ключевые файлы:**

- `routes/create-game.ts` — создание новой игры с checkpoint'ами и resume логикой
- `routes/get-portrait.ts` — 🆕 отдача PNG портретов по `GET /portraits/:name`
- `routes/generation-progress.ts` — endpoints прогресса (возвращает `null` вместо фейковых объектов)
- `create-next-chapter.ts` — генерация следующей главы с переводом
- `ai/gen-villager-dialogues-batch.ts` — batch генерация диалогов villagers (экономия ~75% токенов)
- `ai/choose-portrait.ts` — семантический подбор портрета через vector similarity search
- `ai/gen-chapter/build-level.ts` — 🆕 определение `protagonistNid` из живых player-персонажей
- `ai/level/assemble-level.ts` — 🆕 динамическая установка `party` и `roam_unit`
- `ai/translate-strings.ts` — функция `translateStrings()` для пакетного перевода
- `ai/repair-game.ts` — AI анализ и починка багов проекта
- `portrait-processing/all-portrait-options.ts` — полный пул портретов с AI-метаданными