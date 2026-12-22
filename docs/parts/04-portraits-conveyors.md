## 🎨 Портреты: конвейеры и class icons

### Конвейер 1: метаданные и векторы (build-time)

```text
portrait-processing/all-portrait-options.ts   PortraitMetadata[] — git-источник (+ runtime-оверлей поверх)
▼ OpenAI Embeddings API
data/portrait-checkpoints/portrait-metadata.json   кэш метаданных (+ fallback-индекс для /game-roster)
▼
vector-db/seed-data/portraits-{male,female}.json   векторы в git → копируются в data/ при старте
▼
vector-store.ts (in-memory similarity search)
```

### Конвейер 2: runtime resolution

`GET /portraits/<name>.png?unitNid&project&v` → резолв имени по `units.json` **запрошенного** проекта →
поиск PNG (свой проект → библиотека → другие проекты) → кроп 96×80 **только для атласа 128×112** →
ETag с хэшем пути. Детали и обоснования — в «🎯 GET /portraits».

### Каноническая карта атласа 128×112 (GBA FE / Lex Talionis)

Источник правды — константы движка `lt-maker-fork/app/data/resources/portraits.py`
(`MINI_POS`, `CHIBI_POS`, `BLINK_SLOTS`, `MOUTH_SLOTS`) и сборщик клиента
`portrait-manager/atlas/atlas/assemble.ts`. **В промпт генерации не подставляется** — генерируются статики.

| # | Регион | Размер | Offset | Назначение |
|---|--------|--------|--------|------------|
| 1 | main | 96×80 | (0,0) | Главный кадр: глаза открыты, рот закрыт; эталон геометрии/палитры |
| 2 | mini | 32×32 | (96,0) | Мини-портрет (движок кладёт его первым) |
| 3 | chibi | 32×32 | (96,16) | Чиби поверх mini: перекрывает его нижнюю половину |
| 4 | eyes half-closed | 32×16 | (96,48) | Blink frame 1 |
| 5 | eyes closed | 32×16 | (96,64) | Blink frame 2 |
| 6 | default mouth | 32×16 | (96,80) | Закрытый рот (копия main в окне рта) |
| 7 | talk + smile | 3× 32×16 | (0,80),(32,80),(64,80) | Рот с улыбкой: открытый → полу → закрытый |
| 8 | talk neutral | 3× 32×16 | (0,96),(32,96),(64,96) | Рот без улыбки: открытый → полу → закрытый |
| — | unused | 32×16 | (96,96) | Не используется, залит точным COLORKEY |

⚠️ Регионы 2 и 3 накладываются: движок делает `blit(mini, (96,0))`, затем `blit(mini, (96,16))`,
поэтому фактически в (96,0..16) остаётся верхняя половина mini, а (96,16..48) занимает чиби.
Клиентский сборщик повторяет тот же порядок один в один.

Регионы 4–8 — патчи поверх main. `blinkingOffset` / `smilingOffset` в метаданных — **место назначения**
патча на main-кадре, а не координаты источника в атласе. Размер патча фиксирован движком: **32×16**
(`PATCH_W`/`PATCH_H`), один патч глаз и один патч рта на кадр.

### COLORKEY и защита от «дыр в теле»

Фон — ровно один плоский opaque-цвет **#80A080 = RGB(128,160,128)**, это `COLORKEY` движка
(`lt-maker-fork/app/constants.py`), в игре становится прозрачным.

Серверный кейинг (`optimize-portrait-png.ts`) двухуровневый — широкие допуски выедали лаймовые хайлайты кожи
и оливковую одежду зеленокожих:

- **затравка** только от кромки, `seedTol 6…16` от доминирующего цвета краёв;
- **рост** только через принятых соседей: шаг ≤ `GROW_STEP=5`, глобально ≤ `GROW_GLOBAL=45`;
- **барьер по яркости**: заметно более тёмный пиксель (контур, волосы) не кеится;
- **sanity-повтор**: съедено >92% или ink-bbox <18% → строгий повтор без градиентного роста;
- **matting-деконтаминация каймы**: `a = d(px,bg)/d(F,body)`, `F = (C − (1−a)·bg)/a`;
- **`PROTECT_TOL=20`**: не-фоновые пиксели около точного KEY сдвигаются от него.

