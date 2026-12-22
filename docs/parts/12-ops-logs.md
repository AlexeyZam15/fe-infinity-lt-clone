## 🎮 Incomplete Games System

**Игра incomplete, если `chapters.length === 0`.**

| Тип | Условие | Цвет | Отображение |
|-----|---------|------|-------------|
| **Interrupted** | `!worldSummary \|\| !initialGameIdea` | 🟡 | «Incomplete — creation was interrupted» + **Resume Creation** |
| **Awaiting first chapter** | `!!worldSummary && !!initialGameIdea` | 🔵 | «Ready — generate first chapter to play» + **Generate Prologue** |

`games-grid.tsx` — подпись под карточкой; `GameDetailActions.tsx` — AlertCircle (amber) / Sparkles (blue);
`WorldLorePanel.tsx` — подсказка «resume creation to continue» либо бейдж **Pre-prologue**;
LT Maker открывает проект без глав, Test-экшены выключены.

**Polling создания** (`useGameDetail.ts`) считает создание завершённым при любом из: `chapters.length > 0`
(старый flow) или `initialGameIdea && worldSummary && chapters.length === 0` (Вариант B).
Затем `navigate(/games/:nid, { replace: true })` + `window.location.reload()`.

---

## 👥 Characters Panel Grouping

| Секция | Цвет | Критерий |
|--------|------|----------|
| ⭐ Protagonist | жёлтый | `unitData.nid === level.party` последней главы |
| 🟦 Main Party | синий | `firstSeenAs === "ally"` |
| 🟩 Allies & NPCs | зелёный | `"allied NPC"` / `"non-playable character"` |
| 🟥 Enemies & Bosses | красный | `"boss"` / `"enemy non-boss"` |
| 💀 Fallen | серый | есть в `deadCharacters` (tolerant: `characterNid \|\| name \|\| firstName`) |
| 🟧 Generic Forces | оранжевый | дженерики, группа `klass\|faction\|team`, ×N + Lv. X–Y |
| ⬜ Other Units | slate | именованные юниты уровней, которых нет в `game.characters` |

**5-level fallback протагониста:** `level.party` → первый `ally` в `chapters[0].newCharacters` → первый `ally`
среди всех → первый из `initialGameIdea.characterIdeas` → первый персонаж списка.
Персонажи дедуплицируются по nid и гидратируются из `/game-roster`; `Wall*` / `Snag*` в ростер не попадают;
gender-фильтр только для персонажей. Агрегация, ролл внешности и кнопки — «🪖 Ростер всех юнитов».
🆕 Панель и каждая секция таблицы — сворачиваемые спойлеры (клик по шапке, шеврон, счётчики в шапке);
по умолчанию раскрыты. Story Overview и World & Lore — тоже спойлеры (см. «1. Frontend»).

---

## 🌐 Slug / NID: не-ASCII названия

`sluggify()` выбрасывает не-ASCII (русский title дал бы `_-`), поэтому клиент передаёт **два названия**:
`title` (UI, любой язык) и `originalTitle` (английский, для slug/NID/пути).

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
#   --watch-exclude: автоэкспорт портретов НЕ рестартит сервер
#   --allow-all обязателен: нативный пикер спавнит powershell.exe (Deno.Command)
#   🆕 прогрев пикера идёт ПОСЛЕ serve() (server.ts), а не на импорте routes/index.ts

# Терминал 2 — Frontend (Vite, HMR)
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npm run dev            # http://localhost:5173

