## 📡 API Endpoints (Backend)

### Games

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/games` | Список игр |
| `GET` | `/games/:nid` | Детали (+ `creationError`, если создание упало) |
| `GET` | `/game-roster?directory=X.ltproj` | `{ units, classes, portraits }` — **статический импорт** в роутере |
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
| `GET` | `/portrait-match?gameNid=X` | 🆕 Все сохранённые проценты соответствия игры (без LLM) |
| `POST` | `/portrait-match` | 🆕 Auto-pick: ранжирование кандидатов библиотеки |
| `POST` | `/portrait-match/record` | 🆕 Фиксация процента после assign |
| `POST` | `/portrait-match/score-chapter` | 🆕 Массовый скоринг: ростер / глава / один персонаж |

**`/appearance-dossier` — семантика флагов:** нет снапшота → ролл (LLM); `force`/`reroll` → новый ролл с нуля
(имя расы sticky); снапшот + тот же язык → отдача без LLM + освежение; другой язык → только перевод;
`pickExpression` → меняется **только** `expression`; `forceRace` → новый канон расы + применение ко всем её персонажам.
Устаревший канон расы перегенерируется **автоматически**. Ответ: `{ success, cached, rerolled, seed?, universe?,
dossier, dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled, expressionKey?, expressionReason? }`.

### 🆕 Portrait fit: `/portrait-match`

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
| `POST` | `/portrait-match` | `{ gameNid, unitNid, limit? }` | `{ success, unitNid, currentPortraitNid, candidates[], recordedCurrent }` |
| `POST` | `/portrait-match/record` | `{ gameNid, unitNid, portraitNid, score, reasons?, verdict?, source? }` | `{ success, record }` |
| `POST` | `/portrait-match/score-chapter` | `{ gameNid, chapterNumber?, unitNid?, unitNids?, force? }` | `{ success, scored, skipped, llm, average, total, matches }` |

- **Auto-pick** (`POST /portrait-match`): скорит топ-`limit` (3–12, по умолчанию 8) свободных портретов + текущий;
  возвращает кандидатов с `{ portrait, score, reasons[], verdict?, source, prefilterScore, usedByOther, isCurrent }`,
  отсортированных по убыванию балла. Текущий портрет при этом **сразу фиксируется** в сторе (`recordedCurrent`).
- **score-chapter** скоуп (по приоритету): `unitNid`/`unitNids` → конкретные персонажи; `chapterNumber` → персонажи
  главы
  (`newCharacters` главы + `introducedInChapter`); ничего → весь ростер. Портрет берётся из **живого** `units.json`,
  поэтому после assign скорится именно новый файл. `force:true` обходит «уже посчитано».
- Карточка персонажа вызывает `score-chapter { unitNid, force:true }` **автоматически после Save & assign**,
  чтобы процент сразу относился к новому портрету, а не к прежнему.

### 🆕 Генерация изображения: генератор больше не подменяется чатом

`POST /portrait-manager/generate` раньше слал `model: "qwen-image"` без `generator`. У прокси
(`image_gen.py::_generator_from_request`) правило «без generator — по model, а алиас `qwen*` → `qwen_chat`»,
поэтому выбранный в GUI **Studio** игнорировался и картинка рисовалась в чате. Теперь:

- `model` **не отправляется**;
- `generator` берётся из `PORTRAIT_IMAGE_GENERATOR` (env-override: `qwen_studio` / `qwen_chat`) либо из
  дешёвой GET-пробы `/v1/images/generations` (текущий выбор GUI); проба недоступна → поле опускается, решает GUI;
- фактический `generator`/`model` из ответа прокси логируются, возвращаются клиенту и пишутся в кэш;
  расхождение «запросили ≠ получили» — `console.warn`;
- кэш превью версионирован (`CACHE_VERSION = 2`): превью, сделанные прежним «чатовым» путём,
  помечаются `stale`, чтобы после фикса не выдаваться как готовые.

### 🎯 GET /portraits — детальная логика

**Ветка 0 (class icons):** `?klass=` → classes.json проекта (кэш по mtime) → `icon_nid` / `icon_index` → лист
`resources/icons80/<icon_nid>.png` → кроп `(idx0*80, idx1*72, 80, 72)` → ETag/304; не найдено → прозрачный 1×1.
**Именованные портреты:**

1. **Резолв имени:** при `?project=` читается `units.json` **этого** проекта → `portrait_nid`; иначе фоллбэк-скан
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
| `POST` | `/portrait-manager/add` | `{ metadata, imageBase64 }` — см. инварианты Add |
| `POST` | `/portrait-manager/update` | `{ originalName, metadata, imageBase64?, rename? }` |
| `POST` | `/portrait-manager/delete` | `{ originalName }` |
| `POST` | `/portrait-manager/auto-frame` | `{ imageBase64 }` → offsets + `blinkSource`/`mouthSource`; только 128×112 |
| `POST` | `/portrait-manager/fill-json` | `{ imageBase64, originalName? }` → метаданные + `offsetsSource` |
| `POST` | `/portrait-manager/backfill-metadata` | Ручной добор полей (v4) + гигиена `hairstyle` |
| `GET` | `/portrait-manager/image?name=X` | Сырой PNG, `no-store`; `&crop=1` — кадр 96×80 только для атласа |
| `POST` | `/portrait-manager/pick-file` | OS-диалог → `{ canceled, filePath, fileName, base64 }`; `?probe=1` |
| `POST` | `/portrait-manager/assign` | `{ directory, gameNid, unitNid, portraitName }` |
| `POST` | `/portrait-manager/generate` | `{ gameNid, unitNid, reroll? }` → генератор прокси → `{ imageBase64, width, height, generator }` |
| `GET` | `/portrait-manager/generate-result?gameNid&unitNid` | `{ status, imageBase64?, width?, height?, error?, stale?, generator? }` |

**Сборка атласа — БЕЗ эндпоинта** (офлайн в браузере, `c## 📡 API Endpoints (Backend)