Движок: `BG_TOL=14`, `HALO_TOL=26`, `HALO_PASSES=1` + protect-проход в `_key_background`.
Края — жёсткие пиксельные ступени, без AA-ореолов.

⚠️ **Атлас 128×112 движок и сервер НЕ кеят** (`PortraitPrefab.image`: размер == 128×112 → сквозной путь;
`optimizePortraitPng`: lossless as-is). Прозрачным становится только **точный** COLORKEY, поэтому фон
обязан быть выложен этим цветом ещё в сборщике атласа — иначе в игре вокруг лица виден прямоугольник
исходного фона. Клиентский сборщик это делает (см. «Конвейер 7» → «Кейинг»).

### Автодетект offsets: content-driven

Адреса источников ненадёжны: в реальных атласах **рот живёт в (96,80)** (score 0.00…1.03 — точная копия рта
main), а не в каноническом (96,64) (3.1…14.8). Точной копии **глаз** почти не бывает (закрытые ≠ открытые),
но у глазного слота есть резкий глобальный минимум (1.7 против 19.1 у соседа).

`server/portrait-processing/auto-frame-portrait.ts`:

```text
1. Все 32×16-слоты ВНЕ main (x∈{0,32,64,96}, y∈{0,16,…,96}, кроме внутренних и плоских) → Uint32Array.
2. Каждый слот: сетка шага 4 по main (0..64, 0..64) + доводка шагом 1 (±4)
   → best (ox, oy, score) + runner-up (второй минимум вне окна ±3).
3. ТОЧНЫЕ КОПИИ (score ≤ EXACT_EPS=2): РОТ = самая нижняя (oy ≥ 30);
   ГЛАЗА = копия строго над ртом (oy ∈ [mouth−34, mouth−6], |Δox| ≤ 12, чернила в верхней половине).
4. Нет точной копии глаз (основной путь): слоты с тонкой тёмной линией (inkUpper, высота bbox ≤ 9),
   в полосе над ртом резкий минимум: score ≤ 14, runner-up ≥ score × 2.5,
   score ≤ 1.6 × собственного минимума слота → blinkSource="slot-minimum".
5. Третий эшелон — кожная маска: ≥60% пикселей тёмной линии патча ложатся на тёмные пиксели main;
   tie-break среди почти равных — НИЖНИЙ вариант → "band-mask".
6. Фоллбэк рта: лучший score среди y ≥ 24 (при равенстве нижний) → "slot-minimum".
7. Ничего не найдено → КАНОНИЧЕСКИЕ (24,24)/(16,40), НЕ нули (нули клеили патчи в угол) → "canonical".
```

Возврат `{ blinkingOffset, smilingOffset, blinkSource?, mouthSource?, notes? }`,
`OffsetSource = "exact-copy" | "slot-minimum" | "band-mask" | "canonical"`.
Исключение бросается только если размер ≠ 128×112, не из-за «плохой картинки».

🆕 Для атласов, собранных кнопкой **Build atlas**, offsets известны заранее (окна патчей подобраны
сборщиком по фактической перекраске) и пишутся в форму сразу; серверный автодетект остаётся проверкой.

### Конвейер 3: class icons — лица дженериков

У дженериков **нет `portrait_nid`**: движок (`app/engine/icons.py::get_portrait`) берёт иконку класса —
`RESOURCES.icons80.get(klass.icon_nid)` → кроп `(icon_index[0]*80, icon_index[1]*72, 80, 72)`.
Сервер повторяет это в ветке `?klass=`: classes.json проекта (кэш по mtime) → `icon_nid` / `icon_index` →
лист `resources/icons80/<icon_nid>.png` (скан всех проектов, запрошенный первым) → кроп; единичная иконка
≤80×72 с индексом (0,0) — как есть; ETag/304; не найдено → прозрачный 1×1.

