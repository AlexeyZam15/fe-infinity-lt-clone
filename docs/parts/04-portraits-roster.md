## 🎨 Портреты: конвейеры и class icons

### Конвейер 1: Генерация портретов (build-time)

```text
1️⃣ ИСТОЧНИК ПРАВДЫ (TypeScript, человекочитаемый)
📄 server/portrait-processing/all-portrait-options.ts (114 KB)
└─ Массив PortraitMetadata[]: originalName, gender, age, species, skinColor, hairColor,
   eyeColor, vibe, clothing, headgear, accessories, distinctiveFeatures,
   blinkingOffset, smilingOffset
        │
        ▼ OpenAI Embeddings API
2️⃣ CHECKPOINT (кэшированные AI-метаданные)
📄 server/data/portrait-checkpoints/portrait-metadata.json (125 KB)
        │
        ▼ Векторизация через create-embedding.ts
3️⃣ SEED DATA (исходные векторы в git)
📁 server/vector-db/seed-data/portraits-{male,female}.json
        │
        ▼ Копируются в data/ при старте
4️⃣ RUNTIME DATA (рабочие копии для similarity search)
📁 server/vector-db/data/ → in-memory storage (vector-store.ts)
```

### Конвейер 2: Runtime resolution (при запросе портрета)

```text
GET /portraits/Snirk.png?unitNid=Snirk&project=_spore-to-warlord.ltproj&v=1733525443210
        ▼
server/routes/get-portrait.ts
1. Резолв через units.json ЗАПРОШЕННОГО проекта (?project=) → { nid: "Snirk", portrait_nid: "orc_portrait_gba" }
   (если project не передан или юнита там нет — фоллбэк-скан остальных проектов)
2. Поиск PNG: 🥇 запрошенный проект → 🥈 server/assets/portraits/ (библиотека) → 🥉 другие *.ltproj
3. Чтение PNG header → детект атласа (width/height > crop-области)
4. Серверный кроп imagescript: 128×112 → 96×80 (левый верхний угол)
5. Single-frame PNG + ETag (mtime + размер + хэш пути файла) + Last-Modified
```

**Почему так:** Lex Talionis использует атласы 128×112 (main, blink, talk, smile), но показывает область 96×80 из
левого верхнего угла. Сервер повторяет это кропом, чтобы сайт показывал ровно то же, что и игра.

**🆕 Project-scoped резолв (фикс «залипшего» портрета):** раньше и резолв `unitNid`, и поиск PNG сканировали
**все** `*.ltproj` и брали **первое совпадение**. Если в другом проекте лежала старая копия того же имени
(например `Goblin.png`), она перекрывала свежую копию нужной игры — страница показывала старое лицо, хотя
менеджер и LT Maker показывали новое, а Ctrl+F5 / рестарт не помогали (сервер реально отдавал чужой файл).
Теперь клиент шлёт `?project=<directory>`, сервер резолвит `units.json` и ищет PNG **сначала в этом проекте**,
потом в библиотеке, и только потом в чужих проектах. ETag дополнительно солится хэшем пути файла, чтобы разные
копии одного имени не давали одинаковый ETag (ложный 304).

### 🆕 Каноническая карта атласа 128×112 (GBA FE / Lex Talionis)

Единый источник правды по регионам — используется в `PORTRAIT_ATLAS_LAYOUT_SPEC`
(`server/ai/gen-appearance-dossier.ts`), в `AtlasMap` (клиент) и в `auto-frame-portrait.ts`.
Нумерация совпадает со схемой пользователя.

| # | Регион | Размер | Offset (x,y) | Назначение |
|---|--------|--------|--------------|------------|
| 1 | main | 96×80 | (0,0) | Главный портрет (голова+плечи), эталон геометрии/палитры; глаза открыты, рот закрыт |
| 2 | mini | 32×32 | (96,0) | Мини-портрет (иконка головы) |
| 3 | eyes half-closed | 32×16 | (96,32) | Полузакрытые глаза (blink frame 1) |
| 4 | eyes closed | 32×16 | (96,48) | Закрытые глаза (blink frame 2) |
| 5 | default mouth | 32×16 | (96,64) | Рот по умолчанию (закрытый, не говорит) |
| 6 | talk + smile | 3× 32×16 | (0,80),(32,80),(64,80) | Разговор **с улыбкой**: открытый → полузакрытый → закрытый рот |
| 7 | talk neutral | 3× 32×16 | (0,96),(32,96),(64,96) | Разговор **без улыбки**: открытый → полузакрытый → закрытый рот |
| — | unused | 32×32 | (96,80) | Не используется (плоский фон) |

Регионы 3–7 — это 32×16 патчи, которые движок приклеивает поверх main-фрейма (глаза для 3–4, рот для 5–7),
поэтому глаза/рот в них рисуются в той же позиции/масштабе/палитре, что и на главном портрете (копии 1:1, без зума).
`blinkingOffset`/`smilingOffset` в `PortraitMetadata` — это **место назначения** патча на main-фрейме
(куда клеить), а не координаты источника в атласе.

**Фон / colorkey:** весь фон атласа — ровно один плоский цвет **RGB(128,160,128) / #80A080** (шалфейный), opaque.
Это `COLORKEY` движка (`lt-maker-fork/app/constants.py`) — он становится прозрачным в игре; сервер нормализует фон
библиотеки к нему (`replace-background-color-in-portraits.ts`). 🆕 **Color-key safety:** ни один пиксель персонажа
(кожа/волосы/глаза/одежда/оружие/контур/тени) не должен равняться фоновому RGB или попадать в ±12 по каналам —
иначе эти пиксели исчезнут в игре (дыры в лице/теле). Для зелёнокожих рас кожа заметно насыщеннее фона
(лайм-хайлайты светлее/желтее, тени темнее). Края — жёсткие пиксельные ступени, без anti-alias-ореолов.

### Конвейер 3: Class icons — лица дженериков (как в движке)

У дженериков **нет `portrait_nid`.** Движок (`lt-maker-fork/app/engine/icons.py::get_portrait`) берёт им
**иконку класса** из `resources/icons80`:

```python
# icons.py (упрощённо)
image = RESOURCES.portraits.get(unit.portrait_nid)
if not image:  # Generic class portrait
    klass = DB.classes.get(unit.klass)
    image = RESOURCES.icons80.get(klass.icon_nid)
    image = engine.subsurface(image.image, (klass.icon_index[0] * 80, klass.icon_index[1] * 72, 80, 72))
```

Сервер повторяет это в `get-portrait.ts` (ветка `?klass=`):

