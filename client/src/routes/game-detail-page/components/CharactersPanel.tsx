import { useState, useMemo, useEffect, useCallback } from "react";
import {
  Users,
  User,
  Search,
  Skull,
  Crown,
  Sword,
  Shield,
  Heart,
  Swords,
  ChevronDown,
  Gauge,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import apiCall from "@/lib/api-call";
import type {
  Character,
  DeadCharacterRecord,
  Chapter,
  Game,
  UnitData,
  ClassInfo,
  GameRoster,
  AppearanceDossier,
  PortraitMatchRecord,
  PortraitMatchListResponse,
  PortraitMatchScoreChapterResponse,
} from "@/types/game";
import CharacterDetailModal from "./CharacterDetailModal";
import UnitDetailModal from "./UnitDetailModal";
import PortraitImage from "@/components/ui/portrait-image";
import {
  classPortraitUrl,
  unitPortraitUrl,
  isObstacleKlass,
  prettifyNid,
  levelRangeLabel,
  teamLabel,
  chapterLabel,
} from "@/lib/unit-display";

interface CharactersPanelProps {
  characters: Character[];
  deadCharacters?: DeadCharacterRecord[];
  chapters: Chapter[];
  game: Game;
}

type GenderFilter = "all" | "male" | "female";
type RoleGroup = "protagonist" | "ally" | "npc" | "enemy" | "fallen";
/** 🆕 Скоуп главы: "all" = весь ростер, число = персонажи этой главы. */
type ChapterFilter = "all" | number;

/**
 * Формирует URL портрета так же, как LT Maker / Lex Talionis.
 *
 * Логика приоритета (как в игровом движке):
 *   1. unitData.portrait_nid — то что записано в units.json (после гидратации
 *      это ЖИВОЕ значение; пользователь мог переназначить портрет в редакторе
 *      или через пикер на сайте)
 *   2. characterIdea.firstName — fallback по имени персонажа
 *   3. portraitMetadata.originalName — fallback из БД (старое имя от AI)
 *   4. unitData.nid — последний fallback
 *
 * projectDirectory привязывает резолв units.json и поиск PNG к этой игре —
 * чужая старая копия того же имени в другом *.ltproj больше не перекрывает
 * свежую копию нужного проекта.
 */
function createGetPortraitUrl(sessionVersion: number, projectDirectory: string) {
  return function getPortraitUrl(character: Character): string {
    const unitNid =
      character.unitData?.nid || character.characterIdea?.firstName || "";
    const portraitName =
      character.unitData?.portrait_nid ||
      character.characterIdea?.firstName ||
      character.portraitMetadata?.originalName ||
      character.unitData?.nid ||
      "Unknown";
    const isFileProtocol =
      typeof window !== "undefined" && window.location.protocol === "file:";
    const base = isFileProtocol ? "http://localhost:8000" : "";
    const encodedName = encodeURIComponent(portraitName);
    const encodedUnitNid = encodeURIComponent(unitNid);
    const encodedProject = encodeURIComponent(projectDirectory);
    return `${base}/portraits/${encodedName}.png?unitNid=${encodedUnitNid}&project=${encodedProject}&v=${sessionVersion}`;
  };
}

/** Находит nid юнита */
function getUnitNid(c: Character): string {
  return c.unitData?.nid || c.characterIdea?.firstName || "";
}

/** Tolerant-резолв nid павшего (сервер хранит {name, role}, клиент {characterNid,...}) */
function getDeadNid(d: DeadCharacterRecord): string | undefined {
  return d.characterNid || d.name || d.firstName;
}

function normPortraitNid(v?: string | null): string {
  return (v ?? "").trim().replace(/\.png$/i, "").toLowerCase();
}

/** Фактический портрет персонажа (как в createGetPortraitUrl). */
function effectivePortraitNid(c: Character): string {
  return (
    c.unitData?.portrait_nid ||
    c.characterIdea?.firstName ||
    c.portraitMetadata?.originalName ||
    c.unitData?.nid ||
    ""
  );
}

/** 🆕 Цвет бейджа процента по диапазону соответствия. */
function fitBadgeClass(score: number): string {
  if (score >= 80) return "bg-emerald-500/90 text-white";
  if (score >= 55) return "bg-amber-500/90 text-black";
  return "bg-rose-500/90 text-white";
}

/**
 * Дедупликация: убираем дубликаты персонажей по nid.
 * Сервер иногда возвращал дубли (баг в агрегации между главами).
 * Берём первое вхождение.
 */
function deduplicateCharacters(characters: Character[]): Character[] {
  const seen = new Set<string>();
  return characters.filter((c) => {
    const nid = getUnitNid(c);
    if (!nid || seen.has(nid)) return false;
    seen.add(nid);
    return true;
  });
}

/**
 * Умное определение протагониста с каскадом fallback'ов:
 * 1. level.party из последней главы — но только если реально есть в массиве
 * 2. Первый "ally" среди newCharacters первой главы (пролог)
 * 3. Первый "ally" среди всех персонажей
 * 4. Первый из initialGameIdea.characterIdeas
 * 5. Крайний fallback — самый первый персонаж
 */
function detectProtagonistNid(
  characters: Character[],
  chapters: Chapter[],
  game: Game
): string | null {
  if (characters.length === 0) return null;
  const characterNids = new Set(characters.map(getUnitNid));
  if (chapters.length > 0) {
    const lastChapter = chapters[chapters.length - 1];
    const partyNid = lastChapter?.level?.party;
    if (partyNid && characterNids.has(partyNid)) {
      return partyNid;
    }
    const firstChapter = chapters[0];
    const firstAlly = firstChapter?.newCharacters?.find(
      (c) => c.characterIdea?.firstSeenAs === "ally"
    );
    if (firstAlly) {
      const nid = getUnitNid(firstAlly);
      if (characterNids.has(nid)) return nid;
    }
  }
  const firstAllyAnywhere = characters.find(
    (c) => c.characterIdea?.firstSeenAs === "ally"
  );
  if (firstAllyAnywhere) return getUnitNid(firstAllyAnywhere);
  const initialIdea = game.initialGameIdea;
  if (initialIdea?.characterIdeas?.[0]?.firstName) {
    const nid = initialIdea.characterIdeas[0].firstName;
    if (characterNids.has(nid)) return nid;
  }
  return getUnitNid(characters[0]);
}

function getRoleGroup(
  c: Character,
  protagonistNid: string | null,
  deadNids: Set<string>
): RoleGroup {
  const nid = getUnitNid(c);
  if (deadNids.has(nid)) return "fallen";
  if (protagonistNid && nid === protagonistNid) return "protagonist";
  const role = c.characterIdea?.firstSeenAs;
  if (role === "ally") return "ally";
  if (role === "allied NPC" || role === "non-playable character") return "npc";
  return "enemy";
}

interface GroupedCharacters {
  protagonist: Character[];
  ally: Character[];
  npc: Character[];
  enemy: Character[];
  fallen: Character[];
}

// ============================================================================
// Ростер всех юнитов уровня (дженерики + именованные без профиля)
// ============================================================================
/** Группа одинаковых дженериков: klass + faction + team */
interface GenericGroup {
  key: string;
  klass: string;
  faction?: string;
  team: string;
  count: number;
  levels: number[];
  chapters: number[];
  items: [string, boolean][];
  ais: string[];
}

/** Именованный юнит уровня, которого нет в game.characters */
interface ExtraUnit {
  nid: string;
  team: string;
  chapters: number[];
  unitData?: UnitData;
}

type UnitSelection =
  | { kind: "generic"; group: GenericGroup }
  | { kind: "extra"; unit: ExtraUnit };

/** 🆕 Запись свежей внешности: снапшот последнего случайного ролла + перевод. */
interface AppearanceEntry {
  dossier: AppearanceDossier;
  translated?: Partial<AppearanceDossier>;
}

export default function CharactersPanel({
  characters,
  deadCharacters = [],
  chapters,
  game,
}: CharactersPanelProps) {
  // Версия для кэш-бастинга. При монтировании и после каждой замены портрета.
  const [sessionVersion, setSessionVersion] = useState(() => Date.now());
  const getPortraitUrl = useMemo(
    () => createGetPortraitUrl(sessionVersion, game.directory),
    [sessionVersion, game.directory]
  );
  const uniqueCharacters = useMemo(
    () => deduplicateCharacters(characters),
    [characters]
  );
  const [selectedCharacter, setSelectedCharacter] = useState<Character | null>(
    null
  );
  const [selectedUnit, setSelectedUnit] = useState<UnitSelection | null>(null);
  const [genderFilter, setGenderFilter] = useState<GenderFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  // 🆕 Фильтр по главе: и скоуп отображения, и скоуп массового скоринга.
  const [chapterFilter, setChapterFilter] = useState<ChapterFilter>("all");
  // 🆕 Вся панель — спойлер: клик по заголовку сворачивает/раскрывает ростер.
  const [panelOpen, setPanelOpen] = useState(true);
  // 🆕 Свежесгенерированные досье внешности (по nid) — поверх БД-снапшота,
  // чтобы карточка показала результат сразу, без перезагрузки страницы.
  const [appearanceByNid, setAppearanceByNid] = useState<
    Record<string, AppearanceEntry>
  >({});
  // 🆕 Проценты соответствия портретов (GET /portrait-match). Пишутся сервером
  // при генерации главы, при auto-pick/assign из карточки и при массовом скоринге.
  const [matchesByNid, setMatchesByNid] = useState<Record<string, PortraitMatchRecord>>({});
  const [matchesVersion, setMatchesVersion] = useState(0);
  // 🆕 Массовый скоринг портретов персонажей главы / всего ростера.
  const [scoringBusy, setScoringBusy] = useState(false);
  const [scoringMsg, setScoringMsg] = useState<string | null>(null);
  const [scoringError, setScoringError] = useState<string | null>(null);
  // Ростер проекта: units.json + classes.json + метаданные фактических портретов
  const [roster, setRoster] = useState<GameRoster | null>(null);
  // Bump после замены портрета → перезапрос ростера (гидратация подтянет
  // новый portrait_nid и метаданные, Appearance обновится вместе с лицом)
  const [rosterVersion, setRosterVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiCall<{ success: boolean } & GameRoster>(
      `game-roster?directory=${encodeURIComponent(game.directory)}`
    )
      .then((res) => {
        if (!cancelled && res.success) {
          setRoster({
            units: res.units ?? [],
            classes: res.classes ?? [],
            portraits: res.portraits ?? {},
          });
        }
      })
      .catch(() => {
        // Не фатально: дженерики всё равно покажутся (портреты классов сервер
        // резолвит сам), просто без class-инфо и гидратации
      });
    return () => {
      cancelled = true;
    };
  }, [game.directory, chapters.length, rosterVersion]);

  // 🆕 Загрузка процентов соответствия: при монтировании, после новой главы,
  // после assign (rosterVersion) и после явного обновления из карточки.
  useEffect(() => {
    let cancelled = false;
    apiCall<PortraitMatchListResponse>(
      `portrait-match?gameNid=${encodeURIComponent(game.nid)}`
    )
      .then((res) => {
        if (!cancelled && res.success) setMatchesByNid(res.matches ?? {});
      })
      .catch(() => { /* проценты — display-only, не фатально */ });
    return () => { cancelled = true; };
  }, [game.nid, chapters.length, rosterVersion, matchesVersion]);

  // Колбэк из карточки персонажа после успешной замены портрета:
  // перезапрашиваем ростер + бампаем версию URL (гарантированный cache-bust)
  const handlePortraitChanged = useCallback(() => {
    setRosterVersion((v) => v + 1);
    setSessionVersion(Date.now());
  }, []);

  // 🆕 Волна 13: генерация внешности = случайный ролл.
  //   force=false → сервер отдаёт снапшот последнего ролла (LLM не дёргается);
  //   force=true  → НОВЫЙ ролл с нуля, прошлое досье полностью игнорируется.
  // Характер/лор персонажа при этом никогда не меняются.
  const handleGenerateAppearance = useCallback(
    async (unitNid: string, force?: boolean) => {
      const res = await apiCall<{
        success: boolean;
        dossier?: AppearanceDossier;
        dossierTranslated?: Partial<AppearanceDossier>;
        error?: string;
      }>("appearance-dossier", {
        method: "POST",
        body: { gameNid: game.nid, unitNid, force },
      });
      if (res.success && res.dossier) {
        setAppearanceByNid((m) => ({
          ...m,
          [unitNid]: {
            dossier: res.dossier!,
            translated: res.dossierTranslated,
          },
        }));
      } else if (!res.success) {
        throw new Error(res.error || "Failed to generate appearance");
      }
    },
    [game.nid]
  );

  // 🆕 Волна 15: точечный выбор выражения под характер (pickExpression).
  // Сервер меняет ТОЛЬКО поле expression + пересобирает промпт; лицо, волосы,
  // кожа, одежда, метки и палитра остаются байт-в-байт. Возвращаем reason модели,
  // чтобы карточка показала, чем этот блок подходит персонажу.
  const handleRepickExpression = useCallback(
    async (unitNid: string): Promise<string | undefined> => {
      const res = await apiCall<{
        success: boolean;
        dossier?: AppearanceDossier;
        dossierTranslated?: Partial<AppearanceDossier>;
        expressionKey?: string;
        expressionReason?: string;
        error?: string;
      }>("appearance-dossier", {
        method: "POST",
        body: { gameNid: game.nid, unitNid, pickExpression: true },
      });
      if (!res.success || !res.dossier) {
        throw new Error(res.error || "Failed to re-pick the expression");
      }
      setAppearanceByNid((m) => ({
        ...m,
        [unitNid]: {
          dossier: res.dossier!,
          translated: res.dossierTranslated,
        },
      }));
      return res.expressionReason;
    },
    [game.nid]
  );

  // ==========================================================================
  // ГИДРАТАЦИЯ живыми данными проекта.
  //
  // БД-запись персонажа — снапшот на момент генерации. Если портрет/класс/статы
  // потом менялись (редактор, repair, monster-portraits, пикер на сайте),
  // units.json обновился, а БД нет → картинка (резолвится через units.json) и
  // Appearance (из БД) расходились: лицо орка с метаданными старого
  // человеческого портрета.
  //
  // Здесь units.json — источник правды для unitData (как и для игры), а
  // portraitMetadata берётся по ФАКТИЧЕСКОМУ portrait_nid из индекса сервера.
  // characterIdea (лор) остаётся из БД — он там единственный.
  // ==========================================================================
  const hydratedCharacters = useMemo<Character[]>(() => {
    if (!roster) return uniqueCharacters;
    const liveUnitByNid = new Map<string, UnitData>(
      roster.units.map((u) => [u.nid, u])
    );
    return uniqueCharacters.map((c) => {
      const nid = getUnitNid(c);
      const liveUnit = liveUnitByNid.get(nid);
      const effectivePortraitNidValue =
        liveUnit?.portrait_nid || c.unitData?.portrait_nid || nid;
      const liveMeta = roster.portraits?.[effectivePortraitNidValue];
      if (!liveUnit && !liveMeta) return c;
      return {
        ...c,
        unitData: liveUnit ? { ...c.unitData, ...liveUnit } : c.unitData,
        portraitMetadata: liveMeta ?? c.portraitMetadata,
      };
    });
  }, [uniqueCharacters, roster]);

  const classByNid = useMemo(() => {
    const m = new Map<string, ClassInfo>();
    for (const c of roster?.classes ?? []) m.set(c.nid, c);
    return m;
  }, [roster]);

  const factionByNid = useMemo(() => {
    const m = new Map<string, { name: string; desc?: string }>();
    for (const ch of chapters) {
      if (ch.enemyFaction?.nid) {
        m.set(ch.enemyFaction.nid, {
          name: ch.enemyFaction.name,
          desc: ch.enemyFaction.desc,
        });
      }
    }
    return m;
  }, [chapters]);

  const protagonistNid = useMemo(
    () => detectProtagonistNid(hydratedCharacters, chapters, game),
    [hydratedCharacters, chapters, game]
  );

  const deadNids = useMemo(
    () =>
      new Set(
        deadCharacters
          .map(getDeadNid)
          .filter((n): n is string => !!n)
      ),
    [deadCharacters]
  );

  // 🆕 Атрибуция персонажа главе: introducedInChapter → newCharacters главы.
  const chapterNidMap = useMemo(() => {
    const m = new Map<number, Set<string>>();
    for (const ch of chapters) {
      const s = new Set<string>();
      for (const c of ch.newCharacters ?? []) {
        const nid = getUnitNid(c);
        if (nid) s.add(nid);
      }
      m.set(ch.number, s);
    }
    return m;
  }, [chapters]);

  const chapterOf = useCallback(
    (c: Character): number | undefined => {
      if (typeof c.introducedInChapter === "number") return c.introducedInChapter;
      const nid = getUnitNid(c);
      for (const [num, nids] of chapterNidMap) {
        if (nids.has(nid)) return num;
      }
      return undefined;
    },
    [chapterNidMap]
  );

  // 🆕 Скоуп главы: фильтрует и отображение, и массовый скоринг.
  const scopedCharacters = useMemo(() => {
    if (chapterFilter === "all") return hydratedCharacters;
    return hydratedCharacters.filter((c) => chapterOf(c) === chapterFilter);
  }, [hydratedCharacters, chapterFilter, chapterOf]);

  // 🆕 Процент для карточки: только если запись скорена для ФАКТИЧЕСКОГО
  // портрета (после ручного assign через пикер старая запись не показывается).
  const matchFor = useCallback(
    (c: Character): PortraitMatchRecord | null => {
      const rec = matchesByNid[getUnitNid(c)];
      if (!rec) return null;
      return normPortraitNid(rec.portraitNid) === normPortraitNid(effectivePortraitNid(c))
        ? rec
        : null;
    },
    [matchesByNid]
  );

  // 🆕 Массовый скоринг: один запрос считает % для всех портретов скоупа.
  const runScorePortraits = useCallback(async (force: boolean) => {
    if (scoringBusy) return;
    setScoringBusy(true);
    setScoringError(null);
    setScoringMsg(null);
    try {
      const res = await apiCall<PortraitMatchScoreChapterResponse>(
        "portrait-match/score-chapter",
        {
          method: "POST",
          body: {
            gameNid: game.nid,
            chapterNumber: chapterFilter === "all" ? undefined : chapterFilter,
            force,
          },
        }
      );
      if (!res.success) throw new Error(res.error || "Portrait scoring failed");
      if (res.matches) setMatchesByNid(res.matches);
      const scopeLabel = chapterFilter === "all"
        ? "all chapters"
        : chapterLabel(chapterFilter);
      const scored = res.scored ?? 0;
      const skipped = res.skipped ?? 0;
      if (scored === 0) {
        setScoringMsg(
          `Nothing to score in ${scopeLabel}: ${skipped} character(s) skipped ` +
          `(no portrait, or scores already up to date — use Re-score to refresh).`
        );
      } else {
        setScoringMsg(
          `Scored ${scored} portrait(s) in ${scopeLabel} · average fit ${res.average ?? 0}% · ` +
          `${res.llm ? "LLM-judged" : "metadata estimate (LLM unavailable)"}` +
          (skipped > 0 ? ` · ${skipped} skipped` : "") + "."
        );
      }
    } catch (e) {
      setScoringError(e instanceof Error ? e.message : String(e));
    } finally {
      setScoringBusy(false);
    }
  }, [scoringBusy, game.nid, chapterFilter]);

  const grouped = useMemo<GroupedCharacters>(() => {
    const result: GroupedCharacters = {
      protagonist: [],
      ally: [],
      npc: [],
      enemy: [],
      fallen: [],
    };
    for (const c of scopedCharacters) {
      const matchesGender =
        genderFilter === "all" ||
        c.portraitMetadata?.gender === genderFilter ||
        c.characterIdea?.gender === genderFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        c.characterIdea?.firstName?.toLowerCase().includes(q) ||
        c.characterIdea?.personality?.toLowerCase().includes(q) ||
        c.portraitMetadata?.vibe?.toLowerCase().includes(q) ||
        c.portraitMetadata?.clothing?.toLowerCase().includes(q) ||
        c.unitData?.klass?.toLowerCase().includes(q) ||
        c.unitData?.faction?.toLowerCase().includes(q) ||
        c.characterIdea?.firstSeenAs?.toLowerCase().includes(q);
      if (!matchesGender || !matchesSearch) continue;
      const group = getRoleGroup(c, protagonistNid, deadNids);
      result[group].push(c);
    }
    return result;
  }, [scopedCharacters, genderFilter, searchQuery, protagonistNid, deadNids]);

  // Агрегация дженериков из всех глав (БД хранит полный level.units)
  const genericGroups = useMemo<GenericGroup[]>(() => {
    const map = new Map<string, GenericGroup>();
    for (const ch of chapters) {
      for (const u of ch?.level?.units ?? []) {
        if (!u.generic || !u.klass || isObstacleKlass(u.klass)) continue;
        const key = `${u.klass}|${u.faction ?? ""}|${u.team}`;
        let g = map.get(key);
        if (!g) {
          g = {
            key,
            klass: u.klass,
            faction: u.faction,
            team: u.team,
            count: 0,
            levels: [],
            chapters: [],
            items: [],
            ais: [],
          };
          map.set(key, g);
        }
        g.count++;
        if (typeof u.level === "number") g.levels.push(u.level);
        if (!g.chapters.includes(ch.number)) g.chapters.push(ch.number);
        if (u.ai && !g.ais.includes(u.ai)) g.ais.push(u.ai);
        for (const it of u.starting_items ?? []) {
          if (!g.items.some(([n]) => n === it[0])) g.items.push(it);
        }
      }
    }
    return [...map.values()].sort(
      (a, b) => b.count - a.count || a.klass.localeCompare(b.klass)
    );
  }, [chapters]);

  // Именованные юниты уровней без профиля в game.characters
  const extraUnits = useMemo<ExtraUnit[]>(() => {
    const charNids = new Set(hydratedCharacters.map(getUnitNid));
    const map = new Map<string, ExtraUnit>();
    for (const ch of chapters) {
      for (const u of ch?.level?.units ?? []) {
        if (u.generic || !u.nid || charNids.has(u.nid)) continue;
        if (isObstacleKlass(u.klass)) continue;
        let e = map.get(u.nid);
        if (!e) {
          e = {
            nid: u.nid,
            team: u.team,
            chapters: [],
            unitData: roster?.units.find((r) => r.nid === u.nid),
          };
          map.set(u.nid, e);
        }
        if (!e.chapters.includes(ch.number)) e.chapters.push(ch.number);
      }
    }
    return [...map.values()];
  }, [chapters, hydratedCharacters, roster]);

  const filteredGenericGroups = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return genericGroups.filter((g) => {
      if (chapterFilter !== "all" && !g.chapters.includes(chapterFilter)) return false;
      if (!q) return true;
      return (
        g.klass.toLowerCase().includes(q) ||
        (classByNid.get(g.klass)?.name ?? "").toLowerCase().includes(q) ||
        (g.faction ?? "").toLowerCase().includes(q) ||
        (g.faction ? factionByNid.get(g.faction)?.name ?? "" : "")
          .toLowerCase()
          .includes(q)
      );
    });
  }, [genericGroups, searchQuery, classByNid, factionByNid, chapterFilter]);

  const filteredExtraUnits = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return extraUnits.filter((e) => {
      if (chapterFilter !== "all" && !e.chapters.includes(chapterFilter)) return false;
      if (!q) return true;
      return (
        e.nid.toLowerCase().includes(q) ||
        (e.unitData?.klass ?? "").toLowerCase().includes(q)
      );
    });
  }, [extraUnits, searchQuery, chapterFilter]);

  // Выбранный персонаж мог быть сохранён в state ДО загрузки ростера —
  // всегда берём его гидратированную версию по nid
  const selectedCharacterLive = useMemo(() => {
    if (!selectedCharacter) return null;
    const nid = getUnitNid(selectedCharacter);
    return (
      hydratedCharacters.find((c) => getUnitNid(c) === nid) ?? selectedCharacter
    );
  }, [selectedCharacter, hydratedCharacters]);

  const selectedDeadRecord = useMemo(() => {
    if (!selectedCharacterLive) return undefined;
    const nid = getUnitNid(selectedCharacterLive);
    return deadCharacters.find((d) => getDeadNid(d) === nid);
  }, [selectedCharacterLive, deadCharacters]);

  const selectedIsProtagonist = useMemo(() => {
    if (!selectedCharacterLive || !protagonistNid) return false;
    return getUnitNid(selectedCharacterLive) === protagonistNid;
  }, [selectedCharacterLive, protagonistNid]);

  // 🆕 Досье выбранного персонажа: свежий ролл/выбор выражения поверх БД-снапшота.
  // Ленивая дозаливка при открытии карточки больше не нужна: раса выводится
  // сервером на чтении, промпт пересобирается в normalizeGameDossiers.
  const selectedAppearance = useMemo(() => {
    if (!selectedCharacterLive) return undefined;
    const nid = getUnitNid(selectedCharacterLive);
    return (
      appearanceByNid[nid] ?? {
        dossier: selectedCharacterLive.appearanceDossier,
        translated: selectedCharacterLive.appearanceDossier_translated,
      }
    );
  }, [selectedCharacterLive, appearanceByNid]);

  const genericTotal = useMemo(
    () => genericGroups.reduce((sum, g) => sum + g.count, 0),
    [genericGroups]
  );

  // 🆕 Сколько персонажей в текущем скоупе попадёт под массовый скоринг.
  const scorableCount = scopedCharacters.length;
  const scoredInScope = useMemo(
    () => scopedCharacters.filter((c) => matchFor(c) !== null).length,
    [scopedCharacters, matchFor]
  );

  if (
    hydratedCharacters.length === 0 &&
    genericGroups.length === 0 &&
    extraUnits.length === 0
  ) {
    return (
      <div className="p-8 bg-card rounded-lg border shadow-sm text-center text-muted-foreground">
        <Users className="h-10 w-10 mx-auto mb-3 opacity-40" />
        <p className="font-medium">No characters yet</p>
        <p className="text-sm mt-1">
          Generate the first chapter to see your characters here.
        </p>
      </div>
    );
  }

  const totalCount = hydratedCharacters.length;

  return (
    <>
      <div className="space-y-4 p-4 bg-card rounded-lg border shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b pb-3">
          {/* 🆕 Шапка-спойлер: счётчики видны и в свёрнутом виде */}
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            aria-expanded={panelOpen}
            title={panelOpen ? "Collapse characters" : "Expand characters"}
            className="flex items-center gap-2 text-left cursor-pointer min-w-0"
          >
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                panelOpen ? "rotate-180" : ""
              }`}
            />
            <Users className="h-5 w-5 shrink-0" />
            <h3 className="text-lg font-semibold flex items-center gap-2 flex-wrap">
              Characters
              <span className="text-sm font-normal text-muted-foreground">
                ({totalCount} total
                {genericTotal > 0 && <> · {genericTotal} troops</>}
                {protagonistNid && (
                  <>
                    {" · "}
                    <span className="text-yellow-500 inline-flex items-center gap-0.5">
                      <Crown className="h-3 w-3" />
                      Lord
                    </span>
                  </>
                )}
                {deadNids.size > 0 && (
                  <>
                    {" · "}
                    <span className="text-red-500 inline-flex items-center gap-0.5">
                      <Skull className="h-3 w-3" />
                      {deadNids.size} fallen
                    </span>
                  </>
                )}
                )
              </span>
            </h3>
          </button>
          {panelOpen && (
            <div className="flex flex-col gap-2 sm:items-end">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 h-8 w-44 text-sm"
                  />
                </div>
                <div className="flex gap-1">
                  {(["all", "male", "female"] as GenderFilter[]).map((g) => (
                    <Button
                      key={g}
                      size="sm"
                      variant={genderFilter === g ? "default" : "outline"}
                      onClick={() => setGenderFilter(g)}
                      className="h-8 px-3 text-xs capitalize"
                    >
                      {g}
                    </Button>
                  ))}
                </div>
                {/* 🆕 Скоуп главы: фильтрует ростер и задаёт область скоринга */}
                <select
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs [&>option]:bg-popover [&>option]:text-popover-foreground"
                  value={chapterFilter === "all" ? "all" : String(chapterFilter)}
                  onChange={(e) =>
                    setChapterFilter(e.target.value === "all" ? "all" : Number(e.target.value))
                  }
                  title="Show and score characters of one chapter, or the whole roster"
                >
                  <option value="all">All chapters</option>
                  {chapters.map((ch) => (
                    <option key={ch.number} value={String(ch.number)}>
                      {chapterLabel(ch.number)}{ch.title ? ` — ${ch.title}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* 🆕 Массовый подсчёт процентов для всех портретов скоупа */}
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  size="sm"
                  onClick={() => runScorePortraits(false)}
                  disabled={scoringBusy || scorableCount === 0}
                  title={`Score the assigned portrait of every character in scope (${scorableCount}) against their lore and appearance dossier. Fresh scores are skipped.`}
                >
                  {scoringBusy ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                  ) : (
                    <Gauge className="h-3.5 w-3.5 mr-1" />
                  )}
                  {scoringBusy ? "Scoring portraits…" : "Score portraits"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => runScorePortraits(true)}
                  disabled={scoringBusy || scorableCount === 0}
                  title="Re-score every character in scope even if the stored score is up to date"
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1" /> Re-score
                </Button>
                <span className="text-[11px] text-muted-foreground">
                  {scoredInScope}/{scorableCount} scored
                  {chapterFilter !== "all" && <> · {chapterLabel(chapterFilter)}</>}
                </span>
              </div>
              {scoringMsg && (
                <p className="text-[11px] leading-relaxed text-emerald-600 dark:text-emerald-400 sm:text-right">
                  {scoringMsg}
                </p>
              )}
              {scoringError && (
                <p className="text-[11px] leading-relaxed text-red-500 sm:text-right">
                  {scoringError}
                </p>
              )}
            </div>
          )}
        </div>

        {panelOpen && (
          <div className="space-y-6">
            {grouped.protagonist.length > 0 && (
              <RoleSection
                title="Protagonist"
                icon={<Crown className="h-4 w-4" />}
                colorClass="text-yellow-500 border-yellow-500/30 bg-yellow-500/5"
                description="The Lord — if they fall, the battle is lost"
                count={grouped.protagonist.length}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {grouped.protagonist.map((c) => (
                    <CharacterCard
                      key={getUnitNid(c)}
                      character={c}
                      variant="protagonist"
                      match={matchFor(c)}
                      onClick={() => setSelectedCharacter(c)}
                      getPortraitUrl={getPortraitUrl}
                    />
                  ))}
                </div>
              </RoleSection>
            )}
            {grouped.ally.length > 0 && (
              <RoleSection
                title="Main Party"
                icon={<Sword className="h-4 w-4" />}
                colorClass="text-blue-500 border-blue-500/30 bg-blue-500/5"
                description="Playable allies — blue units fighting alongside you"
                count={grouped.ally.length}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {grouped.ally.map((c) => (
                    <CharacterCard
                      key={getUnitNid(c)}
                      character={c}
                      variant="ally"
                      match={matchFor(c)}
                      onClick={() => setSelectedCharacter(c)}
                      getPortraitUrl={getPortraitUrl}
                    />
                  ))}
                </div>
              </RoleSection>
            )}
            {grouped.npc.length > 0 && (
              <RoleSection
                title="Allies & NPCs"
                icon={<Heart className="h-4 w-4" />}
                colorClass="text-green-500 border-green-500/30 bg-green-500/5"
                description="Allied NPCs and non-combat characters"
                count={grouped.npc.length}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {grouped.npc.map((c) => (
                    <CharacterCard
                      key={getUnitNid(c)}
                      character={c}
                      variant="npc"
                      match={matchFor(c)}
                      onClick={() => setSelectedCharacter(c)}
                      getPortraitUrl={getPortraitUrl}
                    />
                  ))}
                </div>
              </RoleSection>
            )}
            {grouped.enemy.length > 0 && (
              <RoleSection
                title="Enemies & Bosses"
                icon={<Shield className="h-4 w-4" />}
                colorClass="text-red-500 border-red-500/30 bg-red-500/5"
                description="Hostile forces and chapter bosses"
                count={grouped.enemy.length}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {grouped.enemy.map((c) => (
                    <CharacterCard
                      key={getUnitNid(c)}
                      character={c}
                      variant="enemy"
                      match={matchFor(c)}
                      onClick={() => setSelectedCharacter(c)}
                      getPortraitUrl={getPortraitUrl}
                    />
                  ))}
                </div>
              </RoleSection>
            )}
            {grouped.fallen.length > 0 && (
              <RoleSection
                title="Fallen"
                icon={<Skull className="h-4 w-4" />}
                colorClass="text-gray-500 border-gray-500/30 bg-gray-500/5"
                description="Characters who perished in battle"
                count={grouped.fallen.length}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {grouped.fallen.map((c) => (
                    <CharacterCard
                      key={getUnitNid(c)}
                      character={c}
                      variant="fallen"
                      match={matchFor(c)}
                      onClick={() => setSelectedCharacter(c)}
                      getPortraitUrl={getPortraitUrl}
                    />
                  ))}
                </div>
              </RoleSection>
            )}

            {/* Все дженерики игры: сгруппированы по классу+фракции+команде */}
            {filteredGenericGroups.length > 0 && (
              <RoleSection
                title="Generic Forces"
                icon={<Swords className="h-4 w-4" />}
                colorClass="text-orange-500 border-orange-500/30 bg-orange-500/5"
                description="Rank-and-file units fielded across chapters — click for class details"
                count={filteredGenericGroups.length}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {filteredGenericGroups.map((g) => (
                    <GenericUnitCard
                      key={g.key}
                      group={g}
                      classInfo={classByNid.get(g.klass)}
                      factionName={
                        g.faction ? factionByNid.get(g.faction)?.name : undefined
                      }
                      portraitUrl={classPortraitUrl(
                        g.klass,
                        game.directory,
                        sessionVersion
                      )}
                      onClick={() =>
                        setSelectedUnit({ kind: "generic", group: g })
                      }
                    />
                  ))}
                </div>
              </RoleSection>
            )}

            {/* Именованные юниты уровней без полного профиля */}
            {filteredExtraUnits.length > 0 && (
              <RoleSection
                title="Other Units"
                icon={<User className="h-4 w-4" />}
                colorClass="text-slate-500 border-slate-500/30 bg-slate-500/5"
                description="Named battlefield units without a full character profile"
                count={filteredExtraUnits.length}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {filteredExtraUnits.map((e) => (
                    <ExtraUnitCard
                      key={e.nid}
                      unit={e}
                      portraitUrl={unitPortraitUrl(e.nid, sessionVersion, game.directory)}
                      onClick={() => setSelectedUnit({ kind: "extra", unit: e })}
                    />
                  ))}
                </div>
              </RoleSection>
            )}
          </div>
        )}

        {panelOpen &&
          Object.values(grouped).every((g) => g.length === 0) &&
          filteredGenericGroups.length === 0 &&
          filteredExtraUnits.length === 0 && (
            <p className="text-center text-muted-foreground py-8 text-sm">
              No characters match your filters.
            </p>
          )}
      </div>

      {selectedCharacterLive && (
        <CharacterDetailModal
          character={selectedCharacterLive}
          deadRecord={selectedDeadRecord}
          isProtagonist={selectedIsProtagonist}
          classInfo={classByNid.get(selectedCharacterLive.unitData?.klass ?? "")}
          factionName={
            selectedCharacterLive.unitData?.faction
              ? factionByNid.get(selectedCharacterLive.unitData.faction)?.name
              : undefined
          }
          factionDesc={
            selectedCharacterLive.unitData?.faction
              ? factionByNid.get(selectedCharacterLive.unitData.faction)?.desc
              : undefined
          }
          appearanceDossier={selectedAppearance?.dossier}
          appearanceDossierTranslated={selectedAppearance?.translated}
          portraitMatch={matchFor(selectedCharacterLive)}
          onPortraitMatchUpdated={() => setMatchesVersion((v) => v + 1)}
          onGenerateAppearance={(force) =>
            handleGenerateAppearance(getUnitNid(selectedCharacterLive), force)
          }
          onRepickExpression={() =>
            handleRepickExpression(getUnitNid(selectedCharacterLive))
          }
          onClose={() => setSelectedCharacter(null)}
          getPortraitUrl={getPortraitUrl}
          gameNid={game.nid}
          directory={game.directory}
          onPortraitChanged={handlePortraitChanged}
        />
      )}

      {selectedUnit?.kind === "generic" &&
        (() => {
          const g = selectedUnit.group;
          const fi = g.faction ? factionByNid.get(g.faction) : undefined;
          return (
            <UnitDetailModal
              onClose={() => setSelectedUnit(null)}
              title={classByNid.get(g.klass)?.name ?? prettifyNid(g.klass)}
              subtitle={`Generic ${prettifyNid(g.klass)}`}
              portraitUrl={classPortraitUrl(
                g.klass,
                game.directory,
                sessionVersion
              )}
              team={g.team}
              klass={g.klass}
              classInfo={classByNid.get(g.klass)}
              factionName={fi?.name ?? g.faction}
              factionDesc={fi?.desc}
              count={g.count}
              levels={g.levels}
              chapters={g.chapters}
              items={g.items}
              ais={g.ais}
            />
          );
        })()}

      {selectedUnit?.kind === "extra" &&
        (() => {
          const e = selectedUnit.unit;
          return (
            <UnitDetailModal
              onClose={() => setSelectedUnit(null)}
              title={e.unitData?.name ?? e.nid}
              portraitUrl={unitPortraitUrl(e.nid, sessionVersion, game.directory)}
              team={e.team}
              klass={e.unitData?.klass}
              classInfo={classByNid.get(e.unitData?.klass ?? "")}
              unitData={e.unitData}
              count={1}
              levels={
                typeof e.unitData?.level === "number" ? [e.unitData.level] : []
              }
              chapters={e.chapters}
              items={e.unitData?.starting_items ?? []}
            />
          );
        })()}
    </>
  );
}

