## 🎯 Верность концепту: системные гарантии

Концепт исполняется буквально: драфт проверяется алгоритмически, внутримбоевые моменты компилируются
в события движка, роли каста сверяются с концептом.

### Контракт `ChapterIdea`

Полный тип — в «📊 Ключевые типы». Поля верности:
| Поле | Назначение |
|------|------------|
| `conceptBeats[]` | Атомарный чек-лист: `kind`, `where`, `status` (covered/adapted/dropped) + `note` |
| `battleBeats[]` | Исполняемые моменты: `when` = battle_start / turn / after_combat / enemy_death, `itemAction` |
| `initiationTrial` | Нелетальный ритуал с дружественным NPC вместо убийства «босса-наставника» |
| `castOverrides[]` | Исправление ролей персонажей начального ростера |
| `campaignStageIndexes[]` | Какие этапы кампании покрывает глава |
| `victoryCondition` / `surviveTurns` | defeat_boss · rout_all_enemies · survive_turns · protect_unit · seize_tile ·
reach_tile |
| `loadoutPolicy` | `weaponlessStart` (имена) + `scavengeWeaponInBattle` |
| `economyPolicy` | `currency` (gold/teeth/none), `grantMoney`, `openMarket`, `convoy` |

### Валидаторы с ретраями (`MAX_DRAFT_ATTEMPTS = 3`)

| Валидатор | Что проверяет |
|-----------|---------------|
| `validateConceptCoverage` | чек-лист полный, ≤25% dropped, причины валидны, персонажи упомянуты, политики соответствуют концепту |
| `validateBossAllegiance` | босс ≠ союзник, `firstSeenAs='boss'`, не «friendly gatekeeper», из enemyFaction |
| `validateCastAllegiance` | есть 'ally'-протагонист, ростер без 'boss', каждый 'enemy non-boss' обоснован |
| `validatePlayerInIntro` | каждый 'ally' упомянут в intro |
| `validateInitialCast` | начальный ростер: ally есть, boss нет, enemy обоснован (в `genInitialGameIdea`) |

Ошибка валидатора уходит модели как fix-нота на следующем attempt.

### Approved-draft-store

`data/approved-drafts/<project>-<chapter>.json` хранит **полную** `ChapterIdea` + концепт кампании.
`gen-chapter.ts` по `(projectName, chapterNumber)` использует структуру как есть, если blueprint не менялся, —
второго вызова `genChapterIdea` нет. TTL 24 часа.

### Campaign Blueprint

`game.narrativeOverview` — постоянный концепт кампании: режется на нумерованные этапы (`Уровень N` /
`Level N` / `Stage N`), закрытые этапы трекаются через `campaignStageIndexes` прошлых глав, глава обязана
покрыть следующий открытый этап (пассивные склеиваются с соседними). `plotDirections` — системные
направления (механики, эскалация, финал), **не** конкурирующий план глав.

### Reconciliation ролей

`reconcileRoster` до дизайна юнитов применяет `castOverrides` и детерминированно снимает 'boss' с любого
ростерного персонажа, кроме настоящего босса главы (страховка для старых игр).

### 🆕 Компиляция battleBeats: время, порядок, приоритеты

`assemble-battle-beat-events.ts`. **Порядок исполнения задаётся `priority`, а не порядком в файле:**
движок сортирует события **по возрастанию** (`lt-maker-fork/app/events/event_manager.py:51` —
`sorted(triggered_events, key=lambda x: x.priority)`), при равных приоритетах порядок отдан на волю
обхода `DB.events` и **не гарантирован**. Outro и win-события генерятся с `priority: 20`.
| `when` | Триггер / условие | priority | Смысл |
|--------|-------------------|----------|-------|
| `battle_start` | хвост intro (`introTailCommands`) | — | ритуал/реплика до боя |
| `turn` | `turn_change` + `game.turncount >= N` | `20 + idx` | внутрибоевой момент на ходу N |
| `enemy_death` | `unit_death` + `unit.team == 'enemy'` | `20 + idx` | момент при гибели врага |
| `after_combat` / `battle_end` | **`level_end`** + `True` | **`10 + idx`** | **финал главы**, строго ДО outro |

- ⚠️ `after_combat` больше **не** компилируется в `combat_end` + `True`: такое событие срабатывало в конце
  **первого же боя**, а не главы. Финальные биты живут в `level_end` с приоритетами `10, 11, 12…`
  **по порядку в массиве `battleBeats`** — трофей → конфискация → сцена у костра.
- `battle_end` принимается компилятором как явный синоним финала (для ручных/старых идей); в Zod-схеме
  `BattleBeatSchema.when` по-прежнему четыре значения, модель пишет `after_combat`.
- Индексы приоритетов считаются отдельно внутри каждой группы триггеров (плотные, предсказуемые).
- Все биты `only_once: true`; диалоги битов — **одним** вызовом `batchGenerateNarrativeEvents`
  как `battleBeatConversations`.
