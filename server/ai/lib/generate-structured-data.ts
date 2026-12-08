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

export default async function generateStructuredData<T>({
  fnName, schema, systemMessage, prompt, temperature, model = "fast", logResults = true,
}: {
  fnName: string; schema: ZodSchema<T>; systemMessage: string; prompt?: string;
  temperature?: number; model?: ModelType; logResults?: boolean;
}): Promise<T> {
  const logger = getCurrentLogger();
  let lastError: unknown;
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
      schemaInstruction = `\n\n=== RESPONSE FORMAT (STRICT) ===\nYou MUST respond with a valid JSON object that STRICTLY follows this JSON Schema:\n${JSON.stringify(jsonSchema, null, 2)}\n\nCRITICAL INSTRUCTIONS:\n1. Use the EXACT property names (keys) defined in the schema (e.g., use "worldName", NOT "World Name" or "world_name").\n2. All keys MUST be in camelCase exactly as shown in the schema.\n3. Do NOT use markdown code blocks (no \`\`\`json). Return ONLY the raw JSON object.\n=== END RESPONSE FORMAT ===\n`;
    } else {
       schemaInstruction = `\n\n=== RESPONSE FORMAT (STRICT) ===\nYou MUST respond with a valid JSON object. Use strict camelCase for all keys (e.g. "worldName", not "World Name"). Do NOT use markdown code blocks. Return ONLY the raw JSON object.\n=== END RESPONSE FORMAT ===\n`;
    }
  } catch (e) {
    logger.warn("Failed to generate JSON schema for prompt", { error: e });
  }

  const fullSystemMessage = systemMessage + schemaInstruction;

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
        const cachedResult = schema.parse(cached.value);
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

  try {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        attemptStartTime = performance.now();

        const response = await localClient.chat.completions.create({
          model: "deepseek",
          messages: [
            { role: "system", content: fullSystemMessage },
            { role: "user", content: prompt || "no prompt provided" }
          ],
          temperature: temperature ?? 1,
          response_format: { type: "json_object" }
        });

        const rawText = response.choices[0]?.message?.content || "";
        const parsedJson = JSON.parse(rawText);
        const result = schema.parse(parsedJson);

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
  } finally {}
}

if (import.meta.main) {
  const schema = z.object({ name: z.string(), age: z.number() });
  generateStructuredData({ fnName: "generatePerson", schema, systemMessage: "Generate a person object" }).then((res) => console.log(res));
}