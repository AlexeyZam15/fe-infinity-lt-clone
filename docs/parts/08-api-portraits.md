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
и показывает «No portrait» + кнопку Assign portrait, а не пустую рамку.