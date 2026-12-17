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
| 🆕 `server/data/race-dossiers/<gameNid>.json` | 🆕 ОБЩАЯ анатомия вида (`RaceDossier` = `race` + `anatomy`, display-перевод) | Один канон на (игра, раса); строка `anatomy` дословно копируется в `raceTraits` каждого её персонажа; файл НЕ в графе модулей → `--watch` не рестартит сервер |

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

### 🆕 Генерация внешности (`handleGenerateAppearance`)

`CharactersPanel` хранит `appearanceByNid` — записи 🆕 `{ dossier, translated }` поверх БД-снапшота.
Видового канона в состоянии панели больше нет: общая анатомия приходит прямо в поле `raceTraits` досье.
`handleGenerateAppearance(unitNid, force?)` → `POST /appearance-dossier { gameNid, unitNid, force }` → обновляет map.
Кнопки в карточке: **Generate appearance** (если досье нет) / 🆕 **Re-roll look** (`force` — новый случайный ролл
внешности; характер и лор не меняются).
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

### Ранги оружия (`getUsableWeaponRanks`)

`wexp_gain[weapon] = [Usable, Starting Exp, Max Exp]`, Max всегда 251. Пороги (Lex Talionis / FE8):
| Ранг | E | D | C | B | A | S |
|------|---|---|---|---|---|---|
| Exp ≥ | 1 | 31 | 71 | 121 | 181 | 251 |
Показываются только usable-типы (`tuple[0]` truthy и `value > 0`), сортировка по value desc; `Default` пропускается.
Citizen может иметь `[0, 0, 251]` (0 вместо false) — трактуется как unusable.
---

## 🆕 AI-досье внешности: случайный ролл + общий канон расы + однострочный промпт

### 🆕 Семантика волны 13: что канон, а что ролл

Внешность **перестала быть постоянной**. Канон персонажа — характер/лор; всё визуальное рождается заново.
| Сущность | Поведение |
|----------|-----------|
| `characterIdea` (характер, лор, роль, класс) | **канон**, рероллом не трогается |
| Явные указания внешности в лоре | **жёсткие ограничения** ролла (см. `collectAppearanceConstraints`) |
| Лицо, волосы, глаза, тон кожи, телосложение, выражение, одежда, метки, снаряга, палитра | 🎲 **случайный ролл каждый
раз** |
| `race` (имя вида) | **sticky**: лор → прошлый снапшот → LLM один раз |
| `raceTraits` (видовая анатомия) | **общая для всей расы**: дословная копия канона `(игра, раса)` |
| Запись `appearanceDossier` на персонаже | **снапшот последнего ролла**, а не канон: нужен для отображения и
стабильного `promptHash` |
| Смена языка UI | только перевод снапшота (`translateDossierFields`), **лицо не меняется** |
| Прошлое досье при реролле | в промпт **не подаётся вообще** (кроме имени расы) |

### Структура (14 полей от LLM + 1 детерминированное)

`summary`, `race`, `raceTraits`, `face`, `expression`, `build`, `skin`, `hair`, `eyes`, `clothing`,
`accessories`, `distinctiveFeatures`, `palette`, `vibe` — генерирует LLM (structured output) по словесным
бюджетам (`.describe` схемы). Бюджеты плотные: промпт требует cluster-shading на 24–32 тона.

- `summary` — одно предложение ≤22 слов: раса + роль + самая заметная визуальная черта **этого ролла**;
- `race` — только имя вида (1–4 слова), 🆕 равно расе из лора/снапшота; `raceTraits` — 🆕 **дословная строка
  общего канона расы** (≤200 символов после клампа);
- `face` ≤26, `expression` ≤12 (взгляд/рот/эмоция, **без** позы — позу задаёт сервер), `build` ≤14, `eyes` ≤14;
- `skin` ≤30: база + уровень десатурации + диапазон значений + тон теней + тон хайлайтов + фактура;
- `hair` ≤22 (силуэт + кластеры тонов), `clothing` ≤26 (материалы, цвета, повреждения, лямки), `accessories` ≤16;
- `distinctiveFeatures` ≤26: **только** выпавшие в ролле (или предписанные лором) метки **и где они сидят**
  (бровь, скула, плечо), пятнами/кластерами; если ролл дал «no marks at all» — `none`;
