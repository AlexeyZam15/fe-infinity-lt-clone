import { getCurrentLogger } from "@/lib/current-logger.ts";

export type KlassRole = "civilian" | "boss" | "combat";

// Предпочтения для фоллбэка: первый существующий в проекте класс из списка.
const FALLBACK_PREFERENCES: Record<KlassRole, string[]> = {
  civilian: ["Citizen", "Recruit", "Soldier", "Fighter"],
  boss: ["General", "Hero", "Warrior", "Berserker", "Fighter", "Mercenary", "Cavalier", "Knight", "Brigand", "Archer"],
  combat: ["Fighter", "Mercenary", "Cavalier", "Brigand", "Archer", "Knight", "Soldier", "Myrmidon", "Mage", "Shaman"],
};

function normalize(nid: string): string {
  return nid.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Гарантирует, что итоговый klass — существующий nid из classes.json проекта.
 * Шаги: точное совпадение -> нормализованное (регистр/пробелы/подчёркивания)
 * -> фоллбэк по роли из существующих -> первый валидный класс.
 * Если whitelist пуст (проект не передан / classes.json не читается),
 * возвращаем кандидата как есть (best-effort).
 */
export function resolveKlassNid(
  candidate: string | undefined | null,
  validNids: string[],
  opts: { role?: KlassRole; unitName?: string } = {},
): string {
  const logger = getCurrentLogger();
  const role = opts.role ?? "combat";
  const label = opts.unitName ? ` for ${opts.unitName}` : "";

  if (!validNids || validNids.length === 0) {
    return candidate ?? FALLBACK_PREFERENCES[role][0];
  }

  const cand = candidate ?? "";

  // 1. Точное совпадение
  if (validNids.includes(cand)) return cand;

  // 2. Нормализованное совпадение
  const norm = normalize(cand);
  if (norm) {
    const match = validNids.find((v) => normalize(v) === norm);
    if (match) {
      if (match !== cand) {
        logger.info(`[resolve-klass] Normalized class${label}: "${cand}" -> "${match}"`);
      }
      return match;
    }
  }

  // 3. Фоллбэк по роли среди существующих классов
  for (const pref of FALLBACK_PREFERENCES[role]) {
    if (validNids.includes(pref)) {
      logger.warn(`[resolve-klass] Unknown class "${cand}"${label} -> fallback "${pref}" (role=${role})`);
      return pref;
    }
  }

  // 4. Крайний случай: первый существующий класс
  const last = validNids[0];
  logger.warn(`[resolve-klass] Unknown class "${cand}"${label} -> fallback "${last}" (first available)`);
  return last;
}