- Именование листов `Generic_Portrait_<ClassNid>`; **имена бывают с пробелами/скобками**
  (`Generic_Portrait_Mage (1)`) — имя файла используется как есть, `encodeURIComponent` только в URL.
- Клиент: `classPortraitUrl(klass, directory, sessionVersion)` из `unit-display.ts`.
- ⚠️ `server/assets/generic-portraits/` (`Man1..3`, `OldMan1`, `Woman1..2`) — портреты **жителей**, не лица классов.

### Hardening `icons.py`

1. **Портрет не подменяется иконкой класса.** Битая/отсутствующая запись манифеста ломала каталог, и
   `get_portrait` уходил в generic-ветку. Теперь при отсутствии prefab PNG ищется прямо в `resources/portraits`
   и регистрируется на ходу (`_recover_portrait`). Путь к каталогу портретов выводится из **любого другого**
   ресурсного каталога (`icons80/icons32/icons16/tilemaps/panoramas/music` → sibling `portraits`), потому что
   в аварийном случае сам каталог портретов пуст.
2. **Чиби не пустой.** Пустой слот `(w-32, 16)` определяется через `get_bounding_rect()` и заменяется кропом
   головы из main (`_chibi_from_main`), масштабирование **nearest** (`transform_scale`) — пиксели и COLORKEY точные.
   `get_portrait` / `get_portrait_from_nid` проходят через `_main_view`: атлас → кроп (0,0,96,80);
   иной размер → вся картинка, вписанная nearest в 96×80 (низ-центр).

### Конвейер 4: Fill JSON — метаданные из картинки (vision-LLM)

```text
POST /portrait-manager/fill-json { imageBase64, originalName? }
1. Валидация payload (32 МБ base64) + PNG по структуре (сигнатура/IHDR/IEND) + размер из IHDR
2. ai/gen-portrait-metadata-from-image.ts:
   • АТЛАС 128×112 → в промпт карта атласа + вторым изображением кроп main (0,0,96,80) ×4 nearest;
   • СТАТИК → один кадр; >1024 px или >8 МБ — даунскейл ТОЛЬКО для копии модели;
   • species / skinColor / facialExpression / hairstyle — ОБЯЗАТЕЛЬНЫЕ ключи ("human" для людей не опускается);
     hairstyle = стрижка ОТДЕЛЬНО от цвета (2–6 слов; "bald"/"covered"), фоллбэк из hairColor;
     offsets модель НЕ угадывает.
3. Прокси /v1/vision/chat/completions прикрепляет файлы к чату, валидирует structured output, 1 ретрай
4. Zod-нормализация (синонимы пола/возраста, чистка «none/n/a», клампы, species → "human")
   + один коррекционный ретрай с текстом ошибки
5. OFFSETS считает СЕРВЕР: auto-frame → при провале канонические (24,24)/(16,40) + warning; статик → [0,0]
```

Ничего не сохраняется — это «заполни форму», решение принимает человек. Клиент применяет offsets сервера
**всегда** при успешном детекте (`keepOffsets` только для fallback/static) и показывает их источник.
Форма ответа — в «📡 API Endpoints». Требования к прокси: модель **qwen**, авто-режим, авторизация в chat.qwen.ai.

### Конвейер 5: бэкапилл новых полей (v4) + гигиена hairstyle

`portrait-processing/backfill-portrait-metadata.ts`:

- **библиотека**: цели — записи без `species` / без `facialExpression` / с не-каноническим `species`, вне маркера
  `done`;
  `species` пусто/human-синоним → `"human"` детерминированно (без LLM); `facialExpression` / `skinColor` /
  не-человеческий
  `species` — пакетный LLM **из существующего описания** (vibe/clothing/traits/headgear), chunks по 20, temperature 0.2,
  model "fast";
