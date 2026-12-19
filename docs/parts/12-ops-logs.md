## 🎮 Incomplete Games System

**Игра считается incomplete, если `chapters.length === 0`.**
| Тип | Условие | Цвет | Отображение |
|-----|---------|------|-------------|
| **Interrupted** | `!worldSummary \|\| !initialGameIdea` | 🟡 | "Incomplete — creation was interrupted" + **Resume
Creation** |
| **Awaiting first chapter** | `!!worldSummary && !!initialGameIdea` | 🔵 | "Ready — generate first chapter to play" + *
*Generate Prologue** |
| Локация | Interrupted | Awaiting first chapter |
|---------|-------------|------------------------|
| `games-grid.tsx` | Янтарный текст под карточкой | Синий текст под карточкой |
| `GameDetailActions.tsx` | AlertCircle (amber) + Resume Creation | Sparkles (blue) + Generate Prologue |
| `WorldLorePanel.tsx` | Подсказка «resume creation to continue» | Бейдж **Pre-prologue**, панель раскрыта |
| `NewGameModal.tsx` | — | "...you'll generate the first chapter separately" |
| LT Maker | — | Проект открывается без глав, Test-экшены выключены |

### Polling создания игры (`useGameDetail.ts`)

Создание считается завершённым при **любом** из:

- `res.game.chapters.length > 0` (старый flow);
- `!!initialGameIdea && !!worldSummary && chapters.length === 0` (Вариант B).
  После этого — `navigate(/games/:nid, { replace: true })` + `window.location.reload()`.

---

## 👥 Characters Panel Grouping

| Секция | Цвет | Критерий |
|--------|------|----------|
| ⭐ Protagonist | Жёлтый | `unitData.nid === level.party` последней главы |
| 🟦 Main Party | Синий | `firstSeenAs === "ally"` |
| 🟩 Allies & NPCs | Зелёный | `"allied NPC"` / `"non-playable character"` |
| 🟥 Enemies & Bosses | Красный | `"boss"` / `"enemy non-boss"` |
| 💀 Fallen | Серый | Есть в `game.deadCharacters` (tolerant: `characterNid \|\| name \|\| firstName`) |
| 🟧 Generic Forces | Оранжевый | 🆕 Дженерики из `chapters[].level.units`, группа = `klass\|faction\|team`, ×N + Lv. X–Y + фракция; клик → `UnitDetailModal` |
| ⬜ Other Units | Slate | 🆕 Именованные юниты уровней, которых нет в `game.characters` (UnitData из `/game-roster`); клик → `UnitDetailModal` |

**5-level fallback для Protagonist:** `level.party` → первый `ally` в `chapters[0].newCharacters` → первый `ally`
среди всех → первый из `initialGameIdea.characterIdeas` → первый персонаж в списке.
Дополнительно:

- Персонажи **дедуплицируются по nid** (сервер иногда возвращал дубли между главами — 🆕 исправлено в `mergeCharacters`).
- Все персонажи проходят **гидратацию** живыми данными `/game-roster` (unitData из units.json) — см. «🪖 Ростер всех
  юнитов».
- Технические юниты `Wall*` / `Snag*` в ростер не попадают (`isObstacleKlass`).
- Gender-фильтр действует только на персонажей; поиск матчит также класс/фракцию дженериков.
- 🆕 После замены портрета (`handlePortraitChanged`): `rosterVersion + 1` → перезапрос ростера, `sessionVersion`
  bump → cache-bust всех URL; лицо обновляется синхронно.
- 🆕 Живое обновление: при изменении PNG в менеджере (даже без assign) шина `portrait-live-refresh`
  подставляет новый `?v=` всем `<img src*="/portraits/">` в DOM без перезагрузки страницы.
- 🆕 URL портрета несёт `project=<directory>` — сервер отдаёт PNG именно этого проекта (фикс залипшего портрета).
- 🆕 **Внешность — случайный ролл, а не канон**: кнопка **Re-roll look** в карточке перерождает лицо/волосы/одежду/
  палитру; характер и лор не меняются. Раса **sticky** (лор → прошлый снапшот), а видовая анатомия (`raceTraits`)
  **одинакова у всех персонажей одной расы** — дословная копия общего канона `data/race-dossiers/<gameNid>.json`.
