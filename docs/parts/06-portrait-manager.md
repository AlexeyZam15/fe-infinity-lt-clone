## 🎨 Portrait Manager: библиотека портретов через UI

**Страница** `/#/portraits`, вход — иконка в шапке главной; тот же компонент работает как пикер назначения
в `PortraitPickerDialog` (открывается кнопкой **Assign portrait** в карточке персонажа). **Клиент**
`client/src/routes/portrait-manager/` (оркестратор + types/constants/helpers + optimize-portrait-png +
atlas/ + components), `portrait-manager-page.tsx` — обёртка (`default` для роутера, `{ PortraitManager }`
для пикера). **Сервер** `server/routes/portrait-manager.ts` + `lib/native-portrait-picker.ts`.
Мутации идут через оверлей + раскатку, а не прямой записью TS. Эндпоинты — «📡 API Endpoints».

### Runtime-библиотека: оверлей + автоэкспорт TS

- `all-portrait-options.ts` в графе модулей → его запись рестартила `deno run --watch`. Поэтому runtime-правки
  живут в `data/portrait-library.json` (`{version, updatedAt, upserts[], deleted[]}`) вне графа модулей.
- При старте `applyPortraitLibraryOverlay()` накатывает оверлей на импортированный массив **IN PLACE** —
  скоринг / LLM-выбор / `/game-roster` видят актуальную библиотеку без рестарта.
- **Автоэкспорт:** после каждой мутации дебаунс ~800 мс → `exportPortraitLibraryToTsSource()` сворачивает оверлей
  в TS (атомарно tmp+rename, skip если контент не изменился) и обнуляет оверлей. Безопасно благодаря
  `--watch-exclude=portrait-processing/all-portrait-options.ts`. Серия мутаций коалесится; рекурсии нет.
- `inTsSource` — лишь индикатор «попал в git-источник»; до автоэкспорта портрет уже виден и usable.
- Ручные команды: `portraits:export-ts`, `portraits:sync-projects`, `portraits:backfill-metadata`.

### Инварианты мутаций

**Add** — порядок критичен: падение до записей не оставляет частичных данных.
Валидация (Zod + `cleanName`) → PNG по байтам (сигнатура/IHDR/IEND, лимит 32 МБ base64) →
подготовка (статик: original + bake 96×80; атлас: lossless as-is) → static rule (≠128×112 → offsets `[0,0]`) →
**эмбеддинг ДО записей** (прокси :5000 недоступен → 502, ничего не сохранено) → PNG + `invalidatePortraitImageCache`
→ вектор в `data/` **и** `seed-data/` → checkpoint → оверлей → `addedAt` → автоэкспорт + `pushToProjects`
(warnings в ответ) → публикация `portrait-library-changed`.

- 🆕 **Идемпотентность:** коллизия имени проверяется ПОСЛЕ подготовки байтов. Если под именем уже лежит
  байт-в-байт тот же PNG — ответ `200 { success:true, unchanged:true, portrait:<existing> }`, новая запись не
  создаётся (повторное сохранение той же генерации не плодит `_ai`). Иначе — прежний `409 already exists`.
- 🆕 **Источник атласа:** `body.originalImageBase64` (или сырой PNG кэша генерации) пишется в
  `originals/<name>.source.png` только для атласов; у статиков нетронутый аплоад и так лежит в `<name>.png`.
