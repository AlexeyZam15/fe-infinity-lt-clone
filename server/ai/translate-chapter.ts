import { Chapter } from "@/types/chapter.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

const TRANSLATABLE_COMMANDS = ['speak', 'message', 'popup', 'prompt', 'set_flag_text', 'add_choice', 'narrate'];

function extractTextFromCommand(cmd: string): string | null {
  if (cmd.startsWith('speak;')) {
    const parts = cmd.split(';', 3);
    if (parts.length >= 3) return parts[2];
  } else {
    for (const prefix of TRANSLATABLE_COMMANDS) {
      if (cmd.startsWith(prefix + ';')) {
        const parts = cmd.split(';', 2);
        if (parts.length >= 2) return parts[1];
      }
    }
  }
  return null;
}

function replaceTextInCommand(cmd: string, translatedText: string): string {
  if (cmd.startsWith('speak;')) {
    const parts = cmd.split(';', 2);
    return parts[0] + ';' + parts[1] + ';' + translatedText;
  } else {
    for (const prefix of TRANSLATABLE_COMMANDS) {
      if (cmd.startsWith(prefix + ';')) {
        return prefix + ';' + translatedText;
      }
    }
  }
  return cmd;
}

export async function translateChapter(
  chapter: Chapter,
  targetLanguage: string
): Promise<void> {
  const logger = getCurrentLogger();

  const allStrings: string[] = [];
  const stringLocations: Array<{ eventIndex: number; cmdIndex: number }> = [];

  for (let eventIndex = 0; eventIndex < chapter.events.length; eventIndex++) {
    const event = chapter.events[eventIndex];
    for (let cmdIndex = 0; cmdIndex < event._source.length; cmdIndex++) {
      const text = extractTextFromCommand(event._source[cmdIndex]);
      if (text && text.trim()) {
        allStrings.push(text);
        stringLocations.push({ eventIndex, cmdIndex });
      }
    }
  }

  if (allStrings.length === 0) {
    logger.info("No translatable strings found in chapter");
    return;
  }

  logger.info(`Translating ${allStrings.length} strings to ${targetLanguage}`);

  const stringsForLLM = allStrings.map(s => s.replace(/\|/g, ' '));
  const translated = await translateStrings(stringsForLLM, targetLanguage);

  for (let i = 0; i < stringLocations.length; i++) {
    const { eventIndex, cmdIndex } = stringLocations[i];
    const event = chapter.events[eventIndex];

    if (!event._translations) {
      event._translations = {};
    }
    if (!event._translations[targetLanguage]) {
      event._translations[targetLanguage] = [...event._source];
    }

    const originalCmd = event._source[cmdIndex];
    const translatedText = translated[i];
    event._translations[targetLanguage][cmdIndex] = replaceTextInCommand(originalCmd, translatedText);
  }

  logger.info(`Translation to ${targetLanguage} complete`);
}