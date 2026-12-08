import { AsyncLocalStorage } from "node:async_hooks";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getCurrentLogger } from "@/lib/current-logger.ts";

/**
 * Дисковый кэш LLM-вызовов уровня отдельного вызова.
 *
 * Зачем: раньше результат сохранялся один раз ПОСЛЕ всего genChapter, поэтому
 * падение на любом внутреннем батче (портреты, классы юнитов, нарратив)
 * обнуляло всю уже сделанную работу. Теперь каждый успешный вызов
 * generateStructuredData сразу пишется на диск, и повторный запуск с тем же
 * blueprint мгновенно проматывает всё, что уже посчитано.
 *
 * Неймспейс = (gameNid, chapterNumber, promptKey). promptKey включает
 * линейность, поэтому смена галки или правка концепта дают новый неймспейс.
 * После успешной записи главы неймспейс удаляется.
 */

export interface LlmCacheContext {
    gameNid: string;
    chapterNumber: number;
    promptKey: string;
}

const CACHE_ROOT = fileURLToPath(new URL("../../data/llm-cache/", import.meta.url));
const MAX_NAMESPACE_AGE_DAYS = 7;

const storage = new AsyncLocalStorage<LlmCacheContext>();

function safeSegment(value: string): string {
    return value.replace(/[^\w-]/g, "_");
}

async function sha256Hex(input: string): Promise<string> {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}

export function getLlmCacheContext(): LlmCacheContext | undefined {
    return storage.getStore();
}

async function namespaceDir(ctx: LlmCacheContext): Promise<string> {
    const promptHash = (await sha256Hex(ctx.promptKey)).slice(0, 16);
    return join(CACHE_ROOT, safeSegment(ctx.gameNid), `${ctx.chapterNumber}-${promptHash}`);
}

/** Удаляем протухшие неймспейсы, чтобы кэш не рос бесконечно. */
async function pruneOldNamespaces(): Promise<void> {
    const cutoff = Date.now() - MAX_NAMESPACE_AGE_DAYS * 24 * 60 * 60 * 1000;
    try {
        for await (const gameEntry of Deno.readDir(CACHE_ROOT)) {
            if (!gameEntry.isDirectory) continue;
            const gameDir = join(CACHE_ROOT, gameEntry.name);
            for await (const nsEntry of Deno.readDir(gameDir)) {
                if (!nsEntry.isDirectory) continue;
                const nsDir = join(gameDir, nsEntry.name);
                try {
                    const info = await Deno.stat(nsDir);
                    if (info.mtime && info.mtime.getTime() < cutoff) {
                        await Deno.remove(nsDir, { recursive: true });
                    }
                } catch {
                    // отдельный неймспейс не читается — пропускаем
                }
            }
        }
    } catch {
        // корня ещё нет — нормально
    }
}

/**
 * Выполняет fn в контексте кэша. Все LLM-вызовы внутри (на любой глубине
 * вложенности) автоматически получают кэширование.
 */
export async function runWithLlmCacheContext<T>(
    ctx: LlmCacheContext,
    fn: () => Promise<T>,
): Promise<T> {
    pruneOldNamespaces().catch(() => { });
    return await storage.run(ctx, fn);
}

/**
 * Путь к файлу кэша для конкретного вызова. null = контекста нет
 * (скрипты/тесты вне генерации главы) → кэширование выключено.
 */
export async function resolveLlmCacheFile(parts: {
    fnName: string;
    model: string;
    temperature: number;
    systemMessage: string;
    prompt: string;
}): Promise<string | null> {
    const ctx = getLlmCacheContext();
    if (!ctx) return null;
    try {
        const key = await sha256Hex(JSON.stringify(parts));
        const dir = await namespaceDir(ctx);
        return join(dir, `${parts.fnName.replace(/[^\w-]/g, "_")}-${key.slice(0, 32)}.json`);
    } catch {
        return null;
    }
}

export async function readCachedValue(file: string): Promise<{ ok: boolean; value?: unknown }> {
    try {
        const raw = await Deno.readTextFile(file);
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && "value" in parsed) {
            return { ok: true, value: (parsed as { value: unknown }).value };
        }
        return { ok: false };
    } catch {
        return { ok: false };
    }
}

/** Атомарная запись: tmp → rename. Никогда не бросает — кэш не должен ронять генерацию. */
export async function writeCachedValue(file: string, value: unknown): Promise<void> {
    const logger = getCurrentLogger();
    try {
        await Deno.mkdir(dirname(file), { recursive: true });
        const tmp = `${file}.tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        await Deno.writeTextFile(tmp, JSON.stringify({ savedAt: new Date().toISOString(), value }));
        await Deno.rename(tmp, file);
    } catch (err) {
        logger.warn("Failed to write LLM cache entry", {
            file,
            error: err instanceof Error ? err.message : String(err),
        });
    }
}

/** Сколько вызовов уже закэшировано — для лога/прогресса при возобновлении. */
export async function countCachedCalls(ctx: LlmCacheContext): Promise<number> {
    try {
        const dir = await namespaceDir(ctx);
        let count = 0;
        for await (const entry of Deno.readDir(dir)) {
            if (entry.isFile && entry.name.endsWith(".json")) count++;
        }
        return count;
    } catch {
        return 0;
    }
}

/** Вызывается после успешной записи главы — глава готова, кэш больше не нужен. */
export async function clearLlmCacheNamespace(ctx: LlmCacheContext): Promise<void> {
    const logger = getCurrentLogger();
    try {
        const dir = await namespaceDir(ctx);
        await Deno.remove(dir, { recursive: true });
        logger.info("Cleared LLM call cache namespace", { gameNid: ctx.gameNid, chapterNumber: ctx.chapterNumber });
    } catch {
        // нечего чистить
    }
}