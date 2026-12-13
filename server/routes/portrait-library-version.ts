// ============================================================================
// GET /portrait-library-version?since=<ms>
// Лёгкая «версия библиотеки портретов» для живого обновления картинок на клиенте.
//
// version = максимальный mtime среди PNG библиотеки (server/assets/portraits)
//           и копий внутри всех *.ltproj/resources/portraits.
// changed = имена портретов, чей mtime строго больше since (без .png).
//
// Клиент поллит раз в 5 секунд и бампит ?v= у <img src*="/portraits/">,
// только если что-то реально изменилось. Первый ответ — базовая линия.
// ============================================================================
import { join } from "@std/path";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");

function resolveLtMakerDir(): string {
  try {
    const p = getPathWithinLtMaker("");
    if (p && Deno.statSync(p).isDirectory) return p;
  } catch { /* fallback ниже */ }
  return join(Deno.cwd(), "..", "lt-maker-fork");
}
const LT_MAKER_DIR = resolveLtMakerDir();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function scanDir(
  dir: string,
  since: number,
  changed: Set<string>,
): Promise<{ max: number; count: number }> {
  let max = 0;
  let count = 0;
  try {
    for await (const entry of Deno.readDir(dir)) {
      if (!entry.isFile || !entry.name.toLowerCase().endsWith(".png")) continue;
      count++;
      try {
        const st = await Deno.stat(join(dir, entry.name));
        const mtime = st.mtime?.getTime() ?? 0;
        if (mtime > max) max = mtime;
        if (since > 0 && mtime > since) changed.add(entry.name.replace(/\.png$/i, ""));
      } catch { /* файл исчез между readDir и stat — пропускаем */ }
    }
  } catch { /* каталога нет — пропускаем */ }
  return { max, count };
}

export async function handlePortraitLibraryVersion(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const since = Number(url.searchParams.get("since") ?? "0") || 0;
    const only = url.searchParams.get("directory");
    const directory = only && only.endsWith(".ltproj") && !only.includes("..") &&
        !only.includes("/") && !only.includes("\\")
      ? only
      : null;

    const changed = new Set<string>();
    let version = 0;
    let count = 0;
    let dirs = 0;

    const lib = await scanDir(PORTRAITS_DIR, since, changed);
    version = Math.max(version, lib.max);
    count += lib.count;
    dirs++;

    try {
      for await (const entry of Deno.readDir(LT_MAKER_DIR)) {
        if (!entry.isDirectory || !entry.name.endsWith(".ltproj")) continue;
        if (directory && entry.name !== directory) continue;
        const res = await scanDir(
          join(LT_MAKER_DIR, entry.name, "resources", "portraits"),
          since,
          changed,
        );
        version = Math.max(version, res.max);
        count += res.count;
        dirs++;
      }
    } catch (err) {
      console.warn(`[portrait-version] lt-maker dir unavailable (${LT_MAKER_DIR}):`, err);
    }

    return jsonResponse({
      success: true,
      version,
      since,
      count,
      dirs,
      changed: [...changed].sort(),
    });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}

export default handlePortraitLibraryVersion;