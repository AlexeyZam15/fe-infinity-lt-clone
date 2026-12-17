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
| 🆕 `server/data/race-dossiers/<gameNid>.json` | Видовые каноны рас мира (RaceDossier + display-перевод) | Один канон на расу, общий для всех её персонажей; файл НЕ в графе модулей → `--watch` не рестартит сервер |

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

### 🆕 Генерация досье внешности (`handleGenerateAppearance`)

`CharactersPanel` хранит `appearanceByNid` — записи `{ dossier, translated, raceDossier, raceTranslated }`
поверх БД-снапшота (видового канона расы на персонаже в БД нет, он живёт в кэше мира).
`handleGenerateAppearance(unitNid, force?, forceRace?)` → `POST /appearance-dossier` → обновляет map.
Кнопки в карточке: **Generate appearance** (если досье нет) / **Regenerate** (`force` — перерождает досье персонажа) /
🆕 **Generate species / Regenerate species** (`forceRace` — только видовой канон, досье персонажа не трогается).

🆕 **Ленивая дозаливка при открытии карточки:** если у персонажа есть досье, но в состоянии панели нет канона расы,
панель один раз шлёт идемпотентный `POST /appearance-dossier { force:false }` (`appearanceEnsuredRef` guard от циклов).
Сервер выводит расу из лора без LLM и подтягивает канон из кэша; LLM вызывается только если канона расы ещё нет.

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
В карточке строка Race показывает `appearanceDossier.race` (канон), `inferRace` — fallback; `species` в метаданных
сохраняемого портрета тоже берётся из канона досье.

### Ранги оружия (`getUsableWeaponRanks`)

`wexp_gain[weapon] = [Usable, Starting Exp, Max Exp]`, Max всегда 251. Пороги (Lex Talionis / FE8):
| Ранг | E | D | C | B | A | S |
|------|---|---|---|---|---|---|
| Exp ≥ | 1 | 31 | 71 | 121 | 181 | 251 |
Показываются только usable-типы (`tuple[0]` truthy и `value > 0`), сортировка по value desc; `Default` пропускается.
Citizen может иметь `[0, 0, 251]` (0 вместо false) — трактуется как unusable.
---

## 🆕 AI-досье внешности: `appearanceDossier` + видовой канон расы + детерминированный portrait prompt

### Назначение

🆕 **Плотное** визуальное описание персонажа **по мнению нейросети** — для понимания как он выглядит
и для генерации подходящего портрета. Не путать с `portraitMetadata` (метаданные конкретной картинки).

### Структура (14 полей от LLM + 1 детерминированное)

`summary`, 🆕 `race`, 🆕 `raceTraits`, `face`, 🆕 `expression`, `build`, `skin`, `hair`, `eyes`, `clothing`,
`accessories`, `distinctiveFeatures`, `palette`, `vibe` — генерирует LLM (structured output) по словесным
бюджетам (`.describe` схемы). Волна 12 подняла бюджеты: промпт требует cluster-shading на 24–32 тона,
поэтому прежнего «≤12 слов» недостаточно.

- `summary` — одно предложение ≤22 слов: раса + роль + самая заметная визуальная черта;
- `race` — только имя вида (1–4 слова), ключ общего канона расы; `raceTraits` — видовая анатомия ≤24 слов;
- `face` ≤26, `expression` ≤12 (взгляд/рот/эмоция, **без** позы — позу задаёт сервер), `build` ≤14, `eyes` ≤14;
- `skin` ≤30: база + уровень десатурации + диапазон значений + тон теней + тон хайлайтов + фактура;
- `hair` ≤22 (силуэт + кластеры тонов), `clothing` ≤26 (материалы, цвета, повреждения, лямки), `accessories` ≤16;
- `distinctiveFeatures` ≤26: метки **и где они сидят** (бровь, скула, плечо), пятнами/кластерами, не точками;
- `palette` — **ровно 6 записей `#RRGGBB name`**, одна из них near-black контур; все тона темнее/насыщеннее `#80A080`;
- `vibe` — 2–6 слов.
  🆕 **Детерминированный кламп** (`compactDossierFields`) режет по символьным потолкам на границах клауз;
  `palette` режется **только по границам записей** — hex-код никогда не рвётся. Перевод палитры отбрасывается,
  если в нём потерялись hex-коды. Старые досье на чтении не режутся — только по **Regenerate**.

