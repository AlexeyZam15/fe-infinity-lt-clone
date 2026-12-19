## 🎨 Portrait Manager: библиотека портретов через UI

**Страница:** `/#/portraits` (хеш-роутер), вход — кнопка-иконка картинки в правом верхнем углу главной
(`home-page.tsx`). Тот же компонент используется как **пикер замены портрета** в `PortraitPickerDialog`.
**Клиентский модуль:** `client/src/routes/portrait-manager/` (оркестратор + types/constants/helpers +
optimize-portrait-png + components); `portrait-manager-page.tsx` — тонкая обёртка со старыми точками импорта
(`default` для роутера, `{ PortraitManager }` для пикера).
**Серверный модуль:** `server/routes/portrait-manager.ts` — 7 эндпоинтов + нативный пикер в
`server/lib/native-portrait-picker.ts`. 🆕 Мутации идут через `portrait-library-store` (оверлей) +
`sync-portrait-to-projects` (раскатка в *.ltproj), а НЕ через прямую запись TS на каждый чих.

### 🆕 Runtime-библиотека: оверлей + автоэкспорт TS

`all-portrait-options.ts` входит в граф модулей → его запись рестартила `deno run --watch`. Поэтому:

- **Runtime-правки** живут в `server/data/portrait-library.json` (оверлей `{version, updatedAt, upserts[], deleted[]}`)
  через `portrait-library-store.ts`. Файл НЕ в графе модулей → watcher его не видит → сервер не рестартит.
- При старте `applyPortraitLibraryOverlay()` накатывает оверлей на импортированный массив **IN PLACE** —
  скоринг / LLM-выбор / `/game-roster` видят актуальную библиотеку без рестарта.
- 🆕 **Автоэкспорт:** после каждой мутации (`upsertPortraitInLibrary` / `removePortraitFromLibrary`) планируется
  дебаунс ~800 мс → `exportPortraitLibraryToTsSource()` сворачивает оверлей в `all-portrait-options.ts`
  (атомарно tmp+rename, skip если контент не изменился) и обнуляет оверлей. Это безопасно, потому что в
  `deno.json` у task `server` стоит `--watch-exclude=portrait-processing/all-portrait-options.ts`.
  Серия быстрых мутаций коалесится в одну запись TS. Рекурсии нет: сам export оверлей не планирует.
- **Ручной экспорт:** `deno task portraits:export-ts`; **массовая раскатка в проекты:**
  `deno task portraits:sync-projects`; **🆕 бэкапилл новых полей:** `deno task portraits:backfill-metadata`.
- `inTsSource` у новых портретов становится true после ближайшего автоэкспорта/reload списка; до этого портрет
  уже виден и usable (оверлей + checkpoint), флаг лишь индикатор «попал ли в git-источник».
- Логи: `[portrait-library] overlay applied: N upsert(s), M deletion(s)`,
  `[portrait-library] auto-exported all-portrait-options.ts (N portraits)`,
  `[portrait-library] all-portrait-options.ts refreshed / already up to date`.