- 🆕 **hairstyle НЕ добирается текстовым LLM** — в библиотечном описании есть только цвет волос, стрижки нет,
  модель вернула бы `""` или выдумала `"covered"` из банданы. Реальные источники hairstyle: vision Fill JSON,
  Save & assign / games-pass из `appearanceDossier.hair`, ручная правка;
- 🆕 **cleanup-проход** (не gated маркером, по всей библиотеке): `sanitizeHairstyle` снимает ложный
  `hairstyle="covered"`, если `hairColor` не `"covered"`, и добирает `bald`/`covered` **только из `hairColor`**;
- запись: `upsertPortraitInLibrary` + checkpoint + пересчёт эмбеддинга **только если текст изменился**
  (`species="human"` строку не добавляет → векторы людей не инвалидируются);
- **игры**: детерминированно из `appearanceDossier` (`race`→species, read из `expression`→facialExpression,
  первый тон `skin`→skinColor, 🆕 стилевая часть `hair`→hairstyle через `hairParts`), `insertGame` только при изменениях;
- маркер `data/portrait-checkpoints/portrait-metadata-backfill.json` (**version 4**, `done[]`);
- запуск: авто — `scheduleMetadataBackfill()` из `GET /portrait-manager/list` (один раз на процесс,
  fire-and-forget через 5 с); вручную — `POST /portrait-manager/backfill-metadata` /
  `deno task portraits:backfill-metadata`. Ответ включает `hairstyleCleaned`.

### Конвейер 6: генерация изображения портрета

```text
POST /portrait-manager/generate { gameNid, unitNid, reroll? }
1. getGameByNid → character → appearanceDossier (нет досье и нет reroll → 400 «Generate appearance first»)
2. resolveUniverse(worldSummary.universe, narrativeOverview, world, tone)
3. reroll:true → genAppearanceDossier (новый ролл, knownRace, universe) + insertGame
4. refreshDossierSnapshot → при изменениях insertGame ДО хэширования
5. buildPortraitPrompt(dossier, { tone, worldName, worldDescription })  ← промпт СЕРВЕРОМ,
   любой клиентский промпт игнорируется
6. POST http://127.0.0.1:5000/v1/images/generations
   { prompt: "Generate an image.\n<промпт>", model: "qwen-image", n: 1, size: "1024x768" }
   (прокси size игнорирует — аспект задаёт сам промпт)
7. b64_json → bytes; не-PNG → imagescript decode→encode
8. job-кэш: memory Map + data/generated-portraits/<game>__<unit>.png/.json (promptHash)
9. Дедуп: job уже running → { running:true }, второй запрос в Qwen НЕ шлётся
GET /portrait-manager/generate-result → { status: idle|running|done|error, stale?, imageBase64?, … }
превью/спиннер восстанавливаются после закрытия карточки и рестарта сервера
Save & assign = POST /add (species=dossier.race, eyeColor="dark", headgear=dossier.accessories,
hairColor/hairstyle = splitHairDescription(dossier.hair)) → POST /assign
→ rosterVersion + sessionVersion bump → лицо обновляется живо
```

Прокси-модуль `mantella_deepseek/src/image_gen.py` шлёт промпт в чат, ждёт картинку в последнем ответе
ассистента, вырезает из URL `x-oss-process=image/resize…` и скачивает **оригинал**; все `page.evaluate`
обёрнуты в `_safe_eval` (переживает навигацию Qwen), baseline пересчитывается при перестройке DOM.

### 🆕 Конвейер 7: офлайн-сборка атласа 128×112 из любой картинки (клиент)

Кнопка **Build atlas 128×112** в досье портрета (режимы new/edit) — порт движка генератора
«Анимации любого изображения» (ENGINE_V 178) в клиентские TS-модули. **Ни одного сетевого запроса**:
детектор лица, живописцы кадров и сборка атласа работают в браузере.

