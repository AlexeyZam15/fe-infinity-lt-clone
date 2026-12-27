## 📡 API Endpoints (Backend)

### Games

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/games` | Список игр |
| `GET` | `/games/:nid` | Детали (+ `creationError`, если создание упало) |
| `GET` | `/game-roster?directory=X.ltproj` | `{ units, classes, portraits }` — **статический импорт** в роутере |
| 🆕 `GET` | `/game-chapter-story?directory=X.ltproj` | Сценарий глав из живого `events.json` (читалка Chapter Story) |
| `POST` | `/create-game` | `title`, `originalTitle`, `description`, `narrativeOverview`, `universe`, `tone`, `targetLanguage` |
| `POST` | `/resume-game` | Возобновление incomplete по `gameNid`; пустой канон вселенной дозаливается детерминированно |
| `POST` | `/generate-next-chapter` | `{ directory, gameNid, chapterPrompt, targetLanguage, nonlinear? }` |
| `POST` | `/regenerate-current-chapter` | То же (снос уровня/событий/stub/suspend → createNextChapter) |
| `POST` | `/draft-chapter-idea` | `{ gameNid, mode, chapterPrompt?, targetLanguage?, feedback? }` → `{ draftText, draftTextOriginal, chapterNumber }` |
| `POST` | `/test-chapter-generation` | `{ gameNid }` |
| `POST` | `/delete-game` | Удаление игры |

### Game Actions

| Method | Path | Описание |
|--------|------|----------|
| `POST` | `/run-game` / `/run-editor` | Запуск движка / редактора (fire-and-forget) |
| `POST` | `/repair-game` | AI-автопочинка багов |
| `POST` | `/translate-locale` | base.pot → po/mo + events.json + translations.json + лор персонажей |
| `GET` | `/portraits/:name?unitNid&project&v` | Портрет юнита (см. ниже) |
| `GET` | `/portraits/_class.png?klass&project&v` | Лицо дженерика: icons80, кроп 80×72 по `icon_index` |
| `POST` | `/appearance-dossier` | `{ gameNid, unitNid, targetLanguage?, force?, reroll?, forceRace?, pickExpression? }` |
| `GET` | `/portrait-match?gameNid=X` | Все сохранённые проценты соответствия игры (без LLM) |
| `POST` | `/portrait-match` | Auto-pick: ранжирование кандидатов библиотеки |
| `POST` | `/portrait-match/record` | Фиксация процента после assign |
| `POST` | `/portrait-match/score-chapter` | Массовый скоринг: ростер / глава / один персонаж |

**`/appearance-dossier` — семантика флагов:** нет снапшота → ролл (LLM); `force`/`reroll` → новый ролл с нуля
(имя расы sticky); снапшот + тот же язык → отдача без LLM + освежение; другой язык → только перевод;
`pickExpression` → меняется **только** `expression`; `forceRace` → новый канон расы + применение ко всем её персонажам.
Устаревший канон расы перегенерируется **автоматически**. Ответ: `{ success, cached, rerolled, seed?, universe?,
dossier, dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled, expressionKey?, expressionReason? }`.

### Portrait fit: `/portrait-match`

Процент соответствия портрета описанию персонажа (0–100). Детерминированный префильтр
(`prefilterPortraits` — вид/возраст/цвета/вайб) отбирает кандидатов, затем **один батч-LLM-вызов**
(`generateStructuredData`, `fnName: scorePortraitFit / scorePortraitFitBatch`, `model:"fast"`, `temperature:0`)
ставит каждому кандидату балл, причины и вердикт. При отказе LLM — детерминированный fallback
(`heuristicPercent` из префильтр-балла). Хранение — `server/data/portrait-matches/<gameNid>.json`
(вне графа модулей, атомарная запись, синхронное чтение); запись протухает по `inputHash`
(лор + досье + метаданные портрета). Большие ростеры режутся на чанки по 10 персонажей на LLM-вызов.
| Method | Path | Тело | Ответ |
|--------|------|------|-------|
| `GET` | `/portrait-match` | `?gameNid=X` | `{ success, matches: Record<unitNid, PortraitMatchRecord>, updatedAt }` |
| `POST` | `/portrait-match` | `{ gameNid, unitNid, limit? }` |
`{ success, unitNid, currentPortraitNid, candidates[], recordedCurrent }` |
| `POST` | `/portrait-match/record` | `{ gameNid, unitNid, portraitNid, score, reasons?, verdict?, source? }` |
`{ success, record }` |
| `POST` | `/portrait-match/score-chapter` | `{ gameNid, chapterNumber?, unitNid?, unitNids?, force? }` |
`{ success, scored, skipped, llm, average, total, matches }` |

- **Auto-pick** (`POST /portrait-match`): скорит топ-`limit` (3–12, по умолчанию 8) свободных портретов + текущий;
  возвращает кандидатов с `{ portrait, score, reasons[], verdict?, source, prefilterScore, usedByOther, isCurrent }`,
  отсортированных по убыванию балла. Текущий портрет при этом **сразу фиксируется** в сторе (`recordedCurrent`).
- **score-chapter** скоуп (по приоритету): `unitNid`/`unitNids` → конкретные персонажи; `chapterNumber` → персонажи
  главы (`newCharacters` главы + `introducedInChapter`); ничего → весь ростер. Портрет берётся из **живого**
  `units.json`, поэтому после assign скорится именно новый файл. `force:true` обходит «уже посчитано».
- Карточка персонажа вызывает `score-chapter { unitNid, force:true }` **автоматически после Save & assign**;
  🆕 пакетный проход главы вызывает `score-chapter { chapterNumber, force:false }` перед отбором и
  `score-chapter { unitNid }` (без force) после каждого assign.

### Генерация изображения: генератор больше не подменяется чатом

`POST /portrait-manager/generate` раньше слал `model: "qwen-image"` без `generator`. У прокси
(`image_gen.py::_generator_from_request`) правило «без generator — по model, а алиас `qwen*` → `qwen_chat`»,
поэтому выбранный в GUI **Studio** игнорировался и картинка рисовалась в чате. Теперь:

- `model` **не отправляется**;
- `generator` берётся из `PORTRAIT_IMAGE_GENERATOR` (env-override: `qwen_studio` / `qwen_chat`) либо из
  дешёвой GET-пробы `/v1/images/generations` (текущий выбор GUI); проба недоступна → поле опускается, решает GUI;
- фактический `generator`/`model` из ответа прокси логируются, возвращаются клиенту и пишутся в кэш;
  расхождение «запросили ≠ получили» — `console.warn`;
- кэш превью версионирован (`CACHE_VERSION = 2`): превью, сделанные прежним «чатовым» путём,
  помечаются `stale`.
  🆕 **`GET /portrait-manager/generate-result` — закрытие петли авто-сохранения.** Ответ `status:"idle"`
  (без картинки), когда кэш помечен `consumed` **ИЛИ** когда в библиотеке уже лежит PNG этого юнита
  (`base` / `base_aiN`) с mtime ≥ `savedAt` кэша (допуск 2 с) — во втором случае кэш самолечится
  (`consumed:true`, лог `cache marked consumed … (self-heal)`). `stale:true` — картинка от старого промпта/образа.

### 🎯 GET /portraits — детальная логика

**Ветка 0 (class icons):** `?klass=` → classes.json проекта (кэш по mtime) → `icon_nid` / `icon_index` → лист
`resources/icons80/<icon_nid>.png` → кроп `(idx0*80, idx1*72, 80, 72)` → ETag/304; не найдено → прозрачный 1×1.
**Именованные портреты:**

1. **Резолв имени:** при `?project=` читается `units.json` **этого** проекта → `portrait_nid`; иначе фолбэк-скан
   остальных `*.ltproj`.
2. **Поиск PNG:** 🥇 запрошенный проект → 🥈 `server/assets/portraits/` → 🥉 другие `*.ltproj` → прозрачный 1×1.
3. **Кроп:** 96×80 из (0,0) **только при размере ровно 128×112**; любой другой размер = статик → целиком.
4. **Кэш:** `ETag = "<mtime>-<size>-<pathHash>"`, `Cache-Control: no-cache, must-revalidate, max-age=0`, 304 при
   `If-None-Match`.
   Прозрачный 1×1 клиент детектит через `PortraitImage.onMissing` и показывает «No portrait» + Assign portrait.

### Portrait Manager

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-manager/list` | Флаги `hasImage/hasVector/inTsSource/inCheckpoint` + `addedAt`/`imageMtimeMs`; `staticPortrait` из IHDR; планирует бэкапилл |
| `POST` | `/portrait-manager/add` | `{ metadata, imageBase64, originalImageBase64? }` — см. инварианты Add |
| `POST` | `/portrait-manager/update` | `{ originalName, metadata, imageBase64?, originalImageBase64?, rename? }` |
| `POST` | `/portrait-manager/delete` | `{ originalName }` |
| `POST` | `/portrait-manager/auto-frame` | `{ imageBase64 }` → offsets + `blinkSource`/`mouthSource`; только 128×112 |
| `POST` | `/portrait-manager/fill-json` | `{ imageBase64, originalName? }` → метаданные + `offsetsSource` |
| `POST` | `/portrait-manager/backfill-metadata` | Ручной добор полей (v4) + гигиена `hairstyle` |
| `GET` | `/portrait-manager/image?name=X` | Сырой PNG, `no-store`; `&crop=1` — кадр 96×80 только для атласа |
| `POST` | `/portrait-manager/pick-file` | OS-диалог → `{ canceled, filePath, fileName, base64 }`; `?probe=1` |
| `POST` | `/portrait-manager/assign` | `{ directory, gameNid, unitNid, portraitName }` |
| `POST` | `/portrait-manager/generate` | `{ gameNid, unitNid, reroll? }` → генератор прокси → `{ imageBase64, width, height, generator }` |
| `GET` | `/portrait-manager/generate-result?gameNid&unitNid` | `{ status, imageBase64?, width?, height?, error?, stale?, generator? }` |

