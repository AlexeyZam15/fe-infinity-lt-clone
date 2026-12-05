### Frontend (`C:\fe-infinity-lt-clone\fe-infinity-lt\client\`)

```

client/
├── src/
│ ├── routes/
│ │ ├── create-story.tsx # Страница создания новой игры
│ │ ├── home-page.tsx # Главная страница
│ │ ├── settings-page.tsx # Настройки
│ │ └── game-detail-page/
│ │ ├── GameDetailPage.tsx # Страница деталей игры
│ │ ├── useGameDetail.ts # Хук для управления состоянием
│ │ ├── types.ts # TypeScript типы
│ │ └── components/
│ │ ├── GameDetailActions.tsx # UI кнопок действий
│ │ ├── GameDetailHeader.tsx # Заголовок страницы
│ │ ├── NewGameModal.tsx # Модалка создания игры
│ │ ├── ConfirmDialogs.tsx # Диалоги подтверждения
│ │ ├── ChapterGenerationModal.tsx # Модалка прогресса генерации
│ │ └── FixGameBugsDialog.tsx # Диалог автопочинки
│ ├── components/
│ │ ├── ui/
│ │ │ ├── games-grid.tsx # Сетка карточек игр
│ │ │ ├── game-idea-selector.tsx # Выбор идеи игры
│ │ │ └── ... # Другие UI компоненты
│ │ ├── magicui/ # Анимации и эффекты
│ │ └── settings/ # Компоненты настроек
│ ├── lib/
│ │ ├── api-call.ts # HTTP клиент для API
│ │ ├── use-generation-progress.ts # Хук для отслеживания прогресса
│ │ ├── asset-path.ts # Функции для путей к ассетам
│ │ └── game-ideas.ts # Пресеты игровых идей
│ └── types/
│ └── game.ts # Общие типы
├── package.json
└── vite.config.ts

```

**Ключевые файлы:**
- `src/routes/home-page.tsx` - главная страница с сеткой игр
- `src/components/ui/games-grid.tsx` - рендеринг карточек игр (включая incomplete)
- `src/routes/game-detail-page/useGameDetail.ts` - хук со всей логикой управления игрой
- `src/routes/game-detail-page/components/GameDetailActions.tsx` - кнопки Play, Generate, Delete и т.д.
- `src/lib/use-generation-progress.ts` - хуки `useGenerationProgress` и `useGameCreationProgress` для polling прогресса

---

### 2. **Полный список API Endpoints**

