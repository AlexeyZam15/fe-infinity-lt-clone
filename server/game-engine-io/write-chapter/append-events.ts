import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { Event } from "../../types/events/event.ts";
import readOrCreateJSON from "@/game-engine-io/read-or-create-json.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

// Языки с кириллическим письмом: для них можно надёжно отличить перевод
// от английского канона по содержимому, а не по имени поля.
const CYRILLIC_LANGS = new Set(["ru", "uk", "bg", "be", "sr", "mk"]);

function baseLang(lang: string): string {
  return lang.toLowerCase().split(/[-_]/)[0];
}

function hasCyrillic(lines: string[]): boolean {
  return lines.some((l) => /[Ѐ-ӿ]/.test(l));
}

function isEnglish(lines: string[]): boolean {
  return lines.some((l) => /[A-Za-z]/.test(l)) && !hasCyrillic(lines);
}

export async function appendEvents({
  projectNameEndingInDotLtProj,
  newEvents,
  targetLanguage,
}: {
  projectNameEndingInDotLtProj: string;
  newEvents: Partial<Event>[];
  targetLanguage?: string;
}): Promise<void> {
  const logger = getCurrentLogger();
  const filePath = getPathWithinLtMaker(
    `${projectNameEndingInDotLtProj}/game_data/events.json`
  );

  const defaultEvent: Omit<Event, "name" | "trigger" | "level_nid"> = {
    condition: "True",
    commands: [],
    only_once: false,
    priority: 20,
    _source: [],
  };

  let appliedTranslations = 0;

  const validatedEvents = newEvents.map((event) => {
    if (!event.name || !event.trigger) {
      throw new Error("Each event requires name, trigger, and level_nid");
    }

    const merged = {
      ...defaultEvent,
      name: event.name,
      trigger: event.trigger,
      level_nid: event.level_nid ?? null,
      ...event,
    } satisfies Event;

    // Движок исполняет именно _source. Раньше мы слепо доверяли
    // _translations[lang] и _source_original, но при инверсии полей
    // (канон=RU, "перевод"=EN) в _source уезжал английский и диалоги
    // оставались непереведёнными. Теперь для кириллических языков выбираем
    // русскую/английскую версию ПО СОДЕРЖИМОМУ, а не по имени поля.
    const translated =
      targetLanguage && merged._translations
        ? merged._translations[targetLanguage]
        : undefined;

    let sourceOut: string[] | undefined;
    let originalOut: string[] | undefined;
    let translationOut: string[] | undefined;

    if (targetLanguage && CYRILLIC_LANGS.has(baseLang(targetLanguage))) {
      const candidates = [
        merged._source,
        merged._source_original,
        translated,
      ].filter((c): c is string[] => Array.isArray(c) && c.length > 0);
      const ru = candidates.find(hasCyrillic);
      const en = candidates.find(isEnglish);
      if (ru && en) {
        sourceOut = ru;
        originalOut = en;
        translationOut = ru;
      }
    }

    if (!sourceOut && translated && translated.length > 0) {
      // Неконтентный фоллбэк (не кириллический язык): доверяем полям.
      sourceOut = translated;
      originalOut = merged._source_original ?? merged._source;
      translationOut = translated;
    }

    if (sourceOut && originalOut) {
      appliedTranslations++;
      return {
        ...merged,
        _source_original: originalOut,
        _source: sourceOut,
        _translations: {
          ...(merged._translations ?? {}),
          [targetLanguage as string]: translationOut ?? sourceOut,
        },
      } satisfies Event;
    }

    return merged;
  });

  if (appliedTranslations > 0) {
    logger.info(
      `[append-events] Applied "${targetLanguage}" translation to _source for ${appliedTranslations} event(s)`
    );
  }

  const [events, wasFallback] = await readOrCreateJSON<Event[]>(
    filePath,
    validatedEvents,
    projectNameEndingInDotLtProj
  );

  if (wasFallback) {
    return;
  }

  events.push(...validatedEvents);
  await Deno.writeTextFile(filePath, JSON.stringify(events, null, 2));
}

if (import.meta.main) {
  appendEvents({
    projectNameEndingInDotLtProj: "_test.ltproj",
    newEvents: [
      { name: "Test Event", trigger: "level_start", level_nid: "test" },
    ],
  }).then(() => {
    console.log("Appended events successfully.");
  });
}