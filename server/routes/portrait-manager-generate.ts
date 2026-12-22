// ============================================================================
// POST /portrait-manager/generate { gameNid, unitNid, reroll? }
// GET  /portrait-manager/generate-result?gameNid&unitNid
//
// Промпт строится СЕРВЕРОМ из снапшота досье + стилистики истории (tone +
// описание мира, без доверия клиенту) → локальный прокси :5000
// /v1/images/generations → сырой PNG → base64.
//
// 🆕 FIX 2026-12-22: ГЕНЕРАТОР БОЛЬШЕ НЕ ПОДМЕНЯЕТСЯ ЧАТОМ.
// Раньше в теле уходило `model: "qwen-image"` без `generator`. У прокси
// (src/image_gen.py::_generator_from_request) правило: «generator важнее
// model; без него — по model, иначе выбор GUI», а алиас qwen* → qwen_chat.
// Итог: выбранный в GUI qwen_studio игнорировался и картинка рисовалась в чате.
// Теперь:
//   • `model` НЕ отправляется вообще;
//   • `generator` берётся из PORTRAIT_IMAGE_GENERATOR (env-override) либо из
//     GET-пробы /v1/images/generations (текущий выбор GUI) и уходит явно;
//   • проба недоступна → поле опускаем, прокси сам возьмёт выбор GUI;
//   • фактический генератор из ответа логируется, возвращается клиенту и
//     пишется в кэш; расхождение «запросили ≠ получили» — warning.
//
// 🆕 v20.3: промпт БЛОЧНЫЙ (LIGHTING / EYES / EXPRESSION / Subject / SKIN TONE /
// DETAILS / RENDERING), кадр = tight head-and-shoulders 4:3 1K, бюст без
// предметов. Перед сборкой refreshDossierSnapshot дозаливает расу из лора,
// выравнивает raceTraits по канону расы (без LLM) и пересобирает промпт.
// reroll:true = сначала НОВЫЙ случайный ролл внешности (раса sticky).
//
// 🆕 UNIVERSE CANON: вселенная игры пробрасывается в ролл и в освежение снапшота.
//
// 🆕 АСПЕКТ: прокси поле size ИГНОРИРУЕТ — 4:3 и 1K заданы В САМОМ ПРОМПТЕ;
// REQUEST_SIZE = 1024x768 держим согласованным с каноном. Studio форсит 1K×1.
//
// КЭШ ПРИВЯЗАН К ПРОМПТУ: в .json пишется promptHash; новый ролл → новый
// промпт → старое превью штатно становится stale.
// 🆕 CACHE_VERSION: превью, сделанные прежним (чатовым) путём, помечаются stale,
// чтобы после фикса кнопка не показывала старую картинку как готовую.
// Возвращается ПОЛНОРАЗМЕРНЫЙ оригинал: /portrait-manager/add кладёт его в
// originals/ и запекает библиотечный кадр 96×80 (optimize-portrait-png.ts).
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

// 🆕 4:3 (1024 / 768 = 1.333) — совпадает с каноном промпта v20.3.
const REQUEST_SIZE = "1024x768";

/**
 * 🆕 Явный override генератора: "qwen_studio" | "qwen_chat" (алиасы прокси тоже
 * понимает: wan / studio / chat / qwen). Пусто/не задано → уважаем выбор GUI.
 */
const GENERATOR_OVERRIDE = (Deno.env.get("PORTRAIT_IMAGE_GENERATOR") ?? "").trim() || null;

/** 🆕 Версия формата кэша: 2 = генератор-aware (после фикса подмены чатом). */
const CACHE_VERSION = 2;

interface Job {
  status: "running" | "done" | "error";
  startedAt: number;
  imageBase64?: string;
  width?: number;
  height?: number;
  promptHash?: string;
  generator?: string;
  error?: string;
}

const jobs = new Map<string, Job>();

function keyOf(g: string, u: string): string {
  return `${g}::${u}`;
}

function safeFile(g: string, u: string): string {
  return `${g}__${u}`.replace(/[^a-zA-Z0-9_-]/g, "_");
}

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
  } catch {
    return "";
  }
}

