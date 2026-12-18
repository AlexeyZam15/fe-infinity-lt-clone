## 🪖 Ростер всех юнитов: Generic Forces, Other Units и гидратация

Страница игры показывает **всех используемых юнитов**, а не только персонажей с профилями: именованные герои +
дженерики (солдаты/лучники/маги…) + именованные юниты уровней без профиля.

### Источники данных

| Источник | Что содержит | Особенность |
|----------|--------------|-------------|
| БД `game.chapters[].level.units` | ВСЕ юниты каждой главы | Дженерики: `generic: true`, `klass`, `faction`, `level`, `team`, `starting_items`, `ai`. Именованные: только `nid`/`team`/позиция (без klass/статов) |
| БД `game.characters[]` | Профили (characterIdea + unitData + portraitMetadata + 🆕 characterIdea_translated + appearanceDossier) | ⚠️ Снапшот на момент генерации — может расходиться с units.json |
| БД `chapters[].enemyFaction` | nid / name / desc / icon_nid фракции главы | Подпись фракции у дженериков + 🆕 имя/описание фракции в карточке персонажа |
| `GET /game-roster?directory=X` | Живые `units.json` + `classes.json` + метаданные фактических портретов | `units.json` — источник правды для portrait_nid/klass/статов (как для игры) |
| 🆕 `server/data/race-dossiers/<gameNid>.json` | 🆕 ОБЩАЯ анатомия вида (`RaceDossier` = `race` + `anatomy`, display-перевод) + 🆕 штамп вселенной и ревизии | Один канон на (игра, раса, 🆕 вселенная, 🆕 ревизия правил); строка `anatomy` дословно копируется в `raceTraits` каждого её персонажа; файл НЕ в графе модулей → `--watch` не рестартит сервер. 🆕 Запись без штампа `universe`/`canonRev` (legacy) считается устаревшей и перегенерируется сама |

### Гидратация персонажей (для отображения)

Гидратация обновляет `unitData` (статы/класс/предметы из живого `units.json`) и `portraitMetadata` (для резолва
изображения). **Но карточка персонажа показывает только сгенерированную информацию** (`characterIdea` + `unitData`),
НЕ данные портретов. `portraitMetadata` используется только функционально (подсветка CURRENT в пикере замены,
резолв изображения).

### Агрегация в `CharactersPanel.tsx`

- **`genericGroups`:** из `chapters[].level.units`, только `generic && klass && !isObstacleKlass(klass)`.
  Ключ группы = `klass|faction|team`; накапливаются `count` (×N), `levels[]` (→ Lv. X–Y), `chapters[]`,
  union `starting_items`, union `ai`. Сортировка: count desc, затем klass.
- **`isObstacleKlass`:** `/^(wall|snag)\d*$/i` — технические юниты уровня (Wall25, Snag20) в ростер не попадают.
- **`extraUnits`:** именованные юниты уровней (`!generic`), чей nid **не** входит в `game.characters`;
  UnitData берётся из `roster.units`, главы появления трекаются.
- **Поиск** матчит также klass/faction групп и nid/klass extra-юнитов; **gender-фильтр применяется только к
  персонажам** (у дженериков пола нет).
- Заголовок: `(N total · M troops · Lord · K fallen)`.
- Пустое состояние — только если нет ни персонажей, ни групп, ни extra-юнитов.

### 🆕 Генерация внешности (`handleGenerateAppearance`) и выбор выражения (`handleRepickExpression`)

`CharactersPanel` хранит `appearanceByNid` — записи 🆕 `{ dossier, translated }` поверх БД-снапшота.
Видового канона в состоянии панели больше нет: общая анатомия приходит прямо в поле `raceTraits` досье.
`handleGenerateAppearance(unitNid, force?)` → `POST /appearance-dossier { gameNid, unitNid, force }` → обновляет map.
🆕 `handleRepickExpression(unitNid)` → `POST /appearance-dossier { gameNid, unitNid, pickExpression: true }` →
обновляет тот же map и **возвращает `expressionReason`** (чем этот блок подходит персонажу) для показа в карточке.
Кнопки в карточке: **Generate appearance** (если досье нет) / 🆕 **Re-pick expression** (меняется ТОЛЬКО выражение) /
🆕 **Re-roll look** (`force` — новый случайный ролл внешности; характер и лор не меняются).
🆕 **Ленивая дозаливка при открытии карточки УДАЛЕНА** (`appearanceEnsuredRef` больше нет): раса выводится
детерминированно на сервере, общая анатомия выравнивается в `refreshDossierSnapshot`, промпт пересобирается в
`normalizeGameDossiers` при чтении БД. Открытие карточки не шлёт ни одного запроса на досье.

### `UnitDetailModal.tsx` (клик по дженерику / extra-юниту)

| Блок | Содержимое |
|------|-----------|
| Шапка | Портрет (class icon 80×72 или портрет юнита), ×N badge, TEAM badge (player/enemy/allied), Lv. X–Y |
| Overview | «N identical units on the battlefield», чипы глав (`Prologue` / `Ch. N`), фракция (name + desc из `chapter.enemyFaction`) |
| Description | `unitData.desc` или `classInfo.desc` |
| Class | name, tier (Special/Base class/Promoted), movement group, promotes to, learned skills (`Lv1 Canto`) |
| Stats | Именованный: реальные bases+growths. Дженерик: **Class bases (Lv 1) / Class growths** + пометка «Generic units auto-level from these class bases» |
| Weapon Proficiency | Ранги из `unitData.wexp_gain ?? classInfo.wexp_gain` |
| Equipment | Union предметов группы (droppable — зелёным «(drop)») |
| AI Behavior | Уникальные ai группы («Attack», «Guard», …) |
| Футер | Class nid / Unit nid |

### Раса: `inferRace` (`unit-display.ts`)

🆕 **Только из сгенерированных текстов лора** — `portraitMetadata.species` НЕ используется
(арт может не совпадать с лором персонажа).
🆕 **Два фикса против «человек записан в орки»** (раньше один склеенный текст + первое совпадение specific→general
позволяло упоминанию вражеского клана перебить явное «A human soldier» в physicalDescription):

1. **Поля сканируются ПО ОТДЕЛЬНОСТИ** в порядке само-описания:
   `physicalDescription → inGameDescription → unitData.desc → backstory → personality → fullName`.
   Первое поле с уверенным self-совпадением побеждает; вражеские упоминания в personality/backstory больше не
   участвуют, если physicalDescription уже дал расу.
2. **Контекст-фильтр** внутри поля (`raceFromField`): совпадение засчитывается, только если это НЕ упоминание
   чужой/вражеской расы:

