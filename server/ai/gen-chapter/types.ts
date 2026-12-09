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
  // Имя проекта нужно для валидации классов против classes.json проекта.
  projectNameEndingInDotLtProj?: string;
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
  chapterPrompt?: string;
  // false/undefined = линейная глава (без endOfChapterChoice),
  // true = нелинейная (с выбором в конце)
  nonlinear?: boolean;
}

export interface GenChapterResult {
  chapter: Chapter;
  usedPortraits: string[];
  musicToCopy: string[];
}