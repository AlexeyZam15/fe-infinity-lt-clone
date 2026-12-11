// server/ai/translate-strings.ts
import generateText from "@/ai/lib/generate-text.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

// Бюджет чанка. Раньше резали по 30 строк независимо от длины — для коротких
// UI-строк это давало десяток почти пустых запросов. Теперь режем по объёму
// текста с потолком по количеству строк (чтобы нумерация N:: оставалась надёжной).
const DEFAULT_MAX_CHARS = 8000;
const DEFAULT_MAX_COUNT = 120;

export interface TranslateStringsOptions {
  maxChars?: number;
  maxCount?: number;
}

// ============================================================================
// 🆕 Guard «не переводить уже переведённое».
// events.json хранит перевод прямо в _source (движок исполняет его), поэтому
// при повторном Translate экстрактор может подать уже русские строки как
// «английские». Для кириллических целевых языков строка, уже содержащая
// кириллицу, считается готовым переводом и пропускается без LLM.
// ============================================================================
const CYRILLIC_TARGET_LANGS = new Set(["ru", "uk", "bg", "be", "sr", "mk"]);

function baseLang(lang: string): string {
  return lang.toLowerCase().split(/[_-]/)[0];
}

function hasCyrillic(s: string): boolean {
  return /[\u0400-\u04FF]/.test(s);
}

function isAlreadyInTargetLanguage(s: string, targetLanguage: string): boolean {
  if (CYRILLIC_TARGET_LANGS.has(baseLang(targetLanguage))) {
    return hasCyrillic(s);
  }
  // Для не-кириллических целей надёжно определить «уже переведено» по скрипту
  // нельзя — переводим как обычно.
  return false;
}

function chunkByBudget(strings: string[], maxChars: number, maxCount: number): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentChars = 0;
  for (const s of strings) {
    // +8 — накладные расходы на "N::" и перевод строки
    const cost = s.length + 8;
    if (current.length > 0 && (current.length >= maxCount || currentChars + cost > maxChars)) {
      chunks.push(current);
      current = [];
      currentChars = 0;
    }
    current.push(s);
    currentChars += cost;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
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
  const systemMessage = `Pro game localizer. Translate English game strings into ${targetLanguage}.
Rules:
- Natural tone, keep the original style and character voice.
- UI labels must stay SHORT (they are rendered in a fixed-width pixel font).
- Keep specifiers (%s, {name}), separators (|) and HTML tags intact.
- Keep numbers and proper names as-is unless an established translation exists.
- Output EXACTLY one line per input line, formatted as: N::translation
- Use the SAME numbering as the input. Do not merge, split, reorder or omit lines.
- No explanations, no markdown, no quotes around lines. Empty input = empty output.`;

  const userMessage = strings
    .map((s, i) => `${i + 1}::${s.replace(/\r?\n/g, " ")}`)
    .join("\n");

  logger.info(
    `[translateChunk ${chunkIndex + 1}/${totalChunks}] Sending ${strings.length} strings (~${userMessage.length} chars) to LLM`,
  );
  logger.debug(
    `[translateChunk ${chunkIndex + 1}/${totalChunks}] User message preview:\n${userMessage.slice(0, 500)}...`,
  );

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

  logger.info(
    `[translateChunk ${chunkIndex + 1}/${totalChunks}] LLM response length: ${response.length} chars`,
  );
  logger.debug(
    `[translateChunk ${chunkIndex + 1}/${totalChunks}] Raw response preview:\n${response.slice(0, 800)}...`,
  );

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
 *
 * Оптимизации:
 * - guard «уже переведено»: строки на целевом кириллическом языке пропускаются;
 * - дедупликация (одинаковые строки переводятся один раз);
 * - чанки по бюджету символов, а не по фиксированному числу строк.
 */
export async function translateStrings(
  strings: string[],
  targetLanguage: string,
  options: TranslateStringsOptions = {},
): Promise<string[]> {
  const logger = getCurrentLogger();
  if (strings.length === 0) return [];

  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const maxCount = options.maxCount ?? DEFAULT_MAX_COUNT;

  logger.info(`[translateStrings] Starting translation of ${strings.length} strings to ${targetLanguage}`);

  // Дедупликация: переводим только уникальные непустые строки, которые ещё НЕ
  // на целевом языке. Уже переведённые не попадают в unique → при разворачивании
  // обратно вернутся как есть (indexOf.get(s) === undefined → s).
  const unique: string[] = [];
  const indexOf = new Map<string, number>();
  let skippedAlreadyTranslated = 0;
  for (const s of strings) {
    if (s.trim() === "") continue;
    if (isAlreadyInTargetLanguage(s, targetLanguage)) {
      skippedAlreadyTranslated++;
      continue;
    }
    if (!indexOf.has(s)) {
      indexOf.set(s, unique.length);
      unique.push(s);
    }
  }

  if (skippedAlreadyTranslated > 0) {
    logger.info(
      `[translateStrings] Skipped ${skippedAlreadyTranslated} string(s) already in ${targetLanguage} — no LLM call for them`,
    );
  }

  if (unique.length === 0) {
    logger.info("[translateStrings] Nothing to translate (all strings empty or already in target language)");
    return [...strings];
  }

  if (unique.length < strings.length) {
    logger.info(`[translateStrings] Deduplicated: ${strings.length} -> ${unique.length} unique strings`);
  }

  const chunks = chunkByBudget(unique, maxChars, maxCount);
  logger.info(
    `[translateStrings] Split into ${chunks.length} chunk(s) (budget ${maxChars} chars / ${maxCount} strings per chunk)`,
  );

  const translatedUnique: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    try {
      const translated = await translateChunk(chunks[i], targetLanguage, logger, i, chunks.length);
      translatedUnique.push(...translated);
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
      translatedUnique.push(...chunks[i]);
    }
  }

  // Защита от рассинхрона длины
  if (translatedUnique.length !== unique.length) {
    logger.warn(
      `[translateStrings] Length mismatch: got ${translatedUnique.length}, expected ${unique.length} — returning originals`,
    );
    return [...strings];
  }

  // Разворачиваем обратно в исходный порядок/длину (включая пустые строки и
  // уже переведённые — они не попали в indexOf и вернутся как есть).
  const result = strings.map((s) => {
    const idx = indexOf.get(s);
    return idx === undefined ? s : translatedUnique[idx];
  });

  const actuallyTranslated = result.filter((v, i) => v !== strings[i]).length;
  logger.info(
    `[translateStrings] Done: ${actuallyTranslated}/${strings.length} strings translated in ${chunks.length} LLM call(s)`,
  );
  return result;
}