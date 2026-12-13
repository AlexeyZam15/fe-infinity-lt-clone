## 🎯 Верность концепту: системные гарантии
Проблема: раньше пайплайн терял ~66% битов пользовательского концепта. Причины:
1. **Двойной драфт**: `/draft-chapter-idea` → review → `/generate-next-chapter` → внутри gen-chapter снова
`genChapterIdea` по плоскому тексту. Второй LLM-проход перепридумывал каст и роли.
2. **Проза вместо событий**: `ChapterIdea.battle` был только текстом, внутримбоевые моменты (трофей, отбор добычи)
физически не выполнялись движком.
3. **Шаблонный boilerplate**: `build-events.ts` жёстко добавлял `arrange_formation` + `_convoy` + 10×`add_market_item` +
`give_money;1000` независимо от концепта.
4. **Обязательный босс-слот**: любой крупный персонаж из концепта (даже дружественный варбосс) попадал в слот `boss` →
убивался через `win_game`.
5. **Инверсия ролей в ростере**: `genInitialGameIdea` мог выдать нобов-наставников как `boss`, без `ally` протагониста.
6. **Дубли в ростере**: `Krivach` и `Gorgutz` размножались при каждой перегенерации главы (`regenerate-current-chapter`
не чистил `newCharacters`).
### Контракт `ChapterIdea`
```typescript
interface ChapterIdea {
title, intro, battle, outro,
boss: CharacterIdea,                          // firstSeenAs='boss', всегда враг
newPlayableUnits?, newNonBattleCharacters?,
enemyFaction: EnemyFaction,
// 🆕 Верность концепту
conceptBeats?: ConceptBeat[]                  // Атомарный чек-лист требований концепта
battleBeats?: BattleBeat[]                    // Исполняемые внутримбоевые моменты
initiationTrial?: InitiationTrial             // Нелетальный ритуал с дружественным NPC
castOverrides?: CastOverride[]                // Исправление ролей персонажей из начального ростера
campaignStageIndexes?: number[]               // Какие этапы кампании покрывает глава
victoryCondition?: VictoryCondition           // defeat_boss | rout_all_enemies | survive_turns | protect_unit | seize_tile | reach_tile
surviveTurns?: number
loadoutPolicy?: { weaponlessStart?, scavengeWeaponInBattle? }
economyPolicy?: { currency?, grantMoney?, openMarket?, convoy? }
endOfChapterChoice?: { displayText, options } // Только нелинейные главы
displayTranslation?: ChapterDisplayTranslation
}
```
### Четыре валидатора с ретраями (MAX_DRAFT_ATTEMPTS = 3)
| Валидатор | Что проверяет |
|-----------|---------------|
| `validateConceptCoverage` | conceptBeats полный, ≤25% dropped, причины валидны, все персонажи упомянуты, политики соответствуют концепту |
| `validateBossAllegiance` | босс ≠ союзник, firstSeenAs='boss', профиль не «friendly gatekeeper» |
| `validateCastAllegiance` | есть 'ally' протагонист, ростер без 'boss', каждый 'enemy non-boss' обоснован, override валидны |
| `validatePlayerInIntro` | каждый 'ally' упомянут в intro |
### Approved-draft-store (устранение двойного драфта)
`server/data/approved-drafts/<project>-<chapter>.json` хранит **полную** `ChapterIdea` (со всеми новыми полями) +
концепт кампании. `gen-chapter.ts` ищет по `(projectName, chapterNumber)` и, если blueprint не менялся, **использует
структуру как есть** без второго LLM-вызова. TTL = 24 часа.
### Campaign Blueprint (постоянный концепт)
`game.narrativeOverview` передаётся в `genChapterIdea` как `narrativeOverview`. Драфтер:
- режет концепт на нумерованные этапы (`Уровень N` / `Level N` / `Stage N`);
- отслеживает какие этапы закрыты через `campaignStageIndexes` предыдущих глав;
- текущая глава обязана покрывать следующий открытый этап (пассивные этапы без боя склеиваются с соседними);
- `plotDirections` — системные направления (механики, эскалация, символический финал), **не** конкурирующий план глав.
### Reconciliation ролей
В `gen-chapter.ts` функция `reconcileRoster` перед дизайном юнитов применяет `castOverrides` к
`initialGameIdea.characterIdeas` и **детерминированно** снимает 'boss' с любого ростерного персонажа (кроме настоящего
босса главы). Это страховка для старых игр, где ростер уже сохранён с неверными ролями.
### Компиляция battleBeats
`assemble-battle-beat-events.ts` превращает `BattleBeat[]` в реальные события движка:
- `battle_start` → команды в хвост intro
- `turn` → событие `turn_change` с `game.turncount >= N`
- `after_combat` → `combat_end`
- `enemy_death` → `unit_death`
- `itemAction='give'/'take'` → `give_item;<recipient>;<resolvedNid>` (itemNid резолвится через `processEventItems` с
convoy-пробой, чтобы не затереть получателя)
Диалоги для битов генерируются в **одном** `batchGenerateNarrativeEvents`-вызове как `battleBeatConversations` (
Record<
nid, conversation>).
### Победа по концепту
`assembleLevel` и `buildEvents` читают `victoryCondition`:
- `defeat_boss` → `game.check_dead("${bossNid}")` + `win_game`
- `rout_all_enemies` / `protect_unit` → `len(game.get_enemy_units()) == 0`
- `survive_turns` → `turn_change` + `game.turncount >= N`
Objective-строки берутся из `ENGINE_UI_STRINGS` (`"Defeat boss"`, `"Defeat all enemies"`, `"Survive"`,
`"Party dies"`),
поэтому они переводимы.
### Экономика и оружие под концепт
В `build-events.ts` пролог больше не выдаёт шаблонный boilerplate безусловно:
- `economyPolicy.convoy !== false` → `game_var;_convoy;True`
- `economyPolicy.openMarket !== false && currency ∉ {none, teeth}` → магазин
- `economyPolicy.grantMoney` (или 0 если teeth/none) → `give_money`
В `create-unit-datas.ts` при `loadoutPolicy.weaponlessStart` содержит имя персонажа — у него **не выдаётся оружие**,
только неоружейные предметы. В `build-events.ts` такому юниту на старте выдаётся `give_item` с базовым оружием по его
weapon ranks (страховка проходимости), **если** battleBeat не выдаёт оружие в бою.
### Партия и целостность уровня
`append-party.ts` создаёт запись в `parties.json` для `level.party` (клонированием шаблона), чтобы ссылка не вела в
пустоту. `write-chapter.ts` после всех операций запускает `assertLevelIntegrity` — сверяет `party`/`roam_unit`/
`objective.win` в levels.json с каноном главы и перезаписывает при расхождении. Это защита от перезаписи файла
редактором LT.
### Чистка ростера при перегенерации
`regenerate-current-chapter.ts` при `chapters.pop()` теперь удаляет из `game.characters` и `game.usedPortraits` только
тех персонажей, кто **нигде больше не используется** (нет в оставшихся главах и на их картах). `deadCharacters` тоже
очищается от смертей удалённой главы. `create-next-chapter.ts` сливает ростер через `mergeCharacters` (по nid) вместо
конкатенации — дублей больше не возникает.
---
## 🌐 Переводы событий: `_source` как источник правды для движка
Движок Lex Talionis исполняет команды из `event._source` (через `EventPrefab.source`). Поле `_translations` **движок не
читает**. Поэтому чтобы игра реально показывала переведённый текст, перевод должен быть записан **в сам `_source`
файла `events.json`**. Английский канон сохраняется параллельно.
### Как это работает
```text
1. genChapter → события в памяти: _source = английский канон
2. createNextChapter → translateStrings → массив переводов
3. appendEvents:
├─ Если targetLanguage задан:
│   event._source_original = event._source   (английский канон)
│   event._source          = перевод          (движок исполнит это)
└─ В БД (game.chapters[i].events) сохраняется английский _source (канон)
```
### `append-events.ts` — ключевая функция
Принимает `targetLanguage` через `writeChapter`. Для каждого события **контент-aware** определяет, где английский канон,
а где перевод:
- Для кириллических языков (`ru`, `uk`, `bg`, `be`, `sr`, `mk`) собирает все три кандидата (`_source`,
`_source_original`, `_translations[lang]`) и выбирает:
- **EN-канон** = массив с латиницей и без кириллицы (`isEnglishLines`);
- **RU-перевод** = массив с кириллицей (`hasCyrillic`).
- Это само-лечит **инверсию полей**, которая могла произойти из-за старых багов (когда `_source` содержал английский,
`_source_original` — русский, а `_translations.ru` снова английский). Имена полей игнорируются, решение принимается
только по содержимому.
- Неконтентный фоллбэк (не кириллический язык) доверяет полям, как раньше.
- 🆕 **Если перевода нет** (targetLanguage не задан или упал переводчик), английский канон **всё равно сохраняется** в
`_source_original` — раньше он терялся, если перевод падал.
### Кнопка Translate для существующих игр
`translate-locale.ts::translateGameEvents` читает уже записанный `events.json` проекта и **контент-aware** находит канон
и существующий перевод:
- Собирает три кандидата из `_source`, `_source_original`, `_translations[lang]`.
- Переиспользует готовый перевод без LLM **только** если он действительно на целевом языке, параллелен канону и
отличается от него.
- 🆕 Если английского канона нет (потерялся из-за старых багов), но есть кириллический массив — событие переиспользуется
без LLM, `_source_original` НЕ затирается русским.
- Переводит **все** текстовые команды:
- `speak;<speaker>;<text>` → только `<text>`.
- `message;<text>` → `<text>`.
- `choice;<nid>;<displayText>;<opt1,opt2,...>` → `displayText` + **все** опции.
- `chapter_title`, `narrate`, `alert`, `banner`, `textbox` → их текстовый аргумент (таблица `GENERIC_TEXT_ARGS`).
- Хвостовые аргументы команд (позиция портрета, стиль, флаги choice и т.п.) **сохраняются** при пересборке — раньше они
терялись.
- Перезаписывает `_source` файла и кладёт перевод в `_translations[lang]` (для повторного перевода).
- Также компилирует `.po` → `.mo` через Babel (`%Y-%m-%d %H:%M` — Babel-совместимый формат даты) или fallback `msgfmt`.
- UI-строки пишутся в `game_data/translations.json` через `appendTranslations`.
### Правила перевода событий
- `speak;<speaker>;<text>` — переводится только `<text>`.
- `message;<text>` — переводится.
- `choice;<nid>;<displayText>;<opt1,opt2,...>` — переводятся `displayText` и **все** опции, в том же порядке.
- Функция `take()` безопасна: если перевод пустой или его не хватает — подставляется оригинал.
- Сбой перевода **не фатален**: пайплайн продолжается на английском, в логе
`Translation failed — continuing with English only`.
---
## 🔤 UI-строки движка: `translations.json` + ENGINE_UI_STRINGS
Движок ищет строки через `text_funcs.translate(key)` → `DB.translations.get(key).text`. Ключ = **точная английская
строка**. Перевод лежит в `game_data/translations.json`.
### Три источника переводов
1. **Родные записи `translations.json`** — те, что уже есть в файле (описания настроек, shop-строк, record headers и
т.п.). Редакторские строки из `base.pot` пропускаются.
2. **`ENGINE_UI_STRINGS`** (`engine-ui-strings.ts`) — курируемый список игровых меток: меню титульника, внутриигровое
меню, магазин, статы, типы оружия и т.д. ~200 строк.
3. **`UI_TRANSLATION_OVERRIDES`** — жёсткие переводы коротких меток поверх спрайтов фиксированной ширины (меню
New/Load/Restart/Continue/Extras, `press START`). Машинный перевод тут даёт слишком длинные слова, поэтому они
зафиксированы вручную.
### Оптимизация `translateStrings`
- **Дедупликация:** одинаковые строки переводятся один раз.
- **Бюджет символов:** чанки по 8000 символов / 120 строк (раньше было 30 строк независимо от длины — для коротких
меток это давало ~11 вызовов вместо 1–2).
- **Кэш на диске:** `server/vector-db/data/ui-translation-cache/<lang>.json` хранит английский канон и перевод;
повторный клик Translate не дёргает LLM.
- 🆕 **Кэширование идентичных переводов коротких токенов** (без пробелов, например «MVP», «HP»): модель оставляет
их как есть, и раньше условие `t !== s` не давало им попасть в кэш → повторный LLM каждый клик. Теперь короткие
идентичные переводы кэшируются.
### Повторный Translate
- `.pot` → `.po`: читает уже переведённое из messages.po, переводит только новое.
- UI-строки: берёт из кэша.
- События: если `_translations[lang]` уже есть и совпадает по длине с каноном — применяется без LLM.
- 🆕 Лор персонажей: поля, уже переведённые на тот же язык, пропускаются (без LLM).
---
## 🆕 Перевод лора персонажей: `characterIdea_translated`
### Механизм
Канон `characterIdea` остаётся английским. Перевод кладётся в отдельную
**display-only копию** `characterIdea_translated` + маркер языка `characterIdea_translated_lang`.
Фильтрация/группировка по `gender`/`firstSeenAs` продолжают работать по канону.
### Переводимые поля
`personality`, `classDirection`, `backstory`, `physicalDescription`, `inGameDescription`, `deathQuote`,
`role`, `description`, `motivation`, `gender`, `age`, `affinity`, `firstSeenAs`.
Имена (`firstName`, `fullName`) **никогда не переводятся**.
### Точки генерации
| Место | Когда |
|-------|-------|
| `create-next-chapter.ts` | При генерации главы для новых персонажей (нефатально, до перевода событий) |
| `routes/translate-locale.ts` | По кнопке Translate для существующих игр (идемпотентно по языку) |
### Идемпотентность
`translate-character-lore.ts` пропускает поля, уже переведённые на тот же язык
(`characterIdea_translated_lang === targetLanguage` + поле непустое и отличается от канона).
При смене языка — переводит заново. Повторный Translate **не дёргает LLM** для уже переведённого лора.
### Отображение в карточке
`CharacterDetailModal` использует паттерн `LoreText`: перевод основным текстом,
английский оригинал — под спойлером «Original (English)». Для коротких полей
(Gender/Age/Affinity/Class direction/Role) — просто переведённое значение.
---
## 🎯 Валидация классов: `resolveKlassNid` + `getProjectClassNids`
### Проблема (было)
- `build-new-characters.ts` хардкодил `klass: "Civilian"` для небоевых персонажей — такого класса нет в `classes.json`,
игра падала при загрузке.
- FE8ClassToLTNidMap + LLM могли выдавать имена, не присутствующие в реальном списке классов конкретного проекта (
кастомные `Wall25`, `Snag20` и т.п.).
- Фоллбэки в `batch-design-units.ts` (`"Cavalier"`, `"Monk"`, `"Bishop"`) были FE8-именами без сверки с проектом.
### Решение
**Единый валидатор `resolveKlassNid(candidate, validNids, opts)`** в `server/ai/create-unit-data/resolve-klass.ts`:
1. Точное совпадение с `validNids`.
2. Нормализованное совпадение (игнор регистра, пробелов, подчёркиваний).
3. Фоллбэк по роли из существующих классов:
- `civilian` → `Citizen → Recruit → Soldier → Fighter`
- `boss` → `General → Hero → Warrior → Berserker → ...`
- `combat` → `Fighter → Mercenary → Cavalier → Brigand → Archer → ...`
4. Крайний случай: первый класс из `validNids`.
5. Если `validNids` пуст (проект не передан / classes.json не читается) — best-effort, кандидат остаётся как есть.
Каждый фоллбэк логируется (`[resolve-klass] Unknown class "X" -> fallback "Y"`).
**`getProjectClassNids(projectNameEndingInDotLtProj)`** в `server/game-engine-io/get-project-class-nids.ts` читает
`game_data/classes.json` проекта и кэширует список nid'ов (файл не меняется во время генерации).
### Точки применения
| Место | Что было | Что стало |
|-------|----------|-----------|
| `create-unit-data.ts` | `klass: FE8ClassToLTNidMap[klass]` | `resolveKlassNid(FE8ClassToLTNidMap[klass], validNids, {role, unitName})` |
| `create-unit-datas.ts` | то же | то же |
| `get-level-units.ts` (дженерики) | `klass: FE8ClassToLTNidMap[ge.class]` | `resolveKlassNid(...)` |
| `build-new-characters.ts` (небоевые) | `klass: "Civilian"` | `resolveKlassNid("Civilian", validNids, { role: "civilian" })` → `Citizen` |
| `write-character.ts` | без предохранителя | `resolveKlassNid` перед `appendUnit` (страховка от любых путей) |
| `gen-chapter.ts`, `build-level.ts`, `build-new-characters.ts` | не принимали `projectName` | принимают `projectNameEndingInDotLtProj` и протягивают его через `genChapter` |
---
