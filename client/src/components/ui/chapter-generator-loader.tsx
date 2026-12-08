"use client";
import { MultiStepLoader, LoadingState } from "@/components/ui/multi-step-loader";

// Shared generation phase steps (used by chapter generation only)
const generationPhaseSteps: LoadingState[] = [
  { text: "Drafting chapter storyline" },
  { text: "Crafting new character profiles" },
  { text: "Assigning portraits to characters" },
  { text: "Choosing battle theme music" },
  { text: "Writing chapter intro scene dialogue" },
  { text: "Writing chapter outro scene dialogue" },
  { text: "Choosing scene backdrops" },
  { text: "Building the map layout" },
  { text: "Positioning units on the battlefield" },
  { text: "Configuring map interactables" },
  { text: "Writing recruitment conversation scenes" },
  { text: "Generating boss battle sequences" },
  { text: "Finalizing and reviewing the chapter" }
];

const chapterGenerationSteps: LoadingState[] = [
  { text: "Initializing game engine" },
  { text: "Loading game data" },
  { text: "Analyzing previous chapter" },
  { text: "Processing player choices" }
];

// ✅ Must match GAME_CREATION_STEPS in server/routes/create-game.ts (8 steps, indices 0-7)
const gameCreationSteps: LoadingState[] = [
  { text: "Initializing project environment" },      // 0: INITIALIZE_PROJECT
  { text: "Creating unique game world" },             // 1: CREATE_WORLD
  { text: "Selecting main theme music" },             // 2: SELECT_MUSIC
  { text: "Designing world map layout" },             // 3: DESIGN_WORLD_MAP
  { text: "Drafting the overarching storyline" },     // 4: GENERATE_STORYLINE
  { text: "Setting up initial conditions" },          // 5: SETUP_CONDITIONS
  { text: "Creating title image" },                   // 6: CREATE_TITLE_IMAGE
  { text: "Finalizing game setup" }                   // 7: FINALIZE
];

export const GENERATION_PHASES = {
  INITIALIZING: 0,
  GENERATION: 4,
};

export const GAME_CREATION_STEPS = {
  INITIALIZE_PROJECT: 0,
  CREATE_WORLD: 1,
  SELECT_MUSIC: 2,
  DESIGN_WORLD_MAP: 3,
  GENERATE_STORYLINE: 4,
  SETUP_CONDITIONS: 5,
  CREATE_TITLE_IMAGE: 6,
  FINALIZE: 7,
};

export type ChapterGenerationProgress = {
  isGenerating: boolean;
  currentStep: number;
  message?: string;
  error?: string;
};

interface ChapterGeneratorLoaderProps {
  progress: ChapterGenerationProgress;
  title?: string;
  description?: string;
  mode?: 'chapter' | 'game';
}

export function ChapterGeneratorLoader({
  progress,
  title = "Generating Next Chapter",
  description = "The AI is creating your next chapter. This typically takes around 5 minutes.",
  mode = 'chapter'
}: ChapterGeneratorLoaderProps) {
  const steps = mode === 'game'
    ? gameCreationSteps
    : [...chapterGenerationSteps, ...generationPhaseSteps];

  // Сервер шлёт ИНДЕКС этапа (0–16 для chapter, 0–7 для game).
  // Клампим в допустимый диапазон, чтобы value никогда не выходил за список.
  const adjustedCurrentStep = Math.max(
    0,
    Math.min(Math.floor(progress.currentStep), steps.length - 1)
  );

  return (
    <MultiStepLoader
      loadingStates={steps}
      loading={progress.isGenerating}
      duration={3000}
      loop={false}
      value={adjustedCurrentStep}
      title={title}
      description={description}
    />
  );
}