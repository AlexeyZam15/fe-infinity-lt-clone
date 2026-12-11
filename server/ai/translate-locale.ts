import { getCurrentLogger } from "@/lib/current-logger.ts";
import generateText from "@/ai/lib/generate-text.ts";
import { translateStrings } from "@/ai/translate-strings.ts";
import { ENGINE_UI_STRINGS, UI_TRANSLATION_OVERRIDES } from "@/ai/engine-ui-strings.ts";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { getGameByNid } from "@/db/games.ts";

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
  uiTranslated: number;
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

// ---------------------------------------------------------------------------
// Определение языка по содержимому. Нужно потому, что поля _source /
// _source_original / _translations[lang] могли быть перепутаны местами
// (инверсия): доверять имени поля нельзя, иначе кнопка Translate применяет
// английский массив как "перевод" и диалоги остаются непереведёнными.
// ---------------------------------------------------------------------------
const CYRILLIC_LANGS = new Set(["ru", "uk", "bg", "be", "sr", "mk"]);
const CYR_RE = /[Ѐ-ӿ]/;
const LAT_RE = /[A-Za-z]/;

function baseLang(lang: string): string {
  return lang.toLowerCase().split(/[-_]/)[0];
}
function isCyrillicLang(lang: string): boolean {
  return CYRILLIC_LANGS.has(baseLang(lang));
}
function hasCyrillic(lines: string[]): boolean {
  return lines.some((l) => typeof l === "string" && CYR_RE.test(l));
}
function isEnglishLines(lines: string[]): boolean {
  return lines.some((l) => typeof l === "string" && LAT_RE.test(l)) && !hasCyrillic(lines);
}
function sameCommandVerbs(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (String(a[i]).split(";")[0] !== String(b[i]).split(";")[0]) return false;
  }
  return true;
}

// Текстовые команды и индексы их строковых аргументов. choice обрабатывается
// отдельно (опции через запятую). Остальные — одиночный текстовый аргумент.
const GENERIC_TEXT_ARGS: Record<string, number[]> = {
  chapter_title: [1],
  narrate: [1],
  alert: [1],
  banner: [1],
  textbox: [1],
};