- 🆕 После успеха вызывается `markPortraitGenerationConsumed(name)` — кэш генерации юнита помечается consumed.
  **Update** — rename только при явном `rename:true` (иначе 400 с пояснением); отсутствие портрета → 404.
  Rename выполняется первым (`rename-portrait.ts`, отчёт → warnings), дальше всё под **новым** именем;
  🆕 `.source.png` переносится за именем. Картинка опциональна: статик без картинки re-bake из `originals/`,
  атлас legacy-original снимает; перезапись только если байты отличаются. 🆕 При новой картинке-атласе
  `originalImageBase64` обновляет `.source.png`; при смене атласа на статик старый `.source.png` удаляется.
  Эмбеддинг переиспользуется при неизменном тексте (иначе 502 до записей); старые векторы обоих gender-типов
  удаляются, `oldId` переиспользуется. Затем checkpoint + оверлей + автоэкспорт + `pushToProjects(...)` + шина.
  🆕 Update с новой картинкой тоже вызывает `markPortraitGenerationConsumed(name)`.
  **Delete** — оверлей `deleted[]` + in-memory splice → PNG + invalidate → original статика (`removeOriginalPortrait`)
  → 🆕 `.source.png` (`removeGeneratedSource`) → векторы из `data/` и `seed-data/` → checkpoint + `addedAt` →
  автоэкспорт → шина (URL даст 404 → fallback `<User/>`).
  ⚠️ Копии внутри существующих `*.ltproj` **не трогаются** — работающие игры продолжают работать.
  **Assign** — валидация (`*.ltproj`, anti-traversal) → проект и библиотечный PNG существуют (иначе 404) →
  метаданные: TS → оверлей → checkpoint → если `portrait_nid` уже равен имени → `{unchanged:true, gameUpdated:false}`
  → копия PNG в проект → `portraits.json` upsert (`blinking_offset`, `smiling_offset`, `info_offset: 0`) →
  `units.json` `portrait_nid` → БД при переданном `gameNid` (`characters[].unitData.portrait_nid` + `portraitMetadata`,
  `usedPortraits` add/remove предыдущего если больше не используется) → ответ
  `{ portraitNid, metadata, gameUpdated, previousPortraitNid }` → шина.
  Клиент: `onAssigned` → `rosterVersion + 1` + `sessionVersion = Date.now()`.

### Fill JSON и бэкапилл

Конвейеры — «🎨 Портреты: конвейеры» (4 и 5). Поведение формы: Fill JSON disabled без картинки, применяет
**полный** JSON (включая `hairstyle` — обязательный ключ vision) и **всегда** offsets сервера при успешном
детекте (`keepOffsets` только для `fallback`/`static`), показывает `offsetsSource`; `originalName` не перезаписывает
никогда. Бэкапилл (v4) запускается сам при первом `GET /portrait-manager/list` (один раз на процесс);
`hairstyle` текстовым LLM не добирается — только гигиена и games-pass (см. Конвейер 5).

### 🆕 Build atlas 128×112: офлайн-сборка атласа в досье

Кнопка **Build atlas 128×112** рядом с Fill JSON (в табах Fields и JSON, режимы new/edit). Работает
**полностью офлайн** — ни LLM, ни серверных вызовов; движок и его модули описаны в
«🎨 Портреты: конвейеры» → «Конвейер 7» (ENGINE_V 246 / Раунды 222–226; детектор MIRROR_RULES_V 4,
живописцы глаз синхронны по Раунды 225/225б/225в, рот/клыки/`frames.ts`/`smile-side.ts` сверены с 246 без изменений).
Поведение:

- Активна, когда загружена картинка (`editor.previewUrl`), и не идёт загрузка/пик/submit. Вход 128×112
  **не кропится** в main (ветка `cropMainFromAtlas` удалена): уже-атлас обрабатывается как обычная картинка —
  детектор смотрит на весь кадр вместе с патчами, поэтому пересобирать сохранённый атлас бессмысленно
  (старая геометрия запечена в его пикселях); для пересборки грузят исходник (`originals/<name>.source.png`
  или свежую генерацию).
- Прогресс показывается в том же status-alert («Loading the portrait…» → «Checking facing…» →
  «Detecting eyes, mouth and fangs…» → «Painting blink / talk / smile frames…» →
  «Fitting the eye/mouth patch windows and assembling the atlas…»).
- Результат уходит в форму **штатным `editor.onFile(File)`** — тот же passthrough, что и у обычной загрузки
  (`preparePortraitPng` читает IHDR → 128×112 → «stored as-is»), превью и `dims` обновляются, AtlasMap
  сразу показывает новую разметку.
- **Offsets берутся из результата сборки** (`res.blinkOffset` / `res.smileOffset`), а не из канонических
  констант: окна патчей подобраны по фактической перекраске (`computeAtlasOffsets` по СЫРЫМ кадрам,
  до кейинга/палитры), кадры обрезаны по окнам, поэтому `вариант == main + патч` и второй линии рта не остаётся.
- 🆕 **FE-обработка по умолчанию (игровой атлас без фона в редакторе и игре):** flatten альфы + кейинг фона
  в точный COLORKEY #80A080 (маска/кайма копируются во все кадры — фон попиксельно одинаков, без мерцания),
  палитра ≤256 с исходника, protectKeyEdges по всем кадрам (без «дыр в теле»), углы (96,0)/(96,96) залиты
  точным KEY, мини-иконка — по закеенному 96×80 base. Opt-out `{crisp:false, keyBackground:false}`
  (только для попиксельной сверки с эталонной страницей) — sampled-фон углов, сохранённая альфа, мини по
  полному `f.base`; такой атлас в игре/редакторе даст прямоугольник фона вокруг лица. Флаги пробрасываются
  вызывающим явно; ни один потребитель не включает и не выключает их молча.
