## 🆕 Последние изменения (полный список волн)

### 🆕 Волна 14: Master Prompt System v20.3 + UNIVERSE CANON + бюст-онли + 4:3 1K

| Что | Где | Зачем |
|-----|-----|-------|
| **Master Prompt System v20.3 (блочный промпт)** 🆕 | `server/ai/build-portrait-prompt.ts` (полная переделка), `🆕 server/ai/portrait-expression-library.ts` | Промпт больше не одна строка: **8 блоков** через пустую строку — `OPENING` / `LIGHTING` / `EYES` / `EXPRESSION` / `Subject` / `SKIN TONE` / `DETAILS` / `RENDERING`. Фикс-блоки одинаковы во всех промптах (плоский фронтальный свет, фон `#80A080`, залоченные глаза, 4:3 1K, `NOTHING BUT THE BUST`); character-блоки меняются per character. `PORTRAIT_PROMPT_MAX_CHARS` 3200 → **6400**. Блоки никогда не режутся бюджетом; при переполнении урезаются только DETAILS → SKIN → Subject |
| **EXPRESSION библиотека (замок результата)** 🆕 | `server/ai/portrait-expression-library.ts` | 6 фиксированных блоков: `BURNING_FURY` / `DEAD_EMPTINESS` / `SORROWFUL_COLD_RESOLVE` / `CONTENTED_SATISFACTION` / `FEROCIOUS_BATTLE_GRIN` / `CUNNING_GREEDY_SMIRK`. Каждый блок — brows + mouth + jaw + narrative + **STRICTLY FORBIDDEN** (список противоположных эмоций, реально запирающий результат). LLM **не сочиняет** выражение: ролл выбирает ключ, поле `expression` = «ИМЯ БЛОКА — read», сборщик подставляет полный текст + gaze + mood |
| **Глаза залочены (тёмный круг, без бликов, ~1/6 ширины лица)** 🆕 | `build-portrait-prompt.ts`, `portrait-expression-library.ts`, `gen-appearance-dossier.ts`, `AppearanceDossierSchema` | Поле `eyes` превращено в **eye setting** (только посадка — `set deep under a heavy brow ridge`). Цвет, форма, эмоция, sclera, highlights, iris/pupil **запрещены** схемой и вырезаются санитайзером `sanitizeEyeSetting`. Фикс-блок EYES гарантирует: plain dark round mass, neutral shape, expression comes ONLY from brows and mouth |
| **Клыки — постоянная анатомия, не выражение** 🆕 | `portrait-expression-library.ts` (`hasPermanentTusks`, `renderExpressionBlock`), `build-portrait-prompt.ts` | У ork/goblinoid клыки есть всегда. Для блоков с **открытым** ртом (BURNING_FURY) — «framing the open snarl»; для блоков с **закрытым** ртом — «stay visible past the closed lips; they are NOT bared teeth». Декларация клыков вставляется **ПЕРЕД** STRICTLY FORBIDDEN, чтобы список запретов всегда замыкал блок |
| **NOTHING BUT THE BUST (кадр = только голова, шея, плечи)** 🆕 | `build-portrait-prompt.ts` (RENDERING_TAIL), `gen-appearance-dossier.ts` (`stripPropPhrases`, ROLL_TABLES.wear/headwear), `AppearanceDossierSchema.accessories` | В кадре **запрещены** оружие, посохи, инструменты, сумки, кружки, знамёна, руки. `accessories` в досье теперь **только headwear** (капюшон/шлем/гогглы/серьга/бандана); `gear` ролла переименован в `headwear`, предметы вырезаны из лор-констрейнтов (`stripPropPhrases`) и из `clothing`/`summary`/`distinctiveFeatures` после ответа LLM |
| **Метки только на ПРАВОЙ скуле/виске, широкими кластерами** 🆕 | `build-portrait-prompt.ts` (`marksText`, `CLUSTER_TAIL`+`CLUSTER_CLAUSE`), `ROLL_TABLES.marks`, `AppearanceDossierSchema.distinctiveFeatures` | Правило v20.3: правая сторона лица (обращённая к зрителю в 3/4), вне глаз, bold wide pixel clusters. Фильтр снимает с клауз LLM как союзные хвосты (`as bold wide pixel clusters`), так и бессоюзные (`bold wide pixel cluster`); дубль правила в деталях больше не появляется |
| **Видовое телосложение согласуется с биологией** 🆕 | `portrait-expression-library.ts` (`alignBuildToSpecies`, `SMALL_FOLK_HEAVY`), `gen-appearance-dossier.ts` (`buildSmall/buildBig/buildAny`, `eyeSetHeavy/eyeSetAny`) | Грот/гоблин не получает «bull neck, slab shoulders» (мелкий народец → только `wiry thin neck, narrow bony shoulders`); орк/бист не получает «skinny hunched frame». Ролл `build` и `eyeSet` теперь **зависит от family**. Видовая МАССА (шея/плечи) снимается при наличии индивидуального `build`, видовой РАЗМЕР (`diminutive stature`, `large stature`) — сохраняется |
| **Бровь в посадке глаз согласуется с видом** 🆕 | `build-portrait-prompt.ts` (`alignBrow`) | Плоская/прямая бровь в eye-setting автоматически заменяется на `heavy`, если raceTraits/face/anatomy говорят о тяжёлом надбровье (ork/goblinoid/beast или явное `heavy brow` в анатомии) |
| **UNIVERSE CANON — франшиза как отдельная сущность** 🆕 | `🆕 server/ai/universe-canon.ts`, `server/ai/types/world-summary.ts`, `server/routes/create-game.ts`, `server/ai/gen-{world-summary,initial-game-idea,chapter-idea,race-dossier,appearance-dossier}.ts`, `server/create-next-chapter.ts` | «Warhammer 40k» больше не живёт только в прозе мира. Новая таблица **14 сеттингов** (40k / Fantasy / AoS / Fire Emblem / Fallout / Star Wars / Star Trek / Tolkien / Cyberpunk / D&D / Warcraft / Souls / Mass Effect / Halo + custom/generic); у каждого — `test` (маркеры детекта), `species`, `cast`, `gear`, `palette`, `forbidden`. `detectUniverse` находит франшизу по маркерам (Imperium/Armageddon/Goff/waaagh/promethium/…), `resolveUniverse` приоритет: явное имя → детект → custom → null. `universeCanonBlock(scope)` даёт компактный BINDING-блок в промпт; скоупы: `world` / `cast` / `species` / `appearance` / `chapter`. ENGINE ≠ UNIVERSE: классы/оружие/предметы FE8 остаются ванильными всегда |
| **`worldSummary.universe` в БД** 🆕 | `ai/types/world-summary.ts`, `client/src/types/game.ts`, `client/.../WorldLorePanel.tsx`, `client/.../create-story.tsx` | Поле персистится вместе с JSON-блобом `world_summary` → **миграции БД нет**. Форма создания игры: новое поле `Universe / setting` с datalist-подсказками + пояснением, что пусто = автодетект. `WorldLorePanel`: чип вселенной в заголовке + строка `Universe: <label>` в секции World. Lazy-бэкфилл старых игр при первой генерации главы или любом действии с досье (без LLM) |
| **4:3 1K канвас вместо 6:5 1536×1280** 🆕 | `build-portrait-prompt.ts` (`PORTRAIT_GEN_W=1024`, `PORTRAIT_GEN_H=768`), `server/routes/portrait-manager-generate.ts` (`REQUEST_SIZE = "1024x768"`) | Аспект генерации **1.333**, а не 1.200. Прокси по-прежнему игнорирует `size` — аспект зашит в самом промпте (`Aspect ratio 4:3, 1K resolution`). Bake в 96×80 работает без изменений: 4:3-исходник заполняет кадр по высоте целиком (`factor = min(96/1024, 80/768, 1) = 0.104`), якорь низ-центр, пустых нижних строк нет |
| **Гигиена промпта: дедуп, имена тонов, броня > лямка** 🆕 | `build-portrait-prompt.ts` | `dedupeClauses` убирает дубли между `face` × `raceTraits` × `build` (видовая анатомия не повторяется); имена тонов палитры берутся из таблицы `COLOR_NAMES`, а не из обрывков фраз skin/clothing; `garmentHint` проверяет броню/флак **раньше** лямок (`stamped flak scraps … frayed straps` → `armor collar`, а не `harness strap`); шумовые хвосты `visible/showing/present` снимаются с клауз Subject |
| **Mouth-aware клыки, список запретов замыкает блок** 🆕 | `portrait-expression-library.ts` (`renderExpressionBlock`, `mouthOpen`) | Выражения помечены `mouthOpen: true|false`. Для closed-mouth блоков `NO teeth showing` переписывается в `NO teeth bared`; декларация клыков вставляется **ПЕРЕД** STRICTLY FORBIDDEN, чтобы список запретов всегда был последним (раньше клыки добавлялись после, создавая самопротиворечие «open snarl» + «closed lips») |
| **`characterIdea.role?: string` на сервере** 🆕 | `server/ai/types/character-idea.ts` | Поле всегда было на клиенте и в `displayTranslation`, но серверная Zod-схема его не знала → `validateBossAllegiance` падал при чтении `boss.role`. Теперь серверная схема включает `role?` с описанием «нарративная роль, не класс и не firstSeenAs». Describe схемы `CharacterIdea` больше не говорит «Must be human» — вид задаётся каноном вселенной |
| **`Character.introducedInChapter` на сервере** 🆕 | `server/types/character/character.ts` | Поле было только в клиентском типе, поэтому `mergeCharacters` в `create-next-chapter.ts` писал его с TS-ошибкой. Теперь есть и на сервере; пишет `introducedInChapter = nc.introducedInChapter ?? chapterNumber` |
| **`GenChapterParams.initialGameIdea?` (optional)** 🆕 | `server/ai/gen-chapter/types.ts`, `server/ai/gen-chapter/gen-chapter.ts` | Incomplete-игра может жить без начальной идеи. `gen-chapter.ts` подставляет пустую базу `{ backstory: "", characterIdeas: [], plotDirections: [] }` и собирает каст целиком из `ChapterIdea`. Ростер без протагониста = громкий `warn`, но не падение |
| **`stub-characters.ts` получили `characterIdea`** 🆕 | `server/test-data/stub-characters.ts` | Тестовые стабы Cedric/Elara получили валидный `characterIdea` (firstName, fullName, gender, personality, affinity, classDirection, age, role, backstory, firstSeenAs='ally', physicalDescription, inGameDescription, deathQuote) — согласованный с их `unitData` |
| **`generator-checker.ts`: alias `schemaForCalls`** 🆕 | `server/ai/lib/generator-checker.ts` | Zod 4 сужает `ZodSchema<T>` через `instanceof ZodObject` до `ZodObject<$ZodLooseShape>` и теряет `T`. Введён алиас `schemaForCalls: ZodSchema<T>` **до** проверки — все вызовы `generateStructuredData` идут через него, вывод `T` восстанавливается. Поведение не меняется |
| **Клиент: карточка v20.3** 🆕 | `CharacterDetailModal.tsx` | Подпись поля `Eyes` → `Eye setting (eyes locked dark)`; `Accessories` → `Headwear`; метаданные сохраняемого портрета: `eyeColor: "dark"` (залочено), `headgear: d.accessories` (только то, что на голове), `accessories` не пишется. Спойлер промпта: `whitespace-pre-wrap` + `max-h-64` (блоки видны), заголовок «Portrait prompt (EN — v20.3 blocks, N chars)». Title Copy prompt перечисляет блоки |
| **Логи волны 14** 🆕 | все затронутые модули | `[appearance-dossier] rolled … (universe=<label>)`; `[race-dossier] Shared species anatomy "<Race>" ready for <gameNid> (universe=<label>)`; `Universe canon resolved/backfilled for game`; `[portrait-generate] WxH (aspect …, want 1.333)` |

