import { Chapter } from "@/types/chapter.ts";
import { Character } from "@/types/character/character.ts";
import { DeadCharacterRecord } from "@/types/dead-character-record.ts";
import { InitialGameIdea } from "@/ai/types/initial-game-idea.ts";
import { WorldSummary } from "@/ai/types/world-summary.ts";

// Event type for progress tracking
export type ChapterGenerationProgressEvent = {
  step: number;
  message: string;
  error?: boolean;
};

// Progress callback type
export type ProgressCallback = (progress: ChapterGenerationProgressEvent) => void;

export interface GenChapterParams {
  worldSummary: WorldSummary;
  initialGameIdea: InitialGameIdea;
  tone: string;
  chapterNumber: number;
  usedPortraitsSoFar?: string[];
  existingCharacters?: Character[];
  existingChapters?: Chapter[];
  allDeadCharacters?: DeadCharacterRecord[];
  newlyDeadThisChapter?: DeadCharacterRecord[];
  choiceQuestion?: string;
  playerChoice?: string;
  onProgress?: ProgressCallback;
  previousChapterMusic?: string[][];
}

export interface GenChapterResult {
  chapter: Chapter;
  usedPortraits: string[];
  musicToCopy: string[];
}

export interface GameDetailState {
  data: any; // Simplified for brevity, keep original structure
  loading: boolean;
  creationError: string | null;
  loadingAction: string | null;
  newGameModalOpen: boolean;
  dialogOpen: boolean;
  confirmNextChapterOpen: boolean;
  confirmRegenerateOpen: boolean;
  generatingChapterModalOpen: boolean;
  generationError: string | null;
  oldChapterCount: number;
  deletingFailedGame: boolean;
  fixGameBugsModalOpen: boolean;
}

export interface GameDetailActions {
  setData: (data: any) => void;
  setLoading: (loading: boolean) => void;
  setCreationError: (error: string | null) => void;
  setLoadingAction: (action: string | null) => void;
  setNewGameModalOpen: (open: boolean) => void;
  setDialogOpen: (open: boolean) => void;
  setConfirmNextChapterOpen: (open: boolean) => void;
  setConfirmRegenerateOpen: (open: boolean) => void;
  setGeneratingChapterModalOpen: (open: boolean) => void;
  setGenerationError: (error: string | null) => void;
  setOldChapterCount: (count: number) => void;
  setDeletingFailedGame: (deleting: boolean) => void;
  setFixGameBugsModalOpen: (open: boolean) => void;
  handlePlay: () => void;
  handleConfirmNextChapter: () => void;
  handleConfirmRegenerate: () => void;
  handleGenerateNextChapter: () => void;
  handleTestGeneration: () => void;
  handleConfirmDelete: () => void;
  handleReturnHome: () => void;
  handleOpenInEditor: () => void;
  handleFixGameBugs: () => void;
  handleCloseGenerationError: () => void;
  handleAutoRepair: () => void; // NEW ACTION
}

export interface GameDetailDerived {
  disabled: boolean;
  isNew: boolean;
}