- `HOSTILE_BEFORE` — окно ≤60 символов перед словом, маркер в той же клаузе (≤36 символов до слова):
  `against / versus / vs / anti / hates / hatred / contemptuous / despises / curses / cursing / purging /
  purification / burning / killing / slaying / slaughtering / hunting / fighting / fought / battling /
  war with|on|against / crusade against / cleansing / extermination / veteran of the / scarred from|by`;
- `ADJACENT_OTHER_BEFORE` — `by / from / among (+the)` вплотную (≤10 символов) перед расой;
- `OTHER_AFTER` — сразу после слова: `clan / horde / waaagh / warband / tribe / army / forces / invasion /
onslaught / assault / raids / attacks / purges`.
  «contemptuous of orks», «fought the Goff clan», «scarred by ork blades» — отбрасываются;
  «A human soldier», «An ork nob» — проходят. Границы предложений (`[^.!?;]`) не дают маркеру из соседней
  клаузы отбросить self-описание.
  Порядок внутри поля: от специфичного к общему (Grot раньше Orc, подвиды Ork раньше Ork):
  `hobgoblin → goblin → snotling → grot → squig → warboss/nob/mek/goff (→ Ork-подвиды) → ork → orc → ogryn → ogre →
  troll → dwarf → elf → gnome → halfling → kobold → lizardman → dragonborn → demon → tiefling → vampire → werewolf →
  beastkin → android → cyborg → automaton → robot → human`.
  Перебираются **все** совпадения паттерна (global-версии `RACE_PATTERNS_GLOBAL`), а не только первое.
  Ничего не найдено → строка Race скрывается (лучше скрыть, чем соврать).
  🆕 **Серверное зеркало — `server/ai/infer-race.ts`** (`inferRaceFromLore` / `inferRaceForCharacter`): те же правила
  (поля по отдельности, специфичное раньше общего, фильтр вражеских упоминаний), плюс в очередь полей добавлены
  `dossier.summary / raceTraits / skin`. Используется для дозаливки расы у старых досье — **без LLM**.
  В карточке строка Race показывает `appearanceDossier.race`, `inferRace` — fallback; `species` в метаданных
  сохраняемого портрета тоже берётся из досье.
  🆕 **Раса — sticky-канон персонажа** (волна 13): приоритет `лор → раса прошлого снапшота (knownRace) → LLM один раз`.
  Реролл внешности расу не меняет; подвиды (`Ork (Nob)`, `Ork (Warboss)`) сохраняются в `race` как есть, но
  нормализуются `raceKeyOf()` в общий ключ `ork` — видовая анатомия у них одна.
  🆕 **Алиасы `raceKeyOf` расширены** (волна 15): `Gretchin` / `Gretchen` → `grot`, `Ork Boy` / `Ork Nob` → `ork`,
  поэтому гретчин и грот делят один канон, а не плодят два.

### Ранги оружия (`getUsableWeaponRanks`)

`wexp_gain[weapon] = [Usable, Starting Exp, Max Exp]`, Max всегда 251. Пороги (Lex Talionis / FE8):
| Ранг | E | D | C | B | A | S |
|------|---|---|---|---|---|---|
| Exp ≥ | 1 | 31 | 71 | 121 | 181 | 251 |
Показываются только usable-типы (`tuple[0]` truthy и `value > 0`), сортировка по value desc; `Default` пропускается.
Citizen может иметь `[0, 0, 251]` (0 вместо false) — трактуется как unusable.
---

## 🆕 AI-досье внешности: v20.3 + UNIVERSE CANON + случайный ролл + выражение под характер

### 🆕 Семантика волн 14–15: что канон, что ролл, что фикс, что по характеру

Внешность **перестала быть постоянной**. Канон персонажа — характер/лор; всё визуальное рождается заново.
**Канон вселенной** (`game.worldSummary.universe`) задаёт **биологию видов и материалы/снарягу** — независимо от ролла.
🆕 **Волна 15:** выражение больше не выпадает кубиком — его выбирает LLM под характер (блоки по-прежнему залочены).
| Сущность | Поведение |
|----------|-----------|
| `characterIdea` (характер, лор, роль, класс) | **канон**, рероллом не трогается |
| 🆕 `worldSummary.universe` (франшиза) | **канон игры**: биология видов, фракции, ранги, валюта, материалы — из
`UNIVERSE_CANONS` |
| Явные указания внешности в лоре | **жёсткие ограничения** ролла (см. `collectAppearanceConstraints`) |
| Лицо, волосы, тон кожи, телосложение, одежда, метки, палитра | 🎲 **случайный ролл каждый раз** (в пределах биологии
вида и канона вселенной) |
| `race` (имя вида) | **sticky**: лор → прошлый снапшот → LLM один раз |
| `raceTraits` (видовая анатомия) | **общая для всей расы**: дословная копия канона `(игра, раса, вселенная, ревизия)` +
🆕 **франшизная** (
орк 40k ≠ орк Tolkien) |
| 🆕 `expression` | **имя блока библиотеки + видовой read**; 🆕 **ключ выбирает LLM по personality/role/backstory** (8
блоков), ролл/hash — только fallback; полный блок подставляется сборщиком |
| 🆕 `summary` | 🆕 прогоняется санитайзером `sanitizeDossierSummary` (глаза → «dark eyes», предметы вырезаются, размер не
спорит с видом, пунктуация чинится) |
| 🆕 `eyes` | **ТОЛЬКО посадка** (setting); цвет/форма/эмоция залочены фикс-блоком EYES |
| 🆕 `accessories` | **ТОЛЬКО headwear** (капюшон/шлем/гогглы/серьга/бандана); предметов в кадре нет |
| Запись `appearanceDossier` на персонаже | **снапшот последнего ролла**, а не канон: нужен для отображения и
стабильного `promptHash` |
| Смена языка UI | только перевод снапшота (`translateDossierFields`), **лицо не меняется** |
| Прошлое досье при реролле | в промпт **не подаётся вообще** (кроме имени расы) |

### Структура (14 полей от LLM + 1 детерминированное)

`summary`, `race`, `raceTraits`, `face`, `expression`, `build`, `skin`, `hair`, `eyes`, `clothing`,
`accessories`, `distinctiveFeatures`, `palette`, `vibe` — генерирует LLM (structured output) по словесным
бюджетам (`.describe` схемы). Бюджеты плотные: промпт v20.3 требует 14 цветов и cluster-shading.

- `summary` — одно предложение ≤22 слов: раса + роль + самая заметная визуальная черта **этого ролла**;
  🆕 после ответа прогоняется `sanitizeDossierSummary` (без LLM, идемпотентно);
