## 💾 Уровни кэша главы и восстановление после ошибок

Пайплайн генерации главы защищён **тремя независимыми уровнями** кэширования.

### Уровень 1: Per-call LLM-кэш (`llm-call-cache.ts`)

Кэширует **каждый отдельный** LLM-вызов `generateStructuredData` сразу после его успеха. Падение на любом батче
(портреты / классы / нарратив / музыка) не теряет уже сделанную работу соседних веток — повторный запуск мгновенно
проматывает всё, что уже посчитано.

```text
📁 server/data/llm-cache/<gameNid>/<chapterNumber>-<promptHash>/
├── genChapterIdea-<sha256>.json
├── choosePortraitsBatch-<sha256>.json
├── createUnitDatas-<sha256>.json
├── chooseMapAndMusic-<sha256>.json
├── batchGenerateNarrativeEvents-<sha256>.json
├── 🆕 genAppearanceDossier-<sha256>.json      (14 визуальных полей; промпт собирается поверх кэша)
├── 🆕 genRaceDossier-<sha256>.json            (общая анатомия расы: race + anatomy)
├── 🆕 pickCharacterExpression-<sha256>.json   (точечный выбор выражения: expression + reason)
└── ...
interface LlmCacheContext {
gameNid: string;
chapterNumber: number;
promptKey: string;   // включает линейность главы
}
```

🆕 **Внешность и кэш (волна 13):** в промпт `genAppearanceDossier` подставляется случайный `ROLL SEED`, поэтому
ключ кэша каждый раз новый — **прошлый ролл не может быть воспроизведён из кэша**, каждый реролл реально новый.
Это осознанное исключение из логики «идентичный вызов = кэш»: внешность больше не канон.
🆕 **Выбор выражения (волна 15) кэшируется обычным образом:** `pickCharacterExpression` **не** кладёт nonce в
промпт, поэтому повторный `pickExpression` для того же персонажа с неизменным характером — идентичный вызов
(кэш / in-flight dedup) и вернёт тот же блок. Это осознанно: операция должна быть повторяемой, а не рулеткой.
Канон расы (`genRaceDossier`), наоборот, кэшируется обычным образом и дополнительно защищён дисковым каноном
`data/race-dossiers/<gameNid>.json` + in-flight dedup в `ensureRaceDossier`: 🆕 **один вызов на
(игра, раса, вселенная, ревизия канона)**, пять орков главы = один LLM-вызов на расу.
🆕 **Дисковый канон расы стал вселенной-осознанным:** запись несёт `universe` (label; `null` = франшиза не
определена) и `canonRev`; файл помнит текущую вселенную игры (`noteGameUniverse`). Legacy-запись без штампа или
запись другой вселенной/ревизии **не отдаётся** `getCachedRaceEntry` → `ensureRaceDossier` перегенерирует её сам.
Ключ in-flight dedup включает вселенную, поэтому смена сеттинга не склеивается со старым вызовом.
**Ключевые API:**
| Функция | Назначение |
|---------|------------|
| `runWithLlmCacheContext(ctx, fn)` | Оборачивает выполнение в `AsyncLocalStorage` контекст. Все вложенные LLM-вызовы
автоматически кэшируются |
| `resolveLlmCacheFile({ fnName, model, temperature, systemMessage, prompt })` | Путь к файлу кэша (SHA-256 от
параметров). `null`, если контекста нет |
| `readCachedValue(file)` / `writeCachedValue(file, value)` | Атомарные операции (`tmp` + `rename`); не бросают
исключений |
| `countCachedCalls(ctx)` | Сколько вызовов уже закэшировано — для UI при resume |
| `clearLlmCacheNamespace(ctx)` | Удаляет неймспейс после успешной записи главы |
| `pruneOldNamespaces()` | Чистит неймспейсы старше 7 дней (на старте каждой генерации) |
**Интеграция с `generate-structured-data.ts`:**