```text
client/src/routes/portrait-manager/atlas/
├── auto-atlas.ts        оркестратор + AutoAtlasResult (file/dataUrl/offsets/coverage/notes)
├── frames.ts            buildPixelAnimations: blink / talk / talk-with-smile
├── smile-side.ts        smileSideForFace: сторона улыбки у повёрнутого лица
├── index.ts             публичные реэкспорты
├── core/                num (clamp, sanitizeBox, unionBox) · canvas (loadImgFromBlob,
│                        renderFlippedCanvas, normalizeSource, downscaleArea137, downscaleExact,
│                        mapBox, cloneWorking) · color (пробы тона, isSkinLike/Wide)
├── face/                px (интегральное изображение, компоненты, медианы) ·
│                        offline-face (детектор: глаза/рот/клыки/палитра/facing) ·
│                        analyze (кэш детекта на картинку, санитайз, detectMirrorForImage)
├── eyes/                refine (refineEyeBox) · aperture (зрачок+белок) · wedge (клин по белку) ·
│                        glow (маска свечения) · cleanup (доборка/страховки) · paint (оркестратор)
├── mouth/               anchors (линия губ, клыки, перенос пикселей) · ctx (общий контекст) ·
│                        closed (закрытая улыбка) · ticks (уголки) · lens (линза за клыком) ·
│                        erase-old-line (🆕 стирание остатков линии) · paint (оркестратор)
└── atlas/               crisp (анти-мыло) · key-background (🆕 кейинг в COLORKEY) ·
                         patch-window (🆕 подбор окон) · assemble (раскладка 128×112)
```

Пайплайн (`buildAutoAtlas`):

```text
1. Источник: dataUrl / Blob / HTMLImageElement. Уже-атлас 128×112 → кроп main (0,0,96,80)
   как источник пересборки.
2. Зеркало: offlineDetectClean(facing). facing="right" && confidence ≥ 0.45 →
   renderFlippedCanvas (канон проекта — персонаж смотрит ВЛЕВО). Мелкий пиксель-арт
   (≤200 px) для детекта integer-апскейлится nearest до ~400 px.
3. Детект лица: analyzeFaceAndPalette → боксы 0..1000, палитра, клыки, mouthSmiling.
   Нет полного лица (оба глаза + рот) → понятная ошибка, атлас НЕ собирается.
4. normalizeSource: пиксель-арт (≤200 px) — целый множитель nearest (96×80 → ×4 = 384×320);
   фото — area-average до 480 px по длинной стороне.
5. buildPixelAnimations(src, face, { mouthPastFang: true }) → 8 вариантов кадра:
   base, eyesHalf, eyesClosed, talkSmall, talkWide, smileClosed, smileSmall, smileWide.
6. atlasFramesFromList → buildAtlas128({ pixelArt, crisp: true, source }):
   анти-мыло → кейинг → подбор окон → обрезка кадров → раскладка.
7. PNG (canvas.toBlob) → File → editor.onFile (штатный passthrough) + offsets из окон.
   Сохранение идёт обычным add/update: сервер видит 128×112 по IHDR и хранит lossless as-is.
```

#### Анти-мыло (`atlas/crisp.ts`)

Три причины размытия и их лечение:

1. **Дробный даунскейл.** 480×360 → 96×80 даёт 360/80 = 4.5 — каждая строка мешала 4.5 исходных.
   Лечится кропом 6:5 с **целым** множителем: `k = max(1, floor(min(w/96, h/80)))`, кроп `96k × 80k`
   (якорь верх-центр), затем `downscaleExact` — точный box-average без дробных весов.
   Пиксель-арт уменьшается nearest (ступени не плывут).
2. **Двойной ресемпл.** Финальный кадр считался из рабочего холста 480 px (уже смешанного
   area-average из исходника). Теперь main берётся **одношаговым** area-average прямо из исходника
   по тому же кропу (`frameFromSourceRect`, premultiplied → un-premultiply).