- `race` — только имя вида (1–4 слова), 🆕 равно расе из лора/снапшота; `raceTraits` — 🆕 **дословная строка
  общего канона расы** (≤240 симв. после клампа — 🆕 поднят со 200, чтобы видовая анатомия с хвостом вселенной не
  резалась);
- `face` ≤26, 🆕 `expression` = «ИМЯ БЛОКА — read» (короткий, ≤12 слов, из библиотеки; 🆕 read **видовой** —
  безклыкий вид читает «bared teeth», а не «tusks»), `build` ≤14;
- 🆕 `eyes` ≤12 — **ТОЛЬКО посадка** (deep-set under heavy brow, close-set beneath a low brow, etc.);
- `skin` ≤30: база + undertones + фактура; 🆕 undertones вида дописываются детерминированно, если LLM не дал;
- `hair` ≤22 (силуэт + кластеры тонов), `clothing` ≤26 (материалы, цвета, повреждения, лямки);
- 🆕 `accessories` ≤14 — **ТОЛЬКО headwear** (rolled headwear пул зависит от вселенной: `wearIndustrial`/
  `headwearIndustrial` для 40k/Fallout/cyberpunk/halo);
- `distinctiveFeatures` ≤26: 🆕 **только метки на ПРАВОЙ скуле/виске** (вне глаз), широкими кластерами. Если ролл дал «no
  marks at all» — `none`;
- 🆕 `palette` — **6–8 записей `#RRGGBB name`**, muted CRT-тона, одна near-black, одна ivory (если видны зубы/клыки),
  один акцент персонажа; все тона чётко отстоят от `#80A080`;
- `vibe` — 2–6 слов.
  🆕 **Детерминированный кламп** (`compactDossierFields`) режет по символьным потолкам на границах клауз;
  `palette` режется **только по границам записей** — hex-код никогда не рвётся. Перевод палитры отбрасывается,
  если в нём потерялись hex-коды. Старые досье на чтении не режутся — только при новом ролле.

### 🆕 Санитайзер `summary` (`sanitizeDossierSummary`, волна 15)

Legacy-досье волны 12 писали в `summary` то, что канон v20.3 запрещает. Санитайзер детерминированный, без LLM,
идемпотентный; применяется **и при новом ролле, и при освежении снапшота**:
| Что было | Что становится | Правило |
|----------|----------------|---------|
| «with **glowing eyes** and fungal residue» | «with **dark eyes** and fungal residue» | `EYE_DESC`/`EYE_VERB` → «dark
eyes» (замена, а не вырезание — фраза остаётся грамматичной и правдивой: глаза залочены) |
| «wielding a crude club», «adorned with battle trophies» | вырезано | `stripPropPhrases` (кадр бюст-онли) |
| «A **diminutive** … ork novice» при видовой строке `large stature` | «A freshly spawned … ork novice» | размерный
эпитет снимается при конфликте с классом размера вида (`SPECIES_SMALL`/`SPECIES_BIG` + family) |
| «…dominates any space**,.**» | «…dominates any space**.**» | 🆕 гигиена пунктуации: `[,;]+\s*(?=[.!?])` и
`([.!?])\s*[,;]+` убирают осиротевшую запятую перед точкой и после неё |
`promptHash` при этом **не меняется** — `summary` в промпт не попадает, превью не сбрасываются.

### 🆕 Жёсткие ограничения из лора (`collectAppearanceConstraints`)

«Сохраняется только характер» ≠ «характер диктует лицо». Из лора берутся **только конкретные визуальные факты**:
| Источник | Правило отбора |
|----------|----------------|
| `physicalDescription` | целиком (это и есть указание внешности), обрезка до 700 символов |
| `inGameDescription`, `unitData.desc` | только предложения с `VISUAL_MARKER` (
hair/eyes/scar/tusk/skin/helmet/braids/jaw…) |
| `backstory`, `personality` | только предложения с `HARD_BODY_MARKER` — телесные факты (шрам, ожог, тату, отсутствующая
конечность, борода, лысина, татуировка, хромота…) |
🆕 **`stripPropPhrases` вырезает упоминания предметов** (посохи, мешки, tally stick, flamer tanks, аммуниция, знамёна,
оружие) из каждой фразы-кандидата — в кадре только бюст, пропсы не рисуются.
Итог — до 12 дословных строк, дедуп по lowercase. Фильтры узкие и проверены на примерах:
«counts teeth as currency», «short temper», «missing supplies», «contemptuous of orks» ограничениями
**не становятся**; «one-eyed veteran», «a burn left mottling across his jaw», «shaved head and a brass nose ring» —
становятся. В промпте они идут блоком `LORE APPEARANCE CONSTRAINTS (HARD — these override the roll)`.
Если лор о внешности молчит — блок содержит `none: everything is free`.
🆕 **Характер влияет на облик РОВНО В ОДНОМ месте** — выборе EXPRESSION-блока. Для этого в промпт добавлен блок
`WHO THIS CHARACTER IS (for the EXPRESSION choice ONLY — never a face/body template)`: personality (≤600),
narrative role, backstory (≤700). Всё остальное по-прежнему запрещено выводить из характера.

### 🆕 RANDOM ROLL (`rollAppearance(race?, universeKey?)`)

Серверные таблицы `ROLL_TABLES` + криптослучайный seed:

```text
crypto.getRandomValues(Uint32Array(1)) → seedNum → mulberry32 PRNG → pick() по таблицам:
hairColor · hairShape · eyeSet (Heavy|Any — по family) · skinTone · skinTexture ·
faceShape · build (Small|Big|Any — по family) · 🆕 expression FALLBACK (взвешенный пул family) ·
wear (Industrial — по вселенной, обычный — остальным) · marks · headwear (Industrial/обычный) · accent
→ 10 директив ("hair: jet black, greasy shoulder-length mane", "marks: no marks at all", …)
seed = seedNum.toString(16).padStart(8,"0")   // уходит в промпт как ROLL SEED и в лог
```

- `temperature: 1`, `model: "strong"`, `fnName: "genAppearanceDossier"`.
- 🆕 **`ROLL SEED` = nonce**: ключ per-call LLM-кэша и in-flight dedup считается от промпта, поэтому прошлый ролл
  физически не может быть возвращён повторно — каждый реролл реально новый.
- В промпте приоритеты заданы явно: `UNIVERSE CANON > LORE CONSTRAINTS > SPECIES CANON > RANDOM ROLL > фантазия модели`;
  запрещён «дефолтный мрачный воин», автоматические шрамы и капюшоны.
