import OpenAI from "openai";
import "jsr:@std/dotenv/load";

// Используем тот же локальный сервер, что и для LLM-генерации
const localClient = new OpenAI({
  baseURL: Deno.env.get("EMBEDDING_BASE_URL") ?? "http://127.0.0.1:5000/v1",
  apiKey: Deno.env.get("EMBEDDING_API_KEY") ?? "dummy-key-for-local-proxy",
});

// Модель для эмбеддингов. Большинство OpenAI-совместимых серверов поддерживают:
// - "text-embedding-ada-002" (1536 dim)
// - "text-embedding-3-small" (1536 dim)
// - "nomic-embed-text" (768 dim) — часто в локальных серверах
// - "bge-m3", "bge-large-en" — популярные open-source
// Поменяйте на ту, что реально доступна на вашем сервере
const DEFAULT_EMBEDDING_MODEL =
  Deno.env.get("EMBEDDING_MODEL") ?? "text-embedding-ada-002";

export interface CreateEmbeddingOptions {
  text: string;
  model?: string;
}

/**
 * Создаёт вектор-эмбеддинг для переданного текста.
 * Использует локальный OpenAI-совместимый сервер.
 */
export default async function createEmbedding({
  text,
  model,
}: CreateEmbeddingOptions): Promise<number[]> {
  const embeddingModel = model ?? DEFAULT_EMBEDDING_MODEL;

  try {
    const response = await localClient.embeddings.create({
      model: embeddingModel,
      input: text,
    });

    const embedding = response.data[0]?.embedding;
    if (!embedding || embedding.length === 0) {
      throw new Error("Empty embedding returned from server");
    }

    return embedding;
  } catch (error: any) {
    // Если сервер не поддерживает /v1/embeddings, пробуем fallback
    console.error(
      `[Embedding] Failed with model ${embeddingModel}: ${error?.message ?? error}`
    );
    throw error;
  }
}

// Тест
if (import.meta.main) {
  const text = "A brave knight with a shining sword";
  try {
    const embedding = await createEmbedding({ text });
    console.log("Embedding length:", embedding.length);
    console.log("First 5 values:", embedding.slice(0, 5));
  } catch (err) {
    console.error("Failed to create embedding:", err);
  }
}