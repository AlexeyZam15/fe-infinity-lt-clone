## 🔤 Кириллица и TTF-фоллбэк шрифта
### Проблема
Битмап-шрифты движка (`text.png`, `convo.png`, `bconvo.png` и т.д.) содержат только ASCII-глифы. При рендере кириллицы
`BmpFont` падал в ветку `unknown char` и рисовал ромбик с «?».
### Решение — авто-фоллбэк через TTF
`lt-maker-fork/app/engine/bmpfont.py` сам находит bundled `.ttf` рядом с листами шрифта (предпочитая
`CyrillicFont.ttf`, который лежит в `resources/fonts/` каждого проекта; сейчас это **Pixelify Sans** — пропорциональный
пиксельный шрифт) и использует его для глифов, отсутствующих в битмап-атласе.
```text
При инициализации BmpFont:
1. Попытка загрузить явно настроенный fallback_ttf ресурса (font_info.ttf_path()).
2. Если его нет — _discover_fallback_ttf(directory) ищет .ttf рядом с .idx/.png.
3. Приоритет: файлы с "cyrillic" в имени → любой .ttf.
4. Кэш _TTF_CACHE по (absPath, size) — TTF грузится один раз на (шрифт, размер).
5. Размер подбирается через _calibrate_ttf_size (CYR_SIZE_DELTA + CYR_CAP_HEIGHT, см. ниже).
При рендере (_get_char_from_surf / _get_stacked_char_from_surf):
1. Если char в chartable → обычный blit из атласа.
2. Иначе если fallback_font есть → render через pygame.font.Font (antialias=False):
- для outline-шрифтов: 1 px ring в secondary colour (4-offset blit)
- для обычных: один цвет
- для stacked: highlight = primary only, shadow = secondary baked at (+1,+1)
- готовые глифы кэшируются в _GLYPH_CACHE, цвета — в _INK_CACHE
3. Иначе — fallback-матрица 5×7 (контур только при scale ≥ 2, на scale 1 — никогда) или print("unknown char: ...")
```
### Размер TTF: калибровка по cap-height атласа + `CYR_SIZE_DELTA` / `CYR_CAP_HEIGHT`
Размер TTF подбирается через `_calibrate_ttf_size`:
- Цель: `target = max(5, min(CYR_CAP_HEIGHT, ref_cap + CYR_SIZE_DELTA))`, где `ref_cap` — cap-height эталонного
латинского глифа атласа (`H/A/E/M/N/O/X/h/a/e`, после снятия 1-px контура).
- **`CYR_SIZE_DELTA = -2`** — кириллица рисуется на 2 px **мельче/легче** латинского cap-height
(отрицательное = мельче, 0 = вровень с латиницей).
- **`CYR_CAP_HEIGHT = 7`** — потолок cap-height кириллицы во **ВСЕХ** шрифтах (`convo` / `nconvo` / `iconvo` /
`bconvo` / `text`). Pixelify Sans чисто растеризуется только на «родных» точках пиксельной сетки: size 13 (cap 9)
даёт правую палку «н» в 2 px против 1 px слева; size 10 (cap 7) — чистый, как в меню. Поэтому кириллица нигде
не поднимается выше cap 7 → size 10, чтобы не попадать в «грязный» кегль.
- Перебираются размеры `5 … height+6`; для каждого рендерятся пробы `Н` / `H` / `О` (без AA), выбирается размер
с cap-height, ближайшим к `target`; перебор останавливается, когда высота превысит `target` больше чем на 1.
Это гарантирует, что кириллица:
- не попадает в «грязный» кегль пиксельной сетки (чистые 1-px штрихи);
- вписывается в высоту ячейки (обычно 16 px);
- baseline совпадает с baseline латинских глифов.
### Vertical alignment: `face.get_ascent()`, а не bbox
**Каждый** TTF-глиф выравнивается по единому baseline — `self._ref_base - face.get_ascent()`. Это критично, потому что
выравнивание по нижнему краю собственного ink-bbox (`bbox.bottom`) поднимало буквы с descender'ами (`р, у, д, щ, ц`)
на высоту descender'а → «пляшущие» буквы разного роста в смешанных словах («ЗагРУзить», «ЕЩё», «игРа»).
Использование `get_ascent()` даёт стабильную baseline для всех глифов независимо от наличия нижних выносных
элементов.
### Отладка: `LT_FONT_DEBUG`
Переменная окружения `LT_FONT_DEBUG=1` включает шрифтовую диагностику:
- при инициализации каждого шрифта печатается строка калибровки:
`FONT <png>: cell=WxH ref_cap=… ref_base=… ttf=<file>@<size> matrix_scale=… stacked=… outline=…`;
- каждый отрендеренный TTF-глиф дамнится в `font_debug/<font>_<char>_l<layer>_ttf<size>.png`.
### Как шрифт попадает в проекты
- **`initialize-project.ts` НЕ содержит font-логики**, в `server/assets` кириллического TTF нет.
- Новые проекты получают `CyrillicFont.ttf` **копированием шаблона `default.ltproj`** (`create-new-project.ts`).
- Поэтому при смене шрифта обязательно обновлять **и `default.ltproj` тоже** — иначе каждая новая игра родится со
старым шрифтом. Это делает `install-cyr-font.ps1` (см. «🛠️ Шрифтовая тулза»).
### Текущий установленный шрифт
- **Pixelify Sans** — пропорциональный пиксельный шрифт (game pixel face). Чисто растеризуется только на «родных»
точках пиксельной сетки, поэтому кириллица держится на size 10 / cap 7 (`CYR_CAP_HEIGHT`). Устанавливается
установщиком во все `*.ltproj` (включая шаблон `default.ltproj`) с MD5-верификацией.
- Предыдущий выбор — **IBM Plex Sans, статический Regular**: инстанснут из variable `IBMPlexSans[wdth,wght].ttf` через
`fontTools.varLib.instancer` (все оси pinned к дефолту, `wght=400`); стоял во всех 5 проектов одинаковым файлом
(MD5-верифицировано). До него — Play / Press Start 2P (см. историю отбора).
- Цепочка бэкапов рядом с каждым `CyrillicFont.ttf`:
- `.bak` — самый ранний шрифт (79160 B, md5 `BC65CE966114D46D9861C623B9F7FD59`), **не затирается никогда**;
- `.bak2` — предыдущий установленный (при очередной смене шрифта текущий уходит сюда).
- История отбора и отсеянные семейства — в разделе «🛠️ Шрифтовая тулза».
### Преимущества подхода
- **Никаких правок `fonts.json`** — работает для всех существующих и будущих проектов автоматически.
- **Никаких новых ассетов** — `CyrillicFont.ttf` наследуется новыми проектами из шаблона `default.ltproj`.
- **Три уровня кэша** — `_TTF_CACHE` по (absPath, size): цветовой вариант шрифта (`text-white`, `text-yellow` и т.д.)
переиспользует тот же TTF-объект; `_GLYPH_CACHE` — готовые поверхности глифов по
(шрифт, цвет, символ, слой, размер, baseline, высота); `_INK_CACHE` — разобранные цвета (primary/outline).
- **`stacked`-шрифты тоже покрыты** — ранее `_get_stacked_char_from_surf` вообще не умел в fallback.
- **Стабильная baseline** — `_render_matrix` и `_ttf_glyph` используют одинаковое выравнивание по `self._ref_base`.
- **Матрица 5×7 — только last-resort** (нет TTF): контур применяется лишь при scale ≥ 2; на scale 1 контур никогда
не рисуется (старый случай «жирного блоба»).
### ⚠️ Физические ограничения рендера (выводы шрифтовых экспериментов)
- На ~10 px **без antialias** и с **1-px контуром** просветы (counters) шириной 1 px физически не выживают: контур
заполняет их → `ж щ ы ю в з е о а б ф д ё` могут сливаться. 1-px просвет + 1-px контур с двух сторон невозможны —
нужны открытые просветы ≥2 px, больший кегль или отказ от контура для кириллицы.
- **Пиксельный шрифт на «родной» сетке — практический выход:** Pixelify Sans спроектирован под малые кегли, на
size 10 (cap 7) рендер чистый. Поэтому `CYR_CAP_HEIGHT = 7` держит кириллицу всех шрифтов на чистом кегле, а
`CYR_SIZE_DELTA = -2` делает её чуть легче латиницы.
- **Превью в браузере (с AA) ≠ рендер в игре.** Любые сравнения шрифтов делать только движковым
`pygame-ce` c `antialias=False` (идеально — через реальный `BmpFont` с outline/stacked), иначе выбор будет по
неверной картинке.
- Копирование глифов между шрифтами через `fontTools`-пены **теряет хинтинг** — на 10 px без AA это заметно.
Лечение: `ttfautohint` после сборки или перевод кириллицы в битмап-атлас.
- Variable-шрифт pygame рендерит в **default-инстансе**, который не всегда Regular → перед установкой инстансить в
статический Regular (`ensure_regular.py`).
---
## 🎨 Главное меню: `TitleOption` и кириллица
### Проблема
Главное меню (New Game / Load / Continue / Extras) рисуется через `menus.Main` → `menu_options.TitleOption`.
`TitleOption.draw_text` рисует латиницу шрифтом `chapter` в **5 проходах** — 4 смещённых на ±1 px копии (тёмный
«контур»), перекрашенных в анимированный цвет + основная. В атласе латинский `chapter` stacked-шрифт имеет теневой слой
в виде **полого внешнего кольца** (`+...+` внутри пусто), поэтому 4 смещения дают ровное кольцо.
Но TTF-рендер кириллицы для stacked-шрифта рисует тень как **залитый смещённый силуэт**. Когда `TitleOption` применяет
4-смещённый трюк к залитому силуэту, объединение копий = **дилатация** всего глифа → все 1-2 px просветы заполняются
тёмным → белые «блобы» вместо читаемых букв.
### Решение (`lt-maker-fork/app/engine/game_menus/menu_options.py`)
Добавлен хелпер `_has_cyrillic(s)` и правки в `TitleOption.draw_text` / `ModeOption.draw_text`:
```python
def _has_cyrillic(s: str) -> bool:
return any('а' <= c <= 'я' or 'А' <= c <= 'Я' or c in 'ёЁ' for c in s)
```
- **Кириллица:** рисуется в **один проход** обычным шрифтом `text` (у которого свой 1-px контур и открытые просветы),
без 4-смещённого трюка. Цвет `white` для `TitleOption` и `grey/white` для `ModeOption` (в зависимости от `ignore`).
- **Латиница:** остаётся как было — анимированный 4-offset контур + основная копия.
- `ChapterSelectOption` чинится автоматически, так как наследует `TitleOption.draw_text`.
Результат: кириллица в главном меню того же веса, что и в диалогах, без слипшихся «блобов», с нормальной baseline.
---
## 💬 Диалоги: разбиение `dialog.py`, flow-автопагинация и портреты у края
### Разбиение `dialog.py` (тот же паттерн, что `title_screen.py`)
Исходный `dialog.py` разбит на **4 модуля по ролям**. Обратная совместимость сохранена: `dialog.py` теперь фасад,
реэкспортирующий публичный API (`__all__`), поэтому существующие импорты (`from app.engine import dialog`,
`from app.engine.dialog import Dialog, ...`) работают без правок.
| Модуль | Содержит |
|--------|----------|
| `dialog.py` | Реэкспорты: `MATCH_DIALOG_COMMAND_RE`, `process_dialog_shorthand`, `DialogState`, `Dialog`,
`DynamicDialogWrapper`, `LocationCard`, `Credits`, `Ending`, `PairedEnding` |
| `dialog_shorthand.py` | Препроцессинг диалогового текста: `MATCH_DIALOG_COMMAND_RE` + `process_dialog_shorthand` (
`\|` → `{w}{br}`, `<br>` → `{br}`, SHIFT_NEWLINE → `{sub_break}`, `{semicolon}/{lt}/{gt}/{lcb}/{rcb}`) |
| `dialog_box.py` | `DialogState`, `Dialog`, `DynamicDialogWrapper` — основной говорящий бокс (обёртка пересоздаёт
`Dialog`, если текст-функция вернула новое значение) |
| `dialog_overlays.py` | `LocationCard`, `Credits` — неговорящие оверлеи (карточка локации, титры) |
| `dialog_endings.py` | `Ending`, `PairedEnding` — экраны концовок (портрет + статистика K/D/H + диалог) |
### Flow-автопагинация (для ВСЕХ диалогов)
**Проблема:** генератор расставляет `|` (page-break) произвольно — ожидание ввода случалось посреди строки, даже когда
в боксе ещё есть место («...стану | БОЛЬШЕ!»).
**Решение** (`Dialog.__init__`, `self._flow = True` — включено для всех диалогов):
```text
1. '|' , '{w}{br}' и '{wait}{br}' в тексте заменяются на пробелы (нейтрализация breaks генератора).
2. Текст переносится по РЕАЛЬНОЙ ширине бокса (text_funcs.line_wrap).
3. _paginate_flow вставляет '{w}{br}' каждые num_lines строк:
wait происходит только когда бокс ПОЛОН или в самом конце — никогда преждевременно посреди строки.
4. Исключение: если в тексте есть явные '{br}' или стилизующие теги '<...>' —
автопагинация пропускается, спец-диалоги сохраняют старое поведение.
```
### Портретные диалоги — почти во всю ширину
- Бокс с портретом растягивается до **`WINWIDTH − 8`**; текст использует почти всю ширину.
- Внутренний горизонтальный padding `_text_pad`: **4 px** для портретных диалогов (строки идут ближе к краю рамки,
меньше пустого места справа), **8 px** — классический для всех остальных.
- Широкий бокс (`width ≥ WINWIDTH − 8`) прижат к `x = 4`; иначе центрируется относительно портрета
(`screen_positions.get_desired_center`), с клампингом в границы экрана.
### Левые портреты прижаты к краю с момента создания (`event_portrait.py`)
**Проблема:** левый говорящий портрет появлялся на MidLeft и «прыгал» к левому краю при открытии диалога.
**Решение:** прижатие происходит в `EventPortrait.__init__` (в момент `add_portrait`), а не при открытии диалога:
- Если `0 ≤ position.x ≤ 24` → `position.x = −ink_bbox.left` реально рисуемого лица.
- Арт имеет прозрачные поля, поэтому offset считается по **bounding box фактически нарисованного** (и, если нужно,
**отзеркаленного** — `mirror`) main-портрета, а не по номинальной ширине 96 px.
- Результат: портрет сразу стоит вплотную к левому краю экрана и **не двигается** при открытии диалога
(в `dialog_box.py` оставлен NOTE: left-pinning happens in `EventPortrait.__init__`).
### Встроенные speak-стили (`speak_style.py`)
Форк добавляет к стандартным стилям (`__default`, `__default_text`, `__default_help`, `noir`, `thought_bubble`,
`boss_convo_left` / `boss_convo_right`, `overworld_narration`) **пять новых встроенных стилей**:
| Стиль | Вид | Назначение |
|-------|-----|-----------|
| `hint` | `menu_bg_parchment`, по центру, ширина `WINWIDTH − 16`, 3 строки, без хвоста, `flags={'flow'}` | Интро /
hint-панель: почти во всю ширину; narration читается сплошняком, без рубки посреди предложения |
| `cinematic` | Без фона, по центру, серый, 5 строк, шрифт `chapter`, без курсора и хвоста | Кинематографичные вставки |
| `narration` | `menu_bg_base`, позиция `(4, 110)`, ширина `WINWIDTH − 8`, белый, без хвоста | Narration внизу экрана |
| `narration_top` | То же, позиция `(4, 2)` | Narration вверху экрана |
| `clear` | Без фона, белый, без курсора и хвоста | Прозрачный текст поверх сцены |
Флаг `flow` у `hint` означает «`|` генератора ведут себя как пробелы»; фактически автопагинация включена для всех
диалогов (`_flow = True` в `Dialog`), а `hint` дополнительно задаёт широкий пергаментный бокс на 3 строки.
---
## 🛠️ Шрифтовая тулза (вне репозитория, `C:\fe-infinity-lt-clone\`)
### Python-окружения — важно не путать
| Интерпретатор | Содержимое | Назначение |
|---------------|------------|------------|
| `fe-infinity-lt\electron\python_embed\python.exe` | **pygame-ce==2.3.2** | 🔑 Движок и редактор на Windows (`run-game.ts` / `run-editor.ts` → cwd `lt-maker-fork` → `run_with_embedded_python.py` / `run_editor_with_embedded_python.py`). Этим же питоном делать превью шрифтов |
| `fe-infinity-lt\electron\bin\python\python_embed\python.exe` | то же | Запасной путь (fallback в run-game.ts / run-editor.ts) |
| `C:\fe-infinity-lt-clone\.venv` (Python 3.11.9) | **fonttools есть, pygame НЕТ** | Инстансинг variable-шрифтов, font_mixer. Для превью не годится |
| macOS/Linux ветка run-game.ts | системный `python` | `run_engine_for_project.py` / `run_editor_for_project.py` (dev) |
### `install-cyr-font.ps1` — установщик кириллического шрифта
Идемпотентный PowerShell-скрипт (шрифт выбирается переменной `$Chosen`; текущий установленный — **Pixelify Sans**,
см. «Текущий установленный шрифт»). Шаги:
```text
1. Скачивание: google/fonts GitHub API (перебор лицензий ofl → ufl → apache),
приоритет: static Regular → static upright (не Italic) → variable upright.
Кэш %TEMP%\cyrfonts переиспользуется (повторный запуск = 0 API-запросов).
Опциональный $env:GITHUB_TOKEN против лимита 60 запросов/час.
1b. Variable → статический Regular: ensure_regular.py (fontTools.varLib.instancer,
все оси pinned к дефолту, wght=400) → <family>.reg.ttf.
Если fonttools недоступен — ставится как есть (default-инстанс) с предупреждением.
2. Установка (если $Chosen задан; '' = только превью):
цели = resources/fonts/CyrillicFont.ttf во ВСЕХ *.ltproj (включая default.ltproj — шаблон!)
+ рекурсивные сканы server/ и electron/ на мастер-копии.
Каталоги-бэкапы *.ltproj.bak.* НЕ трогаются.
Бэкап: .bak не затирается никогда; если .bak уже есть → текущий уходит в .bak2.
После копирования — MD5-верификация каждого целевого файла.
3. Превью: движковый python (python_embed → bin-вариант → .venv → PATH; если pygame нигде нет —
pip install pygame-ce==2.3.2 в .venv), sizes=[10], antialias=False,
sample «ЖЩжщ Жужелица Щука Ещё Загрузить 0123456789», апскейл ×5 nearest,
bg (24,32,40) / fg (248,248,248) → C:\fe-infinity-lt-clone\font_preview.png (Invoke-Item).
```
**Перед запуском закрыть игру и редактор** — pygame держит TTF открытым, залоченный файл не перезапишется.
Смена шрифта = поменять `$Chosen` и запустить снова (скачивание пропустится).
### Кэш шрифтов `%TEMP%\cyrfonts`
`<family>.ttf` (скачанный), `<family>.var.ttf` (сырой variable), `<family>.reg.ttf` (инстанснутый Regular),
`ensure_regular.py`, `preview.py`. Сырые `.var` и дубли при наличии `.reg` в списки не попадают.
### История отбора шрифта (вкус пользователя)
- Понравилось: **Play на 10 px**. Финалисты: `play`, `ubuntu`, `ptsanscaption`, `ibmplexsans` → был выбран IBM Plex
Sans.
- **Текущий шрифт — Pixelify Sans** (пропорциональный пиксельный): установлен после IBM Plex Sans; чисто
растеризуется на «родных» кеглях пиксельной сетки (size 10 / cap 7), кириллица держится на cap ≤ 7 во всех шрифтах.
- **Отсеяны (не предлагать снова без новых аргументов):** ptsans, ptsansnarrow, pressstart2p, tiny5, russoone,
ubuntucondensed, firasans, didactgothic, philosopher, ubuntumono, jetbrainsmono, golostext, roboto.
- **Не оценивались:** inter, lato, opensans, notosans, sourcesans3, manrope, onest, commissioner, rubik, exo2, cuprum,
jura, arimo, cantarell.
- Факты о `google/fonts`: IBM Plex Sans, Roboto, Open Sans, JetBrains Mono, Golos Text, Tiny5 — **только variable**;
статические Regular есть у Play, PT Sans (Caption), Ubuntu (Condensed/Mono), Fira Sans, Russo One, Press Start 2P,
Didact Gothic, Philosopher. У всех перечисленных семейств кириллица подтверждена по METADATA.pb.
- Загадка дампа: файл 118204 B (md5 CCB1…) = **Press Start 2P** — его ставил ранний прогон до Play/IBM Plex.
### `font_mixer.py` — эксперимент, ⚠️ ОТЛОЖЕН
Локальный веб-инструмент (`http.server` + `fontTools`, запуск `.venv`-питоном, порт 8765): весь алфавит клетками,
стрелки ▲▼ по ховеру листают шрифт **для отдельной буквы**, живая строка-пример сочетания, «Готово» собирает микс-TTF
(база = самый частый шрифт; глифы копируются `RecordingPen → TransformPen → TTGlyphPen` с нормализацией UPM и
пересчётом `hmtx`), «Установить» раскладывает по проектам с бэкапами и MD5.
**Почему отложен:** браузерное превью рендерит с antialiasing и не воспроизводит движковый mono-рендер с 1-px
контуром/stacked — выбор по такой картинке не соответствует игре. Плюс копирование глифов теряет хинтинг, а замена
базового глифа (напр. `И`) тянется в композиты (`Й`). Если возвращаться — сначала harness через реальный `BmpFont`,
потом `ttfautohint` или битмап-атлас. Артефакт сборки: `C:\fe-infinity-lt-clone\mixed_font.ttf`.
### PowerShell-грабли (проверено на практике)
- **Переменные регистронезависимы:** `$Pick` и `$pick` — одна переменная; цикл, пишущий `$pick`, затирал выбор `$Pick`
→ `unknown Pick: @{name=…}` и `Copy-Item : Path = NULL`.
- `$ErrorActionPreference = 'Stop'` + редирект stderr нативных команд (`2>&1`) даёт ложные ошибки → нативные команды
проверять по **`$LASTEXITCODE`**; `try/catch` падение нативной команды НЕ ловит.
- При paste в консоль каждый блок выполняется отдельно: `throw` убивает только текущий блок, следующие продолжают
выполняться (полу-выполненный скрипт).
- `Copy-Item` **сохраняет LastWriteTime источника** — mtime файла ≠ время установки (археология по датам врёт).
- GitHub API без токена: 60 запросов/час на IP; `skip … (API limit?)` → подождать час или задать `$env:GITHUB_TOKEN`.
- Диагностика — одним блоком PowerShell с выводом в один txt (`font-diag.txt`) и `Invoke-Item`.
- **`@() | ConvertTo-Json` возвращает `$null`** (пустой массив через pipe не даёт вывода) → последующий
`[Regex]::Replace($null, …)` падает с «Значение не может быть неопределенным. Имя параметра: input» и роняет весь
try-блок дампа. Хелперы форматирования JSON обязаны иметь null-guard.
- **PS 5.1 `ConvertTo-Json` эскейпит не-ASCII в `\uXXXX`** — кириллица в дампе нечитаема. Разэскейп:
`[Regex]::Replace($json, '\\u([0-9a-fA-F]{4})', { param($m) [char][Convert]::ToInt32($m.Groups[1].Value, 16) })`
(scriptblock как MatchEvaluator работает и в 5.1, и в 7).
- **WinForms-диалог из фонового процесса** — отдельные грабли видимости (owner должен быть показан И стоять на
экране) — см. «🖼️ Нативный выбор PNG».
---
