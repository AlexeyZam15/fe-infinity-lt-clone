import { translateStrings } from "@/ai/translate-strings.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { Chapter } from "@/types/chapter.ts";

// Commands whose last semicolon-separated argument is user-facing text.
const TRANSLATABLE_COMMANDS = new Set([
  "speak",
  "narrate",
  "message",
  "popup",
  "prompt",
  "set_flag_text",
  "add_choice",
  "chapter_title",
]);

interface PendingTranslation {
  eventIndex: number;
  cmdIndex: number;
  originalText: string;
}

/**
 * Extracts user-facing text from a single `_source` command line.
 * Returns { command, text } if the command is translatable, otherwise null.
 */
function extractTextFromCommand(cmd: string): { command: string; text: string } | null {
  if (typeof cmd !== "string" || cmd.length === 0) return null;

  const semiIdx = cmd.indexOf(";");
  if (semiIdx <= 0) return null;

  const command = cmd.slice(0, semiIdx);
  if (!TRANSLATABLE_COMMANDS.has(command)) return null;

  // For speak;speaker;text  -> take everything after the SECOND ';'
  // For other commands     -> take everything after the FIRST ';'
  if (command === "speak") {
    const secondSemi = cmd.indexOf(";", semiIdx + 1);
    if (secondSemi < 0) return null;
    const text = cmd.slice(secondSemi + 1);
    if (!text.trim()) return null;
    return { command, text };
  }

  const text = cmd.slice(semiIdx + 1);
  if (!text.trim()) return null;
  return { command, text };
}

/**
 * Rebuilds the command line, replacing the user-facing text segment with `translated`.
 */
function replaceTextInCommand(cmd: string, command: string, translated: string): string {
  if (command === "speak") {
    const firstSemi = cmd.indexOf(";");
    const secondSemi = cmd.indexOf(";", firstSemi + 1);
    if (secondSemi < 0) return cmd;
    return cmd.slice(0, secondSemi + 1) + translated;
  }
  const firstSemi = cmd.indexOf(";");
  return cmd.slice(0, firstSemi + 1) + translated;
}

/**
 * Walks every event in the chapter, batch-translates all user-facing strings
 * into `targetLanguage`, and stores the result on `event._translations[targetLanguage]`
 * as a parallel array to `_source` (only translated lines are populated; non-translated
 * lines are left as empty strings so the game engine can fall back to `_source`).
 *
 * If `targetLanguage` is falsy, "en", or "none", this function is a no-op.
 */
export async function translateChapterEvents(
  chapter: Chapter,
  targetLanguage: string | undefined | null
): Promise<void> {
  const logger = getCurrentLogger();

  if (!targetLanguage || targetLanguage === "en" || targetLanguage === "none") {
    logger.info(`translateChapterEvents: skipped (targetLanguage=${targetLanguage})`);
    return;
  }

  if (!chapter?.events || chapter.events.length === 0) {
    logger.info("translateChapterEvents: no events to translate");
    return;
  }

  const pending: PendingTranslation[] = [];

  for (let ei = 0; ei < chapter.events.length; ei++) {
    const event = chapter.events[ei];
    if (!event?._source || !Array.isArray(event._source)) continue;

    for (let ci = 0; ci < event._source.length; ci++) {
      const extracted = extractTextFromCommand(event._source[ci]);
      if (!extracted) continue;
      pending.push({
        eventIndex: ei,
        cmdIndex: ci,
        originalText: extracted.text,
      });
    }
  }

  if (pending.length === 0) {
    logger.info("translateChapterEvents: no translatable strings found");
    return;
  }

  logger.info(
    `translateChapterEvents: translating ${pending.length} strings to ${targetLanguage}`
  );

  // Preserve '|' (soft line breaks) by passing text as-is. translateStrings
  // only replaces '\n' with space, so '|' is safe.
  const originals = pending.map((p) => p.originalText);

  let translated: string[];
  try {
    translated = await translateStrings(originals, targetLanguage);
  } catch (err) {
    logger.error("translateChapterEvents: translateStrings failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return;
  }

  if (!translated || translated.length !== originals.length) {
    logger.error("translateChapterEvents: length mismatch from translateStrings", {
      expected: originals.length,
      got: translated?.length,
    });
    return;
  }

  // Write translations into _translations[targetLanguage] as a parallel array to _source.
  for (let i = 0; i < pending.length; i++) {
    const { eventIndex, cmdIndex, originalText } = pending[i];
    const event = chapter.events[eventIndex];
    const originalCmd = event._source[cmdIndex];
    const extracted = extractTextFromCommand(originalCmd);
    if (!extracted) continue;

    const translatedText = translated[i] && translated[i].trim()
      ? translated[i]
      : originalText;

    const translatedCmd = replaceTextInCommand(
      originalCmd,
      extracted.command,
      translatedText
    );

    if (!event._translations) {
      event._translations = {};
    }
    if (!event._translations[targetLanguage]) {
      // Initialize with empty strings for every _source entry.
      event._translations[targetLanguage] = new Array(event._source.length).fill("");
    }
    // Ensure array is long enough (defensive).
    while (event._translations[targetLanguage].length < event._source.length) {
      event._translations[targetLanguage].push("");
    }
    event._translations[targetLanguage][cmdIndex] = translatedCmd;
  }

  logger.info(
    `translateChapterEvents: wrote ${pending.length} translated commands into _translations["${targetLanguage}"]`
  );
}