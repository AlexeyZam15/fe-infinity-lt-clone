## 🔤 Кириллица и TTF-фоллбэк шрифта

Битмап-атласы движка (`text.png`, `convo.png`, `bconvo.png` …) содержат только ASCII.
`lt-maker-fork/app/engine/bmpfont.py` подставляет TTF для отсутствующих глифов.

```text
Инициализация: явный fallback_ttf ресурса → иначе _discover_fallback_ttf(directory)
(.ttf рядом с .idx/.png, приоритет имени с "cyrillic") → кэш _TTF_CACHE по (absPath, size).
Рендер: char в chartable → blit из атласа; иначе pygame.font.Font(antialias=False):
outline — 1 px ring в secondary colour (4-offset blit); stacked — highlight primary, shadow (+1,+1);
кэш _GLYPH_CACHE / _INK_CACHE. Нет TTF → матрица 5×7 (контур только при scale ≥ 2).
```

### Размер и baseline

- `target = max(5, min(CYR_CAP_HEIGHT, ref_cap + CYR_SIZE_DELTA))`, `ref_cap` — cap-height эталонного
  латинского глифа атласа (`H/A/E/M/N/O/X/h/a/e`, после снятия 1-px контура).
- **`CYR_SIZE_DELTA = -2`** — кириллица на 2 px мельче латинского cap-height.
- **`CYR_CAP_HEIGHT = 7`** — потолок для **всех** шрифтов. Pixelify Sans чист только на «родных» точках
  сетки: size 13 (cap 9) даёт правую палку «н» в 2 px, size 10 (cap 7) — чистый. Перебор `5 … height+6`
  по пробам `Н` / `H` / `О` без AA.
- **Baseline — `self._ref_base - face.get_ascent()`**, не `bbox.bottom`: иначе буквы с descender'ами
  (`р у д щ ц`) подпрыгивали бы («ЗагРУзить», «игРа»).

### Propagation и текущий шрифт

`initialize-project.ts` font-логики не содержит: новые проекты получают `CyrillicFont.ttf` **копированием
шаблона `default.ltproj`** → при смене шрифта обновлять и шаблон (это делает `install-cyr-font.ps1`).
Правки `fonts.json` не нужны.
**Текущий шрифт — Pixelify Sans**, size 10 / cap 7, во всех `*.ltproj` с MD5-верификацией.
Бэкапы рядом: `.bak` — самый ранний (79160 B, md5 `BC65CE966114D46D9861C623B9F7FD59`), **не затирается
никогда**; `.bak2` — предыдущий установленный.
**Отладка:** `LT_FONT_DEBUG=1` → строка `FONT <png>: cell=… ref_cap=… ref_base=… ttf=<file>@<size> …`
на каждый шрифт + дампы глифов в `font_debug/`.

### ⚠️ Физические ограничения рендера

- На ~10 px без AA и с 1-px контуром просветы шириной 1 px не выживают: `ж щ ы ю в з е о а б ф д ё`
  сливаются. Нужны просветы ≥2 px, больший кегль или отказ от контура.
- Пиксельный шрифт на «родной» сетке — практический выход (отсюда `CYR_CAP_HEIGHT = 7`).
- **Превью в браузере (с AA) ≠ рендер в игре.** Сравнивать только движковым `pygame-ce` с `antialias=False`.
- Копирование глифов через `fontTools`-пены теряет хинтинг → нужен `ttfautohint` или битмап-атлас.
- Variable-шрифт pygame рендерит в default-инстансе → перед установкой инстансить в статический Regular.

---

## 🎨 Главное меню: `TitleOption` и кириллица

`TitleOption.draw_text` рисует латиницу шрифтом `chapter` в 5 проходов (4 смещения ±1 px + основная).
У stacked-атласа тень — полое кольцо, поэтому смещения складываются в контур. TTF-тень — **залитый силуэт**,
и те же смещения дают дилатацию: просветы заполняются, буквы превращаются в «блобы».
Фикс в `game_menus/menu_options.py` — хелпер `_has_cyrillic(s)`: кириллица рисуется **в один проход**
шрифтом `text` (свой 1-px контур), цвет `white` для `TitleOption`, `grey/white` для `ModeOption`;
латиница — как раньше. `ChapterSelectOption` чинится наследованием.
---

