import apiCall from "@/lib/api-call";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Game } from "@/types/game";
import {
  ChapterPromptPhase,
  GameDetailActions,
  GameDetailDerived,
  GameDetailState,
  LoadingAction,
} from "./types";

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
  // Флаг уходит на сервер в draft / generate / regenerate запросах.
  const [chapterNonlinear, setChapterNonlinear] = useState(false);
  // Снимок линейности на момент последнего драфта — для подсказки в review
  const [chapterPromptDraftNonlinear, setChapterPromptDraftNonlinear] =
    useState(false);
  // Фидбек для re-draft
  const [chapterPromptReDraftFeedback, setChapterPromptReDraftFeedback] = useState("");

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

          // Вариант B: игра готова когда worldSummary + initialGameIdea заполнены
          // (даже если chapters.length === 0 — первую главу генерируем отдельно)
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

  // Poll for generate next chapter / regenerate completion.
  // Дополнительно поллим /generation-progress: серверная ошибка сразу
  // показывается (модалка остаётся открытой с текстом ошибки), есть таймаут.
  useEffect(() => {
    if (
      (loadingAction === "generate" || loadingAction === "regenerate") &&
      oldChapterCount !== null &&
      nid
    ) {
      let attempts = 0;
      const maxAttempts = 400; // ~20 минут при интервале 3с

      const stopWithError = (message: string) => {
        setGenerationError(message);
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
              setLoadingAction(null);
              setOldChapterCount(null);
              setGeneratingChapterModalOpen(false);
              clearInterval(pollId);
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
  }, [loadingAction, oldChapterCount, nid]);

  /**
   * Какой blueprint уходит в полную генерацию:
   * - review и перевод не тронут → английский оригинал (канон);
   * - review и текст отредактирован → отредактированный текст (любой язык);
   * - input → наш собственный концепт (или undefined, если пусто).
   *   На практике из input генерация не запускается — сначала обязательный драфт.
   */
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

  // Обязательный структурный AI-черновик концепта главы.
  // Вызывается: кнопкой Generate из фазы input (с нашим опциональным концептом),
  // кнопкой Re-draft из review (с фидбеком), а также guard'ами confirm-хендлеров,
  // если полная генерация запрошена без готового драфта.
  // Английский оригинал хранится отдельно как канонический blueprint.
  const handleDraftChapterConcept = useCallback(async (
    feedback?: string,
    modeOverride?: "next" | "regenerate",
  ) => {
    if (!data?.game || !nid) return;
    const mode = modeOverride ?? chapterPromptDialogMode;
    const userConcept = chapterPrompt.trim();
    // Свой концепт запоминаем только на фазе input: при re-draft из review
    // chapterPrompt содержит текст драфта, и затирать им пользовательский ввод
    // нельзя — иначе "Back" вернёт драфт вместо исходного концепта.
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
    // В любом случае сначала структурный AI-драфт: полная генерация
    // разрешена только из фазы review (blueprint уже существует).
    if (chapterPromptPhase !== "review") {
      setChapterPromptDialogMode("next");
      setChapterPromptDialogOpen(true);
      await handleDraftChapterConcept(undefined, "next");
      return;
    }
    setChapterPromptDialogOpen(false);
    setGenerationError(null);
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
        setGenerationError(response.error || "Failed to generate next chapter");
        setLoadingAction(null);
        return;
      }
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : String(err));
      setLoadingAction(null);
    }
  }, [data, nid, selectedLanguage, resolveChapterBlueprint, chapterPromptPhase, handleDraftChapterConcept, chapterNonlinear]);

  const handleConfirmRegenerate = useCallback(async () => {
    setConfirmRegenerateOpen(false);
    if (!data?.game || !nid) return;
    // В любом случае сначала структурный AI-драфт (см. handleConfirmNextChapter).
    if (chapterPromptPhase !== "review") {
      setChapterPromptDialogMode("regenerate");
      setChapterPromptDialogOpen(true);
      await handleDraftChapterConcept(undefined, "regenerate");
      return;
    }
    setChapterPromptDialogOpen(false);
    setGenerationError(null);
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
      setGenerationError(err instanceof Error ? err.message : String(err));
      setLoadingAction(null);
    }
  }, [data, nid, selectedLanguage, resolveChapterBlueprint, chapterPromptPhase, handleDraftChapterConcept, chapterNonlinear]);

  /**
   * Повторный запуск после ошибки. Всегда через generate-next-chapter:
   * если это был regenerate, сервер уже удалил старую главу до падения,
   * и pending-кэш содержит именно её номер — генерация продолжится с неё.
   * Структурная идея главы в этом случае уже существует (в состоянии клиента
   * или в pending-кэше сервера), поэтому повторный драфт не нужен.
   */
  const handleRetryGeneration = useCallback(async () => {
    if (!data?.game || !nid) return;
    setGenerationError(null);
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
        setGenerationError(response.error || "Failed to restart chapter generation");
        setLoadingAction(null);
      }
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : String(err));
      setLoadingAction(null);
    }
  }, [data, nid, selectedLanguage, resolveChapterBlueprint, chapterNonlinear]);

  const handleGenerateNextChapter = useCallback(() => {
    if (!data?.game) return;
    setConfirmNextChapterOpen(true);
  }, [data]);

  const handleTestGeneration = useCallback(async () => {
    if (!data?.game || !nid) return;
    setGenerationError(null);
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
    setGenerationError(null);
    setGeneratingChapterModalOpen(false);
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
          // 🆕 Перезапрашиваем игру, чтобы карточки персонажей сразу показали
          // перевод лора (characterIdea_translated) без перезагрузки страницы.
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
            `Translation completed successfully!\n${result.message}\nTotal translated: ${result.translatedCount} strings\n- UI strings: ${result.translatedCount - (result.eventsTranslated || 0)}\n- Event strings: ${result.eventsTranslated || 0}\n- Character profiles: ${result.charactersTranslated || 0}\nRestart the game to see changes.`
          );
        } else {
          alert(`Translation failed:\n${result.message}`);
        }
      } catch (error) {
        console.error("Error during translation:", error);
        const details = error instanceof Error ? error.message : String(error);
        alert(`Translation request failed:\n${details}`);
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

  // Открыть диалог на фазе "input" — наш опциональный концепт.
  // Авто-запроса к AI при открытии нет: структурный драфт запускается
  // кнопкой Generate (обязательный шаг перед полной генерацией).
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
      // Каждая новая глава по умолчанию линейная
      setChapterNonlinear(false);
      setChapterPromptDraftNonlinear(false);
      setChapterPromptDialogOpen(true);
    },
    []
  );

  // Возврат из review к вводу своего концепта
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
  };

  const derived: GameDetailDerived = {
    disabled,
    isNew,
  };

  return { state, actions, derived, nid };
}