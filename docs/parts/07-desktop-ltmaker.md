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
│   ├── editor/portrait_editor/
│   │   ├── portrait_model.py                  # 🆕 🔑 Static-поддержка: импорт любого размера (≠128×112 → статик, offsets [0,0], файл не перезаписывается), auto_colorkey с alpha-сплющиванием, единый чиби (get_chibi_pixmap: атлас → (w-32,16), статик → кроп головы через alpha+жёсткий порог, кэш по cacheKey)
│   │   ├── portrait_properties.py             # 🆕 Static-режим панели: плашка «Static portrait — W×H», гасятся Smile/Talk/Blink и offsets, превью рисуется целиком без наклейки рта/глаз (кэш по cacheKey+info_offset)
│   │   └── portrait_tab.py                    # вкладка Unit Portrait
│   ├── editor/unit_editor/
│   │   └── unit_model.py                      # 🆕 get_chibi делегирует в portrait_model.get_chibi_pixmap (единый чиби для атласа и статика, кэш по cacheKey)
│   ├── data/resources/
│   │   └── portraits.py                       # 🆕 🔑 PortraitPrefab: сеттер image = единственная точка нормализации статика (ink-bbox → smoothscale вниз → flood-key фона BG_TOL14/HALO26×1 + protect → mini через alpha+жёсткий порог → blink/mouth-патчи копиями мест назначения); аварийный fallback; атлас 128×112 проходит насквозь
│   ├── engine/
│   │   ├── bmpfont.py                         # 🔑 Битмап-шрифт + авто-TTF-фоллбэк (кириллица, Pixelify Sans) + CYR_SIZE_DELTA/CYR_CAP_HEIGHT + baseline-калибровка + LT_FONT_DEBUG
│   │   ├── icons.py                           # 🔑 get_portrait: generic → иконка класса из icons80 (80×72 по icon_index) — сервер повторяет в get-portrait.ts; 🆕 восстановление prefab из PNG при пустом/неполном каталоге + чиби-фоллбэк из главного кадра + _main_view для не-атласов
│   │   ├── dialog.py                          # 📦 Фасад: реэкспорт всех dialog-* модулей
│   │   ├── dialog_box.py                      # 🔑 Dialog / DialogState / DynamicDialogWrapper + flow-автопагинация + широкие портретные боксы (pad 4px)
│   │   ├── dialog_shorthand.py                # Препроцессинг диалогового текста (| → {w}{br}, <br> → {br}, …)
│   │   ├── dialog_overlays.py                 # LocationCard / Credits
│   │   ├── dialog_endings.py                  # Ending / PairedEnding
│   │   ├── title_screen.py                    # 📦 Фасад: реэкспорт всех title-* состояний
│   │   ├── title_start_state.py               # TitleStartState (press START + логотип)
│   │   ├── title_main_state.py                # TitleMainState (New/Load/Restart/Continue/Extras)
│   │   ├── title_mode_state.py                # TitleModeState (выбор сложности/permadeath/growths)
│   │   ├── title_load_state.py                # TitleLoadState (TitleRestartState, TitleAllSavesState)
│   │   ├── title_new_state.py                 # TitleNewState (TitleNewChildState, build_new_game())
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
| `__init__` | `if len(DB.levels) == 0: self.level_menu.create_initial_level()` + выбор `DB.levels[0].nid` | Только
`self.auto_open(project_path)`. Фоллбэк удалён: у `MainEditor` **нет** атрибута `level_menu` → `AttributeError` на любом
пустом проекте |
| `_open()` | Безусловный broadcast `selected_level = DB.levels[0].nid` | `if DB.levels:` → broadcast; иначе статус-бар
«no chapters yet», **без** broadcast `selected_level`/`ui_refresh_signal` (подписчики вроде
`region_painter_menu.set_current_level` падают на `None`) |
| `_open()` | Test-экшены всегда активны | `has_levels = len(DB.levels) > 0` → `test_current_act` / `test_load_act` /
`test_full_act` включаются только при наличии глав |
| `new()` | Безусловный `DB.levels[0].nid` | Выбор первого уровня только `if DB.levels:` |
| `test_play_current` / `test_play` / `test_play_load` | Падали на пустом проекте | Guard `if not DB.levels:` →
`QMessageBox.warning("No Chapters", "…Generate the prologue before testing.")` + `return` |
**Принцип:** редактор **не создаёт уровни сам** — нумерация глав принадлежит серверу.

### Разбиение `title_screen.py`

Исходный `title_screen.py` (~1000 строк, все состояния в одном файле) разбит на 8 модулей по ролям.
Обратная совместимость сохранена: `title_screen.py` теперь фасад, реэкспортирующий все классы, поэтому
`state_machine.py` и прочие клиенты (`from app.engine import title_screen; state_machine.TitleExtrasState`) работают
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