## 💬 Диалоги

`dialog.py` — фасад с реэкспортами (`MATCH_DIALOG_COMMAND_RE`, `process_dialog_shorthand`, `DialogState`,
`Dialog`, `DynamicDialogWrapper`, `LocationCard`, `Credits`, `Ending`, `PairedEnding`); реализация разнесена:
| Модуль | Содержит |
|--------|----------|
| `dialog_shorthand.py` | `\|` → `{w}{br}`, `<br>` → `{br}`, SHIFT_NEWLINE → `{sub_break}`,
`{semicolon}/{lt}/{gt}/{lcb}/{rcb}` |
| `dialog_box.py` | `DialogState`, `Dialog`, `DynamicDialogWrapper` + flow-автопагинация |
| `dialog_overlays.py` | `LocationCard`, `Credits` |
| `dialog_endings.py` | `Ending`, `PairedEnding` (портрет + статистика K/D/H) |
**Flow-автопагинация** (`self._flow = True`, для всех диалогов): `'|'`, `'{w}{br}'`, `'{wait}{br}'` заменяются
пробелами → перенос по реальной ширине бокса (`text_funcs.line_wrap`) → `_paginate_flow` вставляет `{w}{br}`
каждые `num_lines` строк. Ожидание ввода только когда бокс полон или в конце. Исключение: явные `{br}`
или стилизующие теги `<...>`.
**Геометрия:** портретный бокс растягивается до `WINWIDTH − 8`, внутренний padding `_text_pad` = 4 px
(у остальных 8 px); широкий бокс прижат к `x = 4`, иначе центрируется по портрету с клампингом.
**Левые портреты** прижимаются в `EventPortrait.__init__` (момент `add_portrait`), а не при открытии диалога:
если `0 ≤ position.x ≤ 24` → `position.x = −ink_bbox.left` реально рисуемого (и, при необходимости,
отзеркаленного) лица. Портрет не «прыгает».
**Встроенные speak-стили** (`speak_style.py`) поверх стандартных (`__default*`, `noir`, `thought_bubble`,
`boss_convo_left/right`, `overworld_narration`):
| Стиль | Вид |
|-------|-----|
| `hint` | `menu_bg_parchment`, по центру, `WINWIDTH − 16`, 3 строки, без хвоста, `flags={'flow'}` |
| `cinematic` | Без фона, по центру, серый, 5 строк, шрифт `chapter`, без курсора/хвоста |
| `narration` | `menu_bg_base`, `(4, 110)`, `WINWIDTH − 8`, белый, без хвоста |
| `narration_top` | То же, `(4, 2)` |
| `clear` | Без фона, белый, без курсора и хвоста |
---

## 🆕 🖥️ Дисплей: letterbox вместо растяжения

Кадр движка — **240×160 (3:2)** (`app/constants.py`). На 16:9 мониторе такого видеорежима нет, и
`set_mode(size, FULLSCREEN)` без `SCALED` заставлял SDL2 упасть в «fullscreen desktop» и **растянуть**
кадр по горизонтали; сверху `push_display` тянул его `transform.scale` по обеим осям независимо.
**`app/engine/engine.py`** теперь делает letterbox сам:

```text
build_display(size):
  fullscreen → pygame.display.set_mode(<native desktop>, FULLSCREEN)   # без смены видеорежима
  windowed   → pygame.display.set_mode(size)                           # как раньше, k×240×160
  fallback   → legacy set_mode → окно k×240 → 2×240 → 1×240 (с logging.warning)
push_display(surf, size, new_surf):
  целой масштаб k = min(dw//sw, dh//sh) (дробный, только если окно меньше кадра)
  offset = ((dw − sw*k)//2, (dh − sh*k)//2); полосы заливаются чёрным ОДИН раз на (surface, geometry)
  scale в кэшированный буфер → blit по offset (при k=1 — прямой blit)
```