🆕 **`originalImageBase64`** (add/update, опционально): нетронутый pre-atlas исходник генерации.
Пишется в `originals/<name>.source.png` только когда сохраняемый артефакт — атлас 128×112; если поле пусто,
сервер берёт сырой PNG из кэша `data/generated-portraits` (сравнение имён нормализовано к стему кэша).
Исходник размером 128×112 отбрасывается. Успех add/update добавляет warning
«Pre-atlas source kept untouched in assets/portraits/originals/<name>.source.png …».
🆕 **Идемпотентный add:** если под именем уже лежит байт-в-байт тот же подготовленный PNG →
`200 { success:true, unchanged:true, portrait:<existing>, warnings:[…] }` без создания записи и без 409.
**Сборка атласа — БЕЗ эндпоинта** (офлайн в браузере, `client/.../atlas/`). После генерации атлас собирается
**автоматически**, а результат **автоматически сохраняется и назначается** (update своего портрета либо add) —
см. Конвейер 6/6.1.

### 🆕 GET /game-chapter-story — сценарий главы для чтения

**`server/routes/get-chapter-story.ts`**. Отдаёт текст главы **ровно в том виде, в котором его исполнит движок**:
читает живой `game_data/events.json` проекта (в БД `_source` остаётся английским каноном, поэтому БД для
чтения не годится) и `levels.json` ради заголовков.

