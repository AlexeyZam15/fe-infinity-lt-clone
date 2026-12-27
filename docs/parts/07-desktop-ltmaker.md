## 3. **Electron (`electron/`)** — Desktop-обёртка

```text
electron/
├── main.js              # main process + ipcMain.handle('dialog:open-portrait')
├── preload.js           # contextBridge whitelist (+ 'dialog:open-portrait' в invoke)
├── api-key-manager.js   # API-ключи (localStorage)
└── python_embed/        # embedded Python + pygame-ce 2.3.2 (запасной путь: bin/python/python_embed/)
```

`run-game.ts` / `run-editor.ts` делают `Deno.chdir(ltMakerPath)` и спавнят `..\electron\python_embed\python.exe`
с обёрткой `run_with_embedded_python.py` / `run_editor_with_embedded_python.py` (fire-and-forget). **Не `.venv`.**
Нативный пикер: `resolvePortraitsDir(hint)` → `dialog.showOpenDialog` → PNG в base64 (см. «🖼️ Нативный выбор PNG»).

---

## 4. **Landing (`landing/`)** — Next.js

`app/page.tsx` · `app/layout.tsx` · `package.json`.

---

## 5. **LT Maker Fork (`lt-maker-fork/`)** — редактор Lex Talionis

Открытие проектов (`POST /run-editor`), тестирование глав, правка карт/юнитов/событий.

```text
lt-maker-fork/
├── run_with_embedded_python.py / run_editor_with_embedded_python.py   # Windows-обёртки
├── run_engine_for_project.py / run_editor_for_project.py / run_editor.py   # dev (macOS/Linux)
├── requirements_{engine,editor,dev}.txt      # pygame-ce==2.3.2, PyQt5, pyinstaller
├── app/
│   ├── editor/main_editor.py                 # главное окно; переживает проект без глав
│   ├── editor/portrait_editor/               # portrait_model (static-импорт, auto_colorkey, единый чиби),
│   │                                         # portrait_properties (static-режим), portrait_tab
│   ├── editor/unit_editor/unit_model.py      # get_chibi → portrait_model.get_chibi_pixmap
│   ├── data/resources/portraits.py           # PortraitPrefab.image — точка нормализации статика
│   ├── engine/bmpfont.py                     # битмап + TTF-фоллбэк кириллицы
│   ├── engine/icons.py                       # generic → icons80; recover prefab; чиби-фоллбэк; _main_view
│   ├── engine/dialog.py + dialog_{shorthand,box,overlays,endings}.py
│   ├── engine/engine.py + driver.py          # 🆕 ESC не выходит из игры; handle_escape() маршрутизирует ESC
│   ├── engine/esc_option_menu.py             # 🆕 subclass 'option_menu': Quit Game всегда + lite для заставок
│   ├── engine/state_machine.py               # 🆕 'option_menu' → EscOptionMenuState (имя сохранено)
│   ├── engine/title_screen.py + title_{start,main,mode,load,new,extras,save}_state.py
│   ├── engine/game_menus/menu_options.py     # TitleOption / ModeOption + _has_cyrillic
│   ├── events/event_portrait.py              # левые портреты прижаты при создании
│   ├── events/event_state.py                 # 🆕 turnwheel-лок переживает pause/resume (ESC-пауза)
│   └── events/speak_style.py                 # SpeakStyleLibrary + 5 новых стилей
├── locale/base.pot + <lang>/LC_MESSAGES/messages.{po,mo}
├── default.ltproj/                           # шаблон новых проектов — источник CyrillicFont.ttf
├── testing_proj.ltproj/ · _*.ltproj/ · autosave_*.ltproj/   # проекты и автосейвы (шрифт ставится и в них)
└── *.ltproj/
    ├── game_data/  units.json (portrait_nid, klass) · classes.json (nid, icon_nid/icon_index) ·
    │               parties.json · events.json (_source/_source_original/_translations) ·
    │               levels.json (дженерики) · translations.json (UI-строки)
    └── resources/  portraits/ (+portraits.json offsets) · icons80/ (Generic_Portrait_*.png) ·
                    fonts/CyrillicFont.ttf (+.bak ранний, +.bak2 предыдущий)
```

Каталоги-бэкапы `*.ltproj.bak.*` установщиком шрифта не трогаются.

Переназначение портрета (в редакторе или через `/portrait-manager/assign`) меняет `portrait_nid` в `units.json` —
игра и сайт используют новое имя файла; сайт дополнительно гидратирует `unitData` и шлёт `?project=<directory>`.
Карточка при этом показывает только сгенерированную информацию.

### Проекты без глав (pre-prologue) — `main_editor.py`

Сервер создаёт проект **без единого уровня** до пролога, редактор это переживает:

- `__init__` — только `auto_open(project_path)`; фоллбэк `create_initial_level()` удалён
  (у `MainEditor` нет атрибута `level_menu` → был `AttributeError`);
- `_open()` — broadcast `selected_level` только `if DB.levels:`, иначе статус-бар «no chapters yet»
  (подписчики вроде `region_painter_menu.set_current_level` падали на `None`);
- Test-экшены (`test_current_act` / `test_load_act` / `test_full_act`) активны только при наличии глав;
- `new()` — выбор первого уровня только `if DB.levels:`;
- `test_play_current` / `test_play` / `test_play_load` — guard `if not DB.levels:` →
  `QMessageBox.warning("No Chapters", "…Generate the prologue before testing.")`.

**Принцип:** редактор не создаёт уровни сам — нумерация глав принадлежит серверу.

