// ============================================================================
// POST /portrait-manager/assign — назначение портрета юниту проекта:
// копия PNG в *.ltproj + portraits.json (offsets) + units.json + БД игры.
// ============================================================================
import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import type { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import { allPortraitOptions } from "@/portrait-processing/all-portrait-options.ts";
import { applyPortraitLibraryOverlay } from "@/portrait-processing/portrait-library-store.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { getGameByNid, insertGame } from "@/db/games.ts";

const PORTRAITS_DIR = getPathWithinServer("assets/portraits");
const CHECKPOINT_FILE = getPathWithinServer("data/portrait-checkpoints/portrait-metadata.json");

interface UnitJsonRow { nid?: string; portrait_nid?: string; [k: string]: unknown }
interface PortraitJsonRow {
  nid: string;
  blinking_offset: [number, number];
  smiling_offset: [number, number];
  info_offset: number;
  [k: string]: unknown;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\.png$/i, "");
  if (!name || /[\/\\]|\.\.|\0/.test(name)) return null;
  return name;
}

async function fileExists(path: string): Promise<boolean> {
  try { await Deno.stat(path); return true; } catch { return false; }
}

async function findLibraryMetadata(name: string): Promise<PortraitMetadata | null> {
  applyPortraitLibraryOverlay();
  const fromTs = allPortraitOptions.find((m) => m.originalName === name);
  if (fromTs) return fromTs;
  try {
    const raw = JSON.parse(await Deno.readTextFile(CHECKPOINT_FILE));
    // deno-lint-ignore no-explicit-any
    const entries: any[] = Array.isArray(raw) ? raw : Object.values(raw ?? {});
    for (const m of entries) if (m?.originalName === name) return m as PortraitMetadata;
  } catch { /* optional */ }
  return null;
}

export async function handlePortraitManagerAssign(req: Request): Promise<Response> {
  try {
    const body = await req.json().catch(() => null);
    if (!body) return jsonResponse({ success: false, error: "Invalid JSON body" }, 400);

    const directory = typeof body.directory === "string" ? body.directory.trim() : "";
    if (!directory || !directory.endsWith(".ltproj") || directory.includes("..") || directory.includes("/") || directory.includes("\\")) {
      return jsonResponse({ success: false, error: "Invalid directory" }, 400);
    }
    const unitNid = typeof body.unitNid === "string" ? body.unitNid.trim() : "";
    if (!unitNid || /[\/\\]|\.\.|\0/.test(unitNid)) {
      return jsonResponse({ success: false, error: "Invalid unitNid" }, 400);
    }
    const name = cleanName(body.portraitName);
    if (!name) return jsonResponse({ success: false, error: "Invalid portraitName" }, 400);

    const projectPath = getPathWithinLtMaker(directory);
    try {
      const st = await Deno.stat(projectPath);
      if (!st.isDirectory) throw new Error();
    } catch {
      return jsonResponse({ success: false, error: `Project "${directory}" not found` }, 404);
    }

    const libraryPng = join(PORTRAITS_DIR, `${name}.png`);
    if (!(await fileExists(libraryPng))) {
      return jsonResponse({ success: false, error: `Portrait "${name}" has no PNG` }, 404);
    }

    const meta = await findLibraryMetadata(name);
    const blinkingOffset: [number, number] = meta?.blinkingOffset ?? [0, 0];
    const smilingOffset: [number, number] = meta?.smilingOffset ?? [0, 0];

    const unitsPath = getPathWithinLtMaker(`${directory}/game_data/units.json`);
    let units: UnitJsonRow[];
    try {
      const p = JSON.parse(await Deno.readTextFile(unitsPath));
      if (!Array.isArray(p)) throw new Error();
      units = p;
    } catch (err) {
      return jsonResponse({ success: false, error: `Cannot read units.json: ${err}` }, 404);
    }
    const unit = units.find((u) => u?.nid === unitNid);
    if (!unit) return jsonResponse({ success: false, error: `Unit "${unitNid}" not found` }, 404);

    const previousPortraitNid = typeof unit.portrait_nid === "string" ? unit.portrait_nid : null;
    const destDir = getPathWithinLtMaker(`${directory}/resources/portraits`);
    await ensureDir(destDir);

    if (previousPortraitNid === name) {
      // nid не меняется, но копия могла устареть после правки в менеджере
      await Deno.copyFile(libraryPng, join(destDir, `${name}.png`));
      return jsonResponse({
        success: true,
        unchanged: true,
        portraitNid: name,
        metadata: meta ?? null,
        gameUpdated: false,
        previousPortraitNid,
      });
    }

    await Deno.copyFile(libraryPng, join(destDir, `${name}.png`));

    const portraitsJsonPath = join(destDir, "portraits.json");
    const entry: PortraitJsonRow = {
      nid: name,
      blinking_offset: blinkingOffset,
      smiling_offset: smilingOffset,
      info_offset: 0,
    };
    let rows: PortraitJsonRow[] = [];
    try {
      const p = JSON.parse(await Deno.readTextFile(portraitsJsonPath));
      if (Array.isArray(p)) rows = p;
    } catch { /* create */ }
    const ri = rows.findIndex((p) => p?.nid === name);
    if (ri >= 0) rows[ri] = { ...rows[ri], ...entry };
    else rows.push(entry);
    await Deno.writeTextFile(portraitsJsonPath, JSON.stringify(rows, null, 2));

    unit.portrait_nid = name;
    await Deno.writeTextFile(unitsPath, JSON.stringify(units, null, 2));

    let gameUpdated = false;
    const gameNid = typeof body.gameNid === "string" ? body.gameNid.trim() : "";
    if (gameNid) {
      try {
        const game = getGameByNid(gameNid);
        if (game) {
          for (const c of game.characters ?? []) {
            if (c?.unitData?.nid === unitNid || c?.characterIdea?.firstName === unitNid) {
              c.unitData = { ...c.unitData, portrait_nid: name };
              if (meta) c.portraitMetadata = meta;
            }
          }
          const used = new Set(game.usedPortraits ?? []);
          used.add(name);
          if (previousPortraitNid && previousPortraitNid !== name) {
            const still = (game.characters ?? []).some((c) =>
              c?.unitData?.portrait_nid === previousPortraitNid ||
              c?.portraitMetadata?.originalName === previousPortraitNid
            );
            if (!still) used.delete(previousPortraitNid);
          }
          game.usedPortraits = [...used];
          insertGame(game);
          gameUpdated = true;
        }
      } catch (err) {
        console.error("[portrait-manager] DB assign:", err);
      }
    }

    return jsonResponse({
      success: true,
      portraitNid: name,
      metadata: meta ?? null,
      gameUpdated,
      previousPortraitNid,
    });
  } catch (err) {
    return jsonResponse({ success: false, error: String(err) }, 500);
  }
}