import genChapter, { ChapterGenerationProgressEvent } from "@/ai/gen-chapter.ts";
import type { GenChapterResult } from "@/ai/gen-chapter/types.ts";
import {
  clearLlmCacheNamespace,
  countCachedCalls,
  runWithLlmCacheContext,
} from "@/ai/lib/llm-call-cache.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { translateCharacterLore } from "@/ai/translate-character-lore.ts";
import { attachAppearanceDossiers } from "@/ai/gen-appearance-dossier.ts";
import { getGameByNid, insertGame } from "@/db/games.ts";
import writeChapter from "@/game-engine-io/write-chapter/write-chapter.ts";
import writeStubChapter from "@/game-engine-io/write-chapter/write-stub-chapter.ts";
import runGame from "@/run-game.ts";
import { getCurrentLogger, setCurrentLogger } from "@/lib/current-logger.ts";
import { Character } from "@/types/character/character.ts";
import { resolveUniverse, universeLabel } from "@/ai/universe-canon.ts";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const chapterGenerationProgress = new Map<string, ChapterGenerationProgressEvent>();

export function getChapterGenerationProgress(): Map<string, ChapterGenerationProgressEvent> {
  return chapterGenerationProgress;
}

// ============================================================================
// Прогресс: индексы 0–16, совпадающие с chapterGenerationSteps + generationPhaseSteps
// в client/src/components/ui/chapter-generator-loader.tsx
// ============================================================================
const UI_STEP_MESSAGES: Record<number, string> = {
  0: "Initializing game engine",
  1: "Loading game data",
  2: "Analyzing previous chapter",
  3: "Processing player choices",
  4: "Drafting chapter storyline",
  5: "Crafting new character profiles",
  6: "Assigning portraits to characters",
  7: "Choosing battle theme music",
  8: "Writing chapter intro scene dialogue",
  9: "Writing chapter outro scene dialogue",
  10: "Choosing scene backdrops",
  11: "Building the map layout",
  12: "Positioning units on the battlefield",
  13: "Configuring map interactables",
  14: "Writing recruitment conversation scenes",
  15: "Generating boss battle sequences",
  16: "Finalizing and reviewing the chapter",
};

// genChapter reportProgress(0..6) → индекс UI-этапа
const GEN_STEP_TO_UI: Record<number, number> = {
  0: 4,
  1: 5,
  2: 6,
  3: 11,
  4: 14,
  5: 16,
  6: 16,
};

const GEN_HEARTBEAT: Record<number, { start: number; end: number; everyMs: number }> = {
  2: { start: 6, end: 10, everyMs: 25000 },
  3: { start: 11, end: 13, everyMs: 10000 },
  4: { start: 14, end: 15, everyMs: 10000 },
};

// ============================================================================
// Кэш ГОТОВОЙ главы на диск
// ============================================================================
const SERVER_DIR = fileURLToPath(new URL(".", import.meta.url));
const PENDING_DIR = join(SERVER_DIR, "data", "pending-chapters");

interface PendingChapter {
  gameNid: string;
  chapterNumber: number;
  chapterPrompt: string;
  result: GenChapterResult;
  savedAt: string;
}

function pendingPath(gameNid: string): string {
  return join(PENDING_DIR, `${gameNid.replace(/[^\w-]/g, "_")}.json`);
}

async function savePendingChapter(pending: PendingChapter): Promise<void> {
  try {
    await Deno.mkdir(PENDING_DIR, { recursive: true });
    await Deno.writeTextFile(pendingPath(pending.gameNid), JSON.stringify(pending));
  } catch (err) {
    console.error("Failed to save pending chapter:", err);
  }
}

async function loadPendingChapter(gameNid: string): Promise<PendingChapter | null> {
  try {
    const raw = await Deno.readTextFile(pendingPath(gameNid));
    return JSON.parse(raw) as PendingChapter;
  } catch {
    return null;
  }
}

