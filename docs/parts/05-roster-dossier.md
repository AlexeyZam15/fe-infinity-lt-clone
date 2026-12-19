### C:\fe-infinity-lt-clone\fe-infinity-lt\docs\parts\05-roster-dossier.md

## 🪖 Ростер всех юнитов: Generic Forces, Other Units и гидратация

Страница игры показывает **всех используемых юнитов**: именованные герои + дженерики + именованные юниты
уровней без профиля.

### Источники данных

| Источник | Что содержит | Особенность |
|----------|--------------|-------------|
| БД `chapters[].level.units` | ВСЕ юниты главы | Дженерики: `generic:true`, `klass`, `faction`, `level`, `team`, `starting_items`, `ai`. Именованные: только nid/team/позиция |
| БД `game.characters[]` | Профили: characterIdea + unitData + portraitMetadata + переводы + appearanceDossier | ⚠️ Снапшот на момент генерации, может расходиться с units.json |
| БД `chapters[].enemyFaction` | nid / name / desc / icon_nid | Подпись фракции у дженериков и в карточке персонажа |
| `GET /game-roster?directory=X.ltproj` | Живые units.json + classes.json + метаданные портретов | Источник правды для portrait_nid/klass/статов |
| `data/race-dossiers/<gameNid>.json` | Общий канон анатомии расы + штамп вселенной/ревизии | Один канон на (игра, раса, вселенная, ревизия); не в графе модулей |

**Гидратация** обновляет `unitData` и `portraitMetadata` из живого `units.json`, но карточка показывает
**только сгенерированную информацию** (`characterIdea` + `unitData`). `portraitMetadata` используется
функционально: резолв изображения и подсветка CURRENT в пикере.

### Агрегация в `CharactersPanel.tsx`

- **`genericGroups`**: только `generic && klass && !isObstacleKlass(klass)`. Ключ = `klass|faction|team`;
  накапливаются `count` (×N), `levels[]` (→ Lv. X–Y), `chapters[]`, union `starting_items` и `ai`.
  Сортировка: count desc, затем klass.
- **`isObstacleKlass`**: `/^(wall|snag)\d*$/i` — технические юниты (Wall25, Snag20) в ростер не попадают.
- **`extraUnits`**: именованные юниты уровней, чей nid не входит в `game.characters`; UnitData из ростера.
- Поиск матчит также klass/faction групп и nid/klass extra-юнитов; **gender-фильтр — только для персонажей**.
- Заголовок `(N total · M troops · Lord · K fallen)`; пустое состояние — только если нет ничего из трёх.
- После замены портрета: `rosterVersion + 1` (перезапрос ростера) + `sessionVersion = Date.now()` (cache-bust).
- 🆕 **Спойлеры**: вся панель сворачивается кликом по заголовку (счётчики видны и в свёрнутом виде);
  каждая роль-группа (`RoleSection`) — отдельный спойлер с числом карточек в шапке, раскрыта по умолчанию.

### Ролл внешности из панели

`appearanceByNid` — записи `{ dossier, translated }` поверх БД-снапшота (видового канона в состоянии нет —
анатомия приходит прямо в поле `raceTraits`). `handleGenerateAppearance(unitNid, force?)` и
`handleRepickExpression(unitNid)` шлют `POST /appearance-dossier` и обновляют этот map; второй возвращает
`expressionReason` для карточки.
**Ленивая дозаливка при открытии карточки удалена**: раса выводится детерминированно на сервере, анатомия
выравнивается в `refreshDossierSnapshot`, промпт пересобирается в `normalizeGameDossiers` при чтении БД.
Открытие карточки не шлёт ни одного запроса на досье.

### `UnitDetailModal.tsx` (дженерик / extra-юнит)

Шапка — class icon 80×72 или портрет юнита, ×N, TEAM, Lv. X–Y; overview — число одинаковых юнитов, чипы глав,
фракция (name + desc из `chapter.enemyFaction`); описание — `unitData.desc` || `classInfo.desc`; класс — name,
tier, movement group, promotes to, learned skills.
**Статы:** именованный — реальные bases+growths; дженерик — классовые bases/growths с пометкой auto-level.
**Оружие:** `unitData.wexp_gain ?? classInfo.wexp_gain`. **Предметы:** union группы (droppable помечаются).
**AI:** уникальные ai группы. Футер — class nid / unit nid.
🆕 Каждая секция модалки — спойлер (клик по шапке), раскрыта по умолчанию.