```text
GET /portraits/_class.png?klass=Soldier&project=_x.ltproj&v=T
1. loadClassIcons(project): classes.json → Map<nid, {icon_nid, icon_index}>; кэш по mtime файла
2. findClassIconFile: скан ВСЕХ *.ltproj (запрошенный проект — первым) → resources/icons80/<icon_nid>.png
3. Кроп imagescript: (icon_index[0]*80, icon_index[1]*72, 80, 72); единичная иконка ≤80×72 с индексом (0,0) — как есть
4. ETag + 304 + no-cache (общая servePng с обычными портретами); не найдено → прозрачный 1×1 (404)
```

- Именование листов: `Generic_Portrait_<ClassNid>` (`class_import.py`: `icon_nid = 'Generic_Portrait_%s' % nid`).
  **Имена могут содержать пробелы/скобки** — например, Mage имеет `icon_nid: "Generic_Portrait_Mage (1)"`; имя файла
  используется как есть (encodeURIComponent только в URL).
- Клиент строит URL через `classPortraitUrl(klass, game.directory, sessionVersion)` из `unit-display.ts`.
- ⚠️ `server/assets/generic-portraits/` (`Man1..3`, `OldMan1`, `Woman1..2`) — это портреты **жителей** (villager
  dialogues), а НЕ лица классов. Лица дженериков — только icons80.

### Приоритет имён портретов на клиенте (CharactersPanel.tsx)

```typescript
// 🆕 projectDirectory привязывает резолв units.json и поиск PNG к конкретной игре —
// чужая старая копия того же имени в другом *.ltproj больше не перекрывает свежую.
function createGetPortraitUrl(sessionVersion: number, projectDirectory: string) {
  return function getPortraitUrl(character: Character): string {
    const unitNid = character.unitData?.nid || character.characterIdea?.firstName || "";
    const portraitName =
      character.unitData?.portrait_nid ||           // 1. Источник правды (после гидратации — живой units.json)
      character.characterIdea?.firstName ||          // 2. Fallback по имени персонажа
      character.portraitMetadata?.originalName ||    // 3. Fallback из AI БД
      character.unitData?.nid ||                     // 4. Последний fallback
      "Unknown";
    const base = window.location.protocol === "file:" ? "http://localhost:8000" : "";
    return `${base}/portraits/${encodeURIComponent(portraitName)}.png` +
      `?unitNid=${encodeURIComponent(unitNid)}` +
      `&project=${encodeURIComponent(projectDirectory)}` +
      `&v=${sessionVersion}`;
  };
}
// useMemo(() => createGetPortraitUrl(sessionVersion, game.directory), [sessionVersion, game.directory])
```

**`?unitNid=`** — сервер читает `units.json` и находит реальное имя файла, если клиентская БД устарела.
**🆕 `?project=`** — сервер резолвит `units.json` и ищет PNG **сначала в этом проекте** (см. «Конвейер 2»).
**`?v=timestamp`** — cache-busting (`sessionVersion = Date.now()` при монтировании **и после каждой замены портрета**).

🆕 `unitPortraitUrl(nid, sessionVersion, projectDirectory?)` в `unit-display.ts` тоже принимает опциональный
`projectDirectory` и добавляет `&project=` (используется для «Other Units» — именованных юнитов без профиля).
`classPortraitUrl` уже нёс `project=` ранее.

**Гидратация** (см. раздел «🪖 Ростер всех юнитов») дополнительно обновляет `unitData` и `portraitMetadata` персонажа
живыми данными проекта. 🆕 Но **карточка персонажа НЕ показывает данные портретов** — только сгенерированную
информацию из `characterIdea` и `unitData`.

---

## 🪖 Ростер всех юнитов: Generic Forces, Other Units и гидратация

Страница игры показывает **всех используемых юнитов**, а не только персонажей с профилями: именованные герои +
дженерики (солдаты/лучники/маги…) + именованные юниты уровней без профиля.

### Источники данных

| Источник | Что содержит | Особенность |
|----------|--------------|-------------|
| БД `game.chapters[].level.units` | ВСЕ юниты каждой главы | Дженерики: `generic: true`, `klass`, `faction`, `level`, `team`, `starting_items`, `ai`. Именованные: только `nid`/`team`/позиция (без klass/статов) |
| БД `game.characters[]` | Профили (characterIdea + unitData + portraitMetadata + 🆕 characterIdea_translated + appearanceDossier) | ⚠️ Снапшот на момент генерации — может расходиться с units.json |
| БД `chapters[].enemyFaction` | nid / name / desc фракции главы | Подпись фракции у дженериков + 🆕 имя/описание фракции в карточке персонажа |
| `GET /game-roster?directory=X` | Живые `units.json` + `classes.json` + метаданные фактических портретов | `units.json` — источник правды для portrait_nid/klass/статов (как для игры) |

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

`CharactersPanel` хранит `appearanceByNid` (свежесгенерированные досье поверх БД-снапшота).
`handleGenerateAppearance(unitNid, force?)` → `POST /appearance-dossier` → обновляет map.
Кнопка в карточке: **Generate appearance** (если нет) / **Regenerate** (force).
Результат передаётся в `CharacterDetailModal` как `appearanceDossier` + `appearanceDossierTranslated`.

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

### Ранги оружия (`getUsableWeaponRanks`)

`wexp_gain[weapon] = [Usable, Starting Exp, Max Exp]`, Max всегда 251. Пороги (Lex Talionis / FE8):

| Ранг | E | D | C | B | A | S |
|------|---|---|---|---|---|---|
| Exp ≥ | 1 | 31 | 71 | 121 | 181 | 251 |

Показываются только usable-типы (`tuple[0]` truthy и `value > 0`), сортировка по value desc; `Default` пропускается.
Citizen может иметь `[0, 0, 251]` (0 вместо false) — трактуется как unusable.

---

## 🆕 AI-досье внешности: `appearanceDossier` + portrait prompt

### Назначение

Подробное визуальное описание персонажа **по мнению нейросети** — для понимания как он выглядит
и для генерации подходящего портрета. Не путать с `portraitMetadata` (метаданные конкретной картинки).

### Структура (12 полей)

`summary`, `face`, `build`, `skin`, `hair`, `eyes`, `clothing`, `accessories`, `distinctiveFeatures`,
`palette`, `vibe`, `portraitPrompt`.

