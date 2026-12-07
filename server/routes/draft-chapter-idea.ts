import genChapterIdea from "@/ai/gen-chapter-idea.ts";
import { getGameByNid } from "@/db/games.ts";
import { getCurrentLogger, setCurrentLogger } from "@/lib/current-logger.ts";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";

function formatDraftText(idea: ChapterIdea, chapterNumber: number): string {
    const title = `Chapter ${chapterNumber}`;
    let text = `# ${title}: ${idea.title}\n\n`;
    text += `## Intro\n${idea.intro}\n\n`;
    text += `## Battle\n${idea.battle}\n\n`;

    if (idea.boss) {
        text += `## Boss\n`;
        text += `Name: ${idea.boss.firstName}\n`;
        if (idea.boss.role) text += `Role: ${idea.boss.role}\n`;
        if (idea.boss.personality) text += `Personality: ${idea.boss.personality}\n`;
        text += `\n`;
    }

    if (idea.enemyFaction) {
        text += `## Enemy Faction\n`;
        text += `Name: ${idea.enemyFaction.name}\n`;
        text += `Description: ${idea.enemyFaction.desc}\n\n`;
    }

    if (idea.newPlayableUnits?.length) {
        text += `## New Playable Characters\n`;
        for (const u of idea.newPlayableUnits) {
            text += `- ${u.firstName}: ${u.role || "New ally"} (${u.firstSeenAs || "ally"})\n`;
            if (u.personality) text += `  Personality: ${u.personality}\n`;
        }
        text += `\n`;
    }

    if (idea.newNonBattleCharacters?.length) {
        text += `## Non-Battle Characters\n`;
        for (const c of idea.newNonBattleCharacters) {
            text += `- ${c.firstName}: ${c.role || "NPC"} (${c.firstSeenAs || "NPC"})\n`;
        }
        text += `\n`;
    }

    text += `## Outro\n${idea.outro}\n`;

    if (idea.endOfChapterChoice) {
        text += `\n## End of Chapter Choice\n`;
        text += `Question: ${idea.endOfChapterChoice.question}\n`;
        if (idea.endOfChapterChoice.options?.length) {
            text += `Options:\n`;
            for (const opt of idea.endOfChapterChoice.options) {
                text += `  - ${opt}\n`;
            }
        }
    }

    return text;
}

export async function handleDraftChapterIdea(req: Request): Promise<Response> {
    try {
        const { gameNid, mode } = await req.json();

        if (!gameNid) {
            return new Response(JSON.stringify({ success: false, error: "Missing gameNid" }),
                { status: 400, headers: { "Content-Type": "application/json" } });
        }

        const game = getGameByNid(gameNid);
        if (!game) {
            return new Response(JSON.stringify({ success: false, error: "Game not found" }),
                { status: 404, headers: { "Content-Type": "application/json" } });
        }

        if (!game.worldSummary) {
            return new Response(JSON.stringify({ success: false, error: "World summary not found" }),
                { status: 400, headers: { "Content-Type": "application/json" } });
        }

        const chapterNumber = mode === "regenerate"
            ? Math.max(0, game.chapters.length - 1)
            : game.chapters.length;

        setCurrentLogger({ projectName: game.directory, chapterNumber });
        const logger = getCurrentLogger();
        logger.info(`Drafting chapter idea: gameNid=${gameNid}, mode=${mode}, chapterNumber=${chapterNumber}`);

        const previousChapterIdeas = mode === "regenerate"
            ? game.chapters.slice(0, -1).map(c => c.idea)
            : game.chapters.map(c => c.idea);

        const allDeadCharacters = game.deadCharacters || [];

        const chapterIdea = await genChapterIdea({
            worldSummary: game.worldSummary,
            initialGameIdea: game.initialGameIdea,
            tone: game.tone,
            chapterNumber,
            previousChapterIdeas,
            allDeadCharacters,
            newlyDeadThisChapter: [],
        });

        const draftText = formatDraftText(chapterIdea, chapterNumber);

        return new Response(JSON.stringify({
            success: true,
            draftText,
            chapterNumber,
        }), { headers: { "Content-Type": "application/json" } });

    } catch (error) {
        const logger = getCurrentLogger();
        logger.error("Error in draft-chapter-idea", {
            error: error instanceof Error ? error.message : String(error)
        });
        return new Response(JSON.stringify({
            success: false,
            error: error instanceof Error ? error.message : String(error)
        }), { status: 500, headers: { "Content-Type": "application/json" } });
    }
}