import chooseTopLevelMusic from "@/ai/choose-top-level-music.ts";
import genInitialGameIdea from "@/ai/gen-initial-game-idea.ts";
import genWorldSummary from "@/ai/gen-world-summary.ts";
import initializeProject from "@/game-engine-io/initialize-project.ts";
import { getCurrentLogger, setCurrentLogger } from "@/lib/current-logger.ts";
import removeExistingGame from "@/lib/remove-existing-game.ts";
import { Game } from "@/types/game.ts";
import { insertGame, getGameByNid } from "../db/games.ts";
import genAndSaveTitleImage from "../ai/gen-and-save-title-image.ts";
import saveDefaultTitleImage from "../game-engine-io/save-default-title-image.ts";
import { toFriendlyError } from "@/lib/friendly-error.ts";
import { WorldSummary } from "@/ai/types/world-summary.ts";
import { InitialGameIdea } from "@/ai/types/initial-game-idea.ts";
import { resolveUniverse, universeLabel } from "@/ai/universe-canon.ts";

const GAME_CREATION_STEPS = {
    INITIALIZE_PROJECT: 0,
    CREATE_WORLD: 1,
    SELECT_MUSIC: 2,
    DESIGN_WORLD_MAP: 3,
    GENERATE_STORYLINE: 4,
    SETUP_CONDITIONS: 5,
    CREATE_TITLE_IMAGE: 6,
    FINALIZE: 7
};

const gameCreationErrors = new Map<string, string>();
const gameCreationProgress = new Map<string, { step: number; message: string; error?: boolean }>();

export function getGameCreationError(gameNid: string): string | undefined {
    return gameCreationErrors.get(gameNid);
}
export function getGameCreationProgress(gameNid: string) {
    return gameCreationProgress.get(gameNid);
}

interface ResumeData {
    worldSummary?: WorldSummary;
    initialGameIdea?: InitialGameIdea;
    topLevelMusics?: string[];
}