**`portraitPrompt`** 🆕 = визуальный English-параграф персонажа (от LLM: species/race, skin, hair, eyes,
clothing/armor, accessories, distinctive features, palette, mood; GBA painterly pixel-art, head-and-shoulders)
**+ каноническая спецификация атласа 128×112**, которую сервер дописывает детерминированно
(`PORTRAIT_ATLAS_LAYOUT_SPEC` в `gen-appearance-dossier.ts`). Спека содержит все 7 регионов с точными
размерами/offset'ами (см. «Каноническая карта атласа 128×112»), плоский фон **RGB(128,160,128)/#80A080**,
**color-key safety** (фон не внутри персонажа, ±12 допуск, контрастный зазор для зелёнокожих), правила
выравнивания патчей 1:1 и FINAL CHECK. Координаты не зависят от пересказа модели. Спека дописывается
**после** перевода (переводится только параграф; координаты/цвет — EN-канон).

### Хранение на Character

```typescript
appearanceDossier?: AppearanceDossier;              // канон (английский)
appearanceDossier_translated?: Partial<AppearanceDossier>;  // display-only перевод
appearanceDossier_lang?: string;                    // язык перевода
```

### Генерация при создании главы

`attachAppearanceDossiers` вызывается в `create-next-chapter.ts` **ДО** `savePendingChapter`
(чтобы pending-кэш уже содержал досье и при resume они не перегенерировались).
Параллельно (`Promise.allSettled`), нефатально: упавший персонаж остаётся без досье.
Персонажи с уже существующим досье пропускаются (идемпотентно).

### Кнопка в карточке (fallback / Regenerate)

`POST /appearance-dossier { gameNid, unitNid, targetLanguage?, force? }`:

- Язык перевода по умолчанию = `characterIdea_translated_lang` (язык лора).
- Идемпотентно: при том же языке и `force=false` LLM не вызывается.
- `force=true` — принудительная перегенерация.

### Отображение в карточке

Секция **«Appearance (AI)»** (`Palette` иконка):

- Если досье есть: `DossierRow` для каждого поля (перевод основным текстом, английский под спойлером).
  🆕 **Portrait prompt по умолчанию СКРЫТ спойлером** `<details>` «Portrait prompt (EN — for image generator)»
  (паттерн LoreText «Original (English)»); при переоткрытии модалки спойлер снова свёрнут.
  Рядом кнопки **Copy prompt** + **Regenerate**.
- Если нет: описание + кнопка **Generate appearance** (`Wand2` иконка) с спиннером (`Loader2`).

### Копирование промпта

Кнопка **Copy prompt** копирует **английский канон** `portraitPrompt` 🆕 **вместе со спекой атласа**
(лучше для image-генераторов), **не раскрывая спойлер**; фидбек «Copied» ~1.5 с.
Переведённый промпт в списке полей не показывается (копируется именно английский).

---

## 🎨 Portrait Manager: библиотека портретов через UI

**Страница:** `/#/portraits` (хеш-роутер), вход — кнопка-иконка картинки в правом верхнем углу главной
(`home-page.tsx`). Тот же компонент используется как **пикер замены портрета** в `PortraitPickerDialog`.

**Клиентский модуль:** `client/src/routes/portrait-manager/` (оркестратор + types/constants/helpers + components);
`portrait-manager-page.tsx` — тонкая обёртка со старыми точками импорта (`default` для роутера, `{ PortraitManager }`
для пикера).

**Серверный модуль:** `server/routes/portrait-manager.ts` — 7 эндпоинтов + нативный пикер в
`server/lib/native-portrait-picker.ts`. 🆕 Мутации идут через `portrait-library-store` (оверлей) +
`sync-portrait-to-projects` (раскатка в *.ltproj), а НЕ через прямую запись TS на каждый чих.

### 🆕 Runtime-библиотека: оверлей + автоэкспорт TS

`all-portrait-options.ts` входит в граф модулей → его запись рестартила `deno run --watch`. Поэтому:

- **Runtime-правки** живут в `server/data/portrait-library.json` (оверлей `{version, updatedAt, upserts[], deleted[]}`)
  через `portrait-library-store.ts`. Файл НЕ в графе модулей → watcher его не видит → сервер не рестартит.
- При старте `applyPortraitLibraryOverlay()` накатывает оверлей на импортированный массив **IN PLACE** —
  скоринг / LLM-выбор / `/game-roster` видят актуальную библиотеку без рестарта.
- 🆕 **Автоэкспорт:** после каждой мутации (`upsertPortraitInLibrary` / `removePortraitFromLibrary`) планируется
  дебаунс ~800 мс → `exportPortraitLibraryToTsSource()` сворачивает оверлей в `all-portrait-options.ts`
  (атомарно tmp+rename, skip если контент не изменился) и обнуляет оверлей. Это безопасно, потому что в
  `deno.json` у task `server` стоит `--watch-exclude=portrait-processing/all-portrait-options.ts`.
  Серия быстрых мутаций коалесится в одну запись TS. Рекурсии нет: сам export оверлей не планирует.
- **Ручной экспорт:** `deno task portraits:export-ts`; **массовая раскатка в проекты:**
  `deno task portraits:sync-projects`.
- `inTsSource` у новых портретов становится true после ближайшего автоэкспорта/reload списка; до этого портрет
  уже виден и usable (оверлей + checkpoint), флаг лишь индикатор «попал ли в git-источник».
- Логи: `[portrait-library] overlay applied: N upsert(s), M deletion(s)`,
  `[portrait-library] auto-exported all-portrait-options.ts (N portraits)`,
  `[portrait-library] all-portrait-options.ts refreshed / already up to date`.

### Эндпоинты

| Method | Path | Описание |
|--------|------|----------|
| `GET` | `/portrait-manager/list` | Список всех портретов с флагами `hasImage` / `hasVector` / `inTsSource` / `inCheckpoint` + `addedAt`. Мержит checkpoint + TS-источник + оверлей |
| `POST` | `/portrait-manager/add` | Добавление: `{ metadata: PortraitMetadata, imageBase64: string }` |
| `POST` | `/portrait-manager/update` | 🆕 Редактирование: `{ originalName, metadata, imageBase64? }` — имя фиксировано, картинка опциональна |
| `POST` | `/portrait-manager/delete` | Удаление: `{ originalName: string }` |
| `POST` | `/portrait-manager/auto-frame` | Автодетект offsets: `{ imageBase64 }` → `{ blinkingOffset, smilingOffset }` (только для 128×112). 🆕 blink-источник (96,48), рот-источник (96,64) + fallback (96,80) если (96,64) пустой/однородный |
| `GET` | `/portrait-manager/image?name=X` | 🆕 Сырой PNG библиотеки **без кропа** (для Edit-превью полного атласа), `Cache-Control: no-store` |
| `POST` | `/portrait-manager/pick-file` | 🆕 Нативный OS-диалог выбора PNG (тёплый PowerShell); `?probe=1` — проверка готовности без диалога |
| `POST` | `/portrait-manager/assign` | 🆕 Назначение портрета юниту игры: копия PNG в проект + portraits.json + units.json + БД |