- `palette` — **ровно 6 записей `#RRGGBB name`**, одна из них near-black контур + выпавший акцентный тон;
  все тона темнее/насыщеннее `#80A080`;
- `vibe` — 2–6 слов.
  🆕 **Детерминированный кламп** (`compactDossierFields`) режет по символьным потолкам на границах клауз;
  `palette` режется **только по границам записей** — hex-код никогда не рвётся. Перевод палитры отбрасывается,
  если в нём потерялись hex-коды. Старые досье на чтении не режутся — только при новом ролле.

### 🆕 Жёсткие ограничения из лора (`collectAppearanceConstraints`)

«Сохраняется только характер» ≠ «характер диктует лицо». Из лора берутся **только конкретные визуальные факты**:
| Источник | Правило отбора |
|----------|----------------|
| `physicalDescription` | целиком (это и есть указание внешности), обрезка до 700 символов |
| `inGameDescription`, `unitData.desc` | только предложения с `VISUAL_MARKER` (
hair/eyes/scar/tusk/skin/helmet/braids/jaw…) |
| `backstory`, `personality` | только предложения с `HARD_BODY_MARKER` — телесные факты (шрам, ожог, тату, отсутствующая
конечность, борода, лысина, татуировка, хромота…) |
Итог — до 12 дословных строк, дедуп по lowercase. Фильтры узкие и проверены на примерах:
«counts teeth as currency», «short temper», «missing supplies», «contemptuous of orks» ограничениями
**не становятся**; «one-eyed veteran», «a burn left mottling across his jaw», «shaved head and a brass nose ring» —
становятся. В промпте они идут блоком `LORE APPEARANCE CONSTRAINTS (HARD — these override the roll)`.
Если лор о внешности молчит — блок содержит `none: everything is free`.

### 🆕 RANDOM ROLL (`rollAppearance`)

Серверные таблицы `ROLL_TABLES` + криптослучайный seed:

```text
crypto.getRandomValues(Uint32Array(1)) → seedNum → mulberry32 PRNG → pick() по таблицам:
hairColor · hairShape · eyeColor · eyeSet · skinTone · skinTexture ·
faceShape · build · expression · wear · marks · gear · accent
→ 10 директив ("hair: jet black, greasy shoulder-length mane", "marks: no marks at all", …)
seed = seedNum.toString(16).padStart(8,"0")   // уходит в промпт как ROLL SEED и в лог
```

- `temperature: 1` (было 0.7), `model: "strong"`, `fnName: "genAppearanceDossier"`.
- 🆕 **`ROLL SEED` = nonce**: ключ per-call LLM-кэша и in-flight dedup считается от промпта, поэтому прошлый ролл
  физически не может быть возвращён повторно — каждый реролл реально новый.
- В промпте приоритеты заданы явно: `LORE CONSTRAINTS > SPECIES CANON > RANDOM ROLL > фантазия модели`;
  запрещён «дефолтный мрачный воин», автоматические шрамы и капюшоны.
- Для нечеловеческих видов ролл сдвигает тон/насыщенность **внутри биологии вида** (орк остаётся зеленокожим
  и клыкастым), а не превращает персонажа в человека.

### 🆕 Общий канон расы: `RaceDossier` (2 поля)

Волна 12 держала 9 полей (палитра, метки, волосы, глаза, кожа) и лочила «породу» всех орков мира.
Волна 13 оставляет **ровно одно общее** — строку видовой анатомии:

