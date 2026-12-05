import chooseTopLevelMusic from "@/ai/choose-top-level-music.ts";
import genChapter, { ChapterGenerationProgressEvent } from "@/ai/gen-chapter.ts";
import genInitialGameIdea from "@/ai/gen-initial-game-idea.ts";
import genWorldSummary from "@/ai/gen-world-summary.ts";
import initializeProject from "@/game-engine-io/initialize-project.ts";
import writeChapter from "@/game-engine-io/write-chapter/write-chapter.ts";
import writeStubChapter from "@/game-engine-io/write-chapter/write-stub-chapter.ts";
import { getCurrentLogger, setCurrentLogger } from "@/lib/current-logger.ts";
import removeExistingGame from "@/lib/remove-existing-game.ts";
import runGame from "@/run-game.ts";
import { Game } from "@/types/game.ts";
import { insertGame, getGameByNid } from "../db/games.ts";
import genAndSaveTitleImage from "../ai/gen-and-save-title-image.ts";
import saveDefaultTitleImage from "../game-engine-io/save-default-title-image.ts";
import { toFriendlyError } from "@/lib/friendly-error.ts";
import { WorldSummary } from "@/ai/types/world-summary.ts";
import { InitialGameIdea } from "@/ai/types/initial-game-idea.ts";

// Game creation steps indices (matching the UI steps)
const GAME_CREATION_STEPS = {
  INITIALIZE_PROJECT: 0,
  CREATE_WORLD: 1,
  GENERATE_CHARACTERS: 2,
  DESIGN_WORLD_MAP: 3,
  CREATE_PLAYER_ARMY: 4,
  SETUP_CONDITIONS: 5,
  GENERATE_STORYLINE: 6,
  CREATE_FIRST_CHAPTER: 7,
  SETUP_GAME_FILES: 8,
  FINALIZE: 9
};

// In-memory store for game creation errors
const gameCreationErrors = new Map<string, string>();

// In-memory store for game creation progress
const gameCreationProgress = new Map<string, ChapterGenerationProgressEvent>();

// Expose method to get creation errors for other endpoints
export function getGameCreationError(gameNid: string): string | undefined {
  return gameCreationErrors.get(gameNid);
}

// Expose method to get creation progress for other endpoints
export function getGameCreationProgress(gameNid: string): ChapterGenerationProgressEvent | undefined {
  return gameCreationProgress.get(gameNid);
}

interface ResumeData {
  worldSummary?: WorldSummary;
  initialGameIdea?: InitialGameIdea;
  topLevelMusics?: string[];
  chapterResult?: any;
}