- 🆕 **Выражение — под характер, а не кубик** (волна 15): кнопка **Re-pick expression** (иконка `Smile`) шлёт
  `POST /appearance-dossier { pickExpression:true }` — LLM выбирает один из 8 залоченных блоков по
  personality/role/backstory и возвращает `expressionReason`; меняются **только** `expression` и `portraitPrompt`,
  остальные 13 полей байт-в-байт. Превью при этом штатно становится `stale`.
- 🆕 Открытие карточки **не шлёт запросов** на досье (ленивая дозаливка расы удалена): раса и промпт освежаются
  на сервере при чтении БД и при нажатии кнопок.

---

## 🌐 Slug / NID: обработка не-ASCII названий

`sluggify()` выбрасывает не-ASCII, поэтому русский title дал бы NID `_-`. Клиент передаёт **два названия**:
`title` (для UI, любой язык) и `originalTitle` (английский, для slug/NID/пути).

```typescript
// server/game-engine-io/initialize-project.ts
const projectSlug = sluggify(originalTitle || title);
const projectNid = projectSlug;
const newProjectNameEndingInDotLtProj = `_${projectSlug}.ltproj`;
```

`WorldLorePanel` показывает `originalTitle`, если оно отличается от `title`.
---

## 🚀 Запуск проекта

### Терминал 1 — Backend (Deno)

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno task server
# = deno run --allow-all --watch --watch-exclude=portrait-processing/all-portrait-options.ts server.ts
# (Deno 2.9.8 LTS)
# 🆕 Автоперезагрузка при изменении файлов (--watch), ИСКЛЮЧАЯ all-portrait-options.ts —
#    запись TS при автоэкспорте портретов НЕ рестартит сервер
# --allow-all обязателен: нативный пикер портретов спавнит powershell.exe (Deno.Command)
```

**Дополнительные deno-task'и и CLI (server/):**
| Таск / команда | Назначение |
|------|---------|
| `deno task server` | Dev-сервер с автоперезагрузкой |
| `deno task portraits:export-ts` | 🆕 Ручной экспорт runtime-оверлея в `all-portrait-options.ts`. Обычно не нужен —
автоэкспорт делает это сам на каждой мутации |
| `deno task portraits:sync-projects` | 🆕 Массовая раскатка портретов из библиотеки во все `*.ltproj` (PNG +
portraits.json). Автоматически запускается при assign из менеджера |
| 🆕 `deno task portraits:backfill-metadata` | 🆕 **Волна 16:** ручной прогон бэкапилла новых полей метаданных
(`facialExpression` / `skinColor` / `species`) для уже созданных портретов библиотеки и персонажей игр;
маркер прогресса не даёт перемалывать заполненное |
| `deno run --allow-all portrait-processing/optimize-portrait-png.ts [name] [--no-key] [--no-bake]` | 🆕 Подготовка всей
библиотеки или одного портрета: статики запекаются в 96×80 из `originals/` (если есть) или текущего файла; атласы
128×112 проходят lossless as-is, legacy-оригиналы атласов снимаются; `--no-key` — без правки фона; `--no-bake` — без
bake статиков |
| `deno run --allow-all portrait-processing/repair-portrait-refs.ts [--dry-run] [project.ltproj]` | 🆕 Починка ссылок:
PNG+manifest в проектах, валидность PNG по содержимому, регистрация PNG-сирот; не зависит от читаемости units.json |
| 🆕 `deno run --allow-all portrait-processing/auto-frame-portrait.ts [path.png]` | 🆕 Волна 16: прогон content-driven
детекта offsets на конкретном атласе с печатью `{ blinkingOffset, smilingOffset, blinkSource, mouthSource, notes }` |
| 🆕
`deno check ai/universe-canon.ts ai/portrait-expression-library.ts ai/types/appearance-dossier.ts ai/types/race-dossier.ts ai/race-dossier-store.ts ai/build-portrait-prompt.ts ai/gen-appearance-dossier.ts ai/gen-race-dossier.ts routes/appearance-dossier.ts routes/portrait-manager-generate.ts routes/portrait-manager-fill-json.ts portrait-processing/backfill-portrait-metadata.ts portrait-processing/canonical-species.ts portrait-processing/auto-frame-portrait.ts` |
Проверка типов конвейера внешности, выражений, канона вселенной и 🆕 vision/backfill/автодетекта после правок (🆕
запускать **из `server/`**) |
🆕 **Миграция старых досье** — не deno-task, а вызовы поверх HTTP API. С волны 15 канон расы **лечится сам**
(устаревший/legacy перегенерируется при первом касании `/appearance-dossier`), поэтому обязательны только два шага:
A: любой `POST /appearance-dossier` со снапшотом (освежение расы/анатомии/expression/summary) →
B: `POST /appearance-dossier { pickExpression:true }` на каждого персонажа (выражение под характер) →
C: проверка `distinctTraits=1` и «имя блока в досье == EXPRESSION — NAME: в промпте».
`forceRace:true` остаётся для **принудительной** перегенерации канона расы.
Полный PowerShell-скрипт и разобранный пример — в «🪖 Ростер всех юнитов» → «Миграция старых досье».

### Терминал 2 — Frontend (Vite)

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npm run dev
# HMR + http://localhost:5173
```