```text
1. 🆕 In-flight dedup: идентичный параллельный вызов присоединяется к уже летящему промису (без второго HTTP)
2. resolveLlmCacheFile() → если null (вне контекста главы) → обычный LLM-вызов
3. readCachedValue(cacheFile) → если ok и parseWithNullSalvage прошёл → return cached (skip LLM)
4. 3 попытки LLM-вызова; 🆕 ретрай на ошибке Zod/JSON несёт fix-ноту с текстом ошибки (не слепой повтор); ретраи на quota/429
5. 🆕 parseWithNullSalvage: строгий parse → при провале вырезание null-ключей → повторный parse той же схемой
6. При успехе → writeCachedValue(cacheFile, result) СРАЗУ, до возврата
7. При провале соседней ветки в Promise.allSettled — уже записанное остаётся на диске
```

### Уровень 2: Pending-кэш готовой главы (`pending-chapters/`)

Кэширует **полный** результат `genChapter()` после того, как все LLM-вызовы завершились. Если пайплайн упадёт **после**
`genChapter` (на переводе или записи в движок), повтор использует сохранённый результат целиком.
🆕 Досье внешности генерируется **ДО** `savePendingChapter`, поэтому при resume досье уже в кэше и не перегенерируется.
🆕 Если падение случилось **между** роллом внешности и `savePendingChapter`, роллы не сохранены — при повторе
персонажи получат **новые** случайные облики. Это ожидаемо: внешность не канон, а канон расы (общая анатомия)
переживает повтор в дисковом кэше расы.

```text
📁 server/data/pending-chapters/<gameNid>.json   (не-word символы в nid → "_")
interface PendingChapter {
gameNid, chapterNumber, chapterPrompt (trim), result: GenChapterResult, savedAt
}
```

### Уровень 3: Approved-draft-store (структура драфта)

```text
📁 server/data/approved-drafts/<project>-<chapter>.json
interface ApprovedDraft {
projectName, chapterNumber,
idea: ChapterIdea,             // 🆕 полная структура (не только текст)
draftTextOriginal, draftText,  // то, что видел пользователь
narrativeOverview,             // 🆕 концепт кампании (для fallback)
savedAt
}
TTL = 24 часа. Если blueprint не менялся — gen-chapter использует idea как есть.
```

### Логика `create-next-chapter.ts`

1. `countCachedCalls(cacheContext)` — если `> 0`, прогресс сразу показывает:
   `"Resuming — N AI step(s) already completed"`.
2. Загружает `loadPendingChapter`: если `chapterNumber` **и** `promptKey` совпадают — LLM-генерация пропускается, шаг
   сразу `16` («Resuming saved chapter — writing to game engine»).
3. Иначе `runWithLlmCacheContext(cacheContext, () => genChapter(...))` — каждый внутренний LLM-вызов пишется на диск.
4. 🆕 `attachAppearanceDossiers` — 🎲 случайный ролл внешности новых персонажей (параллельно, нефатально);
   общая анатомия расы берётся/создаётся один раз на (расу, вселенную, ревизию) (`ensureRaceDossier`, in-flight dedup);
   🆕 выражение выбирается под характер каждого персонажа.
5. Результат сохраняется на диск **после** досье, **до** перевода и записи в движок.
6. Перевод событий (`translateStrings` + `applyTranslationsToEvents`) и 🆕 перевод лора (`translateCharacterLore`).
7. Запись (`writeChapter`/`writeStubChapter`).
8. 🆕 `mergeCharacters` — дедуп по nid при слиянии newCharacters в game.characters.
9. `insertGame` + `clearPendingChapter` + `clearLlmCacheNamespace` + `clearApprovedDraft` (все чистятся только при
   успехе).
10. При ошибке **все три кэша сохраняются**, в прогресс пишется `{ step: -1, message: "Error: …", error: true }`.

### Клиент: `ChapterGenerationModal`

При ошибке показывает ошибку (из `generationError` или `useGenerationProgress`) и кнопку **Try Again** с объяснением:
> *"Every completed AI step is saved to disk. «Try Again» reuses them and only re-runs what failed or never finished —
> nothing starts over from scratch."*
`handleRetryGeneration` всегда бьёт в `/generate-next-chapter` с тем же blueprint (в regenerate сервер уже удалил
старую главу, и pending содержит именно её номер).
`regenerate-current-chapter.ts` перед перезапуском: `removeLastLevel` → `removeEventsByLevelNid` → `chapters.pop()` +
**🆕 чистка orphan-персонажей из characters/usedPortraits/deadCharacters** + `insertGame` → `removeStubLevel` /
`removeStubEvent` / `deleteSuspendSave` → сброс прогресса.
Ошибки прогоняются через `toFriendlyError` → `{title}: {description}`.