### 🆕 Волна 13: Внешность = случайный ролл + общий канон только анатомии расы + однострочный промпт

| Что | Где | Зачем |
|-----|-----|-------|
| **Внешность больше не канон** 🆕 | `server/ai/gen-appearance-dossier.ts`, `server/ai/types/appearance-dossier.ts` | Канон персонажа — только характер/лор (`characterIdea`). Лицо/волосы/глаза/тон кожи/телосложение/выражение/одежда/метки/снаряга/палитра рождаются **заново при каждой генерации**. Запись `appearanceDossier` на персонаже — **снапшот последнего ролла** (для отображения и стабильного `promptHash`), а не канон: при `force`/`reroll` прошлое досье **не подаётся в промпт вообще** |
| **RANDOM ROLL на сервере** 🆕 | `gen-appearance-dossier.ts` (`ROLL_TABLES`, `rollAppearance`, `makeRng`) | `crypto.getRandomValues` → seed → mulberry32 → 10 директив из таблиц (hairColor/hairShape/eyeColor/eyeSet/skinTone/skinTexture/faceShape/build/expression/wear/marks/gear/accent). Комбинаторика ~10^10: двух одинаковых персонажей не будет. `temperature` 0.7 → **1**. В промпте жёсткий приоритет: LORE > SPECIES CANON > ROLL > фантазия модели; запрещены «дефолтный мрачный воин», автоматические шрамы и капюшоны |
| **`ROLL SEED` = nonce против кэшей** 🆕 | `gen-appearance-dossier.ts` + `ai/lib/generate-structured-data.ts` (без правок) | Ключ per-call LLM-кэша и in-flight dedup считается от промпта; случайный seed в промпте делает каждый ролл уникальным вызовом → прошлый ролл физически не может быть возвращён из кэша. Seed уходит в лог и в ответ API (`seed`), в БД **не пишется** |
| **Жёсткие ограничения — только явные указания лора** 🆕 | `gen-appearance-dossier.ts` (`collectAppearanceConstraints`, `VISUAL_MARKER`, `HARD_BODY_MARKER`) | «Сохраняется характер» ≠ «характер диктует лицо». `physicalDescription` целиком (≤700 симв.); `inGameDescription`/`unitData.desc` — только предложения с визуальными маркерами; `backstory`/`personality` — только телесные факты (шрам/ожог/тату/отсутствующая конечность/борода/лысина). ≤12 дословных строк. «counts teeth as currency», «short temper», «missing supplies», «contemptuous of orks» ограничениями **не становятся** (проверено 9/9 тест-фраз) |
| **`RaceDossier` урезан 9 → 2 поля** 🆕 | `server/ai/types/race-dossier.ts`, `server/ai/gen-race-dossier.ts` | Общий для расы — **только `anatomy`** (одна строка ≤~28 слов: череп/челюсть/бровь/уши/нос/зубы/шея/плечи + шкура вида). Палитра, метки, причёска, глаза, кожа, renderNotes из канона **удалены** — они больше не лочат «породу» всех орков мира. Запрещены индивидуальные шрамы, одежда, характер, имена кланов. `race-dossier-store.ts` **не менялся**; старые файлы кэша совместимы (поле `anatomy` в них было) |
| **Гарантия идентичности видовой строки** 🆕 | `gen-appearance-dossier.ts` (`speciesTraitsFromCanon`) | Канон уходит в промпт с требованием «copy VERBATIM into raceTraits», а после ответа LLM поле **жёстко перезаписывается**: `compact.raceTraits = speciesTraitsFromCanon(canonEntry.dossier)`. Модель не может дать другой текст. Перевод `raceTraits` тоже берётся из канона (`entry.translated.anatomy`) — иначе строки разошлись бы по переводу |
| **Sticky-раса** 🆕 | `gen-appearance-dossier.ts` (`knownRace`), оба роута | Приоритет `лор → раса прошлого снапшота → LLM один раз`. Реролл внешности расу не меняет. `raceKeyOf()` нормализует подвиды: `Ork (Nob)` / `Ork (Warboss)` / `Orcs` → ключ `ork` (общая анатомия), при этом личная метка `race` у персонажа сохраняется |
| **`refreshDossierSnapshot` вместо `backfillDossierRace`** 🆕 | `gen-appearance-dossier.ts`, `routes/appearance-dossier.ts`, `routes/portrait-manager-generate.ts` | Никакого LLM: раса дозаливается из лора, `raceTraits` **выравнивается по общему канону** из кэша (синхронно), промпт пересобирается, дозаполненное переводится. `insertGame` только при `changed`. Ни одно индивидуальное поле не перезаписывается — новое лицо даёт только `force`/`reroll` |
| **Смена языка ≠ смена лица** 🆕 | `gen-appearance-dossier.ts` (`translateDossierFields`), `routes/appearance-dossier.ts` | Раньше смена языка UI перегенерировала досье (лицо менялось!). Теперь снапшот только переводится; `raceTraits` — из перевода канона |
| **Сборщик промпта больше не читает кэш расы** 🆕 | `build-portrait-prompt.ts` | Канон попадает в промпт через поле `raceTraits` досье → импорт `race-dossier-store` удалён, `normalizeGameDossiers` остаётся чистым/синхронным, `promptHash` стабилен. Контекст `gameNid`/`raceDossier` **принимается и игнорируется** — благодаря этому `db/games.ts` и `create-next-chapter.ts` править не пришлось |
| **API: force / reroll / forceRace** 🆕 | `server/routes/appearance-dossier.ts` | Нет снапшота → ролл; `force`\|`reroll` → новый ролл с нуля; снапшот + тот же язык → отдача без LLM + выравнивание канона; другой язык → только перевод; **`forceRace` → новый канон анатомии расы + применение ко ВСЕМ её персонажам в игре**. Ответ: `{ success, cached, rerolled, seed?, dossier, dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled }` |
| **`reroll` в генерации картинки** 🆕 | `server/routes/portrait-manager-generate.ts` | `POST /portrait-manager/generate { gameNid, unitNid, reroll? }`: `reroll:true` сначала роллит новую внешность (имя расы sticky, анатомия из канона), потом рисует по ней; иначе текущий снапшот + `refreshDossierSnapshot` **до** хэширования |
| **Клиент:Species-UI удалён, Re-roll look** 🆕 | `CharacterDetailModal.tsx`, `CharactersPanel.tsx`, `client/src/types/game.ts` | Спойлер «Species canon» и кнопка «Generate/Regenerate species» удалены (видовая строка видна как «Species anatomy»); `AppearanceEntry = { dossier, translated }`; **ленивая дозаливка при открытии карточки удалена** (`appearanceEnsuredRef` больше нет — открытие карточки не шлёт запросов); `Regenerate` → **Re-roll look** (иконка `Dices`); при смене `portraitPrompt` превью сбрасывается в `stale`; поллинг обрабатывает `status:"idle"`; интерфейс `RaceDossier` с клиента удалён |
| **Миграция старых досье (bulk `forceRace`)** 🆕 | PowerShell A/B/C-скрипт + `routes/appearance-dossier.ts` | A: `force:false` каждому без расы (раса из лора, без LLM) → B: один `forceRace:true` на расу (канон + применение ко всем её персонажам) → C: проверка `distinctTraits=1`. Проверено на `_headbutt-warlords-path` (5 персонажей): `human` — Vexx (183 симв.), `ork` — Snag/Krivach/Burzok (184), `grot` — Shnyr (200); все три **PASS**. Строка ровно в 200 симв. — не обрезка: кламп режет по границе запятой (≤198) |
| **Следствие: смена канона промпта** 🆕 | `server/data/generated-portraits/` | `promptHash` изменился → все кэш-превью штатно `stale` (янтарная подсказка «Generate portrait»). Перегенерировать досье для этого не нужно |
| **Логи волны 13** 🆕 | `gen-appearance-dossier.ts`, `gen-race-dossier.ts`, оба роута | `rolled a new look for <name> (seed=…, race=…, species canon=shared\|own, lore constraints=N)`; `<unit>: rerolled\|snapshot\|rolled`; `species canon "<Race>" regenerated → applied to N character(s)`; `Shared species anatomy "<Race>" ready for <gameNid>`; `Attached N/M random-look dossier(s)`; `[portrait-generate] <unit>: rerolled look (seed=…)` |

