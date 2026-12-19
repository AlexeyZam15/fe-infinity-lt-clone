## 💾 Уровни кэша главы и восстановление после ошибок

Пайплайн защищён **тремя независимыми уровнями** кэширования.

### Уровень 1: Per-call LLM-кэш (`llm-call-cache.ts`)

Кэширует **каждый** LLM-вызов `generateStructuredData` сразу после успеха: падение одного батча не теряет работу
соседних веток, повторный запуск проматывает уже посчитанное.

```text
server/data/llm-cache/<gameNid>/<chapterNumber>-<promptHash>/
├── genChapterIdea-<sha256>.json / choosePortraitsBatch / createUnitDatas / chooseMapAndMusic
├── batchGenerateNarrativeEvents / genAppearanceDossier / genRaceDossier / pickCharacterExpression
interface LlmCacheContext { gameNid; chapterNumber; promptKey }  // promptKey включает линейность главы
```

| Функция | Назначение |
|---------|------------|
| `runWithLlmCacheContext(ctx, fn)` | `AsyncLocalStorage`: все вложенные LLM-вызовы кэшируются автоматически |
| `resolveLlmCacheFile({ fnName, model, temperature, systemMessage, prompt })` | Путь (SHA-256 параметров); `null` вне контекста |
| `readCachedValue` / `writeCachedValue` | Атомарно (tmp + rename), не бросают исключений |
| `countCachedCalls(ctx)` | Сколько закэшировано — для UI при resume |
| `clearLlmCacheNamespace(ctx)` | Удаление неймспейса после успешной записи главы |
| `pruneOldNamespaces()` | Чистка неймспейсов старше 7 дней на старте генерации |

Интеграция с `generate-structured-data.ts`:

```text
1. In-flight dedup: идентичный параллельный вызов присоединяется к летящему промису (без второго HTTP)
2. resolveLlmCacheFile() → null (вне контекста главы) → обычный LLM-вызов
3. readCachedValue → ok и parseWithNullSalvage прошёл → return cached (skip LLM)
4. 3 попытки; ретрай на ошибке Zod/JSON несёт fix-ноту; отдельные ретраи на quota/429
5. parseWithNullSalvage: строгий parse → вырезание null-ключей → повторный parse той же схемой
6. Успех → writeCachedValue СРАЗУ, до возврата
7. Падение соседней ветки в Promise.allSettled не удаляет уже записанное
```

**Исключения из «идентичный вызов = кэш»:**

- `genAppearanceDossier` кладёт в промпт случайный **`ROLL SEED`** → ключ каждый раз новый, прошлый ролл
  физически не может вернуться из кэша. Несколько таких вызовов в прокси — **не дубли**, а разные персонажи/роллы.
- `pickCharacterExpression` nonce **не** кладёт → повторный Re-pick для того же персонажа с тем же характером
  идентичен (кэш / dedup) и вернёт тот же блок: операция повторяемая, а не рулетка.
- `genRaceDossier` дедупится нормально и защищён дисковым каноном `data/race-dossiers/<gameNid>.json`
    + in-flight dedup в `ensureRaceDossier`: **один вызов на (игра, раса, вселенная, ревизия)**. Запись несёт
      `universe` + `canonRev`; legacy/чужая вселенная/старая ревизия не отдаётся `getCachedRaceEntry`.
      Ключ in-flight включает вселенную.

### Уровень 2: Pending-кэш готовой главы

```text
server/data/pending-chapters/<gameNid>.json      (не-word символы в nid → "_")
interface PendingChapter { gameNid, chapterNumber, chapterPrompt (trim), result: GenChapterResult, savedAt }
```

Кэширует **полный** результат `genChapter()`: падение после генерации (на переводе или записи) не требует новой
генерации. Досье генерируется **до** `savePendingChapter`, поэтому при resume они уже в кэше. Падение **между**
роллом и сохранением pending → персонажи получат новые облики (внешность не канон), а канон расы переживает
повтор в дисковом кэше.

### Уровень 3: Approved-draft-store

```text
server/data/approved-drafts/<project>-<chapter>.json
interface ApprovedDraft { projectName, chapterNumber, idea: ChapterIdea,
                          draftTextOriginal, draftText, narrativeOverview?, savedAt }
TTL = 24 часа. Blueprint не менялся → gen-chapter использует idea как есть.
```

### Логика `create-next-chapter.ts`

1. `countCachedCalls > 0` → прогресс сразу: `"Resuming — N AI step(s) already completed"`.
2. `loadPendingChapter`: совпали `chapterNumber` **и** `promptKey` → LLM-генерация пропускается, шаг сразу `16`.
3. Иначе `runWithLlmCacheContext(ctx, () => genChapter(...))`.
4. `attachAppearanceDossiers` — параллельно, нефатально; канон расы один на (раса, вселенная, ревизия);
   выражение под характер каждого персонажа.
5. Результат пишется на диск **после** досье, **до** перевода и записи в движок.
6. Перевод событий (`translateStrings` + `applyTranslationsToEvents`) и лора (`translateCharacterLore`).
7. Запись (`writeChapter` / `writeStubChapter`) → `mergeCharacters` (дедуп по nid).
8. `insertGame` + `clearPendingChapter` + `clearLlmCacheNamespace` + `clearApprovedDraft` — **только при успехе**.
9. При ошибке все три кэша сохраняются, в прогресс `{ step: -1, message: "Error: …", error: true }`.

