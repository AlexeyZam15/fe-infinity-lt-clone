## 🎮 Incomplete Games System

**Игра incomplete, если `chapters.length === 0`.**
| Тип | Условие | Цвет | Отображение |
|-----|---------|------|-------------|
| **Interrupted** | `!worldSummary \|\| !initialGameIdea` | 🟡 | «Incomplete — creation was interrupted» + **Resume
Creation** |
| **Awaiting first chapter** | `!!worldSummary && !!initialGameIdea` | 🔵 | «Ready — generate first chapter to play» + *
*Generate Prologue** |
`games-grid.tsx` — подпись под карточкой; `GameDetailActions.tsx` — AlertCircle (amber) / Sparkles (blue);
`WorldLorePanel.tsx` — подсказка «resume creation to continue» либо бейдж **Pre-prologue**;
LT Maker открывает проект без глав, Test-экшены выключены.
**Polling создания** считает создание завершённым при любом из: `chapters.length > 0` или
`initialGameIdea && worldSummary && chapters.length === 0`. Затем `navigate(/games/:nid, { replace: true })`

+ `window.location.reload()`.

---

## 👥 Characters Panel Grouping

| Секция | Цвет | Критерий |
|--------|------|----------|
| ⭐ Protagonist | жёлтый | `unitData.nid === level.party` последней главы |
| 🟦 Main Party | синий | `firstSeenAs === "ally"` |
| 🟩 Allies & NPCs | зелёный | `"allied NPC"` / `"non-playable character"` |
| 🟥 Enemies & Bosses | красный | `"boss"` / `"enemy non-boss"` |
| 💀 Fallen | серый | есть в `deadCharacters` (tolerant) |
| 🟧 Generic Forces | оранжевый | дженерики, группа `klass\|faction\|team`, ×N + Lv. X–Y |
| ⬜ Other Units | slate | именованные юниты уровней, которых нет в `game.characters` |

**5-level fallback протагониста:** `level.party` → первый `ally` в `chapters[0].newCharacters` → первый `ally`
среди всех → первый из `initialGameIdea.characterIdeas` → первый персонаж списка.
Персонажи дедуплицируются по nid и гидратируются из `/game-roster`; `Wall*` / `Snag*` в ростер не попадают;
gender-фильтр только для персонажей. 🆕 Фильтр по главе, кнопки «Score portraits» / «Re-score» и бейджи %
описаны в «🪖 Ростер всех юнитов». Панель и каждая секция — сворачиваемые спойлеры; по умолчанию раскрыты.
---

## 🌐 Slug / NID: не-ASCII названия

`sluggify()` выбрасывает не-ASCII, поэтому клиент передаёт **два названия**: `title` (UI, любой язык) и
`originalTitle` (английский, для slug/NID/пути).

```typescript
// game-engine-io/initialize-project.ts
const projectSlug = sluggify(originalTitle || title);
const newProjectNameEndingInDotLtProj = `_${projectSlug}.ltproj`;
```

---

## 🚀 Запуск проекта

```powershell
# Терминал 1 — Backend (Deno 2.9.8 LTS)
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno task server
# = deno run --allow-all --watch --watch-exclude=portrait-processing/all-portrait-options.ts server.ts
# прогрев пикера идёт ПОСЛЕ serve() (server.ts), а не на импорте routes/index.ts
# Терминал 2 — Frontend (Vite, HMR)
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npm run dev # http://localhost:5173
# Терминал 3 — Mantella Proxy (chat + embeddings + images + vision)
cd P:\Users\Alexey\Desktop\mantella_deepseek
python main.py # Flask http://127.0.0.1:5000, генератор = qwen_studio в GUI
```

⚠️ Движок и редактор на Windows запускаются embedded-питоном `electron\python_embed\python.exe`, **не `.venv`**.
Ожидаемая последовательность консоли после старта (пикер здоров):

```text
Listening on http://localhost:8000/
[portrait-picker] spawning warm powershell picker…
[portrait-picker] warm powershell picker READY (1237 ms)
```

Для генерации портретов через Studio: в GUI прокси выбран генератор `qwen_studio`, авто-режим включён.
Опциональный жёсткий фикс на стороне сервера: `$env:PORTRAIT_IMAGE_GENERATOR = "qwen_studio"` перед
`deno task server` (иначе сервер уважает выбор в GUI прокси).

