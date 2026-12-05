# FE Infinity LT Clone - Структура Проекта

## Обзор

FE Infinity LT Clone - это система для автоматической генерации тактических RPG игр в стиле Fire Emblem с использованием AI. Проект состоит из трех основных компонентов: frontend (React), backend (Deno) и game engine (Python/Lex Talionis).

## Архитектура

```

┌─────────────────┐
│ Frontend │ React/TypeScript
│ Port: 5173 │  http://localhost:5173
└────────┬────────┘
│ HTTP API
│
┌────────▼────────┐
│ Backend │ Deno/TypeScript
│ Port: 8000 │  http://localhost:8000
└────────┬────────┘
│ File System
│
┌────────▼────────┐
│ Game Engine │ Python (Lex Talionis)
│ lt-maker-fork │
└─────────────────┘

```

## Структура Файлов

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
│ │ └── NewGameModal.tsx # Модалка создания игры
│ ├── components/
│ │ ├── ui/ # Базовые UI компоненты (Button, Input, etc.)
│ │ ├── magicui/ # Анимации и эффекты
│ │ └── settings/ # Компоненты настроек
│ ├── lib/
│ │ ├── api-call.ts # HTTP клиент для API
│ │ ├── use-generation-progress.ts # Хук для отслеживания прогресса
│ │ └── game-ideas.ts # Пресеты игровых идей
│ └── types/
│ └── game.ts # Общие типы
├── package.json
└── vite.config.ts

```

**Ключевые файлы:**
- `src/routes/create-story.tsx` - UI для создания игры с выбором языка перевода
- `src/routes/game-detail-page/components/GameDetailActions.tsx` - кнопки Play, Generate Next Chapter, Translate

### Backend (`C:\fe-infinity-lt-clone\fe-infinity-lt\server\`)

```

server/
├── routes/
│ ├── index.ts # Главный роутер
│ ├── create-game.ts # POST /create-game
│ ├── generate-next-chapter.ts # POST /generate-next-chapter
│ ├── translate-locale.ts # POST /translate-locale
│ ├── translate-json.ts # POST /translate-json
│ └── generation-progress.ts # GET /generation-progress
├── ai/
│ ├── gen-game-idea.ts # Генерация идеи игры через LLM
│ ├── gen-world-summary.ts # Генерация описания мира
│ ├── gen-chapter.ts # Генерация главы
│ ├── gen-initial-game-idea.ts # Генерация начальной концепции
│ ├── translate-strings.ts # Пакетный перевод строк
│ ├── translate-locale.ts # Перевод .pot файлов
│ ├── choose-top-level-music.ts # Выбор музыки
│ └── events/
│ ├── gen-intro-event.ts # Генерация вступительного события
│ ├── gen-outro-event.ts # Генерация финального события
│ └── convert-ai-event-to-event.ts # Конвертация AI событий
├── game-engine-io/
│ ├── write-chapter/
│ │ └── write-chapter.ts # Запись главы в проект
│ └── read-or-create-json.ts # Чтение/создание JSON файлов
├── types/
│ ├── events/
│ │ └── event.ts # Тип Event с _translations
│ ├── game.ts # Тип Game
│ └── chapter.ts # Тип Chapter
├── db/
│ └── games.ts # База данных игр (SQLite)
├── create-next-chapter.ts # Основная логика создания главы
└── main.ts # Точка входа сервера

```

**Ключевые файлы:**
- `routes/create-game.ts` - создание новой игры с опциональным переводом
- `create-next-chapter.ts` - генерация следующей главы с переводом
- `ai/translate-strings.ts` - функция `translateStrings()` для пакетного перевода

### Game Engine (`C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\`)

```

lt-maker-fork/
├── _orcish-spore-saga.ltproj/ # Пример проекта игры
│ ├── game_data/
│ │ ├── events.json # События глав (диалоги, сцены)
│ │ ├── units.json # Юниты (персонажи, враги)
│ │ ├── items.json # Предметы (оружие, зелья)
│ │ ├── skills.json # Навыки
│ │ ├── classes.json # Классы персонажей
│ │ ├── weapons.json # Оружие
│ │ ├── terrain.json # Местность
│ │ ├── levels.json # Уровни
│ │ ├── factions.json # Фракции
│ │ ├── translations.json # Переводы UI
│ │ └── *.json.bak # Бэкапы оригинальных файлов
│ └── resources/
│ ├── fonts/
│ └── portraits/
├── locale/
│ ├── base.pot # Шаблон переводов
│ └── ru/
│ └── LC_MESSAGES/
│ ├── messages.po # Русский перевод
│ └── messages.mo # Скомпилированный перевод
└── translate_project.py # Python скрипт перевода

