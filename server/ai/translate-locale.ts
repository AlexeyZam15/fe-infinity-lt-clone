import { getCurrentLogger } from "@/lib/current-logger.ts";
import generateText from "@/ai/lib/generate-text.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { getGameByNid } from "@/db/games.ts";
import { appendTranslations } from "@/game-engine-io/write-chapter/append-translations.ts";

interface PotEntry {
  comments: string[];
  msgid: string;
  msgstr: string;
  references: string[];
  flags: string[];
}

export interface TranslateLocaleResult {
  success: boolean;
  message: string;
  translatedCount: number;
  poFilePath: string | null;
  moFilePath: string | null;
  eventsTranslated: number;
}

// Babel ждёт формат '%Y-%m-%d %H:%M' (без 'T', секунд и 'Z').
function poDate(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function parsePot(content: string): PotEntry[] {
  const entries: PotEntry[] = [];
  const lines = content.split(/\r?\n/);

  let currentComments: string[] = [];
  let currentReferences: string[] = [];
  let currentFlags: string[] = [];
  let currentMsgid = "";
  let currentMsgstr = "";
  let inMsgid = false;
  let inMsgstr = false;

  const pushCurrent = () => {
    if (currentMsgid !== "" || currentMsgstr !== "" || currentComments.length > 0) {
      entries.push({
        comments: [...currentComments],
        msgid: currentMsgid,
        msgstr: currentMsgstr,
        references: [...currentReferences],
        flags: [...currentFlags],
      });
    }
    currentComments = [];
    currentReferences = [];
    currentFlags = [];
    currentMsgid = "";
    currentMsgstr = "";
    inMsgid = false;
    inMsgstr = false;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "") {
      pushCurrent();
      continue;
    }
    if (trimmed.startsWith("#:")) {
      currentReferences.push(trimmed.slice(2).trim());
    } else if (trimmed.startsWith("#,")) {
      currentFlags.push(trimmed.slice(2).trim());
    } else if (trimmed.startsWith("#")) {
      currentComments.push(line);
    } else if (trimmed.startsWith("msgid ")) {
      currentMsgid = unquote(trimmed.slice(6));
      inMsgid = true;
      inMsgstr = false;
    } else if (trimmed.startsWith("msgstr ")) {
      currentMsgstr = unquote(trimmed.slice(7));
      inMsgid = false;
      inMsgstr = true;
    } else if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      const continuation = unquote(trimmed);
      if (inMsgid) currentMsgid += continuation;
      else if (inMsgstr) currentMsgstr += continuation;
    }
  }
  pushCurrent();
  return entries;
}

function unquote(s: string): string {
  const trimmed = s.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    const inner = trimmed.slice(1, -1);
    return inner
      .replace(/\\n/g, "\n")
      .replace(/\\t/g, "\t")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }
  return trimmed;
}

function quoteForPo(s: string): string {
  return (
    '"' +
    s
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\t/g, "\\t")
      .replace(/\n/g, "\\n") +
    '"'
  );
}

function serializePo(header: string, entries: PotEntry[]): string {
  const chunks: string[] = [header];
  for (const entry of entries) {
    if (entry.msgid === "") continue;
    const lines: string[] = [];
    for (const c of entry.comments) lines.push(c);
    for (const r of entry.references) lines.push(`#: ${r}`);
    if (entry.flags.length > 0) lines.push(`#, ${entry.flags.join(", ")}`);
    lines.push(`msgid ${quoteForPo(entry.msgid)}`);
    lines.push(`msgstr ${quoteForPo(entry.msgstr)}`);
    chunks.push(lines.join("\n"));
  }
  return chunks.join("\n\n") + "\n";
}

