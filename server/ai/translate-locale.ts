import { getCurrentLogger } from "@/lib/current-logger.ts";
import generateText from "@/ai/lib/generate-text.ts";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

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

  // Try Python with babel first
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

  // Fallback: try msgfmt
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

export default async function translateLocale({
  targetLocale,
  maxBatchChars = 8000,
}: {
  targetLocale: string;
  maxBatchChars?: number;
}): Promise<TranslateLocaleResult> {
  const logger = getCurrentLogger();

  if (!targetLocale || typeof targetLocale !== "string") {
    return {
      success: false,
      message: `Invalid targetLocale: "${targetLocale}". Expected e.g. "ru", "en_US", "de_DE".`,
      translatedCount: 0,
      poFilePath: null,
      moFilePath: null,
    };
  }

  const __filename = fileURLToPath(import.meta.url);
  const __dirname = dirname(__filename);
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
    };
  }

  const allEntries = parsePot(potContent);
  logger.info(`[translate-locale] Parsed ${allEntries.length} entries from base.pot`);

  const toTranslate = allEntries.filter((e) => e.msgid !== "" && (!e.msgstr || e.msgstr.trim() === ""));
  const alreadyTranslated = allEntries.filter((e) => e.msgid !== "" && e.msgstr && e.msgstr.trim() !== "");

  logger.info(`[translate-locale] ${toTranslate.length} entries need translation, ${alreadyTranslated.length} already translated`);

  if (toTranslate.length === 0) {
    const compiled = await compilePoToMo(poPath, moPath);
    return {
      success: true, // .po exists and is valid
      message: compiled
        ? `Nothing to translate: all ${alreadyTranslated.length} entries already have translations. Compiled to .mo successfully.`
        : `Nothing to translate. .po is up to date, but failed to compile to .mo (install Babel or msgfmt).`,
      translatedCount: 0,
      poFilePath: poPath,
      moFilePath: compiled ? moPath : null,
    };
  }

  const batches = chunkByCharLimit(toTranslate, maxBatchChars);
  logger.info(`[translate-locale] Split into ${batches.length} batches (max ${maxBatchChars} chars/batch)`);

  const translations: Map<string, string> = new Map();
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
    `"POT-Creation-Date: ${new Date().toISOString()}\\n"`,
    `"PO-Revision-Date: ${new Date().toISOString()}\\n"`,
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
    };
  }

  logger.info(`[translate-locale] Wrote ${poPath} with ${translations.size} new translations`);

  // Compile .po to .mo
  const compiled = await compilePoToMo(poPath, moPath);

  return {
    success: true, // Main goal (.po generation) achieved
    message: compiled
      ? `Translated ${translations.size} new strings to ${targetLocale} and compiled to .mo successfully.`
      : `Translated ${translations.size} strings to .po successfully, but failed to compile to .mo (install Babel or msgfmt to fix).`,
    translatedCount: translations.size,
    poFilePath: poPath,
    moFilePath: compiled ? moPath : null,
  };
}

if (import.meta.main) {
  const target = Deno.args[0] || "ru";
  translateLocale({ targetLocale: target }).then((r) => {
    console.log(JSON.stringify(r, null, 2));
  });
}