- Аргумент `size` сохранён для совместимости, но реальный прямоугольник считается по двум поверхностям —
  рассинхрон невозможен. Пример: 1920×1080 → кадр **1440×960**, полосы **240 px** по бокам и **60 px** сверху/снизу.
- Геометрия кэшируется (`_display_geom`), буфер пересоздаётся только при её смене; `_filled_key` сбрасывается
  в `build_display`, поэтому смена режима всегда перекрашивает полосы.
- Хелперы: `get_display_scale()` (единый множитель по обеим осям), `get_display_offset()`,
  **`window_to_game(pos)`** → координаты кадра или `None`, если курсор над полосой.
- ⚠️ **Почему не `pygame.SCALED`:** проба на pygame-ce 2.3.2 / SDL 2.26.5 показала, что запрос
  `set_mode((240,160), SCALED)` даёт окно **1440×960** — SDL сам раздувает окно до максимального целого
  кратного под десктоп. В оконном режиме это схлопнуло бы Screen Size 1/2/3 в одно и то же окно.
  Поэтому оконный режим оставлен байт-в-байт прежним, а letterbox считается вручную.

---

## 🆕 🖱️ Ввод: колесо мыши = один пункт

**`app/engine/input_manager.py`**. Ветка `event.button == 4/5` была мертва: SDL2 отдаёт колесо отдельным
событием **`pygame.MOUSEWHEEL` (1027)** со знаковым `.y` / `.x`. При этом pygame 2 **дополнительно**
репортит то же самое колесо как `MOUSEBUTTONDOWN` с кнопками 4/5 (обратная совместимость) — учёт обоих
давал **два пункта на щелчок**.

```text
process_input(events):
  MOUSEBUTTONDOWN: 1→SELECT, 3→BACK, 2→INFO; кнопки 4/5 ИГНОРИРУЮТСЯ как дубль
  MOUSEWHEEL:      накопить wheel_y / wheel_x (sign = −1 при event.flipped)
  конец кадра:     вся сумма → ОДИН шаг ('UP'/'DOWN', иначе 'RIGHT'/'LEFT') в очередь
  потребление:     1 шаг за кадр, пауза WHEEL_MIN_STEP_MS = 40, очередь ≤ WHEEL_MAX_QUEUE = 3
                 смена направления сбрасывает очередь; SELECT/BACK/INFO/START её очищают
                 реальные клавиши/геймпад всегда важнее колеса
```

- **Почему меню вообще двигаются:** `FluidScroll.update()` реагирует на `just_pressed()`, т.е. на
  `key_down_events`, а не только на `is_pressed()`. Однокадрового импульса достаточно — повтора нет,
  один щелчок = один пункт. `keys_pressed` для колеса не выставляется (иначе пошёл бы авто-повтор).
- **Hover не дёргает выбор назад:** `get_mouse_position()` возвращает `None`, пока колесо крутится
  (`WHEEL_HOVER_BLOCK_MS = 200` + непустая очередь). Через эту одну точку hover подавляется сразу во всех
  меню (`menus.Simple`, `settings`, `base`, `prep`, `party_transfer`, `turnwheel`, `info_menu`, `grid_choice`) —
  `settings.py` / `settings_menu.py` / `menus.py` править не пришлось.
- `screen_denominator()` возвращает **единый** множитель `engine.get_display_scale()` по обеим осям;
  `get_real_mouse_position()` отдаёт `None` над полосами letterbox и при потере фокуса мыши.
- Горизонтальное колесо / shift+wheel меняет значение опции (`LEFT`/`RIGHT`), у громкости слышно сразу.

---

## 🛠️ Шрифтовая тулза (вне репозитория, `C:\fe-infinity-lt-clone\`)