function chunkByCharLimit(entries: PotEntry[], maxChars: number): PotEntry[][] {
  const chunks: PotEntry[][] = [];
  let currentChunk: PotEntry[] = [];
  let currentChars = 0;
  for (const entry of entries) {
    const len = entry.msgid.length + 10;
    if (currentChars + len > maxChars && currentChunk.length > 0) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentChars = 0;
    }
    currentChunk.push(entry);
    currentChars += len;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);
  return chunks;
}

async function translateBatch(
  entries: PotEntry[],
  targetLanguage: string,
  startIndex: number,
): Promise<string[]> {
  const logger = getCurrentLogger();
  const systemMessage = `Pro game localizer. Translate EN UI strings to ${targetLanguage}.
Rules:
- Natural tone, keep style.
- Keep specifiers (%s, {name}) & HTML tags intact.
- Keep numbers/names unless established translation exists.
- Output EXACTLY one line per input: "N::translation".
- No explanations. Empty input = empty output.`;

  const userMessage = entries
    .map((e, i) => `${i + 1}::${e.msgid.replace(/\n/g, " ")}`)
    .join("\n");

  logger.info(`[translate-locale] Translating batch ${startIndex}–${startIndex + entries.length - 1} (${entries.length} strings, ~${userMessage.length} chars) to ${targetLanguage}`);

  const response = await generateText({
    systemMessage,
    userMessage,
    temperature: 0.2,
    model: "fast",
  });

  const parsed: string[] = new Array(entries.length).fill("");
  const regex = /^(\d+)::(.*)$/;
  for (const rawLine of response.split(/\r?\n/)) {
    const m = rawLine.trim().match(regex);
    if (m) {
      const idx = parseInt(m[1], 10) - 1;
      if (idx >= 0 && idx < entries.length) {
        parsed[idx] = m[2];
      }
    }
  }
  for (let i = 0; i < parsed.length; i++) {
    if (parsed[i] === "") parsed[i] = entries[i].msgid;
  }
  return parsed;
}

async function compilePoToMo(poPath: string, moPath: string): Promise<boolean> {
  const logger = getCurrentLogger();
  try {
    const pythonScript = `
from babel.messages.mofile import write_mo
from babel.messages.pofile import read_po
po = open(r'${poPath.replace(/\\/g, '\\\\')}', 'rb')
mo = open(r'${moPath.replace(/\\/g, '\\\\')}', 'wb')
write_mo(mo, read_po(po))
po.close()
mo.close()
print('Compiled successfully')
`;
    const command = new Deno.Command("python", {
      args: ["-c", pythonScript],
      stdout: "piped",
      stderr: "piped",
    });
    const output = await command.output();
    if (output.success) {
      logger.info(`[translate-locale] Compiled ${poPath} -> ${moPath} using Python`);
      return true;
    } else {
      const stderrStr = new TextDecoder().decode(output.stderr);
      logger.warn(`[translate-locale] Python script failed (is Babel installed?): ${stderrStr.trim()}`);
    }
  } catch (err) {
    logger.warn(`[translate-locale] Python compilation failed to spawn: ${String(err)}`);
  }

  try {
    const command = new Deno.Command("msgfmt", {
      args: ["-o", moPath, poPath],
      stdout: "piped",
      stderr: "piped",
    });
    const output = await command.output();
    if (output.success) {
      logger.info(`[translate-locale] Compiled ${poPath} -> ${moPath} using msgfmt`);
      return true;
    } else {
      const stderrStr = new TextDecoder().decode(output.stderr);
      logger.warn(`[translate-locale] msgfmt failed: ${stderrStr.trim()}`);
    }
  } catch (err) {
    logger.warn(`[translate-locale] msgfmt compilation failed to spawn: ${String(err)}`);
  }

  logger.error(`[translate-locale] Failed to compile ${poPath} -> ${moPath}`);
  return false;
}

/**
 * Переводит события проекта и применяет перевод к _source файла events.json.
 * Движок исполняет именно _source (EventPrefab.source), а _translations
 * игнорирует, поэтому перевод должен попасть в _source. Английский канон
 * сохраняется в _source_original, чтобы повторный перевод шёл от оригинала.
 */
