import genChapterIdea from "@/ai/gen-chapter-idea.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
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
        text += `Question: ${idea.endOfChapterChoice.displayText}\n`;
        if (idea.endOfChapterChoice.options?.length) {
            text += `Options:\n`;
            for (const opt of idea.endOfChapterChoice.options) {
                text += `  - ${opt}\n`;
            }
        }
    }

    return text;
}

/**
 * Собираем переводимые текстовые поля концепта в фиксированном порядке.
 * Структура документа (заголовки ## Intro и т.п.) и имена персонажей
 * остаются английскими — переводится только содержимое.
 */
function collectTranslatableStrings(idea: ChapterIdea): string[] {
    const strings: string[] = [];
    strings.push(idea.title ?? "");
    strings.push(idea.intro ?? "");
    strings.push(idea.battle ?? "");
    strings.push(idea.boss?.role ?? "");
    strings.push(idea.boss?.personality ?? "");
    strings.push(idea.enemyFaction?.name ?? "");
    strings.push(idea.enemyFaction?.desc ?? "");
    for (const u of idea.newPlayableUnits ?? []) {
        strings.push(u.role ?? "");
        strings.push(u.personality ?? "");
    }
    for (const c of idea.newNonBattleCharacters ?? []) {
        strings.push(c.role ?? "");
        strings.push(c.personality ?? "");
    }
    strings.push(idea.outro ?? "");
    strings.push(idea.endOfChapterChoice?.displayText ?? "");
    for (const opt of idea.endOfChapterChoice?.options ?? []) {
        strings.push(opt ?? "");
    }
    return strings;
}

/** Применяем переводы в том же порядке, в котором собирали. */
function applyDraftTranslations(idea: ChapterIdea, translated: string[]): ChapterIdea {
    const clone: ChapterIdea = JSON.parse(JSON.stringify(idea));
    let i = 0;
    const take = (fallback: string): string => {
        const value = translated[i++];
        return value && value.trim() !== "" ? value : fallback;
    };

    clone.title = take(clone.title);
    clone.intro = take(clone.intro);
    clone.battle = take(clone.battle);

    const bossRole = take(clone.boss?.role ?? "");
    const bossPersonality = take(clone.boss?.personality ?? "");
    if (clone.boss) {
        if (bossRole) clone.boss.role = bossRole;
        if (bossPersonality) clone.boss.personality = bossPersonality;
    }

    const factionName = take(clone.enemyFaction?.name ?? "");
    const factionDesc = take(clone.enemyFaction?.desc ?? "");
    if (clone.enemyFaction) {
        if (factionName) clone.enemyFaction.name = factionName;
        if (factionDesc) clone.enemyFaction.desc = factionDesc;
    }

    for (const u of clone.newPlayableUnits ?? []) {
        const r = take(u.role ?? "");
        const p = take(u.personality ?? "");
        if (r) u.role = r;
        if (p) u.personality = p;
    }
    for (const c of clone.newNonBattleCharacters ?? []) {
        const r = take(c.role ?? "");
        const p = take(c.personality ?? "");
        if (r) c.role = r;
        if (p) c.personality = p;
    }

    clone.outro = take(clone.outro);

    const displayText = take(clone.endOfChapterChoice?.displayText ?? "");
    if (clone.endOfChapterChoice) {
        if (displayText) clone.endOfChapterChoice.displayText = displayText;
        clone.endOfChapterChoice.options = (clone.endOfChapterChoice.options ?? []).map((opt) => {
            const t = take(opt);
            return t || opt;
        });
    }

    return clone;
}

export async function handleDraftChapterIdea(req: Request): Promise<Response> {
    try {
        const { gameNid, mode, chapterPrompt, targetLanguage, feedback } = await req.json();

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
        logger.info(`Drafting chapter idea: gameNid=${gameNid}, mode=${mode}, chapterNumber=${chapterNumber}, hasUserConcept=${!!chapterPrompt}, hasFeedback=${!!feedback}, targetLanguage=${targetLanguage ?? "en"}`);

        const previousChapterIdeas = mode === "regenerate"
            ? game.chapters.slice(0, -1).map(c => c.idea)
            : game.chapters.map(c => c.idea);

        const allDeadCharacters = game.deadCharacters || [];

        // Один запрос: концепт + перевод в displayTranslation (если запрошен язык)
        // feedback передаётся для re-draft — AI перегенерирует с учётом замечаний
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