- 🆕 **JSON-таб синхронизируется сразу после сборки**: `editor.setJsonText(formToFullMeta(nextForm))`, где
  `nextForm` = текущая форма + новые offsets. Без этого textarea держал СТАРЫЙ снимок → горел «unapplied»,
  и «Apply to fields» парсил старые offsets и возвращал их поверх только что подобранных. После синка
  `jsonText === canonicalJson` → бейдж «in sync», «Apply to fields» неактивна, в JSON сразу новые координаты.
- В плашке результата: было ли зеркало, координаты окон, предупреждение при покрытии <100%
  (размер патча 32×16 задан движком), подсказка проверить карту и сохранить.
- Кнопки Cancel/Save заблокированы на время сборки; `atlasBusy` отражается в подсказке футера
  («Building the atlas offline — nothing is saved yet»).
- Панель «Static portrait — no offsets» теперь прямо предлагает нажать Build atlas, чтобы превратить
  статик в анимированный атлас.
  Сборка **ничего не сохраняет**: решение принимает человек, Save идёт обычным add/update.
  🆕 Save собранного атласа из досье НЕ шлёт `originalImageBase64` (источника генерации тут нет) —
  `.source.png` для таких атласов появится только если портрет позже пересохранят из карточки/пакетного прохода.

### 🆕 AtlasMap: раскладка Раунда 222 (оффсеты — по перекраске, Раунды 222–226)

`components/atlas-map.tsx` показывает картинку, контур main 96×80 и ДВЕ рамки-назначения
(blinkingOffset / smilingOffset) без надписей поверх арта; прочие слоты — тонкая нейтральная сетка.
Сетка слотов соответствует новой раскладке: mini 32×32 в (96,16); фон-углы 32×16 в (96,0)/(96,96);
глаза (96,48)/(96,64); рот (96,80); улыбка (0/32/64,80); talk (0/32/64,96). STATIC — картинка целиком с бейджем W×H.

### Клиент: поведение

- Фильтры/сортировки **клиентские**, сервер не дёргается: поиск по имени/полу/возрасту/виду/vibe/цветам/одежде/
  меткам; gender, age (`AGE_ORDER`), species через канонический `speciesKey()` (дубли видов свёрнуты,
  пусто и human → `human (incl. unspecified)`), issues-only; сортировки name/gender/age/species/newest/oldest
  (`addedAt`, fallback — mtime PNG). Вид сохраняется в `localStorage` (`portrait-manager-view-v1`).
- **Досье = форма**: просмотр / Edit / New, табы Fields/JSON. JSON строится `formToFullMeta(form)` (все поля,
  включая пустые опциональные и `hairstyle`), **submit использует `formToMeta`** (пустые опциональные опускаются).
  Поле `hairstyle` в блоке Features (под `hairColor`) и в просмотре досье; `describeAppearance` показывает
  «цвет hair — стрижка». Apply to fields применяет имя **как есть**; смена имени → статус `rename pending`,
  Save → «Rename & save». Save возвращает к сетке (`closeDossier()`); в selection после rename делается re-assign.
- Дефолты offsets в `EMPTY_FORM` = фолбэки сборщика (Раунд 222): глаза (24,24), рот (24,40).
  После Build atlas / авто-генерации перезаписываются окнами по перекраске.
- Картинка грузится с `GET /portrait-manager/image` (сырой атлас). Загрузка — passthrough: размеры из IHDR,
  лимит 24 МБ, исходные байты. Auto-detect только для 128×112, всегда перезаписывает оба offsets и показывает
  источник; для статика offsets и Auto-detect скрыты.
- **Selection**: `selection.currentPortraitNid` — снапшот родителя, поэтому менеджер ведёт свой `currentPortrait`
  (оптимистично после ответа assign, внешние изменения prop через ref-guard). Сравнение нормализованное
  (без `.png`, без регистра). Исключение в родительском `onAssigned` не превращает успешный assign в ошибку.
