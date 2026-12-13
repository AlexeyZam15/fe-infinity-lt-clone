import genChapterIdea from "@/ai/gen-chapter-idea.ts";
import { getGameByNid } from "@/db/games.ts";
import { getCurrentLogger, setCurrentLogger } from "@/lib/current-logger.ts";
import { ChapterIdea, ChapterDisplayTranslation } from "@/ai/types/chapter-idea.ts";
import { saveApprovedDraft } from "@/ai/lib/approved-draft-store.ts";

/**
 * Структурированный текст драфта. Заголовки и имена — английские (канон),
 * содержимое — из displayTranslation, если он есть.
 * Дополнительно рендерятся: этап кампании, внутримбоевые моменты, ритуал,
 * правила главы, ИСПРАВЛЕНИЯ РОЛЕЙ и ЧЕК-ЛИСТ ПОКРЫТИЯ концепта.
 */
function formatDraftText(
    idea: ChapterIdea,
    chapterNumber: number,
    translation?: ChapterDisplayTranslation,
): string {
    const trUnit = (n: string) => translation?.newPlayableUnits?.find((u) => u.firstName === n);
    const trNpc = (n: string) => translation?.newNonBattleCharacters?.find((c) => c.firstName === n);

    let text = `# Chapter ${chapterNumber}: ${translation?.title || idea.title}\n\n`;

    if (idea.campaignStageIndexes?.length) {
        text += `## Campaign Stage\nImplements campaign stage(s): ${idea.campaignStageIndexes.join(", ")}\n\n`;
    }

    text += `## Intro\n${translation?.intro || idea.intro}\n\n`;
    text += `## Battle\n${translation?.battle || idea.battle}\n\n`;

    if (idea.battleBeats?.length) {
        text += `## In-Battle Moments\n`;
        for (const beat of idea.battleBeats) {
            const tr = translation?.battleBeats?.find((b) => b.nid === beat.nid);
            const when = beat.when === "turn" && beat.turn ? `turn ${beat.turn}` : beat.when.replace(/_/g, " ");
            text += `- [${when}] ${tr?.scene || beat.scene}\n`;
            if (beat.participants?.length) text += `  Who: ${beat.participants.join(", ")}\n`;
            if (beat.itemAction && beat.itemAction !== "none" && beat.itemNid) {
                text += `  Item: ${beat.itemOwner ?? "?"} ${beat.itemAction === "give" ? "receives" : "loses"} ${beat.itemNid}\n`;
            }
        }
        text += `\n`;
    }

    if (idea.initiationTrial) {
        const tr = translation?.initiationTrial;
        text += `## Initiation Trial\n`;
        text += `Mentor: ${idea.initiationTrial.mentorFirstName}\nWhere: ${idea.initiationTrial.where}\n`;
        text += `${tr?.description || idea.initiationTrial.description}\n`;
        text += `Outcome: ${tr?.outcome || idea.initiationTrial.outcome}\n\n`;
    }

    if (idea.boss) {
        text += `## Boss\nName: ${idea.boss.firstName}\n`;
        const role = translation?.boss?.role || idea.boss.role;
        const pers = translation?.boss?.personality || idea.boss.personality;
        if (role) text += `Role: ${role}\n`;
        if (pers) text += `Personality: ${pers}\n`;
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
            const pers = tr?.personality || u.personality;
            if (pers) text += `  Personality: ${pers}\n`;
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

    // 🆕 Исправления ролей начального ростера.
    if (idea.castOverrides?.length) {
        text += `\n## Cast Role Corrections\n`;
        for (const o of idea.castOverrides) {
            const tr = translation?.castOverrides?.find((x) => x.firstName === o.firstName);
            text += `- ${o.firstName} → ${o.firstSeenAs}\n    ${tr?.reason || o.reason}\n`;
        }
    }

    const rules: string[] = [];
    if (idea.victoryCondition) {
        rules.push(`Victory: ${idea.victoryCondition}${idea.victoryCondition === "survive_turns" && idea.surviveTurns ? ` (${idea.surviveTurns} turns)` : ""}`);
    }
    if (idea.loadoutPolicy?.weaponlessStart?.length) {
        rules.push(`Starts without a weapon: ${idea.loadoutPolicy.weaponlessStart.join(", ")}`);
    }
    if (idea.loadoutPolicy?.scavengeWeaponInBattle) rules.push(`Weapons are scavenged during the battle`);
    if (idea.economyPolicy?.currency) rules.push(`Currency: ${idea.economyPolicy.currency}`);
    if (idea.economyPolicy?.openMarket === false) rules.push(`No shop stock this chapter`);
    if (idea.economyPolicy?.convoy === false) rules.push(`No shared convoy this chapter`);
    if (typeof idea.economyPolicy?.grantMoney === "number") rules.push(`Money reward: ${idea.economyPolicy.grantMoney}`);
    if (rules.length) {
        text += `\n## Chapter Rules\n`;
        for (const r of rules) text += `- ${r}\n`;
    }

    if (idea.conceptBeats?.length) {
        const dropped = idea.conceptBeats.filter((b) => b.status === "dropped").length;
        const adapted = idea.conceptBeats.filter((b) => b.status === "adapted").length;
        text += `\n## Concept Coverage (${idea.conceptBeats.length} requirements: ${idea.conceptBeats.length - dropped - adapted} covered, ${adapted} adapted, ${dropped} dropped)\n`;
        idea.conceptBeats.forEach((beat, idx) => {
            const tr = translation?.conceptBeats?.[idx];
            const mark = beat.status === "covered" ? "+" : beat.status === "adapted" ? "~" : "-";
            text += `[${mark}] (${beat.where}) ${tr?.beat || beat.beat}\n`;
            const note = tr?.note || beat.note;
            if (note) text += `    ${note}\n`;
        });
    }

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
        logger.info(`Drafting chapter idea: gameNid=${gameNid}, mode=${mode}, chapterNumber=${chapterNumber}, hasUserConcept=${!!chapterPrompt}, hasCampaignConcept=${!!game.narrativeOverview}, hasFeedback=${!!feedback}, nonlinear=${nonlinear === true}, targetLanguage=${targetLanguage ?? "en"}`);

        const previousChapterIdeas = mode === "regenerate"
            ? game.chapters.slice(0, -1).map(c => c.idea)
            : game.chapters.map(c => c.idea);

        const chapterIdea = await genChapterIdea({
            worldSummary: game.worldSummary,
            initialGameIdea: game.initialGameIdea,
            tone: game.tone,
            chapterNumber,
            previousChapterIdeas,
            allDeadCharacters: game.deadCharacters || [],
            newlyDeadThisChapter: [],
            chapterPrompt: typeof chapterPrompt === "string" && chapterPrompt.trim() !== ""
                ? chapterPrompt.trim()
                : undefined,
            targetLanguage,
            feedback: typeof feedback === "string" && feedback.trim() !== ""
                ? feedback.trim()
                : undefined,
            nonlinear: nonlinear === true,
            // 🆕 Концепт кампании — постоянный blueprint, повторять его не нужно.
            narrativeOverview: game.narrativeOverview,
        });

        const draftTextOriginal = formatDraftText(chapterIdea, chapterNumber);

        let draftText = draftTextOriginal;
        if (chapterIdea.displayTranslation) {
            draftText = formatDraftText(chapterIdea, chapterNumber, chapterIdea.displayTranslation);
            logger.info(`Draft concept display translation applied (${targetLanguage}) — same LLM response`);
        } else if (targetLanguage && targetLanguage !== "en" && targetLanguage !== "none") {
            logger.warn("displayTranslation missing in LLM response — showing English draft");
        }

        await saveApprovedDraft({
            projectName: game.directory,
            chapterNumber,
            idea: chapterIdea,
            draftTextOriginal,
            draftText,
            narrativeOverview: game.narrativeOverview,
            savedAt: new Date().toISOString(),
        });

        const coverage = chapterIdea.conceptBeats ?? [];
        logger.info("Approved draft saved for generation", {
            chapterNumber,
            campaignStages: chapterIdea.campaignStageIndexes ?? [],
            conceptBeats: coverage.length,
            dropped: coverage.filter((b) => b.status === "dropped").length,
            battleBeats: chapterIdea.battleBeats?.length ?? 0,
            castOverrides: (chapterIdea.castOverrides ?? []).map((o) => `${o.firstName}->${o.firstSeenAs}`),
            boss: chapterIdea.boss.firstName,
        });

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