import { Button } from "@/components/ui/button";
import {
  Loader2,
  Wand2,
  Languages,
  Play,
  Trash2,
  Edit3,
  RotateCcw,
  Bug,
  AlertCircle,
} from "lucide-react";
import type {
  GameDetailState,
  GameDetailActions as GameDetailActionsType,
} from "../types";

const AVAILABLE_LOCALES = [
  { code: "ru", name: "Русский" },
  { code: "en", name: "English" },
  { code: "de", name: "Deutsch" },
  { code: "fr", name: "Français" },
  { code: "es", name: "Español" },
  { code: "it", name: "Italiano" },
  { code: "pt", name: "Português" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
  { code: "zh", name: "中文" },
];

export default function GameDetailActions({
  state,
  actions,
  disabled,
}: {
  state: GameDetailState;
  actions: GameDetailActionsType;
  disabled: boolean;
}) {
  const { data, selectedLanguage, loadingAction } = state;
  const {
    setSelectedLanguage,
    handlePlay,
    handleGenerateNextChapter,
    handleFixGameBugs,
    handleOpenInEditor,
    handleTranslateLocale,
    setConfirmRegenerateOpen,
    setDialogOpen,
    handleResumeCreation, // 🚨 NEW - using new handler instead of setNewGameModalOpen
  } = actions;

  const game = data?.game;
  const chaptersCount = game?.chapters.length ?? 0;

  // Определяем, является ли игра incomplete
  const isIncomplete = !game?.chapters || game.chapters.length === 0;

  // Флаги для отображения спиннеров на конкретных кнопках
  const isPlaying = loadingAction === "play";
  const isGenerating =
    loadingAction === "generate" || loadingAction === "test";
  const isRegenerating = loadingAction === "regenerate";
  const isDeleting = loadingAction === "delete";
  const isEditing = loadingAction === "editor";
  const isTranslating = loadingAction === "translate";

  const hasChapters = chaptersCount > 0;

  return (
    <div className="space-y-6 p-4 bg-card rounded-lg border shadow-sm">
      {/* Incomplete Game Warning */}
      {isIncomplete && game && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-md">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-amber-500">
                This game is incomplete
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Creation was interrupted. You can resume it or delete the game.
              </p>
              <Button
                onClick={handleResumeCreation}
                variant="outline"
                size="sm"
                className="mt-3 w-full"
                disabled={disabled}
              >
                <Play className="mr-2 h-4 w-4" />
                Resume Creation
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 1. Основные действия с игрой */}
      <div className="space-y-3">
        <h3 className="text-lg font-semibold border-b pb-2 flex items-center gap-2">
          <Play className="h-4 w-4" /> Game Controls
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={handlePlay}
            disabled={disabled || !game || isIncomplete}
            variant="default"
            size="lg"
          >
            {isPlaying ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Play className="mr-2 h-4 h-4" />
            )}
            Play Game
          </Button>

          <Button
            onClick={handleGenerateNextChapter}
            disabled={disabled || !game || isIncomplete}
            variant="secondary"
          >
            {isGenerating ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="mr-2 h-4 w-4" />
            )}
            Generate Next Chapter
          </Button>

          {hasChapters && (
            <Button
              onClick={() => setConfirmRegenerateOpen(true)}
              disabled={disabled || !game}
              variant="outline"
            >
              {isRegenerating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="mr-2 h-4 w-4" />
              )}
              Regenerate Last
            </Button>
          )}
        </div>
        {isIncomplete && (
          <p className="text-xs text-muted-foreground italic">
            Play and generation are disabled until the game is completed.
          </p>
        )}
      </div>

      {/* 2. Локализация и Инструменты */}
      <div className="space-y-3">
        <h3 className="text-lg font-semibold border-b pb-2 flex items-center gap-2">
          <Wand2 className="h-4 w-4" /> Tools & Localization
        </h3>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 mb-3">
          <label
            htmlFor="language-select"
            className="text-sm font-medium whitespace-nowrap"
          >
            Translate UI to:
          </label>
          <select
            id="language-select"
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value)}
            disabled={disabled}
            className="px-3 py-1.5 border rounded-md text-sm flex-1 max-w-[200px]"
          >
            {AVAILABLE_LOCALES.map((locale) => (
              <option key={locale.code} value={locale.code}>
                {locale.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => handleTranslateLocale(selectedLanguage)}
            disabled={
              disabled || !game || selectedLanguage === "en" || isIncomplete
            }
            variant="outline"
          >
            {isTranslating ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Languages className="mr-2 h-4 w-4" />
            )}
            Translate UI Strings
          </Button>

          <Button
            onClick={handleFixGameBugs}
            disabled={disabled || !game}
            variant="outline"
          >
            <Bug className="mr-2 h-4 w-4" />
            Fix Game Bugs (AI)
          </Button>

          <Button
            onClick={handleOpenInEditor}
            disabled={disabled || !game}
            variant="outline"
          >
            {isEditing ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Edit3 className="mr-2 h-4 w-4" />
            )}
            Open in Editor
          </Button>
        </div>
      </div>

      {/* 3. Опасная зона */}
      <div className="space-y-3">
        <h3 className="text-lg font-semibold border-b pb-2 text-destructive">
          Danger Zone
        </h3>
        <Button
          onClick={() => setDialogOpen(true)}
          disabled={disabled || !game}
          variant="destructive"
        >
          {isDeleting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Trash2 className="mr-2 h-4 w-4" />
          )}
          Delete Game
        </Button>
      </div>

      {/* Статус */}
      <div className="text-xs text-muted-foreground pt-4 border-t grid grid-cols-2 gap-2">
        <div>
          Total chapters: <strong>{chaptersCount}</strong>
        </div>
        <div className="text-right truncate">
          Dir: <code className="text-[10px]">{game?.directory || "N/A"}</code>
        </div>
      </div>
    </div>
  );
}