```

## API Endpoints

### POST /create-game
Создание новой игры.

**Request:**
```json
{
  "gameName": "Orcish Spore Saga",
  "tags": ["dark fantasy", "epic adventure"],
  "targetLanguage": "ru"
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

### POST /generate-next-chapter

Генерация следующей главы для существующей игры.

**Request:**

```json
{
  "projectName": "_orcish-spore-saga.ltproj",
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
  "message": "Translation completed"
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

## Схема Данных

### Event (событие главы)

```typescript
interface Event {
  name: string;
  trigger: "level_start" | "combat_end" | "unit_death";
  level_nid: string;
  priority: number;
  _source: string[];                    // Оригинальные команды (английский)
  _translations?: {                     // Переводы по языкам
    [lang: string]: string[];           // Например, "ru": ["speak;Bram;Привет!"]
  };
}
```

**Формат команд в `_source`:**

- `speak;Speaker;Text` - диалог персонажа
- `narrate;Text` - текст рассказчика
- `message;Text` - системное сообщение
- `choice;ID;Question;Option1,Option2,Option3` - выбор игрока
- `add_portrait;Speaker;Position` - показать портрет
- `remove_portrait;Speaker` - убрать портрет

**Пример:**

```json
{
  "name": "intro_scene",
  "trigger": "level_start",
  "level_nid": "chapter1",
  "priority": 1,
  "_source": [
    "add_portrait;Bram;Left",
    "speak;Bram;Hello, adventurer!",
    "narrate;The orc looks at you with curiosity.",
    "choice;greet;How do you respond?;Hello!|Ignore|Attack"
  ],
  "_translations": {
    "ru": [
      "add_portrait;Bram;Left",
      "speak;Bram;Привет, искатель приключений!",
      "narrate;Орк с любопытством смотрит на вас.",
      "choice;greet;Как вы ответите?;Привет!|Игнорировать|Атаковать"
    ]
  }
}
```

### Game (игра)

```typescript
interface Game {
  nid: string;                          // Уникальный идентификатор
  name: string;                         // Название игры
  directory: string;                    // Путь к проекту (.ltproj)
  chapters: Chapter[];                  // Список глав
  createdAt: string;                    // Дата создания
  updatedAt: string;                    // Дата обновления
}
```

### Chapter (глава)

```typescript
interface Chapter {
  number: number;                       // Номер главы (0 = пролог)
  title: string;                        // Название главы
  events: Event[];                      // События главы
  music: string[];                      // Треки музыки
  background: string;                   // Фоновое изображение
}
```

## Процесс Генерации Главы

1. **Frontend** вызывает `POST /generate-next-chapter` с `targetLanguage`
2. **Backend** запускает `createNextChapter()` в фоне
3. **AI генерация:**
    - `genChapter()` создает структуру главы через LLM
    - `genIntroEvent()` генерирует вступительный диалог
    - `genOutroEvent()` генерирует финальный диалог
4. **Перевод:**
    - Извлекаются все текстовые строки из событий
    - `translateStrings()` отправляет их в LLM для перевода
    - Переводы сохраняются в `_translations[lang]`
5. **Запись:**
    - `writeChapter()` записывает события в `events.json`
    - Обновляются `units.json`, `items.json` и другие файлы
6. **Frontend** опрашивает `/generation-progress` для отображения прогресса

## Двуязычная Генерация

Когда `targetLanguage` указан:

1. LLM генерирует оригинальные команды на английском в `_source`
2. Python скрипт `translate_project.py` переводит диалоги
3. Переводы сохраняются в `_translations[lang]` рядом с оригиналом
4. Движок Lex Talionis использует `_source` для отображения текста
5. Frontend может отображать оба варианта для сравнения

**Пример:**

```json
{
  "_source": ["speak;Bram;My head feels like it's full of compost."],
  "_translations": {
    "ru": ["speak;Bram;Угх... голова словно набита компостом."]
  }
}
```

## Разработка

### Запуск Frontend

```bash
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npm run dev
```

Открыть: http://localhost:5173

### Запуск Backend

```bash
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno run --allow-all main.ts
```

API доступен на: http://localhost:8000

### Проверка Данных

```powershell
# Просмотр событий главы
Get-Content "C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\_orcish-spore-saga.ltproj\game_data\events.json" | ConvertFrom-Json

# Поиск переведенных строк
Select-String -Path "*.json" -Pattern "_translations" -Recurse
```

## Известные Проблемы и Решения

1. **Прерывание перевода**: LLM иногда обрезает длинные тексты
    - Решение: разбивать на батчи по 20 строк

2. **Кривая грамматика**: перевод теряет контекст
    - Решение: передавать больше контекста в промпт

3. **Разрывы строк**: `|` для переносов ставится в случайных местах
    - Решение: постобработка с учетом длины строк

## Дальнейшие Улучшения

- [ ] UI переключатель для отображения оригинала и перевода рядом
- [ ] Кэширование переводов для ускорения генерации
- [ ] Редактор переводов в UI
- [ ] Экспорт/импорт переводов в CSV
- [ ] Поддержка множественных языков одновременно
- [ ] Автоматическое определение качества перевода

---

**Версия:** 1.0  
**Дата:** 2026-12-05  
**Автор:** AI Assistant