import genChapter, { ChapterGenerationProgressEvent } from "@/ai/gen-chapter.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { getGameByNid, insertGame } from "@/db/games.ts";
import writeChapter from "@/game-engine-io/write-chapter/write-chapter.ts";
import writeStubChapter from "@/game-engine-io/write-chapter/write-stub-chapter.ts";
import runGame from "@/run-game.ts";
import { getCurrentLogger, setCurrentLogger } from "@/lib/current-logger.ts";

const chapterGenerationProgress = new Map<string, ChapterGenerationProgressEvent>();

export function getChapterGenerationProgress(): Map<string, ChapterGenerationProgressEvent> {
    return chapterGenerationProgress;
}

function extractTranslatableStrings(events: any[]): string[] {
    // ... (тот же код, что и раньше) ...
    const strings: string[] = [];
    for (const event of events) {
        if (event._source) {
            for (const cmd of event._source) {
                if (typeof cmd === 'string') {
                    if (cmd.startsWith('speak;')) {
                        const parts = cmd.split(';');
                        if (parts.length >= 3) strings.push(parts[2]);
                    } else if (cmd.startsWith('message;')) {
                        const parts = cmd.split(';');
                        if (parts.length >= 2) strings.push(parts[1]);
                    } else if (cmd.startsWith('choice;')) {
                        const parts = cmd.split(';');
                        if (parts.length >= 3) {
                            strings.push(parts[2]);
                            if (parts.length >= 4) {
                                const options = parts[3].split(',');
                                strings.push(...options);
                            }
                        }
                    }
                }
            }
        }
    }
    return strings;
}

function applyTranslationsToEvents(events: any[], translations: string[], lang: string): void {
    // ... (тот же код, что и раньше) ...
    let translationIndex = 0;
    for (const event of events) {
        if (!event._translations) event._translations = {};
        event._translations[lang] = [];
        if (event._source) {
            for (const cmd of event._source) {
                if (typeof cmd === 'string') {
                    if (cmd.startsWith('speak;')) {
                        const parts = cmd.split(';');
                        if (parts.length >= 3) {
                            event._translations[lang].push(`speak;${parts[1]};${translations[translationIndex++]}`);
                        } else {
                            event._translations[lang].push(cmd);
                        }
                    } else if (cmd.startsWith('message;')) {
                        const parts = cmd.split(';');
                        if (parts.length >= 2) {
                            event._translations[lang].push(`message;${translations[translationIndex++]}`);
                        } else {
                            event._translations[lang].push(cmd);
                        }
                    } else if (cmd.startsWith('choice;')) {
                        const parts = cmd.split(';');
                        if (parts.length >= 3) {
                            const options = parts.length >= 4 ? parts[3].split(',') : [];
                            const translatedOptions = options.map(() => translations[translationIndex++]);
                            event._translations[lang].push(`choice;${parts[1]};${translations[translationIndex++]};${translatedOptions.join(',')}`);
                        } else {
                            event._translations[lang].push(cmd);
                        }
                    } else {
                        event._translations[lang].push(cmd);
                    }
                }
            }
        }
    }
}

export async function createNextChapter(params: {
    projectNameEndingInDotLtProj: string;
    gameNid: string;
    chapterPrompt?: string;
    targetLanguage?: string;
}): Promise<void> {
    const { projectNameEndingInDotLtProj, gameNid, chapterPrompt, targetLanguage } = params;

    try {
        chapterGenerationProgress.set(gameNid, { step: 0, message: "Starting chapter generation" });

        const game = getGameByNid(gameNid);
        if (!game) throw new Error("Game not found");

        const isPrologue = game.chapters.length === 0;
        const chapterNumber = game.chapters.length;

        setCurrentLogger({ projectName: projectNameEndingInDotLtProj, chapterNumber });

        const chapter = await genChapter({
            worldSummary: game.worldSummary!,
            initialGameIdea: game.initialGameIdea,
            tone: game.tone,
            chapterNumber,
            usedPortraitsSoFar: game.usedPortraits,
            existingCharacters: game.characters,
            existingChapters: game.chapters,
            allDeadCharacters: game.deadCharacters || [],
            newlyDeadThisChapter: [],
            previousChapterMusic: game.previousChapterMusic,
            chapterPrompt,
        });

        chapterGenerationProgress.set(gameNid, { step: 50, message: "Chapter generated, applying translations" });

        if (targetLanguage && targetLanguage !== 'en') {
            const strings = extractTranslatableStrings(chapter.events);
            if (strings.length > 0) {
                const translations = await translateStrings(strings, targetLanguage);
                applyTranslationsToEvents(chapter.events, translations, targetLanguage);
            }
        }

        // ⭐ Для пролога — копируем topLevelMusics + главы
        const musicToCopy = isPrologue
            ? [...(game.previousChapterMusic || []).flat(), ...chapter.musicToCopy]
            : [...chapter.musicToCopy];

        await writeChapter({
            projectNameEndingInDotLtProj,
            chapter,
            music: musicToCopy,
        });

        // ⭐ Для пролога — создаём stub для главы 1
        if (isPrologue) {
            await writeStubChapter({
                projectNameEndingInDotLtProj,
                chapterNumber: 1,
                previousTilemapNid: chapter.tilemap.nid,
            });
        }

        // Обновляем игру
        game.chapters.push(chapter);
        game.characters = [...game.characters, ...chapter.newCharacters];
        game.usedPortraits = [...game.usedPortraits, ...chapter.usedPortraits];
        game.previousChapterMusic = [...(game.previousChapterMusic || [])];

        if (!isPrologue) {
            // Для обычных глав добавляем новую музыку в previousChapterMusic
            game.previousChapterMusic = [...(game.previousChapterMusic || []), ...chapter.musicToCopy];
        }

        insertGame(game);

        chapterGenerationProgress.set(gameNid, { step: 100, message: "Chapter generation complete" });

        setTimeout(() => { chapterGenerationProgress.delete(gameNid); }, 5000);

        // ⭐ Для пролога — запускаем игру!
        if (isPrologue) {
            runGame(projectNameEndingInDotLtProj);
        }

    } catch (error) {
        chapterGenerationProgress.set(gameNid, {
            step: -1,
            message: `Error: ${error instanceof Error ? error.message : String(error)}`
        });
        throw error;
    }
}