# Терминал 3 — Mantella Proxy (chat + embeddings + images + vision)
cd P:\Users\Alexey\Desktop\mantella_deepseek
python main.py         # Flask http://127.0.0.1:5000
#   модель-селектор = qwen, авто-режим включён, браузер авторизован в chat.qwen.ai
```

⚠️ Движок и редактор на Windows запускаются embedded-питоном `electron\python_embed\python.exe`
(pygame-ce 2.3.2), **не `.venv`** — см. «🛠️ Шрифтовая тулза».

🆕 Ожидаемая последовательность консоли после старта (пикер здоров):

```text
Listening on http://localhost:8000/
[portrait-picker] spawning warm powershell picker…
[portrait-picker] warm powershell picker READY (1237 ms)
```

`warm failed` / `exited, code: 1` больше не должны появляться при обычном старте; при медленной машине
прогрев ретраится (`warm attempt N failed (retrying)`), и в худшем случае пишет
`warm gave up — the picker will start on demand` — сервер и библиотека при этом работают.

### Deno-таски и CLI (из `server/`)

| Команда | Назначение |
|---------|------------|
| `deno task server` | Dev-сервер с автоперезагрузкой |
| `deno task portraits:export-ts` | Ручной экспорт оверлея в TS (обычно не нужен — есть автоэкспорт) |
| `deno task portraits:sync-projects` | Массовая раскатка портретов во все `*.ltproj` |
| `deno task portraits:backfill-metadata` | Ручной добор `facialExpression` / `skinColor` / `species` + гигиена `hairstyle` (v4) |
| `deno run --allow-all portrait-processing/optimize-portrait-png.ts [name] [--no-key] [--no-bake]` | Статики re-bake в 96×80 из `originals/`, атласы lossless as-is |
| `deno run --allow-all portrait-processing/repair-portrait-refs.ts [--dry-run] [project.ltproj]` | Починка PNG ↔ portraits.json ↔ units.json, регистрация сирот |
| `deno run --allow-all portrait-processing/auto-frame-portrait.ts [path.png]` | Прогон детекта offsets с печатью источников |
| `deno check ai/universe-canon.ts ai/portrait-expression-library.ts ai/types/appearance-dossier.ts ai/types/race-dossier.ts ai/race-dossier-store.ts ai/build-portrait-prompt.ts ai/gen-appearance-dossier.ts ai/gen-race-dossier.ts routes/appearance-dossier.ts routes/portrait-manager-generate.ts routes/portrait-manager-fill-json.ts portrait-processing/backfill-portrait-metadata.ts portrait-processing/canonical-species.ts portrait-processing/auto-frame-portrait.ts` | Проверка типов конвейера внешности после правок |

🆕 Модули офлайн-сборки атласа (`client/src/routes/portrait-manager/atlas/**`) — **клиентские**:
их собирает Vite/esbuild, `deno check` к ним не применяется. Порты живописцев помечены `// @ts-nocheck`
(дословный порт выверенного движка), публичные типы — в `auto-atlas.ts`.

**Миграция старых досье** — не deno-task, а HTTP: **A** любой `POST /appearance-dossier` со снапшотом
(освежение расы/анатомии/expression/summary) → **B** `{ pickExpression:true }` на персонажа → **C** проверка
`distinctTraits=1` и «имя блока в досье == `EXPRESSION — NAME:` в промпте». Канон расы лечится сам;
`forceRace:true` — только для принудительной перегенерации. Если в лоре нет ни слова о виде — нужен один
**Re-roll look** (LLM назовёт вид один раз, дальше sticky).

---

## 📝 Логи

**Backend:** `server/_logs/ltproj/0.log` (pretty-print JSON), контекст —
`setCurrentLogger({ projectName, chapterNumber })`.

```powershell
python C:\fe-infinity-lt-clone\read-logs.py "portrait,fallback,embedding,error" 30
```

**Фильтры:** `portrait`, `fallback`, `embedding`, `error`, `similarity`, `chapter`, `translate`, `klass`,
`approved-draft`, `reconcile`, `battle-beats`, `cast-allegiance`, `concept-coverage`, `appearance-dossier`,
`race-dossier`, `portrait-generate`, `universe`, `fill-json`, `backfill`, `vision`.

Опорные сообщения (что искать при разборе):

```text
кэш / resume:      Resuming from saved generated chapter — skipping LLM generation
                   [generateStructuredData: <fn>] Resumed from cache — skipping LLM call
                   … LLM returned null for N optional field(s) — normalized to omitted keys
                   … Identical call already in flight — joining it instead of a new LLM request
драфт / верность:  Using approved chapter draft — skipping second LLM draft
                   [approved-draft] Blueprint was edited by the user — re-drafting from text
                   [genChapterIdea] Draft attempt N/3 failed fidelity checks
                   [battle-beats] Compiled in-battle moments / [write-chapter] Restored level integrity
переводы:          Translation failed — continuing with English only
                   [append-events] Applied "<lang>" translation to _source for N event(s)
                   [translate-locale] Engine UI: all N strings already cached — no LLM call
классы / портреты: [resolve-klass] Unknown class "X" for <unit> -> fallback "Y" (role=…)
                   [get-portrait] ✓ Serving: <name>.png (from <project>) / 🖼️ Static portrait — served as-is
внешность:         Universe canon resolved / backfilled for game { gameNid, universe }
                   [appearance-dossier] rolled a new look for <name> (seed=…, race=…, universe=…,
                     expression=<KEY>(character-fit|fallback), lore constraints=N)
                   [appearance-dossier] expression re-picked for <name>: <KEY> — <reason>
                   [appearance-dossier] species canon "<Race>" refreshed (stale/legacy cache) → applied to N
                   [race-dossier] Shared species anatomy "<Race>" ready (universe=…, rev=2)
                   [portrait-generate] <unit>: WxH (aspect …, want 1.333), N KB, prompt N chars (cached)
библиотека:        [portrait-library] overlay applied / auto-exported all-portrait-options.ts
                   [portrait-optimize] … protected N px / dropped redundant original
                   [portrait-rename] "<old>" → "<new>" (N vector(s), M project(s))
                   [portrait-repair] + PNG restored / ~ broken PNG replaced / • orphan registered
                   [portrait-fill-json] atlas|static WxH, M field(s) (attempt K) / auto-frame failed: …
                   [portrait-backfill] done: N portrait(s), H hairstyle(s) cleaned, M vector(s), K game(s) / L character(s)
пикер:             [portrait-picker] spawning warm powershell picker…
                   [portrait-picker] warm powershell picker READY (N ms)
                   [portrait-picker] warm attempt N failed (retrying): … / warm gave up — …on demand
                   [portrait-picker] pick requested, initial dir: … / dialog opened — waiting for user selection
                   [portrait-picker] picked: <path> (N bytes) / pick canceled
                   [portrait-picker] powershell stopped (server reset)   ← ожидаемый kill, не падение
                   [portrait-picker] powershell exited, code: N          ← неожиданная смерть ребёнка
                   [portrait-picker][powershell] <stderr>                ← дренаж stderr дочернего PS
```

⚠️ Несколько вызовов `genAppearanceDossier` в прокси — **не дубли**: у каждого свой `ROLL SEED`.
`genRaceDossier` и `pickCharacterExpression` дедупятся нормально.

Прокси (консоль mantella_deepseek): `image_gen: картинка готова за Nс` / `скачано N байт`;
`vision_chat[<strategy>]: <file> прикреплён (count=…)` / `все N вложения на месте` /
`=== ДИАГНОСТИКА VISION-ПРИКРЕПЛЕНИЯ ===`. **Base64 и data URL картинок не логируются никогда.**

Диагностика шрифтов движка — `LT_FONT_DEBUG=1` (строки `FONT …` + дампы глифов в `font_debug/`).

🆕 **Офлайн-сборка атласа серверных логов не пишет** (всё в браузере). Диагностика возвращается
в `AutoAtlasResult.notes` и показывается в плашке досье:

```text
Background rgb(R,G,B) keyed to the engine COLORKEY #80A080 (N px, M edge px decontaminated).
Source has no flat border background — only transparent pixels were keyed to #80A080.
Strict keying fallback was used to protect the character's own colors.
N near-key pixels pushed away from #80A080 (no holes in the body).
Eye patch covers X/Y repainted px (32×16 is the engine's patch size).
Mouth patch covers X/Y repainted px (32×16 is the engine's patch size).
```

Ошибки детекта («could not find a full face (both eyes + mouth)») — тоже клиентские, в alert досье.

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
🆕 `build-portrait-embedding-text` дописывает `Hairstyle: …` отдельной строкой в самом конце и только при
наличии поля → текст меняется лишь у записей, которым реально проставили стрижку.

---

## 📦 Размеры seed-data

| Файл | Размер | | Файл | Размер |
|------|--------|-|------|--------|
| `items.json` | 36 KB | | `portraits-female.json` | 7.6 MB |
| `maps.json` | 4.8 MB | | `portraits-male.json` | 11.7 MB |
| `music.json` | 6.2 MB | | `scene-backgrounds.json` | 18.6 MB |

**Итого:** ~49 MB.