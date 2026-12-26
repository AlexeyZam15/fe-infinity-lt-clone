// ============================================================================
// POST /portrait-manager/generate { gameNid, unitNid, reroll? }
// GET  /portrait-manager/generate-result?gameNid&unitNid
//
// 🆕 FIX 2026-12-22 (петля авто-сохранения): кэш генерации помечается
// consumed:true, когда /portrait-manager/add сохраняет портрет из этой
// генерации (markPortraitGenerationConsumed). generate-result для consumed
// отдаёт status:"idle" — карточка НЕ восстанавливает превью при каждом
// открытии, НЕ пересобирает атлас, НЕ делает повторный add/assign и НЕ
// шлёт forced LLM-скоринг. Свежая генерация (POST) перезаписывает кэш с
// consumed:false, поэтому авто-пайплайн срабатывает ровно один раз.
//
// 🆕 FIX 2026-12-26 (дубли «Sergeant Vexx» / «Sergeant Vexx_ai»):
//   имя файла кэша санитайзится (safeFile: пробел → "_"), а сравнение в
//   markPortraitGenerationConsumed шло по СЫРОМУ имени портрета. Для любого
//   юнита с пробелом/точкой/кириллицей в nid сравнение не совпадало никогда →
//   consumed не проставлялся → generate-result вечно отдавал "done" →
//   карточка при каждом открытии пересобирала атлас и делала add под новым
//   именем (_ai, _ai2, …). Теперь обе стороны приводятся к одному виду.
//   Плюс независимая страховка: если в библиотеке уже есть PNG этого юнита
//   (base / base_aiN) новее кэша — превью считается сохранённым, а кэш
//   самолечится (consumed:true). Работает даже если add не позвал mark.
// ============================================================================

import { Image, decode } from "imagescript";
import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import { getGameByNid, insertGame } from "@/db/games.ts";
import { buildPortraitPrompt, promptContextForCharacter } from "@/ai/build-portrait-prompt.ts";
import genAppearanceDossier, { refreshDossierSnapshot } from "@/ai/gen-appearance-dossier.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { resolveUniverse, universeLabel } from "@/ai/universe-canon.ts";

const PROXY_URL = Deno.env.get("IMAGE_PROXY_URL") ?? "http://127.0.0.1:5000/v1/images/generations";
const FETCH_TIMEOUT_MS = 320_000;
const PROBE_TIMEOUT_MS = 6_000;
const CACHE_DIR = getPathWithinServer("data/generated-portraits");
// 🆕 Библиотека портретов — для страховки «картинка уже сохранена».
const LIBRARY_DIR = getPathWithinServer("assets/portraits");
const REQUEST_SIZE = "1024x768";
const GENERATOR_OVERRIDE = (Deno.env.get("PORTRAIT_IMAGE_GENERATOR") ?? "").trim() || null;
const CACHE_VERSION = 2;

interface Job {
  status: "running" | "done" | "error";
  startedAt: number;
  /** 🆕 Когда картинка легла в кэш — сравнивается с mtime библиотечного PNG. */
  savedAt?: number;
  imageBase64?: string;
  width?: number;
  height?: number;
  promptHash?: string;
  generator?: string;
  error?: string;
}

const jobs = new Map<string, Job>();

function keyOf(g: string, u: string): string { return `${g}::${u}`; }

/** 🆕 Единый санитайзер: и для имени файла кэша, и для сравнения имён. */
function sanitizeStem(v: string): string { return v.replace(/[^a-zA-Z0-9_-]/g, "_"); }
function safeFile(g: string, u: string): string { return sanitizeStem(`${g}__${u}`); }

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
}

function isPng(b: Uint8Array): boolean {
  return b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a;
}

function pngSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 24 || !isPng(b)) return null;
  const w = ((b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19]) >>> 0;
  const h = ((b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]) >>> 0;
  return w && h ? { width: w, height: h } : null;
}

