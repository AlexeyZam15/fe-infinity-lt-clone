import genChapterIdea from "@/ai/gen-chapter-idea.ts";
import { getGameByNid } from "@/db/games.ts";
import { getCurrentLogger, setCurrentLogger } from "@/lib/current-logger.ts";
import { ChapterIdea, ChapterDisplayTranslation } from "@/ai/types/chapter-idea.ts";

/**
 * Структурированный текст драфта. Заголовки секций и имена персонажей остаются
 * английскими (каноническая структура), содержимое берётся из displayTranslation,
 * если он передан. Секция End of Chapter Choice — только для нелинейных глав.
 */
function formatDraftText(
    idea: ChapterIdea,
    chapterNumber: number,
    translation?: ChapterDisplayTranslation,
): string {
    const trUnit = (firstName: string) =>
        translation?.newPlayableUnits?.find((u) => u.firstName === firstName);
    const trNpc = (firstName: string) =>
        translation?.newNonBattleCharacters?.find((c) => c.firstName === firstName);

    const title = `Chapter ${chapterNumber}`;
    let text = `# ${title}: ${translation?.title || idea.title}\n\n`;
    text += `## Intro\n${translation?.intro || idea.intro}\n\n`;
    text += `## Battle\n${translation?.battle || idea.battle}\n\n`;

    if (idea.boss) {
        const bossRole = translation?.boss?.role || idea.boss.role;
        const bossPersonality = translation?.boss?.personality || idea.boss.personality;
        text += `## Boss\n`;
        text += `Name: ${idea.boss.firstName}\n`;
        if (bossRole) text += `Role: ${bossRole}\n`;
        if (bossPersonality) text += `Personality: ${bossPersonality}\n`;
        text += `\n`;
    }

    if (idea.enemyFaction) {
        text += `## Enemy Faction\n`;
        text += `Name: ${translation?.enemyFaction?.name || idea.enemyFaction.name}\n`;
        text += `Description: ${translation?.enemyFaction?.desc || idea.enemyFaction.desc}\n\n`;
    }

    if (idea.newPlayableUnits?.length) {
        text += `## New Playable Characters\n`;
        for (const u of idea.newPlayableUnits) {
            const tr = trUnit(u.firstName);
            text += `- ${u.firstName}: ${tr?.role || u.role || "New ally"} (${u.firstSeenAs || "ally"})\n`;
            const personality = tr?.personality || u.personality;
            if (personality) text += `  Personality: ${personality}\n`;
        }
        text += `\n`;
    }

    if (idea.newNonBattleCharacters?.length) {
        text += `## Non-Battle Characters\n`;
        for (const c of idea.newNonBattleCharacters) {
            const tr = trNpc(c.firstName);
            text += `- ${c.firstName}: ${tr?.role || c.role || "NPC"} (${c.firstSeenAs || "NPC"})\n`;
        }
        text += `\n`;
    }

    text += `## Outro\n${translation?.outro || idea.outro}\n`;

    if (idea.endOfChapterChoice) {
        const trChoice = translation?.endOfChapterChoice;
        text += `\n## End of Chapter Choice\n`;
        text += `Question: ${trChoice?.displayText || idea.endOfChapterChoice.displayText}\n`;
        if (idea.endOfChapterChoice.options?.length) {
            text += `Options:\n`;
            idea.endOfChapterChoice.options.forEach((opt, idx) => {
                text += `  - ${trChoice?.options?.[idx] || opt}\n`;
            });
        }
    }

    return text;
}

export async function handleDraftChapterIdea(req: Request): Promise<Response> {
    try {
        const { gameNid, mode, chapterPrompt, targetLanguage, feedback, nonlinear } = await req.json();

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
        logger.info(`Drafting chapter idea: gameNid=${gameNid}, mode=${mode}, chapterNumber=${chapterNumber}, hasUserConcept=${!!chapterPrompt}, hasFeedback=${!!feedback}, nonlinear=${nonlinear === true}, targetLanguage=${targetLanguage ?? "en"}`);

        const previousChapterIdeas = mode === "regenerate"
            ? game.chapters.slice(0, -1).map(c => c.idea)
            : game.chapters.map(c => c.idea);

        const allDeadCharacters = game.deadCharacters || [];

        // Один запрос: концепт + перевод в displayTranslation (если запрошен язык)
        // feedback передаётся для re-draft — AI перегенерирует с учётом замечаний
        // nonlinear=false → линейная глава, endOfChapterChoice не генерируется
        const chapterIdea = await genChapterIdea({
            worldSummary: game.worldSummary,
            initialGameIdea: game.initialGameIdea,
            tone: game.tone,
            chapterNumber,
            previousChapterIdeas,
            allDeadCharacters,
            newlyDeadThisChapter: [],
            chapterPrompt: typeof chapterPrompt === "string" && chapterPrompt.trim() !== ""
                ? chapterPrompt.trim()
                : undefined,
            targetLanguage,
            feedback: typeof feedback === "string" && feedback.trim() !== ""
                ? feedback.trim()
                : undefined,
            nonlinear: nonlinear === true,
        });

        // Английский оригинал — канонический blueprint
        const draftTextOriginal = formatDraftText(chapterIdea, chapterNumber);

        // Перевод для отображения — из того же ответа, без второго запроса
        let draftText = draftTextOriginal;
        if (chapterIdea.displayTranslation) {
            draftText = formatDraftText(chapterIdea, chapterNumber, chapterIdea.displayTranslation);
            logger.info(`Draft concept display translation applied (${targetLanguage}) — same LLM response`);
        } else if (targetLanguage && targetLanguage !== "en" && targetLanguage !== "none") {
            logger.warn("displayTranslation missing in LLM response — showing English draft");
        }

        return new Response(JSON.stringify({
            success: true,
            draftText,
            draftTextOriginal,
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