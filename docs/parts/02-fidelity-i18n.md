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
| `victoryCondition` / `surviveTurns` | defeat_boss · rout_all_enemies · survive_turns · protect_unit · seize_tile · reach_tile |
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

### Компиляция battleBeats

`assemble-battle-beat-events.ts`: `battle_start` → хвост intro; `turn` → `turn_change` + `turncount >= N`;
`after_combat` → `combat_end`; `enemy_death` → `unit_death`; `itemAction` → `give_item;<recipient>;<resolvedNid>`
(nid резолвится через `processEventItems` с convoy-пробой). Диалоги битов — **одним** вызовом
`batchGenerateNarrativeEvents` как `battleBeatConversations`.

### Победа, экономика, оружие

- `defeat_boss` → `game.check_dead(bossNid)` + `win_game`; `rout_all_enemies` / `protect_unit` →
  `len(game.get_enemy_units()) == 0`; `survive_turns` → `turn_change` + `turncount >= N`.
  Objective-строки из `ENGINE_UI_STRINGS` → переводимы.
- Экономика не шаблонная: `convoy !== false` → `_convoy`; `openMarket !== false && currency ∉ {none,teeth}` →
  магазин; `grantMoney` (0 при teeth/none) → `give_money`.
- `weaponlessStart` → юнит без оружия в `starting_items`; на старте боя выдаётся базовое оружие по weapon
  ranks (страховка проходимости), **если** battleBeat не выдаёт оружие в бою.

### Партия, целостность, дедупы

`append-party.ts` создаёт запись в `parties.json` для `level.party`. `write-chapter.ts` после всех операций
запускает `assertLevelIntegrity`: сверяет `party` / `roam_unit` / `objective.win` с каноном главы и
перезаписывает при расхождении (защита от перезаписи редактором LT).
`mergeCharacters` (по nid) вместо конкатенации; `get-level-units.ts` — один персонаж = один юнит;
`create-unit-datas.ts` — дедуп по имени. При `chapters.pop()` из characters / usedPortraits / deadCharacters
удаляются только те, кто больше нигде не используется.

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

---