/**
 * Переводит события проекта и применяет перевод к _source файла events.json.
 * Движок исполняет именно _source (EventPrefab.source), а _translations
 * игнорирует, поэтому перевод должен попасть в _source. Английский канон
 * сохраняется в _source_original.
 *
 * Канон (EN) и готовый перевод (RU) определяются ПО СОДЕРЖИМОМУ (кириллица /
 * латиница), а не по имени поля — это само-лечит инверсию полей. Готовый
 * перевод переиспользуется без LLM только если он действительно на целевом
 * языке и параллелен канону. Хвостовые аргументы команд (позиция/стиль/флаги)
 * сохраняются при пересборке.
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
    kind: "speak" | "message" | "choice" | "generic";
    parts: string[];
    stringStart: number;
    optionCount: number;
    textIndex?: number;
  }

  const refs: CmdRef[] = [];
  const stringsToTranslate: string[] = [];
  const appliedSources = new Map<number, string[]>();
  const englishCanons = new Map<number, string[]>();
  let reusedEvents = 0;
  const cyr = isCyrillicLang(targetLanguage);

  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    const candidates = [
      event._source,
      event._source_original,
      event._translations?.[targetLanguage],
    ].filter((c): c is string[] => Array.isArray(c) && c.length > 0);

    let enCanon: string[] | undefined;
    let ruExisting: string[] | undefined;
    if (cyr) {
      enCanon = candidates.find(isEnglishLines);
      ruExisting = candidates.find(hasCyrillic);
    } else {
      enCanon = event._source_original ?? event._source;
      ruExisting = event._translations?.[targetLanguage];
    }
    const canon: string[] = enCanon ?? event._source_original ?? event._source;
    if (!Array.isArray(canon)) continue;

    // 🆕 Английского канона в файле нет (уже потерялся из-за старых багов),
    // но есть кириллический массив — событие УЖЕ на целевом языке.
    // Переиспользуем как есть без LLM и НЕ затираем _source_original русским.
    if (cyr && !enCanon && Array.isArray(ruExisting)) {
      appliedSources.set(i, [...ruExisting]);
      reusedEvents++;
      continue;
    }

    englishCanons.set(i, enCanon ?? canon);

    // Переиспользуем готовый перевод только если он на целевом языке,
    // параллелен канону и отличается от него.
    if (
      Array.isArray(ruExisting) &&
      ruExisting.length === canon.length &&
      sameCommandVerbs(ruExisting, canon) &&
      (cyr ? hasCyrillic(ruExisting) : true) &&
      ruExisting.some((c: string, idx: number) => c !== canon[idx])
    ) {
      appliedSources.set(i, [...ruExisting]);
      reusedEvents++;
      continue;
    }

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
      } else {
        const idxs = GENERIC_TEXT_ARGS[parts[0]];
        if (idxs) {
          for (const ti of idxs) {
            if (parts[ti] !== undefined && parts[ti] !== "") {
              refs.push({ eventIdx: i, cmdIdx: j, kind: "generic", parts, stringStart: stringsToTranslate.length, optionCount: 0, textIndex: ti });
              stringsToTranslate.push(parts[ti]);
            }
          }
        }
      }
    }
  }

  if (reusedEvents > 0) {
    logger.info(`[translate-locale] Reusing existing ${targetLanguage} translations for ${reusedEvents} event(s) — no LLM call`);
  }

  let translatedCount = 0;

  if (stringsToTranslate.length > 0) {
    logger.info(`[translate-locale] Found ${stringsToTranslate.length} new strings to translate in events.json`);
    const translations = await translateStrings(stringsToTranslate, targetLanguage);

    const getArr = (i: number): string[] => {
      if (!appliedSources.has(i)) {
        appliedSources.set(i, [...(englishCanons.get(i) ?? events[i]._source)]);
      }
      return appliedSources.get(i)!;
    };

    for (const ref of refs) {
      const arr = getArr(ref.eventIdx);

      if (ref.kind === "speak") {
        const t = translations[ref.stringStart];
        if (t && t !== ref.parts[2]) {
          const tail = ref.parts.slice(3).join(";");
          arr[ref.cmdIdx] = `speak;${ref.parts[1]};${t}` + (tail ? `;${tail}` : "");
          translatedCount++;
        }
      } else if (ref.kind === "message") {
        const t = translations[ref.stringStart];
        if (t && t !== ref.parts[1]) {
          const tail = ref.parts.slice(2).join(";");
          arr[ref.cmdIdx] = `message;${t}` + (tail ? `;${tail}` : "");
          translatedCount++;
        }
      } else if (ref.kind === "choice") {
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
          const tail = ref.parts.slice(4).join(";");
          arr[ref.cmdIdx] =
            `choice;${ref.parts[1]};${display}` +
            (ref.optionCount > 0 ? `;${opts.join(",")}` : "") +
            (tail ? `;${tail}` : "");
          translatedCount++;
        }
      } else {
        const ti = ref.textIndex ?? 1;
        const t = translations[ref.stringStart];
        if (t && t !== ref.parts[ti]) {
          const copy = [...ref.parts];
          copy[ti] = t;
          arr[ref.cmdIdx] = copy.join(";");
          translatedCount++;
        }
      }
    }
  } else if (reusedEvents === 0) {
    logger.info("[translate-locale] No translatable strings found in events.json");
    return 0;
  }

  if (appliedSources.size === 0) return 0;

  for (const [i, arr] of appliedSources) {
    const event = events[i];
    event._source_original = englishCanons.get(i) ?? event._source_original ?? event._source;
    event._source = arr;
    event._translations = { ...(event._translations ?? {}), [targetLanguage]: arr };
  }

  try {
    await Deno.writeTextFile(eventsPath, JSON.stringify(events, null, 2));
    logger.info(
      `[translate-locale] Wrote ${eventsPath}: ${translatedCount} newly translated, ${reusedEvents} reused event(s) (applied to _source)`,
    );
  } catch (err) {
    logger.error(`[translate-locale] Failed to write ${eventsPath}: ${String(err)}`);
    return 0;
  }
  return translatedCount + reusedEvents;
}

/**
 * Переводит игровые UI-строки движка в game_data/translations.json.
 * Источники: все НЕ-редакторские записи translations.json + ENGINE_UI_STRINGS
 * + имена режимов сложности. Кэш server/data/ui-translation-cache/<lang>.json
 * хранит английский канон и перевод — повторный запуск не дёргает LLM.
 * Короткие метки поверх спрайтов фиксированной ширины берутся из
 * UI_TRANSLATION_OVERRIDES, чтобы текст не вылезал за рамку.
 */