async function translateGameEvents(
  directory: string,
  targetLanguage: string,
): Promise<number> {
  const logger = getCurrentLogger();
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const projectRoot = join(__dirname, "..", "..", "lt-maker-fork");
  const eventsPath = join(projectRoot, directory, "game_data", "events.json");

  let events: any[];
  try {
    events = JSON.parse(await Deno.readTextFile(eventsPath));
  } catch (err) {
    logger.warn(`[translate-locale] Cannot read/parse ${eventsPath}: ${String(err)}`);
    return 0;
  }

  interface CmdRef {
    eventIdx: number;
    cmdIdx: number;
    kind: "speak" | "message" | "choice";
    parts: string[];
    stringStart: number;
    optionCount: number;
  }

  const refs: CmdRef[] = [];
  const stringsToTranslate: string[] = [];

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    // Канон для перевода: английский оригинал, если он уже сохранён.
    const canon: string[] = event._source_original ?? event._source;
    if (!Array.isArray(canon)) continue;

    for (let j = 0; j < canon.length; j++) {
      const cmd = canon[j];
      if (typeof cmd !== "string") continue;
      const parts = cmd.split(";");

      if (cmd.startsWith("speak;") && parts.length >= 3) {
        refs.push({ eventIdx: i, cmdIdx: j, kind: "speak", parts, stringStart: stringsToTranslate.length, optionCount: 0 });
        stringsToTranslate.push(parts[2]);
      } else if (cmd.startsWith("message;") && parts.length >= 2) {
        refs.push({ eventIdx: i, cmdIdx: j, kind: "message", parts, stringStart: stringsToTranslate.length, optionCount: 0 });
        stringsToTranslate.push(parts[1]);
      } else if (cmd.startsWith("choice;") && parts.length >= 3) {
        const options = parts.length >= 4 ? parts[3].split(",") : [];
        refs.push({ eventIdx: i, cmdIdx: j, kind: "choice", parts, stringStart: stringsToTranslate.length, optionCount: options.length });
        stringsToTranslate.push(parts[2]);
        stringsToTranslate.push(...options);
      }
    }
  }

  if (stringsToTranslate.length === 0) {
    logger.info("[translate-locale] No translatable strings found in events.json");
    return 0;
  }

  logger.info(`[translate-locale] Found ${stringsToTranslate.length} strings to translate in events.json`);
  const translations = await translateStrings(stringsToTranslate, targetLanguage);

  // Строим переведённые _source по событиям от английского канона.
  const translatedSources = new Map<number, string[]>();
  const getArr = (i: number): string[] => {
    if (!translatedSources.has(i)) {
      const canon = events[i]._source_original ?? events[i]._source;
      translatedSources.set(i, [...canon]);
    }
    return translatedSources.get(i)!;
  };

  let translatedCount = 0;
  for (const ref of refs) {
    const arr = getArr(ref.eventIdx);

    if (ref.kind === "speak") {
      const t = translations[ref.stringStart];
      if (t && t !== ref.parts[2]) {
        arr[ref.cmdIdx] = `speak;${ref.parts[1]};${t}`;
        translatedCount++;
      }
    } else if (ref.kind === "message") {
      const t = translations[ref.stringStart];
      if (t && t !== ref.parts[1]) {
        arr[ref.cmdIdx] = `message;${t}`;
        translatedCount++;
      }
    } else {
      const tDisplay = translations[ref.stringStart];
      const display = tDisplay || ref.parts[2];
      let changed = !!tDisplay && tDisplay !== ref.parts[2];
      const origOptions = ref.optionCount > 0 ? ref.parts[3].split(",") : [];
      const opts: string[] = [];
      for (let o = 0; o < ref.optionCount; o++) {
        const t = translations[ref.stringStart + 1 + o];
        if (t && t !== origOptions[o]) changed = true;
        opts.push(t || origOptions[o]);
      }
      if (changed) {
        arr[ref.cmdIdx] = ref.optionCount > 0
          ? `choice;${ref.parts[1]};${display};${opts.join(",")}`
          : `choice;${ref.parts[1]};${display}`;
        translatedCount++;
      }
    }
  }

  if (translatedCount === 0) return 0;

  for (const [i, arr] of translatedSources) {
    const event = events[i];
    event._source_original = event._source_original ?? event._source;
    event._source = arr;
    event._translations = { ...(event._translations ?? {}), [targetLanguage]: arr };
  }

  try {
    await Deno.writeTextFile(eventsPath, JSON.stringify(events, null, 2));
    logger.info(`[translate-locale] Wrote ${eventsPath} with ${translatedCount} translated strings (applied to _source)`);
  } catch (err) {
    logger.error(`[translate-locale] Failed to write ${eventsPath}: ${String(err)}`);
    return 0;
  }
  return translatedCount;
}