## API Endpoints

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
    "createdAt": "2026-12-06T10:00:00Z"
  }
}
```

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

### 3. **Раздел "Логика работы с Incomplete играми"**

## Логика работы с Incomplete играми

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

### 4. **Раздел "Типы и State Management"**

## Типы и State Management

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
  dialogOpen: boolean;                    // Подтверждение удаления
  confirmNextChapterOpen: boolean;        // Подтверждение генерации
  confirmRegenerateOpen: boolean;         // Подтверждение перегенерации
  generatingChapterModalOpen: boolean;    // Модалка прогресса
  generationError: string | null;
  oldChapterCount: number | null;
  deletingFailedGame: boolean;
  fixGameBugsModalOpen: boolean;
  selectedLanguage: string;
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

- `handlePlay()` - запуск игры
- `handleGenerateNextChapter()` - открытие модалки подтверждения генерации
- `handleConfirmNextChapter()` - запуск генерации после подтверждения
- `handleConfirmDelete()` - удаление игры
- `handleAutoRepair()` - автопочинка через AI
- `handleTranslateLocale()` - перевод UI строк
- `handleResumeCreation()` - возобновление создания incomplete игры (POST `/resume-game`)

**Polling логика:**

- При открытии модалки создания → polling `/game-creation-progress` каждую 1 сек (через `useGameCreationProgress`)
- Параллельно polling `/games/${nid}` каждые 3 сек для проверки завершения (появление глав)
- При запуске генерации → polling каждые 3 сек для проверки новых глав

---

### 5. **Обновить раздел "Backend структура"**

### Backend (`C:\fe-infinity-lt-clone\fe-infinity-lt\server\`)

```
server/
├── routes/
│   ├── index.ts                          # Главный роутер
│   ├── create-game.ts                    # POST /create-game и /resume-game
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
│   ├── repair-game.ts                    # AI анализ и починка багов
│   ├── level/
│   │   └── unit-placement/
│   │       ├── gen-boss-and-player-and-recruitable-unit-coords.ts  # Генерация координат с валидацией границ карты
│   │       ├── assemble-unit-placement.ts                          # Сборка финального размещения юнитов
│   │       ├── correct-unit-placement.ts                           # Коррекция невалидных позиций
│   │       ├── get-player-unit-placement.ts                        # Размещение игрока в регионе
│   │       └── get-terrain-grid-size.ts                            # Получение размеров карты
│   └── events/
│       ├── gen-intro-event.ts            # Генерация вступительного события
│       ├── gen-outro-event.ts            # Генерация финального события
│       └── convert-ai-event-to-event.ts
├── map-region-processing/
│   ├── get-houses-and-villages-for-map.ts
│   └── get-house-and-village-events-and-regions.ts  # Использует batch генерацию диалогов
├── game-engine-io/
│   ├── write-chapter/
│   │   └── write-chapter.ts              # Запись главы в проект
│   └── read-or-create-json.ts            # Чтение/создание JSON файлов
├── types/
│   ├── events/
│   │   └── event.ts                      # Тип Event с _translations
│   ├── game.ts                           # Тип Game
│   └── chapter.ts                        # Тип Chapter
├── db/
│   └── games.ts                          # База данных игр (SQLite)
├── create-next-chapter.ts                # Основная логика создания главы
└── main.ts                               # Точка входа сервера
```

**Ключевые файлы:**

- `routes/create-game.ts` - создание новой игры с checkpoint'ами и resume логикой
- `routes/generation-progress.ts` - endpoints прогресса (возвращает `null` вместо фейковых объектов)
- `create-next-chapter.ts` - генерация следующей главы с переводом
- `ai/gen-villager-dialogues-batch.ts` - batch генерация диалогов villagers (экономия ~75% токенов)
- `ai/translate-strings.ts` - функция `translateStrings()` для пакетного перевода
- `ai/repair-game.ts` - AI анализ и починка багов проекта
- `ai/level/unit-placement/gen-boss-and-player-and-recruitable-unit-coords.ts` - генерация координат с валидацией и
  clamping

---

### 6. **Обновить дату и версию**

---

**Версия:** 1.2  
**Дата:** 2026-12-06  
**Автор:** AI Assistant

**Изменения в версии 1.2:**

- ✨ Добавлен `POST /resume-game` endpoint для возобновления incomplete игр
- ✨ Добавлен `GET /game-creation-progress` endpoint (отдельный от `/generation-progress`)
- 🚀 Добавлен `gen-villager-dialogues-batch.ts` для batch генерации диалогов villagers (~75% экономия токенов)
- 🔧 Исправлен путь к Python в `run-editor.ts` (удалён неверный `/bin/`)
- 🔧 Добавлена валидация координат AI в `gen-boss-and-player-and-recruitable-unit-coords.ts` (clamp к границам карты)
- 🔧 `generation-progress.ts` теперь возвращает `null` вместо фейкового объекта при отсутствии прогресса
- 🔧 `generation-progress.ts` теперь возвращает ошибки создания через `getGameCreationError()`
- 🔧 Добавлена функция `handleResumeCreation` в `useGameDetail.ts`
- 🔧 Polling прогресса в `NewGameModal.tsx` теперь работает для `(isNew || isIncomplete)`
- 📝 Обновлена структура backend: добавлены `ai/level/unit-placement/` и `map-region-processing/`
- 📝 Добавлена документация по checkpoint системе для resume

**Изменения в версии 1.1:**

- Добавлена полная структура frontend компонентов
- Добавлены все API endpoints
- Добавлена документация по incomplete играм
- Добавлено описание типов и state management
- Обновлена структура backend