import { Game } from "@/types/game";
import type { PortraitPipelineResult, PortraitStage } from "@/lib/portrait-auto-pipeline";

/**
 * 🆕 null — штатное значение: «ничего не выполняется».
 * Состояние всегда объявлялось как useState<LoadingAction>(null), а сеттеры
 * вызывались с null в 16 местах — union обязан это включать, иначе tsc падает
 * на самой декларации и на каждом setLoadingAction(null).
 */
export type LoadingAction =
  | "play"
  | "generate"
  | "regenerate"
  | "delete"
  | "editor"
  | "repair"
  | "translate"
  | "test"
  // 🆕 Финальная стадия создания главы: авто-генерация портретов в браузере.
  | "portraits"
  | null;

export type ChapterPromptPhase = "input" | "review";

/** 🆕 Состояние прохода авто-генерации портретов главы. */
export interface PortraitPrepState {
  threshold: number;
  prologue: boolean;
  total: number;
  done: number;
  current?: string;
  stage: PortraitStage;
  message: string;
  results: PortraitPipelineResult[];
  finished: boolean;
  cancelled: boolean;
  skipped: number;
}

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
  chapterPromptDraftNonlinear: boolean;
  // Фидбек для re-draft (в фазе review)
  chapterPromptReDraftFeedback: string;

  // 🆕 Галка «Generate portraits» перед созданием главы + порог процента.
  chapterAutoPortraits: boolean;
  chapterPortraitThreshold: number;
  portraitPrep: PortraitPrepState | null;
  // Bump после прохода → ростер перечитывается (portrait_nid + проценты).
  portraitsVersion: number;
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
  // 🆕
  setChapterAutoPortraits: React.Dispatch<React.SetStateAction<boolean>>;
  setChapterPortraitThreshold: React.Dispatch<React.SetStateAction<number>>;

  handlePlay: () => Promise<void>;
  handleConfirmNextChapter: () => Promise<void>;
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
  handleRetryGeneration: () => Promise<void>;
  handleOpenChapterPromptDialog: (mode: "next" | "regenerate") => void;
  handleDraftChapterConcept: (
    feedback?: string,
    modeOverride?: "next" | "regenerate",
  ) => Promise<void>;
  handleBackToConceptInput: () => void;
  // 🆕 Остановить проход после текущего портрета / закрыть сводку.
  handleSkipPortraitPrep: () => void;
  handleClosePortraitPrep: () => void;
}

export interface GameDetailDerived {
  disabled: boolean;
  isNew: boolean;
}