/**
 * 🆕 Группа ростера = спойлер: клик по шапке сворачивает/раскрывает карточки.
 * Счётчик в шапке виден и в свёрнутом виде. По умолчанию раскрыта.
 */
function RoleSection({
  title,
  icon,
  colorClass,
  description,
  count,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  colorClass: string;
  description: string;
  count?: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className={`rounded-lg border p-3 ${colorClass}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="shrink-0">{icon}</span>
          <div className="min-w-0">
            <h4 className="font-semibold text-sm">
              {title}
              {count !== undefined && (
                <span className="ml-1.5 font-normal opacity-70">({count})</span>
              )}
            </h4>
            <p className="text-xs opacity-70">{description}</p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 opacity-60 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && (
        <div className="mt-3 pt-3 border-t border-current/10">{children}</div>
      )}
    </div>
  );
}

type CardVariant = "protagonist" | "ally" | "npc" | "enemy" | "fallen";

function CharacterCard({
  character,
  variant,
  match,
  onClick,
  getPortraitUrl,
}: {
  character: Character;
  variant: CardVariant;
  match?: PortraitMatchRecord | null;
  onClick: () => void;
  getPortraitUrl: (character: Character) => string;
}) {
  const name =
    character.characterIdea?.firstName || character.unitData?.nid || "Unknown";
  const klass = character.unitData?.klass;
  const gender =
    character.portraitMetadata?.gender || character.characterIdea?.gender;
  const isProtagonist = variant === "protagonist";
  const borderColors: Record<CardVariant, string> = {
    protagonist: "ring-yellow-500/60 hover:ring-yellow-500",
    ally: "ring-blue-500/30 hover:ring-blue-500/60",
    npc: "ring-green-500/30 hover:ring-green-500/60",
    enemy: "ring-red-500/30 hover:ring-red-500/60",
    fallen: "ring-gray-500/30 hover:ring-gray-500/60",
  };
  const portraitUrl = getPortraitUrl(character);
  const fitTitle = match
    ? `Portrait fit ${match.score}% (${match.source === "llm" ? "LLM-judged" : "metadata estimate"})` +
      (match.verdict ? ` — ${match.verdict}` : "") +
      (match.reasons.length ? `\n${match.reasons.map((r) => `• ${r}`).join("\n")}` : "")
    : undefined;
  return (
    <button
      onClick={onClick}
      className={`group relative flex flex-col items-center p-3 rounded-lg border bg-background hover:bg-accent/50 hover:shadow-md transition-all cursor-pointer text-left ring-2 ${borderColors[variant]}`}
    >
      {isProtagonist && (
        <div className="absolute -top-2 -right-2 z-10 bg-yellow-500 text-white rounded-full p-1 shadow-lg">
          <Crown className="h-3 w-3" />
        </div>
      )}
      <div className="relative w-full aspect-square rounded-md overflow-hidden mb-2 bg-muted ring-1 ring-border">
        <PortraitImage
          url={portraitUrl}
          alt={name}
          containerClassName="w-full h-full group-hover:scale-105 transition-transform"
          className="transition-transform"
        />
        {/* 🆕 Процент соответствия портрета описанию персонажа */}
        {match && (
          <span
            title={fitTitle}
            className={`absolute left-1 top-1 z-10 rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums shadow ${fitBadgeClass(match.score)}`}
          >
            {match.score}%
          </span>
        )}
      </div>
      <div className="w-full min-w-0">
        <div
          className={`font-semibold text-sm truncate ${
            isProtagonist ? "text-yellow-600 dark:text-yellow-400" : ""
          }`}
        >
          {name}
        </div>
        {klass && (
          <div className="text-xs text-muted-foreground truncate">{klass}</div>
        )}
        <div className="flex items-center gap-1 mt-1.5 flex-wrap">
          {gender && (
            <span
              className={`inline-block text-[10px] px-1.5 py-0.5 rounded capitalize font-medium ${
                gender === "male"
                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                  : "bg-pink-500/10 text-pink-600 dark:text-pink-400"
              }`}
            >
              {gender}
            </span>
          )}
          {variant === "enemy" &&
            character.characterIdea?.firstSeenAs === "boss" && (
              <span className="inline-block text-[10px] px-1.5 py-0.5 rounded font-bold bg-red-500/20 text-red-600 dark:text-red-400">
                BOSS
              </span>
            )}
        </div>
      </div>
    </button>
  );
}

// ============================================================================
// Карточка группы дженериков
// ============================================================================
function GenericUnitCard({
  group,
  classInfo,
  factionName,
  portraitUrl,
  onClick,
}: {
  group: GenericGroup;
  classInfo?: ClassInfo;
  factionName?: string;
  portraitUrl: string;
  onClick: () => void;
}) {
  const name = classInfo?.name ?? prettifyNid(group.klass);
  const lvLabel = levelRangeLabel(group.levels);
  const ring =
    group.team === "player"
      ? "ring-blue-500/30 hover:ring-blue-500/60"
      : group.team === "other"
      ? "ring-green-500/30 hover:ring-green-500/60"
      : "ring-red-500/30 hover:ring-red-500/60";
  const badge =
    group.team === "player"
      ? "bg-blue-500"
      : group.team === "other"
      ? "bg-green-500"
      : "bg-red-500";
  return (
    <button
      onClick={onClick}
      className={`group relative flex flex-col items-center p-3 rounded-lg border bg-background hover:bg-accent/50 hover:shadow-md transition-all cursor-pointer text-left ring-2 ${ring}`}
    >
      <div
        className={`absolute -top-2 -right-2 z-10 ${badge} text-white rounded-full px-1.5 py-0.5 text-[10px] font-bold shadow-lg`}
      >
        ×{group.count}
      </div>
      <div className="relative w-full aspect-square rounded-md overflow-hidden mb-2 bg-muted ring-1 ring-border">
        <PortraitImage
          url={portraitUrl}
          alt={name}
          containerClassName="w-full h-full group-hover:scale-105 transition-transform"
          className="transition-transform"
        />
      </div>
      <div className="w-full min-w-0">
        <div className="font-semibold text-sm truncate">{name}</div>
        <div className="text-xs text-muted-foreground truncate">
          {[lvLabel, factionName ?? group.faction]
            .filter(Boolean)
            .join(" · ")}
        </div>
        <div className="flex items-center gap-1 mt-1.5 flex-wrap">
          <span
            className={`inline-block text-[10px] px-1.5 py-0.5 rounded font-medium ${
              group.team === "player"
                ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                : group.team === "other"
                ? "bg-green-500/10 text-green-600 dark:text-green-400"
                : "bg-red-500/10 text-red-600 dark:text-red-400"
            }`}
          >
            {teamLabel(group.team)}
          </span>
        </div>
      </div>
    </button>
  );
}

// ============================================================================
// Карточка именованного юнита без профиля
// ============================================================================
function ExtraUnitCard({
  unit,
  portraitUrl,
  onClick,
}: {
  unit: ExtraUnit;
  portraitUrl: string;
  onClick: () => void;
}) {
  const name = unit.unitData?.name ?? unit.nid;
  const klass = unit.unitData?.klass;
  return (
    <button
      onClick={onClick}
      className="group relative flex flex-col items-center p-3 rounded-lg border bg-background hover:bg-accent/50 hover:shadow-md transition-all cursor-pointer text-left ring-2 ring-slate-500/30 hover:ring-slate-500/60"
    >
      <div className="relative w-full aspect-square rounded-md overflow-hidden mb-2 bg-muted ring-1 ring-border">
        <PortraitImage
          url={portraitUrl}
          alt={name}
          containerClassName="w-full h-full group-hover:scale-105 transition-transform"
          className="transition-transform"
        />
      </div>
      <div className="w-full min-w-0">
        <div className="font-semibold text-sm truncate">{name}</div>
        {klass && (
          <div className="text-xs text-muted-foreground truncate">{klass}</div>
        )}
        <div className="flex items-center gap-1 mt-1.5 flex-wrap">
          <span className="inline-block text-[10px] px-1.5 py-0.5 rounded font-medium bg-slate-500/10 text-slate-600 dark:text-slate-400">
            {teamLabel(unit.team)}
          </span>
        </div>
      </div>
    </button>
  );
}