- **`BACKEND_ORIGIN` / `backendOrigin()`** — прямые fetch'и в `http://localhost:8000` МИМО Vite-proxy:
  относительный `/portrait-manager/image` в dev получает SPA-fallback (index.html, 200) → битая картинка.
  `isPngBytes()` проверяет 8-байтовую сигнатуру. Нативные `<select>` в тёмной теме требуют
  `[&>option]:bg-popover [&>option]:text-popover-foreground` (иначе белое по белому в Windows-Chrome).

---

## 🔄 Живое обновление портретов без перезагрузки

URL портрета ставится при монтировании (`?v=sessionVersion`), а `sessionVersion` бампится только при assign.
Замена **самого PNG** меняет файл и ETag, но не URL в DOM → браузер держал старую картинку.
**Шина `portrait-live-refresh.ts`** (синглтон, правок потребителей не требует):
`BroadcastChannel('portrait-library')` между вкладками · `CustomEvent('portrait-library-changed')` внутри вкладки ·
`MutationObserver` для картинок, смонтированных позже (модалки, ленивые сетки) · polling
`GET /portrait-library-version` каждые 5 с для правок из других процессов (CLI-синк, Electron, другой браузер).
Триггеры: `api-call.ts` после успешных `add/update/delete/assign` → `notifyPortraitsChanged(names)`;
вручную `window.__refreshPortraits()`.
Применение: `version = max(Date.now(), targetVersion + 1)` → всем `<img>` с `/portraits/` в `src` парсится `?v=`,
и если current < target — подменяется (прочие параметры, включая `project=`, сохраняются через `URLSearchParams`)
→ ETag mismatch → 200. MutationObserver применяет ту же версию к появившимся позже картинкам. DOM-правка живёт
до следующего собственного bump'а компонента (он всегда ≥ target), поэтому коллизий с React нет.
`GET /portrait-library-version?since=<ms>&directory=X.ltproj` → `{ version: <max mtime PNG>, since, count, dirs,
changed[] }`; сканирует библиотеку всегда и `*.ltproj/resources/portraits/` (при `directory` — только этот проект).
Поллинг: только при видимой вкладке, фокус/возврат из background → немедленный poll, первый ответ = базовая линия.
Покрытие: замена в пикере поверх страницы игры и соседняя вкладка — мгновенно; Electron/другой браузер/CLI — ≤5 с;
assign — свой bump + шина; модалка, открытая после замены — MutationObserver.
❌ Не покрыто: портрета раньше не было и карточка показывала `<User/>` — `<img>` в DOM нет; лечится только
подпиской компонента через `useSyncExternalStore`. Частично закрыто `onMissing` + кнопкой Assign portrait:
карточка показывает «No portrait» и даёт назначить портрет без перезагрузки.
---

## 🖼️ Нативный выбор PNG: OS-диалог в папке портретов

**Цепочка** (`lib/portrait-file-picker.ts`): Electron → IPC `dialog:open-portrait`; браузер Windows →
`POST /portrait-manager/pick-file` (тёплый PowerShell + WinForms `OpenFileDialog`, старт в `server/assets/portraits`)
→ `{canceled, filePath, fileName, base64}` → `File`; fallback → File System Access API → скрытый `<input type=file>`.
**Протокол тёплого процесса** (`lib/native-portrait-picker.ts`): один PowerShell живёт при сервере;
прогрев `warmNativePortraitPicker()` (~1–3 с один раз).

```text
spawn:  powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -EncodedCommand <b64>
stdin  (Deno → PS): base64(UTF-8 initialDir); 'EXIT'
stdout (PS → Deno): READY | OPEN | OK <base64 path> | CANCEL | ERR <base64 message>
```

Base64 с обеих сторон — никаких проблем с кодировками консоли и пробелами/кириллицей в путях;
stderr дренируется в консоль сервера.

### FIX «warm failed: picker response timeout» + «powershell exited, code: 1»

Диагностика показала: сам PowerShell + WinForms + handshake исправен (READY за ~1.4 с, probe живого
сервера — 200 за ~1.2 с). Ломался **прогрев на импорте модулей**:

1. **Прогрев перенесён в `server.ts` ПОСЛЕ `serve()`** (`setTimeout(..., 300)`).
   Раньше `warmNativePortraitPicker()` вызывался top-level в `routes/index.ts`, т.е. во время построения
   графа модулей и инициализации БД/библиотеки портретов: event loop был занят синхронной работой,
   `READY` не успевал прочитаться, watchdog ронял прогрев по таймауту, а `resetChild()` убивал процесс
   (отсюда «exited, code: 1»). В `routes/index.ts` top-level вызова больше нет.