async function _runGameCreationPipeline(
  gameNid: string,
  projectNameEndingInDotLtProj: string,
  projectName: string,
  description: string,
  tone: string,
  generateCustomImage: boolean,
  targetLanguage: string | undefined,
  resumeData: ResumeData
): Promise<void> {
  const startTime = Date.now();
  const logger = getCurrentLogger();

  try {
    // === STEP: CREATE_WORLD ===
    let worldSummary = resumeData.worldSummary;
    if (!worldSummary) {
      gameCreationProgress.set(gameNid, {
        step: GAME_CREATION_STEPS.CREATE_WORLD,
        message: "Creating game world"
      });
      logger.info(`Game creation progress: Creating game world (step ${GAME_CREATION_STEPS.CREATE_WORLD})`);

      worldSummary = await genWorldSummary({
        gameName: projectName,
        gameDescription: description,
        tone,
        targetLanguage,
      });

      // Save checkpoint: worldSummary
      const partialGame = getGameByNid(gameNid);
      if (partialGame) {
        partialGame.worldSummary = worldSummary;
        insertGame(partialGame);
        logger.info("Checkpoint saved: worldSummary");
      }
    } else {
      logger.info("Resuming: skipping CREATE_WORLD (worldSummary already exists)");
    }

    // === STEP: SELECT MUSIC ===
    gameCreationProgress.set(gameNid, {
      step: GAME_CREATION_STEPS.GENERATE_CHARACTERS,
      message: "Selecting main theme music"
    });
    logger.info(`Game creation progress: Selecting main theme music (step ${GAME_CREATION_STEPS.GENERATE_CHARACTERS})`);

    // === STEP: DESIGN WORLD MAP ===
    gameCreationProgress.set(gameNid, {
      step: GAME_CREATION_STEPS.DESIGN_WORLD_MAP,
      message: "Designing world map layout"
    });
    logger.info(`Game creation progress: Designing world map (step ${GAME_CREATION_STEPS.DESIGN_WORLD_MAP})`);

    let topLevelMusics = resumeData.topLevelMusics;
    if (!topLevelMusics) {
      topLevelMusics = await chooseTopLevelMusic({
        projectNameEndingInDotLtProj,
        gameTitle: projectName,
        gameDescription: description,
        tone,
      });

      // Save checkpoint: topLevelMusics
      const partialGame = getGameByNid(gameNid);
      if (partialGame) {
        partialGame.previousChapterMusic = topLevelMusics;
        insertGame(partialGame);
        logger.info("Checkpoint saved: topLevelMusics");
      }
    } else {
      logger.info("Resuming: skipping music selection (topLevelMusics already exists)");
    }

    // === STEP: GENERATE STORYLINE ===
    let initialGameIdea = resumeData.initialGameIdea;
    if (!initialGameIdea) {
      gameCreationProgress.set(gameNid, {
        step: GAME_CREATION_STEPS.GENERATE_STORYLINE,
        message: "Drafting initial story ideas"
      });
      logger.info(`Game creation progress: Generating storyline (step ${GAME_CREATION_STEPS.GENERATE_STORYLINE})`);

      initialGameIdea = await genInitialGameIdea({
        worldSummary,
        tone,
      });

      // Save checkpoint: initialGameIdea
      const partialGame = getGameByNid(gameNid);
      if (partialGame) {
        partialGame.initialGameIdea = initialGameIdea;
        insertGame(partialGame);
        logger.info("Checkpoint saved: initialGameIdea");
      }
    } else {
      logger.info("Resuming: skipping GENERATE_STORYLINE (initialGameIdea already exists)");
    }

    // === STEP: SETUP CONDITIONS ===
    gameCreationProgress.set(gameNid, {
      step: GAME_CREATION_STEPS.SETUP_CONDITIONS,
      message: "Setting up initial conditions"
    });
    logger.info(`Game creation progress: Setting up initial conditions (step ${GAME_CREATION_STEPS.SETUP_CONDITIONS})`);

    await new Promise(resolve => setTimeout(resolve, 1000));

    // === STEP: CREATE FIRST CHAPTER ===
    gameCreationProgress.set(gameNid, {
      step: GAME_CREATION_STEPS.CREATE_FIRST_CHAPTER,
      message: "Creating first chapter"
    });
    logger.info(`Game creation progress: Creating first chapter (step ${GAME_CREATION_STEPS.CREATE_FIRST_CHAPTER})`);

    logger.info("generateCustomImage", { generateCustomImage });

    const imagePromise = generateCustomImage
      ? genAndSaveTitleImage({
          gameTitle: projectName,
          worldSummary,
          initialGameIdea,
          projectNameEndingInDotLtProj
        })
      : saveDefaultTitleImage({
          projectNameEndingInDotLtProj
        });

    let chapterResult = resumeData.chapterResult;
    if (!chapterResult) {
      const [_, result] = await Promise.all([
        imagePromise,
        genChapter({
          worldSummary,
          initialGameIdea,
          tone,
          chapterNumber: 0,
          onProgress: (progress) => {
            const step = progress.step + GAME_CREATION_STEPS.CREATE_FIRST_CHAPTER;
            gameCreationProgress.set(gameNid, {
              step: step,
              message: progress.message || "Creating first chapter"
            });
            logger.info(`Game creation progress: ${progress.message} (step ${step})`);
          },
        })
      ]);
      chapterResult = result;

      // Save checkpoint: chapterResult (in temporary field, will be written to disk next)
      logger.info("Checkpoint: chapter generation complete, proceeding to write chapter");
    } else {
      await imagePromise; // Still wait for image if resuming
      logger.info("Resuming: skipping chapter generation (chapterResult already exists)");
    }

    const { chapter, usedPortraits, musicToCopy } = chapterResult;

    // === STEP: SETUP GAME FILES ===
    gameCreationProgress.set(gameNid, {
      step: GAME_CREATION_STEPS.SETUP_GAME_FILES,
      message: "Setting up game files"
    });
    logger.info(`Game creation progress: Setting up game files (step ${GAME_CREATION_STEPS.SETUP_GAME_FILES})`);

    await writeChapter({
      projectNameEndingInDotLtProj,
      chapter,
      music: [...topLevelMusics, ...musicToCopy],
    });

    await writeStubChapter({
      projectNameEndingInDotLtProj,
      chapterNumber: 1,
      previousTilemapNid: chapter.tilemap.nid,
    });

    // === STEP: FINALIZE ===
    gameCreationProgress.set(gameNid, {
      step: GAME_CREATION_STEPS.FINALIZE,
      message: "Finalizing game creation"
    });
    logger.info(`Game creation progress: Finalizing game creation (step ${GAME_CREATION_STEPS.FINALIZE})`);

    const updatedGame: Game = {
      nid: gameNid,
      title: projectName,
      directory: projectNameEndingInDotLtProj,
      description,
      chapters: [chapter],
      characters: chapter.newCharacters,
      tone,
      usedPortraits,
      worldSummary,
      initialGameIdea,
    };
    insertGame(updatedGame);

    const duration = Date.now() - startTime;
    logger.info("New Game Created", { newGame: updatedGame, duration });

    setTimeout(() => {
      gameCreationProgress.delete(gameNid);
      logger.info(`Game creation progress cleared for ${gameNid}`);
    }, 5000);

    runGame(projectNameEndingInDotLtProj);
  } catch (err) {
    const logger = getCurrentLogger();
    const errorMsg = err instanceof Error ? err.message : String(err);
    const friendly = toFriendlyError(err);
    logger.error("Error creating game", { error: errorMsg });

    const message = friendly
      ? `${friendly.title}: ${friendly.description}`
      : errorMsg;

    gameCreationProgress.set(gameNid, {
      step: 0,
      message,
      error: true
    });

    gameCreationErrors.set(gameNid, message);
  }
}