```text
1. Валидация directory: обязателен *.ltproj, без "..", "/", "\" (anti-traversal, как /game-roster)
2. events.json → для каждого события: name/trigger/condition + _source (перевод) и _source_original (EN)
   ⚠️ в сохранённом events.json `commands` пуст — весь текст лежит в _source, парсим строки скрипта
3. Разбор строк: speak (спикер + текст, tolerate speak-стиль первым аргументом), narrate/narration,
   textbox/message/alert/banner/title_card/center_text, choice (displayText + опции через запятую)
   Служебные команды (move_unit, give_item, win_game, …) в читаемый текст НЕ попадают — доступны в raw
4. Чистка диалоговой разметки: |, {br}, {sub_break}, <br> → перенос; {w}/{wait}/{clear} снимаются;
   {semicolon}/{lt}/{gt}/{lcb}/{rcb} разэскейпиваются; стилевые теги <red>… убираются
5. Перевод: main = _source, original = _source_original, сопоставление ПО ИНДЕКСУ и по kind;
   content-aware обмен, если в main латиница, а в original кириллица (инверсия полей самолечится);
   при несовпадении длин оригинал не подставляется
6. Группировка: level_nid → глава; события без level_nid → globalScenes (death quotes), дедуп по имени;
   события `stub` и уровни без текстовых строк пропускаются; уровни-сироты не теряются
```

Ответ (`Cache-Control: no-store`, `Content-Type: application/json; charset=utf-8`):

```typescript
{
  success: true,
  directory: "_x.ltproj",
  eventCount: number,
  chapters: [{
    levelNid: string, number: number | null, title: string,
    scenes: [{
      name: string, trigger: string, condition: string,
      lines: [{ kind: "speak" | "narrate" | "text" | "choice",
                speaker?: string, text: string, textOriginal?: string,
                options?: string[], optionsOriginal?: string[],
                raw: string, rawOriginal?: string }],
      source: string[], sourceOriginal: string[]      // для «Raw event script»
    }]
  }],
  globalScenes: StoryScene[]                          // death quotes / глобальные события
}
```

Ошибки: `400` невалидный `directory`, `500` прочее (`{ success:false, error }`). Отсутствие/битый
`events.json` не фатально — пустые `chapters`. Проза главы (`intro/battle/outro`) приходит с `GET /games/:nid`
в `chapters[].idea`, этот эндпоинт её не дублирует.
**Роут зарегистрирован в `routes/index.ts`** через **статический импорт** `handleGetChapterStory` —
обязательное требование для горячих роутов (фикс паники `RefCell already borrowed` в Deno 2.9.8 при
параллельных динамических импортах с пересекающимися графами).

### Portrait Live Refresh и Progress

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-library-version` | Max mtime PNG; `{ version, since, count, dirs, changed[] }` |
| `GET` | `/generation-progress?gameNid=X` | `{ progress: { step, message, error? } }`; `step:-1`+`error:true` = провал |
| `GET` | `/game-creation-progress?gameNid=X` | То же для создания игры (шаги 0–7) |