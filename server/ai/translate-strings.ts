// server/ai/translate-strings.ts
import generateText from "@/ai/lib/generate-text.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

const CHUNK_SIZE = 30;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

/**
 * Пытаемся вытащить переводы из ответа модели.
 * Поддерживаем несколько форматов, потому что модель не всегда следует
 * инструкции "N::translation" буквально.
 */
function parseTranslations(response: string, expectedCount: number, logger: any): string[] {
  const parsed: string[] = new Array(expectedCount).fill("");
  const lines = response
    .split(/\r?\n/)
    .map((l) => l.replace(/^["'\s]+|["'\s]+$/g, ""))
    .filter((l) => l.length > 0);

  logger.info(`[parseTranslations] Got ${lines.length} lines from response`);

  // Формат 1 (основной): "N::translation"
  const colonRe = /^(\d+)\s*::\s*(.*)$/;
  // Формат 2: "N. translation" / "N) translation" / "N: translation" / "N - translation"
  const looseRe = /^(\d+)\s*[.):\-]\s+(.*)$/;

  let matched = 0;
  for (const line of lines) {
    const m = line.match(colonRe) ?? line.match(looseRe);
    if (!m) continue;
    const idx = parseInt(m[1], 10) - 1;
    if (idx >= 0 && idx < expectedCount && m[2].trim() !== "") {
      parsed[idx] = m[2].trim();
      matched++;
    }
  }

  logger.info(`[parseTranslations] Matched ${matched}/${expectedCount} translations`);

  if (matched > 0) return parsed;

  // Формат 3 (последняя надежда): модель вернула просто строки без нумерации.
  // Маппим по порядку, только если количество совпало.
  if (lines.length === expectedCount) {
    logger.info(`[parseTranslations] Fallback: mapping ${lines.length} lines by order`);
    return lines;
  }

  logger.warn(`[parseTranslations] No valid format found, returning originals`);
  return parsed;
}

async function translateChunk(
  strings: string[],
  targetLanguage: string,
  logger: ReturnType<typeof getCurrentLogger>,
  chunkIndex: number,
  totalChunks: number,
): Promise<string[]> {
  const systemMessage = `Pro game localizer. Translate English game dialogue strings into ${targetLanguage}.
Rules:
- Natural tone, keep the original style and character voice.
- Keep specifiers (%s, {name}), separators (|) and HTML tags intact.
- Keep numbers and proper names as-is unless an established translation exists.
- Output EXACTLY one line per input line, formatted as: N::translation
- Use the SAME numbering as the input. Do not merge, split, reorder or omit lines.
- No explanations, no markdown, no quotes around lines. Empty input = empty output.`;

  const userMessage = strings
    .map((s, i) => `${i + 1}::${s.replace(/\r?\n/g, " ")}`)
    .join("\n");

  logger.info(`[translateChunk ${chunkIndex + 1}/${totalChunks}] Sending ${strings.length} strings to LLM`);
  logger.debug(`[translateChunk ${chunkIndex + 1}/${totalChunks}] User message preview:\n${userMessage.slice(0, 500)}...`);

  let response: string;
  try {
    response = await generateText({
      systemMessage,
      userMessage,
      temperature: 0.2,
      model: "fast",
    });
  } catch (error) {
    logger.error(`[translateChunk ${chunkIndex + 1}/${totalChunks}] LLM call failed`, {
      error: error instanceof Error ? error.message : String(error),
    });
    return strings; // Возвращаем оригиналы при ошибке
  }

  logger.info(`[translateChunk ${chunkIndex + 1}/${totalChunks}] LLM response length: ${response.length} chars`);
  logger.debug(`[translateChunk ${chunkIndex + 1}/${totalChunks}] Raw response preview:\n${response.slice(0, 800)}...`);

  const parsed = parseTranslations(response, strings.length, logger);

  const translatedCount = parsed.filter((s) => s !== "").length;
  const fallbackCount = strings.length - translatedCount;

  if (translatedCount === 0) {
    logger.error(
      `[translateChunk ${chunkIndex + 1}/${totalChunks}] 0 translations parsed — response format unrecognized`,
      {
        expectedCount: strings.length,
        responseLength: response.length,
        responsePreview: response.slice(0, 400),
      },
    );
  } else {
    logger.info(
      `[translateChunk ${chunkIndex + 1}/${totalChunks}] ${translatedCount} translated, ${fallbackCount} fell back to English`,
    );
  }

  // Заполняем нераспарсенные оригиналом
  return parsed.map((value, i) => (value === "" ? strings[i] : value));
}

/**
 * Переводит массив строк батчами. Никогда не бросает исключение:
 * при любой ошибке возвращает оригинальные строки, чтобы пайплайн
 * главы продолжился на английском вместо падения.
 */
export async function translateStrings(
  strings: string[],
  targetLanguage: string,
): Promise<string[]> {
  const logger = getCurrentLogger();

  if (strings.length === 0) return [];

  logger.info(`[translateStrings] Starting translation of ${strings.length} strings to ${targetLanguage}`);

  const chunks = chunk(strings, CHUNK_SIZE);
  logger.info(`[translateStrings] Split into ${chunks.length} chunk(s) of max ${CHUNK_SIZE} strings each`);

  const result: string[] = [];

  for (let i = 0; i < chunks.length; i++) {
    try {
      const translated = await translateChunk(chunks[i], targetLanguage, logger, i, chunks.length);
      result.push(...translated);
    } catch (error) {
      // Падение одного чанка не должно ронять весь перевод —
      // остальные чанки продолжаем, этот оставляем на английском.
      logger.error(
        `[translateStrings] Chunk ${i + 1}/${chunks.length} failed — keeping English for these strings`,
        {
          error: error instanceof Error ? error.message : String(error),
          chunkSize: chunks[i].length,
        },
      );
      result.push(...chunks[i]);
    }
  }

  // Защита от рассинхрона длины
  if (result.length !== strings.length) {
    logger.warn(
      `[translateStrings] Length mismatch: got ${result.length}, expected ${strings.length} — returning originals`,
    );
    return strings;
  }

  const actuallyTranslated = result.filter((v, i) => v !== strings[i]).length;
  logger.info(
    `[translateStrings] Done: ${actuallyTranslated}/${strings.length} strings translated`,
  );

  return result;
}