async function translateEngineUiStrings(
  directory: string,
  targetLanguage: string,
): Promise<number> {
  const logger = getCurrentLogger();
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const projectRoot = join(__dirname, "..", "..", "lt-maker-fork");
  const trPath = join(projectRoot, directory, "game_data", "translations.json");

  let entries: { nid: string; text: string }[] = [];
  try {
    entries = JSON.parse(await Deno.readTextFile(trPath));
    if (!Array.isArray(entries)) entries = [];
  } catch {
    entries = [];
  }

  const editorMsgids = new Set<string>();
  try {
    const pot = await Deno.readTextFile(join(projectRoot, "locale", "base.pot"));
    for (const e of parsePot(pot)) if (e.msgid) editorMsgids.add(e.msgid);
  } catch { /* нет base.pot — не страшно */ }

  const cacheDir = join(__dirname, "..", "data", "ui-translation-cache");
  const cachePath = join(cacheDir, `${targetLanguage}.json`);
  let cache: { byNid: Record<string, { source: string; text: string }>; bySource: Record<string, string> } = { byNid: {}, bySource: {} };
  try {
    const parsed = JSON.parse(await Deno.readTextFile(cachePath));
    cache = { byNid: parsed.byNid ?? {}, bySource: parsed.bySource ?? {} };
  } catch { /* первый запуск */ }

  const overrides = UI_TRANSLATION_OVERRIDES[targetLanguage] ?? {};

  const nidToSource = new Map<string, string>();
  for (const e of entries) {
    if (!e.nid || e.nid === "_attribution" || !e.text) continue;
    if (editorMsgids.has(e.nid)) continue;
    const source = cache.byNid[e.nid]?.source ?? e.text;
    nidToSource.set(e.nid, source);
  }
  for (const s of ENGINE_UI_STRINGS) nidToSource.set(s, s);
  try {
    const dm = JSON.parse(await Deno.readTextFile(join(projectRoot, directory, "game_data", "difficulty_modes.json")));
    for (const m of (Array.isArray(dm) ? dm : [])) {
      if (m?.name) nidToSource.set(m.name, m.name);
    }
  } catch { /* нет файла — ок */ }

  // Метки с ручным переводом не отправляем в LLM.
  const sources = [...new Set(nidToSource.values())].filter((s) => !(s in overrides));
  const needed = sources.filter((s) => !(s in cache.bySource));
  if (needed.length > 0) {
    logger.info(`[translate-locale] Engine UI: translating ${needed.length} new strings to ${targetLanguage} (${sources.length - needed.length} cached)`);
    const translated = await translateStrings(needed, targetLanguage, {
      maxChars: 8000,
      maxCount: 200,
    });
    needed.forEach((s, i) => {
      const t = translated[i];
      // 🆕 Кэшируем и идентичные переводы коротких токенов без пробелов
      // (акронимы/метки вроде "MVP", "HP"): модель оставляет их как есть, и
      // раньше условие t !== s не давало им попасть в кэш → повторный LLM каждый
      // клик. Длинные строки с пробелами, вернувшиеся идентичными, считаем
      // сбоем перевода и НЕ кэшируем (попробуем снова в следующий раз).
      if (t && (t !== s || !/\s/.test(s))) cache.bySource[s] = t;
    });
  } else {
    logger.info(`[translate-locale] Engine UI: all ${sources.length} strings already cached — no LLM call`);
  }

  const out = new Map<string, string>();
  for (const [nid, source] of nidToSource) {
    const t = cache.bySource[source];
    if (t) {
      out.set(nid, t);
      cache.byNid[nid] = { source, text: t };
    }
  }

  // Ручные короткие метки поверх всего — они гарантированно влезают в спрайты.
  for (const [nid, text] of Object.entries(overrides)) {
    out.set(nid, text);
    cache.byNid[nid] = { source: nid, text };
    cache.bySource[nid] = text;
  }

  const byNid = new Map(entries.map((e) => [e.nid, e]));
  let changed = 0;
  for (const [nid, text] of out) {
    const ex = byNid.get(nid);
    if (ex) {
      if (ex.text !== text) {
        ex.text = text;
        changed++;
      }
    } else {
      const entry = { nid, text };
      entries.push(entry);
      byNid.set(nid, entry);
      changed++;
    }
  }

  if (changed > 0) {
    try {
      await Deno.writeTextFile(trPath, JSON.stringify(entries, null, 2));
    } catch (err) {
      logger.error(`[translate-locale] Failed to write ${trPath}: ${String(err)}`);
      return 0;
    }
  }

  try {
    await Deno.mkdir(cacheDir, { recursive: true });
    await Deno.writeTextFile(cachePath, JSON.stringify(cache, null, 2));
  } catch (err) {
    logger.warn(`[translate-locale] Failed to save UI translation cache: ${String(err)}`);
  }

  logger.info(`[translate-locale] Engine UI: ${changed} translations applied to ${directory}/game_data/translations.json`);
  return changed;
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
      uiTranslated: 0,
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
      uiTranslated: 0,
    };
  }

  const allEntries = parsePot(potContent);
  logger.info(`[translate-locale] Parsed ${allEntries.length} entries from base.pot`);

  const existingPo = new Map<string, string>();
  try {
    const prevPo = await Deno.readTextFile(poPath);
    for (const e of parsePot(prevPo)) {
      if (e.msgid && e.msgstr && e.msgstr.trim() !== "") {
        existingPo.set(e.msgid, e.msgstr);
      }
    }
    logger.info(`[translate-locale] Reusing ${existingPo.size} existing translations from ${poPath}`);
  } catch { /* первого запуска .po ещё нет */ }

  const toTranslate = allEntries.filter(
    (e) => e.msgid !== "" && !existingPo.has(e.msgid) && (!e.msgstr || e.msgstr.trim() === ""),
  );
  logger.info(`[translate-locale] ${toTranslate.length} entries need translation, ${existingPo.size} reused from .po`);

  let poTranslatedCount = 0;
  let compiled = false;

  if (toTranslate.length === 0) {
    logger.info("[translate-locale] Editor .pot: nothing new to translate — no LLM call");
    compiled = await compilePoToMo(poPath, moPath);
  } else {
    const batches = chunkByCharLimit(toTranslate, maxBatchChars);
    logger.info(`[translate-locale] Split into ${batches.length} batches (max ${maxBatchChars} chars/batch)`);

    const translations = new Map<string, string>();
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
          uiTranslated: 0,
        };
      }
      for (let j = 0; j < batch.length; j++) {
        translations.set(batch[j].msgid, translated[j]);
      }
      processedCount += batch.length;
    }

    const finalEntries: PotEntry[] = allEntries.map((e) => {
      if (e.msgid === "") return e;
      const fresh = translations.get(e.msgid);
      if (fresh !== undefined) return { ...e, msgstr: fresh };
      const prev = existingPo.get(e.msgid);
      if (prev !== undefined) return { ...e, msgstr: prev };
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
        uiTranslated: 0,
      };
    }

    poTranslatedCount = translations.size;
    logger.info(`[translate-locale] Wrote ${poPath} with ${poTranslatedCount} new translations`);
    compiled = await compilePoToMo(poPath, moPath);
  }

  const projectDir = directory ?? (gameNid ? getGameByNid(gameNid)?.directory : undefined);

  let uiTranslated = 0;
  if (projectDir) {
    uiTranslated = await translateEngineUiStrings(projectDir, targetLocale);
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

  const totalTranslated = poTranslatedCount + eventsTranslated + uiTranslated;
  return {
    success: true,
    message: compiled
      ? `Translated ${poTranslatedCount} editor strings, ${uiTranslated} engine UI strings and ${eventsTranslated} event strings to ${targetLocale}. Compiled to .mo successfully.`
      : `Translated ${poTranslatedCount} editor strings, ${uiTranslated} engine UI strings and ${eventsTranslated} event strings to ${targetLocale}. .po updated, but failed to compile to .mo (install Babel or msgfmt to fix).`,
    translatedCount: totalTranslated,
    poFilePath: poPath,
    moFilePath: compiled ? moPath : null,
    eventsTranslated,
    uiTranslated,
  };
}

if (import.meta.main) {
  const target = Deno.args[0] || "ru";
  translateLocale({ targetLocale: target }).then((r) => {
    console.log(JSON.stringify(r, null, 2));
  });
}