### 🆕 Видовой канон расы: `RaceDossier`

Один LLM-вызов на **(мир, раса)**, дальше — кэш. Все орки мира рисуются одной породой, а не случайными мутантами.

```text
server/ai/types/race-dossier.ts   RaceDossierSchema (9 полей):
race, summary, anatomy, skin, hair, eyes, marks, palette, renderNotes
server/ai/gen-race-dossier.ts     genRaceDossier (LLM) + ensureRaceDossier (идемпотентно, in-flight dedup)
server/ai/race-dossier-store.ts   дисковый кэш + СИНХРОННОЕ чтение для DB-read path
📁 server/data/race-dossiers/<gameNid>.json   { version, updatedAt, races: { <slug>: RaceDossierEntry } }
```

- `raceKeyOf()` нормализует имя: `'Ork (Goff-blooded)' → 'ork'`, `'Orcs' → 'ork'` (alias-таблица orc/ork/ogryn/elf…).
- `RaceDossierEntry` = `{ race, key, dossier, translated?, lang?, updatedAt }`; запись атомарная (tmp+rename).
- Кэш читается **синхронно** (`getCachedRaceDossier`) — поэтому `normalizeGameDossiers` остаётся чистым и
  дешёвым, а промпт при чтении БД совпадает с промптом при генерации (`promptHash` стабилен).
- Смена языка до-переводит канон **без** повторной генерации; `forceRace` — принудительная перегенерация.
- В промпт канон входит блоком `RACE:` **перед** SKIN/HAIR/WEAR, с явной оговоркой
  «individual traits below override these species defaults».

### 🆕 Ленивая дозаливка расы (`backfillDossierRace`)

Старые досье в БД имеют 11 полей и не знают про `race`. Чтобы не перерождать всё досье ради расы:

1. `race` выводится из лора **детерминированно** (`inferRaceForCharacter`, без LLM);
2. `ensureRaceDossier` берёт канон из кэша или генерирует (1 вызов на расу);
3. пустой `raceTraits` заполняется анатомией+кожей канона;
4. промпт пересобирается уже с блоком `RACE`; дозаполненные поля переводятся (1–2 строки).

**Ни одно существующее поле досье не перезаписывается** — только пустые. Вызывается в кэш-ветке
`/appearance-dossier` и в `/portrait-manager/generate` **до хэширования промпта** (с `insertGame`).
Если в лоре нет ни одного слова о виде — раса останется пустой, её назовёт LLM по **Regenerate**.

### Детерминированный `portraitPrompt` (`build-portrait-prompt.ts`)

**НЕ генерируется LLM**; лимит 🆕 `PORTRAIT_PROMPT_MAX_CHARS = 3200` (фикс-скелет ~1650 символов + динамика ~1000).
Скелет (волна 12):

```text
<СТРОКА СТИЛЯ — ИЗ ИСТОРИИ>                 ← бакет по tone → worldName/worldDescription → дефолт

GRID: 6:5 landscape, 1536x1280, a 96x80 sprite upscaled x16 nearest-neighbor. One global aligned grid,
every art pixel is one solid 16x16 square block of a single flat color, hard stair-step edges, crisp blocky pixels only.

FRAMING: extreme close-up bust, figure fills the whole frame. Head centered horizontally at cols 24-72, hair touches row 0.
Head ~62 of 80 rows tall, face ~46 cols wide, each eye ~9 cols, eyes at row ~36, chin at row ~60, neck rows 60-64.
Shoulder mass starts at row 64 and spans EVERY column from 0 to 95 down to row 79: column 0 and column 95 both contain
shoulder pixels, the entire bottom edge is chest and shoulders, zero background below row 64 on either side.
Flat background survives only in the two upper corners beside the hair. Crop shows head, neck and shoulders only.

SUBJECT: <summary>, 3/4 turn left, head slightly tilted, eyes wide open staring at the viewer, mouth shut, <expression>.
         <face>, <eyes>.
RACE:    <видовой канон расы или raceTraits>; individual traits below override these species defaults.
SKIN:    <skin>; <distinctiveFeatures>, painted in small clusters, not scattered single dots.
HAIR:    <hair>
WEAR:    <clothing>; <accessories>
LIGHT:   <из бакета стиля>
SHADING: <из бакета стиля: тона total / на материал / характер контура>
PALETTE: #RRGGBB name ×6
BG: one flat solid sage #80A080 (128,160,128) fills every background pixel edge to edge, perfectly uniform and clean;
figure tones darker and more saturated than the background.
Clean unmarked image, no text, no letters, no signature, no logo, no border.
```