### Раса: `inferRace` (`unit-display.ts`)

Только из **текстов лора**; `portraitMetadata.species` не используется (арт может не совпадать с лором).

1. **Поля сканируются ПО ОТДЕЛЬНОСТИ** в порядке само-описания:
   `physicalDescription → inGameDescription → unitData.desc → backstory → personality → fullName`.
   Первое поле с уверенным self-совпадением побеждает.
2. **Контекст-фильтр** внутри поля (`raceFromField`) — совпадение не засчитывается, если это упоминание чужой расы:

- `HOSTILE_BEFORE` — маркер в окне ≤60 символов и в той же клаузе (≤36 символов до слова):
  `against / versus / vs / anti / hates / hatred / contemptuous / despises / curses / cursing / purging /
  purification / burning / killing / slaying / slaughtering / hunting / fighting / fought / battling /
  war with|on|against / crusade against / cleansing / extermination / veteran of the / scarred from|by`;
- `ADJACENT_OTHER_BEFORE` — `by / from / among (+the)` вплотную (≤10 символов);
- `OTHER_AFTER` — сразу после слова: `clan / horde / waaagh / warband / tribe / army / forces / invasion /
onslaught / assault / raids / attacks / purges`.
- Границы предложений `[^.!?;]` не дают маркеру из соседней клаузы отбросить self-описание.
  «contemptuous of orks», «fought the Goff clan», «scarred by ork blades» — отбрасываются;
  «A human soldier», «An ork nob» — проходят.

3. **Порядок внутри поля** — от специфичного к общему, перебираются **все** совпадения
   (`RACE_PATTERNS_GLOBAL`): `hobgoblin → goblin → snotling → grot → squig → warboss/nob/mek/goff (Ork-подвиды) →
ork → orc → ogryn → ogre → troll → dwarf → elf → gnome → halfling → kobold → lizardman → dragonborn →
demon → tiefling → vampire → werewolf → beastkin → android → cyborg → automaton → robot → human`.
4. Ничего не найдено → строка Race скрывается (лучше скрыть, чем соврать).
   **Серверное зеркало** — `server/ai/infer-race.ts` (`inferRaceFromLore` / `inferRaceForCharacter`): те же правила
   плюс очередь полей `dossier.summary / raceTraits / skin`. Без LLM.
   **Раса — sticky-канон персонажа**: приоритет `лор → раса прошлого снапшота (knownRace) → LLM один раз`.
   Реролл внешности расу не меняет. Подвиды (`Ork (Nob)`, `Ork (Warboss)`) сохраняются в `race` как есть,
   но `raceKeyOf()` сводит их к ключу `ork`; `Gretchin`/`Gretchen` → `grot`, `Ork Boy`/`Ork Nob` → `ork`.
   В карточке Race = `appearanceDossier.race`, `inferRace` — fallback; `species` сохраняемого портрета тоже из досье.

### Ранги оружия (`getUsableWeaponRanks`)

`wexp_gain[weapon] = [Usable, Starting Exp, Max Exp]`, Max всегда 251. Пороги Lex Talionis / FE8:
| Ранг | E | D | C | B | A | S |
|------|---|---|---|---|---|---|
| Exp ≥ | 1 | 31 | 71 | 121 | 181 | 251 |
Показываются только usable-типы (`tuple[0]` truthy и `value > 0`), сортировка по value desc, `Default` пропускается.
`[0, 0, 251]` (0 вместо false) трактуется как unusable.
---

## 🎭 AI-досье внешности: v20.3 + канон вселенной + случайный ролл

### Что канон, что ролл, что фикс

| Сущность | Поведение |
|----------|-----------|
| `characterIdea` (характер, лор, роль, класс) | **канон**, рероллом не трогается |
| `worldSummary.universe` (франшиза) | **канон игры**: биология видов, фракции, ранги, валюта, материалы |
| Явные указания внешности в лоре | **жёсткие ограничения** ролла (`collectAppearanceConstraints`) |
| Лицо, волосы, тон кожи, телосложение, одежда, метки, палитра | 🎲 **случайный ролл каждый раз** (в пределах биологии вида и канона вселенной) |
| `race` | **sticky**: лор → прошлый снапшот → LLM один раз |
| `raceTraits` | **общая для всей расы**: дословная копия канона (игра, раса, вселенная, ревизия), франшизная |
| `expression` | имя блока библиотеки + видовой read; **ключ выбирает LLM под характер**, ролл — только fallback |
| `eyes` | **только посадка** (setting); цвет/форма/эмоция залочены фикс-блоком EYES |
| `accessories` | **только headwear**; предметов в кадре нет |
| `hair` | 🆕 формат RANDOM ROLL «цвет, стрижка» — Save & assign сплитит на `hairColor` + `hairstyle` |
| `summary` | прогоняется `sanitizeDossierSummary` |
| Запись `appearanceDossier` | **снапшот последнего ролла**, а не канон (для отображения и стабильного `promptHash`) |
| Смена языка UI | только перевод снапшота, **лицо не меняется** |
| Прошлое досье при реролле | в промпт **не подаётся** (кроме имени расы) |