### Пайплайн добавления (`handlePortraitManagerAdd`)

**Порядок операций критичен** — если что-то падает до записей, ничего не сохраняется:

```text
1. Валидация:
   ├─ PortraitMetadataSchema.safeParse(metadata) — Zod-схема из types/portraits/portrait-metadata.ts
   ├─ cleanName(originalName) — запрет / \ .. \0
   └─ allPortraitOptions.some(m => m.originalName === name) → 409 Conflict
2. Декодирование PNG (≤ 4 MB; поддержка data: URL и чистого base64)
   └─ imagescript.Image.decode — проверка, что PNG валиден; предупреждение о нестандартных размерах
      (атлас 128×112 или одиночный фрейм 96×80)
3. ⚡ ЭМБЕДДИНГ (до записей!)
   └─ createEmbedding({ text: buildPortraitEmbeddingText(meta) })
      Если прокси на :5000 не отвечает → 502, НИЧЕГО не сохранено
4. PNG → server/assets/portraits/<name>.png
   └─ ensureDir + Deno.writeFile
5. Вектор → vector-db/data/ + seed-data/
   ├─ vectorStore.addVector(type, shortUuid(), embedding, text, metadata)   // runtime
   └─ дописать в seed-data/portraits-{male,female}.json                    // переживёт рестарт/упаковку
6. Checkpoint → data/portrait-checkpoints/portrait-metadata.json
   └─ savePortraitMetadataToCheckpoint(`${name}.png`, meta) — для /game-roster
7. 🆕 Оверлей → upsertPortraitInLibrary(meta) (in-memory + data/portrait-library.json)
   └─ скоринг и LLM-выбор видят портрет СРАЗУ, без рестарта
8. addedAt → data/portrait-checkpoints/portrait-added-dates.json ({ name: ISO })
9. 🆕 Автоэкспорт TS (дебаунс ~800 мс) + 🆕 pushToProjects(name, meta) — раскатка PNG+offsets в *.ltproj
   ├─ TS-источник освежается благодаря --watch-exclude (без рестарта сервера)
   └─ sync.warnings собираются в ответ
10. 🆕 После успешной записи api-call публикует событие `portrait-library-changed`
    через BroadcastChannel + CustomEvent → все открытые страницы игры обновляют
    портреты **без перезагрузки** (DOM-bump `?v=` у `<img src*="/portraits/">`).
```

### 🆕 Пайплайн редактирования (`handlePortraitManagerUpdate`)

```text
1. cleanName + Zod; renaming ЗАПРЕЩЁН (meta.originalName должен совпадать с originalName запроса)
2. Портрет должен существовать (TS-источник / PNG / checkpoint / оверлей) — иначе 404
3. imageBase64 ОПЦИОНАЛЕН: нет картинки → правится только мета; есть → decode + предупреждения о размерах
4. Эмбеддинг:
   ├─ если текст вектора === buildPortraitEmbeddingText(meta) → reuse существующего embedding (без прокси)
   └─ иначе createEmbedding (падение → 502, ничего не сохранено)
5. PNG перезаписывается (если новая картинка)
6. Старые векторы (оба gender-типа) удаляются из runtime + seed-data; новый добавляется (oldId переиспользуется)
7. Checkpoint + 🆕 upsertPortraitInLibrary(meta) (оверлей + in-memory)
8. 🆕 Автоэкспорт TS (дебаунс) + 🆕 pushToProjects(name, meta, !!bytes) — копии в *.ltproj освежаются сразу
9. 🆕 api-call публикует событие `portrait-library-changed` — живые страницы
   игры и модалки показывают новый арт без перезагрузки
```

### Пайплайн удаления (`handlePortraitManagerDelete`)

```text
1. 🆕 removePortraitFromLibrary(name) (оверлей deleted + in-memory splice)
2. Удаление PNG из server/assets/portraits/ + 🆕 invalidatePortraitImageCache(name)
3. Удаление векторов из vector-db/data/ и seed-data/ (filter по metadata.originalName)
4. Удаление из checkpoint (deletePortraitMetadataFromCheckpoint) + addedAt
5. 🆕 Автоэкспорт TS (дебаунс) — TS-источник больше не содержит удалённый портрет
6. 🆕 Публикация события `portrait-library-changed` — все открытые вкладки
   увидят, что портрета больше нет (URL даст 404 → fallback на `<User/>`)
```

⚠️ Копии портрета внутри существующих *.ltproj НЕ трогаются при delete — работающие игры продолжают работать.
Если портрет назначен юниту через редактор, он остаётся в units.json.

### 🆕 Пайплайн назначения (`handlePortraitManagerAssign`)

```text
1. Валидация: directory (*.ltproj, anti-traversal), unitNid, portraitName (cleanName)
2. Проект существует; PNG библиотеки существует (иначе 404)
3. findLibraryMetadata(name): TS-источник → оверлей → checkpoint (offsets для portraits.json)
4. units.json проекта: найти юнита; portrait_nid уже = name → { unchanged:true, gameUpdated:false }
5. Копия PNG: server/assets/portraits/<name>.png → <project>/resources/portraits/<name>.png
6. portraits.json проекта: upsert { nid: name, blinking_offset, smiling_offset, info_offset: 0 }
7. units.json: unit.portrait_nid = name → запись файла
8. БД (если передан gameNid): characters[].unitData.portrait_nid + portraitMetadata = meta,
   usedPortraits add(name) / remove(previous, если больше не используется) → insertGame
9. Ответ: { portraitNid, metadata, gameUpdated, previousPortraitNid }
10. 🆕 После ответа api-call публикует событие → живая страница игры обновляется
```

Клиент после assign: `onAssigned` → `handlePortraitChanged` (CharactersPanel) → `rosterVersion + 1` +
`sessionVersion = Date.now()` → перезапрос ростера + cache-bust → лицо обновляется синхронно.

### Клиентский модуль (`client/src/routes/portrait-manager/`)

**Фильтры и сортировки** (клиентские, сервер не дёргается):

- **Поиск** по
  `originalName / gender / age / species / vibe / hairColor / eyeColor / clothing / skinColor / distinctiveFeatures`
- **Gender:** all / male / female
- **Age:** all / child / young adult / mature adult / elderly (с сортировкой по `AGE_ORDER`)
- **Species:** all / human (no species) / динамический список из данных
- **Issues only:** тумблер — показать только портреты без картинки / вектора / записи в TS
- **Sort:** Name A–Z / Name Z–A / Gender / Age / Species (human first) / **Newest first / Oldest first**
  (`addedAt` из `portrait-added-dates.json`, fallback — mtime PNG)