### Терминал 3 — Mantella Proxy (LLM + Embeddings + 🆕 Images + 🆕 Vision)

```powershell
cd P:\Users\Alexey\Desktop\mantella_deepseek
python main.py
# Flask на http://127.0.0.1:5000 (chat/completions + embeddings + 🆕 images/generations + 🆕 vision/chat/completions)
# 🆕 Генерация изображений: модель-селектор = qwen, авто-режим включён,
#    браузер подключён и авторизован в chat.qwen.ai (src/image_gen.py)
# 🆕 Vision-чат (src/vision_chat.py, импорт регистрирует маршрут в main.py):
#    модель-селектор = qwen, авто-режим включён, браузер авторизован в chat.qwen.ai;
#    картинки прикрепляются к чату цепочкой стратегий (paste JS → drop JS → буфер Windows+Ctrl+V
#    → меню «+» → input[type=file]) с верификацией по DOM после каждого файла
```

> **Python-окружения:** движок и редактор на Windows запускаются embedded-питоном
> `electron\python_embed\python.exe` (pygame-ce 2.3.2), **а не `.venv`**. В `.venv` (3.11.9) есть `fonttools`,
> но нет `pygame` — он только для шрифтовой тулзы. Превью шрифтов делать движковым интерпретатором.
---

## 📝 Логи

**Backend:** `server/_logs/ltproj/0.log` (pretty-print JSON), контекст задаётся
`setCurrentLogger({ projectName, chapterNumber })`.

```powershell
python C:\fe-infinity-lt-clone\read-logs.py "portrait,fallback,embedding,error" 30
```

**Фильтры:** `portrait`, `fallback`, `embedding`, `error`, `similarity`, `chapter`, `translate`, `klass`,
`approved-draft`, `reconcile`, `battle-beats`, `cast-allegiance`, `concept-coverage`,
🆕 `appearance-dossier`, 🆕 `race-dossier`, 🆕 `portrait-generate`, 🆕 `universe`,
🆕 `fill-json`, 🆕 `backfill`, 🆕 `vision`
Полезные сообщения пайплайна:

- `Checkpoint saved: …`, `Resuming: skipping …`
- `Resuming from saved generated chapter — skipping LLM generation`
- `Resumed from cache — skipping LLM call`
- `[generateStructuredData: <fn>] Resumed from cache — skipping LLM call`
- 🆕 `[generateStructuredData: <fn>] LLM returned null for N optional field(s) — normalized to omitted keys`
- 🆕 `[generateStructuredData: <fn>] Identical call already in flight — joining it instead of a new LLM request`
- `Batch phase failed — completed branches are cached and will be reused on retry`
- `Translation failed — continuing with English only`
- `displayTranslation missing in LLM response — showing English draft`
- `[append-events] Applied "<lang>" translation to _source for N event(s)`
- `[append-events] Preserved English canon (_source_original) for N event(s)` 🆕
- `[resolve-klass] Unknown class "X" for <unit> -> fallback "Y" (role=...)`
- `[translate-locale] Compiled <po> -> <mo> using Python`
- `[translate-locale] Engine UI: N translations applied`
- `[translate-locale] Engine UI: all N strings already cached — no LLM call`
- `[translate-locale] Reusing N existing translations from <po>`
- `[translate-locale] Wrote events.json: N newly translated, M reused event(s) (applied to _source)`
- `[translate-character-lore] N character(s) already translated — skipped`
- `[translate-character-lore] Translated lore for N character(s) to <lang>`
- `[translateStrings] Deduplicated: N -> M unique strings`
- `[translateStrings] Split into K chunk(s) (budget 8000 chars / 120 strings per chunk)`
- `[classes] Loaded N class nids from <project>`
- `[get-portrait] 🛡️ Class icon <klass>: cropped … → 80x72`
- `[get-portrait] ✗ Class icon NOT FOUND: <klass>`
- 🆕 `[get-portrait] ✓ Serving: <name>.png (from <project>) (N bytes)` — видно, какой проект отдал файл
- 🆕 `[get-portrait] 🖼️ Static portrait WxH — served as-is`
- `[game-roster] Error: …`
- 🆕 `[approved-draft] Blueprint was edited by the user — re-drafting from text`
- 🆕 `Using approved chapter draft — skipping second LLM draft`
- 🆕 `Reconciled initial roster roles against the concept` + `changes: [...]`
- 🆕 `[battle-beats] Compiled in-battle moments`
- 🆕 `[build-events] Prologue economy adapted to concept policy`
- 🆕 `[build-events] Weaponless start: granting scavenged weapon at battle start`
- 🆕 `[build-level] Non-party characters kept out of the player squad`
- 🆕 `[append-party] Created party for protagonist`
- 🆕 `[write-chapter] Restored level integrity` (fixes: [...])
- 🆕 `[genChapterIdea] Draft attempt N/3 failed fidelity checks`
- 🆕 `[genInitialGameIdea] Attempt N/3 failed the cast contract`
- 🆕 `[genInitialGameIdea] Normalized initial roster`
- 🆕 `[createUnitDatas] Duplicate character idea skipped`
- 🆕 `[unit-coords] Recruitable nid "X" is not in the provided list — skipped`
- 🆕 `[unit-coords] No valid tile for recruitable/ally "X" — skipped`
- 🆕 `[unit-coords] No valid tile found for the boss on this map`
  **🆕 Канон вселенной (волна 14):**
- `Universe canon resolved for game creation { gameNid, universe, explicit }` — при `POST /create-game`
- `Universe canon backfilled for game { gameNid, universe }` — lazy-бэкфилл в `create-next-chapter.ts`
- `Universe canon backfilled for game { gameNid, universe }` — lazy-бэкфилл в `/appearance-dossier`
- `Game Created (Incomplete — awaiting prologue) { gameNid, duration, universe }`
  **🆕 Выражение под характер + само-лечение канона расы (волна 15):**
- `[appearance-dossier] expression re-picked for <name>: <KEY> — <reason>` — точечный выбор выражения
  (`pickExpression:true`); `reason` — чем этот блок подходит персонажу
-

`[appearance-dossier] species canon "<Race>" refreshed (stale/legacy cache) → applied to N character(s) of <gameNid> (universe=<label>)` —
канон расы был устаревшим/legacy и перегенерировался **сам**, без ручного `forceRace`

-

`[race-dossier] Shared species anatomy "<Race>" ready for <gameNid> (universe=<label>, rev=2, replaced stale/legacy canon)` —
хвост `replaced stale/legacy canon` появляется только когда старая запись была заменена

- в логе ролла: `expression=<KEY>(character-fit)` — блок выбрала модель под характер;
  `expression=<KEY>(fallback)` — сработал fallback из ролла
- в итоговом логе роута: `expression=<NAME> [picked]` — это был точечный `pickExpression`
  **🆕 Внешность: блочный промпт v20.3 + канон вселенной (волна 14):**
-

`[appearance-dossier] rolled a new look for <name> (seed=<hex8>, race=<Race>, universe=<label>, expression=<KEY>, species canon=shared|own, lore constraints=N, game=<gameNid>)`
— новый ролл; `seed` = nonce ролла (в БД не хранится), `universe` = канон франшизы, `expression` = ключ блока
библиотеки, `lore constraints` — сколько явных указаний внешности взято из лора

- `[appearance-dossier] <unit>: rerolled|snapshot|rolled (lang=…, race=…, universe=…, seed=…)` — итог
  `POST /appearance-dossier`
-

`[appearance-dossier] species canon "<Race>" regenerated → applied to N character(s) of <gameNid> (universe=<label>)` —
bulk `forceRace`

- `[appearance-dossier] Attached N/M random-look dossier(s) during chapter generation (universe=<label>)` — этап главы
- `[appearance-dossier] Appearance dossier translation failed — keeping English` / `… keeping previous display copy`
- `[race-dossier] Shared species anatomy "<Race>" ready for <gameNid> (universe=<label>)` — первый (и единственный)
  LLM-вызов на расу
- `[race-dossier] Race anatomy generation failed — continuing without shared canon` /
  `Race anatomy translation failed — keeping English`