### Games

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/games` | Список игр |
| `GET` | `/games/:nid` | Детали (+ `creationError`, если создание упало) |
| `GET` | `/game-roster?directory=X.ltproj` | `{ units, classes, portraits }` — **статический импорт** в роутере |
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
| `GET` | `/portrait-match?gameNid=X` | 🆕 Все сохранённые проценты соответствия игры (без LLM) |
| `POST` | `/portrait-match` | 🆕 Auto-pick: ранжирование кандидатов библиотеки |
| `POST` | `/portrait-match/record` | 🆕 Фиксация процента после assign |
| `POST` | `/portrait-match/score-chapter` | 🆕 Массовый скоринг: ростер / глава / один персонаж |

**`/appearance-dossier` — семантика флагов:** нет снапшота → ролл (LLM); `force`/`reroll` → новый ролл с нуля
(имя расы sticky); снапшот + тот же язык → отдача без LLM + освежение; другой язык → только перевод;
`pickExpression` → меняется **только** `expression`; `forceRace` → новый канон расы + применение ко всем её
персонажам. Устаревший канон расы перегенерируется **автоматически**. Ответ: `{ success, cached, rerolled, seed?,
universe?, dossier, dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled, expressionKey?,
expressionReason? }`.

### 🆕 Portrait fit: `/portrait-match`

Процент соответствия портрета описанию персонажа (0–100). Детерминированный префильтр отбирает кандидатов,
затем **один батч-вызов** `generateStructuredData` ставит каждому кандидату балл, причины и вердикт;
при отказе — детерминированный `heuristicPercent`. Хранение — `data/portrait-matches/<gameNid>.json`;
запись протухает по `inputHash`. Большие ростеры режутся на чанки по 10.

| Method | Path | Тело | Ответ |
|--------|------|------|-------|
| `GET` | `/portrait-match` | `?gameNid=X` | `{ success, matches: Record<unitNid, PortraitMatchRecord>, updatedAt }` |
| `POST` | `/portrait-match` | `{ gameNid, unitNid, limit? }` | `{ success, unitNid, currentPortraitNid, candidates[], recordedCurrent }` |
| `POST` | `/portrait-match/record` | `{ gameNid, unitNid, portraitNid, score, reasons?, verdict?, source? }` | `{ success, record }` |
| `POST` | `/portrait-match/score-chapter` | `{ gameNid, chapterNumber?, unitNid?, unitNids?, force? }` | `{ success, scored, skipped, llm, average, total, matches }` |

- **Auto-pick** (`POST /portrait-match`): скорит топ-`limit` (3–12, по умолчанию 8) свободных портретов + текущий;
  возвращает кандидатов `{ portrait, score, reasons[], verdict?, source, prefilterScore, usedByOther, isCurrent }`,
  отсортированных по убыванию балла. Текущий портрет при этом **сразу фиксируется** в сторе (`recordedCurrent`).
- **score-chapter** скоуп (по приоритету): `unitNid`/`unitNids` → конкретные персонажи; `chapterNumber` → персонажи
  главы (`newCharacters` главы + `introducedInChapter`); ничего → весь ростер. Портрет берётся из **живого**
  `units.json`, поэтому после assign скорится именно новый файл. `force:true` обходит «уже посчитано».
- Карточка персонажа вызывает `score-chapter { unitNid, force:true }` **автоматически после Save & assign**.

### 🆕 Генерация изображения: генератор больше не подменяется чатом

`POST /portrait-manager/generate` раньше слал `model: "qwen-image"` без `generator`. У прокси правило
«без generator — по model, а алиас `qwen*` → `qwen_chat`», поэтому выбранный в GUI **Studio** игнорировался.
Теперь: `model` **не отправляется**; `generator` берётся из `PORTRAIT_IMAGE_GENERATOR` (env) либо из GET-пробы
`/v1/images/generations`; проба недоступна → поле опускается, решает GUI. Фактический генератор логируется и
возвращается клиенту; кэш превью версионирован (`CACHE_VERSION = 2`) — старые «чатовые» превью помечаются `stale`.

### 🎯 GET /portraits — детальная логика

**Ветка 0 (class icons):** `?klass=` → classes.json проекта (кэш по mtime) → `icon_nid` / `icon_index` → лист
`resources/icons80/<icon_nid>.png` → кроп `(idx0*80, idx1*72, 80, 72)` → ETag/304; не найдено → прозрачный 1×1.
**Именованные портреты:**

1. **Резолв имени:** при `?project=` читается `units.json` **этого** проекта → `portrait_nid`; иначе фоллбэк-скан.
2. **Поиск PNG:** 🥇 запрошенный проект → 🥈 `server/assets/portraits/` → 🥉 другие `*.ltproj` → прозрачный 1×1.
3. **Кроп:** 96×80 из (0,0) **только если размер ровно 128×112**; любой другой размер = статик → целиком.
4. **Кэш:** `ETag = "<mtime>-<size>-<pathHash>"`, `Cache-Control: no-cache, must-revalidate, max-age=0`, 304 при
   `If-None-Match`.
   Прозрачный 1×1 клиент детектит через `PortraitImage.onMissing` и показывает «No portrait» + Assign portrait.

### Portrait Manager

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-manager/list` | Флаги `hasImage/hasVector/inTsSource/inCheckpoint` + `addedAt`/`imageMtimeMs`; `staticPortrait` из IHDR; планирует бэкапилл |
| `POST` | `/portrait-manager/add` | `{ metadata, imageBase64 }` — см. инварианты Add |
| `POST` | `/portrait-manager/update` | `{ originalName, metadata, imageBase64?, rename? }` |
| `POST` | `/portrait-manager/delete` | `{ originalName }` |
| `POST` | `/portrait-manager/auto-frame` | `{ imageBase64 }` → offsets + `blinkSource`/`mouthSource`; только 128×112 |
| `POST` | `/portrait-manager/fill-json` | `{ imageBase64, originalName? }` → метаданные + `offsetsSource` |
| `POST` | `/portrait-manager/backfill-metadata` | Ручной добор полей (v4) + гигиена `hairstyle` |
| `GET` | `/portrait-manager/image?name=X` | Сырой PNG, `no-store`; `&crop=1` — кадр 96×80 только для атласа |
| `POST` | `/portrait-manager/pick-file` | OS-диалог → `{ canceled, filePath, fileName, base64 }`; `?probe=1` |
| `POST` | `/portrait-manager/assign` | `{ directory, gameNid, unitNid, portraitName }` |
| `POST` | `/portrait-manager/generate` | `{ gameNid, unitNid, reroll? }` → генератор прокси → `{ imageBase64, width, height, generator }` |
| `GET` | `/portrait-manager/generate-result?gameNid&unitNid` | `{ status, imageBase64?, width?, height?, error?, stale?, generator? }` |

**Сборка атласа — БЕЗ эндпоинта** (офлайн в браузере, `client/.../atlas/`). После генерации атлас собирается
**автоматически**, а результат **автоматически сохраняется и назначается** — см. Конвейер 6/6.1.

### Portrait Live Refresh и Progress

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-library-version` | Max mtime PNG; `{ version, since, count, dirs, changed[] }` |
| `GET` | `/generation-progress?gameNid=X` | `{ progress: { step, message, error? } }`; `step:-1`+`error:true` = провал |
| `GET` | `/game-creation-progress?gameNid=X` | То же для создания игры (шаги 0–7) |lient/.../atlas/`). 🆕 После генерации атлас
собирается **автоматически**, а результат **автоматически сохраняется и назначается** — см. Конвейер 6.

### Portrait Live Refresh и Progress

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-library-version` | Max mtime PNG; `{ version, since, count, dirs, changed[] }` |
| `GET` | `/generation-progress?gameNid=X` | `{ progress: { step, message, error? } }`; `step:-1`+`error:true` = провал |
| `GET` | `/game-creation-progress?gameNid=X` | То же для создания игры (шаги 0–7) |