### Структура: 14 полей от LLM + 1 детерминированное

`summary`, `race`, `raceTraits`, `face`, `expression`, `build`, `skin`, `hair`, `eyes`, `clothing`,
`accessories`, `distinctiveFeatures`, `palette`, `vibe` + детерминированный `portraitPrompt`.

- `summary` — одно предложение ≤22 слов: раса + роль + самая заметная черта этого ролла;
- `race` — имя вида 1–4 слова; `raceTraits` — дословная копия канона расы, ≤240 симв.;
- `face` ≤26; `expression` = «ИМЯ БЛОКА — read» (≤12 слов, read видовой); `build` ≤14; `eyes` ≤12 (посадка);
- `skin` ≤30 (база + undertones + фактура; undertones вида дописываются детерминированно);
- `hair` ≤22 (🆕 «цвет, стрижка»); `clothing` ≤26; `accessories` ≤14 (только headwear, пул зависит от вселенной);
- `distinctiveFeatures` ≤26 — **только метки на ПРАВОЙ скуле/виске**, вне глаз, широкими кластерами; «none» допустимо;
- `palette` — **6–8 записей `#RRGGBB name`**, muted CRT, одна near-black, одна ivory при видимых зубах,
  один акцент; все тона отстоят от `#80A080`; `vibe` — 2–6 слов.
  **Кламп** `compactDossierFields` режет по символьным потолкам на границах клауз; `palette` — только по границам
  записей (hex не рвётся). Перевод палитры отбрасывается, если потерялись hex-коды. Старые досье на чтении не режутся.
  **Санитайзер `summary`** (без LLM, идемпотентен, при ролле и при освежении): `glowing/amber eyes` → `dark eyes`
  (замена, не вырезание); предметы вырезаются `stripPropPhrases`; размерный эпитет снимается при конфликте с
  классом размера вида; чинится пунктуация (`[,;]+\s*(?=[.!?])`, `([.!?])\s*[,;]+`).
  `promptHash` не меняется — `summary` в промпт не попадает.

### Жёсткие ограничения из лора (`collectAppearanceConstraints`)

| Источник | Правило отбора |
|----------|----------------|
| `physicalDescription` | целиком, обрезка до 700 символов |
| `inGameDescription`, `unitDesc` | только предложения с `VISUAL_MARKER` (hair/eyes/scar/tusk/skin/helmet/braids/jaw…) |
| `backstory`, `personality` | только предложения с `HARD_BODY_MARKER` — телесные факты (шрам, ожог, тату, отсутствующая конечность, борода, лысина, хромота) |

`stripPropPhrases` вырезает предметы (посохи, мешки, tally stick, flamer tanks, знамёна, оружие) из каждой фразы.
Итог — до 12 дословных строк, дедуп по lowercase. «counts teeth as currency», «short temper», «missing supplies»,
«contemptuous of orks» ограничениями **не становятся**; «one-eyed veteran», «a burn left mottling across his jaw» —
становятся. В промпте — блок `LORE APPEARANCE CONSTRAINTS (HARD — these override the roll)`, при пустоте
`none: everything is free`.
**Характер влияет на облик ровно в одном месте** — выборе EXPRESSION-блока: в промпт уходит блок
`WHO THIS CHARACTER IS (for the EXPRESSION choice ONLY)` с personality (≤600), role, backstory (≤700).

### RANDOM ROLL (`rollAppearance(race?, universeKey?)`)

```text
crypto.getRandomValues(Uint32Array(1)) → seedNum → mulberry32 → pick() по ROLL_TABLES:
hairColor · hairShape · eyeSet(Heavy|Any по family) · skinTone · skinTexture · faceShape ·
build(Small|Big|Any по family) · expression FALLBACK (взвешенный пул family) ·
wear(Industrial по вселенной) · marks · headwear · accent
→ 10 директив; seed = seedNum.toString(16).padStart(8,"0") → в промпт как ROLL SEED и в лог
```

