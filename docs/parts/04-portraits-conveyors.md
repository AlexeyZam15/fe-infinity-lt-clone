## 🎨 Портреты: конвейеры и class icons

### Конвейер 1: Генерация портретов (build-time)

```text
1️⃣ ИСТОЧНИК ПРАВДЫ (TypeScript, человекочитаемый)
📄 server/portrait-processing/all-portrait-options.ts (114 KB)
└─ Массив PortraitMetadata[]: originalName, gender, age, species, skinColor, hairColor,
eyeColor, vibe, clothing, headgear, accessories, distinctiveFeatures,
blinkingOffset, smilingOffset, 🆕 staticPortrait?
│
▼ OpenAI Embeddings API
2️⃣ CHECKPOINT (кэшированные AI-метаданные)
📄 server/data/portrait-checkpoints/portrait-metadata.json (125 KB)
│
▼ Векторизация через create-embedding.ts
3️⃣ SEED DATA (исходные векторы в git)
📁 server/vector-db/seed-data/portraits-{male,female}.json
│
▼ Копируются в data/ при старте
4️⃣ RUNTIME DATA (рабочие копии для similarity search)
📁 server/vector-db/data/ → in-memory storage (vector-store.ts)
```

### Конвейер 2: Runtime resolution (при запросе портрета)

```text
GET /portraits/Snirk.png?unitNid=Snirk&project=_spore-to-warlord.ltproj&v=1733525443210
▼
server/routes/get-portrait.ts
1. Резолв через units.json ЗАПРОШЕННОГО проекта (?project=) → { nid: "Snirk", portrait_nid: "orc_portrait_gba" }
(если project не передан или юнита там нет — фоллбэк-скан остальных проектов)
2. Поиск PNG: 🥇 запрошенный проект → 🥈 server/assets/portraits/ (библиотека) → 🥉 другие *.ltproj
3. Чтение PNG header (IHDR) → детект размера
4. 🆕 Кроп imagescript ТОЛЬКО если это атлас 128×112 → 96×80 (левый верхний угол).
Любой другой размер = статичный портрет → отдаётся ЦЕЛИКОМ, без кропа.
5. Single-frame PNG + ETag (mtime + размер + хэш пути файла) + Last-Modified
```

**Почему так:** Lex Talionis использует атласы 128×112 (main, blink, talk, smile), но показывает область 96×80 из
левого верхнего угла. Сервер повторяет это кропом, чтобы сайт показывал ровно то же, что и игра.
**🆕 Project-scoped резолв (фикс «залипшего» портрета):** раньше и резолв `unitNid`, и поиск PNG сканировали
**все** `*.ltproj` и брали **первое совпадение**. Если в другом проекте лежала старая копия того же имени
(например `Goblin.png`), она перекрывала свежую копию нужной игры — страница показывала старое лицо, хотя
менеджер и LT Maker показывали новое, а Ctrl+F5 / рестарт не помогали (сервер реально отдавал чужой файл).
Теперь клиент шлёт `?project=<directory>`, сервер резолвит `units.json` и ищет PNG **сначала в этом проекте**,
потом в библиотеке, и только потом в чужих проектах. ETag дополнительно солится хэшем пути файла, чтобы разные
копии одного имени не давали одинаковый ETag (ложный 304).

### 🆕 Каноническая карта атласа 128×112 (GBA FE / Lex Talionis)

