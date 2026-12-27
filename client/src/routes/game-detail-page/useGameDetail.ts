import apiCall from "@/lib/api-call";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Game, Character } from "@/types/game";
import {
  DEFAULT_PORTRAIT_THRESHOLD,
  PORTRAIT_PREP_MAX,
  runPortraitPrep,
  unitNidOf,
} from "@/lib/portrait-auto-pipeline";
import {
  ChapterPromptPhase,
  GameDetailActions,
  GameDetailDerived,
  GameDetailState,
  LoadingAction,
  PortraitPrepState,
} from "./types";

const AUTO_PORTRAITS_KEY = "fe-infinity:chapter-auto-portraits";
const PORTRAIT_THRESHOLD_KEY = "fe-infinity:chapter-portrait-threshold";

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === "1";
  } catch { return fallback; }
}

function readNumPref(key: string, fallback: number): number {
  try {
    const v = Number(localStorage.getItem(key));
    return Number.isFinite(v) && v > 0 ? v : fallback;
  } catch { return fallback; }
}

/**
 * 🆕 Скоуп прохода: персонажи только что созданной главы.
 * Предпочитаем запись из game.characters (там перевод лора и свежий портрет),
 * fallback — запись из chapter.newCharacters.
 */
function collectChapterCharacters(game: Game, chapterNumber?: number): Character[] {
  const chapter = (game.chapters ?? []).find((c) => c.number === chapterNumber);
  const nids = new Set<string>();
  for (const c of chapter?.newCharacters ?? []) {
    const nid = unitNidOf(c);
    if (nid) nids.add(nid);
  }
  if (chapterNumber !== undefined) {
    for (const c of game.characters ?? []) {
      if (c.introducedInChapter === chapterNumber) {
        const nid = unitNidOf(c);
        if (nid) nids.add(nid);
      }
    }
  }
  const roster = new Map((game.characters ?? []).map((c) => [unitNidOf(c), c]));
  const fromChapter = new Map((chapter?.newCharacters ?? []).map((c) => [unitNidOf(c), c]));
  const out: Character[] = [];
  for (const nid of nids) {
    const c = roster.get(nid) ?? fromChapter.get(nid);
    if (c) out.push(c);
  }
  return out;
}