### Проверка типов (после правок портретного конвейера)

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno check routes/portrait-match.ts routes/portrait-manager-generate.ts routes/index.ts `
  ai/portrait-match.ts create-next-chapter.ts routes/generation-progress.ts `
  routes/get-portrait.ts routes/translate-locale.ts routes/portrait-manager.ts
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npx tsc --noEmit -p tsconfig.app.json
```

⚠️ Известная предсуществующая ошибка клиента (не регрессия правок): `auto-atlas.ts` — `Type '{}' is not
assignable to 'BlobPart'` ( `canvasToBlobPromise` лежит под `@ts-nocheck` и возвращает `Promise<{}>`;
лечится аннотацией `as Blob | null` на результате). Ошибка `useState<LoadingAction>(null)` устранена
включением `null` в union `LoadingAction` (см. «📊 Ключевые типы»).

### Прочие таски и CLI — без изменений относительно текущей версии части

(`portraits:export-ts`, `portraits:sync-projects`, `portraits:backfill-metadata`,
`optimize-portrait-png.ts`, `repair-portrait-refs.ts`, `auto-frame-portrait.ts`).
---

## 🧹 Чистка артефактов портретного конвейера (runbook)

### Сироты в проекте (`*.ltproj/resources/portraits`)

После удалений/замен в библиотеке в проекте остаются PNG и строки `portraits.json`, на которые никто не
ссылается. Удалять вслепую **нельзя**: портрет может быть назван прямо в командах событий. Проверка:

```text
ссылка = имя встречается в game_data/*.json (кроме portraits.json) с границами имени
(?<![A-Za-z0-9_])<name>(?![A-Za-z0-9_])   ← чтобы "Snag_ai" не матчился внутри "Snag_ai2"
```

- `units.json` / события не ссылаются → PNG переносится в бэкап-папку, строка `portraits.json` удаляется;
  `portraits.json` перед правкой копируется в `portraits.json.bak-<stamp>`.
- `Man1..3 / OldMan1 / Woman1..2` в проекте — **не сироты по смыслу**: это портреты жителей для
  villager-диалогов; отсутствие ссылки в текущих events ничего не доказывает. Не удалять.

### Дубли оригиналов в `originals/`

Исторически у атласов могли лежать пары `<name>.png` + `<name>.source.png` с одинаковыми байтами
(legacy-оригинал статика + добитый из кэша исходник). Дедуп: при совпадении MD5 и размере библиотеки
128×112 legacy `<name>.png` переносится в бэкап (атласу достаточно `.source.png`); для статиков наоборот
оставляется `<name>.png`, а `.source.png` убирается.

### Ремонт `portraits.json` после сбойного скрипта

Если файл оказался вложенным массивом (`[[…]]`) или строки не удалились: источник правды — ближайший
`portraits.json.bak-<stamp>` (снимается до каждой правки). Чтение/запись в PowerShell 5.1 — см. грабли ниже.

### 🆕 PowerShell-грабли JSON (добавлено к списку из «🛠️ Шрифтовая тулза»)

- **`ConvertFrom-Json` в PS 5.1 не разворачивает массив в пайплайне**: он отдаёт его ОДНИМ объектом.
  `@($raw | ConvertFrom-Json)` даёт массив из одного элемента — самого массива; `$rows.Count` = 1, фильтры по
  `$_.nid` работают по всему списку разом, а `ConvertTo-Json` пишет `[[…]]`.
  **Правило:** сначала присвоить (`$p = $raw | ConvertFrom-Json`), затем разворачивать
  (`while ($p -is [array] -and $p.Count -eq 1 -and $p[0] -is [array]) { $p = $p[0] }`), и только потом `@($p)`.
- **`ConvertTo-Json`**: `-InputObject` (не пайплайн) держит массив массивом; обязательный `-Depth 10`
  (иначе offset-массивы обрежутся); пустой список писать литералом `[]` (`@() | ConvertTo-Json` = `$null`).
- Запись файлов — `[System.IO.File]::WriteAllText($p, $json, (New-Object Text.UTF8Encoding($false)))`
  (UTF-8 без BOM); чтение — `ReadAllText`.

---

## 🔧 Перекомпоновка уже записанных битов (`ai/events/reapply-battle-beats.ts`)

Детерминированный CLI, который чинит **уже записанный** `events.json` проекта без регенерации главы.
Портреты, ростер, переводы и тексты реплик не трогаются. Снимается бэкап `events.json.bak-<stamp>`.

### Запуск

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno check ai/events/item-transfer-commands.ts ai/events/assemble-battle-beat-events.ts ai/events/reapply-battle-beats.ts
deno run --allow-all ai/events/reapply-battle-beats.ts --game=<gameNid> --dry-run
deno run --allow-all ai/events/reapply-battle-beats.ts --game=<gameNid> [--chapter=N] [--prune-stale]
```

### Что делает (4 независимых операции, все идемпотентны)

**1. Время / приоритеты.** Финальные биты (`after_combat`) переезжают с `combat_end + True + priority 20`
на `level_end + True + priority 10, 11, 12…` (строго ДО outro с priority 20), внутрибоевые получают явные
приоритеты по индексу в группе триггеров. Это лечит «финал главы играет в конце первого же боя».
**2. Порядок в файле.** Биты с одинаковым триггером сортируются по порядку в массиве `battleBeats` идеи —
панель Chapter Story и порядок исполнения движка (через `priority`) совпадают.
**3. Семантика take (конфискация).** `give_item;<жертва\|грабитель>;<nid>` заменяется на **`move_item;
<кто теряет>;<кто забирает>;<nid>`** — атомарно, без дубля и без баннеров. Держатель предмета берётся
из предыдущих выдач (`loot_helmet` выдавал `Secret_Book` Снагу → Снаг держатель), а не из трактовки
`itemOwner` схемы. Порядок аргументов `remove_item` читается из движка (`keywords`/`keyword_types`
класса команды); нераспознанная сигнатура → `remove` пропускается с warning.
**4. Интро.** Снимается лишняя выдача того же предмета, если бит на 1-м ходу уже выдаёт оружие юниту
из `weaponlessStart`. Дубли death-событий (одинаковые `trigger + condition`) схлопываются до одного.

### Диагностика сигнатур в старте CLI

```text
engine command signatures:
give_item: keywords=[GlobalUnitOrConvoy, Item] optional=[Party] types=[] flags=[no_banner, no_choice, droppable]
remove_item: keywords=[GlobalUnitOrConvoy, Item] optional=[Party] types=[] flags=[no_banner] → order=unit-item
move_item: keywords=[Giver, Receiver] optional=[Item] types=[GlobalUnitOrConvoy, GlobalUnitOrConvoy, Item] flags=[] → take=move_item
```

Если `remove_item` показывает `order=unknown` — парсер не распознал сигнатуру, и скрипт откажется писать
`remove_item` (оставит только `give_item` забирающему), чтобы не сломать событие. В этом случае проверить
`app/events/event_commands.py` в форке: класс `RemoveItem` должен иметь `keywords = ["GlobalUnitOrConvoy", "Item"]`
(без подчёркивания) — именно так, как в текущей версии форка.

### Пример отчёта

```text
1 item transfer(s) fixed:
Beat_krivach_confiscation: give_item;Krivach;Secret_Book → move_item;Snag;Krivach;Secret_Book
1 intro grant(s) removed:
Spore Birth: снята лишняя give_item;Snag;Iron_Axe — Snag стартует без оружия, предмет выдаётся битом на 1-м ходу
3 duplicate event(s) removed:
DeathSnag, DeathKrivach, DeathBurzok — удалены ранние копии, оставлены свежие
```

### Ограничения

- `--prune-stale` удаляет death-события с `unit.nid == '<name>'`, когда такого юнита нет в `units.json`.
  Без флага — только отчёт. `DeathVexx` (босс называется `Sergeant Vexx`, а не `Vexx`) помечается.
- `.source.png` repair-скрипт не подставляет как портрет — это исходник атласа, не игровой кадр.

---

## 📝 Логи

**Backend:** `server/_logs/ltproj/0.log` (pretty-print JSON), контекст —
`setCurrentLogger({ projectName, chapterNumber })`.

```powershell
python C:\fe-infinity-lt-clone\read-logs.py "portrait,fallback,embedding,error" 30
```

**Фильтры:** `portrait`, `fallback`, `embedding`, `error`, `similarity`, `chapter`, `translate`, `klass`,
`approved-draft`, `reconcile`, `battle-beats`, `cast-allegiance`, `concept-coverage`, `appearance-dossier`,
`race-dossier`, `portrait-generate`, `universe`, `fill-json`, `backfill`, `vision`, `portrait-fit`.
Опорные сообщения (что искать при разборе):

```text
кэш / resume:      Resuming from saved generated chapter — skipping LLM generation
                   [generateStructuredData: <fn>] Resumed from cache — skipping LLM call
драфт / верность:  Using approved chapter draft — skipping second LLM draft
классы / портреты: [resolve-klass] Unknown class "X" for <unit> -> fallback "Y" (role=…)
                   [get-portrait] ✓ Serving: <name>.png (from <project>) / 🖼️ Static portrait — served as-is
внешность:         [appearance-dossier] rolled a new look for <name> (seed=…, race=…, universe=…)
                   [portrait-generate] <unit>: generator=qwen_studio [gui-probe], prompt N chars
                   [portrait-generate] <unit>: WxH (aspect …, want 1.333), N KB, generator=qwen_studio (…) — cached
портрет-фит:       Portrait fit scoring finished { gameNid, scope, scored, skipped, llm, average, force }
                   Portrait fit candidates scored { unitNid, count, best, bestScore }
🆕 originals:      [portrait-manager] <name>: pre-atlas source saved (1182×886, N KB, explicit|generation cache)
🆕 идемпотентность:[portrait-manager] add "<name>": identical PNG already in the library — reused, no duplicate
🆕 self-heal:      [portrait-generate] <unit>: cache marked consumed — «<name>.png» already in the library (self-heal)
🆕 consumed warn:  [portrait-generate] consumed mark matched no cache for «<name>» (looked for: …) — library-mtime guard will cover it
авто-генерация:    пайплайн виден в консоли клиента (этапы в левой колонке карточки / в PortraitPrepPanel)
библиотека:        [portrait-library] overlay applied / auto-exported all-portrait-options.ts
пикер:             [portrait-picker] warm powershell picker READY (N ms) / powershell stopped (server reset)
```

⚠️ Несколько вызовов `genAppearanceDossier` в прокси — **не дубли**: у каждого свой `ROLL SEED`.
`genRaceDossier` и `pickCharacterExpression` дедупятся нормально.
Прокси (консоль mantella_deepseek): `image_gen: картинка готова за Nс` / `скачано N байт`; для генерации
портретов ожидается вход в Studio (`create.qwen.com`), а не в чат. **Если картинка уходит в чат вместо
Studio — прокси резолвит генератор по `model`; сервер больше `model` не шлёт (см. Конвейер 6).**
Портрет-фит и офлайн-сборка атласа серверных логов почти не пишут (фит — один `logger.info` на скоринг,
атлас — в `AutoAtlasResult.notes` и плашке досье); пакетный проход главы логируется только клиентом.
---

## ⚙️ Конфигурация embedding

```typescript
// vector-db/create-embedding.ts
const localClient = new OpenAI({
  baseURL: Deno.env.get("EMBEDDING_BASE_URL") ?? "http://127.0.0.1:5000/v1",
  apiKey:  Deno.env.get("EMBEDDING_API_KEY")  ?? "dummy-key-for-local-proxy",
});
```

Embedding детерминированный (SHA-256 на прокси), поэтому вектор пересчитывается только при реальном изменении
текста; `species="human"` строку не добавляет → векторы людей не инвалидируются.
`build-portrait-embedding-text` дописывает `Hairstyle: …` отдельной строкой в самом конце и только при
наличии поля → текст меняется лишь у записей, которым реально проставили стрижку.
---

## 📦 Размеры seed-data

| Файл | Размер | | Файл | Размер |
|------|--------|-|------|--------|
| `items.json` | 36 KB | | `portraits-female.json` | 7.6 MB |
| `maps.json` | 4.8 MB | | `portraits-male.json` | 11.7 MB |
| `music.json` | 6.2 MB | | `scene-backgrounds.json` | 18.6 MB |

**Итого:** ~49 MB.