export default async function translateLocale({
  targetLocale,
  maxBatchChars = 8000,
  directory,
  gameNid,
}: {
  targetLocale: string;
  maxBatchChars?: number;
  directory?: string;
  gameNid?: string;
}): Promise<TranslateLocaleResult> {
  const logger = getCurrentLogger();

  if (!targetLocale || typeof targetLocale !== "string") {
    return {
      success: false,
      message: `Invalid targetLocale: "${targetLocale}". Expected e.g. "ru", "en_US", "de_DE".`,
      translatedCount: 0,
      poFilePath: null,
      moFilePath: null,
      eventsTranslated: 0,
    };
  }

  const __dirname = dirname(fileURLToPath(import.meta.url));
  const projectRoot = join(__dirname, "..", "..", "lt-maker-fork");
  const potPath = join(projectRoot, "locale", "base.pot");
  const localeDir = join(projectRoot, "locale", targetLocale, "LC_MESSAGES");
  const poPath = join(localeDir, "messages.po");
  const moPath = join(localeDir, "messages.mo");

  logger.info(`[translate-locale] Starting translation: ${potPath} -> ${poPath}`);

  let potContent: string;
  try {
    potContent = await Deno.readTextFile(potPath);
  } catch (err) {
    return {
      success: false,
      message: `Cannot read ${potPath}: ${String(err)}`,
      translatedCount: 0,
      poFilePath: null,
      moFilePath: null,
      eventsTranslated: 0,
    };
  }

  const allEntries = parsePot(potContent);
  logger.info(`[translate-locale] Parsed ${allEntries.length} entries from base.pot`);

  const toTranslate = allEntries.filter((e) => e.msgid !== "" && (!e.msgstr || e.msgstr.trim() === ""));
  const alreadyTranslated = allEntries.filter((e) => e.msgid !== "" && e.msgstr && e.msgstr.trim() !== "");
  logger.info(`[translate-locale] ${toTranslate.length} entries need translation, ${alreadyTranslated.length} already translated`);

  const translations = new Map<string, string>();
  let poTranslatedCount = 0;
  let compiled = false;

  if (toTranslate.length === 0) {
    compiled = await compilePoToMo(poPath, moPath);
  } else {
    const batches = chunkByCharLimit(toTranslate, maxBatchChars);
    logger.info(`[translate-locale] Split into ${batches.length} batches (max ${maxBatchChars} chars/batch)`);

    let processedCount = 0;
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      let translated: string[];
      try {
        translated = await translateBatch(batch, targetLocale, processedCount);
      } catch (err) {
        return {
          success: false,
          message: `Translation failed at batch ${i + 1}: ${String(err)}`,
          translatedCount: translations.size,
          poFilePath: null,
          moFilePath: null,
          eventsTranslated: 0,
        };
      }
      for (let j = 0; j < batch.length; j++) {
        translations.set(batch[j].msgid, translated[j]);
      }
      processedCount += batch.length;
    }

    const finalEntries: PotEntry[] = allEntries.map((e) => {
      if (e.msgid === "") return e;
      const translated = translations.get(e.msgid);
      if (translated !== undefined) {
        return { ...e, msgstr: translated };
      }
      return e;
    });

    const headerLines = [
      `# ${targetLocale} translations for Lex Talionis`,
      `# Auto-generated from locale/base.pot`,
      `#`,
      `msgid ""`,
      `msgstr ""`,
      `"Project-Id-Version: Lex Talionis\\n"`,
      `"Report-Msgid-Bugs-To: \\n"`,
      `"POT-Creation-Date: ${poDate()}\\n"`,
      `"PO-Revision-Date: ${poDate()}\\n"`,
      `"Last-Translator: Auto-Translator <auto@localhost>\\n"`,
      `"Language-Team: ${targetLocale}\\n"`,
      `"Language: ${targetLocale}\\n"`,
      `"MIME-Version: 1.0\\n"`,
      `"Content-Type: text/plain; charset=UTF-8\\n"`,
      `"Content-Transfer-Encoding: 8bit\\n"`,
    ];
    const header = headerLines.join("\n");
    const poContent = serializePo(header, finalEntries);

    try {
      await Deno.mkdir(localeDir, { recursive: true });
      await Deno.writeTextFile(poPath, poContent);
    } catch (err) {
      return {
        success: false,
        message: `Failed to write ${poPath}: ${String(err)}`,
        translatedCount: translations.size,
        poFilePath: null,
        moFilePath: null,
        eventsTranslated: 0,
      };
    }

    poTranslatedCount = translations.size;
    logger.info(`[translate-locale] Wrote ${poPath} with ${poTranslatedCount} new translations`);
    compiled = await compilePoToMo(poPath, moPath);
  }

  // Best-effort: UI-строки движок берёт из game_data/translations.json
  // (text_funcs.translate -> DB.translations). Кладём переведённые UI-строки
  // туда же, чтобы меню/подсказки тоже были на целевом языке.
  const projectDir = directory ?? (gameNid ? getGameByNid(gameNid)?.directory : undefined);
  if (projectDir && translations.size > 0) {
    try {
      const uiTranslations = [...translations.entries()]
        .filter(([nid, text]) => nid && text && text !== nid)
        .map(([nid, text]) => ({ nid, text }));
      if (uiTranslations.length > 0) {
        await appendTranslations({
          projectNameEndingInDotLtProj: projectDir,
          newTranslations: uiTranslations,
        });
        logger.info(`[translate-locale] Wrote ${uiTranslations.length} UI strings into ${projectDir}/game_data/translations.json`);
      }
    } catch (err) {
      logger.warn(`[translate-locale] Failed to update translations.json: ${String(err)}`);
    }
  }

  let eventsTranslated = 0;
  if (directory) {
    eventsTranslated = await translateGameEvents(directory, targetLocale);
  } else if (gameNid) {
    const game = getGameByNid(gameNid);
    if (game?.directory) {
      eventsTranslated = await translateGameEvents(game.directory, targetLocale);
    }
  }

  const totalTranslated = poTranslatedCount + eventsTranslated;
  return {
    success: true,
    message: compiled
      ? `Translated ${poTranslatedCount} UI strings and ${eventsTranslated} event strings to ${targetLocale}. Compiled to .mo successfully.`
      : `Translated ${poTranslatedCount} UI strings and ${eventsTranslated} event strings to ${targetLocale}. .po updated, but failed to compile to .mo (install Babel or msgfmt to fix).`,
    translatedCount: totalTranslated,
    poFilePath: poPath,
    moFilePath: compiled ? moPath : null,
    eventsTranslated,
  };
}

if (import.meta.main) {
  const target = Deno.args[0] || "ru";
  translateLocale({ targetLocale: target }).then((r) => {
    console.log(JSON.stringify(r, null, 2));
  });
}