🆕 **Стиль-бакет задаёт не только строку стиля, но и `LIGHT`, `SHADING` и чернильный тон**: grimdark — жёсткий
key слева-сверху, chiaroscuro, 24–32 тона / 6–8 на материал, рваный тонкий контур; comedic — мягкий свет,
14–20 тонов / 3–5 на материал; sci-fi — cyan rim; noir — low key; cozy — тёплый bounce; epic — золотой rim.
Порядок бакетов прежний: `comedic → grimdark → sci-fi → noir → cozy → epic`; сначала `game.tone`,
при отсутствии совпадений — `worldName + worldDescription`, иначе дефолт «16-bit fantasy».
Технический канон (96×80, ×16, 1536×1280, 6:5, крупняк с плечами на всю ширину) от истории НЕ зависит.
Переполнение лечится бюджетом по весам (SUBJECT > SKIN > RACE > WEAR > HAIR, PALETTE не режется) — фикс-канон
никогда не урезается.

🆕 **Палитра — детерминированный hex-движок**: записи `#RRGGBB name` из досье и канона расы, при нехватке —
имена цветов из `skin`/`clothing`/`hair` через таблицу `COLOR_NAMES`; дедуп по каналовой дистанции (<14),
обязательный near-black тон, добор нейтральными до 4, потолок 6.
🆕 **Отталкивание от ключа**: любой тон ближе 46 единиц к `#80A080` итеративно затемняется (×0.78) —
кейинг не сможет «выесть» кожу/одежду зеленокожих.

🆕 **Фон-ключ — шалфейный #80A080 (128,160,128) НАПРЯМУЮ** (`GENERATION_KEY_HEX`): точный COLORKEY движка.
Серверный кейинг (`optimize-portrait-png.ts`) сеется от доминирующего цвета кромки и всегда пишет точный #80A080.
Новый FRAMING с ним совместим и **не требует правок bake**: шалфей остаётся доминирующим цветом кромки
(~200 проб из 352 против ~130 плечевых), пустых нижних строк нет → bottom-trim/pin-to-bottom становятся no-op,
24–32 тона ≪ palette-snap 256, плечи — связная масса (не «остров»), поэтому снятие водяного знака их не трогает.

⚠️ Смена канона промпта меняет `promptHash` → старые кэш-превью в `data/generated-portraits/` штатно помечаются
`stale` (янтарная подсказка «Generate portrait» в карточке).

### Авто-обновление промптов (без Regenerate)

Поскольку сборка чистая и дешёвая, промпт **пересчитывается при каждом чтении**:

- `server/db/games.ts`: `normalizeGameDossiers(game)` в `getGameByNid` и `getAllGames` — 🆕 передаёт `game.nid`,
  чтобы сборщик синхронно взял видовой канон расы из кэша;
- `server/routes/appearance-dossier.ts`: `backfillDossierRace` (раса + канон + пересборка промпта) + `insertGame`
  при каждом обращении (кэш и fresh);
- `server/routes/portrait-manager-generate.ts`: дозаливка расы **до** хэширования, затем сборка промпта сервером,
  **игнорируя** любой клиентский промпт.

### Хранение на Character

```typescript
appearanceDossier?: AppearanceDossier;              // канон (английский), 14 полей + portraitPrompt
appearanceDossier_translated?: Partial<AppearanceDossier>;  // display-only перевод (без prompt)
appearanceDossier_lang?: string;                    // язык перевода
```

🆕 `race` / `raceTraits` / `expression` в клиентском типе **опциональны** — у старых досье их нет до дозаливки.
Видовой канон расы на персонаже **не хранится**: он в `data/race-dossiers/<gameNid>.json` и приходит в ответе API.

### Генерация при создании главы

`attachAppearanceDossiers` вызывается в `create-next-chapter.ts` **ДО** `savePendingChapter`
(чтобы pending-кэш уже содержал досье и при resume они не перегенерировались).
Параллельно (`Promise.allSettled`), нефатально: упавший персонаж остаётся без досье.
Персонажи с уже существующим досье пропускаются (идемпотентно).
🆕 В контекст передаётся `gameNid`: после досье генерируются видовые каноны всех новых рас
(один вызов на расу) и промпты пересобираются уже с блоком `RACE`.