- `temperature: 1`, `model: "strong"`, `fnName: "genAppearanceDossier"`.
- **`ROLL SEED` = nonce**: ключ per-call кэша и in-flight dedup считается от промпта → прошлый ролл
  физически не может вернуться из кэша.
- Приоритеты в промпте: `UNIVERSE CANON > LORE CONSTRAINTS > SPECIES CANON > RANDOM ROLL > фантазия модели`.
  Запрещены «дефолтный мрачный воин», автоматические шрамы и капюшоны.
- Видовые пулы: `buildSmall` (гоблиноиды — wiry/skinny, narrow shoulders), `buildBig` (орки/бисты — bull neck,
  slab shoulders), `buildAny`; `eyeSetHeavy` / `eyeSetAny`.
- Вселенские пулы: `warhammer40k` / `fallout` / `cyberpunk` / `halo` → `wearIndustrial` (scrap plate/flak/carapace,
  без gambeson/robe) и `headwearIndustrial` (dented helm, rebreather, goggles); остальным — обычные.
- Ролл сдвигает тон/насыщенность **внутри биологии вида**, а не превращает орка в человека.

### Выражение под характер

Библиотека `portrait-expression-library.ts` — **8 залоченных блоков**: `BURNING_FURY` · `DEAD_EMPTINESS` ·
`SORROWFUL_COLD_RESOLVE` · `CONTENTED_SATISFACTION` · `FEROCIOUS_BATTLE_GRIN` · `CUNNING_GREEDY_SMIRK` ·
`PROUD_CONTEMPT` · `NERVOUS_FEAR`. У блока: `short` / `shortNoTusks` (видовой read), `block`
(brows/mouth/jaw/narrative + STRICTLY FORBIDDEN), `gaze`, `mood`/`moodSource`, `showsTeeth`, `mouthOpen`, `bestFor`.

```text
Новый ролл: промпт получает EXPRESSION MENU (имя + read + Best for) + WHO THIS CHARACTER IS
→ модель пишет имя блока в поле expression
→ resolveExpressionKey(raw, race, seed, fallbackKey): имя совпало → выбор модели, иначе fallback ролла
→ expressionFieldFor(key, hasTusks) — видовой read
Точечно (pickExpression:true): pickExpressionForCharacter() — маленький LLM-вызов
(fnName pickCharacterExpression, temperature 0.4, схема { expression, reason })
→ repickExpression() меняет ТОЛЬКО expression + пересобирает промпт → expressionKey/expressionReason в ответе
```

- **Пулы раз-gated**: `expressionPoolFor(family)` = все 8 блоков для любой расы; правдоподобие зубов обеспечивает
  `renderExpressionBlock`, а не запрет эмоции. Fallback — из взвешенного `preferredExpressionPoolFor`.
- **Видовой read**: безклыкий вид читает «bared teeth past the lip», орк — «tusks past the upper lip».
- **Блок не владеет анатомией носа** — форму задают `raceTraits`/`face`.
- **Клыки не наследуются гоблиноидами**: `hasPermanentTusks` не возвращает true для goblinoid по умолчанию
  и понимает отрицания (`no tusks`, `tuskless`, `toothless`).
- **Карточка == промпт**: `refreshDossierSnapshot` нормализует `expression` тем же резолвом и видовым read.

### Общий канон расы: `RaceDossier`

```text
ai/types/race-dossier.ts    RaceDossierSchema = { race, anatomy }; RACE_CANON_REV = 2
ai/gen-race-dossier.ts      genRaceDossier (LLM, temperature 0.6, UNIVERSE CANON scope=species
+ SPECIES_CANON_HINTS + alignAnatomy) + ensureRaceDossier (идемпотентно, in-flight dedup)
ai/race-dossier-store.ts    дисковый кэш + СИНХРОННОЕ чтение, фильтр свежести canonRev + universe
data/race-dossiers/<gameNid>.json  { version, updatedAt, universe, races: { <slug>: RaceDossierEntry } }
```

- `anatomy` — одна плотная строка ≤~30 слов / **240 симв.**: череп, челюсть, надбровье, уши, нос, зубы/клыки,
  шея и плечи, typical size, шкура вида. **Запрещены** индивидуальные шрамы, причёска, цвет глаз, одежда,
  палитра, характер, имена кланов.
