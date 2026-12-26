// ============================================================================
// GET /game-chapter-story?directory=_x.ltproj
//
// Отдаёт «читалку» главы: сценарий событий из ЖИВОГО events.json проекта.
//
// Зачем не из БД: в БД chapter.events[]._source остаётся АНГЛИЙСКИМ каноном,
// а движок исполняет events.json, где _source = перевод,
// _source_original = EN-канон. Чтобы прочитать главу ровно так, как её
// покажет игра, читать надо файл проекта.
//
// Особенность формата: в сохранённом events.json `commands` пуст — весь текст
// лежит в `_source` (построчный скрипт `speak;Speaker;Text`, `narrate;Text`, …).
// Поэтому парсим именно строки скрипта, а не commands.
//
// Content-aware выбор языка (как в append-events): если в `_source` латиница,
// а в `_source_original` кириллица (инверсия полей от старых багов) — меняем
// местами. Имена полей сами по себе не считаются доказательством.
// ============================================================================

import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";

export type StoryLineKind = "speak" | "narrate" | "text" | "choice";

export interface StoryLine {
  kind: StoryLineKind;
  speaker?: string;
  text: string;
  textOriginal?: string;
  options?: string[];
  optionsOriginal?: string[];
  raw: string;
  rawOriginal?: string;
}

export interface StoryScene {
  name: string;
  trigger: string;
  condition: string;
  lines: StoryLine[];
  source: string[];
  sourceOriginal: string[];
}

export interface StoryChapter {
  levelNid: string;
  number: number | null;
  title: string;
  scenes: StoryScene[];
}

type Json = Record<string, unknown>;

const CYRILLIC = /[\u0400-\u04FF]/;

/** Команды, у которых текстовый аргумент — первый (или второй после nid). */
const TEXT_COMMANDS = new Set([
  "narrate",
  "narration",
  "textbox",
  "text_box",
  "center_text",
  "alert",
  "banner",
  "message",
  "title_card",
  "tutorial_text",
]);

/** Если speak начинается с имени стиля — это не спикер, а стиль. */
const SPEAK_STYLES = new Set([
  "noir",
  "thought_bubble",
  "hint",
  "cinematic",
  "narration",
  "narration_top",
  "clear",
  "boss_convo_left",
  "boss_convo_right",
  "overworld_narration",
  "__default",
  "__default_left",
  "__default_right",
]);

const STYLE_TAGS =
  /<\/?(?:red|blue|green|yellow|white|black|grey|gray|brown|orange|pink|purple|cyan)>/gi;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function readJsonSafe(path: string): Promise<unknown> {
  try {
    return JSON.parse(await Deno.readTextFile(path));
  } catch {
    return [];
  }
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => String(x ?? "")) : [];
}

function records(v: unknown): Json[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (x): x is Json => !!x && typeof x === "object" && !Array.isArray(x),
  );
}