### Кнопки в карточке (fallback / Regenerate / Species)

`POST /appearance-dossier { gameNid, unitNid, targetLanguage?, force?, forceRace? }`:

- Язык перевода по умолчанию = `characterIdea_translated_lang` (язык лора).
- Идемпотентно: при том же языке и `force=false` LLM досье не вызывается (но раса дозаливается).
- `force=true` — перегенерация 14 визуальных полей персонажа;
- 🆕 `forceRace=true` — перегенерация только видового канона расы.
- Ответ: `{ success, cached, dossier, dossierTranslated, raceDossier, raceDossierTranslated, raceBackfilled }`.

### Отображение в карточке

Секция **«Appearance (AI)»** (`Palette` иконка):

- `DossierRow` для каждого поля, порядок: Summary → 🆕 Race → 🆕 Species anatomy → Face → 🆕 Expression →
  Build → Skin → Hair → Eyes → Clothing/Armor → Accessories → Distinctive features → Palette → Vibe
  (перевод основным текстом, английский под спойлером).
- 🆕 **Palette со свотчами** (`PaletteRow`): hex-квадратики строятся из EN-канона (hex не переводится),
  подпись — имя цвета, ниже обычная строка с переводом.
- 🆕 **Спойлер «Species canon — <race>»**: видовой канон (Species / Overview / Anatomy / Species skin / hair / eyes /
  marks / Species palette / Must stay readable) + кнопка **Generate species / Regenerate species** (`forceRace`)
  и пояснение про кэш `data/race-dossiers/`. Кнопка **не** перерождает досье персонажа.
- **Portrait prompt по умолчанию СКРЫТ спойлером** `<details>`; при переоткрытии модалки спойлер снова свёрнут.
  Рядом кнопки **Copy prompt** + **Generate portrait** + **Regenerate** (title поясняет, что Regenerate
  перерождает всё досье, а для расы есть отдельная кнопка).
- Если досье нет: описание + кнопка **Generate appearance** (`Wand2`) + спиннер (`Loader2`).

### Копирование промпта

Кнопка **Copy prompt** копирует **английский канон** `portraitPrompt` (детерминированный),
**не раскрывая спойлер**; фидбек «Copied» ~1.5 с. Переведённый промпт в списке полей не показывается.

### 🆕 Генерация изображения портрета (кнопка Generate portrait)

```text
CharacterDetailModal «Generate portrait»
▼ POST /portrait-manager/generate { gameNid, unitNid }
server/routes/portrait-manager-generate.ts
1. getGameByNid → character → appearanceDossier (без досье → 400 «Generate appearance first»)
2. 🆕 backfillDossierRace: раса из лора (без LLM) + ensureRaceDossier (кэш → LLM) + persist,
   если что-то дозаполнилось — insertGame ДО хэширования
3. buildPortraitPrompt(dossier, { tone, worldName, worldDescription, gameNid })  ← промпт СЕРВЕРОМ
4. fetch http://127.0.0.1:5000/v1/images/generations  (Mantella proxy → Qwen в браузере, Playwright)
   body: { prompt: "Generate an image.\n\n<промпт>", model: "qwen-image", n:1, size:"1536x1280" }
   // прокси size игнорирует — аспект и грид задаёт промпт
5. b64_json → bytes; если не PNG → imagescript decode→encode (PNG)
6. job-кэш: memory Map + data/generated-portraits/<game>__<unit>.png/.json (promptHash)
7. Дедуп: если job уже running → { running:true } (второй запрос в Qwen НЕ шлётся)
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

### 🆕 Логи волны 12

- `[race-dossier] Generated species canon "<Race>" for <gameNid>` — первый (и единственный) вызов на расу;
- `[race-dossier] Species canons ensured for N race(s)` — массовая генерация на этапе главы;
- `[race-dossier] cache write failed for <game>/<key>: …` — кэш не записался (нефатально);
- `[appearance-dossier] dossier for <unit> (lang=…, cached=…, race=…, backfilled=true|false)`;
- `[portrait-generate] <unit>: race backfilled → <Race> (canon ready|absent)`;
- `[portrait-generate] <unit>: WxH (aspect …, want 1.200), N KB, prompt N chars (cached)`.

---