### Python-окружения — не путать

| Интерпретатор | Содержимое | Назначение |
|---------------|------------|------------|
| `electron\python_embed\python.exe` | **pygame-ce==2.3.2** | Движок и редактор на Windows; им же делать превью шрифтов |
| `electron\bin\python\python_embed\python.exe` | то же | Запасной путь в run-game.ts / run-editor.ts |
| `C:\fe-infinity-lt-clone\.venv` (3.11.9) | fonttools есть, **pygame НЕТ** | Инстансинг variable-шрифтов, font_mixer |
| системный `python` (macOS/Linux) | — | dev-ветка run-game.ts / run-editor.ts |

### `install-cyr-font.ps1`

Идемпотентный установщик (шрифт задаётся `$Chosen`; `''` = только превью):
скачивание из google/fonts API (ofl → ufl → apache; static Regular → static upright → variable upright),
кэш `%TEMP%\cyrfonts` (повторный запуск = 0 запросов), опционально `$env:GITHUB_TOKEN` → variable
инстансится в статический Regular (`ensure_regular.py`, `wght=400`) → установка `resources/fonts/CyrillicFont.ttf`
во **все** `*.ltproj` (**включая шаблон `default.ltproj`**) + рекурсивные сканы `server/` и `electron/`;
каталоги `*.ltproj.bak.*` не трогаются; бэкапы `.bak` / `.bak2`; MD5-верификация каждой цели → превью
движковым питоном (`sizes=[10]`, `antialias=False`, апскейл ×5 nearest) в `font_preview.png`.
⚠️ **Перед запуском закрыть игру и редактор** — pygame держит TTF открытым.
**Вкус пользователя:** понравилось — Play на 10 px; текущий — Pixelify Sans.
**Отсеяны (не предлагать снова):** ptsans, ptsansnarrow, pressstart2p, tiny5, russoone, ubuntucondensed,
firasans, didactgothic, philosopher, ubuntumono, jetbrainsmono, golostext, roboto.
`font_mixer.py` (микс глифов по буквам, порт 8765) — **отложен**: браузерное превью с AA не отражает
движковый моно-рендер, копирование глифов теряет хинтинг и тянется в композиты (`И` → `Й`).

### PowerShell-грабли (проверено на практике)

- **Переменные регистронезависимы:** `$Pick` и `$pick` — одна переменная (цикл затирал выбор → `Path = NULL`).
- `$ErrorActionPreference='Stop'` + `2>&1` у нативных команд даёт ложные ошибки → проверять **`$LASTEXITCODE`**;
  `try/catch` падение нативной команды не ловит.
- При paste в консоль каждый блок выполняется отдельно: `throw` убивает только текущий блок.
- `Copy-Item` сохраняет LastWriteTime источника → археология по датам врёт.
- GitHub API без токена: 60 запросов/час на IP.
- **`@() | ConvertTo-Json` возвращает `$null`** → последующий `[Regex]::Replace($null, …)` роняет try-блок;
  JSON-хелперы обязаны иметь null-guard.
- **PS 5.1 эскейпит не-ASCII в `\uXXXX`**. Разэскейп:
  `[Regex]::Replace($json, '\\u([0-9a-fA-F]{4})', { param($m) [char][Convert]::ToInt32($m.Groups[1].Value, 16) })`.
- 🆕 **PS 5.1 читает UTF-8 как cp1252** при `Get-Content` без `-Encoding`: русские комментарии в дампах
  приходят mojibake (`рџ†•`, `вЂ”`). Читать `[System.IO.File]::ReadAllLines/ReadAllText`; иначе восстановленные
  по дампу файлы получат битые комментарии. `Invoke-RestMethod` тоже mojibake'ит UTF-8 JSON без charset —
  это артефакт дампа, а не порча данных.
- Диагностика — одним блоком PowerShell с выводом в один txt и `Invoke-Item`.
- WinForms-диалог из фонового процесса — см. «🖼️ Нативный выбор PNG».