### Эндпоинты

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-manager/list` | Список всех портретов с флагами `hasImage` / `hasVector` / `inTsSource` / `inCheckpoint` + `addedAt`. Мержит checkpoint + TS-источник + оверлей. 🆕 `staticPortrait` выводится из IHDR реального файла для каждой записи. 🆕 **Планирует бэкапилл** новых полей (`scheduleMetadataBackfill`, один раз на процесс, fire-and-forget через 5 с) |
| `POST` | `/portrait-manager/add` | Добавление: `{ metadata: PortraitMetadata, imageBase64: string }`. 🆕 PNG валидируется структурно (сигнатура/IHDR/IEND); статик запекается в 96×80, его оригинал → `originals/`; атлас 128×112 lossless as-is, отдельный оригинал не создаётся |
| `POST` | `/portrait-manager/update` | 🆕 Редактирование: `{ originalName, metadata, imageBase64?, rename? }` — картинка опциональна; 🆕 `metadata.originalName ≠ originalName` + `rename:true` = переименование (без флага — 400 с пояснением); 🆕 без новой картинки статик re-bake из `originals/`, атлас игнорирует/снимает legacy-original |
| `POST` | `/portrait-manager/delete` | Удаление: `{ originalName: string }` — удаляет библиотечный PNG и original статика из `originals/`, если он был |
| `POST` | `/portrait-manager/auto-frame` | Автодетект offsets: `{ imageBase64 }` → `{ blinkingOffset, smilingOffset, 🆕 blinkSource, mouthSource, notes }` (только для 128×112). 🆕 **Волна 16:** content-driven детект (точные копии слотов → рот = нижняя копия; глаза = резкий минимум глазного слота в полосе над ртом / кожная маска; фолбэк — канонические (24,24)/(16,40), НЕ нули); источники возвращаются клиенту для плашки. 🆕 Для статика — 400 с пояснением, что offsets не нужны |
| `POST` | `/portrait-manager/fill-json` | 🆕 **Fill JSON:** `{ imageBase64, originalName? }` → vision-LLM → ПОЛНЫЙ JSON метаданных (species/skinColor/facialExpression обязательны) + offsets сервера; ответ несёт offsets и `offsetsSource` на верхнем уровне + `note` с числами |
| `POST` | `/portrait-manager/backfill-metadata` | 🆕 **Ручной бэкапилл** новых полей для уже созданных портретов/персонажей; возвращает `{ portraitsUpdated, vectorsRefreshed, gamesUpdated, charactersUpdated, chunks, remaining }` |
| `GET` | `/portrait-manager/image?name=X` | 🆕 Сырой PNG библиотеки **без кропа** (для Edit-превью полного атласа), `Cache-Control: no-store` |
| `GET` | `/portrait-manager/image?name=X&crop=1` | 🆕 Первый фрейм 96×80 **только для атласа 128×112**; статик отдаётся целиком |
| `POST` | `/portrait-manager/pick-file` | 🆕 Нативный OS-диалог выбора PNG (тёплый PowerShell); `?probe=1` — проверка готовности без диалога |
| `POST` | `/portrait-manager/assign` | 🆕 Назначение портрета юниту игры: копия PNG в проект + portraits.json + units.json + БД |
| `POST` | `/portrait-manager/generate` | 🆕 Генерация картинки: `{ gameNid, unitNid, reroll? }` → 🆕 волна 14: промпт строится СЕРВЕРОМ по **блочному канону v20.3** (бюст-онли, 4:3 1K, 14 цветов, залоченные глаза, EXPRESSION из библиотеки, UNIVERSE CANON из игры); 🆕 `reroll:true` сначала роллит новую случайную внешность (имя расы sticky, видовая анатомия франшизная из общего канона), потом рисует по ней; иначе текущий снапшот досье + `refreshDossierSnapshot` до хэширования; прокси :5000 (Qwen) → `{ imageBase64, width, height }`; 🆕 размер запроса **1024x768** (прокси игнорирует — аспект 4:3 задаёт сам промпт); дедуп запущенных job (`{ running:true }`) |
| `GET` | `/portrait-manager/generate-result` | 🆕 Статус генерации: `{ status: idle\|running\|done\|error, imageBase64?, width?, height?, error?, stale? }` — восстановление превью после закрытия карточки / рестарта (читает job-кэш и `data/generated-portraits/`); 🆕 `stale:true` + `status:"idle"` — результат есть, но сделан по прежнему `promptHash` (новый ролл внешности или смена канона промпта, напр. переход на v20.3); клиентский поллинг обрабатывает `idle` |

### Пайплайн добавления (`handlePortraitManagerAdd`)

**Порядок операций критичен** — если что-то падает до записей, ничего не сохраняется:

```text
1. Валидация:
├─ PortraitMetadataSchema.safeParse(metadata) — Zod-схема из types/portraits/portrait-metadata.ts
├─ cleanName(originalName) — запрет / \ .. \0
└─ allPortraitOptions.some(m => m.originalName === name) → 409 Conflict
2. 🆕 Валидация PNG по байтам (сигнатура + IHDR первым чанком + IEND) + размеры из IHDR;
лимит base64 32 МБ (~24 МБ файла); imagescript больше НЕ декодирует картинку ради размеров
3. 🆕 ПОДГОТОВКА (optimize-portrait-png):
├─ СТАТИК (≠128×112): оригинал → assets/portraits/originals/<name>.png,
│  библиотека ← bake 96×80 (кейинг, matting, кроп, area-average, palette-snap, фон #80A080)
├─ АТЛАС 128×112: lossless-перекод as-is; отдельный оригинал НЕ создаётся,
│  legacy-оригинал атласа снимается центральным guard
└─ если перекод не выигрывает — хранятся исходные байты; note уходит в warnings
4. 🆕 STATIC RULE: размер ≠ 128×112 → staticPortrait=true, offsets=[0,0]
5. ⚡ ЭМБЕДДИНГ (до записей!)
└─ createEmbedding({ text: buildPortraitEmbeddingText(meta) })
Если прокси на :5000 не отвечает → 502, НИЧЕГО не сохранено
6. PNG → server/assets/portraits/<name>.png
└─ ensureDir + Deno.writeFile + invalidatePortraitImageCache
7. Вектор → vector-db/data/ + seed-data/
├─ vectorStore.addVector(type, shortUuid(), embedding, text, metadata)   // runtime
└─ дописать в seed-data/portraits-{male,female}.json                    // переживёт рестарт/упаковку
8. Checkpoint → data/portrait-checkpoints/portrait-metadata.json
└─ savePortraitMetadataToCheckpoint(`${name}.png`, meta) — для /game-roster
9. 🆕 Оверлей → upsertPortraitInLibrary(meta) (in-memory + data/portrait-library.json)
└─ скоринг и LLM-выбор видят портрет СРАЗУ, без рестарта
10. addedAt → data/portrait-checkpoints/portrait-added-dates.json ({ name: ISO })
11. 🆕 Автоэкспорт TS (дебаунс ~800 мс) + 🆕 pushToProjects(name, meta, true) — раскатка PNG+offsets в *.ltproj
├─ TS-источник освежается благодаря --watch-exclude (без рестарта сервера)
└─ sync.warnings собираются в ответ
12. 🆕 После успешной записи api-call публикует событие `portrait-library-changed`
через BroadcastChannel + CustomEvent → все открытые страницы игры обновляют
портреты **без перезагрузки** (DOM-bump `?v=` у `<img src*="/portraits/">`).
```

### 🆕 Пайплайн редактирования (`handlePortraitManagerUpdate`)

```text
1. cleanName + Zod; 🆕 rename разрешён ТОЛЬКО при явном rename:true (клиент спрашивает подтверждение)
2. Портрет должен существовать (TS-источник / PNG / checkpoint / оверлей) — иначе 404
3. 🆕 RENAME (если metadata.originalName ≠ originalName запроса):
├─ rename-portrait.ts: библиотека PNG+originals (если original есть), checkpoint, added-dates,
│  векторы (reuse id+embedding), оверлей+автоэкспорт, каждый *.ltproj + force-синк
└─ отчёт строками уходит в warnings; дальнейшие шаги работают уже под НОВЫМ именем
4. imageBase64 ОПЦИОНАЛЕН:
├─ есть → валидация + подготовка:
│        статик: original overwrite + bake 96×80
│        атлас: lossless as-is, original не создаётся / legacy снимается
└─ 🆕 нет → читается текущий файл:
статик: при наличии originals/<name>.png берётся ОРИГИНАЛ и re-bake;
атлас: original не читается, legacy-original снимается;
перезапись только если байты отличаются
5. Эмбеддинг:
├─ если текст вектора === buildPortraitEmbeddingText(meta) → reuse существующего embedding (без прокси)
└─ иначе createEmbedding (падение → 502, ничего не сохранено)
6. Старые векторы (оба gender-типа) удаляются из runtime + seed-data; новый добавляется (oldId переиспользуется)
7. Checkpoint + 🆕 upsertPortraitInLibrary(meta) (оверлей + in-memory)
8. 🆕 Автоэкспорт TS (дебаунс) + 🆕 pushToProjects(name, meta, imageChanged || renamed)
9. 🆕 api-call публикует событие `portrait-library-changed` — живые страницы
игры и модалки показывают новый арт без перезагрузки
```

### 🆕 Пайплайн удаления (`handlePortraitManagerDelete`)

```text
1. 🆕 removePortraitFromLibrary(name) (оверлей deleted + in-memory splice)
2. Удаление PNG из server/assets/portraits/ + 🆕 invalidatePortraitImageCache(name)
3. 🆕 Удаление original статика из originals/, если он был (removeOriginalPortrait)
4. Удаление векторов из vector-db/data/ и seed-data/ (filter по metadata.originalName)
5. Удаление из checkpoint (deletePortraitMetadataFromCheckpoint) + addedAt
6. 🆕 Автоэкспорт TS (дебаунс) — TS-источник больше не содержит удалённый портрет
7. 🆕 Публикация события `portrait-library-changed` — все открытые вкладки
увидят, что портрета больше нет (URL даст 404 → fallback на `<User/>`)
```

⚠️ Копии портрета внутри существующих *.ltproj НЕ трогаются при delete — работающие игры продолжают работать.
Если портрет назначен юниту через редактор, он остаётся в units.json.

### 🆕 Пайплайн назначения (`handlePortraitManagerAssign`)

```text
1. Валидация: directory (*.ltproj, anti-traversal), unitNid, portraitName (cleanName)
2. Проект существует; PNG библиотеки существует (иначе 404)
3. findLibraryMetadata(name): TS-источник → оверлей → checkpoint (offsets для portraits.json)
4. units.json проекта: найти юнита; portrait_nid уже = name → { unchanged:true, gameUpdated:false }
5. Копия PNG: server/assets/portraits/<name>.png → <project>/resources/portraits/<name>.png
6. portraits.json проекта: upsert { nid: name, blinking_offset, smiling_offset, info_offset: 0 }
7. units.json: unit.portrait_nid = name → запись файла
8. БД (если передан gameNid): characters[].unitData.portrait_nid + portraitMetadata = meta,
usedPortraits add(name) / remove(previous, если больше не используется) → insertGame
9. Ответ: { portraitNid, metadata, gameUpdated, previousPortraitNid }
10. 🆕 После ответа api-call публикует событие → живая страница игры обновляется
```

Клиент после assign: `onAssigned` → `handlePortraitChanged` (CharactersPanel) → `rosterVersion + 1` +
`sessionVersion = Date.now()` → перезапрос ростера + cache-bust → лицо обновляется синхронно.
🆕 **Локальный current в selection-режиме:** `selection.currentPortraitNid` — снапшот родителя на момент открытия
пикера и после assign не обновляется, поэтому менеджер ведёт собственный `currentPortrait`: оптимистично ставит его
сразу после ответа assign и подхватывает внешние изменения prop через ref-guard (не затирая более свежий локальный
assign). Сравнение — нормализованное (без `.png`, без регистра). После успешного assign кнопка досье становится
«Assigned — current», карточка получает изумрудное кольцо и чип «assigned ✓» на 2.4 с, в заголовке — чип current;
исключение в родительском `onAssigned` больше не превращает успешный assign в «Replace failed».

### 🆕 Fill JSON из картинки (vision-LLM, волна 16)

Кнопка **«Fill JSON from image»** (`Sparkles`) живёт в двух местах досье: под превью в Fields-табе и в тулбаре
JSON-таба (перед Reset/Apply). Disabled без загруженной картинки (`hasImageBase64`), во время `fillingJson`
и пока картинка грузится; спиннер + подсказка «the model is looking at the picture — usually 20–60 s».

```text
1. POST /portrait-manager/fill-json { imageBase64, originalName? }
2. Сервер: валидация PNG → vision-промпт (карта атласа + ×4-кроп main ИЛИ статик ≤1024 px)
→ прокси /v1/vision/chat/completions (файл прикрепляется к чату chat.qwen.ai)
→ Zod-нормализация: ВСЕ поля (species="human" для людей, skinColor = реальный тон,
facialExpression = что делает лицо) + один коррекционный ретрай при провале схемы
3. Offsets: auto-frame (content-driven) → offsetsSource="auto-frame";
провал детекта → канонические (24,24)/(16,40), offsetsSource="fallback" + warning;
статик → [0,0], offsetsSource="static"
4. Клиент: metaToForm(res.metadata) → форма; formToFullMeta → JSON-таб;
JSON-таб открывается сам + плашка «JSON filled from the image» с note сервера
(числа offsets и источник видны сразу)
```

**Offsets больше не «залипают»:** раньше в Edit-режиме любые ненулевые offsets формы (в т.ч. библиотечные
дефолты 24,24/16,40) сохранялись (`keepOffsets`), и детект сервера молча выбрасывался — «ничего не менялось».
Теперь `keepOffsets` срабатывает **только** когда сервер НЕ смог детектить (`offsetsSource ≠ "auto-frame"`);
при успешном детекте числа сервера применяются всегда. Кнопка **«Auto-detect offsets»** тоже всегда
перезаписывает оба offsets и показывает в плашке их источник (`source: slot-minimum / exact-copy / …`).
Имя (`originalName`) Fill JSON **не перезаписывает** никогда.

### 🆕 Бэкапилл новых полей (волна 16)

Уже созданные портретЫ и персонажи игр получают `facialExpression` / `skinColor` / явный `species` без ручного
редактирования: автозапуск при первом `GET /portrait-manager/list` (один раз на процесс), ручной запуск —
запросом `POST /portrait-manager/backfill-metadata` или `deno task portraits:backfill-metadata`.
Маркер `data/portrait-checkpoints/portrait-metadata-backfill.json` не даёт перемалывать заполненное; векторы
пересчитываются только там, где текст эмбеддинга реально изменился (детерминированный embedding прокси).
Подробности конвейера — в «🎨 Портреты: конвейеры» → «Конвейер 5».

### Клиентский модуль (`client/src/routes/portrait-manager/`)

**Фильтры и сортировки** (клиентские, сервер не дёргается):

- **Поиск** по
  `originalName / gender / age / species / vibe / hairColor / eyeColor / clothing / skinColor / distinctiveFeatures`
- **Gender:** all / male / female
- **Age:** all / child / young adult / mature adult / elderly (с сортировкой по `AGE_ORDER`)
- **Species:** all / human (incl. unspecified) / динамический список из данных. 🆕 **Волна 16:** опции и матчинг
  строятся через канонический ключ вида `speciesKey()` (`helpers.ts`, зеркало серверного `canonical-species.ts`):
  `orc`/`Ork`/`Ork (Warboss)` сворачиваются в одну опцию `orc`, `gretchin`→`grot`, пустой species и `human` — в
  `human (incl. unspecified)`; дубли в выпадающем списке больше не появляются
- **Issues only:** тумблер — показать только портреты без картинки / вектора / записи в TS
- **Sort:** Name A–Z / Name Z–A / Gender / Age / Species (human first) / **Newest first / Oldest first**
  (`addedAt` из `portrait-added-dates.json`, fallback — mtime PNG)
- **Reset** — появляется при отклонении от дефолта
- **Сохранение вида** в `localStorage` (`portrait-manager-view-v1`) — фильтры и сортировка переживают перезаход
  **Сетка:** адаптивная grid (`2 → 3 → 4 → 6` колонок), cache-busting по mtime конкретного портрета.
  Карточка (`portrait-card.tsx`): превью, gender/age/species-чипы, 🆕 static-чип, issues-строка, Delete;
  🆕 **карандаш Edit** по ховеру слева от корзины (открывает досье сразу в режиме Edit);
  в selection-режиме — ✓ quick assign (слева) и подсветка `current` / 🆕 `assigned ✓`.
  **Досье = форма (`portrait-dossier.tsx`):**
- **Просмотр** (клик по карточке): крупный рендер с cache-busting и graceful fallback при 404;
  🆕 **AtlasMap упрощён (волна 16):** вместо семи пронумерованных регионов — контур main-кадра + **ДВЕ рамки-
  назначения** `eyes` (blinkingOffset) и `mouth` (smilingOffset) + легенда с координатами; прочие слоты — еле
  заметная сетка без подписей; **надписей внутри рамок нет** (текст перекрывал лицо). Для статика — картинка
  целиком + бейдж W×H + пояснение «no blink/talk; original in originals/»;
  блок `describeAppearance()` (🆕 + строка `Face: <facialExpression>.`); разделы **Identity** / **Features** /
  **Presentation** (DetailRow; 🆕 строка `facialExpression` в Features); **status chips** image/vector/TS source/
  checkpoint; навигация ←/→ (кнопки + клавиши, игнорируется при фокузе в input);
  **Copy JSON** / **Use as template** (`_copy`-суффикс) / **Delete** (confirm) / **Edit**.
- 🆕 **Прилипнутый футер:** DialogContent = flex-колонка (`overflow-hidden`), внутри скролл-область
  (`flex-1 overflow-y-auto`) + `shrink-0 border-t` футер с кнопками — кнопки всегда видны и в просмотре,
  и в редактировании, не уезжают со скроллом.
- 🆕 **Save changes / Rename & save → возврат к сетке:** после успеха вызывается `closeDossier()`
  (в пикере — возврат к сетке внутри диалога); re-assign после rename в selection-режиме сохранён.
- **Табы Fields / JSON** (вместо старого спойлера): JSON-таб показывает `metadata.json` со статусом
  `in sync` / `unapplied` / `invalid` (+ 🆕 `rename pending`), кнопки **Reset** и **Apply to fields**
  (парсит → заполняет форму через `metaToForm`; 🆕 имя применяется КАК ЕСТЬ — прежний кламп, молча откатывавший
  правку originalName, удалён; при смене имени Apply показывает плашку «rename pending» с описанием последствий).
  🆕 **Полный JSON-шаблон по умолчанию:** при добавлении/правке JSON-таб строится через `formToFullMeta(form)`
  (`helpers.ts`) и показывает **ВСЕ поля**, включая дополнительные опциональные — `species`, `skinColor`,
  🆕 `facialExpression`, `headgear`, `facialHair`, `accessories`, `distinctiveFeatures` — пустыми строками, а не
  только базовые. Порядок ключей совпадает с формой (Identity → Features → Presentation). После **Apply to fields**
  JSON остаётся полным. **На сохранение это не влияет:** submit использует `formToMeta(form)`, который опускает
  пустые опциональные поля (чистые данные, как ожидает Zod-схема и скоринг). Форма (Fields-таб) и так
  показывает все строки без скрытия.
- **Edit** (кнопка в досье): досье превращается в форму — DetailRow → EditRow (инпуты/селекты), картинка загружается
  с `GET /portrait-manager/image` (сырой атлас, base64 → preview). 🆕 **originalName редактируемо**: инпут + строка
  `старое → новое` + янтарный бейдж `renaming` + предупреждающая плашка о том, что будет перенесено; кнопка Save
  меняет label на **«Rename & save»**. Картинка опциональна. **Save changes** → `/portrait-manager/update`.
- **Add portrait**: то же досье в режиме `new` — PNG обязателен, имя редактируемое, **Add to library** → `/add`.
- **Drop/click PNG**: клик открывает **нативный OS-диалог в папке портретов** (см. «🖼️ Нативный выбор PNG»);
  drag & drop с валидацией MIME; во время открытия диалога — спиннер «Opening OS file dialog…» + подсказка
  «Not visible? Check the taskbar», повторный клик заблокирован (`editor.picking`).
  🆕 Загрузка файла — passthrough (`optimize-portrait-png.ts`): размеры из IHDR, лимит 24 МБ, исходные байты;
  статус «Image ready for upload» с размером и пояснением: клиент не ресайзит, сервер запечёт статик в 96×80,
  атлас останется as-is.
- **Auto-detect offsets** — `POST /portrait-manager/auto-frame` (только 128×112 атласы); 🆕 для статика скрыт;
  🆕 всегда перезаписывает оба offsets и показывает в плашке их источник (`source: … / …`).
- **🆕 Fill JSON from image** — `POST /portrait-manager/fill-json`; см. «🆕 Fill JSON из картинки» выше.
- **Preview** с размерами: ✓ atlas as-is / ✓ static portrait — будет запечён в 96×80, original статика в originals/;
  🆕 AtlasMap в edit/new рисует **сырой атлас целиком** в натуральную величину с якорем (0,0) — рамки eyes/mouth
  ложатся точно на лицо.
- Валидация обязательных полей и числовых offsets; после успеха `scheduleReload` (автоэкспорт TS успевает
  отработать, а `--watch-exclude` не рестартит сервер).
  **Selection-режим (пикер замены):** баннер «Replacing portrait for <unit>» + current nid (🆕 из локального
  `currentPortrait`, а не из снапшота); ✓ на карточке = быстрый assign; в досье — «Use this portrait»
  (disabled если current/без картинки) / «Assigned — current»; Cancel закрывает диалог.
  **Нюансы рендера:**
- Нативные `<select>` в тёмной теме: фон `bg-background` + `[&>option]:bg-popover [&>option]:text-popover-foreground` —
  иначе Windows-Chrome рисует попап белым, а текст наследуется светлый (белое по белому).
- `SCROLL_CLS` для скроллбаров модалок — тонкие, в цветах темы.
- **`BACKEND_ORIGIN` (`constants.ts`) / `backendOrigin()` (`helpers.ts`)** — прямые fetch'и в `http://localhost:8000`
  МИМО Vite-proxy: относительный `/portrait-manager/image` в dev получает SPA-fallback (index.html, 200) → битая
  картинка. `isPngBytes()` проверяет 8-байтовую PNG-сигнатуру и явно сообщает, если ответ — не PNG.

---

## 🆕 Живое обновление портретов без перезагрузки страницы

### Проблема

`CharactersPanel` и модалки ставят URL портрета один раз при монтировании:

```
/portraits/<name>.png?unitNid=<unit>&project=<directory>&v=<sessionVersion>
```

`sessionVersion` бампится **только** при assign'е (`handlePortraitChanged`). Если пользователь заменяет
**сам PNG** в Portrait Manager, файл на диске новый, ETag новый, но URL в DOM не меняется → браузер
держит старую картинку. Раньше требовался F5, чтобы увидеть новый арт.

### Решение — шина `portrait-live-refresh`

Архитектура не требует правок `CharactersPanel`, `CharacterDetailModal`, `portrait-image.tsx` и других
потребителей портретов. Все работают на существующем `?v=`-паттерне, шина дописывает новые версии прямо в DOM.

```text
🆕 client/src/lib/portrait-live-refresh.ts (синглтон)
│
├── BroadcastChannel('portrait-library') — синхронизация между вкладками
├── CustomEvent('portrait-library-changed') — синхронизация внутри вкладки
├── MutationObserver — ловит картинки, смонтированные после события
│                      (открытие модалок, ленивые сетки)
└── Polling GET /portrait-library-version каждые 5 с
— ловит правки из других процессов (CLI-синк, Electron, другой браузер)
и изменения копий в *.ltproj
```

**Триггеры публикации события:**

- `api-call.ts` — после успешного `POST /portrait-manager/{add,update,delete,assign}` автоматически публикует
  событие через `notifyPortraitsChanged(names)`.
- `window.__refreshPortraits()` — ручной триггер из консоли разработчика.
  **Применение новой версии:**

1. Событие `portrait-library-changed` приходит с `version = max(Date.now(), targetVersion + 1)`.
2. Шина ищет все `<img>` в DOM, у которых `src` содержит `/portraits/`.
3. Парсит `?v=<current>` из URL; если current < target → подменяет на `?v=<target>` (остальные query-параметры,
   включая `project=`, сохраняются через `URLSearchParams`).
4. Браузер видит новый URL → запрашивает новую картинку у сервера (ETag mismatch → 200 вместо 304).
5. Для изображений, которые появятся **позже** (открытие модалки через 200 мс), MutationObserver
   применит ту же версию при вставке в DOM.
   **Коллизия с `sessionVersion`:** React не переписывает `src` атрибут, пока проп не изменился. Поэтому
   DOM-правка шины живёт до следующего собственного bump'а компонента (после assign), который всегда ≥ targetVersion.

### Эндпоинт `/portrait-library-version`

```
GET /portrait-library-version?since=<ms>&directory=_spore-to-warlord.ltproj
→ {
success: true,
version: <max mtime всех PNG>,
since: <повтор query>,
count: <число PNG>,
dirs: <число отсканированных директорий>,
changed: [<имена, чей mtime > since>]   // без .png
}
```

Сканирует:

- `server/assets/portraits/` (библиотека — всегда);
- `<lt-maker-dir>/*.ltproj/resources/portraits/` (копии проектов);
- если передан `directory` — только указанный проект + библиотека.
  **Клиентский поллинг (в `portrait-live-refresh.ts`):**
- интервал 5 с, только когда вкладка видимая (`visibilityState === 'visible'`);
- фокус и возвращение из background запускают немедленный poll;
- первый ответ = базовая линия (не бампим ничего);
- если `changed.length > 0` → `targetVersion = max(targetVersion, data.version, Date.now())` → DOM-bump.

### Что покрывает

| Сценарий | Результат |
|----------|-----------|
| Замена картинки в пикере поверх страницы игры | ✅ мгновенно |
| Менеджер в соседней вкладке того же браузера | ✅ мгновенно (BroadcastChannel) |
| Менеджер в Electron / другом браузере, CLI-синк | ✅ ≤5 с (polling) |
| Портрет назначен другому юниту (assign) | ✅ (свой bump + шина) |
| Модалка персонажа/дженерика, открытая **после** замены | ✅ (MutationObserver) |
| Портрета раньше **не было** → карточка показывала `<User/>` | ❌ `<img>` в DOM нет, бампить нечего |

Последний случай лечится только подпиской компонента на шину через `useSyncExternalStore` (ре-рендер вместо
DOM-правки) — требует правок потребителя.
---

## 🖼️ Нативный выбор PNG: OS-диалог в папке портретов

Клик по drop-зоне в досье (Edit/New) открывает **настоящий OS-диалог**, стартующий в
`server/assets/portraits` — даже из обычного браузера (сервер на той же машине).

### Цепочка выбора (`client/src/lib/portrait-file-picker.ts`)

```text
1. Electron → IPC dialog:open-portrait (main.js: dialog.showOpenDialog, defaultPath = resolvePortraitsDir)
2. Браузер Windows → POST /portrait-manager/pick-file → тёплый PowerShell + WinForms OpenFileDialog
(InitialDirectory = server/assets/portraits) → { canceled, filePath, fileName, base64 } → File
3. Fallback (не-Windows / серверный путь недоступен) → File System Access API → скрытый <input type=file>
```

### Протокол тёплого процесса (`server/lib/native-portrait-picker.ts`)

Один PowerShell (`-NoProfile -STA -Command`) живёт при сервере; прогрев `warmNativePortraitPicker()` при старте
(холодный старт ~1–3 с happens один раз, не на каждый клик). Обмен по stdin/stdout:

```text
stdin  (Deno → PS): строка = base64(UTF-8 initialDir); 'EXIT' — завершение
stdout (PS → Deno): READY                — процесс готов
OPEN                 — диалог вызван (ShowDialog пошёл)
OK <base64 path>     — файл выбран
CANCEL               — пользователь отменил
ERR <base64 message> — ошибка PowerShell
```

Base64 с обеих сторон — никаких проблем с кодировками консоли и пробелами/кириллицей в путях.
stderr PowerShell дренируется в консоль сервера (`[portrait-picker][powershell] …`).

### ⚠️ Грабли видимости диалога (FIX «не открывается / висит»)

1. **Фоновый процесс не получает foreground.** PowerShell — дитя Deno; Windows открывает его диалог **ПОЗАДИ**
   окон браузера. Трюк `$owner.TopMost = $true` **без `$owner.Show()` не работает** (handle не создан/не показан).
   Диалог есть, но невидим → fetch висит вечно → очередь пиков клинит.
2. **Owner за экраном уводит диалог за экран.** Попытка спрятать owner в `(-32000, -32000)` ломает видимость:
   стандартный `OpenFileDialog` позиционируется **ОТНОСИТЕЛЬНО owner** → диалог тоже открывается за экраном.
3. **ФИНАЛЬНЫЙ FIX:** owner невидим, но **НА ЭКРАНЕ** — `1×1`, `Opacity = 0`, `FormBorderStyle = None`,
   `ShowInTaskbar = false`, `Location` = центр `PrimaryScreen.WorkingArea`, обязательно `Show()` + `Activate()`,
   `TopMost = $true`. Owned-окно всегда выше своего topmost-owner → **диалог по центру поверх всех окон**.
   После выбора owner закрывается/Dispose.

### Надёжность серверной части

- **OPEN-маркер с таймаутом 20 с** — отличает «stdin не дошёл до PowerShell» от «диалог невидим»; в консоли сервера
  видно `dialog opened — waiting for user selection`.
- **Watchdog выбора 5 мин** (`PICK_TIMEOUT_MS`) — зависший диалог не держит очередь вечно.
- **Busy-guard:** второй параллельный клик → `409 { success:false, busy:true }` (не плодим диалоги).
- **Само-сброс при обрыве:** `req.signal` abort (клиент отвалился / timeout / вкладка закрыта) → `resetChild()`
  (kill PowerShell, очистка буфера) → следующий клик поднимет процесс заново.
- **`?probe=1`** — `ensureChild` БЕЗ открытия диалога → `{ supported:true }` или `{ supported:false, error }`;
  клиент пробует при монтировании менеджера и заранее знает, рабочая ли серверная ветка.
- Прогрев/смерть процесса логируются; `resetChild` на exit — следующий вызов поднимет заново.

### Клиентская часть

- **`probeServerPortraitPicker()`** при монтировании менеджера (25 с таймаут) → `serverSupport: yes/no/unknown`;
  на клике сразу идём по рабочей ветке, не тратя user activation на мёртвый fallback.
- **Ошибки НЕ глотаются:** `pickServer` бросает `Error` → менеджер показывает красный alert **«File dialog failed»**
  с текстом ошибки + подсказкой про drag & drop. Busy (409) пробрасывается без fallback-диалога.
- **`picking`-состояние** (`DossierEditorApi.picking`): досье показывает спиннер «Opening OS file dialog…» +
  «Not visible? Check the taskbar», курсор `wait`, повторный клик заблокирован.
- **Таймаут серверного диалога 3 мин** (AbortController) — при любой проблеме пользователь получает видимую ошибку,
  а не вечную «прогрузку».
- **Скрытый input не висит:** если за 1.5 с фокус не ушёл (`document.hasFocus()` всё ещё true) — браузер заблокировал
  диалог (истёк user activation после await) → явная ошибка «Click again or drag & drop»; событие `cancel`
  поддерживается; `showOpenFilePicker` SecurityError → input, AbortError → null.

### Electron-ветка

- `main.js`: `ipcMain.handle('dialog:open-portrait')` → `resolvePortraitsDir(hint)` (кандидаты dev/packaged +
  fallback `app.getPath('pictures')`) → `dialog.showOpenDialog(win, { filters: PNG, properties: ['openFile'] })` →
  `{ canceled, filePath, fileName, base64 }`.
- `preload.js`: `'dialog:open-portrait'` в whitelist `invoke`.

### Диагностика

- `deno task server` =
  `deno run --allow-all --watch --watch-exclude=portrait-processing/all-portrait-options.ts server.ts`
  (Deno 2.9.8 LTS) — `--allow-all` покрывает `Deno.Command("powershell.exe")`; при урезанных правах пикер упадёт на
  spawn (ошибка видна в probe/alert).
- Probe без диалога:
  `Invoke-WebRequest -Method POST 'http://localhost:8000/portrait-manager/pick-file?probe=1' -UseBasicParsing`
  → `{"success":true,"supported":true,"probe":true}`.
- Реальный тест: тот же URL без `?probe=1` — диалог должен появиться **по центру поверх всех окон**; запрос висит,
  пока пользователь выбирает/отменяет (это нормально).
- Логи сервера: `[portrait-picker] spawning warm powershell picker…` / `warm powershell picker READY` /
  `pick requested, initial dir: …` / `dialog opened — waiting for user selection` / `picked: <path> (N bytes)` /
  `pick canceled` / `pick failed: …` / `powershell exited, code: …`.