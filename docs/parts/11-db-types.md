## 🗄️ База данных (SQLite)

**Файл:** `server/db/games.ts` — одна запись на игру, вложенные сущности лежат JSON-блобами.

- **`nid` / `directory`** из `originalTitle` через `sluggify()`; `title` — на языке пользователя.
- **`narrativeOverview`** (TEXT-колонка) — источник правды для `genWorldSummary` / `genInitialGameIdea`
  и **постоянный blueprint кампании** для `genChapterIdea` (нарезка на этапы). Блок «Story Overview» (спойлер).
- **`worldSummary.universe`** — канон сеттинга, **перезаписывается сервером** поверх ответа LLM. Живёт внутри
  JSON-блоба → **новой колонки и миграции нет**; старые игры получают lazy-бэкфилл (без LLM).
- **Checkpoint'ы фазы 1** пишутся сразу после каждого шага — основа Resume.
- **`chapters[].level.units`** — все юниты, включая дженериков; ростер Generic Forces строится прямо из БД.
- **`chapters[].enemyFaction`** — nid/name/desc/icon_nid; **`chapters[].idea`** — полная `ChapterIdea`.
- **`characters[]` — снапшот на момент генерации:** `unitData` / `portraitMetadata` могут расходиться с живым
  `units.json`. Отображение лечится гидратацией через `/game-roster`; сама БД гидратацией не перезаписывается.
- **Канон персонажа — только `characterIdea`.** `appearanceDossier` — снапшот последнего ролла; при
  `force`/`reroll` отбрасывается целиком. Исключения: `race` (sticky) и `raceTraits` (копия канона расы).
- **`portraitPrompt` — не источник правды:** пересобирается `normalizeGameDossiers` при каждом чтении игры.
- **`/portrait-manager/assign` обновляет БД сам**; после rename `usedPortraits` / `portraitMetadata` освежаются
  ближайшим assign. **Бэкапилл (v4)** добирает `species` / `facialExpression` / `skinColor` из досье и
  `hairstyle` из стилевой части `dossier.hair`, `insertGame` только при изменениях.
- **`deadCharacters`** сервер пишет как `{name, role}`; клиент резолвит tolerant
  (`characterNid || name || firstName`). `introducedInChapter` пишет `mergeCharacters`.

### Хранилище портрет-фит процентов

**Файл:** `server/data/portrait-matches/<gameNid>.json` (вне графа модулей, атомарная запись, синхронное чтение).
Один процент на (персонаж, портрет). Запись протухает по `inputHash` (лор + досье + метаданные портрета) —
после смены облика или портрета следующий скоринг пересчитывает её. Не входит в SQLite и не в граф модулей
(по образцу `race-dossiers/` и `portrait-library.json`).

### 🆕 Файловые артефакты портретного конвейера (вне БД)

| Путь | Что | Кто пишет / читает |
|------|-----|--------------------|
| `server/data/generated-portraits/<game>__<unit>.{png,json}` | сырой кадр генерации + метаданные кэша (`version, width, height, promptHash, generator, savedAt, consumed`) | пишет `portrait-manager-generate`; читают `generate-result`, `portrait-manager` (fallback источника) |
| `server/assets/portraits/originals/<name>.png` | нетронутый аплоад **статика** | `saveOriginalPortrait`; читают re-bake и repair |
| `server/assets/portraits/originals/<name>.source.png` | 🆕 нетронутый pre-atlas **исходник генерации** | `portrait-manager` add/update (явный `originalImageBase64` или кэш); не трогается CLI/repair/saveOriginalPortrait |
| `*.ltproj/resources/portraits/portraits.json` | offsets назначенных портретов | `portrait-manager-assign`; 🆕 осиротевшие строки чистятся вручную/скриптом (см. «🎮 Incomplete Games» → чистка) |

---

## 📊 Ключевые типы (TypeScript)

Серверные схемы и константы — источник правды. Клиентские зеркала (`Game`, `Chapter`, `CharacterIdea`,
`ClassInfo`, `GameRoster`, `PortraitEntry`, `FormState`, `DossierEditorApi`, `AutoFrameResponse`,
`FillJsonResponse` и `PortraitMatch*`) живут в `client/src/types/game.ts` и
`client/src/routes/portrait-manager/types.ts` — здесь не дублируются.

​```typescript
// ── портрет-фит: запись процента соответствия
interface PortraitMatchRecord {
unitNid: string;
portraitNid: string;
score: number; // 0..100
reasons: string[];
verdict?: string;
source: "llm" | "heuristic";
scoredAt: string;
inputHash: string;
}
// Кандидат авто-подбора (не сохраняется, возвращается клиенту)
interface ScoredPortraitCandidate {
portrait: PortraitMetadata;
score: number;
reasons: string[];
verdict?: string;
source: "llm" | "heuristic";
prefilterScore: number;
usedByOther: boolean;
isCurrent: boolean;
}
// ── types/portraits/portrait-metadata.ts
interface PortraitMetadata {
originalName: string;
gender: "male" | "female";
age: "child" | "young adult" | "mature adult" | "elderly";
species?: string; skinColor?: string; // отсутствие species читатели трактуют как "human"
hairColor: string;
hairstyle?: string; // стрижка ОТДЕЛЬНО от цвета (2–6 слов; "bald"/"covered")
eyeColor: string; vibe: string; clothing: string;
headgear?: string; facialHair?: string; accessories?: string; distinctiveFeatures?: string;
facialExpression?: string; // что делает лицо (2–6 слов); в эмбеддинг только при наличии
blinkingOffset: [number, number]; smilingOffset: [number, number];
staticPortrait?: boolean; // выводится сервером из размера PNG (≠128×112)
}
// Save & assign сгенерированного портрета: eyeColor="dark", headgear=dossier.accessories,
// hairColor/hairstyle = splitHairDescription(dossier.hair) (цвет + стрижка отдельно).

// ── 🆕 game-detail-page/types.ts: состояние финальной стадии портретов
type LoadingAction =
| "play" | "generate" | "regenerate" | "delete" | "editor"
| "repair" | "translate" | "test"
| "portraits"   // финальная стадия создания главы: пакетный проход портретов в браузере
| null; // штатное «ничего не выполняется»; useState<LoadingAction>(null) легален

interface PortraitPrepState {
threshold: number; // порог % из галки
prologue: boolean; // глава была прологом (игра уже запущена)
total: number; done: number;
current?: string; // имя персонажа в работе
stage: PortraitStage; // score | generate | atlas | save | rescore | done | error
message: string;
results: PortraitPipelineResult[];
finished: boolean; cancelled: boolean;
skipped: number; // персонажей с фитом ≥ порога
}

// ── 🆕 lib/portrait-auto-pipeline.ts: результат одного персонажа
interface PortraitPipelineResult {
unitNid: string; name: string; ok: boolean;
portraitNid?: string;
replaced?: boolean; // true = update своего портрета, false = новая запись (add)
atlasBuilt: boolean;
blinkOffset?: [number, number]; smileOffset?: [number, number];
score?: number | null; previousScore?: number | null;
reason?: string; error?: string; notes: string[];
}
// ── типы досье, выражений, канона расы, персонажа, главы, событий — как в текущей версии части;
// дополнены только полями выше.
​```