3. **Палитра из смешанных кадров.** Прежняя версия собирала палитру из уже уменьшенных кадров —
   промежуточные цвета попадали в неё сами, и снап был no-op. Теперь палитра ≤256 строится
   **с исходника** (`buildPaletteFromDrawable`, частотность + дедуп ≤2), как в серверном bake,
   и к ней снапятся main и все патчи. Ближайший к COLORKEY вход палитры снимается
   (`reserveKeyInPalette`) — снап в ключ пробивал бы «дырки» в коже/одежде.

Варианты глаз/рта накладываются **только изменёнными пикселями** поверх чёткого main
(как GIF в движке): нетронутые области попиксельно равны main. Альфа режется порогом 0.5
на точный ключ; мини-иконка — nearest.

#### Кейинг (`atlas/key-background.ts`)

Порт серверного двухуровневого кейинга — обязателен, потому что атлас проходит насквозь
и прозрачным становится только точный `#80A080`:

```text
detectBackground  → доминирующий цвет кромки (5-битные корзины) + seedTol 6…16 / bgTol 10…48
buildMask         → затравка с кромки в узком допуске → рост через принятого соседа
                    (шаг ≤5, глобально ≤45) → барьер по яркости (lum < 0.62·lum(bg))
                    → sanity: съедено >92% или ink-bbox <18% → строгий повтор без роста
keyFrame          → фон = точный KEY; matting каймы a = d(px,bg)/d(F,body),
                    F = (C − (1−a)·bg)/a, a < 0.5 → KEY, иначе непрозрачный F
copyBackground    → маска и кайма считаются ОДИН раз по main и копируются во ВСЕ кадры
                    (фон попиксельно одинаков → патчи согласованы, мерцания нет)
protectKeyEdges   → не-фоновые пиксели в пределах PROTECT_TOL=20 от KEY отодвигаются от него
```

#### Окна патчей (`atlas/patch-window.ts`)

Патч вырезался по **фиксированному** канону (24,24)/(24,40): если рот конкретного портрета лежит
ниже/правее, часть нарисованного рта оставалась вне патча (её никто не перекрывал), а часть родной
линии губ не попадала в патч → на экране **две линии рта**.

```text
1. buildChangedMask   — пиксели, изменившиеся хоть в одном кадре группы
                       (глаза: half+closed; рот: talk small/wide + smile closed/small/wide).
2. bestPatchWindow    — окно 32×16 скользит по всему кадру (интегральное изображение, O(1)
                       на позицию), берёт МАКСИМУМ покрытых изменённых пикселей;
                       при равенстве — ближайшее к центроиду перекраски.
3. confineFrameToWindow — кадр = базовый кадр + окно варианта: вне окна пиксели базовые
                       попиксельно, внутри — ровно вариант.
4. Патчи режутся из того же окна; offsets = его начало.
```

**Инвариант: `вариант == main + патч` точно.** Coverage (<100%) попадает в `notes` — размер патча
32×16 задан движком и не меняется.

#### Мини-иконка и рот

- **Мини** (`computeMiniCrop`) — квадратный кроп **по лицу вплотную**: верх = сама бровь
  (`detectBrowTop`, отступ 0–2 px), низ = сразу под ртом (+1–2 px), ширина = размах глаз ×1.06
  либо рот ×1.5. Лицо в иконке 32×32 крупнее прежнего «лоб+подбородок» кропа на ~25–30%.
  Кроп не режет подбородок: если окно не дотягивается до низа рта, оно сдвигается вниз.
  Иконка кладётся и в (96,0), и в (96,16) — как в сборке движка.
- **Овал разговора без клыков** уменьшен по высоте на ~20–25% (`0.14 + 0.16·a²` вместо
  `0.17 + 0.20·a²`; принятый прогон — `0.14 + 0.22·a²`).
- **Остатки старой линии губ** (`erase-old-line.ts`) стираются в smile-кадрах: только тёмные
  пиксели исходной линии, которые канвас не тронул, и только в столбцах, где рядом легла новая
  краска; замена — ближайший светлый пиксель исходника сверху того же столбца. Кремовые
  пиксели клыков/зубов не трогаются, ниже `Ax + 0.60·Ux` (нижняя тень губы) не спускаемся.