- `[race-dossier] cache write failed for <game>/<key>: …` — кэш не записался (нефатально)
- `[portrait-generate] <unit>: rerolled look (seed=…, universe=<label>) before image generation` — `reroll:true`
- `[portrait-generate] dossier refresh unavailable for <unit>: …` — освежение снапшота не удалось (нефатально)
- `[portrait-generate] <unit>: WxH (aspect …, want 1.333), N KB, prompt N chars (cached)` — генерация через прокси
  завершилась и закэширована; `prompt N chars` — длина **блочного** промпта (лимит 6400)
  ⚠️ Несколько вызовов `genAppearanceDossier` в прокси — **не дубли**: у каждого свой `ROLL SEED`, поэтому
  per-call кэш и in-flight dedup их намеренно не склеивают. `genRaceDossier`, наоборот, дедупится: один вызов на расу.
  🆕 `pickCharacterExpression` тоже дедупится нормально (без nonce) — повторный Re-pick expression для того же
  персонажа не шлёт второй запрос в прокси.
  **🆕 Runtime-библиотека портретов (`portrait-library-store.ts`):**
- `[portrait-library] overlay applied: N upsert(s), M deletion(s)` — при старте, когда оверлей из
  `data/portrait-library.json` накатывается на in-memory массив
- `[portrait-library] auto-exported all-portrait-options.ts (N portraits)` — после мутации (add/update/delete) через
  дебаунс ~800 мс
- `[portrait-library] all-portrait-options.ts refreshed (N portraits)` — ручной `deno task portraits:export-ts`
- `[portrait-library] all-portrait-options.ts already up to date` — ручной экспорт, изменений не было
- `[portrait-library] N portraits (K upsert(s), L deletion(s) pending export)` — статистика store
  **🆕 Статичные портреты / оптимизация / rename / repair:**
- `[portrait-manager] added "<name>" WxH, N KB (static|atlas)` — итог добавления
- 🆕 `[portrait-optimize] <name>: …, protected N px` — пиксели персонажа сдвинуты от KEY (защита от дыр)
- 🆕 `[portrait-optimize] <name>: dropped redundant original (atlas is lossless as-is)` — legacy-оригинал атласа снят
- `[portraits] static '<nid>' WxH -> frame w×h (smooth fit, bg keyed rgb(...), mini alpha-cut)` — движок собрал атлас
- `[portraits] static '<nid>' WxH -> FALLBACK atlas (nearest)` — аварийный путь (любые ошибки основного)
- `[portraits] static normalize failed for '<nid>': …` / `static fallback failed for '<nid>': …`
- `[icons] recovered portrait '<nid>' from PNG (missing catalog entry)` — prefab восстановлен на ходу
- `[icons] portraits dir recovered via <catalog>: <path>` — путь выведен из соседнего каталога (пустой каталог
  портретов)
- `[icons] chibi fallback failed for '<nid>': …`
- `[portrait-rename] "<old>" → "<new>" (N vector(s), M project(s))` + построчно по проектам
- `[portrait-optimize] <name>: WxH <format>, A KB → B KB, bg keyed N px (refreshed in M project(s))`
-

`[portrait-optimize] done: N processed (K baked to 96×80, T bottom-trimmed, R from originals, S strict-keying fallback(s), W watermark px removed), M already optimal, F unreadable, X MB saved`

- `[portrait-repair] <project> (N unit reference(s))` + `+ PNG restored: …` / `~ broken PNG replaced: …` /
  `+ portraits.json entry added: …` / `• orphan PNG registered: …` / `✗ NO VALID SOURCE PNG: …` / `i <note>`
  **🆕 Fill JSON / автодетект offsets / бэкапилл (волна 16):**
- `[portrait-fill-json] atlas|static WxH, N image(s), prompt N chars, M field(s) in N ms (attempt K)` — итог vision-
  вызова и нормализации; `attempt 2` = сработал коррекционный ретрай
- `[portrait-fill-json] attempt N failed validation: …` — схема не прошла, причина уйдёт в ретрай
- `[portrait-fill-json] atlas WxH: N field(s), blink=(x,y) smile=(x,y) (source=auto-frame|fallback)` — offsets и их
  источник в ответе