### 🆕 Волна 12 (задокументирована ретроактивно): плотное досье + видовой канон расы + канон кадрирования

| Что | Где | Зачем |
|-----|-----|-------|
| **Досье 11 → 14 плотных полей** 🆕 | `ai/types/appearance-dossier.ts`, `ai/gen-appearance-dossier.ts` | Добавлены `race`, `raceTraits`, `expression`; бюджеты подняты (summary ≤22 слов, skin ≤30 с базой/десатурацией/тенями/хайлайтами/фактурой, clothing ≤26, distinctiveFeatures ≤26 с расположением меток) — промпт требует cluster-shading на 24–32 тона, прежнего «≤12 слов» не хватало. ⚠️ В Волне 13 досье стало снапшотом случайного ролла; в Волне 14 `expression` стал блоком библиотеки, `eyes` — посадкой, `accessories` — только headwear, палитра 6–8 записей |
| **`RaceDossier` (9 полей) + кэш мира** 🆕 | `ai/types/race-dossier.ts`, `ai/gen-race-dossier.ts`, `ai/race-dossier-store.ts` | Видовой канон на (игра, раса): race/summary/anatomy/skin/hair/eyes/marks/palette/renderNotes; один LLM-вызов на расу, дисковый кэш `data/race-dossiers/<gameNid>.json`, синхронное чтение для DB-read path, in-flight dedup. ⚠️ **В Волне 13 урезано до 2 полей** (race + anatomy): палитра/метки/причёска больше не лочат породу |
| **`backfillDossierRace` + ленивая дозаливка** 🆕 | `ai/gen-appearance-dossier.ts`, `routes/appearance-dossier.ts`, `CharactersPanel.tsx` | Старые 11-полевые досье получали расу из лора без LLM, канон расы догенерировался, промпт пересобирался; панель один раз дёргала `force:false` при открытии карточки. ⚠️ **Заменено в Волне 13** на `refreshDossierSnapshot` (без LLM) и удалено с клиента |
| **Канон кадрирования и грида** 🆕 | `ai/build-portrait-prompt.ts` | 6:5, **1536×1280**, спрайт **96×80 ×16** nearest (вместо ×21/2048), экстремальный крупняк: голова cols 24–72, глаза row ~36, подбородок row ~60, плечи с row 64 на **ВСЮ** ширину 0–95 до row 79, фон только в двух верхних углах; `PORTRAIT_PROMPT_MAX_CHARS` 1200 → **3200**. ⚠️ В Волне 14 заменено на 4:3 1024×768 и блочный формат |
| **Палитра — детерминированный hex-движок** 🆕 | `ai/build-portrait-prompt.ts` | Записи `#RRGGBB name` + `COLOR_NAMES` для доборa из skin/clothing/hair, дедуп по каналовой дистанции (<14), обязательный near-black, потолок 6; **отталкивание от ключа**: тон ближе 46 единиц к `#80A080` затемняется ×0.78 — кейинг не выедает кожу/одежду зеленокожих. В Волне 13 из пула убрана палитра канона расы; в Волне 14 потолок поднят до 6–8, имена тонов берутся из таблицы, а не из обрывков фраз |
| **Стиль-бакет задаёт свет и тональный бюджет** 🆕 | `ai/build-portrait-prompt.ts` | Бакет определяет не только строку стиля, но и LIGHT/SHADING/чернильный тон: grimdark — chiaroscuro 24–32 тона / 6–8 на материал; comedic — мягкий свет 14–20 / 3–5; sci-fi — cyan rim; noir — low key; cozy — тёплый bounce; epic — золотой rim. ⚠️ В Волне 14 свет **фиксированный плоский фронтальный**, стиль-бакеты влияют только на палитру-флавор (mood всегда из выражения, не из света) |

