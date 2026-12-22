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
#   прогрев пикера идёт ПОСЛЕ serve() (server.ts), а не на импорте routes/index.ts

# Терминал 2 — Frontend (Vite, HMR)
cd C:\fe-infinity-lt-clone\fe-infinity-lt\client
npm run dev            # http://localhost:5173

# Терминал 3 — Mantella Proxy (chat + embeddings + images + vision)
cd P:\Users\Alexey\Desktop\mantella_deepseek
python main.py         # Flask http://127.0.0.1:5000, генератор = qwen_studio в GUI
```

⚠️ Движок и редактор на Windows запускаются embedded-питоном `electron\python_embed\python.exe`, **не `.venv`**.
🆕 Ожидаемая последовательность консоли после старта (пикер здоров):

```text
Listening on http://localhost:8000/
[portrait-picker] spawning warm powershell picker…
[portrait-picker] warm powershell picker READY (1237 ms)
```

🆕 Для генерации портретов через Studio: в GUI прокси выбран генератор `qwen_studio`, авто-режим включён.
Опциональный жёсткий фикс на стороне сервера: `$env:PORTRAIT_IMAGE_GENERATOR = "qwen_studio"` перед
`deno task server` (иначе сервер уважает выбор в GUI прокси).

### Проверка типов (после правок портретного конвейера)

```powershell
cd C:\fe-infinity-lt-clone\fe-infinity-lt\server
deno check routes/portrait-match.ts routes/portrait-manager-generate.ts routes/index.ts `
ai/portrait-match.ts create-next-chapter.ts routes/generation-progress.ts `
routes/get-portrait.ts routes/translate-locale.ts
```

### Прочие таски и CLI — без изменений относительно текущей версии части

(`portraits:export-ts`, `portraits:sync-projects`, `portraits:backfill-metadata`,
`optimize-portrait-png.ts`, `repair-portrait-refs.ts`, `auto-frame-portrait.ts`).

---

## 📝 Логи

**Backend:** `server/_logs/ltproj/0.log` (pretty-print JSON), контекст —
`setCurrentLogger({ projectName, chapterNumber })`.

```powershell
python C:\fe-infinity-lt-clone\read-logs.py "portrait,fallback,embedding,error" 30
```

**Фильтры:** `portrait`, `fallback`, `embedding`, `error`, `similarity`, `chapter`, `translate`, `klass`,
`approved-draft`, `reconcile`, `battle-beats`, `cast-allegiance`, `concept-coverage`, `appearance-dossier`,
`race-dossier`, `portrait-generate`, `universe`, `fill-json`, `backfill`, `vision`, 🆕 `portrait-fit`.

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
🆕 портрет-фит:    Portrait fit scoring finished { gameNid, scope, scored, skipped, llm, average, force }
Portrait fit candidates scored { unitNid, count, best, bestScore }
🆕 авто-генерация: пайплайн виден в консоли клиента (этапы в левой колонке карточки)
библиотека:        [portrait-library] overlay applied / auto-exported all-portrait-options.ts
пикер:             [portrait-picker] warm powershell picker READY (N ms) / powershell stopped (server reset)
```

⚠️ Несколько вызовов `genAppearanceDossier` в прокси — **не дубли**: у каждого свой `ROLL SEED`.
`genRaceDossier` и `pickCharacterExpression` дедупятся нормально.
Прокси (консоль mantella_deepseek): `image_gen: картинка готова за Nс` / `скачано N байт`; для генерации
портретов ожидается вход в Studio (`create.qwen.com`), а не в чат. **Если картинка уходит в чат вместо
Studio — прокси резолвит генератор по `model`; сервер больше `model` не шлёт (см. Конвейер 6).**
🆕 **Портрет-фит и офлайн-сборка атласа серверных логов почти не пишут** (фит — один `logger.info` на скоринг,
атлас — в `AutoAtlasResult.notes` и плашке досье).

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