/** Диалоговая разметка движка → обычный читаемый текст. */
function cleanText(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\{sub_break\}/gi, "\n")
    .replace(/\{br\}/gi, "\n")
    .replace(/\{w\}|\{wait\}|\{clear\}/gi, "")
    .replace(/\|/g, "\n")
    .replace(/\{semicolon\}/gi, ";")
    .replace(/\{lt\}/gi, "<")
    .replace(/\{gt\}/gi, ">")
    .replace(/\{lcb\}/gi, "{")
    .replace(/\{rcb\}/gi, "}")
    .replace(STYLE_TAGS, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanSpeaker(input: string): string {
  return input.trim().replace(/^\{+|\}+$/g, "").trim();
}

interface ParsedLine {
  kind: StoryLineKind;
  speaker?: string;
  text: string;
  options?: string[];
  raw: string;
}

function parseSource(source: string[]): ParsedLine[] {
  const out: ParsedLine[] = [];
  for (const rawLine of source) {
    const line = String(rawLine ?? "").trim();
    if (!line || line.startsWith("#")) continue;

    const parts = line.split(";");
    const cmd = (parts[0] ?? "").trim().toLowerCase();
    const args = parts.slice(1);

    if (cmd === "speak") {
      let a = args;
      if (a.length >= 3 && SPEAK_STYLES.has((a[0] ?? "").trim().toLowerCase())) {
        a = a.slice(1);
      }
      const hasSpeaker = a.length >= 2;
      const text = cleanText(hasSpeaker ? (a[1] ?? "") : (a[0] ?? ""));
      if (!text) continue;
      out.push({
        kind: "speak",
        speaker: hasSpeaker ? cleanSpeaker(a[0] ?? "") : undefined,
        text,
        raw: line,
      });
      continue;
    }

    if (cmd === "choice" || cmd === "unchoice" || cmd === "table_choice") {
      let display = "";
      let optionsRaw = "";
      if (args.length >= 3) {
        display = args[1] ?? "";
        optionsRaw = args[2] ?? "";
      } else if (args.length === 2) {
        display = args[0] ?? "";
        optionsRaw = args[1] ?? "";
      } else {
        display = args[0] ?? "";
      }
      const text = cleanText(display);
      if (!text) continue;
      const options = optionsRaw
        .split(",")
        .map((o) => cleanText(o))
        .filter(Boolean);
      out.push({ kind: "choice", text, options, raw: line });
      continue;
    }

    if (TEXT_COMMANDS.has(cmd)) {
      let speaker: string | undefined;
      let text = "";
      const first = (args[0] ?? "").trim();
      const second = (args[1] ?? "").trim();
      // textbox;<nid>;<text> vs textbox;<text>
      if (args.length >= 2 && first && !/\s/.test(first) && /\s/.test(second)) {
        speaker = cleanSpeaker(first);
        text = cleanText(second);
      } else {
        text = cleanText(first);
      }
      if (!text) continue;
      out.push({
        kind: cmd === "narrate" || cmd === "narration" ? "narrate" : "text",
        speaker,
        text,
        raw: line,
      });
      continue;
    }

    // Служебные команды (move_unit, give_item, win_game, …) в читаемый текст
    // не попадают — они остаются доступны в «Raw event script».
  }
  return out;
}

function swapIfInverted(
  main: string,
  original: string | undefined,
): [string, string | undefined] {
  if (!original) return [main, undefined];
  if (!CYRILLIC.test(main) && CYRILLIC.test(original)) {
    return [original, main];
  }
  return [main, original === main ? undefined : original];
}

function buildScene(ev: Json): StoryScene {
  const source = strArray(ev._source);
  const sourceOriginal = strArray(ev._source_original);

  const main = parseSource(source);
  const canon = parseSource(sourceOriginal);
  // Перевод обязан быть параллелен канону; иначе оригинал не сопоставляем.
  const parallel = canon.length === main.length && canon.length > 0;

  const lines: StoryLine[] = main.map((l, i) => {
    const o = parallel ? canon[i] : undefined;
    const sameKind = !!o && o.kind === l.kind;

    const [text, textOriginal] = swapIfInverted(
      l.text,
      sameKind ? o!.text : undefined,
    );

    let options = l.options;
    let optionsOriginal = sameKind ? o!.options : undefined;
    if (options && optionsOriginal && options.length === optionsOriginal.length) {
      const swapped = options.map((opt, idx) =>
        swapIfInverted(opt, optionsOriginal![idx])
      );
      options = swapped.map((p) => p[0]);
      const orig = swapped.map((p) => p[1]);
      optionsOriginal = orig.some(Boolean)
        ? orig.map((v, idx) => v ?? options![idx])
        : undefined;
    } else {
      optionsOriginal = undefined;
    }

    return {
      kind: l.kind,
      speaker: l.speaker,
      text,
      textOriginal,
      options,
      optionsOriginal,
      raw: l.raw,
      rawOriginal: sameKind ? o!.raw : undefined,
    };
  });

  return {
    name: str(ev.name) || "(unnamed event)",
    trigger: str(ev.trigger),
    condition: str(ev.condition),
    lines,
    source,
    sourceOriginal,
  };
}

export async function handleGetChapterStory(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const directory = url.searchParams.get("directory") ?? "";

    // Защита от traversal — та же конвенция, что у /game-roster.
    if (
      !directory ||
      !directory.endsWith(".ltproj") ||
      directory.includes("..") ||
      directory.includes("/") ||
      directory.includes("\\")
    ) {
      return jsonResponse(
        { success: false, error: "Invalid or missing directory parameter" },
        400,
      );
    }

    const events = records(
      await readJsonSafe(getPathWithinLtMaker(`${directory}/game_data/events.json`)),
    );
    const levels = records(
      await readJsonSafe(getPathWithinLtMaker(`${directory}/game_data/levels.json`)),
    );

    const byLevel = new Map<string, StoryScene[]>();
    const globalScenes: StoryScene[] = [];
    const seenGlobal = new Set<string>();

    for (const ev of events) {
      const name = str(ev.name);
      if (name === "stub") continue; // техническая заглушка следующей главы

      const scene = buildScene(ev);
      if (scene.lines.length === 0) continue;

      const levelNid = str(ev.level_nid).trim();
      if (!levelNid) {
        // Глобальные события (death quotes) в файле бывают продублированы.
        if (seenGlobal.has(scene.name)) continue;
        seenGlobal.add(scene.name);
        globalScenes.push(scene);
        continue;
      }

      const arr = byLevel.get(levelNid) ?? [];
      arr.push(scene);
      byLevel.set(levelNid, arr);
    }

    const chapters: StoryChapter[] = [];
    const usedLevels = new Set<string>();

    for (const lv of levels) {
      const nid = str(lv.nid);
      const scenes = byLevel.get(nid) ?? [];
      usedLevels.add(nid);
      if (scenes.length === 0) continue;
      const n = Number(nid);
      chapters.push({
        levelNid: nid,
        number: Number.isFinite(n) ? n : null,
        title: str(lv.name) || `Level ${nid}`,
        scenes,
      });
    }

    // События уровня, которого нет в levels.json — не теряем.
    for (const [nid, scenes] of byLevel) {
      if (usedLevels.has(nid) || scenes.length === 0) continue;
      const n = Number(nid);
      chapters.push({
        levelNid: nid,
        number: Number.isFinite(n) ? n : null,
        title: `Level ${nid}`,
        scenes,
      });
    }

    return jsonResponse({
      success: true,
      directory,
      chapters,
      globalScenes,
      eventCount: events.length,
    });
  } catch (error) {
    console.error("[chapter-story] Error:", error);
    return jsonResponse({ success: false, error: String(error) }, 500);
  }
}

export { handleGetChapterStory as default };