async function _runGameCreationPipeline(
    gameNid: string,
    projectNameEndingInDotLtProj: string,
    projectName: string,
    originalTitle: string | undefined,
    description: string,
    narrativeOverview: string | undefined,
    tone: string,
    generateCustomImage: boolean,
    targetLanguage: string | undefined,
    resumeData: ResumeData,
    universe?: string,
): Promise<void> {
    const startTime = Date.now();
    const logger = getCurrentLogger();
    const worldDescription = narrativeOverview?.trim() || description;

    // 🆕 Канон вселенной: явный ввод → прошлый снапшот → детект по концепту.
    const canon = resolveUniverse(
        universe || resumeData.worldSummary?.universe,
        worldDescription,
        tone,
        projectName,
    );
    if (canon) {
        logger.info("Universe canon resolved for game creation", {
            gameNid, universe: universeLabel(canon), explicit: !!universe,
        });
    }

    try {
        // === STEP: CREATE_WORLD ===
        let worldSummary = resumeData.worldSummary;
        if (!worldSummary) {
            gameCreationProgress.set(gameNid, {
                step: GAME_CREATION_STEPS.CREATE_WORLD,
                message: "Creating game world"
            });
            logger.info(`Game creation progress: Creating game world`);
            worldSummary = await genWorldSummary({
                gameName: projectName,
                gameDescription: worldDescription,
                tone,
                targetLanguage,
                universe: canon?.label,
            });
            const partialGame = getGameByNid(gameNid);
            if (partialGame) {
                partialGame.worldSummary = worldSummary;
                insertGame(partialGame);
                logger.info("Checkpoint saved: worldSummary");
            }
        } else {
            // 🆕 Бэкфилл старых игр: вселенная дозаливается без LLM.
            if (!worldSummary.universe && canon) {
                worldSummary = { ...worldSummary, universe: canon.label };
                const partialGame = getGameByNid(gameNid);
                if (partialGame) {
                    partialGame.worldSummary = worldSummary;
                    insertGame(partialGame);
                    logger.info("Checkpoint saved: worldSummary.universe backfilled", {
                        universe: canon.label,
                    });
                }
            }
            logger.info("Resuming: skipping CREATE_WORLD");
        }

        // === STEP: SELECT MUSIC ===
        gameCreationProgress.set(gameNid, {
            step: GAME_CREATION_STEPS.SELECT_MUSIC,
            message: "Selecting main theme music"
        });

        // === STEP: DESIGN WORLD MAP ===
        gameCreationProgress.set(gameNid, {
            step: GAME_CREATION_STEPS.DESIGN_WORLD_MAP,
            message: "Designing world map layout"
        });
        let topLevelMusics = resumeData.topLevelMusics;
        if (!topLevelMusics) {
            topLevelMusics = await chooseTopLevelMusic({
                projectNameEndingInDotLtProj,
                gameTitle: projectName,
                gameDescription: worldDescription,
                tone,
            });
            const partialGame = getGameByNid(gameNid);
            if (partialGame) {
                partialGame.previousChapterMusic = [topLevelMusics];
                insertGame(partialGame);
                logger.info("Checkpoint saved: topLevelMusics");
            }
        } else {
            logger.info("Resuming: skipping music selection");
        }

        // === STEP: GENERATE STORYLINE ===
        let initialGameIdea = resumeData.initialGameIdea;
        if (!initialGameIdea) {
            gameCreationProgress.set(gameNid, {
                step: GAME_CREATION_STEPS.GENERATE_STORYLINE,
                message: "Drafting initial story ideas"
            });
            logger.info(`Game creation progress: Generating storyline`);
            initialGameIdea = await genInitialGameIdea({
                worldSummary,
                tone,
                narrativeOverview,
                targetLanguage,
            });
            const partialGame = getGameByNid(gameNid);
            if (partialGame) {
                partialGame.initialGameIdea = initialGameIdea;
                insertGame(partialGame);
                logger.info("Checkpoint saved: initialGameIdea");
            }
        } else {
            logger.info("Resuming: skipping GENERATE_STORYLINE");
        }

        // === STEP: SETUP CONDITIONS ===
        gameCreationProgress.set(gameNid, {
            step: GAME_CREATION_STEPS.SETUP_CONDITIONS,
            message: "Setting up initial conditions"
        });
        await new Promise(resolve => setTimeout(resolve, 1000));

        // === STEP: CREATE TITLE IMAGE ===
        gameCreationProgress.set(gameNid, {
            step: GAME_CREATION_STEPS.CREATE_TITLE_IMAGE,
            message: "Creating title image"
        });
        logger.info("generateCustomImage", { generateCustomImage });
        if (generateCustomImage) {
            await genAndSaveTitleImage({
                gameTitle: projectName,
                worldSummary,
                initialGameIdea,
                projectNameEndingInDotLtProj
            });
        } else {
            await saveDefaultTitleImage({ projectNameEndingInDotLtProj });
        }

        // === STEP: FINALIZE ===
        gameCreationProgress.set(gameNid, {
            step: GAME_CREATION_STEPS.FINALIZE,
            message: "Finalizing game creation"
        });
        logger.info(`Game creation progress: Finalizing`);

        // Сохраняем incomplete игру БЕЗ пролога.
        const updatedGame: Game = {
            nid: gameNid,
            title: projectName,
            originalTitle,
            directory: projectNameEndingInDotLtProj,
            description,
            narrativeOverview,
            chapters: [],        // ← пролог ещё не создан!
            characters: [],     // ← персонажи появятся после генерации пролога
            tone,
            usedPortraits: [],
            worldSummary,
            initialGameIdea,
            previousChapterMusic: [topLevelMusics || []],
        };
        insertGame(updatedGame);

        const duration = Date.now() - startTime;
        logger.info("Game Created (Incomplete — awaiting prologue)", {
            gameNid, duration, universe: universeLabel(canon),
        });

        // runGame НЕ запускаем — пользователь сам нажмёт "Generate Prologue".
        setTimeout(() => {
            gameCreationProgress.delete(gameNid);
            logger.info(`Game creation progress cleared for ${gameNid}`);
        }, 5000);

    } catch (err) {
        const logger = getCurrentLogger();
        const errorMsg = err instanceof Error ? err.message : String(err);
        const friendly = toFriendlyError(err);
        logger.error("Error creating game", { error: errorMsg });
        const message = friendly
            ? `${friendly.title}: ${friendly.description}`
            : errorMsg;
        gameCreationProgress.set(gameNid, { step: 0, message, error: true });
        gameCreationErrors.set(gameNid, message);
    }
}

