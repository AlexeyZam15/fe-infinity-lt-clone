import { Game } from "@/types/game";

export type LoadingAction =
  | "play"
  | "generate"
  | "regenerate"
  | "delete"
  | "editor"
  | "repair"
  | "translate"
  | "test";

export type ChapterPromptPhase = "input" | "review";

export interface GameDetailState {
  data: { success: boolean; game?: Game; error?: string } | null;
  loading: boolean;
  creationError: string | null;
  loadingAction: LoadingAction | null;
  newGameModalOpen: boolean;
  dialogOpen: boolean;
  confirmNextChapterOpen: boolean;
  confirmRegenerateOpen: boolean;
  generatingChapterModalOpen: boolean;
  generationError: string | null;
  oldChapterCount: number | null;
  deletingFailedGame: boolean;
  fixGameBugsModalOpen: boolean;
  selectedLanguage: string;

  // Chapter concept flow (структурный AI-драфт ОБЯЗАТЕЛЕН):
  // 1) "input"  — пользователь опционально пишет свой концепт;
  //    кнопка Generate запускает AI-драфт, а не полную генерацию
  // 2) "review" — AI-драфт (перевод для отображения) редактируется;
  //    кнопка Generate запускает полную генерацию по этому blueprint
  chapterPrompt: string;
  chapterPromptUserConcept: string;
  chapterPromptOriginal: string;
  chapterPromptDraftText: string;
  chapterPromptPhase: ChapterPromptPhase;
  chapterPromptDialogOpen: boolean;
  chapterPromptDialogMode: "next" | "regenerate";
  chapterPromptDrafting: boolean;
  chapterPromptDraftError: string | null;
  // false = линейная глава (без выбора в конце), true = нелинейная (с выбором)
  chapterNonlinear: boolean;
  // Значение chapterNonlinear на момент последнего успешного драфта.
  // Если в review текущее значение отличается — линейность переключили после
  // драфта: показываем подсказку и разрешаем Re-draft без фидбека.
  chapterPromptDraftNonlinear: boolean;
  // Фидбек для re-draft (в фазе review)
  chapterPromptReDraftFeedback: string;
}

export interface GameDetailActions {
  setData: React.Dispatch<React.SetStateAction<GameDetailState["data"]>>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setCreationError: React.Dispatch<React.SetStateAction<string | null>>;
  setLoadingAction: React.Dispatch<React.SetStateAction<LoadingAction | null>>;
  setNewGameModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setConfirmNextChapterOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setConfirmRegenerateOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setGeneratingChapterModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setGenerationError: React.Dispatch<React.SetStateAction<string | null>>;
  setOldChapterCount: React.Dispatch<React.SetStateAction<number | null>>;
  setDeletingFailedGame: React.Dispatch<React.SetStateAction<boolean>>;
  setFixGameBugsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedLanguage: React.Dispatch<React.SetStateAction<string>>;

  setChapterPrompt: React.Dispatch<React.SetStateAction<string>>;
  setChapterPromptUserConcept: React.Dispatch<React.SetStateAction<string>>;
  setChapterPromptOriginal: React.Dispatch<React.SetStateAction<string>>;
  setChapterPromptDraftText: React.Dispatch<React.SetStateAction<string>>;
  setChapterPromptPhase: React.Dispatch<React.SetStateAction<ChapterPromptPhase>>;
  setChapterPromptDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setChapterPromptDialogMode: React.Dispatch<React.SetStateAction<"next" | "regenerate">>;
  setChapterPromptDrafting: React.Dispatch<React.SetStateAction<boolean>>;
  setChapterPromptDraftError: React.Dispatch<React.SetStateAction<string | null>>;
  setChapterNonlinear: React.Dispatch<React.SetStateAction<boolean>>;
  setChapterPromptDraftNonlinear: React.Dispatch<React.SetStateAction<boolean>>;
  setChapterPromptReDraftFeedback: React.Dispatch<React.SetStateAction<string>>;

  handlePlay: () => Promise<void>;
  // Полная генерация следующей главы. Если фаза не "review" (нет структурного
  // AI-драфта) — вместо генерации открывает диалог и запускает драфт.
  handleConfirmNextChapter: () => Promise<void>;
  // То же для перегенерации последней главы
  handleConfirmRegenerate: () => Promise<void>;
  handleGenerateNextChapter: () => void;
  handleTestGeneration: () => Promise<void>;
  handleConfirmDelete: () => Promise<void>;
  handleReturnHome: () => Promise<void>;
  handleOpenInEditor: () => Promise<void>;
  handleFixGameBugs: () => void;
  handleCloseGenerationError: () => void;
  handleAutoRepair: () => Promise<void>;
  handleTranslateLocale: (targetLocale: string) => Promise<void>;
  handleResumeCreation: () => Promise<void>;

  // Повторный запуск генерации после ошибки (с тем же blueprint — сервер
  // продолжит из pending-кэша, если глава уже была сгенерирована)
  handleRetryGeneration: () => Promise<void>;

  // Открывает диалог на фазе "input" — без авто-запроса к AI при открытии;
  // обязательный драфт запускается кнопкой Generate
  handleOpenChapterPromptDialog: (mode: "next" | "regenerate") => void;
  // Структурный AI-драфт концепта (обязательный шаг перед полной генерацией).
  // feedback — фидбек для re-draft; modeOverride — режим для вызова из
  // confirm-хендлеров, когда state-режим ещё не обновился.
  handleDraftChapterConcept: (
    feedback?: string,
    modeOverride?: "next" | "regenerate",
  ) => Promise<void>;
  // Возврат из review к вводу своего концепта
  handleBackToConceptInput: () => void;
}

export interface GameDetailDerived {
  disabled: boolean;
  isNew: boolean;
}