- **Reset** — появляется при отклонении от дефолта
- **Сохранение вида** в `localStorage` (`portrait-manager-view-v1`) — фильтры и сортировка переживают перезаход

**Сетка:** адаптивная grid (`2 → 3 → 4 → 6` колонок), cache-busting по mtime конкретного портрета.
Карточка (`portrait-card.tsx`): превью, gender/age/species-чипы, issues-строка, Delete;
в selection-режиме — ✓ quick assign (слева) и подсветка `current`.

**Досье = форма (`portrait-dossier.tsx`):**

- **Просмотр** (клик по карточке): крупный рендер с cache-busting и graceful fallback при 404;
  🆕 **AtlasMap** — схема 128×112 (×1.5) со всеми 7 регионами (1 main · 2 mini · 3 eyes½ · 4 eyes closed ·
  5 mouth · 6 talk+smile · 7 talk neutral) + разделители трёх кадров в рядах 6/7 + unused-блок (96,80);
  реальные `blinkingOffset`/`smilingOffset` показаны как **места назначения** патчей на main-фрейме;
  блок `describeAppearance()`; разделы **Identity** / **Features** / **Presentation** (DetailRow); **status chips**
  image/vector/TS source/checkpoint; навигация ←/→ (кнопки + клавиши, игнорируется при фокусе в input);
  **Copy JSON** / **Use as template** (`_copy`-суффикс) / **Delete** (confirm) / **Edit**.
- **Табы Fields / JSON** (вместо старого спойлера): JSON-таб показывает `metadata.json` со статусом
  `in sync` / `unapplied` / `invalid`, кнопки **Reset** и **Apply to fields** (парсит → заполняет форму через
  `metaToForm`; в edit-режиме `originalName` фиксирован).
  🆕 **Полный JSON-шаблон по умолчанию:** при добавлении/правке JSON-таб строится через `formToFullMeta(form)`
  (`helpers.ts`) и показывает **ВСЕ поля**, включая дополнительные опциональные — `species`, `skinColor`,
  `headgear`, `facialHair`, `accessories`, `distinctiveFeatures` — пустыми строками, а не только базовые.
  Порядок ключей совпадает с формой (Identity → Features → Presentation). После **Apply to fields** JSON
  остаётся полным. **На сохранение это не влияет:** submit использует `formToMeta(form)`, который опускает
  пустые опциональные поля (чистые данные, как ожидает Zod-схема и скоринг). Форма (Fields-таб) и так
  показывает все строки без скрытия.
- **Edit** (кнопка в досье): досье превращается в форму — DetailRow → EditRow (инпуты/селекты), картинка загружается
  с `GET /portrait-manager/image` (сырой атлас, base64 → preview). Имя фиксировано («delete & re-add to rename»),
  картинка опциональна. **Save changes** → `/portrait-manager/update`.
- **Add portrait**: то же досье в режиме `new` — PNG обязателен, имя редактируемое, **Add to library** → `/add`.
- **Drop/click PNG**: клик открывает **нативный OS-диалог в папке портретов** (см. «🖼️ Нативный выбор PNG»);
  drag & drop с валидацией MIME; во время открытия диалога — спиннер «Opening OS file dialog…» + подсказка
  «Not visible? Check the taskbar», повторный клик заблокирован (`editor.picking`).
- **Auto-detect offsets** — `POST /portrait-manager/auto-frame` (только 128×112 атласы).
- **Preview** с размерами (✓ atlas / ✓ single frame / ⚠ unexpected size); 🆕 AtlasMap в edit/new рисует **сырой
  атлас целиком** в натуральную величину с якорем (0,0) — видны все регионы, рамки offsets ложатся точно на лицо.
- Валидация обязательных полей и числовых offsets; после успеха `scheduleReload` (автоэкспорт TS успевает
  отработать, а `--watch-exclude` не рестартит сервер).

**Selection-режим (пикер замены):** баннер «Replacing portrait for <unit>» + current nid; ✓ на карточке = быстрый
assign; в досье — «Use this portrait» (disabled если current/без картинки); Cancel закрывает диалог.

**Нюансы рендера:**

- Нативные `<select>` в тёмной теме: фон `bg-background` + `[&>option]:bg-popover [&>option]:text-popover-foreground` —
  иначе Windows-Chrome рисует попап белым, а текст наследуется светлый (белое по белому).
- `SCROLL_CLS` для скроллбаров модалок — тонкие, в цветах темы.
- **`BACKEND_ORIGIN` (`constants.ts`) / `backendOrigin()` (`helpers.ts`)** — прямые fetch'и в `http://localhost:8000`
  МИМО Vite-proxy: относительный `/portrait-manager/image` в dev получает SPA-fallback (index.html, 200) → битая
  картинка. `isPngBytes()` проверяет 8-байтовую PNG-сигнатуру и явно сообщает, если ответ — не PNG.

---

## 🆕 Живое обновление портретов без перезагрузки страницы

### Проблема

`CharactersPanel` и модалки ставят URL портрета один раз при монтировании:

```
/portraits/<name>.png?unitNid=<unit>&project=<directory>&v=<sessionVersion>
```

`sessionVersion` бампится **только** при assign'е (`handlePortraitChanged`). Если пользователь заменяет
**сам PNG** в Portrait Manager, файл на диске новый, ETag новый, но URL в DOM не меняется → браузер
держит старую картинку. Раньше требовался F5, чтобы увидеть новый арт.

### Решение — шина `portrait-live-refresh`

Архитектура не требует правок `CharactersPanel`, `CharacterDetailModal`, `portrait-image.tsx` и других
потребителей портретов. Все работают на существующем `?v=`-паттерне, шина дописывает новые версии прямо в DOM.

```text
🆕 client/src/lib/portrait-live-refresh.ts (синглтон)
│
├── BroadcastChannel('portrait-library') — синхронизация между вкладками
├── CustomEvent('portrait-library-changed') — синхронизация внутри вкладки
├── MutationObserver — ловит картинки, смонтированные после события
│                      (открытие модалок, ленивые сетки)
└── Polling GET /portrait-library-version каждые 5 с
    — ловит правки из других процессов (CLI-синк, Electron, другой браузер)
      и изменения копий в *.ltproj
```

**Триггеры публикации события:**

- `api-call.ts` — после успешного `POST /portrait-manager/{add,update,delete,assign}` автоматически публикует
  событие через `notifyPortraitsChanged(names)`.
- `window.__refreshPortraits()` — ручной триггер из консоли разработчика.

**Применение новой версии:**

