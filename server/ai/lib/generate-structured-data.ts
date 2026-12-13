import { getCurrentLogger } from "@/lib/current-logger.ts";
import {
  readCachedValue,
  resolveLlmCacheFile,
  writeCachedValue,
} from "@/ai/lib/llm-call-cache.ts";
import OpenAI from "openai";
import "jsr:@std/dotenv/load";
import { z, ZodSchema } from "zod";

export type ModelType = "nano" | "fast" | "strong";

const localClient = new OpenAI({
  baseURL: "http://127.0.0.1:5000/v1",
  apiKey: "dummy-key-for-local-proxy",
});

export class FreeTierExceededError extends Error {
  public status?: number;
  public providerCode?: string;
  constructor(message: string, opts?: { status?: number; providerCode?: string }) {
    super(message);
    this.name = "FreeTierExceededError";
    this.status = opts?.status;
    this.providerCode = opts?.providerCode;
  }
}

function isQuotaError(err: any): boolean {
  const status = err?.status ?? err?.statusCode ?? err?.response?.status ?? err?.cause?.status;
  const msg = (err?.message ?? "").toString();
  if (status === 429) return true;
  if (/quota|exceed|exhausted|check\s*quota|out of free tier/i.test(msg)) return true;
  return false;
}

// ============================================================================
// 🆕 NULL-SALVAGE. LLM (особенно deepseek через прокси) любит ставить null в
// опциональные поля: "note": null у covered conceptBeats вместо отсутствия
// ключа. Zod `.optional()` принимает undefined/отсутствие ключа, но НЕ null
// → строгий parse падает на всех 3 попытках, хотя содержимое валидное.
//
// Стратегия: сначала строгий parse (семантика не меняется). Если он упал —
// вырезаем null-значения КЛЮЧЕЙ объектов (null → ключ опущен) и парсим ещё
// раз ТОЙ ЖЕ исходной схемой. Результат принимается только если схема прошла:
//  - обязательные nullable-поля (например UnitData.variant: string | null)
//    после вырезания parse не пройдут → вернётся исходная ошибка;
//  - элементы массивов НЕ трогаем: длины и порядок критичны (параллельные
//    массивы переводов сопоставляются по индексу).
// ============================================================================
function stripNullFieldsDeep(input: unknown): { value: unknown; removed: number } {
  let removed = 0;
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      return node.map((el) => walk(el));
    }
    if (node !== null && typeof node === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
        if (val === null) {
          removed++;
          continue;
        }
        out[key] = walk(val);
      }
      return out;
    }
    return node;
  };
  return { value: walk(input), removed };
}

function parseWithNullSalvage<T>(
  schema: ZodSchema<T>,
  raw: unknown,
  fnName: string,
  logger: ReturnType<typeof getCurrentLogger>,
): T {
  try {
    return schema.parse(raw);
  } catch (strictError) {
    const { value, removed } = stripNullFieldsDeep(raw);
    if (removed > 0) {
      try {
        const salvaged = schema.parse(value);
        logger.warn(
          `[generateStructuredData: ${fnName}] LLM returned null for ${removed} optional field(s) — normalized to omitted keys`,
          { removed_null_fields: removed },
        );
        return salvaged;
      } catch {
        // Вырезание null не помогло — проблема реальная, кидаем исходную ошибку.
      }
    }
    throw strictError;
  }
}

// ============================================================================
// 🆕 IN-FLIGHT DEDUP: идентичный вызов (fnName + модель + температура +
// systemMessage + prompt), который уже летит в LLM, не порождает второй
// HTTP-запрос — второй вызывающий присоединяется к тому же промису.
// Запись живёт только до settle (успех/ошибка) — утечки памяти нет;
// последовательные повторы внутри генерации гасит дисковый per-call кэш.
// ============================================================================
const inFlightCalls = new Map<string, Promise<unknown>>();

