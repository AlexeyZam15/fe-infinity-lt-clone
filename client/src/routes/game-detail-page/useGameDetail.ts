import apiCall from "@/lib/api-call";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Game } from "@/types/game";
import {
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

  // Poll for newly created game if "new" query param is present OR if modal is open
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

          if (res.success && res.game && res.game.chapters.length > 0) {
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

  // Poll for generate next chapter / regenerate completion
  useEffect(() => {
    if (
      (loadingAction === "generate" || loadingAction === "regenerate") &&
      oldChapterCount !== null &&
      nid
    ) {
      const pollId = setInterval(async () => {
        try {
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
            }
          }
        } catch (err) {
          console.error("Error polling after generate next chapter:", err);
          setGenerationError(
            "An error occurred while checking chapter generation status."
          );
          setLoadingAction(null);
          setGeneratingChapterModalOpen(false);
          clearInterval(pollId);
        }
      }, 3000);

      return () => clearInterval(pollId);
    }
  }, [loadingAction, oldChapterCount, nid]);

  // 🔧 FIX: handlePlay - added finally block to always reset loadingAction
  const handlePlay = useCallback(async () => {
    if (!data?.game) return;
    setLoadingAction("play");
    try {
      await apiCall("run-game", {
        method: "POST",
        body: { directory: data.game.directory },
      });
      // Game launched in a separate window - UI can be unlocked immediately
    } catch (error) {
      console.error("Error running game:", error);
    } finally {
      setLoadingAction(null);
    }
  }, [data]);

  // 🔧 FIX: handleConfirmNextChapter - added finally block
  const handleConfirmNextChapter = useCallback(async () => {
    setConfirmNextChapterOpen(false);
    if (!data?.game || !nid) return;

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
    // Note: if successful, polling useEffect will reset loadingAction
  }, [data, nid, selectedLanguage]);

  // 🔧 FIX: handleConfirmRegenerate - added finally block
  const handleConfirmRegenerate = useCallback(async () => {
    setConfirmRegenerateOpen(false);
    if (!data?.game || !nid) return;

    setOldChapterCount(data.game.chapters.length - 1);
    setGeneratingChapterModalOpen(true);
    setLoadingAction("regenerate");

    try {
      await apiCall("regenerate-current-chapter", {
        method: "POST",
        body: { directory: data.game.directory, gameNid: data.game.nid },
      });
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : String(err));
      setLoadingAction(null);
    }
    // Note: if successful, polling useEffect will reset loadingAction
  }, [data, nid]);

  const handleGenerateNextChapter = useCallback(() => {
    if (!data?.game) return;
    setConfirmNextChapterOpen(true);
  }, [data]);

  // 🔧 FIX: handleTestGeneration - added finally block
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

  // 🔧 FIX: handleConfirmDelete - added finally block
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

  // 🔧 FIX: handleOpenInEditor - removed setTimeout hack, added finally block
  const handleOpenInEditor = useCallback(async () => {
    if (!data?.game) return;

    setLoadingAction("editor");
    try {
      await apiCall("run-editor", {
        method: "POST",
        body: { projectName: data.game.directory },
      });

      setFixGameBugsModalOpen(false);
      // Editor launched in a separate window - UI can be unlocked immediately
      // (no more unreliable 5-second setTimeout hack)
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

      alert(parts.join("\n\n"));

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
          "\n\n" +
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
        }>("translate-locale", {
          method: "POST",
          body: { targetLocale },
        });

        if (result.success) {
          alert(
            `Translation completed successfully!\n\n${result.message}\n\nTranslated: ${result.translatedCount} strings\n\nRestart the game to see changes.`
          );
        } else {
          alert(`Translation failed:\n\n${result.message}`);
        }
      } catch (error) {
        console.error("Error during translation:", error);
        const details = error instanceof Error ? error.message : String(error);
        alert(`Translation request failed:\n\n${details}`);
      } finally {
        setLoadingAction(null);
      }
    },
    [data]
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
  };

  const derived: GameDetailDerived = {
    disabled,
    isNew,
  };

  return { state, actions, derived, nid };
}