export function useGameDetail() {
  const { nid } = useParams<{ nid: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isNew = searchParams.get("new") === "true";

  const [data, setData] = useState<GameDetailState["data"]>(null);
  const [loading, setLoading] = useState(true);
  const [creationError, setCreationError] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<LoadingAction>(null);
  const [newGameModalOpen, setNewGameModalOpen] = useState(isNew);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmNextChapterOpen, setConfirmNextChapterOpen] = useState(false);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);
  const [generatingChapterModalOpen, setGeneratingChapterModalOpen] =
    useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [oldChapterCount, setOldChapterCount] = useState<number | null>(null);
  const [deletingFailedGame, setDeletingFailedGame] = useState(false);
  const [fixGameBugsModalOpen, setFixGameBugsModalOpen] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState("ru");

  // Chapter concept flow: input (наш опциональный концепт) -> review (ОБЯЗАТЕЛЬНЫЙ
  // структурный AI-драфт) -> полная генерация. Пропустить драфт нельзя.
  const [chapterPrompt, setChapterPrompt] = useState("");
  const [chapterPromptUserConcept, setChapterPromptUserConcept] = useState("");
  const [chapterPromptOriginal, setChapterPromptOriginal] = useState("");
  const [chapterPromptDraftText, setChapterPromptDraftText] = useState("");
  const [chapterPromptPhase, setChapterPromptPhase] =
    useState<ChapterPromptPhase>("input");
  const [chapterPromptDialogOpen, setChapterPromptDialogOpen] = useState(false);
  const [chapterPromptDialogMode, setChapterPromptDialogMode] = useState<
    "next" | "regenerate"
  >("next");
  const [chapterPromptDrafting, setChapterPromptDrafting] = useState(false);
  const [chapterPromptDraftError, setChapterPromptDraftError] = useState<
    string | null
  >(null);

  // По умолчанию линейная глава — без навязанного выбора в конце.
  const [chapterNonlinear, setChapterNonlinear] = useState(false);
  const [chapterPromptDraftNonlinear, setChapterPromptDraftNonlinear] =
    useState(false);
  const [chapterPromptReDraftFeedback, setChapterPromptReDraftFeedback] = useState("");

  // 🆕 Авто-генерация портретов как финальная стадия создания главы.
  const [chapterAutoPortraits, setChapterAutoPortraits] = useState<boolean>(() =>
    readBoolPref(AUTO_PORTRAITS_KEY, true)
  );
  const [chapterPortraitThreshold, setChapterPortraitThreshold] = useState<number>(() =>
    readNumPref(PORTRAIT_THRESHOLD_KEY, DEFAULT_PORTRAIT_THRESHOLD)
  );
  const [portraitPrep, setPortraitPrep] = useState<PortraitPrepState | null>(null);
  const [portraitsVersion, setPortraitsVersion] = useState(0);

  const autoPortraitsRef = useRef(false);
  const prepCancelRef = useRef(false);
  const prepRunningRef = useRef(false);
  const portraitThresholdRef = useRef(chapterPortraitThreshold);

  useEffect(() => {
    portraitThresholdRef.current = chapterPortraitThreshold;
    try { localStorage.setItem(PORTRAIT_THRESHOLD_KEY, String(chapterPortraitThreshold)); } catch { /* ignore */ }
  }, [chapterPortraitThreshold]);

  useEffect(() => {
    try { localStorage.setItem(AUTO_PORTRAITS_KEY, chapterAutoPortraits ? "1" : "0"); } catch { /* ignore */ }
  }, [chapterAutoPortraits]);

  // Initial game fetch
  useEffect(() => {
    let canceled = false;
    if (!nid) return;
    (async () => {
      try {
        const res = await apiCall<{
          success: boolean;
          game?: Game;
          error?: string;
        }>(`games/${nid}`);
        if (!canceled) {
          setData(res);
          setLoading(false);
        }
      } catch (error) {
        if (!canceled) {
          setLoading(false);
          console.error("Error fetching game:", error);
        }
      }
    })();
    return () => {
      canceled = true;
    };
  }, [nid]);

  // Poll for newly created game
  useEffect(() => {
    if (!loading && newGameModalOpen && nid) {
      let pollAttempts = 0;
      const maxPollAttempts = 200;
      const intervalId = setInterval(async () => {
        try {
          pollAttempts++;
          const res = await apiCall<{
            success: boolean;
            game?: Game;
            error?: string;
            creationError?: string;
          }>(`games/${nid}`);

          if (res.creationError) {
            setCreationError(res.creationError);
            clearInterval(intervalId);
            return;
          }

          const hasChapters = res.game && res.game.chapters.length > 0;
          const hasWorldBuilt = res.game
            && !!res.game.initialGameIdea
            && !!res.game.worldSummary
            && res.game.chapters.length === 0;

          if (res.success && res.game && (hasChapters || hasWorldBuilt)) {
            setData(res);
            setNewGameModalOpen(false);
            clearInterval(intervalId);
            navigate(`/games/${nid}`, { replace: true });
            window.location.reload();
          } else if (res.error) {
            setCreationError(res.error);
            clearInterval(intervalId);
          } else if (pollAttempts >= maxPollAttempts) {
            setCreationError(
              "Game creation timed out. Please try again later."
            );
            clearInterval(intervalId);
          } else {
            setData(res);
          }
        } catch (err) {
          console.error("Polling error:", err);
          if (pollAttempts >= 3) {
            setCreationError(
              "Connection to server failed. Please check if the server is running."
            );
            clearInterval(intervalId);
          }
        }
      }, 3000);
      return () => clearInterval(intervalId);
    }
  }, [newGameModalOpen, loading, nid, navigate]);

  /**
   * 🆕 Финальная стадия: авто-генерация портретов новых персонажей главы.
   * Глава уже записана сервером; атлас собирается в браузере, поэтому проход
   * идёт здесь, под тем же модалом. Ошибка одного портрета не роняет главу.
   */
  const startPortraitPrep = useCallback(async (game: Game) => {
    if (prepRunningRef.current) return;
    prepRunningRef.current = true;
    prepCancelRef.current = false;

    const threshold = portraitThresholdRef.current;
    const lastChapter = game.chapters[game.chapters.length - 1];
    const chapterNumber = lastChapter?.number;
    const scope = collectChapterCharacters(game, chapterNumber);
    const prologue = game.chapters.length === 1;

    setLoadingAction("portraits");
    setPortraitPrep({
      threshold,
      prologue,
      total: 0,
      done: 0,
      stage: "score",
      message: "Checking portrait fit for the new characters…",
      results: [],
      finished: false,
      cancelled: false,
      skipped: 0,
    });

    try {
      const outcome = await runPortraitPrep({
        gameNid: game.nid,
        directory: game.directory,
        characters: scope,
        chapterNumber,
        threshold,
        maxCharacters: PORTRAIT_PREP_MAX,
        shouldCancel: () => prepCancelRef.current,
        onProgress: (p) =>
          setPortraitPrep((prev) =>
            prev
              ? {
                  ...prev,
                  total: p.total,
                  done: p.done,
                  current: p.current,
                  stage: p.stage,
                  message: p.message,
                  results: p.results,
                }
              : prev
          ),
      });

      // Ростер за модалкой должен увидеть новые portrait_nid и проценты.
      setPortraitsVersion((v) => v + 1);
      if (nid) {
        try {
          const fresh = await apiCall<{ success: boolean; game?: Game }>(`games/${nid}`);
          if (fresh.success && fresh.game) setData(fresh);
        } catch { /* не фатально */ }
      }

      if (outcome.targets === 0) {
        setPortraitPrep(null);
        setGeneratingChapterModalOpen(false);
      } else {
        const tail = outcome.deferred > 0
          ? ` ${outcome.deferred} more left for the next pass (limit ${PORTRAIT_PREP_MAX}).`
          : "";
        setPortraitPrep((prev) =>
          prev
            ? {
                ...prev,
                finished: true,
                cancelled: outcome.cancelled,
                skipped: outcome.skipped,
                current: undefined,
                stage: "done",
                total: outcome.results.length,
                done: outcome.results.length,
                message: (outcome.cancelled
                  ? "Portrait generation stopped."
                  : "Portrait generation finished.") + tail,
              }
            : prev
        );
      }
    } catch (err) {
      setPortraitPrep((prev) =>
        prev
          ? {
              ...prev,
              finished: true,
              stage: "error",
              message: err instanceof Error ? err.message : String(err),
            }
          : prev
      );
    } finally {
      prepRunningRef.current = false;
      setLoadingAction(null);
    }
  }, [nid]);

  // Poll for generate next chapter / regenerate completion.
  useEffect(() => {
    if (
      (loadingAction === "generate" || loadingAction === "regenerate") &&
      oldChapterCount !== null &&
      nid
    ) {
      let attempts = 0;
      const maxAttempts = 400; // ~20 минут при интервале 3с

      const stopWithError = (message: string) => {
        autoPortraitsRef.current = false;
        setGenerationError(message);
        setPortraitPrep(null);
        setLoadingAction(null);
        setOldChapterCount(null);
        clearInterval(pollId);
        // generatingChapterModalOpen НЕ закрываем — ошибка показывается в модалке
      };

      const pollId = setInterval(async () => {
        attempts++;
        try {
          // 1) Серверный прогресс: ловим ошибку сразу, не ждём таймаута
          try {
            const prog = await apiCall<{
              step?: number;
              message?: string;
              error?: boolean;
              progress?: { step?: number; message?: string; error?: boolean };
            }>(`generation-progress?gameNid=${encodeURIComponent(nid)}`);
            const p = prog?.progress ?? prog;
            if (p && (p.error === true || p.step === -1)) {
              stopWithError(
                p.message || "Chapter generation failed on the server."
              );
              return;
            }
          } catch {
            // эндпоинт прогресса недоступен — продолжаем проверку по главам
          }

          // 2) Проверка завершения
          const res = await apiCall<{
            success: boolean;
            game?: Game;
            error?: string;
          }>(`games/${nid}`);
          if (res.success && res.game) {
            setData(res);
            if (res.game.chapters.length > oldChapterCount) {
              clearInterval(pollId);
              setOldChapterCount(null);
              // 🆕 Галка включена → не закрываем модал, а идём в стадию портретов.
              if (autoPortraitsRef.current) {
                autoPortraitsRef.current = false;
                void startPortraitPrep(res.game);
              } else {
                setLoadingAction(null);
                setGeneratingChapterModalOpen(false);
              }
              return;
            }
          }

          // 3) Таймаут
          if (attempts >= maxAttempts) {
            stopWithError(
              "Chapter generation timed out. Try again — if a generated draft was saved on the server, generation will resume from where it stopped instead of starting over."
            );
          }
        } catch (err) {
          console.error("Error polling after generate next chapter:", err);
          stopWithError(
            "An error occurred while checking chapter generation status."
          );
        }
      }, 3000);
      return () => clearInterval(pollId);
    }
  }, [loadingAction, oldChapterCount, nid, startPortraitPrep]);

  const resolveChapterBlueprint = useCallback((): string | undefined => {
    const text = chapterPrompt.trim();
    if (chapterPromptPhase === "review" && chapterPromptOriginal) {
      if (text === chapterPromptDraftText.trim()) {
        return chapterPromptOriginal;
      }
      return text || undefined;
    }
    return text || undefined;
  }, [chapterPrompt, chapterPromptPhase, chapterPromptOriginal, chapterPromptDraftText]);

  const handlePlay = useCallback(async () => {
    if (!data?.game) return;
    setLoadingAction("play");
    try {
      await apiCall("run-game", {
        method: "POST",
        body: { directory: data.game.directory },
      });
    } catch (error) {
      console.error("Error running game:", error);
    } finally {
      setLoadingAction(null);
    }
  }, [data]);

  const handleDraftChapterConcept = useCallback(async (
    feedback?: string,
    modeOverride?: "next" | "regenerate",
  ) => {
    if (!data?.game || !nid) return;
    const mode = modeOverride ?? chapterPromptDialogMode;
    const userConcept = chapterPrompt.trim();

    if (chapterPromptPhase === "input") {
      setChapterPromptUserConcept(userConcept);
    }

    setChapterPromptDraftError(null);
    setChapterPromptDrafting(true);
    try {
      const response = await apiCall<{
        success: boolean;
        draftText?: string;
        draftTextOriginal?: string;
        chapterNumber?: number;
        error?: string;
      }>("draft-chapter-idea", {
        method: "POST",
        body: {
          gameNid: data.game.nid,
          mode,
          chapterPrompt: userConcept || undefined,
          nonlinear: chapterNonlinear,
          targetLanguage:
            selectedLanguage !== "en" ? selectedLanguage : undefined,
          feedback: feedback?.trim() || undefined,
        },
      });
      if (response.success && response.draftText) {
        const display = response.draftText;
        setChapterPromptOriginal(response.draftTextOriginal || response.draftText);
        setChapterPromptDraftText(display);
        setChapterPrompt(display);
        setChapterPromptDraftNonlinear(chapterNonlinear);
        setChapterPromptPhase("review");
      } else {
        setChapterPromptDraftError(
          response.error || "Failed to draft chapter concept"
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setChapterPromptDraftError(msg);
    } finally {
      setChapterPromptDrafting(false);
    }
  }, [data, nid, chapterPrompt, chapterPromptDialogMode, chapterPromptPhase, selectedLanguage, chapterNonlinear]);

  const handleConfirmNextChapter = useCallback(async () => {
    setConfirmNextChapterOpen(false);
    if (!data?.game || !nid) return;

    if (chapterPromptPhase !== "review") {
      setChapterPromptDialogMode("next");
      setChapterPromptDialogOpen(true);
      await handleDraftChapterConcept(undefined, "next");
      return;
    }

    setChapterPromptDialogOpen(false);
    setGenerationError(null);
    setPortraitPrep(null);
    autoPortraitsRef.current = chapterAutoPortraits;
    setOldChapterCount(data.game.chapters.length);
    setGeneratingChapterModalOpen(true);
    setLoadingAction("generate");
    try {
      const response = await apiCall<{
        success: boolean;
        error?: string;
        message?: string;
      }>("generate-next-chapter", {
        method: "POST",
        body: {
          directory: data.game.directory,
          gameNid: data.game.nid,
          targetLanguage:
            selectedLanguage !== "en" ? selectedLanguage : undefined,
          chapterPrompt: resolveChapterBlueprint(),
          nonlinear: chapterNonlinear,
        },
      });
      if (!response.success) {
        autoPortraitsRef.current = false;
        setGenerationError(response.error || "Failed to generate next chapter");
        setLoadingAction(null);
        return;
      }
    } catch (err) {
      autoPortraitsRef.current = false;
      setGenerationError(err instanceof Error ? err.message : String(err));
      setLoadingAction(null);
    }
  }, [data, nid, selectedLanguage, resolveChapterBlueprint, chapterPromptPhase, handleDraftChapterConcept, chapterNonlinear, chapterAutoPortraits]);

  const handleConfirmRegenerate = useCallback(async () => {
    setConfirmRegenerateOpen(false);
    if (!data?.game || !nid) return;

    if (chapterPromptPhase !== "review") {
      setChapterPromptDialogMode("regenerate");
      setChapterPromptDialogOpen(true);
      await handleDraftChapterConcept(undefined, "regenerate");
      return;
    }

    setChapterPromptDialogOpen(false);
    setGenerationError(null);
    setPortraitPrep(null);
    autoPortraitsRef.current = chapterAutoPortraits;
    setOldChapterCount(data.game.chapters.length - 1);
    setGeneratingChapterModalOpen(true);
    setLoadingAction("regenerate");
    try {
      await apiCall("regenerate-current-chapter", {
        method: "POST",
        body: {
          directory: data.game.directory,
          gameNid: data.game.nid,
          targetLanguage:
            selectedLanguage !== "en" ? selectedLanguage : undefined,
          chapterPrompt: resolveChapterBlueprint(),
          nonlinear: chapterNonlinear,
        },
      });
    } catch (err) {
      autoPortraitsRef.current = false;
      setGenerationError(err instanceof Error ? err.message : String(err));
      setLoadingAction(null);
    }
  }, [data, nid, selectedLanguage, resolveChapterBlueprint, chapterPromptPhase, handleDraftChapterConcept, chapterNonlinear, chapterAutoPortraits]);

  const handleRetryGeneration = useCallback(async () => {
    if (!data?.game || !nid) return;
    setGenerationError(null);
    setPortraitPrep(null);
    autoPortraitsRef.current = chapterAutoPortraits;
    setOldChapterCount(data.game.chapters.length);
    setGeneratingChapterModalOpen(true);
    setLoadingAction("generate");
    try {
      const response = await apiCall<{
        success: boolean;
        error?: string;
        message?: string;
      }>("generate-next-chapter", {
        method: "POST",
        body: {
          directory: data.game.directory,
          gameNid: data.game.nid,
          targetLanguage:
            selectedLanguage !== "en" ? selectedLanguage : undefined,
          chapterPrompt: resolveChapterBlueprint(),
          nonlinear: chapterNonlinear,
        },
      });
      if (!response.success) {
        autoPortraitsRef.current = false;
        setGenerationError(response.error || "Failed to restart chapter generation");
        setLoadingAction(null);
      }
    } catch (err) {
      autoPortraitsRef.current = false;
      setGenerationError(err instanceof Error ? err.message : String(err));
      setLoadingAction(null);
    }
  }, [data, nid, selectedLanguage, resolveChapterBlueprint, chapterNonlinear, chapterAutoPortraits]);

  const handleGenerateNextChapter = useCallback(() => {
    if (!data?.game) return;
    setConfirmNextChapterOpen(true);
  }, [data]);

  const handleTestGeneration = useCallback(async () => {
    if (!data?.game || !nid) return;
    setGenerationError(null);
    setPortraitPrep(null);
    autoPortraitsRef.current = false;
    setOldChapterCount(data.game.chapters.length);
    setGeneratingChapterModalOpen(true);
    setLoadingAction("test");
    try {
      const response = await apiCall<{
        success: boolean;
        error?: string;
        message?: string;
      }>("test-chapter-generation", {
        method: "POST",
        body: { gameNid: data.game.nid },
      });
      if (!response.success) {
        setGenerationError(response.error || "Failed to start test generation");
        setLoadingAction(null);
      }
    } catch (err) {
      console.error("Error starting test generation:", err);
      setGenerationError(err instanceof Error ? err.message : String(err));
      setLoadingAction(null);
    }
  }, [data, nid]);

  const handleConfirmDelete = useCallback(async () => {
    if (!data?.game) return;
    setDialogOpen(false);
    setLoadingAction("delete");
    try {
      await apiCall("delete-game", {
        method: "POST",
        body: { nid: data.game.nid, directory: data.game.directory },
      });
      navigate("/", { replace: true });
    } catch (error) {
      console.error("Error deleting game:", error);
    } finally {
      setLoadingAction(null);
    }
  }, [data, navigate]);

  const handleReturnHome = useCallback(async () => {
    if (!nid) return;
    setDeletingFailedGame(true);
    try {
      // intentional: no delete call
    } catch (error) {
      console.error("Error handling failed game:", error);
    } finally {
      setDeletingFailedGame(false);
      navigate("/", { replace: true });
    }
  }, [nid, navigate]);

  const handleOpenInEditor = useCallback(async () => {
    if (!data?.game) return;
    setLoadingAction("editor");
    try {
      await apiCall("run-editor", {
        method: "POST",
        body: { projectName: data.game.directory },
      });
      setFixGameBugsModalOpen(false);
    } catch (error) {
      console.error("Error opening game in editor:", error);
    } finally {
      setLoadingAction(null);
    }
  }, [data]);

  const handleFixGameBugs = useCallback(() => {
    setFixGameBugsModalOpen(true);
  }, []);

  const handleCloseGenerationError = useCallback(() => {
    autoPortraitsRef.current = false;
    setGenerationError(null);
    setPortraitPrep(null);
    setGeneratingChapterModalOpen(false);
  }, []);

  // 🆕 Останов после текущего портрета: уже начатая генерация доедет до assign.
  const handleSkipPortraitPrep = useCallback(() => {
    if (!prepRunningRef.current) return;
    prepCancelRef.current = true;
    setPortraitPrep((prev) =>
      prev ? { ...prev, message: "Stopping after the current portrait…" } : prev
    );
  }, []);

  const handleClosePortraitPrep = useCallback(() => {
    prepCancelRef.current = true;
    setPortraitPrep(null);
    setGeneratingChapterModalOpen(false);
    setPortraitsVersion((v) => v + 1);
  }, []);

  const handleAutoRepair = useCallback(async () => {
    if (!data?.game) return;
    setLoadingAction("repair");
    try {
      const result = await apiCall<{
        success: boolean;
        message: string;
        fixedItems?: string[];
        errors?: string[];
      }>("repair-game", {
        method: "POST",
        body: { projectName: data.game.directory },
      });
      const fixedItems = result.fixedItems || [];
      const issues = result.errors || [];
      const parts: string[] = [
        result.message || (result.success ? "Repair finished." : "Repair failed."),
      ];
      if (fixedItems.length > 0) {
        parts.push("Fixed:\n" + fixedItems.join("\n"));
      }
      if (issues.length > 0) {
        parts.push("Warnings / errors:\n" + issues.join("\n"));
      }
      alert(parts.join("\n"));
      if (result.success) {
        setFixGameBugsModalOpen(false);
      }
    } catch (error) {
      console.error("Error during auto-repair:", error);
      const details = error instanceof Error ? error.message : String(error);
      const isNetworkError = error instanceof TypeError;
      alert(
        (isNetworkError
          ? "Could not reach the server. Make sure it is running on http://localhost:8000."
          : "Auto-repair request failed.") +
        "\n" +
        details
      );
    } finally {
      setLoadingAction(null);
    }
  }, [data]);

  const handleTranslateLocale = useCallback(
    async (targetLocale: string) => {
      if (!data?.game) return;
      setLoadingAction("translate");
      try {
        const result = await apiCall<{
          success: boolean;
          message: string;
          translatedCount: number;
          poFilePath: string | null;
          moFilePath: string | null;
          eventsTranslated: number;
          charactersTranslated?: number;
        }>("translate-locale", {
          method: "POST",
          body: {
            targetLocale,
            directory: data.game.directory,
            gameNid: data.game.nid,
          },
        });
        if (result.success) {
          if (nid) {
            try {
              const fresh = await apiCall<{
                success: boolean;
                game?: Game;
                error?: string;
              }>(`games/${nid}`);
              if (fresh.success && fresh.game) {
                setData(fresh);
              }
            } catch {
              // не фатально — перевод уже сохранён на сервере
            }
          }
          alert(
            `Translation completed successfully!
${result.message}
Total translated: ${result.translatedCount} strings
- UI strings: ${result.translatedCount - (result.eventsTranslated || 0)}
- Event strings: ${result.eventsTranslated || 0}
- Character profiles: ${result.charactersTranslated || 0}
Restart the game to see changes.`
          );
        } else {
          alert(`Translation failed:
${result.message}`);
        }
      } catch (error) {
        console.error("Error during translation:", error);
        const details = error instanceof Error ? error.message : String(error);
        alert(`Translation request failed:
${details}`);
      } finally {
        setLoadingAction(null);
      }
    },
    [data, nid]
  );

  const handleResumeCreation = useCallback(async () => {
    if (!data?.game || !nid) return;
    setCreationError(null);
    try {
      const response = await apiCall<{
        success: boolean;
        gameNid?: string;
        error?: string;
        message?: string;
      }>("resume-game", {
        method: "POST",
        body: { gameNid: nid },
      });
      if (!response.success) {
        setCreationError(response.error || "Failed to resume game creation");
        return;
      }
      setNewGameModalOpen(true);
    } catch (err) {
      setCreationError(err instanceof Error ? err.message : String(err));
    }
  }, [data, nid]);

  const handleOpenChapterPromptDialog = useCallback(
    (mode: "next" | "regenerate") => {
      setChapterPromptDialogMode(mode);
      setChapterPrompt("");
      setChapterPromptUserConcept("");
      setChapterPromptOriginal("");
      setChapterPromptDraftText("");
      setChapterPromptPhase("input");
      setChapterPromptDraftError(null);
      setChapterPromptDrafting(false);
      setChapterPromptReDraftFeedback("");
      setChapterNonlinear(false);
      setChapterPromptDraftNonlinear(false);
      setChapterPromptDialogOpen(true);
    },
    []
  );

  const handleBackToConceptInput = useCallback(() => {
    setChapterPromptPhase("input");
    setChapterPrompt(chapterPromptUserConcept);
    setChapterPromptOriginal("");
    setChapterPromptDraftText("");
    setChapterPromptDraftError(null);
    setChapterPromptReDraftFeedback("");
  }, [chapterPromptUserConcept]);

  const disabled = loadingAction !== null || deletingFailedGame;

  const state: GameDetailState = {
    data,
    loading,
    creationError,
    loadingAction,
    newGameModalOpen,
    dialogOpen,
    confirmNextChapterOpen,
    confirmRegenerateOpen,
    generatingChapterModalOpen,
    generationError,
    oldChapterCount,
    deletingFailedGame,
    fixGameBugsModalOpen,
    selectedLanguage,
    chapterPrompt,
    chapterPromptUserConcept,
    chapterPromptOriginal,
    chapterPromptDraftText,
    chapterPromptPhase,
    chapterPromptDialogOpen,
    chapterPromptDialogMode,
    chapterPromptDrafting,
    chapterPromptDraftError,
    chapterNonlinear,
    chapterPromptDraftNonlinear,
    chapterPromptReDraftFeedback,
    chapterAutoPortraits,
    chapterPortraitThreshold,
    portraitPrep,
    portraitsVersion,
  };

  const actions: GameDetailActions = {
    setData,
    setLoading,
    setCreationError,
    setLoadingAction,
    setNewGameModalOpen,
    setDialogOpen,
    setConfirmNextChapterOpen,
    setConfirmRegenerateOpen,
    setGeneratingChapterModalOpen,
    setGenerationError,
    setOldChapterCount,
    setDeletingFailedGame,
    setFixGameBugsModalOpen,
    setSelectedLanguage,
    setChapterPrompt,
    setChapterPromptUserConcept,
    setChapterPromptOriginal,
    setChapterPromptDraftText,
    setChapterPromptPhase,
    setChapterPromptDialogOpen,
    setChapterPromptDialogMode,
    setChapterPromptDrafting,
    setChapterPromptDraftError,
    setChapterNonlinear,
    setChapterPromptDraftNonlinear,
    setChapterPromptReDraftFeedback,
    setChapterAutoPortraits,
    setChapterPortraitThreshold,
    handlePlay,
    handleConfirmNextChapter,
    handleConfirmRegenerate,
    handleGenerateNextChapter,
    handleTestGeneration,
    handleConfirmDelete,
    handleReturnHome,
    handleOpenInEditor,
    handleFixGameBugs,
    handleCloseGenerationError,
    handleAutoRepair,
    handleTranslateLocale,
    handleResumeCreation,
    handleRetryGeneration,
    handleOpenChapterPromptDialog,
    handleDraftChapterConcept,
    handleBackToConceptInput,
    handleSkipPortraitPrep,
    handleClosePortraitPrep,
  };

  const derived: GameDetailDerived = {
    disabled,
    isNew,
  };

  return { state, actions, derived, nid };
}