async function buildCallKey(parts: Record<string, unknown>): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(parts));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export default async function generateStructuredData<T>({
  fnName, schema, systemMessage, prompt, temperature, model = "fast", logResults = true,
}: {
  fnName: string; schema: ZodSchema<T>; systemMessage: string; prompt?: string;
  temperature?: number; model?: ModelType; logResults?: boolean;
}): Promise<T> {
  const logger = getCurrentLogger();
  const startTime = performance.now();

  // Надежная генерация JSON-схемы для промпта
  let schemaInstruction = "";
  try {
    let jsonSchema: any = null;

    // Попытка 1: Zod v4 standalone function
    try {
      const zodModule = await import("zod");
      if (typeof (zodModule as any).toJSONSchema === "function") {
        jsonSchema = (zodModule as any).toJSONSchema(schema);
      }
    } catch (_) {}

    // Попытка 2: Zod v4 method on z
    if (!jsonSchema && typeof (z as any).toJSONSchema === "function") {
      jsonSchema = (z as any).toJSONSchema(schema);
    }

    // Попытка 3: Fallback для ZodObject (извлекаем shape вручную)
    if (!jsonSchema && (schema as any).shape) {
      const shape = (schema as any).shape;
      const properties: Record<string, any> = {};
      for (const key of Object.keys(shape)) {
        const field = shape[key];
        const typeName = field?._def?.typeName || "ZodString";
        properties[key] = { type: typeName.replace("Zod", "").toLowerCase() };
      }
      jsonSchema = { type: "object", properties, required: Object.keys(shape) };
    }

    if (jsonSchema) {
      schemaInstruction = `\n\n=== RESPONSE FORMAT (STRICT) ===\nYou MUST respond with a valid JSON object that STRICTLY follows this JSON Schema:\n${JSON.stringify(jsonSchema, null, 2)}\n\nCRITICAL INSTRUCTIONS:\n1. Use the EXACT property names (keys) defined in the schema (e.g., use "worldName", NOT "World Name" or "world_name").\n2. All keys MUST be in camelCase exactly as shown in the schema.\n3. Do NOT use markdown code blocks (no \`\`\`json). Return ONLY the raw JSON object.\n4. If an optional field has no value, OMIT the key entirely — do NOT set it to null. Use null ONLY where the schema explicitly allows the "null" type.\n5. Never omit REQUIRED keys. If a required array has no items, return [] (an empty array) — not null and not a missing key.\n=== END RESPONSE FORMAT ===\n`;
    } else {
       schemaInstruction = `\n\n=== RESPONSE FORMAT (STRICT) ===\nYou MUST respond with a valid JSON object. Use strict camelCase for all keys (e.g. "worldName", not "World Name"). Optional fields with no value must be OMITTED, not set to null. Required keys must always be present; empty required arrays are []. Do NOT use markdown code blocks. Return ONLY the raw JSON object.\n=== END RESPONSE FORMAT ===\n`;
    }
  } catch (e) {
    logger.warn("Failed to generate JSON schema for prompt", { error: e });
  }

  const fullSystemMessage = systemMessage + schemaInstruction;

  // 🆕 Дедуп идентичных параллельных вызовов до похода в LLM/кэш.
  const dedupKey = await buildCallKey({
    fnName,
    model,
    temperature: temperature ?? 1,
    systemMessage: fullSystemMessage,
    prompt: prompt ?? "",
  });

  const alreadyRunning = inFlightCalls.get(dedupKey);
  if (alreadyRunning) {
    logResults && logger.info(`[generateStructuredData: ${fnName}] Identical call already in flight — joining it instead of a new LLM request`);
    return (await alreadyRunning) as T;
  }

  const execute = async (): Promise<T> => {
    let lastError: unknown;

    // ============================================================================
    // Чекпоинт уровня вызова: если этот exact вызов уже отработал в рамках
    // текущей генерации главы — берём результат с диска и не ходим в LLM.
    // Ключ включает схему (через fullSystemMessage), промпт, модель, температуру.
    // Вне контекста генерации главы resolveLlmCacheFile вернёт null.
    // ============================================================================
    const cacheFile = await resolveLlmCacheFile({
      fnName,
      model,
      temperature: temperature ?? 1,
      systemMessage: fullSystemMessage,
      prompt: prompt ?? "",
    });

    if (cacheFile) {
      const cached = await readCachedValue(cacheFile);
      if (cached.ok) {
        try {
          const cachedResult = parseWithNullSalvage(schema, cached.value, fnName, logger);
          logResults && logger.info(`[generateStructuredData: ${fnName}] Resumed from cache — skipping LLM call`);
          return cachedResult;
        } catch (err) {
          // Битый/устаревший кэш не должен ломать пайплайн — просто генерим заново
          logger.warn(`[generateStructuredData: ${fnName}] Cached result failed schema validation — regenerating`, {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    // attemptStartTime объявлена ЗДЕСЬ, чтобы была видна и в try, и в catch
    let attemptStartTime = 0;
    // 🆕 Коррекционный ретрай: текст ошибки валидации уезжает в следующий
    // attempt, вместо слепого повтора того же запроса.
    let validationHint = "";

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        attemptStartTime = performance.now();

        const userContent = (prompt || "no prompt provided") + (validationHint
          ? `\n\nPREVIOUS RESPONSE FAILED VALIDATION — FIX EXACTLY THESE PROBLEMS:\n${validationHint}\n\nReturn the FULL corrected JSON object. Keep all valid content identical. Never omit required keys: use [] for empty required arrays.`
          : "");

        const response = await localClient.chat.completions.create({
          model: "deepseek",
          messages: [
            { role: "system", content: fullSystemMessage },
            { role: "user", content: userContent }
          ],
          temperature: temperature ?? 1,
          response_format: { type: "json_object" }
        });

        const rawText = response.choices[0]?.message?.content || "";
        const parsedJson = JSON.parse(rawText);
        const result = parseWithNullSalvage(schema, parsedJson, fnName, logger);

        // Сохраняем СРАЗУ после успеха — до того, как упадёт соседняя ветка
        if (cacheFile) {
          await writeCachedValue(cacheFile, result);
        }

        const attemptDuration = performance.now() - attemptStartTime;
        logResults && logger.debug(`[generateStructuredData: ${fnName}] Attempt ${attempt} succeeded`, { result, duration_ms: Math.round(attemptDuration) });
        const totalDuration = performance.now() - startTime;
        logResults && logger.info(`[generateStructuredData: ${fnName}] Total execution completed successfully`, { attempts: attempt, duration_ms: Math.round(totalDuration) });
        return result;
      } catch (error: any) {
        const attemptDuration = performance.now() - attemptStartTime;

        if (isQuotaError(error)) {
          const status = error?.status ?? 429;
          const message = `Quota exhausted (HTTP ${status}).`;
          logResults && logger.error(`[generateStructuredData: ${fnName}] Quota exhausted`, { status, attempt, duration_ms: Math.round(attemptDuration) });
          if (attempt < 3) {
            const waitMs = 60_000;
            logResults && logger.warn(`[generateStructuredData: ${fnName}] Waiting ${waitMs / 1000}s before retry #${attempt + 1}`, { next_attempt: attempt + 1, wait_ms: waitMs });
            await new Promise((resolve) => setTimeout(resolve, waitMs));
            continue;
          }
          throw new FreeTierExceededError(message, { status });
        }

        // 🆕 Ошибка вывода модели (Zod / битый JSON) → следующий ретрай
        // несёт текст ошибки и просит исправить ровно её.
        const isModelOutputError =
          error instanceof SyntaxError ||
          String(error?.name ?? "").includes("Zod") ||
          /expected|invalid|required/i.test(String(error?.message ?? ""));
        if (isModelOutputError) {
          validationHint = String(error?.message ?? error).slice(0, 2000);
        }

        logResults && logger.warn(`[generateStructuredData: ${fnName}] Attempt ${attempt} failed`, { errorMessage: error.message, duration_ms: Math.round(attemptDuration) });
        lastError = error;
        if (attempt < 3) continue;

        const totalDuration = performance.now() - startTime;
        const message = `[generateStructuredData: ${fnName}] All 3 attempts failed: ${String(error.message || error)}`;
        logResults && logger.error(`[generateStructuredData: ${fnName}] All 3 attempts failed`, { error: error.message, duration_ms: Math.round(totalDuration) });
        throw new Error(message);
      }
    }
    throw new Error("[generateStructuredData] This should never happen.");
  };

  const run = execute();
  inFlightCalls.set(dedupKey, run);
  try {
    return await run;
  } finally {
    inFlightCalls.delete(dedupKey);
  }
}

if (import.meta.main) {
  const schema = z.object({ name: z.string(), age: z.number() });
  generateStructuredData({ fnName: "generatePerson", schema, systemMessage: "Generate a person object" }).then((res) => console.log(res));
}