Единый источник правды по регионам — используется в `AtlasMap` (клиент) и в `auto-frame-portrait.ts`.
🆕 **В промпт карта БОЛЬШЕ не подставляется:** сгенерированные портреты — статичные (не атласы), поэтому
`PORTRAIT_ATLAS_LAYOUT_SPEC` удалён; карта осталась только как справочник для UI/автодетекта offsets.
Нумерация совпадает со схемой пользователя.
| # | Регион | Размер | Offset (x,y) | Назначение |
|---|--------|--------|--------------|------------|
| 1 | main | 96×80 | (0,0) | Главный портрет (голова+плечи), эталон геометрии/палитры; глаза открыты, рот закрыт |
| 2 | mini | 32×32 | (96,0) | Мини-портрет (иконка головы) |
| 3 | eyes half-closed | 32×16 | (96,32) | Полузакрытые глаза (blink frame 1) |
| 4 | eyes closed | 32×16 | (96,48) | Закрытые глаза (blink frame 2) |
| 5 | default mouth | 32×16 | (96,64) | Рот по умолчанию (закрытый, не говорит) |
| 6 | talk + smile | 3× 32×16 | (0,80),(32,80),(64,80) | Разговор **с улыбкой**: открытый → полузакрытый → закрытый
рот |
| 7 | talk neutral | 3× 32×16 | (0,96),(32,96),(64,96) | Разговор **без улыбки**: открытый → полузакрытый → закрытый
рот |
| — | unused | 32×32 | (96,80) | Не используется (плоский фон) |
Регионы 3–7 — это 32×16 патчи, которые движок приклеивает поверх main-фрейма (глаза для 3–4, рот для 5–7),
поэтому глаза/рот в них рисуются в той же позиции/масштабе/палитре, что и на главном портрете (копии 1:1, без зума).
`blinkingOffset`/`smilingOffset` в `PortraitMetadata` — это **место назначения** патча на main-фрейме
(куда клеить), а не координаты источника в атласе.
**Фон / colorkey:** весь фон атласа — ровно один плоский цвет **RGB(128,160,128) / #80A080** (шалфейный), opaque.
Это `COLORKEY` движка (`lt-maker-fork/app/constants.py`) — он становится прозрачным в игре; сервер нормализует фон
библиотеки к нему (`replace-background-color-in-portraits.ts`). 🆕 **Color-key safety (фикс «дыр в теле»):**
прежние широкие допуски (flood 24…60, кайма 62×2–8) протекали сквозь лаймовые хайлайты кожи и оливковую одежду
зеленокожих рас и выедали куски персонажа. Теперь: сервер — flood **6…14** (адаптивно от разброса градиента),
**1** проход каймы с tol **26**, затем **PROTECT_TOL=20**: каждый не-фоновый пиксель в пределах ±20 от точного KEY
сдвигается от него (≥28), чтобы ни exact-colorkey, ни flood движка не сделали дыру; движок — `BG_TOL=14`,
`HALO_TOL=26`, `HALO_PASSES=1` + тот же protect-проход в `_key_background` (лови в т.ч. артефакты усреднения
smoothscale, случайно попавшие в точный KEY). Края — жёсткие пиксельные ступени, без anti-alias-ореолов.

### Конвейер 3: Class icons — лица дженериков (как в движке)

У дженериков **нет `portrait_nid`.** Движок (`lt-maker-fork/app/engine/icons.py::get_portrait`) берёт им
**иконку класса** из `resources/icons80`:

```python
# icons.py (упрощённо)
image = RESOURCES.portraits.get(unit.portrait_nid)
if not image:  # Generic class portrait
klass = DB.classes.get(unit.klass)
image = RESOURCES.icons80.get(klass.icon_nid)
image = engine.subsurface(image.image, (klass.icon_index[0] * 80, klass.icon_index[1] * 72, 80, 72))
```

Сервер повторяет это в `get-portrait.ts` (ветка `?klass=`):

```text
GET /portraits/_class.png?klass=Soldier&project=_x.ltproj&v=T
1. loadClassIcons(project): classes.json → Map<nid, {icon_nid, icon_index}>; кэш по mtime файла
2. findClassIconFile: скан ВСЕХ *.ltproj (запрошенный проект — первым) → resources/icons80/<icon_nid>.png
3. Кроп imagescript: (icon_index[0]*80, icon_index[1]*72, 80, 72); единичная иконка ≤80×72 с индексом (0,0) — как есть
4. ETag + 304 + no-cache (общая servePng с обычными портретами); не найдено → прозрачный 1×1 (404)
```

- Именование листов: `Generic_Portrait_<ClassNid>` (`class_import.py`: `icon_nid = 'Generic_Portrait_%s' % nid`).
  **Имена могут содержать пробелы/скобки** — например, Mage имеет `icon_nid: "Generic_Portrait_Mage (1)"`; имя файла
  используется как есть (encodeURIComponent только в URL).
- Клиент строит URL через `classPortraitUrl(klass, game.directory, sessionVersion)` из `unit-display.ts`.
- ⚠️ `server/assets/generic-portraits/` (`Man1..3`, `OldMan1`, `Woman1..2`) — это портреты **жителей** (villager
  dialogues), а НЕ лица классов. Лица дженериков — только icons80.

### 🆕 Hardening `icons.py`: восстановление prefab и чиби-фоллбэк

Два отказа, которые закрывает `lt-maker-fork/app/engine/icons.py`:

1. **«Портрет подменился иконкой класса».** Каталог портретов строится по манифесту и требует валидный PNG;
   одна отсутствующая/битая запись ломает загрузку, и `get_portrait` уходил в ветку Generic class portrait.
   Теперь при отсутствии prefab ищется PNG прямо в `resources/portraits` и prefab **регистрируется на ходу**
   (`_recover_portrait`), чтобы его видели диалоги, info-меню и чиби.
   🆕 Путь к `resources/portraits` выводится из **любого другого** ресурсного каталога
   (`icons80/icons32/icons16/tilemaps/panoramas/music`: `.../resources/<kind>/...` → sibling `.../resources/portraits`),
   потому что в аварийном случае каталог портретов **пуст** и вывести путь из него самого невозможно.