### 🆕 Волна 11: Краткое досье внешности + стиль промпта из истории + шалфейный ключ напрямую

| Что | Где | Зачем |
|-----|-----|-------|
| **КРАТКОЕ досье (без абзацев)** 🆕 | `server/ai/gen-appearance-dossier.ts`, `server/ai/types/appearance-dossier.ts` | summary — ОДНО предложение ≤18 слов; остальные 10 полей — однострочные заметки ≤12 слов (цвета/формы/материалы); `palette` — 3–5 цветов; `vibe` — 2–5 слов. Словесные бюджеты в `.describe` схемы + детерминированный кламп `compactDossierFields` (резка по границам клауз, снятие висящих предлогов) — защита от разговорчивой модели. Старые длинные досье укорачиваются по **Regenerate** (на чтении кэнон не режется) |
| **Стиль промпта ИЗ ИСТОРИИ** 🆕 | `server/ai/build-portrait-prompt.ts`, `server/routes/appearance-dossier.ts`, `server/routes/portrait-manager-generate.ts` | Захардкоженный жанровый якорь убран: арт-направление выводится из `game.tone` (приоритет), при отсутствии сигналов — из `worldName`+`worldDescription`; бакеты `comedic → grimdark → sci-fi → noir → cozy → epic` + дефолт «16-bit fantasy». Технический канон (спрайт 96×80, nearest×21 на 2048, плоские блоки, 6:5, bust-ландмарки) неизменен. `worldDescription` протянут во все точки сборки (`normalizeAppearanceDossier` / `normalizeGameDossiers`). ⚠️ В Волне 14 стиль-бакеты влияют только на палитру-флавор, свет фиксированный плоский |
| **Фон-ключ = шалфей #80A080 напрямую** 🆕 | `server/ai/build-portrait-prompt.ts` (`GENERATION_KEY_HEX`, `TAIL_SPEC`), `CharacterDetailModal.tsx` | Маджента #FF00FF убрана: промпт запрашивает ровный шалфейный фон — точный COLORKEY движка. Защита зеленокожих заложена в промпт: зелёные тона персонажа темнее/насыщеннее фона + замкнутый тёмный контур. Серверный кейинг сеется от доминирующего цвета кромки и всегда пишет точный #80A080 → `optimize-portrait-png.ts` не менялся |
| **Следствие: смена канона промпта** 🆕 | `server/data/generated-portraits/` | promptHash изменился → старые кэш-превью штатно помечаются `stale` (янтарная подсказка «Generate portrait» в карточке); поля досье при этом не трогались — LLM-перегенерация не нужна, промпт пересобирается сам при чтении |