1. Событие `portrait-library-changed` приходит с `version = max(Date.now(), targetVersion + 1)`.
2. Шина ищет все `<img>` в DOM, у которых `src` содержит `/portraits/`.
3. Парсит `?v=<current>` из URL; если current < target → подменяет на `?v=<target>` (остальные query-параметры,
   включая `project=`, сохраняются через `URLSearchParams`).
4. Браузер видит новый URL → запрашивает новую картинку у сервера (ETag mismatch → 200 вместо 304).
5. Для изображений, которые появятся **позже** (открытие модалки через 200 мс), MutationObserver
   применит ту же версию при вставке в DOM.

**Коллизия с `sessionVersion`:** React не переписывает `src` атрибут, пока проп не изменился. Поэтому
DOM-правка шины живёт до следующего собственного bump'а компонента (после assign), который всегда ≥ targetVersion.

### Эндпоинт `/portrait-library-version`

```
GET /portrait-library-version?since=<ms>&directory=_spore-to-warlord.ltproj
→ {
    success: true,
    version: <max mtime всех PNG>,
    since: <повтор query>,
    count: <число PNG>,
    dirs: <число отсканированных директорий>,
    changed: [<имена, чей mtime > since>]   // без .png
  }
```

Сканирует:

- `server/assets/portraits/` (библиотека — всегда);
- `<lt-maker-dir>/*.ltproj/resources/portraits/` (копии проектов);
- если передан `directory` — только указанный проект + библиотека.

**Клиентский поллинг (в `portrait-live-refresh.ts`):**

- интервал 5 с, только когда вкладка видимая (`visibilityState === 'visible'`);
- фокус и возвращение из background запускают немедленный poll;
- первый ответ = базовая линия (не бампим ничего);
- если `changed.length > 0` → `targetVersion = max(targetVersion, data.version, Date.now())` → DOM-bump.

### Что покрывает

| Сценарий | Результат |
|----------|-----------|
| Замена картинки в пикере поверх страницы игры | ✅ мгновенно |
| Менеджер в соседней вкладке того же браузера | ✅ мгновенно (BroadcastChannel) |
| Менеджер в Electron / другом браузере, CLI-синк | ✅ ≤5 с (polling) |
| Портрет назначен другому юниту (assign) | ✅ (свой bump + шина) |
| Модалка персонажа/дженерика, открытая **после** замены | ✅ (MutationObserver) |
| Портрета раньше **не было** → карточка показывала `<User/>` | ❌ `<img>` в DOM нет, бампить нечего |

Последний случай лечится только подпиской компонента на шину через `useSyncExternalStore` (ре-рендер вместо
DOM-правки) — требует правок потребителя.

---

## 🖼️ Нативный выбор PNG: OS-диалог в папке портретов

Клик по drop-зоне в досье (Edit/New) открывает **настоящий OS-диалог**, стартующий в
`server/assets/portraits` — даже из обычного браузера (сервер на той же машине).

### Цепочка выбора (`client/src/lib/portrait-file-picker.ts`)

```text
1. Electron → IPC dialog:open-portrait (main.js: dialog.showOpenDialog, defaultPath = resolvePortraitsDir)
2. Браузер Windows → POST /portrait-manager/pick-file → тёплый PowerShell + WinForms OpenFileDialog
   (InitialDirectory = server/assets/portraits) → { canceled, filePath, fileName, base64 } → File
3. Fallback (не-Windows / серверный путь недоступен) → File System Access API → скрытый <input type=file>
```

### Протокол тёплого процесса (`server/lib/native-portrait-picker.ts`)

Один PowerShell (`-NoProfile -STA -Command`) живёт при сервере; прогрев `warmNativePortraitPicker()` при старте
(холодный старт ~1–3 с happens один раз, не на каждый клик). Обмен по stdin/stdout:

```text
stdin  (Deno → PS): строка = base64(UTF-8 initialDir); 'EXIT' — завершение
stdout (PS → Deno): READY                — процесс готов
                    OPEN                 — диалог вызван (ShowDialog пошёл)
                    OK <base64 path>     — файл выбран
                    CANCEL               — пользователь отменил
                    ERR <base64 message> — ошибка PowerShell
```

Base64 с обеих сторон — никаких проблем с кодировками консоли и пробелами/кириллицей в путях.
stderr PowerShell дренируется в консоль сервера (`[portrait-picker][powershell] …`).

### ⚠️ Грабли видимости диалога (FIX «не открывается / висит»)

1. **Фоновый процесс не получает foreground.** PowerShell — дитя Deno; Windows открывает его диалог **ПОЗАДИ**
   окон браузера. Трюк `$owner.TopMost = $true` **без `$owner.Show()` не работает** (handle не создан/не показан).
   Диалог есть, но невидим → fetch висит вечно → очередь пиков клинит.
2. **Owner за экраном уводит диалог за экран.** Попытка спрятать owner в `(-32000, -32000)` ломает видимость:
   стандартный `OpenFileDialog` позиционируется **ОТНОСИТЕЛЬНО owner** → диалог тоже открывается за экраном.
3. **ФИНАЛЬНЫЙ FIX:** owner невидим, но **НА ЭКРАНЕ** — `1×1`, `Opacity = 0`, `FormBorderStyle = None`,
   `ShowInTaskbar = false`, `Location` = центр `PrimaryScreen.WorkingArea`, обязательно `Show()` + `Activate()`,
   `TopMost = $true`. Owned-окно всегда выше своего topmost-owner → **диалог по центру поверх всех окон**.
   После выбора owner закрывается/Dispose.

### Надёжность серверной части

- **OPEN-маркер с таймаутом 20 с** — отличает «stdin не дошёл до PowerShell» от «диалог невидим»; в консоли сервера
  видно `dialog opened — waiting for user selection`.
- **Watchdog выбора 5 мин** (`PICK_TIMEOUT_MS`) — зависший диалог не держит очередь вечно.
- **Busy-guard:** второй параллельный клик → `409 { success:false, busy:true }` (не плодим диалоги).
- **Само-сброс при обрыве:** `req.signal` abort (клиент отвалился / timeout / вкладка закрыта) → `resetChild()`
  (kill PowerShell, очистка буфера) → следующий клик поднимет процесс заново.
- **`?probe=1`** — `ensureChild` БЕЗ открытия диалога → `{ supported:true }` или `{ supported:false, error }`;
  клиент пробует при монтировании менеджера и заранее знает, рабочая ли серверная ветка.
- Прогрев/смерть процесса логируются; `resetChild` на exit — следующий вызов поднимет заново.

### Клиентская часть

- **`probeServerPortraitPicker()`** при монтировании менеджера (25 с таймаут) → `serverSupport: yes/no/unknown`;
  на клике сразу идём по рабочей ветке, не тратя user activation на мёртвый fallback.