export async function handleCreateGame(req: Request): Promise<Response> {
    try {
        const body = (await req.json()) as {
            title?: string;
            originalTitle?: string;
            description?: string;
            narrativeOverview?: string;
            tone?: string;
            generateCustomImage?: boolean;
            targetLanguage?: string;
            /** 🆕 Явное имя вселенной («Warhammer 40,000», «Fallout», …). */
            universe?: string;
        };
        body.generateCustomImage = false;

        if (!body.title || !body.description || !body.tone) {
            return new Response(
                JSON.stringify({ success: false, error: "Missing title, description, or tone" }),
                { status: 400, headers: { "Content-Type": "application/json" } }
            );
        }

        const projectName = body.title;
        const originalTitle = body.originalTitle?.trim() || undefined;
        const description = body.description;
        const narrativeOverview = body.narrativeOverview?.trim() || undefined;
        const tone = body.tone;
        const generateCustomImage = body.generateCustomImage !== false;
        const universe = body.universe?.trim() || undefined;
        const targetLanguage = typeof body.targetLanguage === "string"
            ? body.targetLanguage.trim()
            : undefined;

        await removeExistingGame(originalTitle || projectName);
        const { projectNameEndingInDotLtProj, gameNid } = await initializeProject(projectName, originalTitle);
        setCurrentLogger({ projectName: projectNameEndingInDotLtProj, chapterNumber: 0 });

        gameCreationProgress.set(gameNid, {
            step: GAME_CREATION_STEPS.INITIALIZE_PROJECT,
            message: "Initializing project"
        });

        const partialGame: Game = {
            nid: gameNid,
            title: projectName,
            originalTitle,
            directory: projectNameEndingInDotLtProj,
            description,
            narrativeOverview,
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
                message: "Game setup is underway. The world and characters will be generated, then you can create the prologue.",
            }),
            { headers: { "Content-Type": "application/json" } }
        );

        (async () => {
            await _runGameCreationPipeline(
                gameNid, projectNameEndingInDotLtProj, projectName, originalTitle, description,
                narrativeOverview, tone, generateCustomImage, targetLanguage, {}, universe
            );
        })();

        return quickResponse;
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        return new Response(JSON.stringify({ success: false, error: msg }), {
            status: 500, headers: { "Content-Type": "application/json" },
        });
    }
}

export async function handleResumeGame(req: Request): Promise<Response> {
    try {
        const body = (await req.json()) as { gameNid?: string; universe?: string };
        const gameNid = body.gameNid;
        if (!gameNid) {
            return new Response(JSON.stringify({ success: false, error: "Missing gameNid" }),
                { status: 400, headers: { "Content-Type": "application/json" } });
        }

        const existingGame = getGameByNid(gameNid);
        if (!existingGame) {
            return new Response(JSON.stringify({ success: false, error: "Game not found" }),
                { status: 404, headers: { "Content-Type": "application/json" } });
        }

        if (existingGame.chapters && existingGame.chapters.length > 0) {
            return new Response(JSON.stringify({ success: false, error: "Game is already complete" }),
                { status: 400, headers: { "Content-Type": "application/json" } });
        }

        gameCreationErrors.delete(gameNid);
        setCurrentLogger({ projectName: existingGame.directory, chapterNumber: 0 });

        gameCreationProgress.set(gameNid, {
            step: GAME_CREATION_STEPS.INITIALIZE_PROJECT,
            message: "Resuming game creation"
        });

        const resumeData: ResumeData = {
            worldSummary: existingGame.worldSummary,
            initialGameIdea: existingGame.initialGameIdea,
            topLevelMusics: existingGame.previousChapterMusic?.length
                ? existingGame.previousChapterMusic.flat()
                : undefined,
        };

        const quickResponse = new Response(
            JSON.stringify({
                success: true,
                gameNid,
                message: "Resuming game creation. Please wait.",
            }),
            { headers: { "Content-Type": "application/json" } }
        );

        (async () => {
            await _runGameCreationPipeline(
                gameNid, existingGame.directory, existingGame.title, existingGame.originalTitle, existingGame.description,
                existingGame.narrativeOverview, existingGame.tone, false, undefined, resumeData,
                body.universe?.trim() || existingGame.worldSummary?.universe
            );
        })();

        return quickResponse;
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        return new Response(JSON.stringify({ success: false, error: msg }), {
            status: 500, headers: { "Content-Type": "application/json" },
        });
    }
}