### 🆕 Волна 10: originals только для статиков + atlas guard + разовая зачистка + чистый deno check

| Что | Где | Зачем |
|-----|-----|-------|
| **`originals/` хранит только статики** 🆕 | `server/portrait-processing/optimize-portrait-png.ts`, `server/routes/portrait-manager.ts` | Атлас 128×112 проходит lossless as-is: библиотечный файл сам является нетронутыми пикселями, отдельный backup избыточен. Полный оригинал нужен только статику (≠128×112), который запекается в 96×80 |
| **Центральный guard `saveOriginalPortrait`** 🆕 | `optimize-portrait-png.ts` | Если IHDR = 128×112 → original не пишется, а существующий legacy-original снимается. Чинит сразу все пути: add / update / CLI / legacy replace-bg |
| **`removeOriginalPortrait` + delete cleanup** 🆕 | `optimize-portrait-png.ts`, `routes/portrait-manager.ts` | Delete удаляет и original статика, чтобы не копились сироты; update без новой картинки для атласа не читает legacy-original и не воскрешает старый арт |
| **CLI atlas-aware** 🆕 | `optimize-portrait-png.ts` | Для атласа `source = current`, legacy-original снимается; для статика re-bake из originals. CLI больше не создаёт оригиналы атласов при прогоне всей библиотеки |
| **`optimizeNote` больше не обещает original для атласа** 🆕 | `optimize-portrait-png.ts` | Ветка lossless as-is сообщает: atlas pixels untouched, library file itself is the original, no separate backup is kept |
| **Разовая зачистка legacy atlas originals** 🆕 | PowerShell-скрипт (удаление только при orig=128×112 и lib=128×112 + IEND) | Удалено 306 избыточных оригиналов атласов; осталось 5 оригиналов статиков (2048×2048). Библиотека не тронута: 313 PNG / 308 атласов / 0 атласов с original |
| **TS 5.7+ BodyInit fix** 🆕 | `optimize-portrait-png.ts` (`zlibDeflate`), `library-portrait-image.ts` | `new Response(new Uint8Array(bytes))` — копия с собственным `ArrayBuffer` даёт `Uint8Array<ArrayBuffer>`, совместимый с `BodyInit`; рантайм-поведение идентично |
| **setTimeout type fix** 🆕 | `portrait-library-store.ts` | `exportTimer: ReturnType<typeof setTimeout>` вместо `number` — работает и с DOM-типом, и с NodeJS.Timeout из node-совместимости |
| **Проверка** 🆕 | `deno check` + guard-маркеры + инвентарь originals | 9/9 guard-маркеров PASS; originals = 5 statics / 0 atlases; `deno check` exit 0 |

### 🆕 Волна 9: Генерация портретов через прокси + детерминированный промпт + color-key safety + UX менеджера

| Что | Где | Зачем |
|-----|-----|-------|
| **Детерминированный portraitPrompt (без LLM)** 🆕 | `server/ai/build-portrait-prompt.ts`, `ai/types/appearance-dossier.ts`, `ai/gen-appearance-dossier.ts` | Промпт = якорь стиля «GBA-style Fire Emblem painterly pixel-art» + `Art direction` из `game.tone` (стиль зависит от истории, без захардкоженного жанра) + выжимка полей досье + форматный хвост (плоский фон, запрет цвета внутри персонажа, «будут ужимать»); LLM больше не пишет промпт; спека атласа 128×112 удалена (портреты статичные). ⚠️ В Волне 11 якорь заменён на стиль из истории (бакеты), фон — шалфей #80A080 напрямую. ⚠️ В Волне 14 формат заменён на блочный v20.3 |
| **Авто-обновление промптов при чтении** 🆕 | `server/db/games.ts`, `routes/appearance-dossier.ts` | `normalizeGameDossiers` в `getGameByNid`/`getAllGames` + нормализация в `/appearance-dossier`: старые атлас-промпты заменяются на лету, без Regenerate; при ближайшей записи persist'ятся |
| **Кнопка Generate portrait** 🆕 | `routes/portrait-manager-generate.ts`, `routes/index.ts`, `CharacterDetailModal.tsx` | `POST /portrait-manager/generate {gameNid,unitNid}` строит промпт сервером → прокси :5000 `/v1/images/generations` (Qwen в браузере) → PNG; job-кэш (memory + `data/generated-portraits/`) + дедуп; `GET /generate-result` восстанавливает превью/спиннер после закрытия карточки; превью + **Save & assign** (add + assign + живое обновление) |
| **Прокси: генерация изображений** 🆕 | `mantella_deepseek/src/image_gen.py`, `main.py`, `gui.py` | `/v1/images/generations` шлёт промпт в Qwen-чат, ждёт картинку в последнем ответе ассистента, вырезает `x-oss-process` и скачивает оригинал; `_safe_eval` переживает navigation Qwen; кнопка **🎨 ТЕСТ IMG** + topmost-превью с простым тест-промптом |
| **Color-key safety (фикс дыр в теле)** 🆕 | `portrait-processing/optimize-portrait-png.ts`, `lt-maker-fork/app/data/resources/portraits.py` | Сервер: двухуровневый кейинг (узкая затравка от кромки + плавный рост + барьер по яркости), движок: `BG_TOL=14`, `HALO_TOL=26`, `HALO_PASSES=1` + protect-проход; лечит выеденные куски кожи/одежды у зеленокожих рас |
| **UX менеджера портретов** 🆕 | `portrait-card.tsx`, `portrait-manager.tsx`, `portrait-dossier.tsx` | Карандаш Edit по ховеру слева от корзины (сразу режим Edit); **Save changes / Rename & save возвращают к сетке**; футер кнопок **прилипнут** снизу (DialogContent flex-колонка, скролл отдельно) |

### 🆕 Волна 8: Статичные портреты + lossless-вес + rename + repair