Диагностика сборки возвращается в `AutoAtlasResult.notes` (и в плашке досье): цвет обнаруженного
фона и число закеенных/деконтаминированных пикселей, строгий фоллбэк кейинга, число отодвинутых
от ключа пикселей, покрытие окон глаз/рта.

---

## 🖼️ Статичные портреты: правило «не 128×112» и bake 96×80

**Любой PNG размером ≠ 128×112 — статичный портрет**: один кадр лица, без моргания и анимации рта.
Offsets принудительно `[0,0]`, `staticPortrait: true` **выводится сервером из IHDR** на list/add/update —
клиент его не задаёт и не редактирует.

Политика `originals/`:

- **атлас 128×112** — lossless as-is, сам библиотечный файл и есть нетронутые пиксели; отдельный оригинал
  не создаётся, legacy-оригинал снимается центральным guard `saveOriginalPortrait`;
- **статик** — запекается в игровой кадр **96×80**, нетронутый аплоад полного разрешения лежит в
  `server/assets/portraits/originals/<name>.png` (единственное место с полным качеством, источник re-bake);
- сгенерированные портреты приходят как **4:3 1024×768** — bake вписывает их без изменений пайплайна.

**Почему bake на сервере:** 96×80 = 7680 пикселей, уменьшение необратимо. Клиент
(`client/.../optimize-portrait-png.ts`) — чистый passthrough: размеры из IHDR (24 байта, без декодирования),
лимит 24 МБ, **исходные байты**, canvas не используется.
🆕 Исключение — кнопка **Build atlas**: она сама рисует кадры в canvas и отдаёт готовый атлас 128×112,
который дальше идёт тем же passthrough и хранится lossless.

### Серверная подготовка (`server/portrait-processing/optimize-portrait-png.ts`)

```text
АТЛАС 128×112:
1. анализ пикселей → минимальное представление (indexed / gray / RGB / RGBA);
2. адаптивная фильтрация строк + zlib; сборка PNG вручную (IHDR/PLTE/tRNS/IDAT/IEND + CRC32), метаданные долой;
3. перекод не выигрывает → исходные байты; размер и пиксели не меняются;
4. отдельный original НЕ пишется, legacy-original снимается.

СТАТИК (≠128×112) → БАЙК КАДРА 96×80:
1. двухуровневый кейинг (см. «COLORKEY») + sanity-повтор;
2. matting-деконтаминация каймы;
3. снятие водяного знака (мелкие изолированные острова в правом нижнем углу);
4. кроп: GRID (арт заполняет кадр) — 6:5 от верха + подрезка пустых нижних строк;
   FIT (legacy с полями) — ink-bbox;
5. area-average в premultiplied → un-premultiply → жёсткий порог a ≥ 0.5;
6. вписывание ТОЛЬКО вниз, якорь НИЗ-ЦЕНТР + финальное прижатие арта к нижней границе;
7. palette-snap к палитре исходника (≤256 цветов), снап в цвет фона запрещён;
8. фон кадра = точный #80A080 независимо от цвета ключа исходника;
9. protect-сдвиг не-фоновых пикселей от KEY;
10. минимальное PNG-представление + adaptive filters + zlib;
11. нетронутый аплоад → originals/<name>.png (перезапись только при новой картинке).
```

Lossless-перекод атласов обычно даёт **−70…90% веса без изменения пикселей**.

| Сценарий | Поведение |
|----------|-----------|
| Add статика | аплоад → `originals/`, библиотека ← bake 96×80 |
| Update статика с новой картинкой | original перезаписывается, библиотека ← новый bake |
| Update статика без картинки | берётся original из `originals/` и запекается заново |
| Add/update атласа | original не создаётся, legacy-original снимается |
| 🆕 Build atlas → Save | атлас 128×112 → lossless as-is, offsets = окна патчей |
| Delete | удаляется библиотечный PNG **и** original статика |
| Rename | переносится PNG и original (если есть) |
| Repair | источник восстановления: библиотека → `originals/` → другой проект |
| CLI optimize | статики re-bake из original; атласы lossless as-is |