function bytesToBase64(buf: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function hashPrompt(text: string): Promise<string> {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch { return ""; }
}

async function resolveGenerator(): Promise<{ generator: string | null; source: "env" | "gui-probe" | "proxy-default" }> {
  if (GENERATOR_OVERRIDE) return { generator: GENERATOR_OVERRIDE, source: "env" };
  try {
    const res = await fetch(PROXY_URL, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    if (res.ok) {
      // deno-lint-ignore no-explicit-any
      const probe: any = await res.json().catch(() => null);
      const g = typeof probe?.generator === "string" ? probe.generator.trim() : "";
      if (g) return { generator: g, source: "gui-probe" };
    }
  } catch { /* прокси не ответил — не фатально */ }
  return { generator: null, source: "proxy-default" };
}

function currentPrompt(gameNid: string, unitNid: string): string | null {
  try {
    const game = getGameByNid(gameNid);
    if (!game) return null;
    const character = game.characters.find(
      (c) => (c.unitData?.nid || c.characterIdea?.firstName) === unitNid,
    );
    if (!character?.appearanceDossier) return null;
    return buildPortraitPrompt(character.appearanceDossier, promptContextForCharacter(character, game));
  } catch { return null; }
}

async function saveCache(
  g: string, u: string, bytes: Uint8Array, w: number, h: number,
  promptHash: string, generator: string, savedAt = Date.now(),
): Promise<void> {
  try {
    await ensureDir(CACHE_DIR);
    const base = join(CACHE_DIR, safeFile(g, u));
    await Deno.writeFile(`${base}.png`, bytes);
    await Deno.writeTextFile(
      `${base}.json`,
      JSON.stringify({
        version: CACHE_VERSION,
        width: w,
        height: h,
        promptHash,
        generator,
        savedAt,
        // 🆕 свежая генерация ещё не сохранена в библиотеку
        consumed: false,
      }),
    );
  } catch (e) { console.warn("[portrait-generate] cache write failed:", e); }
}

async function readCache(g: string, u: string): Promise<{
  imageBase64: string; width: number; height: number;
  promptHash: string; generator: string; version: number; consumed: boolean; savedAt: number;
} | null> {
  try {
    const base = join(CACHE_DIR, safeFile(g, u));
    const bytes = await Deno.readFile(`${base}.png`);
    const meta = JSON.parse(await Deno.readTextFile(`${base}.json`));
    return {
      imageBase64: bytesToBase64(bytes),
      width: meta.width ?? 0,
      height: meta.height ?? 0,
      promptHash: typeof meta.promptHash === "string" ? meta.promptHash : "",
      generator: typeof meta.generator === "string" ? meta.generator : "",
      version: typeof meta.version === "number" ? meta.version : 1,
      consumed: meta.consumed === true,
      savedAt: typeof meta.savedAt === "number" ? meta.savedAt : 0,
    };
  } catch { return null; }
}

/** 🆕 Кэш уже сохранён в библиотеку? (читаем JSON даже если job в памяти). */
async function isConsumed(g: string, u: string): Promise<boolean> {
  try {
    const meta = JSON.parse(await Deno.readTextFile(join(CACHE_DIR, `${safeFile(g, u)}.json`)));
    return meta?.consumed === true;
  } catch { return false; }
}

/** 🆕 Проставить consumed у конкретного кэша (идемпотентно, не бросает). */
async function markCacheConsumed(g: string, u: string): Promise<void> {
  try {
    const p = join(CACHE_DIR, `${safeFile(g, u)}.json`);
    const meta = JSON.parse(await Deno.readTextFile(p));
    if (meta && typeof meta === "object" && meta.consumed !== true) {
      meta.consumed = true;
      await Deno.writeTextFile(p, JSON.stringify(meta));
    }
  } catch { /* кэша нет / битый json — не фатально */ }
}

/**
 * 🆕 Имена, под которыми карточка сохраняет сгенерированный портрет.
 * Повторяют правило клиента: base = unitNid без .png, слеши и ".." → "_",
 * пробелы СОХРАНЯЮТСЯ (в отличие от стема кэша).
 */
function libraryNameCandidates(unitNid: string): string[] {
  const base = unitNid.replace(/\.png$/i, "").replace(/[\/\\]/g, "_").replace(/\.\./g, "_").trim() || "portrait";
  return [base, `${base}_ai`, `${base}_ai2`, `${base}_ai3`, `${base}_ai4`, `${base}_ai5`];
}

/**
 * 🆕 Страховка от петли: в библиотеке уже лежит PNG этого юнита, записанный
 * НЕ РАНЬШЕ текущей генерации? Значит картинка сохранена, даже если флаг
 * consumed потерялся (старый баг сравнения имён, add без mark, ручной rename).
 * Допуск 2 с — грубая гранулярность mtime и гонка записи.
 */
async function libraryCopyExists(unitNid: string, sinceMs: number): Promise<string | null> {
  for (const name of libraryNameCandidates(unitNid)) {
    try {
      const st = await Deno.stat(join(LIBRARY_DIR, `${name}.png`));
      if (!st.isFile) continue;
      const mtime = st.mtime?.getTime() ?? 0;
      if (mtime + 2000 >= sinceMs) return name;
    } catch { /* файла нет — проверяем следующий кандидат */ }
  }
  return null;
}

/** 🆕 consumed ИЛИ картинка уже в библиотеке (с самолечением флага). */
async function alreadySavedToLibrary(g: string, u: string, savedAt: number): Promise<boolean> {
  if (await isConsumed(g, u)) return true;
  const hit = await libraryCopyExists(u, savedAt || 0);
  if (hit) {
    await markCacheConsumed(g, u);
    console.log(
      `[portrait-generate] ${u}: cache marked consumed — «${hit}.png» already in the library (self-heal)`,
    );
    return true;
  }
  return false;
}

/**
 * 🆕 Вызывается из /portrait-manager/add после успешного сохранения:
 * помечает кэш генерации этого юнита consumed, чтобы карточка не
 * восстанавливала превью и не повторяла add/assign/скоринг при каждом открытии.
 * Имя может быть base, base_ai, base_ai2… — сводим к base.
 *
 * ⚠️ Имя портрета и стем файла кэша приводятся к ОДНОМУ виду (sanitizeStem):
 * раньше "Sergeant Vexx" сравнивалось с "Sergeant_Vexx" и не совпадало никогда.
 * hint позволяет позвать mark напрямую по (gameNid, unitNid), минуя имена.
 */
export async function markPortraitGenerationConsumed(
  portraitName: string,
  hint?: { gameNid?: string; unitNid?: string },
): Promise<void> {
  if (hint?.gameNid && hint?.unitNid) {
    await markCacheConsumed(hint.gameNid, hint.unitNid);
  }
  const base = portraitName.replace(/_ai\d*$/i, "");
  const wanted = new Set(
    [base, portraitName, hint?.unitNid ?? ""]
      .filter((v) => typeof v === "string" && v.trim())
      .map((v) => sanitizeStem(v).toLowerCase()),
  );
  if (wanted.size === 0) return;

  let marked = 0;
  try {
    for await (const e of Deno.readDir(CACHE_DIR)) {
      if (!e.isFile || !e.name.toLowerCase().endsWith(".json")) continue;
      const stem = e.name.replace(/\.json$/i, "");
      const unit = stem.includes("__") ? stem.split("__").pop()! : stem;
      if (!wanted.has(unit.toLowerCase())) continue;
      const p = join(CACHE_DIR, e.name);
      try {
        const meta = JSON.parse(await Deno.readTextFile(p));
        if (meta && typeof meta === "object" && meta.consumed !== true) {
          meta.consumed = true;
          await Deno.writeTextFile(p, JSON.stringify(meta));
          marked++;
        }
      } catch { /* битый json — пропускаем */ }
    }
  } catch { /* кэша нет — не фатально */ }

  if (marked === 0) {
    console.warn(
      `[portrait-generate] consumed mark matched no cache for «${portraitName}» ` +
      `(looked for: ${[...wanted].join(", ")}) — library-mtime guard will cover it`,
    );
  }
}

// GET /portrait-manager/generate-result
export async function handlePortraitManagerGenerateResult(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const g = url.searchParams.get("gameNid") ?? "";
  const u = url.searchParams.get("unitNid") ?? "";
  if (!g || !u) return json({ success: false, error: "gameNid and unitNid are required" }, 400);

  const prompt = currentPrompt(g, u);
  const hash = prompt ? await hashPrompt(prompt) : "";
  const job = jobs.get(keyOf(g, u));

  if (job) {
    if (job.status === "running") return json({ success: true, status: "running" });
    if (job.status === "error") return json({ success: true, status: "error", error: job.error });
    // 🆕 уже сохранено в библиотеку → не выдаём как готовое превью
    if (await alreadySavedToLibrary(g, u, job.savedAt ?? job.startedAt)) {
      return json({ success: true, status: "idle" });
    }
    if (hash && job.promptHash && job.promptHash !== hash) {
      return json({ success: true, status: "idle", stale: true });
    }
    return json({
      success: true, status: "done",
      imageBase64: job.imageBase64, width: job.width, height: job.height,
      generator: job.generator,
    });
  }

  const cached = await readCache(g, u);
  if (cached) {
    if (cached.version !== CACHE_VERSION) return json({ success: true, status: "idle", stale: true });
    // 🆕 consumed ИЛИ файл уже в библиотеке → idle (без stale)
    if (cached.consumed || await alreadySavedToLibrary(g, u, cached.savedAt)) {
      return json({ success: true, status: "idle" });
    }
    if (hash && cached.promptHash !== hash) return json({ success: true, status: "idle", stale: true });
    return json({
      success: true, status: "done",
      imageBase64: cached.imageBase64, width: cached.width, height: cached.height,
      generator: cached.generator,
    });
  }

  return json({ success: true, status: "idle" });
}

// POST /portrait-manager/generate
export async function handlePortraitManagerGenerate(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ success: false, error: "Method Not Allowed" }, 405);
  const body = await req.json().catch(() => null);
  const gameNid = typeof body?.gameNid === "string" ? body.gameNid : "";
  const unitNid = typeof body?.unitNid === "string" ? body.unitNid : "";
  const wantReroll = body?.reroll === true;
  if (!gameNid || !unitNid) return json({ success: false, error: "gameNid and unitNid are required" }, 400);

  const k = keyOf(gameNid, unitNid);
  const existing = jobs.get(k);
  if (existing?.status === "running") return json({ success: true, running: true });

  const game = getGameByNid(gameNid);
  if (!game) return json({ success: false, error: "Game not found" }, 404);
  const character = game.characters.find(
    (c) => (c.unitData?.nid || c.characterIdea?.firstName) === unitNid,
  );
  if (!character) return json({ success: false, error: "Character not found" }, 404);
  if (!character.appearanceDossier && !wantReroll) {
    return json({ success: false, error: "No appearance dossier — press «Generate appearance» first." }, 400);
  }

  const worldName = game.worldSummary?.worldName;
  const worldDescription = game.worldSummary?.description;
  const universe = resolveUniverse(
    game.worldSummary?.universe, game.narrativeOverview, worldName, worldDescription, game.tone,
  );

  if (wantReroll) {
    try {
      const rolled = await genAppearanceDossier({
        characterIdea: character.characterIdea,
        unitDesc: character.unitData?.desc,
        worldName, worldDescription,
        tone: game.tone,
        targetLanguage: character.appearanceDossier_lang ?? character.characterIdea_translated_lang,
        gameNid,
        knownRace: character.appearanceDossier?.race,
        universe: universe?.label,
      });
      character.appearanceDossier = rolled.dossier;
      character.appearanceDossier_translated = rolled.dossierTranslated;
      character.appearanceDossier_lang = rolled.lang;
      insertGame(game);
      console.log(
        `[portrait-generate] ${unitNid}: rerolled look (seed=${rolled.seed}, universe=${universeLabel(universe)}) before image generation`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return json({ success: false, error: `Appearance reroll failed: ${msg}` }, 502);
    }
  }

  let dossier = character.appearanceDossier!;
  try {
    const refresh = await refreshDossierSnapshot({
      dossier,
      characterIdea: character.characterIdea,
      unitDesc: character.unitData?.desc,
      gameNid, worldName, worldDescription,
      tone: game.tone,
      targetLanguage: character.appearanceDossier_lang,
      universe: universe?.label ?? null,
    });
    dossier = refresh.dossier;
    if (refresh.changed) {
      character.appearanceDossier = refresh.dossier;
      if (refresh.translatedPatch) {
        character.appearanceDossier_translated = {
          ...(character.appearanceDossier_translated ?? {}),
          ...refresh.translatedPatch,
        };
      }
      insertGame(game);
    }
  } catch (err) {
    console.warn(
      `[portrait-generate] dossier refresh unavailable for ${unitNid}:`,
      err instanceof Error ? err.message : String(err),
    );
  }

  const prompt = buildPortraitPrompt(dossier, promptContextForCharacter(character, game));
  const promptHash = await hashPrompt(prompt);
  const { generator: requestedGenerator, source: generatorSource } = await resolveGenerator();
  console.log(
    `[portrait-generate] ${unitNid}: generator=${requestedGenerator ?? "(proxy GUI default)"} [${generatorSource}], prompt ${prompt.length} chars`,
  );

  const job: Job = { status: "running", startedAt: Date.now(), promptHash };
  jobs.set(k, job);

  try {
    const requestBody: Record<string, unknown> = {
      prompt: `Generate an image.
${prompt}`,
      n: 1,
      size: REQUEST_SIZE,
      response_format: "b64_json",
    };
    if (requestedGenerator) requestBody.generator = requestedGenerator;

    let res: Response;
    try {
      res = await fetch(PROXY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch (err) {
      throw new Error(`Image proxy not reachable at ${PROXY_URL}. Start it: python main.py (mantella_deepseek), auto-mode ON. ${err instanceof Error ? err.message : String(err)}`);
    }

    // deno-lint-ignore no-explicit-any
    let payload: any = null;
    try { payload = await res.json(); } catch { /* ignore */ }

    if (!res.ok) {
      const msg = payload?.message || payload?.error?.message || (typeof payload?.error === "string" ? payload.error : "") || `HTTP ${res.status}`;
      const hint = res.status === 409
        ? " (proxy GUI: auto-mode ON, no other generation running; qwen_chat also needs model=qwen)"
        : res.status === 429
        ? " (quota: chat limit or Studio credits exhausted)"
        : res.status === 503
        ? " (proxy GUI: browser connected & logged into chat.qwen.ai; Studio enters via the «Создать» button)"
        : "";
      throw new Error(`Image generation failed: ${msg}${hint}`);
    }

    const b64 = payload?.data?.[0]?.b64_json;
    if (typeof b64 !== "string" || !b64) throw new Error("Proxy returned no image data");

    const usedGenerator = typeof payload?.generator === "string" && payload.generator.trim()
      ? payload.generator.trim()
      : (requestedGenerator ?? "unknown");
    const usedModel = typeof payload?.model === "string" ? payload.model : "";
    if (requestedGenerator && usedGenerator !== "unknown" && usedGenerator !== requestedGenerator) {
      console.warn(
        `[portrait-generate] ${unitNid}: generator mismatch — requested "${requestedGenerator}", proxy used "${usedGenerator}"`,
      );
    }

    let bytes: Uint8Array;
    try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); }
    catch { throw new Error("Proxy image is not valid base64"); }

    if (!isPng(bytes)) {
      try {
        const decoded = await decode(bytes);
        const frame = decoded instanceof Image ? decoded : (decoded as unknown as Image[])[0];
        if (!frame) throw new Error("no decodable frame");
        bytes = new Uint8Array(await frame.encode());
      } catch (err) {
        throw new Error(`The generator returned a non-PNG image and conversion failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const size = pngSize(bytes);
    const width = size?.width ?? 0;
    const height = size?.height ?? 0;
    const imageBase64 = bytesToBase64(bytes);
    const savedAt = Date.now();

    job.status = "done";
    job.imageBase64 = imageBase64;
    job.width = width;
    job.height = height;
    job.promptHash = promptHash;
    job.generator = usedGenerator;
    job.savedAt = savedAt;

    // 🆕 saveCache пишет consumed:false — свежая генерация снова авто-сохранится один раз
    await saveCache(gameNid, unitNid, bytes, width, height, promptHash, usedGenerator, savedAt);

    const ratio = width && height ? (width / height).toFixed(3) : "?";
    console.log(
      `[portrait-generate] ${unitNid}: ${width}x${height} (aspect ${ratio}, want 1.333), ${(bytes.length / 1024).toFixed(0)} KB, generator=${usedGenerator}${usedModel ? ` (${usedModel})` : ""} — cached`,
    );

    return json({ success: true, imageBase64, width, height, generator: usedGenerator });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    job.status = "error";
    job.error = msg;
    return json({ success: false, error: msg }, 502);
  }
}