async function clearPendingChapter(gameNid: string): Promise<void> {
  try {
    await Deno.remove(pendingPath(gameNid));
  } catch {
    // файла нет — ок
  }
}

// ============================================================================
// 🆕 Слияние ростера БЕЗ дублей.
// Раньше [...game.characters, ...chapter.newCharacters] удваивал ростер при
// каждой перегенерации (regenerate не чистил персонажей удалённой главы).
// ============================================================================
function characterNid(c: Character): string {
  return c?.unitData?.nid ?? c?.characterIdea?.firstName ?? "";
}

function mergeCharacters(
  existing: Character[],
  incoming: Character[],
  chapterNumber: number
): { characters: Character[]; added: number; updated: number } {
  const characters = [...existing];
  const indexByNid = new Map<string, number>();
  characters.forEach((c, i) => {
    const nid = characterNid(c);
    if (nid && !indexByNid.has(nid)) indexByNid.set(nid, i);
  });

  let added = 0;
  let updated = 0;
  for (const nc of incoming) {
    const nid = characterNid(nc);
    if (!nid) continue;
    const idx = indexByNid.get(nid);
    if (idx === undefined) {
      indexByNid.set(nid, characters.length);
      characters.push({
        ...nc,
        introducedInChapter: nc.introducedInChapter ?? chapterNumber,
      });
      added++;
    } else {
      // Старые display-only поля (перевод лора, досье) сохраняются.
      characters[idx] = { ...characters[idx], ...nc };
      updated++;
    }
  }
  return { characters, added, updated };
}

// ============================================================================
// Перевод событий. Канон (_source) остаётся английским в БД; перевод кладётся
// в _translations[lang], а при записи в движок (appendEvents) подставляется
// в _source файла events.json — именно его исполняет движок.
// ============================================================================
function extractTranslatableStrings(events: any[]): string[] {
  const strings: string[] = [];
  for (const event of events) {
    if (event._source) {
      for (const cmd of event._source) {
        if (typeof cmd === 'string') {
          if (cmd.startsWith('speak;')) {
            const parts = cmd.split(';');
            if (parts.length >= 3) strings.push(parts[2]);
          } else if (cmd.startsWith('message;')) {
            const parts = cmd.split(';');
            if (parts.length >= 2) strings.push(parts[1]);
          } else if (cmd.startsWith('choice;')) {
            const parts = cmd.split(';');
            if (parts.length >= 3) {
              strings.push(parts[2]);
              if (parts.length >= 4) {
                const options = parts[3].split(',');
                strings.push(...options);
              }
            }
          }
        }
      }
    }
  }
  return strings;
}

function applyTranslationsToEvents(events: any[], translations: string[], lang: string): void {
  let translationIndex = 0;
  // Безопасный take: если переводов не хватает — оставляем оригинал
  const take = (fallback: string): string => {
    const value = translations[translationIndex++];
    return value !== undefined && value !== "" ? value : fallback;
  };

  for (const event of events) {
    if (!event._translations) event._translations = {};
    event._translations[lang] = [];

    if (event._source) {
      for (const cmd of event._source) {
        if (typeof cmd === 'string') {
          if (cmd.startsWith('speak;')) {
            const parts = cmd.split(';');
            if (parts.length >= 3) {
              event._translations[lang].push(`speak;${parts[1]};${take(parts[2])}`);
            } else {
              event._translations[lang].push(cmd);
            }
          } else if (cmd.startsWith('message;')) {
            const parts = cmd.split(';');
            if (parts.length >= 2) {
              event._translations[lang].push(`message;${take(parts[1])}`);
            } else {
              event._translations[lang].push(cmd);
            }
          } else if (cmd.startsWith('choice;')) {
            const parts = cmd.split(';');
            if (parts.length >= 3) {
              // ВАЖНО: порядок как в extract — сначала displayText, потом опции
              const translatedDisplay = take(parts[2]);
              const options = parts.length >= 4 ? parts[3].split(',') : [];
              const translatedOptions = options.map((opt: string) => take(opt));
              event._translations[lang].push(`choice;${parts[1]};${translatedDisplay};${translatedOptions.join(',')}`);
            } else {
              event._translations[lang].push(cmd);
            }
          } else {
            event._translations[lang].push(cmd);
          }
        }
      }
    }
  }
}