/**
 * 🆕 Какой генератор использовать.
 *   1) env PORTRAIT_IMAGE_GENERATOR — жёсткий override;
 *   2) GET-проба прокси → текущий выбор GUI (qwen_studio / qwen_chat);
 *   3) null — поле generator не отправляем, прокси решит сам по GUI.
 * Проба дешёвая (без генерации) и нефатальная.
 */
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
  } catch {
    /* прокси не ответил на пробу — не фатально, положимся на выбор GUI */
  }
  return { generator: null, source: "proxy-default" };
}

/** Текущий канонический промпт персонажа (null — игру/персонажа не прочитать). */
function currentPrompt(gameNid: string, unitNid: string): string | null {
  try {
    const game = getGameByNid(gameNid);
    if (!game) return null;
    const character = game.characters.find(
      (c) => (c.unitData?.nid || c.characterIdea?.firstName) === unitNid,
    );
    if (!character?.appearanceDossier) return null;
    return buildPortraitPrompt(character.appearanceDossier, promptContextForCharacter(character, game));
  } catch {
    return null;
  }
}

async function saveCache(
  g: string,
  u: string,
  bytes: Uint8Array,
  w: number,
  h: number,
  promptHash: string,
  generator: string,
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
        savedAt: Date.now(),
      }),
    );
  } catch (e) {
    console.warn("[portrait-generate] cache write failed:", e);
  }
}

async function readCache(
  g: string,
  u: string,
): Promise<{
  imageBase64: string;
  width: number;
  height: number;
  promptHash: string;
  generator: string;
  version: number;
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
    };
  } catch {
    return null;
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
    // результат, полученный по устаревшему промпту, не выдаём за готовый
    if (hash && job.promptHash && job.promptHash !== hash) {
      return json({ success: true, status: "idle", stale: true });
    }
    return json({
      success: true,
      status: "done",
      imageBase64: job.imageBase64,
      width: job.width,
      height: job.height,
      generator: job.generator,
    });
  }

  const cached = await readCache(g, u);
  if (cached) {
    // 🆕 Превью старого формата (сделано до фикса генератора) — не «готово».
    if (cached.version !== CACHE_VERSION) {
      return json({ success: true, status: "idle", stale: true });
    }
    if (hash && cached.promptHash !== hash) {
      return json({ success: true, status: "idle", stale: true });
    }
    return json({
      success: true,
      status: "done",
      imageBase64: cached.imageBase64,
      width: cached.width,
      height: cached.height,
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
  if (existing?.status === "running") {
    // Дедуп: не шлём второй запрос в генератор, клиент поллит generate-result.
    return json({ success: true, running: true });
  }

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

  // 🆕 Канон вселенной игры (явное поле → детект по лору/миру/тону).
  const universe = resolveUniverse(
    game.worldSummary?.universe,
    game.narrativeOverview,
    worldName,
    worldDescription,
    game.tone,
  );

  // 🎲 reroll: новый случайный ролл внешности перед картинкой.
  if (wantReroll) {
    try {
      const rolled = await genAppearanceDossier({
        characterIdea: character.characterIdea,
        unitDesc: character.unitData?.desc,
        worldName,
        worldDescription,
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
      gameNid,
      worldName,
      worldDescription,
      tone: game.tone,
      targetLanguage: character.appearanceDossier_lang,
      // 🆕 Канон расы выравнивается по вселенной игры, а не по «общей» прозе.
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

  // 🆕 Генератор: env-override → выбор GUI (проба) → пусть решает сам прокси.
  const { generator: requestedGenerator, source: generatorSource } = await resolveGenerator();
  console.log(
    `[portrait-generate] ${unitNid}: generator=${requestedGenerator ?? "(proxy GUI default)"} [${generatorSource}], prompt ${prompt.length} chars`,
  );

  const job: Job = { status: "running", startedAt: Date.now(), promptHash };
  jobs.set(k, job);

  try {
    // 🆕 `model` НЕ отправляем: у прокси он перебивает выбор GUI и уводит в чат.
    const requestBody: Record<string, unknown> = {
      prompt: `Generate an image.\n${prompt}`,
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

    // 🆕 Фактический генератор/модель из ответа прокси — источник правды.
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

    job.status = "done";
    job.imageBase64 = imageBase64;
    job.width = width;
    job.height = height;
    job.promptHash = promptHash;
    job.generator = usedGenerator;
    await saveCache(gameNid, unitNid, bytes, width, height, promptHash, usedGenerator);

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