### Клиент и `Promise.allSettled`

`ChapterGenerationModal` при ошибке показывает текст и **Try Again**: «Every completed AI step is saved to disk.
«Try Again» reuses them and only re-runs what failed or never finished — nothing starts over from scratch».
`handleRetryGeneration` всегда бьёт в `/generate-next-chapter` с тем же blueprint.

`regenerate-current-chapter.ts` перед перезапуском: `removeLastLevel` → `removeEventsByLevelNid` → `chapters.pop()`

+ чистка orphan-персонажей из characters/usedPortraits/deadCharacters → `insertGame` → `removeStubLevel` /
  `removeStubEvent` / `deleteSuspendSave` → сброс прогресса. Ошибки через `toFriendlyError`.

В batch-фазе используется `Promise.allSettled`: падение одной ветки не обрывает ожидание, соседние завершаются
и успевают записаться в кэш → при следующем запуске перегенерируется только упавшее.

---

## 🛡️ Надёжность structured-output

Единая точка `generateStructuredData` защищена от трёх типовых выходок LLM и от дублей запросов;
типы и сигнатуры потребителей не менялись.

**1. `null` в опциональных полях.** Модель ставит `"note": null` вместо отсутствия ключа; Zod `.optional()`
не принимает null → строгий parse падал на всех 3 попытках. Фикс `parseWithNullSalvage` + `stripNullFieldsDeep`:
строгий parse → при провале вырезаются null-значения **ключей объектов** → повторный parse **той же** схемой;
обязательные nullable-поля (`UnitData.variant: string | null`) после вырезания не проходят → возвращается
исходная strict-ошибка (данные не портятся); **элементы массивов не трогаются** (длины/порядок критичны для
сопоставления переводов по индексу); применяется и к свежим ответам, и к значениям из кэша.

**2. Опущенный обязательный массив.** Нет рекрутов → модель опускает `recruitableUnits` →
`expected array, received undefined` × 3. Фикс в `gen-boss-and-player-and-recruitable-unit-coords.ts`:
`recruitableUnitRegions` / `recruitableUnits` → `.default([])`; промпт требует всегда включать ключ (`[]` если пусто);
фоллбэк региона `length > 0 ? [index % length] : (playerRegions[0] ?? bossRegion)`; неизвестный nid — skip + warn
вместо throw; дедуп nid; guard «нет валидного тайла боссу» — понятная ошибка.

**3. Слепые ретраи = дубли запросов.** «Несколько запросов одного типа» в прокси — это 3 одинаковых ретрая
при провале парсинга (temperature 1 → та же ошибка). Три слоя фикса:

- **коррекционный ретрай (`validationHint`)**: текст ошибки Zod/JSON (≤2000 симв.) уезжает в следующий attempt
  как fix-нота («PREVIOUS RESPONSE FAILED VALIDATION — FIX EXACTLY THESE PROBLEMS… Return the FULL corrected
  JSON… use [] for empty required arrays»); ключ кэша считается от исходного промпта;
- **in-flight dedup (`inFlightCalls`)**: Map по SHA-256 `(fnName, model, temperature, fullSystemMessage, prompt)`,
  запись живёт до settle; последовательные повторы гасит дисковый кэш;
- **правила RESPONSE FORMAT**: опциональные поля без значения — опускать, не занулять; обязательные ключи
  не опускать, пустой обязательный массив = `[]`.

В норме — **1 запрос на тип**. Исключения по nonce — см. «Уровень 1».

---

## 📊 Прогресс генерации: маппинг и heartbeat

`create-next-chapter.ts` держит `Map<gameNid, { step, message, error? }>`; индексы совпадают с
`chapterGenerationSteps + generationPhaseSteps` в `chapter-generator-loader.tsx` (**0–16**).

```typescript
GEN_STEP_TO_UI = { 0:4, 1:5, 2:6, 3:11, 4:14, 5:16, 6:16 }   // genChapter reportProgress(0..6) → UI-этап
GEN_HEARTBEAT = {                                            // долгие фазы двигают этапы, чтобы UI жил
  2: { start: 6,  end: 10, everyMs: 25000 },
  3: { start: 11, end: 13, everyMs: 10000 },
  4: { start: 14, end: 15, everyMs: 10000 },
}
```

- Шаг 16 — `"Generating appearance dossiers"` (после `genChapter`, до `savePendingChapter`).
- Шаг 2 при `countCachedCalls > 0` — `"Resuming — N AI step(s) already completed"`.
- Создание игры: `GAME_CREATION_STEPS` **0–7** (дублируется в лоадере, должно совпадать).

| Хук / место | Интервал | Лимит |
|-------------|----------|-------|
| `useGenerationProgress` / `useGameCreationProgress` | 1 s | — |
| `useGameDetail`: polling создания игры | 3 s | 200 попыток (~10 мин) |
| `useGameDetail`: polling генерации главы | 3 s | 400 попыток (~20 мин) |

`useGameDetail` сам опрашивает `/generation-progress` и останавливается сразу при `error === true || step === -1`;
модалка при ошибке не закрывается. Индекс в лоадере клампится в `[0, steps.length-1]`.
После успешного Translate — refetch игры (перевод лора виден без перезагрузки).

---