```text
server/ai/types/race-dossier.ts   RaceDossierSchema (2 поля): race, anatomy
server/ai/gen-race-dossier.ts     genRaceDossier (LLM, temperature 0.6) + ensureRaceDossier
                                  (идемпотентно: кэш → LLM → кэш, in-flight dedup, до-перевод)
server/ai/race-dossier-store.ts   дисковый кэш + СИНХРОННОЕ чтение (не менялся)
📁 server/data/race-dossiers/<gameNid>.json   { version, updatedAt, races: { <slug>: RaceDossierEntry } }
```

- `anatomy` — одна плотная строка ≤~28 слов: череп, челюсть, надбровье, уши, нос, зубы/клыки, шея и плечи,
  typical size + собственная шкура/кожа вида. **Запрещены**: индивидуальные шрамы, причёска, цвет глаз, одежда,
  палитра, характер, имена кланов.
- `raceKeyOf()` нормализует имя: `'Ork (Goff-blooded)' → 'ork'`, `'Orcs' → 'ork'`, `'Ork (Warboss)' → 'ork'`
  (alias-таблица orc/ork/ogryn/elf…). Подвиды делят канон, `Grot` — отдельный ключ.
- `RaceDossierEntry` = `{ race, key, dossier, translated?, lang?, updatedAt }`; запись атомарная (tmp+rename).
- 🆕 **Гарантия одинаковости**: канон уходит в промпт с требованием «copy VERBATIM into raceTraits», а после
  ответа модели поле **жёстко перезаписывается**: `compact.raceTraits = speciesTraitsFromCanon(canonEntry.dossier)`.
  Модель не может дать другой текст.
- 🆕 Перевод `raceTraits` тоже берётся из канона (`entry.translated.anatomy`), иначе строки разошлись бы по переводу.
- Один LLM-вызов на (игра, раса): пять орков главы = один вызов (`ensureRaceDossier` дедупит параллельные обращения).
- Старые файлы кэша совместимы: поле `anatomy` в них было, лишние поля игнорируются. Хочешь чистые каноны —
  удали папку `data/race-dossiers/`.
- 🆕 В промпт канон попадает **через поле `raceTraits` досье**, поэтому сборщику промпта кэш расы больше не нужен
  (`build-portrait-prompt.ts` не импортирует `race-dossier-store`), а `promptHash` стабилен между чтениями.

### 🆕 Освежение снапшота (`refreshDossierSnapshot`) — вместо `backfillDossierRace`

Никакого LLM. Вызывается в кэш-ветке `/appearance-dossier` и в `/portrait-manager/generate` **до хэширования**:

1. пустой `race` дозаливается из лора (`inferRaceForCharacter`, детерминированно);
2. 🆕 `raceTraits` **выравнивается по общему канону** расы из кэша (`getCachedRaceEntry`, синхронно) —
   старые персонажи подтягиваются к единой строке без перегенерации лица;
3. `portraitPrompt` пересобирается;
4. дозаполненные поля переводятся (1–2 строки), `raceTraits` — из перевода канона.
   Возвращает `{ dossier, changed, translatedPatch }`; `insertGame` только если `changed`.
   **Ни одно индивидуальное поле не перезаписывается** — новое лицо даёт только `force`/`reroll`.
   Если в лоре нет ни слова о виде и снапшота нет — расу назовёт LLM при первом ролле, дальше она sticky.

### 🆕 Однострочный `portraitPrompt` (`build-portrait-prompt.ts`)

**НЕ генерируется LLM.** Формат волны 13 — 🆕 **ОДНА СТРОКА сплошного текста**: без блоков, без лейблов
(`GRID:`/`FRAMING:`/`SUBJECT:` удалены), без переводов строк. Смысловые группы склеены через `; `,
лид-ины естественного языка (`the figure is …`, `species …`, `skin …`, `hair …`, `wearing …`,
`palette limited to …`, `lit by …`, `shaded with …`).