### Движок: синтез атласа в памяти (`app/data/resources/portraits.py`)

Нормализация живёт в **сеттере `PortraitPrefab.image`** — единственной точке загрузки картинки для всех
потребителей (`event_portrait`, `icons`, `info_menu_portrait`, `simple_menu_wrapper`, `string_options`, `dialog_log`).

```text
атлас 128×112      → сквозной путь, ноль операций (кейинга НЕТ — фон обязан быть точным KEY)
готовый кадр 96×80 → используется как есть
legacy-статик      → одноразово (_normalize_done):
  • обрезка пустых полей по ink-bbox (грубый скан, ≤16k проб);
  • вписывание в 96×80 ТОЛЬКО вниз, smoothscale, якорь низ-центр;
  • фон → точный COLORKEY: flood-fill от краёв (BG_TOL=14) + 1 проход каймы (HALO_TOL=26)
    + protect (PROTECT_TOL=18);
  • mini/чиби 32×32 — ОТДЕЛЬНЫЙ путь через alpha: colorkey → прозрачность, smoothscale по alpha,
    наложение ЖЁСТКИМ ПОРОГОМ alpha ≥ 128 на канву COLORKEY (ореол невозможен); мини создаётся БЕЗ colorkey,
    чтобы второй blit (96,16) полностью перезаписывал регион;
  • blink/mouth-слоты = ТОЧНЫЕ КОПИИ пикселей main в местах назначения offsets;
  • ЛЮБАЯ ошибка → аварийный fallback (nearest + обычные blit + глобальный snap фона), портрет не пустеет.
```

Файл на диске и формат portraits.json не меняются.

### Редактор LT Maker

- `portrait_editor/portrait_model.py`: импорт любого размера (≠128×112 → статик, offsets `[0,0]`, файл
  не перезаписывается); превью и чиби тем же пайплайном; `auto_colorkey` сплющивает alpha на COLORKEY;
  `auto_frame_portrait` для статика — ранний выход.
- `portrait_editor/portrait_properties.py`: для статика гасятся Smile/Talk/Blink, оба offset-бокса и Auto-guess;
  превью целиком, без наклейки рта/глаз.
- `unit_editor/unit_model.py`: `get_chibi` делегирует в `portrait_model.get_chibi_pixmap` (кэш по `cacheKey()`).

Клиент: для статика вместо offsets и Auto-detect — панель «Static portrait — no offsets» с подсказкой
про Build atlas, AtlasMap показывает картинку целиком с бейджем W×H; `object-fit` портретов — см. «1. Frontend».

### Rename и Repair

- **`rename-portrait.ts`** — `originalName` редактируемо; Save с изменённым именем спрашивает подтверждение
  и шлёт `rename: true`. Сервер переносит nid сквозь: библиотеку PNG + originals, checkpoint, added-dates,
  векторы (**id и embedding переиспользуются**, прокси не дёргается), оверлей + автоэкспорт, и каждый `*.ltproj`
  (PNG, `portraits.json` с сохранением offsets, `portrait_nid` в `units.json`, ссылки в событиях
  `add_portrait/remove_portrait/move_portrait/bop_portrait/expression/speak/change_portrait` во всех
  `_source`, `_source_original`, `_translations`; совпадения только точные по аргументу). Коллизия имён → 409.
  В selection-режиме клиент сразу делает re-assign.
- **`repair-portrait-refs.ts`** — CLI-само-лечение (прерванный rename, залоченный файл, удалённая копия):
  для каждого `unit.portrait_nid` и строки манифеста проверяет PNG **по содержимому** (сигнатура + IHDR +
  ненулевой размер + IEND) и наличие строки в `portraits.json`; восстанавливает из библиотека → `originals/` →
  другой проект; регистрирует PNG-сироты; нечитаемый `units.json` (шаблон `default.ltproj`) — note, не error.
  Запись атомарная (tmp+rename).