### Разбиение `title_screen.py`

Фасад с реэкспортами (`__all__`) — `state_machine.py` и прочие клиенты работают без правок.

| Модуль | Содержит |
|--------|----------|
| `title_start_state.py` | «press START» + логотип |
| `title_main_state.py` | New/Load/Restart/Continue/Extras + 🆕 Quit Game (подтверждение `option_child`) |
| `title_mode_state.py` | сложность / permadeath / growths |
| `title_load_state.py` | TitleLoadState, TitleRestartState, TitleAllSavesState |
| `title_new_state.py` | TitleNewState, TitleNewChildState, `build_new_game()` |
| `title_extras_state.py` | Options / Credits / Sound Room / Achievements |
| `title_save_state.py` | TitleSaveState (in-chapter), TitleWaitState |

При разбиении исправлен **циклический импорт** `icons → fonts → … → text_renderer → icons`:
`text_renderer.py` импортирует `draw_icon_by_alias` лениво внутри `render_text()` (как в `tagged_text.py`).
`dialog.py` разбит аналогично — подробности в «💬 Диалоги».

### 🆕 ESC-меню и выход из игры

**Правило:** ESC **никогда не закрывает игру** (в т.ч. в debug-режиме). Выход — только через пункт
**Quit Game** с подтверждением Yes/No (`engine.fast_quit`) или крестиком окна. Soft-reset
SELECT+BACK+START, скриншоты и FPS-оверлей не тронуты.

| Файл | Правка |
|------|--------|
| `app/engine/engine.py` | из `get_events()` убран ESC→`terminate()` (срабатывал при `cf.SETTINGS['debug']`); в `key_map` добавлен `"escape"` |
| `app/engine/driver.py` | `esc_pressed()` + `handle_escape()` — ESC транслируется по текущему состоянию до `state.update()` |
| 🆕 `app/engine/esc_option_menu.py` | `EscOptionMenuState(OptionMenuState)` — Quit Game всегда + lite-режим для заставок |
| `app/engine/state_machine.py` | `'option_menu'` → `EscOptionMenuState`; **имя состояния не менялось** → сейвы/саспенды совместимы |
| `app/engine/title_main_state.py` | пункт **Quit Game** в главном меню + подтверждение через `option_child` |
| `app/events/event_state.py` | `previous_turnwheel_lock` инициализируется только при первом старте события — pause/resume не сбрасывает лок |

`general_states.py` **не переписывался** — всё поведение добавлено subclass'ом и маршрутизацией в driver.

**Маршрутизация ESC (`driver.handle_escape`):**

| Текущее состояние | Действие |
|-------------------|----------|
| `free` / `free_roam` | открыть `option_menu` (полное меню, теперь всегда с Quit Game) |
| `event` / `player_choice` / `chapter_title` **внутри боя** | открыть `option_menu` в **lite**-режиме: Resume / Options / Quit Game |
| `base_main` / `prep_main` | сразу `settings_menu` (точная копия ветки 'Options', через `transition_to`) |
| открытые меню: `option_menu`, `option_child`, `settings_menu`, `objective_menu`, `unit_menu`, `info_menu`, `dialog_log`, `minimap`, юнит-флоу (`move` / `menu` / `item` / таргетинг / trade), магазины, `turnwheel`, base/prep-подменю, `title_extras` | inject `BACK` = закрыть/отмена → ESC работает как toggle |
| боевые анимации, `phase_change`, `ai`, level-up, титульники, Credits/base-конво | ESC игнорируется |

Guard'ы: `game.state.temp_state` непуст → ESC игнорируется в этом кадре; заставка считается боевой только
если `game.level` загружен и в стеке нет состояний `title*` / `base*` / `overworld*` (титровые Credits и
base-конво тоже идут как `event`, но без боевой карты — MapState-пауза там не открывается).

**`EscOptionMenuState`:**

- зарегистрирован под ванильным именем `'option_menu'` → Quit Game появляется и в ESC-меню, и в обычном
  меню по SELECT на пустую клетку / START в roam (ванилла показывала его только в fullscreen);
- Quit Game вставляется после 'Options'; подтверждение — штатный `OptionChildState`
  (Yes → `engine.fast_quit = True`); `info_desc = None` у Quit Game/Resume — INFO не показывает сырой `*_desc`;
- **lite-режим**: driver ставит `game.memory['esc_pause_lite'] = True`, `start()` читает и сбрасывает флаг;
  `_populate_options()` возвращает только **Resume / Options / Quit Game** — без End / Turnwheel / Suspend / Save,
  чтобы нельзя было сломать скрипт события; `Resume` → `game.state.back()`; флаг не сохраняется — после загрузки
  сейва меню снова полное;
- пауза поверх события безопасна: тот же паттерн, что `dialog_log` по INFO; `EventState.begin()` при возврате
  не переинициализирует лок turnwheel (фикс в `event_state.py`).

**Главное меню (`title_main_state.py`):** `options.append('Quit Game')` — последний пункт после Extras.
SELECT → `option_child` с `game.memory['option_menu'] = ('center', WINHEIGHT // 2 - 16)` — **tuple, не объект
меню**: у `menus.Main` нет атрибута `topleft`, передача его как родителя роняет `Choice.get_topleft`.
Yes → выход, No / ESC → назад в меню.

**Переводы:** `"Quit Game": "Выход"` и `"Resume"` уже есть в `ENGINE_UI_STRINGS`; в `translations.json`
проекта они появятся после очередного **Translate** (до этого пункты подписаны по-английски).