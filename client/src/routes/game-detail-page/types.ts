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

  // Chapter prompt draft flow
  chapterPrompt: string;
  chapterPromptDialogOpen: boolean;
  chapterPromptDialogMode: "next" | "regenerate";
  chapterPromptDrafting: boolean;
  chapterPromptDraftError: string | null;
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
  setChapterPromptDialogOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setChapterPromptDialogMode: React.Dispatch<React.SetStateAction<"next" | "regenerate">>;
  setChapterPromptDrafting: React.Dispatch<React.SetStateAction<boolean>>;
  setChapterPromptDraftError: React.Dispatch<React.SetStateAction<string | null>>;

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

  // Opens the two-step flow: AI drafts concept -> user edits -> generate
  handleOpenChapterPromptDialog: (mode: "next" | "regenerate") => Promise<void>;
}

export interface GameDetailDerived {
  disabled: boolean;
  isNew: boolean;
}