2. **«Мини-иконка не показывается».** Чиби-слот `(w-32, 16)` у многих портретов пустой (однородный фон) — раньше
   возвращался прозрачный квадрат. Пустой слот определяется через `get_bounding_rect()` и заменяется кропом головы
   из главного кадра (`_chibi_from_main`). Масштабирование — **nearest** (`transform_scale`): точные значения
   пикселей сохраняются, COLORKEY остаётся точным, фон прозрачен.
   `get_portrait`/`get_portrait_from_nid` дополнительно проходят через `_main_view`: атлас → кроп (0,0,96,80);
   любой другой размер → вся картинка, вписанная nearest'ом в 96×80 (низ-центр) с точным COLORKEY.

---

## 🆕 Статичные портреты: правило «не 128×112» и lossless-вес

### Правило

**Любой PNG размером НЕ 128×112 — статичный портрет.** Он используется целиком: один кадр лица, без моргания и
анимации рта. `blinkingOffset`/`smilingOffset` у статика принудительно `[0,0]`; в метаданных появляется
`staticPortrait: true` — флаг **выводится сервером из реального размера файла** (IHDR) на `list`/`add`/`update`,
клиент его не задаёт и не редактирует.

### Почему НЕ ресайз

96×80 = 7680 пикселей. Уменьшать детализированный арт до этого размера необратимо: ни один алгоритм ресайза
не вернёт потерянное, а nearest при коэффициенте ~12× выбрасывает >90% пикселей (рваные контуры). Ранние версии
пайплайна делали canvas-даунскейл на клиенте и нормализацию в 96×80 на сервере — от этого отказались полностью:

- **Клиент** (`optimize-portrait-png.ts`) — чистый passthrough: читает размеры из IHDR (24 байта, без декодирования),
  проверяет лимит 24 МБ и отдаёт **исходные байты**; canvas не используется вообще.
- **Сервер** (`optimize-portrait-png.ts`) — снимает **вес**, не трогая размер и качество.
- **Движок** (`app/data/resources/portraits.py`) — вписывает статик в игровой кадр **при загрузке**, в памяти.

### Lossless-оптимизация веса (`server/portrait-processing/optimize-portrait-png.ts`)

```text
1. анализ: уникальные цвета (≤256 → палитра), наличие альфы, серый ли арт;
полностью прозрачные пиксели нормализуются в (0,0,0,0) — резко сокращает палитру;
2. минимальное представление:
≤2 цветов   → indexed 1 бит      ≤16  → indexed 4 бита
≤4 цветов   → indexed 2 бита      ≤256 → indexed 8 бит   (пиксель-арт почти всегда здесь)
серый       → gray / gray+alpha   без альфы → RGB (3 байта вместо 4)   иначе → RGBA
3. адаптивная фильтрация строк (None/Sub/Up/Average/Paeth, эвристика libpng по строкам);
4. zlib через нативный CompressionStream("deflate");
5. сборка PNG вручную (IHDR/PLTE/tRNS/IDAT/IEND + CRC32) — заодно отбрасываются iCCP/gAMA/tEXt/eXIf.
Единственная правка пикселей — фон в точный COLORKEY #80A080 (иначе в игре остаётся шалфейный прямоугольник):
🆕 детект цвета по краям, flood-fill ТОЛЬКО связной с краем области с УЗКИМ допуском 6…14
(разброс градиента фона), 1 проход каймы (tol 26), затем PROTECT_TOL=20 — не-фоновые пиксели
около KEY сдвигаются от него (защита персонажа от прозрачных дыр).
Если перекод не выигрывает и пиксели не менялись — возвращаются ИСХОДНЫЕ байты (файл не переписывается).
```

Для пиксель-арта это обычно **−70…90% веса без изменения единого пикселя**. Нетронутый аплоад хранится в
`server/assets/portraits/originals/<name>.png` (перезаписывается только при новой картинке).

### Движок: синтез атласа в памяти (`app/data/resources/portraits.py`)

Нормализация живёт в **сеттере `PortraitPrefab.image`** — единственной точке, через которую грузят картинку все
потребители (`event_portrait`, `icons`, `info_menu_portrait`, `simple_menu_wrapper`, `string_options`, `dialog_log`),
поэтому правок семи модулей не потребовалось:

```text
атлас 128×112          → сквозной путь, ноль операций;
статик (любой размер)  → одноразово (_normalize_done):
• обрезка пустых полей по ink-bbox (грубый скан с шагом ≤16k проб);
• вписывание в 96×80 ТОЛЬКО вниз, smoothscale (усреднение площадей), якорь низ-центр;
• 🆕 фон → точный COLORKEY flood-fill от краёв (BG_TOL=14) + 1 проход каймы (HALO_TOL=26)
+ protect-проход (PROTECT_TOL=18): не-ключевые пиксели около COLORKEY сдвигаются от него;
• mini/чиби 32×32 — ОТДЕЛЬНЫЙ пайплайн через alpha: colorkey → прозрачность, smoothscale по alpha,
наложение ЖЁСТКИМ ПОРОГОМ alpha ≥ 128 на канву COLORKEY (полутонов не бывает → ореол невозможен,
закрытые карманы фона чистые); мини создаётся БЕЗ colorkey, чтобы второй blit (96,16) полностью
перезаписывал регион (иначе строки 16..31 смешивали два наложения);
• blink/mouth-слоты = ТОЧНЫЕ КОПИИ пикселей main в местах назначения offsets → моргание/разговор
становятся визуально пустыми операциями при любых offsets;
• ЛЮБАЯ ошибка → аварийный fallback (nearest scale + обычные blit + глобальный snap фона),
портрет никогда не остаётся пустым; повторных попыток на кадрах нет.
Файл на диске и формат portraits.json не меняются.
```

### Редактор LT Maker

- `app/editor/portrait_editor/portrait_model.py`: импорт принимает **любой** размер (≠128×112 → статик, offsets
  `[0,0]`, файл НЕ перезаписывается; инфо-диалог со списком добавленных статиков); превью и чиби строятся тем же
  пайплайном (ink-bbox → smooth → flood-key; чиби — alpha + жёсткий порог); `auto_colorkey` умеет сплющивать
  PNG с alpha на COLORKEY; `auto_frame_portrait` для статика делает ранний выход.
- `app/editor/portrait_editor/portrait_properties.py`: для статика гасятся Smile/Talk/Blink, оба offset-бокса и
  Auto-guess; плашка «Static portrait — W×H»; превью рисуется целиком без наклейки рта/глаз (кэш по cacheKey).
- `app/editor/unit_editor/unit_model.py`: `get_chibi` делегирует в `portrait_model.get_chibi_pixmap`
  (единый чиби для атласа и статика, кэш по `cacheKey()`).

### Клиент (менеджер)

- Досье: бейдж `static` в заголовке и на карточке; вместо полей offsets и кнопки Auto-detect — панель
  «Static portrait — no offsets»; AtlasMap в static-режиме показывает картинку целиком + бейдж W×H + пояснение;
  строка размеров превью: `✓ static portrait — full resolution kept`.
- `portrait-image.tsx`: `object-contain` для нестандартных кадров, чтобы лицо вписывалось целиком.

### Переименование (`rename-portrait.ts`) и починка ссылок (`repair-portrait-refs.ts`)

- **Rename** больше не запрещён: `originalName` в Edit редактируемо, JSON-таб применяет имя как есть
  (прежний кламп `next.originalName = meta.originalName`, молча откатывавший правку, удалён). Save с изменённым
  именем спрашивает подтверждение и шлёт `rename: true`; сервер переносит nid сквозь библиотеку PNG+originals,
  checkpoint, added-dates, векторы (id и embedding **переиспользуются** — чистый rename не дёргает прокси :5000),
  оверлей+автоэкспорт и каждый `*.ltproj` (PNG, `portraits.json` с сохранением offsets, `portrait_nid` в
  `units.json`, ссылки в событиях
  `add_portrait/remove_portrait/move_portrait/bop_portrait/expression/speak/change_portrait`
  во всех `_source`, `_source_original`, `_translations`; совпадения только точные по аргументу). Коллизия имён →

409. В selection-режиме после rename клиент сразу делает re-assign, чтобы освежить БД.

- **Repair** — CLI-само-лечение рассогласований (прерванный rename, залоченный редактором файл, удалённая копия):
  для каждого `unit.portrait_nid` и каждой строки манифеста проверяет PNG **по содержимому**
  (сигнатура + IHDR + ненулевой размер + IEND; 0-байтовый/обрезанный файл тоже ломает каталог) и наличие строки в
  `portraits.json`; недостающее восстанавливается из библиотека → `originals/` → другой проект; PNG-сироты
  (файл есть, строки нет — движок такой файл не видит) регистрируются; `units.json` нечитаем (шаблон
  `default.ltproj`) → это note, а не error, и манифест/PNG всё равно проверяются. Запись атомарная (tmp+rename).

---