// ============================================================================
// 🆕 POST /portrait-manager/generate { gameNid, unitNid }
// 🆕 GET  /portrait-manager/generate-result?gameNid&unitNid
//
// Промпт строится СЕРВЕРОМ из актуального досье + tone (без LLM) → локальный
// прокси :5000 /v1/images/generations (Qwen в браузере) → сырой PNG → base64.
//
// 🆕 УСТОЙЧИВОСТЬ К ЗАКРЫТИЮ КАРТОЧКИ: результат кэшируется (память + диск
// data/generated-portraits/), а повторный POST для того же персонажа, пока_job
// ещё идёт, НЕ запускает вторую генерацию в Qwen (дедуп). Модалка при открытии
// читает generate-result и восстанавливает превью / спиннер.
// ============================================================================
import { Image, decode } from "imagescript";
import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import { getGameByNid } from "@/db/games.ts";
import { buildPortraitPrompt } from "@/ai/build-portrait-prompt.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";

const PROXY_URL = Deno.env.get("IMAGE_PROXY_URL") ?? "http://127.0.0.1:5000/v1/images/generations";
const FETCH_TIMEOUT_MS = 320_000;
const CACHE_DIR = getPathWithinServer("data/generated-portraits");

interface Job {
  status: "running" | "done" | "error";
  startedAt: number;
  imageBase64?: string;
  width?: number;
  height?: number;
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

async function saveCache(g: string, u: string, bytes: Uint8Array, w: number, h: number): Promise<void> {
  try {
    await ensureDir(CACHE_DIR);
    const base = join(CACHE_DIR, safeFile(g, u));
    await Deno.writeFile(`${base}.png`, bytes);
    await Deno.writeTextFile(`${base}.json`, JSON.stringify({ width: w, height: h, savedAt: Date.now() }));
  } catch (e) {
    console.warn("[portrait-generate] cache write failed:", e);
  }
}
async function readCache(g: string, u: string): Promise<{ imageBase64: string; width: number; height: number } | null> {
  try {
    const base = join(CACHE_DIR, safeFile(g, u));
    const bytes = await Deno.readFile(`${base}.png`);
    const meta = JSON.parse(await Deno.readTextFile(`${base}.json`));
    return { imageBase64: bytesToBase64(bytes), width: meta.width ?? 0, height: meta.height ?? 0 };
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
  const job = jobs.get(keyOf(g, u));
  if (job) {
    if (job.status === "done") return json({ success: true, status: "done", imageBase64: job.imageBase64, width: job.width, height: job.height });
    if (job.status === "error") return json({ success: true, status: "error", error: job.error });
    return json({ success: true, status: "running" });
  }
  const cached = await readCache(g, u);
  if (cached) return json({ success: true, status: "done", ...cached });
  return json({ success: true, status: "idle" });
}

// POST /portrait-manager/generate
export async function handlePortraitManagerGenerate(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ success: false, error: "Method Not Allowed" }, 405);

  const body = await req.json().catch(() => null);
  const gameNid = typeof body?.gameNid === "string" ? body.gameNid : "";
  const unitNid = typeof body?.unitNid === "string" ? body.unitNid : "";
  if (!gameNid || !unitNid) return json({ success: false, error: "gameNid and unitNid are required" }, 400);

  const k = keyOf(gameNid, unitNid);
  const existing = jobs.get(k);
  if (existing?.status === "running") {
    // 🆕 Дедуп: не шлём второй запрос в Qwen, клиент поллит generate-result.
    return json({ success: true, running: true });
  }

  const game = getGameByNid(gameNid);
  if (!game) return json({ success: false, error: "Game not found" }, 404);
  const character = game.characters.find(
    (c) => (c.unitData?.nid || c.characterIdea?.firstName) === unitNid
  );
  if (!character) return json({ success: false, error: "Character not found" }, 404);
  if (!character.appearanceDossier) {
    return json({ success: false, error: "No appearance dossier — press «Generate appearance» first." }, 400);
  }

  const prompt = buildPortraitPrompt(character.appearanceDossier, {
    tone: game.tone,
    worldName: game.worldSummary?.worldName,
  });

  const job: Job = { status: "running", startedAt: Date.now() };
  jobs.set(k, job);

  try {
    let res: Response;
    try {
      res = await fetch(PROXY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: `Generate an image.\n\n${prompt}`, model: "qwen-image", n: 1, size: "1024x1024", response_format: "b64_json" }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch (err) {
      throw new Error(`Image proxy not reachable at ${PROXY_URL}. Start it: python main.py (mantella_deepseek), model=qwen. ${err instanceof Error ? err.message : String(err)}`);
    }

    // deno-lint-ignore no-explicit-any
    let payload: any = null;
    try { payload = await res.json(); } catch { /* ignore */ }
    if (!res.ok) {
      const msg = payload?.message || payload?.error?.message || (typeof payload?.error === "string" ? payload.error : "") || `HTTP ${res.status}`;
      const hint = res.status === 409 ? " (proxy GUI: model=qwen, auto-mode ON, no other generation running)" : res.status === 503 ? " (proxy GUI: browser connected & logged into chat.qwen.ai)" : "";
      throw new Error(`Image generation failed: ${msg}${hint}`);
    }

    const b64 = payload?.data?.[0]?.b64_json;
    if (typeof b64 !== "string" || !b64) throw new Error("Proxy returned no image data");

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
        throw new Error(`Qwen returned a non-PNG image and conversion failed: ${err instanceof Error ? err.message : String(err)}`);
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
    await saveCache(gameNid, unitNid, bytes, width, height);

    console.log(`[portrait-generate] ${unitNid}: ${width}x${height}, ${(bytes.length / 1024).toFixed(0)} KB (cached)`);
    return json({ success: true, imageBase64, width, height });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    job.status = "error";
    job.error = msg;
    return json({ success: false, error: msg }, 502);
  }
}