### Почему `Promise.allSettled` в `gen-chapter.ts`

В batch-фазе (портреты / unit design / map+music / narrative) используется `Promise.allSettled`, а не `Promise.all`.
Если одна ветка падает, соседние **всё равно завершаются**, и их LLM-вызовы успевают записаться в per-call кэш. Иначе
первый reject обрывал ожидание и уже сделанная работа терялась. При следующем запуске эти ветки стартуют с готовыми
результатами, и пере-генерируется только упавшее.
---

## 🛡️ Надёжность structured-output: null-salvage, дедуп, коррекционные ретраи

Единая точка `generateStructuredData` (`server/ai/lib/generate-structured-data.ts`) защищена от трёх типовых
выходок LLM и от дублей запросов. Все фиксы — в одном файле + точечные `.default([])` в схемах генераторов;
типы и сигнатуры потребителей не менялись.

### Проблема 1: `null` в опциональных полях

Модель (особенно deepseek через прокси) ставит `"note": null` у covered `conceptBeats` вместо отсутствия ключа.
Zod `.optional()` принимает undefined/отсутствие ключа, но **НЕ null** → строгий `schema.parse` падал на всех
3 попытках (`expected string, received null`), драфт главы не создавался («Failed to draft the concept»).
**Fix — null-salvage (`parseWithNullSalvage` + `stripNullFieldsDeep`):**

1. Сначала строгий `schema.parse` (семантика не меняется).
2. Если упал — вырезаются null-значения **КЛЮЧЕЙ объектов** (null → ключ опущен), повторный parse **ТОЙ ЖЕ
   исходной схемой**. Результат принимается только если схема прошла.
3. Обязательные nullable-поля (`UnitData.variant: string | null`) после вырезания parse не проходят →
   возвращается исходная strict-ошибка (данные не портятся).
4. **Элементы массивов НЕ трогаются** — длины/порядок критичны (параллельные массивы переводов
   сопоставляются по индексу).
5. Применяется и к свежим ответам LLM, и к значениям из per-call кэша.
   Лог: `[generateStructuredData: <fn>] LLM returned null for N optional field(s) — normalized to omitted keys`.

### Проблема 2: опущенный обязательный массив

Когда рекрутируемых юнитов нет, модель опускает ключ `recruitableUnits` вместо `[]` →
`expected array, received undefined` × 3 попытки → падение расстановки юнитов
(`genBossAndPlayerAndRecruitableUnitCoords call 2`).
**Fix — в `gen-boss-and-player-and-recruitable-unit-coords.ts`:**

- `recruitableUnitRegions` и `recruitableUnits` → **`.default([])`**: отсутствие = пустой список, parse проходит
  с первой попытки; элемент массива задан инлайн `{nid, coords}` (импорт `RecruitableUnitSchema` убран);
- промпт: «ALWAYS include the recruitableUnits key — use [] when there are none»;
- фоллбэк региона: `recruitableUnitRegions.length > 0 ? [index % length] : (playerRegions[0] ?? bossRegion)`
  (раньше `index % 0` давало `undefined`);
- неизвестный nid от модели — **skip + warn вместо throw** (галлюцинация одного имени больше не убивает главу);
  дедуп nid через `seenRecruitableNids`;
- guard'ы: нет валидного тайла боссу — понятная ошибка; рекруту/ally — skip + warn.

### Проблема 3: слепые ретраи = дубли запросов

«По несколько запросов одного типа» в прокси (map+music / regions / coords) — это **3 одинаковых ретрая** при
провале парсинга (temperature 1 → модель повторяет ту же ошибку), а не разные вызовы пайплайна. Каждый тип
вызывается ровно один раз за генерацию; упавшие вызовы не кэшируются и повторяются на Try Again.
**Fix — три слоя:**