- Вид **франшизный**: орк 40k — грибная биология, зелёная кожистая шкура, нижние клыки; орк Fantasy и Warcraft — иные.
- `SPECIES_CANON_HINTS` — видовые подсказки поверх общей прозы франшизы (грот/снотлинг/сквиг/огрин/человек/эльдар
  в 40k; гоблин/орк Fantasy; орки Tolkien/Warcraft), иначе «orks are tusked brutes» протекала на гротов.
- `alignAnatomy` — детерминированная зачистка после LLM: у гоблиноидов вырезаются клаузы видовой массы,
  клыки → «small needle-sharp teeth, no tusks», гарантируются тонкая шея / узкие плечи / `diminutive stature`;
  орк 40k гарантированно клыкастый и грибной.
- `RaceDossierEntry = { race, key, dossier, translated?, lang?, updatedAt, universe?, canonRev? }`,
  запись атомарная (tmp+rename). `universe: undefined` = legacy → **не доверяем**.
- **Само-лечение**: `getCachedRaceEntry(gameNid, race, universe?)` отдаёт только свежую запись; устаревшую
  `ensureRaceDossier` перегенерирует сам; `getStoredRaceEntry` — сырой фоллбэк при провале LLM.
- **Гарантия одинаковости**: канон уходит в промпт с «copy VERBATIM into raceTraits», а после ответа поле
  **жёстко перезаписывается**: `compact.raceTraits = speciesTraitsFromCanon(canonEntry.dossier)`.
  Перевод `raceTraits` тоже берётся из канона (`entry.translated.anatomy`).
- Один LLM-вызов на (игра, раса, вселенная, ревизия): пять орков главы = один вызов.
- В промпт канон попадает **через поле `raceTraits`**, поэтому сборщику кэш расы не нужен → `promptHash` стабилен.

### Освежение снапшота (`refreshDossierSnapshot`) — без LLM

Вызывается в кэш-ветке `/appearance-dossier` и в `/portrait-manager/generate` **до хэширования**:

1. пустой `race` дозаливается из лора (`inferRaceForCharacter`);
2. `raceTraits` выравнивается по **свежему** канону расы (устаревший не подставляется);
3. `expression` нормализуется тем же резолвом + видовым read;
4. `summary` прогоняется санитайзером;
5. `portraitPrompt` пересобирается;
6. дозаполненные поля переводятся (1–2 строки), `raceTraits` — из перевода канона.
   Возвращает `{ dossier, changed, translatedPatch }`; `insertGame` только при `changed`.
   **Ни одно индивидуальное поле внешности не перезаписывается** — новое лицо даёт только `force`/`reroll`,
   новое выражение — `pickExpression`. Сигнатура принимает `universe?: string | null`.

### Блочный `portraitPrompt` v20.3 (`build-portrait-prompt.ts`)

**НЕ генерируется LLM.** 8 блоков через пустую строку; фикс-скелет ~3800 симв., типовой промпт ~4700:
| Блок | Что фиксирует |
|------|---------------|
| `OPENING` | 16-bit SNES-era pixel art sprite, chunky pixel grid, ordered dithering; NOT modern illustration |
| `LIGHTING` | плоский фронтальный свет, без chiaroscuro; минимальная тень под бровью/подбородком и в складках; **mood
из expression library, не из тени**; фон ровно RGB(128,160,128) / #80A080 |
| `EYES` | один сплошной тёмный круг, ~1/6 ширины лица, нейтральная форма; запрещены блики, sclera, iris/pupil, ресницы,
а также щур/узкие/миндалевидные/угольные формы; вся эмоция — только брови и рот |
| `EXPRESSION` | полный текст блока библиотеки + mouth-aware строка клыков **ПЕРЕД** `STRICTLY FORBIDDEN` |
| `Subject` | age/gender/race + JRPG-anime face (Der Langrisser / Front Mission) +
face/raceTraits/build/hair/clothing/headwear; NOT cute/chibi |
| `SKIN TONE` | skin + undertones + видовые исключения |
| `DETAILS` | метки на правой скуле/виске широкими кластерами, либо «Unmarked skin» |
| `RENDERING` | hard aliased edges, без AA и чернильных контуров, читаемость на 64×64, строго 14 цветов + фон; TIGHT
HEAD-AND-SHOULDERS, 3/4 разворот правой стороной к зрителю, взгляд влево; **NOTHING BUT THE BUST**; 4:3, 1K; без
текста/логотипа/рамки |