```text
<стиль из истории>; 6:5 landscape 1536x1280 canvas holding a 96x80 pixel sprite upscaled x16 nearest-neighbor
on one global aligned grid, every art pixel one solid flat 16x16 block of a single color, hard stair-step edges,
crisp blocky pixels only, no anti-aliasing, blur, gradients or dithering; extreme close-up bust filling the whole
frame, head centered horizontally at cols 24-72 with hair touching row 0, head about 62 of 80 rows tall, face about
46 cols wide, each eye about 9 cols at row 36, chin at row 60, neck rows 60-64, shoulder mass starting at row 64 and
spanning every column from 0 to 95 down to row 79 so column 0 and column 95 both carry shoulder pixels and the entire
bottom edge is chest and shoulders with zero background below row 64 on either side, flat background surviving only
in the two upper corners beside the hair, crop showing head neck and shoulders only; the figure is <summary>;
3/4 turn left, head slightly tilted, eyes wide open staring at the viewer, mouth shut, <expression>; <face>, <eyes>;
species <race>, <raceTraits>; skin <skin>; <distinctiveFeatures>, painted in small clusters, not scattered single
dots; hair <hair>; wearing <clothing>; <accessories>; palette limited to #RRGGBB name ×6; lit by <свет бакета>;
shaded with <тональный бюджет бакета>; background is one flat solid sage #80A080 (128,160,128) filling every
background pixel edge to edge, perfectly uniform and clean, all figure tones darker and more saturated than it;
clean unmarked image, no text, letters, signature, logo or border.
```

- Лимит `PORTRAIT_PROMPT_MAX_CHARS = 3200`; фикс-скелет ~1705 символов. Замерено: типовой ролл **2572** символа,
  худший случай (все поля на кламп-лимитах) **3055**, переводов строки **0**.
- Переполнение лечится бюджетом по весам (`SUBJECT 2.4 > SKIN 1.9 > RACE 1.5 > WEAR 1.2 > HAIR 0.9`,
  `PALETTE` не режется), затем снятием наименее весомых групп; фикс-канон никогда не урезается.
  Финальная страховка — `.replace(/\s+/g, " ")`, гарантия одной строки.
- 🆕 **Стиль-бакет** задаёт строку стиля, свет, тональный бюджет и чернильный тон: grimdark — жёсткий key
  слева-сверху, chiaroscuro, 24–32 тона / 6–8 на материал, рваный тонкий контур; comedic — мягкий свет,
  14–20 тонов / 3–5; sci-fi — cyan rim; noir — low key; cozy — тёплый bounce; epic — золотой rim.
  Порядок бакетов: `comedic → grimdark → sci-fi → noir → cozy → epic`; сначала `game.tone`, при отсутствии
  совпадений — `worldName + worldDescription`, иначе дефолт «16-bit fantasy».
  Технический канон (96×80, ×16, 1536×1280, 6:5, крупняк с плечами на всю ширину) от истории НЕ зависит.
- 🆕 **Палитра — детерминированный hex-движок**: записи `#RRGGBB name` из досье, при нехватке — имена цветов из
  `skin`/`clothing`/`hair` через таблицу `COLOR_NAMES`; дедуп по каналовой дистанции (<14), обязательный near-black
  тон, добор нейтральными до 4, потолок 6. Палитры канона расы больше нет — она не участвует.
- 🆕 **Отталкивание от ключа**: любой тон ближе 46 единиц к `#80A080` итеративно затемняется (×0.78) —
  кейинг не сможет «выесть» кожу/одежду зеленокожих.
- 🆕 **Фон-ключ — шалфейный #80A080 (128,160,128) НАПРЯМУЮ** (`GENERATION_KEY_HEX`): точный COLORKEY движка.
  Серверный кейинг (`optimize-portrait-png.ts`) сеется от доминирующего цвета кромки и всегда пишет точный #80A080;
  правок bake не требуется (шалфей остаётся доминирующим цветом кромки, пустых нижних строк нет, плечи — связная масса).
