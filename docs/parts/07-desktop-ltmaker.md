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
│   ├── engine/title_screen.py + title_{start,main,mode,load,new,extras,save}_state.py
│   ├── engine/game_menus/menu_options.py     # TitleOption / ModeOption + _has_cyrillic
│   ├── events/event_portrait.py              # левые портреты прижаты при создании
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
| `title_main_state.py` | New/Load/Restart/Continue/Extras |
| `title_mode_state.py` | сложность / permadeath / growths |
| `title_load_state.py` | TitleLoadState, TitleRestartState, TitleAllSavesState |
| `title_new_state.py` | TitleNewState, TitleNewChildState, `build_new_game()` |
| `title_extras_state.py` | Options / Credits / Sound Room / Achievements |
| `title_save_state.py` | TitleSaveState (in-chapter), TitleWaitState |

При разбиении исправлен **циклический импорт** `icons → fonts → … → text_renderer → icons`:
`text_renderer.py` импортирует `draw_icon_by_alias` лениво внутри `render_text()` (как в `tagged_text.py`).
`dialog.py` разбит аналогично — подробности в «💬 Диалоги».

---
