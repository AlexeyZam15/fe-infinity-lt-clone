import { getGameByNid, insertGame } from "@/db/games.ts";
import { createNextChapter, getChapterGenerationProgress } from "@/create-next-chapter.ts";
import { removeStubLevel } from "@/game-engine-io/write-chapter/remove-stub-level.ts";
import { removeStubEvent } from "@/game-engine-io/write-chapter/remove-stub-event.ts";
import { deleteSuspendSave } from "@/game-engine-io/delete-suspend-save.ts";
import { getCurrentLogger, setCurrentLogger } from "@/lib/current-logger.ts";
import { removeLastLevel } from "@/game-engine-io/write-chapter/remove-level.ts";
import { removeEventsByLevelNid } from "@/game-engine-io/write-chapter/remove-events.ts";
import runGame from "@/run-game.ts";
import { toFriendlyError } from "@/lib/friendly-error.ts";

export async function handleRegenerateCurrentChapter(req: Request): Promise<Response> {
    try {
        const { directory, gameNid, chapterPrompt, targetLanguage, nonlinear } = await req.json();
        if (!directory || !gameNid) {
            return new Response(JSON.stringify({ success: false, error: "Missing directory or gameNid" }), {
                status: 400, headers: { "Content-Type": "application/json" },
            });
        }

        const existing = getGameByNid(gameNid);
        if (!existing || existing.chapters.length === 0) {
            return new Response(JSON.stringify({ success: false, error: "No chapter to regenerate" }), {
                status: 404, headers: { "Content-Type": "application/json" },
            });
        }

        setCurrentLogger({
            projectName: directory,
            chapterNumber: existing.chapters.length - 1,
        });
        const logger = getCurrentLogger();
        logger.info("Regenerating current chapter", { directory, gameNid, targetLanguage, nonlinear: nonlinear === true });

        const lastChapter = existing.chapters[existing.chapters.length - 1];
        const levelNid = lastChapter.level.nid;

        await removeLastLevel({ projectNameEndingInDotLtProj: directory, gameNid });
        await removeEventsByLevelNid({ projectNameEndingInDotLtProj: directory, levelNid });

        existing.chapters.pop();
        insertGame(existing);

        await removeStubLevel(directory);
        await removeStubEvent(directory);
        deleteSuspendSave();

        getChapterGenerationProgress().delete(gameNid);

        (async () => {
            try {
                await createNextChapter({
                    projectNameEndingInDotLtProj: directory,
                    gameNid,
                    chapterPrompt,
                    targetLanguage,
                    nonlinear: nonlinear === true,
                });
                runGame(directory);
            } catch (err) {
                const logger = getCurrentLogger();
                const friendly = toFriendlyError(err);
                logger.error("Error regenerating chapter", {
                    error: err instanceof Error ? err.message : err
                });
                getChapterGenerationProgress().set(gameNid, {
                    step: -1,
                    message: friendly
                        ? `${friendly.title}: ${friendly.description}`
                        : `Error: ${err instanceof Error ? err.message : "Failed to regenerate chapter"}`,
                    error: true,
                });
            }
        })();

        return new Response(JSON.stringify({
            success: true,
            gameNid,
            message: "Regenerating current chapter"
        }), {
            headers: { "Content-Type": "application/json" },
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return new Response(JSON.stringify({ success: false, error: msg }), {
            status: 500, headers: { "Content-Type": "application/json" },
        });
    }
}