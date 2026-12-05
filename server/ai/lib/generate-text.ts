import { getCurrentLogger } from "@/lib/current-logger.ts";
import OpenAI from "openai";
import "jsr:@std/dotenv/load";

const localClient = new OpenAI({
  baseURL: "http://127.0.0.1:5000/v1",
  apiKey: "dummy-key-for-local-proxy",
});

export type ModelType = "nano" | "fast" | "strong";

/**
 * Simple plain-text LLM call. Unlike generateStructuredData, does NOT require JSON schema.
 * Used for translations, freeform text generation, etc.
 *
 * Retries up to 3 times on transient errors.
 */
export default async function generateText({
  systemMessage,
  userMessage,
  temperature = 0.3,
  model = "fast",
  maxRetries = 3,
}: {
  systemMessage: string;
  userMessage: string;
  temperature?: number;
  model?: ModelType;
  maxRetries?: number;
}): Promise<string> {
  const logger = getCurrentLogger();
  const startTime = performance.now();

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await localClient.chat.completions.create({
        model: "deepseek",
        messages: [
          { role: "system", content: systemMessage },
          { role: "user", content: userMessage },
        ],
        temperature,
      });

      const text = response.choices[0]?.message?.content ?? "";
      const duration = performance.now() - startTime;
      logger.debug(`[generateText] Completed in ${Math.round(duration)}ms`);
      return text;
    } catch (error: unknown) {
      const err = error as { message?: string; status?: number };
      lastError = error;
      const attemptDuration = performance.now() - startTime;
      logger.warn(
        `[generateText] Attempt ${attempt}/${maxRetries} failed`,
        {
          errorMessage: err?.message ?? String(error),
          status: err?.status,
          duration_ms: Math.round(attemptDuration),
        }
      );
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 2000 * attempt));
      }
    }
  }

  const totalDuration = performance.now() - startTime;
  const message = `[generateText] All ${maxRetries} attempts failed: ${
    (lastError as { message?: string })?.message ?? String(lastError)
  }`;
  logger.error(message, { duration_ms: Math.round(totalDuration) });
  throw new Error(message);
}