- **Ошибки НЕ глотаются:** `pickServer` бросает `Error` → менеджер показывает красный alert **«File dialog failed»**
  с текстом ошибки + подсказкой про drag & drop. Busy (409) пробрасывается без fallback-диалога.
- **`picking`-состояние** (`DossierEditorApi.picking`): досье показывает спиннер «Opening OS file dialog…» +
  «Not visible? Check the taskbar — it can open behind this window», курсор `wait`, повторный клик заблокирован.
- **Таймаут серверного диалога 3 мин** (AbortController) — при любой проблеме пользователь получает видимую ошибку,
  а не вечную «прогрузку».
- **Скрытый input не висит:** если за 1.5 с фокус не ушёл (`document.hasFocus()` всё ещё true) — браузер заблокировал
  диалог (истёк user activation после await) → явная ошибка «Click again or drag & drop»; событие `cancel`
  поддерживается; `showOpenFilePicker` SecurityError → input, AbortError → null.

### Electron-ветка

- `main.js`: `ipcMain.handle('dialog:open-portrait')` → `resolvePortraitsDir(hint)` (кандидаты dev/packaged +
  fallback `app.getPath('pictures')`) → `dialog.showOpenDialog(win, { filters: PNG, properties: ['openFile'] })` →
  `{ canceled, filePath, fileName, base64 }`.
- `preload.js`: `'dialog:open-portrait'` в whitelist `invoke`.

### Диагностика

- `deno task server` =
  `deno run --allow-all --watch --watch-exclude=portrait-processing/all-portrait-options.ts server.ts`
  (Deno 2.9.8 LTS) — `--allow-all` покрывает `Deno.Command("powershell.exe")`; при урезанных правах пикер упадёт на
  spawn (ошибка видна в probe/alert).
- Probe без диалога:
  `Invoke-WebRequest -Method POST 'http://localhost:8000/portrait-manager/pick-file?probe=1' -UseBasicParsing`
  → `{"success":true,"supported":true,"probe":true}`.
- Реальный тест: тот же URL без `?probe=1` — диалог должен появиться **по центру поверх всех окон**; запрос висит,
  пока пользователь выбирает/отменяет (это нормально).
- Логи сервера: `[portrait-picker] spawning warm powershell picker…` / `warm powershell picker READY` /
  `pick requested, initial dir: …` / `dialog opened — waiting for user selection` / `picked: <path> (N bytes)` /
  `pick canceled` / `pick failed: …` / `powershell exited, code: …`.

---

## 3. **Electron (`electron/`)** — Desktop-обёртка

```text
electron/
├── main.js                                    # Electron main process (+ ipcMain.handle('dialog:open-portrait') — нативный пикер PNG)
├── preload.js                                 # contextBridge whitelist (+ 'dialog:open-portrait' в invoke)
├── api-key-manager.js                         # Менеджер API-ключей (localStorage)
└── python_embed/                              # 🔑 Embedded Python + pygame-ce 2.3.2 — им запускаются движок и редактор на Windows
    └── python.exe                             # fallback-путь: electron/bin/python/python_embed/python.exe
```

`run-game.ts` / `run-editor.ts` делают `Deno.chdir(ltMakerPath)` и спавнят `..\electron\python_embed\python.exe`
с обёрткой `run_with_embedded_python.py` / `run_editor_with_embedded_python.py` (fire-and-forget). **Не `.venv`!**

**Нативный пикер портретов:** `dialog:open-portrait` → `resolvePortraitsDir(hint)` (dev:
`<repo>/electron/../server/assets/portraits`,
packaged: `resources/server/...` + hint от renderer) → `dialog.showOpenDialog` → PNG читается в base64 и возвращается
renderer'у. Renderer-цепочка и fallback — см. «🖼️ Нативный выбор PNG».

---

## 4. **Landing (`landing/`)** — Next.js маркетинговая страница

```text
landing/
├── app/
│   ├── page.tsx
│   └── layout.tsx
└── package.json
```

---

## 5. **LT Maker Fork (`lt-maker-fork/`)** — Редактор Lex Talionis

Форк LT Maker, используемый для:

- Открытия проектов через `POST /run-editor`
- Тестирования сгенерированных глав
- Редактирования карт, юнитов и событий

