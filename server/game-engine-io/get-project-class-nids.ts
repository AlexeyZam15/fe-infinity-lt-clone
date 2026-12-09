import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

// Кэш списка валидных классов по проекту. classes.json не меняется во время
// генерации, поэтому читаем один раз на проект.
const cache = new Map<string, string[]>();

/**
 * Источник правды по классам — game_data/classes.json конкретного проекта.
 * Возвращает массив nid'ов. При ошибке чтения возвращает [] (валидация
 * в этом случае best-effort: кандидат остаётся как есть).
 */
export async function getProjectClassNids(
  projectNameEndingInDotLtProj: string,
): Promise<string[]> {
  const cached = cache.get(projectNameEndingInDotLtProj);
  if (cached) return cached;

  const logger = getCurrentLogger();
  const filePath = getPathWithinLtMaker(
    `${projectNameEndingInDotLtProj}/game_data/classes.json`,
  );

  try {
    const raw = await Deno.readTextFile(filePath);
    const parsed = JSON.parse(raw);
    const nids = (Array.isArray(parsed) ? parsed : [])
      .map((c: any) => (typeof c?.nid === "string" ? c.nid : null))
      .filter((n: string | null): n is string => !!n);
    cache.set(projectNameEndingInDotLtProj, nids);
    logger.info(`[classes] Loaded ${nids.length} class nids from ${projectNameEndingInDotLtProj}`);
    return nids;
  } catch (err) {
    logger.warn(`[classes] Cannot read classes.json for ${projectNameEndingInDotLtProj}: ${String(err)}`);
    cache.set(projectNameEndingInDotLtProj, []);
    return [];
  }
}