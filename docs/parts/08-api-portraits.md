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

### Portrait Manager

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/portrait-manager/list` | Список всех портретов с флагами `hasImage` / `hasVector` / `inTsSource` / `inCheckpoint` + `addedAt`. Мержит checkpoint + TS-источник + 🆕 runtime-оверлей; 🆕 `staticPortrait` выводится из IHDR файла |
| `POST` | `/portrait-manager/add` | Добавление: `{ metadata: PortraitMetadata, imageBase64 }` — валидация Zod + 🆕 структурная валидация PNG; 🆕 статик: bake 96×80 + оригинал → `originals/`; атлас 128×112: lossless as-is, отдельный оригинал не создаётся; эмбеддинг, запись в 4 места (assets + vectors + checkpoint + 🆕 runtime-оверлей); 🆕 TS-источник обновляется автоэкспортом (дебаунс ~800 мс, watcher не рестартит сервер thanks to `--watch-exclude`); 🆕 sync PNG+offsets в *.ltproj через `sync-portrait-to-projects` |
| `POST` | `/portrait-manager/update` | 🆕 Редактирование: `{ originalName, metadata, imageBase64?, rename? }` — картинка опциональна; 🆕 `rename:true` + отличающееся `metadata.originalName` = переименование сквозь библиотеку/векторы/все *.ltproj (без флага — 400 с пояснением); 🆕 без картинки статик re-bake из `originals/`, атлас игнорирует/снимает legacy-original; эмбеддинг переиспользуется при неизменном тексте; 🆕 оверлей + sync в проекты при изменении картинки/rename |
| `POST` | `/portrait-manager/delete` | Удаление: `{ originalName }` — 🆕 оверлей `deleted[]` + PNG + original статика из `originals/` (если был) + векторы (data/ + seed-data/) + checkpoint; автоэкспорт TS через дебаунс; копии в *.ltproj **не трогаются** |
| `POST` | `/portrait-manager/auto-frame` | 🆕 Автодетект: `{ imageBase64 }` → `{ blinkingOffset, smilingOffset }` для атласов 128×112; blink-источник (96,48), рот-источник (96,64) + fallback (96,80) если (96,64) пустой/однородный; 🆕 статик → 400 «offsets не нужны» |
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

---