- 🆕 Контекст `gameNid` / `raceDossier` **принимается и игнорируется** (совместимость вызовов) — благодаря этому
  `db/games.ts` и `create-next-chapter.ts` править не пришлось.
  ⚠️ Смена канона промпта меняет `promptHash` → старые кэш-превью в `data/generated-portraits/` штатно помечаются
  `stale` (янтарная подсказка «Generate portrait» в карточке).

### Авто-обновление промптов (без Re-roll)

Поскольку сборка чистая и дешёвая, промпт **пересчитывается при каждом чтении**:

- `server/db/games.ts`: `normalizeGameDossiers(game)` в `getGameByNid` и `getAllGames` — 🆕 без обращения к кэшу
  расы (общая анатомия уже лежит в `raceTraits`), только стиль истории + поля досье;
- `server/routes/appearance-dossier.ts`: `refreshDossierSnapshot` (раса + общая анатомия + пересборка промпта)
  и `insertGame` только при реальных изменениях;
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

### Кнопки в карточке (Generate appearance / Re-roll look)

`POST /appearance-dossier { gameNid, unitNid, targetLanguage?, force?, reroll?, forceRace? }`:

- Язык перевода по умолчанию = `characterIdea_translated_lang` (язык лора).
- Нет снапшота → новый ролл (LLM).
- 🆕 `force=true` (или `reroll=true`) → **новый ролл с нуля**: прошлое досье игнорируется, seed новый,
  имя расы берётся из снапшота (sticky), `raceTraits` — из общего канона.
- Снапшот + тот же язык → отдаём как есть, только освежение расы/анатомии/промпта (**без LLM**).
- Снапшот + другой язык → 🆕 только перевод снапшота (`translateDossierFields`), лицо не меняется.
- 🆕 `forceRace=true` → новый **общий канон анатомии расы** и применение его ко **ВСЕМ** персонажам этой расы
  в игре (индивидуальная внешность не трогается) — этим же делается миграция старых досье.
- Ответ:
  `{ success, cached, rerolled, seed?, dossier, dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled }`.

### Отображение в карточке

Секция **«Appearance (AI)»** (`Palette` иконка):

- 🆕 Пояснение сверху: это снапшот последнего случайного ролла; характер и лор каноничны, жёстко соблюдаются
  только явные указания внешности из лора, остальное перерождается кнопкой **Re-roll look**.
- `DossierRow` для каждого поля, порядок: Summary → Race → Species anatomy → Face → Expression →
  Build → Skin → Hair → Eyes → Clothing/Armor → Accessories → Distinctive features → Palette → Vibe
  (перевод основным текстом, английский под спойлером).
- 🆕 **Palette со свотчами** (`PaletteRow`): hex-квадратики строятся из EN-канона (hex не переводится),
  подпись — имя цвета, ниже обычная строка с переводом.
- 🆕 **Спойлер «Species canon» и кнопка «Generate species» УДАЛЕНЫ**: видовая анатомия видна строкой
  «Species anatomy» и общая для всей расы; отдельный UI для канона не нужен (есть API `forceRace`).
- 🆕 **Portrait prompt скрыт спойлером** с заголовком «Portrait prompt (EN — one line, N chars)»; внутри —
  одна строка с `break-words` и `max-h-48 overflow-y-auto`. При переоткрытии модалки спойлер снова свёрнут.
- Рядом кнопки **Copy prompt** + **Generate portrait** + 🆕 **Re-roll look** (иконка `Dices`; title поясняет,
  что характер/лор не меняются, а прошлый облик отбрасывается).
- Если досье нет: описание + кнопка **Generate appearance** (`Wand2`) + спиннер (`Loader2`).
- 🆕 При смене `portraitPrompt` (новый ролл) модалка сбрасывает превью и ставит `stale`, поллинг корректно
  обрабатывает `status: "idle"` (job исчез после рестарта или промпт сменился).

### Копирование промпта

Кнопка **Copy prompt** копирует **английский канон** `portraitPrompt` (детерминированный, одна строка),
**не раскрывая спойлер**; фидбек «Copied» ~1.5 с. Переведённый промпт в списке полей не показывается.