1. **Коррекционный ретрай (`validationHint`):** при ошибке Zod/битого JSON текст ошибки (≤2000 символов) уезжает
   в следующий attempt как fix-нота («PREVIOUS RESPONSE FAILED VALIDATION — FIX EXACTLY THESE PROBLEMS… Return the
   FULL corrected JSON… use [] for empty required arrays»). Ключ кэша считается от исходного промпта — идентичность
   вызова не ломается.
2. **In-flight dedup (`inFlightCalls`):** Map по SHA-256 от `(fnName, model, temperature, fullSystemMessage, prompt)`.
   Идентичный параллельный вызов присоединяется к уже летящему промису — второго HTTP-запроса нет. Запись живёт
   только до settle (утечки памяти нет); последовательные повторы внутри генерации гасит дисковый per-call кэш.
   Лог: `Identical call already in flight — joining it instead of a new LLM request`.
3. **Правила RESPONSE FORMAT:** (4) опциональные поля без значения — ОПУСКАТЬ, не занулять (null только там,
   где схема явно разрешает); (5) обязательные ключи не опускать, пустой обязательный массив = `[]`.
   В нормальном случае — **1 запрос на тип** (схема принимает ответ сразу); ретраи остаются только на реальную
   ошибку и теперь лечат её, а не дублируют.
   🆕 **Исключение — ролл внешности:** `genAppearanceDossier` намеренно кладёт в промпт случайный `ROLL SEED`,
   поэтому его вызовы никогда не считаются идентичными. Несколько запросов этого типа в прокси — **не дубли**,
   а разные персонажи/разные роллы. Канон расы (`genRaceDossier`) при этом дедупится нормально.
   🆕 `pickCharacterExpression` тоже дедупится нормально (без nonce): повторный Re-pick expression для того же
   персонажа — идентичный вызов, а не новый запрос в прокси.

---

## 📊 Прогресс генерации: маппинг и heartbeat

`create-next-chapter.ts` держит `Map<gameNid, { step, message, error? }>`; индексы совпадают с
`chapterGenerationSteps + generationPhaseSteps` в `chapter-generator-loader.tsx` (**0–16**).

```typescript
// genChapter reportProgress(0..6) → индекс UI-этапа
GEN_STEP_TO_UI = { 0:4, 1:5, 2:6, 3:11, 4:14, 5:16, 6:16 }
// Долгие фазы: медленно двигаем этапы, чтобы UI жил
GEN_HEARTBEAT = {
2: { start: 6,  end: 10, everyMs: 25000 },
3: { start: 11, end: 13, everyMs: 10000 },
4: { start: 14, end: 15, everyMs: 10000 },
}
```

🆕 Дополнительный шаг 16: `"Generating appearance dossiers"` (после `genChapter`, до `savePendingChapter`).
**Шаг 2 — Resume-индикатор:** если `countCachedCalls > 0`, шаг 2 устанавливается в
`"Resuming — N AI step(s) already completed"` вместо статичного «Analyzing previous chapter».
Создание игры: `GAME_CREATION_STEPS` **0–7** (дублируется в лоадере, должно совпадать).
| Хук / место | Интервал | Лимит |
|-------------|----------|-------|
| `useGenerationProgress` / `useGameCreationProgress` | 1s | — |
| `useGameDetail`: polling создания игры | 3s | 200 попыток (~10 мин) |
| `useGameDetail`: polling генерации главы | 3s | 400 попыток (~20 мин) |
`useGameDetail` дополнительно сам опрашивает `/generation-progress` и останавливается сразу при
`error === true || step === -1`, не дожидаясь таймаута. Модалка при ошибке **не закрывается**.
🆕 После успешного Translate (`handleTranslateLocale`) — refetch игры, чтобы карточки персонажей
сразу показали перевод лора без перезагрузки страницы.
Клампинг индекса в лоадере гарантирует, что `value` не выйдет за список шагов. Текст таймаута polling'а явно
говорит пользователю: *«if a generated draft was saved on the server, generation will resume from where it stopped
instead of starting over»*.
---