| Что | Где | Зачем |
|-----|-----|-------|
| **Правило «≠128×112 → статик»** 🆕 | `portrait-metadata.ts` (`staticPortrait?`), `routes/portrait-manager.ts`, `get-portrait.ts`, `library-portrait-image.ts` | Любой не-атлас используется как есть: без кропа, без blink/talk, offsets `[0,0]`; флаг выводится сервером из IHDR |
| **Lossless-оптимизация веса** 🆕 | `portrait-processing/optimize-portrait-png.ts` | Снимает вес БЕЗ ресайза: indexed palette/RGB/gray + adaptive filters + zlib + strip metadata; фон → точный #80A080 flood-fill от краёв; оригинал → `originals/`; CLI восстанавливает полное разрешение |
| **Passthrough-загрузка** 🆕 | `client/.../optimize-portrait-png.ts` | Canvas и ресайз удалены: IHDR-размеры, лимит 24 МБ, исходные байты |
| **Синтез атласа в движке** 🆕 | `lt-maker-fork/app/data/resources/portraits.py` | Сеттер `PortraitPrefab.image` = единственная точка нормализации: ink-bbox → smoothscale вниз → flood-key → mini через alpha+жёсткий порог (без дрейфа ±1, ломавшего colorkey) → blink/mouth-патчи копиями мест назначения; fallback при любых ошибках |
| **Hardening `icons.py`** 🆕 | `lt-maker-fork/app/engine/icons.py` | Пустой каталог портретов больше не равен «все на иконках класса»: prefab восстанавливается из PNG (путь выводится из соседнего каталога); пустой чиби-слот заменяется кропом головы (nearest → точный colorkey) |
| **Static в редакторе** 🆕 | `portrait_editor/portrait_model.py`, `portrait_properties.py`, `unit_editor/unit_model.py` | Импорт любого размера, превью/чиби как в игре, offsets и анимации отключены для статика |
| **Rename** 🆕 | `portrait-processing/rename-portrait.ts`, `routes/portrait-manager.ts` (`rename:true`), клиент (досье/менеджер) | Имя больше не фиксировано: перенос сквозь библиотеку, векторы (reuse embedding), checkpoint и все *.ltproj (units/portraits/events); JSON-таб применяет имя как есть |
| **Repair CLI** 🆕 | `portrait-processing/repair-portrait-refs.ts` | Лечит рассогласования PNG↔manifest↔units (в т.ч. битые/0-байтовые PNG и шаблон default.ltproj); регистрация PNG-сирот |
| **Локальный current в пикере** 🆕 | `portrait-manager.tsx` | `selection.currentPortraitNid` — снапшот; менеджер ведёт свой current (оптимистично после assign), кнопка/чипы/кольцо обновляются сразу |

### 🆕 Волна 7: Project-scoped портреты + полный JSON-шаблон

| Что | Где | Зачем |
|-----|-----|-------|
| **`?project=` в URL портрета** 🆕 | `CharactersPanel.tsx` (`createGetPortraitUrl`), `unit-display.ts` (`unitPortraitUrl`) | Клиент шлёт `project=<game.directory>` — сервер резолвит units.json и ищет PNG сначала в этом проекте. Чужая старая копия того же имени больше не перекрывает свежую (фикс «залипшего» портрета Shnyr) |
| **Project-scoped резолв + поиск** 🆕 | `server/routes/get-portrait.ts` | Резолв `unitNid` и поиск PNG привязаны к `?project=`: свой проект → библиотека → другие проекты (крайний фоллбэк). Раньше скан всех проектов брал первое совпадение |
| **ETag с хэшем пути** 🆕 | `get-portrait.ts` (`servePng` + `pathTag`) | ETag = `"<mtime>-<size>-<pathHash>"` — разные копии одного имени не дают одинаковый ETag / ложный 304 |
| **Полный JSON-шаблон в досье** 🆕 | `portrait-manager/helpers.ts` (`formToFullMeta`), `portrait-dossier.tsx` | JSON-таб при добавлении/правке показывает ВСЕ поля (включая опциональные species/skinColor/headgear/facialHair/accessories/distinctiveFeatures пустыми строками), а не только базовые. Submit по-прежнему использует `formToMeta` (опускает пустые опциональные) |

### 🆕 Волна 6: Портретный промпт + runtime-overlay + цветной фон