- Для нечеловеческих видов ролл сдвигает тон/насыщенность **внутри биологии вида** (орк остаётся зеленокожим
  и клыкастым), а не превращает персонажа в человека.
- 🆕 **Видовые пулы:** `buildSmall` (гоблиноиды: только wiry/skinny/stringy neck, narrow shoulders); `buildBig` (
  орки/бисты: thick/bull/massive neck, slab shoulders); `buildAny` (остальные). `eyeSetHeavy` — под тяжёлое надбровье;
  `eyeSetAny` — общий.
- 🆕 **Вселенские пулы:** для `warhammer40k`/`fallout`/`cyberpunk`/`halo` — `wearIndustrial` (scrap
  plate/flak/carapace/oilcloth, без gambeson/robe) и `headwearIndustrial` (dented helm, rebreather mask, scrap skullcap,
  goggles); для остальных `wear`/`headwear` обычные (furs, bone toggles, gambeson).
- 🆕 **Директива выражения стала fallback'ом:** `expression FALLBACK (use ONLY if no block in the menu clearly fits
the character): <KEY>`. Пул fallback'а — `preferredExpressionPoolFor(family)` (взвешенный: у орков чаще
  FEROCIOUS/BURNING, у гоблиноидов CUNNING/NERVOUS), а не равномерный по всем восьми.

### 🆕 Выражение под характер (волна 15): меню, выбор, точечная операция

Библиотека `portrait-expression-library.ts` — **8 залоченных блоков**:
`BURNING_FURY` · `DEAD_EMPTINESS` · `SORROWFUL_COLD_RESOLVE` · `CONTENTED_SATISFACTION` ·
`FEROCIOUS_BATTLE_GRIN` · `CUNNING_GREEDY_SMIRK` · 🆕 `PROUD_CONTEMPT` · 🆕 `NERVOUS_FEAR`.
У каждого блока: `short` (+ 🆕 `shortNoTusks` — видовой read), `block` (brows/mouth/jaw/narrative + STRICTLY FORBIDDEN),
`gaze`, `mood`/`moodSource`, `showsTeeth`, `mouthOpen`, 🆕 `bestFor` (каким персонажам подходит).

```text
При НОВОМ ролле (genAppearanceDossier):
промпт получает EXPRESSION MENU (expressionMenu(): имя + read + Best for)
+ блок WHO THIS CHARACTER IS (personality / role / backstory)
→ модель пишет имя блока в поле expression
→ resolveExpressionKey(raw, race, roll.seed, roll.expressionKey):
совпало имя → берём выбор модели; не совпало → fallback из ролла
→ expressionFieldFor(key, hasTusks) — видовой read
При ТОЧЕЧНОМ выборе (pickExpression:true):
pickExpressionForCharacter() — отдельный маленький LLM-вызов
fnName: "pickCharacterExpression", temperature 0.4, schema { expression, reason }
→ repickExpression() меняет ТОЛЬКО dossier.expression + пересобирает portraitPrompt
→ ответ API несёт expressionKey и expressionReason
```

- 🆕 **Пулы раз-gated:** `expressionPoolFor(family)` возвращает **все 8 блоков** для любой расы. Раньше
  `CONTENTED_SATISFACTION` был недоступен оркам/гротам, а `CUNNING_GREEDY_SMIRK` — людям. Правдоподобие зубов
  обеспечивает `renderExpressionBlock`, а не запрет эмоции.
- 🆕 **Видовой read:** `expressionFieldFor(key, hasTusks)` — у безклыкого вида FEROCIOUS читается
  «wide savage leer, **bared teeth** past the lip», у орка — «**tusks** past the upper lip». Ключ резолвится по имени,
  поэтому смена read ничего не ломает.
- 🆕 **Блок не владеет анатомией носа:** из CUNNING убрано «pointed nose», из FEROCIOUS — «broad flat nose».
  Форму носа задаёт видовая анатомия (`raceTraits`/`face`), иначе грот с `bulbous hooked nose` и человек с
  `prominent nose` получали противоречие внутри одного промпта.
- 🆕 **Карточка == промпт:** `refreshDossierSnapshot` нормализует `expression` **тем же резолвом и тем же видовым
  read**, что и сборщик → пустое/legacy-поле дозаполняется, и UI показывает ровно тот блок, который в промпте.

### 🆕 Общий канон расы: `RaceDossier` (2 поля, франшизный, вселенной-осознанный)

Волна 12 держала 9 полей (палитра, метки, волосы, глаза, кожа) и лочила «породу» всех орков мира.
Волна 13 оставляет **ровно одно общее** — строку видовой анатомии. 🆕 Волна 15 добавляет штамп вселенной/ревизии:

```text
server/ai/types/race-dossier.ts   RaceDossierSchema (2 поля): race, anatomy
🆕 RACE_CANON_REV = 2 — ревизия правил/промпта; запись с меньшей ревизией устарела
server/ai/gen-race-dossier.ts     genRaceDossier (LLM, temperature 0.6) + ensureRaceDossier
(идемпотентно: свежий кэш → LLM → кэш, in-flight dedup, до-перевод)
🆕 принимает universe, инжектит UNIVERSE CANON (scope=species)
🆕 + SPECIES_CANON_HINTS (видовые подсказки) + alignAnatomy (детерминированная зачистка)
server/ai/race-dossier-store.ts   дисковый кэш + СИНХРОННОЕ чтение
🆕 фильтр свежести: canonRev + universe; noteGameUniverse / getStoredRaceEntry
📁 server/data/race-dossiers/<gameNid>.json
{ version, updatedAt, 🆕 universe, races: { <slug>: RaceDossierEntry } }
```

- `anatomy` — одна плотная строка ≤~30 слов / **240 симв.**: череп, челюсть, надбровье, уши, нос, зубы/клыки, шея и
  плечи,
  typical size + собственная шкура/кожа вида. **Запрещены**: индивидуальные шрамы, причёска, цвет глаз, одежда,
  палитра, характер, имена кланов.
- 🆕 Вид **франшизный**: орк 40k — грибная биология, зелёная кожистая шкура, клыки нижние; орк Warhammer Fantasy — другая
  биология; орк Warcraft — ещё иная. `universeCanonBlock(canon, "species")` в промпте фиксирует анатомию под франшизу.
- 🆕 **`SPECIES_CANON_HINTS` — видовые подсказки поверх общей прозы франшизы.** Общая строка «orks are tusked brutes»
  протекала на гротов: гретчин получал орочьи бивни и шею быка. Теперь у грота/снотлинга/сквига/огрина/человека/эльда
  своя подсказка (40k), у гоблина/орка Fantasy — своя, у орков Tolkien/Warcraft — своя.
- 🆕 **`alignAnatomy` — детерминированная зачистка после LLM:** у гоблиноидов (
  `grot/gretchin/goblin/snotling/gremlin/hobgoblin`)
  вырезаются клаузы видовой МАССЫ (`thick muscular neck`, `broad shoulders`…), клыки заменяются на
  «small needle-sharp teeth, no tusks», гарантируются тонкая шея/узкие плечи и `diminutive stature`;
  орк 40k гарантированно клыкастый и грибной.
- `raceKeyOf()` нормализует имя: `'Ork (Goff-blooded)' → 'ork'`, `'Orcs' → 'ork'`, `'Ork (Warboss)' → 'ork'`,
  🆕 `'Gretchin' → 'grot'`, `'Ork Boy' → 'ork'`. Подвиды делят канон, `Grot` — отдельный ключ.
- 🆕 `RaceDossierEntry` = `{ race, key, dossier, translated?, lang?, updatedAt, universe?, canonRev? }`;
  запись атомарная (tmp+rename). `universe: undefined` = legacy до волны 15 → **не доверяем**.
- 🆕 **Само-лечение кэша:** `getCachedRaceEntry(gameNid, race, universe?)` отдаёт только свежую запись
  (rev совпал + вселенная совпала); `ensureRaceDossier` устаревшую перегенерирует сам, `getStoredRaceEntry`
  остаётся фоллбэком при провале LLM. Ручной `forceRace` больше не обязателен для миграции.
- 🆕 **Гарантия одинаковости**: канон уходит в промпт с требованием «copy VERBATIM into raceTraits», а после
  ответа модели поле **жёстко перезаписывается**: `compact.raceTraits = speciesTraitsFromCanon(canonEntry.dossier)`.
  Модель не может дать другой текст.
- 🆕 Перевод `raceTraits` тоже берётся из канона (`entry.translated.anatomy`), иначе строки разошлись бы по переводу.
- Один LLM-вызов на (игра, раса, вселенная, ревизия): пять орков главы = один вызов (`ensureRaceDossier` дедупит
  параллельные обращения; ключ in-flight теперь включает вселенную).
- 🆕 В промпт канон попадает **через поле `raceTraits` досье**, поэтому сборщику промпта кэш расы больше не нужен
  (`build-portrait-prompt.ts` не импортирует `race-dossier-store`), а `promptHash` стабилен между чтениями.

### 🆕 Освежение снапшота (`refreshDossierSnapshot`) — вместо `backfillDossierRace`

Никакого LLM. Вызывается в кэш-ветке `/appearance-dossier` и в `/portrait-manager/generate` **до хэширования**:

1. пустой `race` дозаливается из лора (`inferRaceForCharacter`, детерминированно);
2. 🆕 `raceTraits` **выравнивается по СВЕЖЕМУ канону** расы (`getCachedRaceEntry(gameNid, race, universe)`, синхронно) —
   устаревший/legacy канон **не подставляется**, чтобы не откатить видовую анатомию назад;
3. 🆕 `expression` нормализуется тем же резолвом + видовым read, что и сборщик (пустое поле дозаполняется,
   legacy-свободный текст приводится к имени блока);
4. 🆕 `summary` прогоняется `sanitizeDossierSummary`;
5. `portraitPrompt` пересобирается;
6. дозаполненные поля переводятся (1–2 строки), `raceTraits` — из перевода канона.
   Возвращает `{ dossier, changed, translatedPatch }`; `insertGame` только если `changed`.
   🆕 Сигнатура принимает `universe?: string | null` — роут пробрасывает канон вселенной игры; вызывающие без него
   (`/portrait-manager/generate`) используют вселенную, записанную в файл кэша (`noteGameUniverse`).
   **Ни одно индивидуальное поле внешности не перезаписывается** — новое лицо даёт только `force`/`reroll`,
   новое выражение — `pickExpression`.
   Если в лоре нет ни слова о виде и снапшота нет — расу назовёт LLM при первом ролле, дальше она sticky.

### 🆕 Блочный `portraitPrompt` v20.3 (`build-portrait-prompt.ts`)

**НЕ генерируется LLM.** Формат волны 14 — 🆕 **8 БЛОКОВ**, разделённых пустой строкой:

```text
Authentic 16-bit SNES-era pixel art game sprite portrait extracted from a dark grim 1995
tactical RPG cartridge and upscaled — visible chunky pixel grid, hard square pixels,
classic ordered dithering patterns. NOT a modern illustration, NOT smooth digital painting.
LIGHTING: flat even frontal lighting across the entire face and figure — NO deep black
shadow zones, NO chiaroscuro, NO dark swallowed areas. The whole character is clearly and
evenly lit so every feature is fully visible. Only minimal soft shading under <brow|chin>
and inside <armor|clothing> crevices to keep volume. <Mood> mood comes from the character's
<moodSource> — NOT from shadow. Background is flat uniform sage-green, exactly RGB
(128, 160, 128) / #80A080, clean and solid, no gradient, no texture.
EYES — ABSOLUTE TOP PRIORITY, SIZE AND SHAPE BOTH LOCKED: each eye is ONE SOLID DARK ROUND
MASS in a single flat near-black color — a plain dark circle, nothing inside it. NO white
highlight block, NO glint, NO sparkle, NO reflection of any kind — the eye is completely
uniform dark fill, edge to edge. NOT a white sclera with a dark lid on top. EYE SIZE IS
STRICTLY MODERATE: each eye roughly one-sixth of the face width, <eye setting>, normal
adult anime proportions like Der Langrisser or Front Mission — STRICTLY FORBIDDEN: oversized
bug eyes, giant cartoon eyes covering half the face, chibi eyes, huge dilated pupils, eyes
bigger than the mouth is wide. Equally FORBIDDEN: narrowed eyes, squinting, half-lowered
eyelids, eye slits, thin eye lines, angular eye shape, pointed corners, downward-slanting
upper lids, almond or cat-eye shape. Eye outline is round and soft-curved, eye shape always
neutral — ALL expression comes ONLY from brows and mouth, NEVER from eye shape. NO iris
detail, NO pupil dot, NO eyelash lines, NO white sclera dominance, NO white pixels inside
the eye. The plain dark round eyes <gaze>.
EXPRESSION — <NAME>: <full block из библиотеки — brows/mouth/jaw/narrative>
<🆕 tusk line if applicable — ПЕРЕД STRICTLY FORBIDDEN>
STRICTLY FORBIDDEN: <opposite expressions>.
Subject: <age> <gender> <race> with JRPG-anime face design like Der Langrisser or Front
Mission — <face>, <raceTraits>, <build>. <Hair>. Wearing <clothing><, headwear>. NOT cute
NOT chibi <NOT cartoonish | NOT sexualized>.
SKIN TONE: <skin + undertones> — <species exclusions>.
DETAILS: <marks on right cheek/temple, bold wide clusters> | Unmarked skin — no scars,
no tattoos, no war paint.
RENDERING: hard aliased stair-stepped edges, no anti-aliasing, no black ink outlines —
forms defined by color-block contrast. Oversized bold simple shapes with maximum contrast
between adjacent zones, readable at 64x64 downscale. Strictly 14 colors anchored in
<palette 6-8>, plus the fixed sage-green background RGB (128, 160, 128). Colors muted and
CRT-era, NOT vibrant. TIGHT HEAD-AND-SHOULDERS CLOSE-UP: the head fills most of the frame,
only the top of the shoulders and <garmentHint> visible at the bottom edge, cropped close
like a classic RPG dialogue portrait. Three-quarter view rotated so the character's RIGHT
side of the face turns toward the viewer and the gaze points toward the LEFT edge of the
image — the left side of the face partially turned away, right cheekbone and right profile
clearly visible<, viewExtra>. NOTHING BUT THE BUST: no weapons, no blades, no staves,
no clubs, no tools, no bags, no pouches, no cups, no banners, no shields, no instruments,
no hands or fingers anywhere in the frame — nothing held, nothing resting over a shoulder,
nothing poking in at the corners; only the head, neck, shoulders and the top of the garment.
Strong readable silhouette. Aspect ratio 4:3, 1K resolution. Clean unmarked image — no text,
letters, signature, logo or border.
```

- Лимит `PORTRAIT_PROMPT_MAX_CHARS = 6400` (было 3200); фикс-скелет ~3800 символов. Замерено: типовой ролл **~4700**
  симв., переводов строки между блоками — **1 пустая строка**.
- 🆕 **Фикс-блоки** (`OPENING`, `LIGHTING_HEAD/TAIL`, `EYES_HEAD/TAIL`, `RENDERING_HEAD/MID/VIEW/TAIL`) никогда не
  режутся. Переполнение лечится усечением `DETAILS → SKIN → Subject` до их минимальных длин.
- 🆕 **CHARACTER-блоки**: `LIGHTING` (mood/moodSource из expression library + место тени зависит от брони/вида), `EYES` (
  только setting + gaze из блока), `EXPRESSION` (целиком из библиотеки), `Subject` / `SKIN TONE` / `DETAILS` / строка
  палитры в `RENDERING`.
- 🆕 **Палитра-флавор из истории** (`PALETTE_FLAVORS`): grimdark/comedic/sci-fi/noir/cozy/epic/heroic → нейтральные
  доборы, если у досье мало тонов. Свет от истории больше не зависит — он фиксированный плоский.
- 🆕 **Гигиена Subject:** `dedupeClauses` убирает дубли между face/raceTraits/build; видовой РАЗМЕР сохраняется, видовая
  МАССА снимается при индивидуальном build; `alignBuildToSpecies` не даёт гроту шею быка.
- 🆕 **Mouth-aware клыки** (`renderExpressionBlock`): для блоков с `mouthOpen:true` (BURNING_FURY) — «framing the open
  snarl»; для closed-mouth — «stay visible past the closed lips … NOT bared teeth». Строка клыков вставляется **ПЕРЕД**
  STRICTLY FORBIDDEN. 🆕 У гуманоидов зубы описываются нейтрально, без «species dentition».
- 🆕 **Клыки не наследуются гоблиноидами:** `hasPermanentTusks` больше не возвращает `true` для goblinoid по умолчанию
  и понимает отрицания (`no tusks`, `tuskless`, `toothless`) — гретchin получает игольчатые зубы, а не бивни орка.
- 🆕 **Бровь в посадке глаз** (`alignBrow`): `flat/straight/low brow` → `heavy brow`, если raceTraits/face/anatomy
  говорят о тяжёлом надбровье.
- 🆕 **Фон-ключ — шалфейный #80A080 (128,160,128) НАПРЯМУЮ** (`GENERATION_KEY_HEX`): точный COLORKEY движка.
- 🆕 **NOTHING BUT THE BUST** жёстко вшито в `RENDERING_TAIL`: никакой предмет, никакая рука не могут появиться в кадре
  независимо от фантазии модели.
  ⚠️ Смена канона промпта (🆕 в т.ч. смена EXPRESSION-блока через `pickExpression`) меняет `promptHash` → старые
  кэш-превью в `data/generated-portraits/` штатно помечаются `stale` (янтарная подсказка «Generate portrait» в
  карточке).

### Авто-обновление промптов (без Re-roll)

Поскольку сборка чистая и дешёвая, промпт **пересчитывается при каждом чтении**:

- `server/db/games.ts`: `normalizeGameDossiers(game)` в `getGameByNid` и `getAllGames` — 🆕 без обращения к кэшу
  расы (общая анатомия уже лежит в `raceTraits`), только стиль истории + поля досье;
- `server/routes/appearance-dossier.ts`: `refreshDossierSnapshot` (раса + общая анатомия + 🆕 expression/summary +
  пересборка промпта) и `insertGame` только при реальных изменениях;
- `server/routes/portrait-manager-generate.ts`: освежение снапшота **до** хэширования, затем сборка промпта
  сервером, **игнорируя** любой клиентский промпт.

### Хранение на Character

```typescript
appearanceDossier?: AppearanceDossier;              // 🆕 СНАПШОТ последнего ролла (EN), 14 полей + portraitPrompt
appearanceDossier_translated?: Partial<AppearanceDossier>;  // display-only перевод (без prompt)
appearanceDossier_lang?: string;                    // язык перевода
```

🆕 `race` / `raceTraits` / `expression` в клиентском типе **опциональны** — у старых досье их нет до дозаливки.
Общий канон расы на персонаже не хранится: он в `data/race-dossiers/<gameNid>.json`, а на персонажа копируется
только строка `raceTraits`. Seed ролла в БД **не пишется** — только в лог и в ответ API.

### Генерация при создании главы

`attachAppearanceDossiers` вызывается в `create-next-chapter.ts` **ДО** `savePendingChapter`
(чтобы pending-кэш уже содержал досье и при resume они не перегенерировались).
Параллельно (`Promise.allSettled`), нефатально: упавший персонаж остаётся без досье.
Персонажи с уже существующим снапшотом пропускаются (их лицо нарисовано и назначено).
🆕 Каждый новый персонаж получает **свой случайный ролл**, но **общую видовую анатомию**: `ensureRaceDossier`
внутри генерации дедупит параллельные вызовы, поэтому N орков главы = 1 LLM-вызов на расу.
🆕 Выражение каждый новый персонаж получает **под свой характер** (меню + personality/role/backstory в промпте).
🆕 `universe` пробрасывается из `worldSummary.universe` в `attachAppearanceDossiers` и далее в `genAppearanceDossier`/
`ensureRaceDossier` — биология вида и одежда/материалы франшизные; вселенная фиксируется в файле кэша рас
(`noteGameUniverse`).

### Кнопки в карточке (Generate appearance / Re-pick expression / Re-roll look)

`POST /appearance-dossier { gameNid, unitNid, targetLanguage?, force?, reroll?, forceRace?, 🆕 pickExpression? }`:

- Язык перевода по умолчанию = `characterIdea_translated_lang` (язык лора).
- Нет снапшота → новый ролл (LLM).
- 🆕 `force=true` (или `reroll=true`) → **новый ролл с нуля**: прошлое досье игнорируется, seed новый,
  имя расы берётся из снапшота (sticky), `raceTraits` — из общего канона, выражение — под характер.
- Снапшот + тот же язык → отдаём как есть, только освежение расы/анатомии/🆕 expression/🆕 summary/промпта (**без LLM**).
- Снапшот + другой язык → 🆕 только перевод снапшота (`translateDossierFields`), лицо не меняется.
- 🆕 `pickExpression=true` → **точечный выбор выражения под характер**: один маленький LLM-вызов
  (`pickCharacterExpression`) меняет ТОЛЬКО `expression` (+ пересборка промпта); остальные 13 полей байт-в-байт.
  Ответ несёт `expressionKey` и `expressionReason`. С `force`/`reroll` не комбинируется.
- 🆕 `forceRace=true` → новый **общий канон анатомии расы** (🆕 с учётом вселенной) и применение его ко **ВСЕМ**
  персонажам этой расы
  в игре (индивидуальная внешность не трогается).
- 🆕 **Само-лечение:** если канон расы устарел (legacy без штампа `universe`/`canonRev`, другая вселенная или старая
  ревизия), он перегенерируется **автоматически** на любом вызове со снапшотом и применяется ко всей расе.
- Ответ:
  `{ success, cached, rerolled, seed?, universe?, dossier, dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled,
  🆕 expressionKey?, expressionReason? }`.

### Отображение в карточке

Секция **«Appearance (AI)»** (`Palette` иконка):

- 🆕 Пояснение сверху: это снапшот последнего случайного ролла под **v20.3 portrait canon** (бюст-онли, залоченные тёмные
  круги-глаза, EXPRESSION из библиотеки); 🆕 **EXPRESSION-блок подбирается под характер персонажа** (
  personality/role/lore),
  а не выпадает кубиком; характер и лор каноничны, жёстко соблюдаются только явные указания внешности из лора,
  остальное перерождается кнопкой **Re-roll look**, а выражение отдельно — **Re-pick expression**.
- `DossierRow` для каждого поля, порядок: Summary → Race → Species anatomy → Face → 🆕 **Expression (character-fit block)
  ** →
  Build → Skin → Hair → **Eye setting (eyes locked dark)** → Clothing/Armor → **Headwear** → Distinctive features →
  Palette → Vibe
  (перевод основным текстом, английский под спойлером).
- 🆕 **Palette со свотчами** (`PaletteRow`): hex-квадратики строятся из EN-канона (hex не переводится),
  подпись — имя цвета, ниже обычная строка с переводом.
- 🆕 **Спойлер «Species canon» и кнопка «Generate species» УДАЛЕНЫ**: видовая анатомия видна строкой
  «Species anatomy» и общая для всей расы; отдельный UI для канона не нужен (есть API `forceRace` + само-лечение).
- 🆕 **Portrait prompt скрыт спойлером** с заголовком «Portrait prompt (EN — v20.3 blocks, N chars)»; внутри —
  блоки через `whitespace-pre-wrap` и `max-h-64 overflow-y-auto`. При переоткрытии модалки спойлер снова свёрнут.
- Рядом кнопки **Copy prompt** (🆕 title перечисляет блоки v20.3) + **Generate portrait** +
  🆕 **Re-pick expression** (иконка `Smile`, между Generate portrait и Re-roll look; свой спиннер `expressionBusy`,
  не блокирует реролл навсегда) + 🆕 **Re-roll look** (иконка `Dices`; title поясняет,
  что характер/лор не меняются, а прошлый облик отбрасывается; 🆕 в кадре никогда не будет оружия или пропсов).
- 🆕 **Reason от модели:** после Re-pick expression под кнопками появляется изумрудная строка
  «**Expression cast for this character:** …» + подсказка, что всё кроме выражения не изменилось и нужно нажать
  Generate portrait. Ошибки обоих действий идут в общий `appearanceError`.
- Если досье нет: описание + кнопка **Generate appearance** (`Wand2`) + спиннер (`Loader2`).
- 🆕 При смене `portraitPrompt` (новый ролл **или новое выражение**) модалка сбрасывает превью и ставит `stale`,
  поллинг корректно обрабатывает `status: "idle"` (job исчез после рестарта или промпт сменился).

### Копирование промпта

Кнопка **Copy prompt** копирует **английский канон** `portraitPrompt` (детерминированный, 🆕 блочный v20.3),
**не раскрывая спойлер**; фидбек «Copied» ~1.5 с. Переведённый промпт в списке полей не показывается.

### 🆕 Генерация изображения портрета (кнопка Generate portrait)

```text
CharacterDetailModal «Generate portrait»
▼ POST /portrait-manager/generate { gameNid, unitNid, reroll? }
server/routes/portrait-manager-generate.ts
1. getGameByNid → character → appearanceDossier (без досье и без reroll → 400 «Generate appearance first»)
2. 🆕 resolveUniverse(worldSummary.universe, narrativeOverview, world, tone) — канон вселенной игры
3. 🆕 reroll:true → genAppearanceDossier (новый случайный ролл, knownRace из снапшота, universe из игры) + insertGame
4. 🆕 refreshDossierSnapshot: раса из лора (без LLM) + raceTraits из СВЕЖЕГО канона + expression/summary + пересборка промпта;
если что-то изменилось — insertGame ДО хэширования
5. buildPortraitPrompt(dossier, { tone, worldName, worldDescription })  ← промпт СЕРВЕРОМ, v20.3 блоки
6. fetch http://127.0.0.1:5000/v1/images/generations  (Mantella proxy → Qwen в браузере, Playwright)
body: { prompt: "Generate an image.
<промпт>", model: "qwen-image", n:1, size:"1024x768" }
// 🆕 4:3, 1K. Прокси size игнорирует — аспект задаёт сам промпт
7. b64_json → bytes; если не PNG → imagescript decode→encode (PNG)
8. job-кэш: memory Map + data/generated-portraits/<game>__<unit>.png/.json (promptHash)
9. Дедуп: если job уже running → { running:true } (второй запрос в Qwen НЕ шлётся)
▼ ответ { imageBase64, width, height }
CharacterDetailModal: превью + «Save & assign»
▼ POST /portrait-manager/add (metadata из досье, species = dossier.race,
eyeColor="dark", headgear = d.accessories) → POST /portrait-manager/assign
▼ onPortraitChanged() → rosterVersion+sessionVersion bump → лицо обновляется живо
GET /portrait-manager/generate-result?gameNid&unitNid → { status: idle|running|done|error, stale?, … }
— модалка при открытии восстанавливает превью (done) или спиннер+polling (running);
закрытие карточки НЕ теряет результат (генерация живёт на сервере).
```

Требования к прокси: модель **qwen**, авто-режим включён, браузер авторизован в chat.qwen.ai.
Прокси-модуль `mantella_deepseek/src/image_gen.py` шлёт промпт в чат, ждёт появления картинки в последнем
ответе ассистента, вырезает из URL превью `x-oss-process=image/resize…` и скачивает **оригинал**; все
`page.evaluate` обёрнуты в `_safe_eval` (navigation Qwen переживается), baseline пересчитывается при
перестройке DOM.

### 🆕 Миграция старых досье (волна 15: само-лечение + точечный выбор выражения)

Ручная трёхфазная миграция волны 13 больше не обязательна — канон расы лечится сам:

```text
A. любой POST /appearance-dossier со снапшотом (можно force:false)
→ refreshDossierSnapshot: раса из лора, expression нормализуется, summary санитайзером;
→ если канон расы устарел/legacy — ensureRaceDossier перегенерирует его и применит ко ВСЕЙ расе
B. POST /appearance-dossier { pickExpression:true } на каждого персонажа
→ LLM выбирает выражение под характер (лицо не меняется), в ответе expressionKey + expressionReason
C. проверка: GET /games/:nid → distinctTraits=1 по каждой расе; expression непустой у всех;
имя блока в dossier.expression == "EXPRESSION — NAME:" в portraitPrompt
```

🆕 Проверено на `_headbutt-warlords-path` (5 персонажей, вселенная `Warhammer 40,000`):

- **грот Shnyr** — канон стал франшизным: «small flat broad skull, heavy brow, huge oversized pointed ears,
  bulbous hooked nose, wide lipless mouth with small needle-sharp teeth no tusks, stringy thin neck,
  narrow bony shoulders, waist-high size, warty green fungal hide» (было: орк с обрезанным ростом —
  `jagged tusks, thick muscular neck, broad shoulders`);
- **орк** — грибная биология + нижние клыки + bull-thick neck/slab shoulders; **human** — baseline Imperial stock;
- `distinctTraits=1` по всем трём расам → **PASS**;
- выражения под характер: Vexx (имперский сержант-фанатик) → `PROUD_CONTEMPT`, Snag (буйный новичок Goff) →
  `FEROCIOUS_BATTLE_GRIN`, Krivach (ноб, иерархия) → `PROUD_CONTEMPT`, Burzok (варбосс, любит драку) →
  `FEROCIOUS_BATTLE_GRIN`, Shnyr (грот-бюрократ, считает зубы) → `CUNNING_GREEDY_SMIRK`;
- `UI==prompt`, `face intact`, `no tusks` (у не-орков) — 15/15 **PASS**;
- `summary` очищен: у Snag «glowing eyes» → «dark eyes», снят «diminutive» и дубина; у Burzok срезаны трофеи
  и починена пунктуация («…any space.»).
  Если у персонажа в лоре нет ни слова о виде — он остаётся без расы; нужен один **Re-roll look**
  (LLM назовёт вид один раз, дальше имя sticky и канон становится общим).

### 🆕 Логи волны 15

- `[appearance-dossier] expression re-picked for <name>: <KEY> — <reason>` — точечный выбор выражения;
-
`[appearance-dossier] species canon "<Race>" refreshed (stale/legacy cache) → applied to N character(s) of <gameNid> (universe=<label>)` —
само-лечение канона;
-
`[race-dossier] Shared species anatomy "<Race>" ready for <gameNid> (universe=<label>, rev=2, replaced stale/legacy canon)`;
- в логе ролла появился маркер выбора: `expression=<KEY>(character-fit)` или `(fallback)`;
- в итоговом логе роута — `expression=<NAME> [picked]`, если это был `pickExpression`.

### 🆕 Логи волны 14

- `Universe canon resolved for game creation { gameNid, universe, explicit }`
- `Universe canon backfilled for game { gameNid, universe }` (ленивый бэкфилл)
-

`[appearance-dossier] rolled a new look for <name> (seed=<hex8>, race=<Race>, universe=<label>, expression=<KEY>, species canon=shared|own, lore constraints=N, game=<gameNid>)`;

- `[appearance-dossier] <unit>: rerolled|snapshot|rolled (lang=…, race=…, universe=…, seed=…)`;
- `[appearance-dossier] species canon "<Race>" regenerated → applied to N character(s) of <gameNid> (universe=<label>)`;
- `[appearance-dossier] Attached N/M random-look dossier(s) during chapter generation (universe=<label>)`;
- `[race-dossier] Shared species anatomy "<Race>" ready for <gameNid> (universe=<label>)`;
- `[portrait-generate] <unit>: rerolled look (seed=…, universe=<label>) before image generation`;
- `[portrait-generate] <unit>: WxH (aspect …, want 1.333), N KB, prompt N chars (cached)`.

### 🆕 Логи волны 13

- `[race-dossier] Shared species anatomy "<Race>" ready for <gameNid>` — первый (и единственный) вызов на расу;
- `[race-dossier] cache write failed for <game>/<key>: …` — кэш не записался (нефатально);
- `[appearance-dossier] Appearance dossier translation failed — keeping English` / `… keeping previous display copy`;
- `[race-dossier] Race anatomy generation failed — continuing without shared canon` /
  `Race anatomy translation failed — keeping English`;
- `[portrait-generate] dossier refresh unavailable for <unit>: …` — освежение снапшота не удалось (нефатально).

---