import genChapter, { ChapterGenerationProgressEvent } from "@/ai/gen-chapter.ts";
import { translateStrings } from "@/ai/translate-strings.ts";

const chapterGenerationProgress = new Map<string, ChapterGenerationProgressEvent>();

export function getChapterGenerationProgress(): Map<string, ChapterGenerationProgressEvent> {
  return chapterGenerationProgress;
}

function extractTranslatableStrings(events: any[]): string[] {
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
  let translationIndex = 0;
  for (const event of events) {
    if (!event._translations) {
      event._translations = {};
    }
    event._translations[lang] = [];

    if (event._source) {
      for (const cmd of event._source) {
        if (typeof cmd === 'string') {
          if (cmd.startsWith('speak;')) {
            const parts = cmd.split(';');
            if (parts.length >= 3) {
              const translatedText = translations[translationIndex++];
              event._translations[lang].push(`speak;${parts[1]};${translatedText}`);
            } else {
              event._translations[lang].push(cmd);
            }
          } else if (cmd.startsWith('message;')) {
            const parts = cmd.split(';');
            if (parts.length >= 2) {
              const translatedText = translations[translationIndex++];
              event._translations[lang].push(`message;${translatedText}`);
            } else {
              event._translations[lang].push(cmd);
            }
          } else if (cmd.startsWith('choice;')) {
            const parts = cmd.split(';');
            if (parts.length >= 3) {
              const translatedText = translations[translationIndex++];
              const options = parts.length >= 4 ? parts[3].split(',') : [];
              const translatedOptions = options.map(() => translations[translationIndex++]);
              event._translations[lang].push(`choice;${parts[1]};${translatedText};${translatedOptions.join(',')}`);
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

export async function createNextChapter(projectName: string, targetLanguage?: string): Promise<void> {
  const gameNid = projectName;

  try {
    chapterGenerationProgress.set(gameNid, {
      step: 0,
      message: "Starting chapter generation"
    });

    const chapter = await genChapter(projectName);

    chapterGenerationProgress.set(gameNid, {
      step: 50,
      message: "Chapter generated, applying translations"
    });

    if (targetLanguage && targetLanguage !== 'en') {
      const strings = extractTranslatableStrings(chapter.events);

      if (strings.length > 0) {
        const translations = await translateStrings(strings, targetLanguage);
        applyTranslationsToEvents(chapter.events, translations, targetLanguage);
      }
    }

    await writeChapter(chapter);

    chapterGenerationProgress.set(gameNid, {
      step: 100,
      message: "Chapter generation complete"
    });

    setTimeout(() => {
      chapterGenerationProgress.delete(gameNid);
    }, 5000);

  } catch (error) {
    chapterGenerationProgress.set(gameNid, {
      step: -1,
      message: `Error: ${error instanceof Error ? error.message : String(error)}`
    });
    throw error;
  }
}

async function writeChapter(chapter: any): Promise<void> {
  // This would call the existing writeChapter function from game-engine-io
  // For now, placeholder
}