// ============================================================================
// Пайплайн главы
// ============================================================================
export async function createNextChapter(params: {
  projectNameEndingInDotLtProj: string;
  gameNid: string;
  chapterPrompt?: string;
  targetLanguage?: string;
  // false (по умолчанию) = линейная глава без выбора в конце
  nonlinear?: boolean;
  // 🆕 true = клиент после записи главы сам сгенерирует портреты новых
  // персонажей (офлайн-атлас живёт только в браузере) и ТОЛЬКО ПОСЛЕ этого
  // запустит игру. Поэтому серверный автозапуск пролога здесь подавляется —
  // иначе игра стартовала бы со старыми лицами.
  autoPortraits?: boolean;
}): Promise<void> {
  const {
    projectNameEndingInDotLtProj,
    gameNid,
    chapterPrompt,
    targetLanguage,
    nonlinear = false,
    autoPortraits = false,
  } = params;
  const logger = getCurrentLogger();

  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const stopHeartbeat = () => {
    if (heartbeat !== undefined) {
      clearInterval(heartbeat);
      heartbeat = undefined;
    }
  };

  try {
    chapterGenerationProgress.set(gameNid, { step: 0, message: UI_STEP_MESSAGES[0] });

    const game = getGameByNid(gameNid);
    if (!game) throw new Error("Game not found");

    chapterGenerationProgress.set(gameNid, { step: 1, message: UI_STEP_MESSAGES[1] });

    // 🆕 КАНОН ВСЕЛЕННОЙ: явное поле → детект по концепту/миру/тону.
    // Старые игры получают вселенную здесь же (без LLM) и она сразу персистится,
    // чтобы её видели и драфтер главы, и ролл внешности, и UI.
    const universeCanon = resolveUniverse(
      game.worldSummary?.universe,
      game.narrativeOverview,
      game.worldSummary?.worldName,
      game.worldSummary?.description,
      game.tone,
    );
    if (game.worldSummary && universeCanon && !game.worldSummary.universe) {
      game.worldSummary = { ...game.worldSummary, universe: universeCanon.label };
      insertGame(game);
      logger.info("Universe canon backfilled for game", {
        gameNid, universe: universeCanon.label,
      });
    }

    const isPrologue = game.chapters.length === 0;
    const chapterNumber = game.chapters.length;
    const promptKey = `${(chapterPrompt ?? "").trim()}\n[linearity:${nonlinear ? "nonlinear" : "linear"}]`;

    setCurrentLogger({ projectName: projectNameEndingInDotLtProj, chapterNumber });

    const cacheContext = { gameNid, chapterNumber, promptKey };
    const cachedCalls = await countCachedCalls(cacheContext);
    if (cachedCalls > 0) {
      logger.info("Resuming chapter generation — cached AI calls available", {
        gameNid, chapterNumber, cachedCalls,
      });
      chapterGenerationProgress.set(gameNid, {
        step: 2,
        message: `Resuming — ${cachedCalls} AI step(s) already completed`,
      });
    } else {
      chapterGenerationProgress.set(gameNid, { step: 2, message: UI_STEP_MESSAGES[2] });
    }

    await runWithLlmCacheContext(cacheContext, async () => {
      // === Шаг 1: генерация (или продолжение из сохранённого результата) ===
      let result: GenChapterResult | null = null;
      const pending = await loadPendingChapter(gameNid);

      if (pending && pending.chapterNumber === chapterNumber && pending.chapterPrompt === promptKey) {
        logger.info("Resuming from saved generated chapter — skipping LLM generation", {
          gameNid, chapterNumber, savedAt: pending.savedAt,
        });
        chapterGenerationProgress.set(gameNid, {
          step: 16,
          message: "Resuming saved chapter — writing to game engine",
        });
        result = pending.result;
      } else {
        chapterGenerationProgress.set(gameNid, { step: 3, message: UI_STEP_MESSAGES[3] });

        result = await genChapter({
          projectNameEndingInDotLtProj,
          worldSummary: game.worldSummary!,
          initialGameIdea: game.initialGameIdea,
          tone: game.tone,
          chapterNumber,
          usedPortraitsSoFar: game.usedPortraits,
          existingCharacters: game.characters,
          existingChapters: game.chapters,
          allDeadCharacters: game.deadCharacters || [],
          newlyDeadThisChapter: [],
          previousChapterMusic: game.previousChapterMusic,
          chapterPrompt,
          nonlinear,
          onProgress: ({ step, message }) => {
            stopHeartbeat();
            const uiStep = GEN_STEP_TO_UI[step] ?? 4;
            chapterGenerationProgress.set(gameNid, { step: uiStep, message });

            const phase = GEN_HEARTBEAT[step];
            if (phase) {
              let current = phase.start;
              heartbeat = setInterval(() => {
                current = Math.min(phase.end, current + 1);
                chapterGenerationProgress.set(gameNid, {
                  step: current,
                  message: UI_STEP_MESSAGES[current] ?? message,
                });
                if (current >= phase.end) stopHeartbeat();
              }, phase.everyMs);
            }
          },
        });
        stopHeartbeat();

        // 🆕 Подробные AI-досье внешности новых персонажей (display-only).
        // gameNid протянут: attachAppearanceDossiers сразу генерирует и
        // видовые каноны рас (один LLM-вызов на расу, кэш data/race-dossiers).
        // 🆕 universe протянут явно: биология вида, материалы и снаряга обязаны
        // быть франшизными, а не «выжить» в обрезке описания мира.
        try {
          chapterGenerationProgress.set(gameNid, {
            step: 16,
            message: "Generating appearance dossiers",
          });
          await attachAppearanceDossiers(result.chapter.newCharacters ?? [], {
            worldName: game.worldSummary?.worldName,
            worldDescription: game.worldSummary?.description,
            tone: game.tone,
            targetLanguage,
            gameNid,
            universe: universeCanon?.label,
          });
        } catch (err) {
          logger.error("Appearance dossier generation failed — continuing without dossiers", {
            error: err instanceof Error ? err.message : String(err),
          });
        }

        // 🆕 ПРОЦЕНТЫ СООТВЕТСТВИЯ ПОРТРЕТОВ: каждый новый персонаж получает
        // fit-оценку (0–100) назначенного портрета против лора + досье внешности.
        // Один батч-LLM-вызов (кэшируется per-call кэшем главы), при отказе —
        // детерминированный fallback. Нефатально: глава генерируется и без оценок.
        // Записи пишутся ДО savePendingChapter → при resume проценты уже на диске.
        // 🆕 Эти же проценты клиент использует как вход авто-генерации портретов.
        try {
          chapterGenerationProgress.set(gameNid, {
            step: 16,
            message: "Scoring portrait fit",
          });
          const { scoreChapterPortraitMatches } = await import("@/ai/portrait-match.ts");
          const fit = await scoreChapterPortraitMatches({
            gameNid,
            characters: result.chapter.newCharacters ?? [],
            tone: game.tone,
            worldName: game.worldSummary?.worldName,
            universe: universeCanon?.label,
          });
          logger.info("Portrait fit pass finished", { gameNid, ...fit });
        } catch (err) {
          logger.error("Portrait fit scoring failed — continuing without percentages", {
            error: err instanceof Error ? err.message : String(err),
          });
        }

        await savePendingChapter({
          gameNid,
          chapterNumber,
          chapterPrompt: promptKey,
          result,
          savedAt: new Date().toISOString(),
        });
      }

      const { chapter, usedPortraits, musicToCopy } = result;

      // === Шаг 2: перевод (НЕфатальный) ===
      chapterGenerationProgress.set(gameNid, { step: 16, message: "Applying translations" });
      if (targetLanguage && targetLanguage !== 'en' && targetLanguage !== 'none') {
        try {
          const strings = extractTranslatableStrings(chapter.events ?? []);
          if (strings.length > 0) {
            const translations = await translateStrings(strings, targetLanguage);
            applyTranslationsToEvents(chapter.events, translations, targetLanguage);
          }
        } catch (err) {
          logger.error("Translation failed — continuing with English only", {
            error: err instanceof Error ? err.message : String(err),
          });
        }

        try {
          await translateCharacterLore(chapter.newCharacters ?? [], targetLanguage);
        } catch (err) {
          logger.error("Character lore translation failed — continuing with English only", {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      // === Шаг 3: запись в движок ===
      chapterGenerationProgress.set(gameNid, { step: 16, message: "Writing chapter to game engine" });
      const musicToCopyAll = isPrologue
        ? [...(game.previousChapterMusic || []).flat(), ...musicToCopy]
        : [...musicToCopy];

      await writeChapter({
        projectNameEndingInDotLtProj,
        chapter,
        music: musicToCopyAll,
        targetLanguage,
      });

      if (isPrologue) {
        chapterGenerationProgress.set(gameNid, { step: 16, message: "Creating next chapter stub" });
        await writeStubChapter({
          projectNameEndingInDotLtProj,
          chapterNumber: 1,
          previousTilemapNid: chapter.tilemap.nid,
        });
      }

      // === Шаг 4: обновление игры в БД ===
      game.chapters.push(chapter);

      // 🆕 Ростер сливается по nid, а не конкатенируется.
      const merged = mergeCharacters(
        game.characters ?? [],
        chapter.newCharacters ?? [],
        chapterNumber
      );
      game.characters = merged.characters;
      logger.info("Roster merged after chapter generation", {
        chapterNumber,
        added: merged.added,
        updated: merged.updated,
        total: game.characters.length,
      });

      game.usedPortraits = Array.from(new Set(usedPortraits));
      if (!isPrologue) {
        game.previousChapterMusic = [...(game.previousChapterMusic || []), musicToCopy];
      }
      insertGame(game);

      await clearPendingChapter(gameNid);
    });

    await clearLlmCacheNamespace(cacheContext);

    // 🆕 Автозапуск игры ОТКЛАДЫВАЕТСЯ, когда клиент сам генерирует портреты:
    // сначала браузер собирает атласы и назначает лица, потом он же зовёт
    // /run-game. Иначе игра стартовала бы со старыми портретами.
    const deferGameLaunch = isPrologue && autoPortraits;
    chapterGenerationProgress.set(gameNid, {
      step: 16,
      message: deferGameLaunch
        ? "Chapter written — the browser is generating portraits before the game launches"
        : "Chapter generation complete",
    });
    setTimeout(() => { chapterGenerationProgress.delete(gameNid); }, 5000);

    if (isPrologue && !deferGameLaunch) {
      runGame(projectNameEndingInDotLtProj);
    } else if (deferGameLaunch) {
      logger.info("Prologue auto-launch deferred — the browser generates portraits first", {
        gameNid, chapterNumber, project: projectNameEndingInDotLtProj,
      });
    }
  } catch (error) {
    stopHeartbeat();
    const message = error instanceof Error ? error.message : String(error);
    logger.error("Error in createNextChapter", { error: message, universe: undefined });
    chapterGenerationProgress.set(gameNid, {
      step: -1,
      message: `Error: ${message}`,
      error: true,
    });
    // Ни pending-кэш, ни per-call кэш НЕ чистим — повтор продолжит с сохранённого
    throw error;
  }
}