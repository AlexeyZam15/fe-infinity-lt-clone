### C:\fe-infinity-lt-clone\fe-infinity-lt\docs\parts\06-portrait-manager.md

## 🎨 Portrait Manager: библиотека портретов через UI

**Страница** `/#/portraits`, вход — иконка в шапке главной; тот же компонент работает как пикер назначения
в `PortraitPickerDialog` (открывается кнопкой **Assign portrait** в карточке персонажа). **Клиент**
`client/src/routes/portrait-manager/` (оркестратор + types/constants/helpers + optimize-portrait-png + components),
`portrait-manager-page.tsx` — обёртка (`default` для роутера, `{ PortraitManager }` для пикера). **Сервер**
`server/routes/portrait-manager.ts` + `lib/native-portrait-picker.ts`.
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
Валидация (Zod + `cleanName`, дубль имени → 409) → PNG по байтам (сигнатура/IHDR/IEND, лимит 32 МБ base64) →
подготовка (статик: original + bake 96×80; атлас: lossless as-is) → static rule (≠128×112 → offsets `[0,0]`) →
**эмбеддинг ДО записей** (прокси :5000 недоступен → 502, ничего не сохранено) → PNG + `invalidatePortraitImageCache`
→ вектор в `data/` **и** `seed-data/` → checkpoint → оверлей → `addedAt` → автоэкспорт + `pushToProjects`
(warnings в ответ) → публикация `portrait-library-changed`.
**Update** — rename только при явном `rename:true` (иначе 400 с пояснением); отсутствие портрета → 404.
Rename выполняется первым (`rename-portrait.ts`, отчёт → warnings), дальше всё под **новым** именем.
Картинка опциональна: статик без картинки re-bake из `originals/`, атлас legacy-original снимает; перезапись
только если байты отличаются. Эмбеддинг переиспользуется при неизменном тексте (иначе 502 до записей);
старые векторы обоих gender-типов удаляются, `oldId` переиспользуется. Затем checkpoint + оверлей + автоэкспорт

+ `pushToProjects(name, meta, imageChanged || renamed)` + шина.
  **Delete** — оверлей `deleted[]` + in-memory splice → PNG + invalidate → original статика (`removeOriginalPortrait`)
  → векторы из `data/` и `seed-data/` → checkpoint + `addedAt` → автоэкспорт → шина (URL даст 404 → fallback `<User/>`).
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
**полный** JSON (включая 🆕 `hairstyle` — обязательный ключ vision) и **всегда** offsets сервера при успешном
детекте (`keepOffsets` только для `fallback`/`static`), показывает `offsetsSource`; `originalName` не перезаписывает
никогда. Бэкапилл (v4) запускается сам при первом `GET /portrait-manager/list` (один раз на процесс);
`hairstyle` текстовым LLM не добирается — только гигиена и games-pass (см. Конвейер 5).

### Клиент: поведение

- Фильтры/сортировки **клиентские**, сервер не дёргается: поиск по имени/полу/возрасту/виду/vibe/цветам/одежде/
  меткам; gender, age (`AGE_ORDER`), species через канонический `speciesKey()` (дубли видов свёрнуты,
  пусто и human → `human (incl. unspecified)`), issues-only; сортировки name/gender/age/species/newest/oldest
  (`addedAt`, fallback — mtime PNG). Вид сохраняется в `localStorage` (`portrait-manager-view-v1`).
- **Досье = форма**: просмотр / Edit / New, табы Fields/JSON. JSON строится `formToFullMeta(form)` (все поля,
  включая пустые опциональные и 🆕 `hairstyle`), **submit использует `formToMeta`** (пустые опциональные опускаются).
  🆕 Поле `hairstyle` в блоке Features (под `hairColor`) и в просмотре досье; `describeAppearance` показывает
  «цвет hair — стрижка». Apply to fields применяет имя **как есть**; смена имени → статус `rename pending`,
  Save → «Rename & save». Save возвращает к сетке (`closeDossier()`); в selection после rename делается re-assign.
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
до следующего собственного bump'а компонента (он всегда ≥ target), поэтому коллизии с React нет.
`GET /portrait-library-version?since=<ms>&directory=X.ltproj` → `{ version: <max mtime PNG>, since, count, dirs,
changed[] }`; сканирует библиотеку всегда и `*.ltproj/resources/portraits/` (при `directory` — только этот проект).
Поллинг: только при видимой вкладке, фокус/возврат из background → немедленный poll, первый ответ = базовая линия.
Покрытие: замена в пикере поверх страницы игры и соседняя вкладка — мгновенно; Electron/другой браузер/CLI — ≤5 с;
assign — свой bump + шина; модалка, открытая после замены — MutationObserver.
❌ Не покрыто: портрета раньше не было и карточка показывала `<User/>` — `<img>` в DOM нет; лечится только
подпиской компонента через `useSyncExternalStore`. 🆕 Частично закрыто `onMissing` + кнопкой Assign portrait:
карточка показывает «No portrait» и даёт назначить портрет без перезагрузки.
---

## 🖼️ Нативный выбор PNG: OS-диалог в папке портретов

**Цепочка** (`lib/portrait-file-picker.ts`): Electron → IPC `dialog:open-portrait`; браузер Windows →
`POST /portrait-manager/pick-file` (тёплый PowerShell + WinForms `OpenFileDialog`, старт в `server/assets/portraits`)
→ `{canceled, filePath, fileName, base64}` → `File`; fallback → File System Access API → скрытый `<input type=file>`.
**Протокол тёплого процесса** (`lib/native-portrait-picker.ts`): один PowerShell (`-NoProfile -STA -Command`)
живёт при сервере, прогрев `warmNativePortraitPicker()` при старте (~1–3 с один раз).

```text
stdin  (Deno → PS): base64(UTF-8 initialDir); 'EXIT'
stdout (PS → Deno): READY | OPEN | OK <base64 path> | CANCEL | ERR <base64 message>
```

Base64 с обеих сторон — никаких проблем с кодировками консоли и пробелами/кириллицей в путях;
stderr дренируется в консоль сервера.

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
**Клиент:** `probeServerPortraitPicker()` при монтировании (25 с) → `serverSupport: yes/no/unknown`; ошибки
**не глотаются** — alert «File dialog failed» + подсказка про drag & drop; busy без fallback; состояние `picking`
(спиннер, курсор wait, повторный клик заблокирован); таймаут диалога 3 мин (AbortController); скрытый input
не висит — если за 1.5 с фокус не ушёл (`document.hasFocus()`), браузер заблокировал диалог (истёк user activation)
→ явная ошибка; `showOpenFilePicker` SecurityError → input, AbortError → null.
**Electron:** `main.js` — `resolvePortraitsDir(hint)` (dev/packaged кандидаты + fallback `app.getPath('pictures')`)
→ `dialog.showOpenDialog` (фильтр PNG) → base64; `preload.js` — канал в whitelist `invoke`.
**Диагностика:** `deno task server` идёт с `--allow-all` — он покрывает `Deno.Command("powershell.exe")`;
при урезанных правах пикер падает на spawn (видно в probe/alert). Probe:
`Invoke-WebRequest -Method POST 'http://localhost:8000/portrait-manager/pick-file?probe=1' -UseBasicParsing`.
Реальный тест — тот же URL без `?probe=1`: запрос висит, пока пользователь выбирает/отменяет (это нормально).
---