```text
lt-maker-fork/
├── run_with_embedded_python.py               # Windows-обёртка запуска движка (embedded Python)
├── run_editor_with_embedded_python.py        # Windows-обёртка запуска редактора
├── run_engine_for_project.py / run_editor_for_project.py / run_editor.py   # dev-запуск (macOS/Linux)
├── requirements_engine.txt / requirements_editor.txt / requirements_dev.txt  # pygame-ce==2.3.2, PyQt5, pyinstaller, …
├── app/
│   ├── editor/main_editor.py                  # 🔑 Главное окно редактора (поддержка проектов без глав)
│   ├── engine/
│   │   ├── bmpfont.py                         # 🔑 Битмап-шрифт + авто-TTF-фоллбэк (кириллица, Pixelify Sans) + CYR_SIZE_DELTA/CYR_CAP_HEIGHT + baseline-калибровка + LT_FONT_DEBUG
│   │   ├── icons.py                           # 🔑 get_portrait: generic → иконка класса из icons80 (80×72 по icon_index) — сервер повторяет в get-portrait.ts
│   │   ├── dialog.py                          # 📦 Фасад: реэкспорт всех dialog-* модулей
│   │   ├── dialog_box.py                      # 🔑 Dialog / DialogState / DynamicDialogWrapper + flow-автопагинация + широкие портретные боксы (pad 4px)
│   │   ├── dialog_shorthand.py                # Препроцессинг диалогового текста (| → {w}{br}, <br> → {br}, …)
│   │   ├── dialog_overlays.py                 # LocationCard / Credits
│   │   ├── dialog_endings.py                  # Ending / PairedEnding
│   │   ├── title_screen.py                    # 📦 Фасад: реэкспорт всех title-* состояний
│   │   ├── title_start_state.py               # TitleStartState (press START / логотип)
│   │   ├── title_main_state.py                # TitleMainState (New/Load/Restart/Continue/Extras)
│   │   ├── title_mode_state.py                # TitleModeState (выбор сложности/permadeath/growths)
│   │   ├── title_load_state.py                # TitleLoadState, TitleRestartState, TitleAllSavesState
│   │   ├── title_new_state.py                 # TitleNewState, TitleNewChildState, build_new_game()
│   │   ├── title_extras_state.py              # TitleExtrasState (Options/Credits/Sound Room/Achievements)
│   │   └── title_save_state.py                # TitleSaveState (in-chapter), TitleWaitState
│   ├── engine/game_menus/
│   │   └── menu_options.py                    # 🔑 Option-классы меню; TitleOption/ModeOption с _has_cyrillic
│   ├── events/
│   │   ├── event_portrait.py                  # 🔑 EventPortrait: левые портреты прижаты к краю при создании (ink-bbox, с учётом mirror)
│   │   └── speak_style.py                     # 🔑 SpeakStyle / SpeakStyleLibrary: встроенные стили + hint/cinematic/narration/narration_top/clear
│   └── ...
├── locale/                                    # gettext-переводы UI движка
│   ├── base.pot                                # Канон (английский)
│   └── <lang>/LC_MESSAGES/messages.{po,mo}     # Сгенерированные переводы
├── default.ltproj/                            # 🔑 Шаблон новых проектов — источник CyrillicFont.ttf для будущих игр
├── testing_proj.ltproj/                       # Тестовый проект
├── _spore-to-warlord.ltproj/                  # Сгенерированные игровые проекты
├── _sporeborn-legacy.ltproj/
├── autosave_spore-to-warlord.ltproj/          # Автосохранение (тоже *.ltproj — шрифт обновляется и в нём)
├── autosave_-.ltproj.bak.20261207-112016/     # Каталог-бэкап — установщик шрифта его НЕ трогает
├── *.ltproj/                                  # Сгенерированные игровые проекты
│   ├── game_data/
│   │   ├── units.json                         # 🔑 portrait_nid + klass (валидируется resolveKlassNid); источник правды для сайта через /game-roster
│   │   ├── classes.json                       # 🔑 Источник правды для resolveKlassNid + icon_nid/icon_index для лиц дженериков
│   │   ├── parties.json                       # 🆕 🔑 Партии (append-party.ts создаёт запись для level.party)
│   │   ├── events.json                        # 🔑 _source (движок исполняет), _source_original, _translations
│   │   ├── levels.json                        # units уровней: дженерики с klass/faction/level/items
│   │   ├── translations.json                  # UI-строки для text_funcs.translate (перевод из ENGINE_UI_STRINGS)
│   │   └── ...
│   └── resources/
│       ├── portraits/                         # Именованные портреты (копии выбранных + orc_portrait и т.п.) + portraits.json (offsets)
│       ├── icons80/                           # 🔑 Листы иконок классов Generic_Portrait_*.png — лица дженериков (кроп 80×72)
│       └── fonts/
│           ├── CyrillicFont.ttf               # 🔑 TTF-фоллбэк для кириллицы (сейчас: Pixelify Sans)
│           ├── CyrillicFont.ttf.bak           # Самый ранний бэкап (79160 B) — никогда не затирается
│           └── CyrillicFont.ttf.bak2          # Предыдущий установленный шрифт
└── ...
```

**Важно:** когда пользователь переназначает портрет юниту в LT Maker **(или через пикер на сайте —
`/portrait-manager/assign`)**, меняется `portrait_nid` в `units.json` — игра и сайт после этого используют новое имя
файла. Сайт дополнительно **гидратирует** `unitData` персонажа по фактическому `portrait_nid`
(см. «🪖 Ростер всех юнитов») и шлёт `?project=<directory>` в URL портрета, чтобы сервер брал PNG именно этого
проекта. 🆕 Но карточка показывает только сгенерированную информацию — не данные портретов.

### Проекты без глав (pre-prologue) — `app/editor/main_editor.py`

С Вариантом B сервер создаёт проект **без единого уровня** до генерации пролога. Редактор теперь это переживает:

| Место | Было | Стало |
|-------|------|-------|
| `__init__` | `if len(DB.levels) == 0: self.level_menu.create_initial_level()` + выбор `DB.levels[0].nid` | Только `self.auto_open(project_path)`. Фоллбэк удалён: у `MainEditor` **нет** атрибута `level_menu` → `AttributeError` на любом пустом проекте |
| `_open()` | Безусловный broadcast `selected_level = DB.levels[0].nid` | `if DB.levels:` → broadcast; иначе статус-бар «no chapters yet», **без** broadcast `selected_level`/`ui_refresh_signal` (подписчики вроде `region_painter_menu.set_current_level` падают на `None`) |
| `_open()` | Test-экшены всегда активны | `has_levels = len(DB.levels) > 0` → `test_current_act` / `test_load_act` / `test_full_act` включаются только при наличии глав |
| `new()` | Безусловный `DB.levels[0].nid` | Выбор первого уровня только `if DB.levels` |
| `test_play_current` / `test_play` / `test_play_load` | Падали на пустом проекте | Guard `if not DB.levels:` → `QMessageBox.warning("No Chapters", "…Generate the prologue before testing.")` + `return` |

**Принцип:** редактор **не создаёт уровни сам** — нумерация глав принадлежит серверу.

### Разбиение `title_screen.py`

Исходный `title_screen.py` (~1000 строк, все состояния в одном файле) разбит на 8 модулей по ролям.
Обратная совместимость сохранена: `title_screen.py` теперь фасад, реэкспортирующий все классы, поэтому
`state_machine.py` и прочие клиенты (`from app.engine import title_screen; title_screen.TitleExtrasState`) работают
без правок.

| Модуль | Содержит |
|--------|----------|
| `title_screen.py` | Реэкспорты всех State-классов (`__all__`) |
| `title_start_state.py` | TitleStartState — «press START» + логотип |
| `title_main_state.py` | TitleMainState — главное меню (New/Load/Restart/Continue/Extras) |
| `title_mode_state.py` | TitleModeState — выбор сложности/permadeath/growths |
| `title_load_state.py` | TitleLoadState, TitleRestartState, TitleAllSavesState — выбор слотов |
| `title_new_state.py` | TitleNewState, TitleNewChildState, build_new_game() |
| `title_extras_state.py` | TitleExtrasState — Options / Credits / Sound Room / Achievements |
| `title_save_state.py` | TitleSaveState (in-chapter save), TitleWaitState |

При разбиении был обнаружен и исправлен **циклический импорт** `icons → fonts → … → text_renderer → icons`:
`text_renderer.py` теперь импортирует `draw_icon_by_alias` лениво внутри `render_text()` (как уже было сделано в
`tagged_text.py`).

### Разбиение `dialog.py`

Аналогично `title_screen.py`, `dialog.py` разбит на 4 модуля (`dialog_shorthand` / `dialog_box` / `dialog_overlays` /
`dialog_endings`) + фасад с реэкспортами. Подробности и новые поведения (flow-автопагинация, широкие портретные боксы,
прижатие левых портретов, новые speak-стили) — в разделе «💬 Диалоги».

---