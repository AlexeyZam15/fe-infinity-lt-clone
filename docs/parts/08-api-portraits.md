## 📡 API Endpoints (Backend)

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
```