- Лог `[battle-beats] Compiled in-battle moments` содержит `order` (`Beat_x@level_end:p10`), счётчики
  `finaleBeats / turnBeats / enemyDeathBeats`, `grantedItems` и `holders`.

### 🆕 Передача предмета: give / take (конфискация)

Резолв имени (`resolveItemNid`) не доверяет `chooseItem` слепо: probe через `processEventItems` с `convoy`
(он принудительно переписывает адресата), затем сверка с каноном FE8 → нормализация регистра/разделителей →
семантический фоллбэк (`helm/trophy → Red_Gem`, `axe → Iron_Axe`, …). Возвращается **валидный** nid.
Семантику адресата собирает **`item-transfer-commands.ts`**:

```text
give → give_item;<получатель>;<nid>
take → move_item;<кто теряет>;<кто забирает>;<nid>          (атомарно, без дубля и без баннеров)
       fallback: remove_item;<loser>;<nid>;no_banner + give_item;<taker>;<nid>;no_choice
```

- **Держатель отслеживается по предыдущим выдачам** (`holders: itemNid → unit`), а не по трактовке
  `itemOwner`: схема описывает его как «кто теряет», модель одинаково часто пишет туда **забирающего**.
  Забирающий = участник ≠ держатель (приоритет у `itemOwner`, если он валидный участник).
  Прежний код при `itemOwner="Krivach"` выдавал предмет **обратно жертве** (`give_item;Snag;…`).
- Порядок аргументов `remove_item` **читается из движка во время выполнения**
  (`app/events/event_commands.py`, `keywords` / `keyword_types` класса команды) — не хардкодится.
  Нераспознанная сигнатура → удаление пропускается с явным warning, событие остаётся рабочим.
- `move_item` предпочтителен: один предмет, один переход, без двух баннеров и без пауз посреди катсцены.
  Если инвентарь получателя полон — движок залогирует предупреждение, предмет останется у жертвы (не краш).
- ⚠️ Грабли парсинга сигнатур: атрибут называется **`keywords`** (без подчёркивания), а `_flags` — с ним;
  `optional_keywords` содержит подстроку `keywords`, поэтому регексп обязан быть заякорен `^\s*_?keywords`.
  Иначе парсер читает `["Party"]` из optional и решает, что команда принимает только партию.

### 🆕 grantedItems: список, а не один слот

`AssembleBattleBeatsResult.grantedItems: Record<string, string[]>` — **все** валидные ниды, выданные юниту
**во время боя** (`battle_start` / `turn` / `enemy_death`), с учётом отобранного (`take` снимает нид у жертвы
и добавляет забирающему). Финальные (`level_end`) выдачи **не учитываются** — они играют после боя и юнита
не вооружают.
Баг «двойной топор»: раньше это был один слот на юнита, и следующая не-оружейная выдача перезатирала оружие
(`Iron_Axe` → `Secret_Book`) → страховка безоружного старта считала юнита безоружным и выдавала **второй**
`Iron_Axe` уже в интро, хотя бит давал его на 1-м ходу.

### Победа, экономика, оружие

- `defeat_boss` → `game.check_dead(bossNid)` + `win_game`; `rout_all_enemies` / `protect_unit` →
  `len(game.get_enemy_units()) == 0`; `survive_turns` → `turn_change` + `turncount >= N`.
  Objective-строки из `ENGINE_UI_STRINGS` → переводимы.
- Экономика не шаблонная: `convoy !== false` → `_convoy`; `openMarket !== false && currency ∉ {none,teeth}` →
  магазин; `grantMoney` (0 при teeth/none) → `give_money`.
- 🆕 `weaponlessStart` → юнит без оружия в `starting_items`; страховка проходимости в `build-events.ts`
  спрашивает **«есть ли среди выданного ВО ВРЕМЯ боя хотя бы одно валидное оружие»**
  (`grantedItems[name] ∪ grantedItems[unitNid]`, пересечение с `WEAPON_NIDS`), а не «был ли какой-то give».
  Персонаж ищется по `unitData.nid`, затем по `characterIdea.firstName` (`weaponlessStart` хранит firstName,
  nid может отличаться после дедупа имён); команда выдаётся по **nid**. Если оружия в бою не будет —
  выдаётся базовое по weapon ranks с warning `no usable weapon is granted during the battle`.

### Партия, целостность, дедупы

`append-party.ts` создаёт запись в `parties.json` для `level.party`. `write-chapter.ts` после всех операций
запускает `assertLevelIntegrity`: сверяет `party` / `roam_unit` / `objective.win` с каноном главы и
перезаписывает при расхождении (защита от перезаписи редактором LT).
`mergeCharacters` (по nid) вместо конкатенации; `get-level-units.ts` — один персонаж = один юнит;
`create-unit-datas.ts` — дедуп по имени. При `chapters.pop()` из characters / usedPortraits / deadCharacters
удаляются только те, кто больше нигде не используется.
🆕 Уже записанную главу приводит к этим правилам CLI `ai/events/reapply-battle-beats.ts`
(тайминг/приоритеты, порядок, семантика take, дедуп дублей, снятие лишней выдачи в интро) —
см. «🔧 Перекомпоновка уже записанных битов» в части 12. Регенерация главы не требуется.
---

