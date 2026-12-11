// server/ai/translate-character-lore.ts
import { translateStrings } from "@/ai/translate-strings.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import type { Character } from "@/types/character/character.ts";
import type { CharacterIdea } from "@/ai/types/character-idea.ts";

// Поля лора, которые переводим для отображения. Имена (firstName/fullName)
// НЕ переводятся никогда. Канонические поля characterIdea не трогаются —
// перевод кладётся в отдельную display-only копию characterIdea_translated,
// поэтому фильтрация/группировка по gender/firstSeenAs продолжают работать.
const LORE_FIELDS = [
  "personality",
  "classDirection",
  "backstory",
  "physicalDescription",
  "inGameDescription",
  "deathQuote",
  "role",
  "description",
  "motivation",
  "gender",
  "age",
  "affinity",
  "firstSeenAs",
] as const;

/**
 * Переводит лор персонажей пакетно и мутирует characters, добавляя
 * characterIdea_translated (+ маркер языка).
 *
 * 🆕 Идемпотентность: поля, уже переведённые на ТОТ ЖЕ целевой язык,
 * пропускаются (не шлём английский канон в LLM повторно). Переводим только
 * недостающие поля; при смене языка — переводим заново. Возвращает число
 * персонажей, получивших НОВЫЕ переводы в этом вызове.
 */
export async function translateCharacterLore(
  characters: Character[],
  targetLanguage: string,
): Promise<number> {
  const logger = getCurrentLogger();
  if (!targetLanguage || targetLanguage === "en" || targetLanguage === "none") {
    return 0;
  }
  if (!characters || characters.length === 0) return 0;

  const entries: { charIndex: number; field: string; value: string }[] = [];
  let fullyCached = 0;

  characters.forEach((char, charIndex) => {
    const idea = char.characterIdea as unknown as Record<string, unknown>;
    if (!idea) return;
    const sameLang = char.characterIdea_translated_lang === targetLanguage;
    const existing = (char.characterIdea_translated ?? {}) as Record<string, unknown>;
    let missing = 0;
    for (const field of LORE_FIELDS) {
      const value = idea[field];
      if (typeof value !== "string" || value.trim() === "") continue;
      const prev = existing[field];
      // Уже переведено на тот же язык — пропускаем
      if (sameLang && typeof prev === "string" && prev.trim() !== "" && prev !== value) {
        continue;
      }
      missing++;
      entries.push({ charIndex, field, value });
    }
    if (missing === 0) fullyCached++;
  });

  if (fullyCached > 0) {
    logger.info(
      `[translate-character-lore] ${fullyCached} character(s) already translated to ${targetLanguage} — skipped`,
    );
  }
  if (entries.length === 0) {
    logger.info("[translate-character-lore] Nothing new to translate — no LLM call");
    return 0;
  }

  const translations = await translateStrings(
    entries.map((e) => e.value),
    targetLanguage,
  );

  // Мерджим с существующим переводом того же языка, чтобы не потерять поля,
  // которые уже были переведены ранее.
  const perCharacter = new Map<number, Record<string, string>>();
  const touched = new Set<number>();
  const getObj = (ci: number): Record<string, string> => {
    let o = perCharacter.get(ci);
    if (!o) {
      const ch = characters[ci];
      o =
        ch.characterIdea_translated_lang === targetLanguage && ch.characterIdea_translated
          ? { ...(ch.characterIdea_translated as Record<string, string>) }
          : {};
      perCharacter.set(ci, o);
    }
    return o;
  };

  entries.forEach((entry, i) => {
    const translated = translations[i];
    if (!translated || translated === entry.value) return;
    getObj(entry.charIndex)[entry.field] = translated;
    touched.add(entry.charIndex);
  });

  for (const ci of touched) {
    characters[ci].characterIdea_translated = perCharacter.get(ci)! as Partial<CharacterIdea>;
    characters[ci].characterIdea_translated_lang = targetLanguage;
  }

  logger.info(
    `[translate-character-lore] Translated lore for ${touched.size} character(s) to ${targetLanguage}`,
  );
  return touched.size;
}