import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { Event } from "../../types/events/event.ts";
import readOrCreateJSON from "@/game-engine-io/read-or-create-json.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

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

    // Движок исполняет именно _source (EventPrefab.source = join(_source)).
    // _translations — display-only и движком игнорируется, поэтому чтобы текст
    // в игре был переведён, перевод надо записать в _source. Английский канон
    // сохраняем в _source_original (и в БД сервера) для повторного перевода.
    const translated =
      targetLanguage && merged._translations
        ? merged._translations[targetLanguage]
        : undefined;

    if (translated && translated.length > 0) {
      appliedTranslations++;
      return {
        ...merged,
        _source_original: merged._source_original ?? merged._source,
        _source: translated,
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