## 🌐 Переводы событий: `_source` как источник правды

Движок исполняет `event._source` и **не читает** `_translations`, поэтому перевод пишется в сам `_source`
файла `events.json`, английский канон сохраняется параллельно.

```text
genChapter → _source = EN-канон → translateStrings → appendEvents:
_source_original = EN-канон, _source = перевод;  в БД остаётся английский _source
```

**`append-events.ts`** — контент-aware: для кириллических языков (`ru`, `uk`, `bg`, `be`, `sr`, `mk`) собирает
три кандидата (`_source`, `_source_original`, `_translations[lang]`) и выбирает EN-канон по латинице,
перевод — по кириллице. Имена полей игнорируются → инверсия полей от старых багов самолечится.
Для некириллических языков — доверие полям. Без перевода EN-канон всё равно сохраняется в `_source_original`.
**Кнопка Translate** (`translateGameEvents`) читает записанный `events.json`, так же контент-aware находит
канон и перевод, переиспользует готовый перевод без LLM только если он на целевом языке, параллелен канону
и отличается от него. Если EN-канона нет, а кириллический массив есть — событие переиспользуется,
`_source_original` русским не затирается.
🆕 **Читалка Chapter Story** читает именно живой файл проекта (не БД), поэтому показывает переведённый
сценарий; EN-канон берётся из `_source_original` и сопоставляется **по индексу**, при несовпадении длин
оригинал не подставляется. Тот же контент-aware обмен при инверсии полей.

### Правила перевода

- `speak;<speaker>;<text>` — только `<text>`; `message;<text>` — текст.
- `choice;<nid>;<displayText>;<opt1,opt2,…>` — `displayText` и **все** опции в том же порядке.
- `chapter_title`, `narrate`, `alert`, `banner`, `textbox` — текстовый аргумент (`GENERIC_TEXT_ARGS`).
- Хвостовые аргументы (позиция портрета, стиль, флаги) сохраняются при пересборке.
- `take()` подставляет оригинал при нехватке перевода. Сбой **нефатален**:
  `Translation failed — continuing with English only`.
- `.po` → `.mo` через Babel (дата `%Y-%m-%d %H:%M`) или fallback `msgfmt`.

---

## 🔤 UI-строки движка: `translations.json` + ENGINE_UI_STRINGS

Движок: `text_funcs.translate(key)` → `DB.translations.get(key).text`, ключ = **точная английская строка**.
Три источника: родные записи `translations.json` (редакторские строки из `base.pot` пропускаются) →
`ENGINE_UI_STRINGS` (~200 курируемых игровых меток) → `UI_TRANSLATION_OVERRIDES` (жёсткие короткие метки
поверх спрайтов фиксированной ширины: New/Load/Restart/Continue/Extras, `press START`).
**`translateStrings`:** дедупликация; чанки по 8000 символов / 120 строк; дисковый кэш
`vector-db/data/ui-translation-cache/<lang>.json`, включая идентичные короткие токены («MVP», «HP»).
**Повторный Translate:** `.po` переводит только новое; UI-строки из кэша; события с готовым
`_translations[lang]` той же длины — без LLM; лор с тем же языком пропускается.
---

## 🌐 Перевод лора персонажей

Канон `characterIdea` остаётся английским; перевод — display-only `characterIdea_translated` + маркер
`characterIdea_translated_lang`. Группировка и фильтры работают по канону.
Переводимые поля: `personality`, `classDirection`, `backstory`, `physicalDescription`, `inGameDescription`,
`deathQuote`, `role`, `description`, `motivation`, `gender`, `age`, `affinity`, `firstSeenAs`.
Имена (`firstName`, `fullName`) **никогда** не переводятся.
Точки генерации: `create-next-chapter.ts` (новые персонажи, нефатально, до перевода событий) и
`translate-locale.ts` (кнопка Translate, идемпотентно по языку). В карточке — паттерн `LoreText`.
---

## 🎯 Валидация классов

`getProjectClassNids(projectNameEndingInDotLtProj)` читает `game_data/classes.json` проекта и кэширует nid'ы.
**`resolveKlassNid(candidate, validNids, opts)`** (`ai/create-unit-data/resolve-klass.ts`):
точное совпадение → нормализованное (регистр/пробелы/подчёркивания) → фоллбэк по роли:
`civilian` → Citizen → Recruit → Soldier → Fighter; `boss` → General → Hero → Warrior → Berserker;
`combat` → Fighter → Mercenary → Cavalier → Brigand → Archer → первый класс из `validNids`.
Пустой `validNids` → кандидат остаётся как есть. Каждый фоллбэк логируется.
Применяется в `create-unit-data.ts`, `create-unit-datas.ts`, `get-level-units.ts` (дженерики),
`build-new-characters.ts` (`Civilian` → `Citizen`) и в `write-character.ts` перед `appendUnit`.
`projectNameEndingInDotLtProj` протянут через `genChapter` / `build-level` / `build-new-characters`.