- `[portrait-fill-json] auto-frame failed: …` — детект упал, роут ставит канонические (24,24)/(16,40) + warning
- `[portrait-manager] auto-frame: blink=(x,y) smile=(x,y) sources=<blink>/<mouth>` — ручной Auto-detect offsets
-
`[portrait-backfill] done: N portrait(s) updated, M vector(s) refreshed, K game(s) / L character(s) backfilled from dossiers` —
итог прогона
- `[portrait-backfill] auto-run: N portrait(s), M character(s) filled` — фоновый автозапуск после первого
  `GET /portrait-manager/list`
- `[portrait-backfill] chunk K LLM failed — deterministic part only: …` — батч упал, species="human" всё равно
  проставлен
- `[portrait-backfill] vector refresh failed for "<name>": …` / `marker write failed: …` — нефатальные сбои записей
  **🆕 Прокси генерации изображений (консоль mantella_deepseek):**
- `image_gen: картинка готова за Nс, скачиваю оригинал` / `image_gen: скачано N байт`
- `image_gen: транзиентная ошибка evaluate (навигация?): …` — Qwen перезагрузил страницу, опрос переживает
- `POST /v1/images/generations` с `{bytes, elapsed}` — итог HTTP-генерации
  **🆕 Прокси vision-чата (консоль mantella_deepseek, волна 16):**
- `POST /v1/vision/chat/completions` с `{images:[{name,bytes}], prompt_len, schema}` — входящий запрос; **base64 и
  data URL не логируются никогда**, только имена и размеры
- `vision_chat: снято хвостовых вложений прошлой попытки: N` / `vision_chat: baseline вложений=N, scope=…, name_trust=…`
- `vision_chat[clipboard-paste(JS)]: <file> → dispatch (targets=N, preventDefault=True)` — событие ушло в DOM
- `vision_chat[<strategy>]: <file> прикреплён (count=N, items=N, imgs=N, alt=да|нет, за Nс)` — верификация по DOM
- `vision_chat: все N вложения на месте (count=N, names=M/N, alts=[…]) за Nс` — фаза прикрепления завершена
- `vision_chat: во вложениях N файлов вместо M — в чате остались лишние файлы, сними их вручную` — предупреждение
- `=== ДИАГНОСТИКА VISION-ПРИКРЕПЛЕНИЯ ===` — дамп селекторов/счётчиков при провале прикрепления
- `vision_chat: ответ готов {images, answer_len, elapsed}` — итог; ошибки браузера → `browser_automation_failed`
  **Нативный пикер (консоль Deno):** `[portrait-picker] spawning warm powershell picker…`,
  `[portrait-picker] warm powershell picker READY`, `[portrait-picker] pick requested, initial dir: …`,
  `[portrait-picker] dialog opened — waiting for user selection`, `[portrait-picker] picked: <path> (N bytes)`,
  `[portrait-picker] pick canceled`, `[portrait-picker] pick failed: …`, `[portrait-picker] powershell exited, code: …`,
  `[portrait-picker][powershell] <stderr>` — ошибки самого PowerShell.
  Диагностика шрифтов движка — отдельно: `LT_FONT_DEBUG=1` → строки калибровки `FONT …` в stdout движка +
  дампы глифов в `font_debug/` (см. «🔤 Кириллица и TTF-фоллбэк»).

---

## ⚙️ Конфигурация embedding

```typescript
// server/vector-db/create-embedding.ts
const localClient = new OpenAI({
baseURL: Deno.env.get("EMBEDDING_BASE_URL") ?? "http://127.0.0.1:5000/v1",
apiKey: Deno.env.get("EMBEDDING_API_KEY") ?? "dummy-key-for-local-proxy",
});
```

🆕 **Волна 16:** embedding детерминированный (SHA-256 прокси), поэтому бэкапилл пересчитывает вектор только там,
где текст эмбеддинга реально изменился (дописалась строка `Facial Expression:` / `Skin Color:` / `Species:`);
`species="human"` строку не добавляет → векторы людей не инвалидируются.
---

## 📦 Размеры seed-data файлов

| Файл | Размер | Описание |
|------|--------|----------|
| `items.json` | 36 KB | Предметы + векторы |
| `maps.json` | 4.8 MB | Карты + векторы |
| `music.json` | 6.2 MB | Треки + векторы |
| `portraits-female.json` | 7.6 MB | ~100 женских портретов |
| `portraits-male.json` | 11.7 MB | ~100 мужских портретов |
| `scene-backgrounds.json` | 18.6 MB | Фоны сцен + векторы |

**Общий размер seed-data:** ~49 MB