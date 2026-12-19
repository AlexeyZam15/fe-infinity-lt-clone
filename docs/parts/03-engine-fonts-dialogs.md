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

###Propagation и текущий шрифт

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
| `dialog_shorthand.py` | `\|` → `{w}{br}`, `<br>` → `{br}`, SHIFT_NEWLINE → `{sub_break}`, `{semicolon}/{lt}/{gt}/{lcb}/{rcb}` |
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
- Диагностика — одним блоком PowerShell с выводом в один txt и `Invoke-Item`.
- WinForms-диалог из фонового процесса — см. «🖼️ Нативный выбор PNG».

---