| Что | Где | Зачем |
|-----|-----|-------|
| **`PORTRAIT_ATLAS_LAYOUT_SPEC`** 🆕 | `server/ai/gen-appearance-dossier.ts` | Каноническая спека атласа 128×112 (регионы 1–7, точные offset'ы, правила выравнивания 1:1) — дописывалась сервером к `portraitPrompt` после LLM-ответа. ⚠️ **УДАЛЕНА в Волне 9** — портреты стали статичными, промпт собирается детерминированно |
| **Фон RGB(128,160,128) / #80A080** 🆕 | `gen-appearance-dossier.ts` → 🆕 `build-portrait-prompt.ts` | Единственный плоский шалфейный фон — это `COLORKEY` движка (`lt-maker-fork/app/constants.py`), он становится прозрачным в игре. Сервер нормализует фон библиотеки к нему в `replace-background-color-in-portraits.ts` |
| **Color-key safety** 🆕 | `gen-appearance-dossier.ts` → 🆕 `build-portrait-prompt.ts` + `optimize-portrait-png.ts` | Фон не внутри персонажа; 🆕 в Волне 9 добавлен protect-сдвиг пикселей персонажа от KEY (раньше широкие допуски flood выедали куски) |
| **`portraitPrompt` в спойлере** 🆕 | `CharacterDetailModal.tsx` | Промпт свёрнут по умолчанию (`<details>`), кнопка **Copy prompt** копирует EN-канон, не раскрывая спойлер |
| **`portrait-library-store.ts` (runtime-overlay)** 🆕 | `server/portrait-processing/` | Runtime-оверлей `data/portrait-library.json` (`upserts`/`deleted`) + `applyPortraitLibraryOverlay` — правки из менеджера не трогают `all-portrait-options.ts` (который в графе модулей и рестартил `--watch`) |
| **Автоэкспорт TS** 🆕 | `portrait-library-store.ts` | После каждой мутации (add/update/delete) — `scheduleAutoExport` (дебаунс ~800 мс) → `exportPortraitLibraryToTsSource` → запись `all-portrait-options.ts`. Безопасно благодаря `--watch-exclude=portrait-processing/all-portrait-options.ts` в `deno.json`. Серия мутаций коалесится в одну запись |
| **`--watch-exclude` в `deno.json`** 🆕 | `server/deno.json` | `deno task server` = `deno run --allow-all --watch --watch-exclude=portrait-processing/all-portrait-options.ts server.ts` — запись TS больше не рестартит сервер |
| **`sync-portrait-to-projects.ts`** 🆕 | `server/portrait-processing/` | Раскатка PNG+offsets в `*.ltproj` (pushToProjects из add/update; task `portraits:sync-projects` для массового sync) — после add/update портрет сразу доступен в игре без re-assign |
| **Автодетект рот (96,64)** 🆕 | `auto-frame-portrait.ts` | Канонический источник рта — `(96,64)`, а не `(96,80)` (последний в каноне — unused-блок). Fallback на (96,80) только если (96,64) пустой/однородный (`isFlatPatch`) |
| **AtlasMap регионы 1–7** 🆕 | `atlas-map.tsx` | Схема 128×112 (×1.5) рисует все 7 регионов с нумерацией и названиями; в edit/new — сырой атлас целиком (не кроп); разделители кадров в рядах 6/7; unused-блок (96,80) пунктиром |
| **`merge-docs.py` без автооткрытия** 🆕 | `docs/merge-docs.py` | Убран `os.startfile` / `subprocess` автооткрытие; `--no-open` — no-op для совместимости |

### 🆕 Волна 5: Надёжность structured-output + раса из self-описания

| Что | Где | Зачем |
|-----|-----|-------|
| **null-salvage (`parseWithNullSalvage` / `stripNullFieldsDeep`)** 🆕 | `ai/lib/generate-structured-data.ts` | LLM пишет `null` в опциональных полях (`conceptBeats.note`) — строгий parse падал ×3 («Failed to draft the concept»); null-ключи вырезаются, parse повторяется той же схемой; массивы и обязательные nullable-поля защищены |
| **Коррекционные ретраи (`validationHint`)** 🆕 | `ai/lib/generate-structured-data.ts` | Ретрай несёт текст ошибки Zod/JSON вместо слепого повтора — 3 одинаковых запроса одного типа в прокси исчезают |
| **In-flight dedup (`inFlightCalls`)** 🆕 | `ai/lib/generate-structured-data.ts` | Идентичный параллельный вызов присоединяется к летящему промису — 1 HTTP-запрос на тип; запись живёт до settle |
| **RESPONSE FORMAT правила 4–5** 🆕 | `ai/lib/generate-structured-data.ts` | Опциональные поля — опускать, не занулять; обязательные массивы — всегда `[]` |
| **`.default([])` для recruitableUnits / recruitableUnitRegions** 🆕 | `ai/level/unit-placement/gen-boss-and-player-and-recruitable-unit-coords.ts` | Нет рекрутов = пустой список = провал парсинга (`expected array, received undefined` ×3); + фоллбэк региона (`index % 0` → undefined), skip неизвестных nid вместо throw, дедуп nid, guard'ы тайлов |
| **inferRace: поля по отдельности + контекст-фильтр** 🆕 | `client/src/lib/unit-display.ts` | Человек-имперец больше не «Ork (Goff)»: вражеские упоминания («contemptuous of orks», «fought the Goff clan») не считаются расой персонажа; physicalDescription приоритетнее backstory/personality |

### Волна 4: Живое обновление портретов без перезагрузки

| Что | Где | Зачем |
|-----|-----|-------|
| **`portrait-live-refresh.ts`** | `client/src/lib/` | BroadcastChannel + CustomEvent + MutationObserver + DOM-bump: подставляет новый `?v=` всем `<img src*="/portraits/">` без перезагрузки страницы |
| **`notifyPortraitsChanged` в `api-call.ts`** | `client/src/lib/api-call.ts` | После успешных мутаций `/portrait-manager/{add,update,delete,assign}` публикует событие — все открытые вкладки и модалки обновляются автоматически |
| **`/portrait-library-version`** | `server/routes/` | Эндпоинт версии библиотеки: максимальный mtime PNG в библиотеке и копиях `*.ltproj`. Клиентский polling раз в 5 с для живого обновления из других процессов |
| **`CharactersPanel` без перезагрузки** | `CharactersPanel.tsx` | После Save в менеджере карточки портретов на странице игры обновляют арт мгновенно; fallback-иконки `<User/>` для удалённых портретов тоже появляются без F5 |
| **`portrait-image.tsx` прозрачно обновляется** | `portrait-image.tsx` | DOM-bump живёт параллельно React-рендерам; собственный bump компонента никогда не откатывается назад |

### Волна 3A: Campaign blueprint + castOverrides

| Что | Где | Зачем |
|-----|-----|-------|
| **`CastOverrideSchema` + `campaignStageIndexes`** | `ai/types/chapter-idea.ts` | Явные поля для исправления ролей и трекинга этапов |
| **`narrativeOverview` → campaign blueprint** | `ai/gen-chapter-idea.ts` | Концепт передаётся как постоянный blueprint; `splitCampaignStages` режет его по "Уровень N" |
| **`castOverrides` + `campaignStageIndexes` в схемах** | `ai/gen-chapter-idea.ts` | Блок CAST ALLEGIANCE + STAGE SLICING в промпте |
| **`reconcileRoster` в gen-chapter** | `ai/gen-chapter/gen-chapter.ts` | Детерминированно снимает 'boss' с ростерных персонажей, применяет overrides |
| **HOSTILE_PROFILE-проверка** | `validate-cast-allegiance.ts` | Пропускает override для персонажей, чей профиль уже описывает вражду (rival/bully/bandit/...) |

### Волна 3B: Строгие правила начального ростера

| Что | Где | Зачем |
|-----|-----|-------|
| **Строгое описание `characterIdeas`** | `ai/types/initial-game-idea.ts` | Zod describe явно запрещает 'boss' и требует 'ally' |
| **CAST CONTRACT + STAGE PLAN в промпте** | `ai/gen-initial-game-idea.ts` | 7 правил каста + стейдж-план нумерованных концептов |
| **Валидатор + ретраи в genInitialGameIdea** | `ai/gen-initial-game-idea.ts` | `validateInitialCast` запускается до 3 раз; fix-нота передаётся модели |
| **Нормализация: дедуп + снятие 'boss'** | `ai/gen-initial-game-idea.ts` | После всех ретраев детерминированно убирает дубли и 'boss' с ростера |
| **STILL no 'ally' — громкий warn** | `ai/gen-initial-game-idea.ts` | Если 'ally' так и нет после ретраев, логируется явно |

### Волна 1: Чек-лист концепта и валидаторы

| Что | Где | Зачем |
|-----|-----|-------|
| **conceptBeats + battleBeats + initiationTrial + loadoutPolicy + economyPolicy + victoryCondition + surviveTurns** | `ai/types/chapter-idea.ts` | Структурированные поля вместо прозы, чтобы драфт можно было проверить алгоритмически |
| **`validate-concept-coverage.ts`** | `ai/validators/` | Чек-лист концепта: ≤25% dropped, причины валидны, все персонажи упомянуты, политики соответствуют концепту |
| **`validate-boss-allegiance.ts`** | `ai/validators/` | Босс — враг из enemyFaction; союзники-наставники уходят в initiationTrial |
| **`validate-cast-allegiance.ts`** | `ai/validators/` | Протагонист='ally', roster без 'boss', каждый 'enemy non-boss' обоснован, HOSTILE_PROFILE-проверка |
| **`validate-initial-cast.ts`** | `ai/validators/` | Ростер: есть 'ally', нет 'boss', каждый enemy обоснован, stage plan при наличии этапов |
| **Ретраи до MAX_DRAFT_ATTEMPTS=3** | `gen-chapter-idea.ts`, `gen-initial-game-idea.ts` | Валидаторы запускаются в цикле, ошибка передаётся модели как fix-нота |

### Волна 2A: Устранение двойного драфта + биты боя

| Что | Где | Зачем |
|-----|-----|-------|
| **`approved-draft-store.ts`** | `ai/lib/` | Хранилище полной ChapterIdea + концепта кампании. TTL 24ч. Ключ: `(project, chapter)` |
| **`assemble-battle-beat-events.ts`** | `ai/events/` | Компилятор battleBeats → события движка. `itemAction` через `processEventItems` с convoy-пробой |
| **`formatDraftText` с новыми секциями** | `routes/draft-chapter-idea.ts` | Рендер: Campaign Stage / In-Battle Moments / Initiation Trial / Cast Role Corrections / Chapter Rules / Concept Coverage |
| **`resolveApprovedIdea` в gen-chapter.ts** | `ai/gen-chapter/gen-chapter.ts` | Второй genChapterIdea НЕ вызывается — берётся сохранённая структура |

### Волна 2B: Победа по концепту + целостность уровня

| Что | Где | Зачем |
|-----|-----|-------|
| **`assemble-level.ts` читает `victoryCondition`** | `ai/level/assemble-level.ts` | Objective.win: defeat_boss/rout/survive/protect. Строки из ENGINE_UI_STRINGS |
| **`build-events.ts` под условия победы** | `ai/gen-chapter/build-events.ts` | `Defeat Boss` / `Defeat All Enemies` / `Survive Turns` / `Party dies` |
| **`protect_unit` учитывает имя защищённого** | `ai/gen-chapter/build-events.ts` | Условие проигрыша: `game.check_dead(protectedNid)` |
| **Безоружный старт по `loadoutPolicy`** | `ai/gen-chapter/build-events.ts` | `give_item` с базовым оружием по weapon ranks (страховка) |
| **Экономика под `economyPolicy`** | `ai/gen-chapter/build-events.ts` | convoy/market/money только если политика разрешает; teeth/none → без золота |
| **`append-party.ts`** | `game-engine-io/write-chapter/` | Создаёт запись в parties.json для `level.party` |
| **`write-chapter.ts` + `assertLevelIntegrity`** | `game-engine-io/write-chapter/write-chapter.ts` | После всех операций сверяет party/roam_unit/objective.win в levels.json с каноном главы и перезаписывает при расхождении |

### Волна 2C: Дедупы и чистка

| Что | Где | Зачем |
|-----|-----|-------|
| **`get-level-units.ts` дедуп по nid** | `ai/level/get-level-units.ts` | Один персонаж = один юнит на карте; `placedNids` Set |
| **`create-unit-datas.ts` дедуп + loadoutPolicy** | `ai/create-unit-data/create-unit-datas.ts` | Принимает `loadoutPolicy`; weaponlessStart исключает оружие из starting_items |
| **`mergeCharacters` по nid** | `create-next-chapter.ts` | Ростер сливается, а не конкатенируется. Дубли с одинаковыми firstName обновляются |
| **Чистка orphan-персонажей при регенерации** | `routes/regenerate-current-chapter.ts` | Удаляет из characters/usedPortraits/deadCharacters только тех, кого нет в оставшихся главах |

### Предыдущие волны (до работы над верностью)

| Что | Где | Зачем |
|-----|-----|-------|
| **Карточка персонажа = только сгенерированная информация** | `CharacterDetailModal.tsx`, `unit-display.ts` | Убраны секция Appearance, Skin, портретный футер |
| **Перевод лора персонажей** | `translate-character-lore.ts`, `character.ts`, `create-next-chapter.ts` | `characterIdea_translated` + маркер языка, 13 полей |
| **Нативный OS-пикер PNG** | `native-portrait-picker.ts`, `portrait-file-picker.ts` | Тёплый PowerShell + WinForms; TopMost-owner НА ЭКРАНЕ; busy-guard, watchdog, abort-reset |
| **POST /portrait-manager/update + /assign** | `server/routes/portrait-manager.ts` | Редактирование без delete+re-add; assign в units.json + portraits.json + БД |
| **GET /game-roster** | `server/routes/get-game-roster.ts` | Живые units.json + classes.json + индекс портретов |
| **Pixelify Sans — текущий кириллический шрифт** | `resources/fonts/CyrillicFont.ttf`, `bmpfont.py` | `CYR_SIZE_DELTA=-2`, `CYR_CAP_HEIGHT=7` — чистый кегль |
| **Flow-автопагинация всех диалогов** | `dialog_box.py` | `\|` → пробелы, пагинация каждые N строк, wait только при полном боксе |
| **Контент-aware перевод событий** | `translate-locale.ts`, `append-events.ts` | Канон и перевод определяются по содержимому (кириллица/латиница) |
| **Granular per-call LLM кэш** | `llm-call-cache.ts`, `generate-structured-data.ts` | Атомарная запись (`tmp` + `rename`), auto-pruning >7 дней |
| **`Promise.allSettled` в gen-chapter** | `gen-chapter.ts` | Падение одной ветки не прерывает соседние |
| **Вариант B: двухфазное создание игры** | `create-game.ts`, `create-next-chapter.ts`, `useGameDetail.ts` | Игра создаётся БЕЗ пролога; пролог — отдельный клик |
| **`narrativeOverview`** | `Game`, `create-game.ts`, `create-story.tsx`, `GameDetailPage.tsx` | Полный концепт в БД как источник правды |
| **`originalTitle` для slug** | `create-game.ts`, `initialize-project.ts` | NID/путь из английского названия |
| **Pending-кэш главы** | `server/data/pending-chapters/` | Падение после genChapter не теряет главу |