export async function handleCreateGame(req: Request): Promise<Response> {
  try {
    const body = (await req.json()) as {
      title?: string;
      description?: string;
      tone?: string;
      generateCustomImage?: boolean;
      targetLanguage?: string;
    };
    body.generateCustomImage = false;
    if (!body.title || !body.description || !body.tone) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Missing title, description, or tone",
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const projectName = body.title;
    const description = body.description;
    const tone = body.tone;
    const generateCustomImage = body.generateCustomImage !== false;
    const targetLanguage = typeof body.targetLanguage === "string"
      ? body.targetLanguage.trim()
      : undefined;

    await removeExistingGame(projectName);
    const { projectNameEndingInDotLtProj, gameNid } = await initializeProject(
      projectName
    );

    setCurrentLogger({
      projectName: projectNameEndingInDotLtProj,
      chapterNumber: 0,
    });
    const logger = getCurrentLogger();

    gameCreationProgress.set(gameNid, {
      step: GAME_CREATION_STEPS.INITIALIZE_PROJECT,
      message: "Initializing project"
    });
    logger.info(`Game creation progress: Initializing project (step ${GAME_CREATION_STEPS.INITIALIZE_PROJECT})`);

    const partialGame: Game = {
      nid: gameNid,
      title: projectName,
      directory: projectNameEndingInDotLtProj,
      description,
      chapters: [],
      characters: [],
      tone,
      usedPortraits: [],
    };
    insertGame(partialGame);

    const quickResponse = new Response(
      JSON.stringify({
        success: true,
        gameNid,
        message:
          "Game setup is underway. Please wait a few minutes—the game will launch automatically when ready.",
      }),
      {
        headers: { "Content-Type": "application/json" },
      }
    );

    // Run pipeline in background with no resume data (fresh start)
    (async () => {
      await _runGameCreationPipeline(
        gameNid,
        projectNameEndingInDotLtProj,
        projectName,
        description,
        tone,
        generateCustomImage,
        targetLanguage,
        {} // no resume data
      );
    })();

    return quickResponse;
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ success: false, error: msg }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

export async function handleResumeGame(req: Request): Promise<Response> {
  try {
    const body = (await req.json()) as { gameNid?: string };
    const gameNid = body.gameNid;

    if (!gameNid) {
      return new Response(
        JSON.stringify({ success: false, error: "Missing gameNid" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const existingGame = getGameByNid(gameNid);
    if (!existingGame) {
      return new Response(
        JSON.stringify({ success: false, error: "Game not found" }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    }

    // If game already has chapters, it's complete
    if (existingGame.chapters && existingGame.chapters.length > 0) {
      return new Response(
        JSON.stringify({ success: false, error: "Game is already complete" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // Clear previous errors
    gameCreationErrors.delete(gameNid);

    // Set up logger
    setCurrentLogger({
      projectName: existingGame.directory,
      chapterNumber: 0,
    });
    const logger = getCurrentLogger();
    logger.info(`Resuming game creation for ${gameNid}`, {
      hasWorldSummary: !!existingGame.worldSummary,
      hasInitialGameIdea: !!existingGame.initialGameIdea,
      hasPreviousChapterMusic: !!existingGame.previousChapterMusic,
    });

    // Set initial progress
    gameCreationProgress.set(gameNid, {
      step: GAME_CREATION_STEPS.INITIALIZE_PROJECT,
      message: "Resuming game creation"
    });

    const generateCustomImage = false;

    // Collect resume data from existing game
    const resumeData: ResumeData = {
      worldSummary: existingGame.worldSummary,
      initialGameIdea: existingGame.initialGameIdea,
      topLevelMusics: existingGame.previousChapterMusic?.length > 0 ? existingGame.previousChapterMusic : undefined,
    };

    const quickResponse = new Response(
      JSON.stringify({
        success: true,
        gameNid,
        message:
          "Resuming game creation. Please wait—the game will launch automatically when ready.",
      }),
      {
        headers: { "Content-Type": "application/json" },
      }
    );

    (async () => {
      await _runGameCreationPipeline(
        gameNid,
        existingGame.directory,
        existingGame.title,
        existingGame.description,
        existingGame.tone,
        generateCustomImage,
        undefined, // no translation on resume by default
        resumeData
      );
    })();

    return quickResponse;
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ success: false, error: msg }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}