### 🆕 Генерация изображения портрета (кнопка Generate portrait)

```text
CharacterDetailModal «Generate portrait»
▼ POST /portrait-manager/generate { gameNid, unitNid, reroll? }
server/routes/portrait-manager-generate.ts
1. getGameByNid → character → appearanceDossier (без досье и без reroll → 400 «Generate appearance first»)
2. 🆕 reroll:true → genAppearanceDossier (новый случайный ролл, knownRace из снапшота) + insertGame
3. 🆕 refreshDossierSnapshot: раса из лора (без LLM) + raceTraits из общего канона + пересборка промпта;
если что-то изменилось — insertGame ДО хэширования
4. buildPortraitPrompt(dossier, { tone, worldName, worldDescription })  ← промпт СЕРВЕРОМ, одна строка
5. fetch http://127.0.0.1:5000/v1/images/generations  (Mantella proxy → Qwen в браузере, Playwright)
body: { prompt: "Generate an image.\n\n<промпт>", model: "qwen-image", n:1, size:"1536x1280" }
// прокси size игнорирует — аспект и грид задаёт промпт
6. b64_json → bytes; если не PNG → imagescript decode→encode (PNG)
7. job-кэш: memory Map + data/generated-portraits/<game>__<unit>.png/.json (promptHash)
8. Дедуп: если job уже running → { running:true } (второй запрос в Qwen НЕ шлётся)
▼ ответ { imageBase64, width, height }
CharacterDetailModal: превью + «Save & assign»
▼ POST /portrait-manager/add (metadata из досье, species = dossier.race) → POST /portrait-manager/assign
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

### 🆕 Миграция старых досье (`forceRace` bulk)

Старые досье (11 полей, без `race`/`raceTraits`) приводятся к новой схеме **без смены лица**, в три фазы:

```text
A. для каждого персонажа без расы → POST /appearance-dossier { force:false }
   (refreshDossierSnapshot выводит расу из лора, LLM не вызывается)
B. один POST /appearance-dossier { forceRace:true } на каждую расу (представитель — любой её персонаж)
   → новый канон анатомии + применение ко ВСЕМ персонажам этой расы в игре
C. проверка: GET /games/:nid → у всех персонажей расы raceTraits идентичен (distinctTraits = 1)
```

Проверено на `_headbutt-warlords-path` (5 персонажей): `human` — Vexx (183 симв.), `ork` — Snag/Krivach/Burzok
(184 симв., подвиды `Ork (Nob)` / `Ork (Warboss)` сохранились в `race`), `grot` — Shnyr (200 симв.).
Все три расы — `PASS`, `distinctTraits=1`. Строка длиной ровно 200 — не обрезка: кламп режет по границе запятой
(≤198), значит исходник был в пределах бюджета и вернулся целиком.
Если у персонажа в лоре нет ни слова о виде — он остаётся без расы; нужен один **Re-roll look**
(LLM назовёт вид один раз, дальше имя sticky и канон становится общим).

### 🆕 Логи волны 13

- `[race-dossier] Shared species anatomy "<Race>" ready for <gameNid>` — первый (и единственный) вызов на расу;
- `[race-dossier] cache write failed for <game>/<key>: …` — кэш не записался (нефатально);
-
`[appearance-dossier] rolled a new look for <name> (seed=…, race=…, species canon=shared|own, lore constraints=N, game=…)`;
- `[appearance-dossier] <unit>: rerolled|snapshot|rolled (lang=…, race=…, seed=…)`;
- `[appearance-dossier] species canon "<Race>" regenerated → applied to N character(s) of <gameNid>`;
- `[appearance-dossier] Attached N/M random-look dossier(s) during chapter generation`;
- `[portrait-generate] <unit>: rerolled look (seed=…) before image generation`;
- `[portrait-generate] dossier refresh unavailable for <unit>: …`;
- `[portrait-generate] <unit>: WxH (aspect …, want 1.200), N KB, prompt N chars (cached)`.

---