2. **Скрипт передаётся через `-EncodedCommand`** (UTF-16LE → base64, `encodePowerShellCommand`):
   многострочный скрипт с кириллицей больше не зависит от квотинга аргументов Windows/PowerShell.
   Именно этот способ проверен диагностикой.
3. **`-NonInteractive -ExecutionPolicy Bypass` + `$ProgressPreference='SilentlyContinue'`** — CLIXML-запись
   «Подготовка модулей к первому использованию» больше не засоряет stderr дочернего процесса.
4. **Прогрев ретраится**: `WARM_TIMEOUT_MS = 45 s`, паузы `[3 s, 10 s]` (3 попытки), отказ не фатален —
   пикер поднимется по требованию. READY логируется с фактической задержкой.
5. **Сброс аккуратный**: `resetChild()` закрывает stdin-writer и помечает kill как ожидаемый
   (`intentionalKills`), в консоли — «powershell stopped (server reset)» вместо пугающего «exited, code: 1»;
   `ensureChild` чистит состояние сам при провале (полумёртвый child не остаётся «готовым»).
6. **Осиротевшие процессы не копятся**: `unload` + `SIGINT` убивают дочерний PowerShell
   (`installShutdownHook`, exit 130 на Ctrl+C).

### ⚠️ Грабли видимости диалога

1. **Фоновый процесс не получает foreground**: PowerShell — дитя Deno, Windows открывает диалог позади браузера.
   `$owner.TopMost = $true` **без `$owner.Show()` не работает** (handle не создан) → диалог есть, но невидим →
   fetch висит вечно → очередь пиков клинит.
2. **Owner за экраном уводит диалог за экран**: `OpenFileDialog` позиционируется относительно owner,
   поэтому спрятать его в `(-32000, -32000)` нельзя.
3. **Рабочее решение**: owner невидим, но **НА ЭКРАНЕ** — `1×1`, `Opacity = 0`, `FormBorderStyle = None`,
   `ShowInTaskbar = false`, `Location` = центр `PrimaryScreen.WorkingArea`, обязательно `Show()` + `Activate()`,
   `TopMost = $true`. Owned-окно всегда выше topmost-owner → диалог по центру поверх всех окон; затем Dispose.

### Надёжность

**Сервер:** OPEN-маркер с таймаутом 20 с (отличает «stdin не дошёл» от «диалог невидим»); watchdog выбора 5 мин
(`PICK_TIMEOUT_MS`); busy-guard — второй параллельный клик → `409 {busy:true}`; само-сброс при `req.signal` abort →
`resetChild()`; `?probe=1` — `ensureChild` без диалога; смерть процесса логируется и поднимается заново.
**Клиент:** `probeServerPortraitPicker()` при монтировании (**50 с** — под серверный прогрев 45 с, прежние
25 с обрывали probe раньше ответа) → `serverSupport: yes/no/unknown`; ошибки **не глотаются** —
alert «File dialog failed» + подсказка про drag & drop; провал probe оставляет `unknown` (клик всё равно
попробует серверный путь) и пишется в `console.warn`; busy без fallback; состояние `picking`
(спиннер, курсор wait, повторный клик заблокирован); таймаут диалога 3 мин (AbortController); скрытый input
не висит — если за 1.5 с фокус не ушёл (`document.hasFocus()`), браузер заблокировал диалог (истёк user activation)
→ явная ошибка; `showOpenFilePicker` SecurityError → input, AbortError → null.
**Electron:** `main.js` — `resolvePortraitsDir(hint)` (dev/packaged кандидаты + fallback `app.getPath('pictures')`)
→ `dialog.showOpenDialog` (фильтр PNG) → base64; `preload.js` — канал в whitelist `invoke`.
**Диагностика:** `deno task server` идёт с `--allow-all` — он покрывает `Deno.Command("powershell.exe")`;
при урезанных правах пикер падает на spawn (видно в probe/alert). Probe:

```powershell
Invoke-WebRequest -Method POST 'http://localhost:8000/portrait-manager/pick-file?probe=1' -UseBasicParsing
```

Реальный тест — тот же URL без `?probe=1`: запрос висит, пока пользователь выбирает/отменяет (это нормально).
Ожидаемая последовательность в консоли после рестарта: `Listening on http://localhost:8000/` →
`[portrait-picker] spawning warm powershell picker…` → `[portrait-picker] warm powershell picker READY (~1200 ms)`.