- `PORTRAIT_PROMPT_MAX_CHARS = 6400`; фикс-блоки (`OPENING`, `LIGHTING_HEAD/TAIL`, `EYES_HEAD/TAIL`,
  `RENDERING_HEAD/MID/VIEW/TAIL`) **никогда не режутся** — переполнение лечится усечением `DETAILS → SKIN → Subject`.
- `PALETTE_FLAVORS` (grimdark/comedic/sci-fi/noir/cozy/epic/heroic) влияет **только на добор тонов**, не на свет.
- Гигиена: `dedupeClauses` между face/raceTraits/build; видовой РАЗМЕР сохраняется, видовая МАССА снимается
  при индивидуальном build; `alignBuildToSpecies`; `alignBrow` (плоская → тяжёлая при тяжёлом надбровье);
  `garmentHint` (броня/флак важнее лямок); шумовые хвосты «visible/showing/present» снимаются.
- `GENERATION_KEY_HEX = "#80A080"`; `PORTRAIT_ART_W/H = 96/80`, `PORTRAIT_GEN_W/H = 1024/768`.
- ⚠️ Смена канона промпта (в т.ч. смена EXPRESSION-блока) меняет `promptHash` → старые кэш-превью
  в `data/generated-portraits/` штатно помечаются `stale`.
  **Авто-обновление промптов:** `normalizeGameDossiers(game)` в `getGameByNid` / `getAllGames` (чисто, синхронно,
  без чтения кэша расы); `refreshDossierSnapshot` в роутах; `/portrait-manager/generate` собирает промпт сам.

### Хранение и генерация

```typescript
appearanceDossier?: AppearanceDossier;                      // снапшот ролла (EN), 14 полей + portraitPrompt
appearanceDossier_translated?: Partial<AppearanceDossier>;  // display-only, без prompt
appearanceDossier_lang?: string;
```

`race` / `raceTraits` / `expression` опциональны (у старых досье их нет до дозаливки). Seed ролла в БД
**не пишется** — только в лог и ответ API. Общий канон расы на персонаже не хранится.
`attachAppearanceDossiers` вызывается в `create-next-chapter.ts` **ДО** `savePendingChapter`, параллельно
(`Promise.allSettled`), нефатально; персонажи с готовым снапшотом пропускаются. Каждый новый персонаж получает
свой ролл, но общую видовую анатомию (`ensureRaceDossier` дедупит) и выражение под свой характер;
`universe` пробрасывается из `worldSummary.universe`.

### Карточка персонажа

Секция **«Appearance (AI)»** — снапшот ролла под каноном v20.3. Порядок строк: Summary → Race → Species anatomy →
Face → **Expression (character-fit block)** → Build → Skin → Hair → **Eye setting (eyes locked dark)** →
Clothing/Armor → **Headwear** → Distinctive features → Palette → Vibe (перевод основным текстом, английский
под спойлером). `PaletteRow` рисует hex-свотчи из EN-канона. Промпт — под спойлером «Portrait prompt
(EN — v20.3 blocks, N chars)», кнопка **Copy prompt** копирует EN-канон не раскрывая спойлер.
🆕 Все секции карточки — спойлеры (клик по шапке), раскрыты по умолчанию; сворачивание не размонтирует
логику (поллинг генерации продолжает работать).
🆕 **Портрет слева**: отдельная всегда видимая кнопка **Assign portrait** под картинкой (вместо hover-оверлея
«Replace») открывает пикер; работает и когда портрета нет. `PortraitImage.onMissing` (ошибка загрузки или
прозрачный 1×1) включает плейсхолдер «No portrait» + янтарную подсказку; сброс по новому URL (`sessionVersion`).
Кнопки: **Generate appearance** (если досье нет) · **Generate portrait** → превью → **Save & assign** ·
**Re-pick expression** (свой спиннер, показывает `expressionReason`) · **Re-roll look** (`force:true`).
🆕 **Save & assign** сплитит `dossier.hair` через `splitHairDescription`: `hairColor` = цветовая часть,
`hairstyle` = стилевая (запятая — основной разделитель формата RANDOM ROLL; эвристика по ключевым словам стрижки).
Флаги и формы ответов — в «📡 API Endpoints»; конвейер генерации — в «🎨 Портреты: конвейеры» → «Конвейер 6».
При смене `portraitPrompt` превью сбрасывается в `stale`, поллинг корректно обрабатывает `status:"idle"`.
Миграция старых досье — см. «🚀 Запуск проекта» (канон расы лечится сам, ручного `forceRace` не требует).
---