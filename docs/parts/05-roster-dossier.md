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

## 🆕 AI-досье внешности: `appearanceDossier` + детерминированный portrait prompt

### Назначение

Подробное визуальное описание персонажа **по мнению нейросети** — для понимания как он выглядит
и для генерации подходящего портрета. Не путать с `portraitMetadata` (метаданные конкретной картинки).

### Структура (11 полей от LLM + 1 детерминированное)

`summary`, `face`, `build`, `skin`, `hair`, `eyes`, `clothing`, `accessories`, `distinctiveFeatures`,
`palette`, `vibe` — генерирует LLM (structured output).
**`portraitPrompt`** 🆕 **НЕ генерируется LLM**: собирается детерминированно в `build-portrait-prompt.ts`:

```text
[Art direction: <game.tone>. ]            ← стиль ЗАВИСИТ от истории (tone), без захардкоженного жанра
GBA-style Fire Emblem painterly pixel-art portrait, head and shoulders, crisp 1-pixel outlines.
<summary> Skin: … Hair: … Eyes: … Wears: … <distinctiveFeatures>
Background: one flat solid color, exactly RGB(128, 160, 128). The character must NOT contain
RGB(128, 160, 128) anywhere — that color is for the background only. Keep in mind the image
will be heavily downscaled.
```

Якорь стиля «GBA-style Fire Emblem painterly pixel-art» обязателен (без него генератор рисует «просто
пиксель-арт»); форматный хвост гарантирует плоский COLORKEY-фон и отсутствие фонового цвета внутри персонажа.
Спека атласа 128×112 **удалена** — сгенерированные портреты статичные.

### Авто-обновление промптов (без Regenerate)

Поскольку сборка чистая и дешёвая, промпт **пересчитывается при каждом чтении**:

- `server/db/games.ts`: `normalizeGameDossiers(game)` в `getGameByNid` и `getAllGames` — старые сохранённые
  атлас-промпты заменяются на лету; при ближайшей записи игры вылеченные промпты persist'ятся сами.
- `server/routes/appearance-dossier.ts`: нормализация + `insertGame` при каждом обращении (кэш и fresh).
- `server/routes/portrait-manager-generate.ts`: строит промпт сервером из актуального досье + tone,
  **игнорируя** любой клиентский промпт.

### Хранение на Character

```typescript
appearanceDossier?: AppearanceDossier;              // канон (английский)
appearanceDossier_translated?: Partial<AppearanceDossier>;  // display-only перевод (11 полей, без prompt)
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
- `force=true` — принудительная перегенерация 11 визуальных полей (промпт всё равно пересоберётся детерминированно).

### Отображение в карточке

Секция **«Appearance (AI)»** (`Palette` иконка):

- Если досье есть: `DossierRow` для каждого поля (перевод основным текстом, английский под спойлером).
  🆕 **Portrait prompt по умолчанию СКРЫТ спойлером** `<details>` «Portrait prompt (EN — for image generator)»
  (паттерн LoreText «Original (English)»); при переоткрытии модалки спойлер снова свёрнут.
  Рядом кнопки **Copy prompt** + **Generate portrait** + **Regenerate**.
- Если нет: описание + кнопка **Generate appearance** (`Wand2` иконка) + спиннер (`Loader2`).

### Копирование промпта

Кнопка **Copy prompt** копирует **английский канон** `portraitPrompt` (детерминированный, без спеки атласа),
**не раскрывая спойлер**; фидбек «Copied» ~1.5 с. Переведённый промпт в списке полей не показывается.

### 🆕 Генерация изображения портрета (кнопка Generate portrait)

```text
CharacterDetailModal «Generate portrait»
▼ POST /portrait-manager/generate { gameNid, unitNid }
server/routes/portrait-manager-generate.ts
1. getGameByNid → character → appearanceDossier (без досье → 400 «Generate appearance first»)
2. buildPortraitPrompt(dossier, { tone, worldName })  ← промпт СЕРВЕРОМ, клиентский игнорируется
3. fetch http://127.0.0.1:5000/v1/images/generations  (Mantella proxy → Qwen в браузере, Playwright)
body: { prompt: "Generate an image.
<промпт>", model: "qwen-image", n:1, size:"1024x1024" }
4. b64_json → bytes; если не PNG → imagescript decode→encode (PNG)
5. job-кэш: memory Map + data/generated-portraits/<game>__<unit>.png/.json
6. Дедуп: если job уже running → { running:true } (второй запрос в Qwen НЕ шлётся)
▼ ответ { imageBase64, width, height }
CharacterDetailModal: превью + «Save & assign»
▼ POST /portrait-manager/add (metadata из досье + imageBase64) → POST /portrait-manager/assign
▼ onPortraitChanged() → rosterVersion+sessionVersion bump → лицо обновляется живо
GET /portrait-manager/generate-result?gameNid&unitNid → { status: idle|running|done|error, … }
— модалка при открытии восстанавливает превью (done) или спиннер+polling (running);
закрытие карточки НЕ теряет результат (генерация живёт на сервере).
```

Требования к прокси: модель **qwen**, авто-режим включён, браузер авторизован в chat.qwen.ai.
Прокси-модуль `mantella_deepseek/src/image_gen.py` шлёт промпт в чат, ждёт появления картинки в последнем
ответе ассистента, вырезает из URL превью `x-oss-process=image/resize…` и скачивает **оригинал**; все
`page.evaluate` обёрнуты в `_safe_eval` (navigation Qwen переживается), baseline пересчитывается при
перестройке DOM.
---