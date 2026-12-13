import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { Event } from "../../types/events/event.ts";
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

function nonEmpty(c: unknown): c is string[] {
  return Array.isArray(c) && c.length > 0;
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
  let preservedCanon = 0;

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

    // Движок исполняет именно _source. Канон и перевод определяем
    // ПО СОДЕРЖИМОМУ (кириллица/латиница), а не по имени поля — это
    // само-лечит инверсию полей от старых багов.
    const translated =
      targetLanguage && merged._translations
        ? merged._translations[targetLanguage]
        : undefined;

    const candidates = [
      merged._source,
      merged._source_original,
      translated,
    ].filter(nonEmpty);

    const ru = candidates.find(hasCyrillic);
    const en = candidates.find(isEnglish);

    const isCyrillicTarget =
      !!targetLanguage && CYRILLIC_LANGS.has(baseLang(targetLanguage));

    let sourceOut: string[] | undefined;
    let originalOut: string[] | undefined;
    let translationOut: string[] | undefined;

    if (isCyrillicTarget && ru && en) {
      sourceOut = ru;
      originalOut = en;
      translationOut = ru;
    } else if (nonEmpty(translated)) {
      // Неконтентный фоллбэк (не кириллический язык): доверяем полям.
      sourceOut = translated;
      originalOut = en ?? merged._source_original ?? merged._source;
      translationOut = translated;
    } else {
      // 🆕 Перевода нет (не запрошен или упал) — канон ВСЁ РАВНО сохраняем.
      // Раньше _source_original писался только внутри ветки с переводом,
      // поэтому при сбое перевода английский канон терялся безвозвратно.
      sourceOut = merged._source;
      originalOut = en;
    }

    const out: Event = { ...merged };

    if (nonEmpty(sourceOut)) out._source = sourceOut;

    // Канон никогда не может быть кириллическим.
    if (nonEmpty(originalOut) && !hasCyrillic(originalOut)) {
      const changed =
        JSON.stringify(merged._source_original ?? null) !==
        JSON.stringify(originalOut);
      out._source_original = originalOut;
      if (changed) preservedCanon++;
    }

    if (nonEmpty(translationOut) && targetLanguage) {
      out._translations = {
        ...(merged._translations ?? {}),
        [targetLanguage]: translationOut,
      };
      appliedTranslations++;
    }

    return out;
  });

  if (appliedTranslations > 0) {
    logger.info(
      `[append-events] Applied "${targetLanguage}" translation to _source for ${appliedTranslations} event(s)`
    );
  }
  if (preservedCanon > 0) {
    logger.info(
      `[append-events] Preserved English canon (_source_original) for ${preservedCanon} event(s)`
    );
  }

  // readOrCreateJSON не используем: его fallback-ветка получает имя проекта
  // вместо пути и падает на mkdir("").
  let events: Event[] = [];
  try {
    const raw = await Deno.readTextFile(filePath);
    const parsed = JSON.parse(raw);
    events = Array.isArray(parsed) ? (parsed as Event[]) : [];
  } catch (err) {
    if (!(err instanceof Deno.errors.NotFound)) {
      throw err;
    }
    logger.info("[append-events] events.json not found — creating it", {
      project: projectNameEndingInDotLtProj,
    });
  }

  events.push(...validatedEvents);

  const dir = filePath.substring(
    0,
    Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"))
  );
  if (dir) await Deno.mkdir(dir, { recursive: true });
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