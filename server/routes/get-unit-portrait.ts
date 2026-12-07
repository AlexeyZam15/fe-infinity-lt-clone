import { join } from "https://deno.land/std@0.224.0/path/mod.ts";

const PROJECT_ROOT = Deno.cwd();
const LT_MAKER_DIR = join(PROJECT_ROOT, "..", "lt-maker-fork");

/**
 * GET /unit-portrait?unitNid=X
 *
 * Возвращает portrait_nid из units.json для данного юнита.
 * Это то же имя файла, что использует Lex Talionis и LT Maker.
 */
export default async function handleGetUnitPortrait(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const unitNid = url.searchParams.get("unitNid");

  if (!unitNid) {
    return new Response(
      JSON.stringify({ error: "unitNid is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Ищем юнита во всех .ltproj проектах
  try {
    for await (const entry of Deno.readDir(LT_MAKER_DIR)) {
      if (!entry.isDirectory || !entry.name.endsWith(".ltproj")) continue;

      const unitsPath = join(
        LT_MAKER_DIR,
        entry.name,
        "game_data",
        "units.json"
      );

      try {
        const content = await Deno.readTextFile(unitsPath);
        const units = JSON.parse(content) as Array<{
          nid?: string;
          portrait_nid?: string;
        }>;

        const unit = units.find((u) => u.nid === unitNid);
        if (unit?.portrait_nid) {
          console.log(
            `[get-unit-portrait] ✓ ${unitNid} → ${unit.portrait_nid} (from ${entry.name})`
          );
          return new Response(
            JSON.stringify({
              success: true,
              unitNid,
              portraitNid: unit.portrait_nid,
              project: entry.name,
            }),
            {
              headers: {
                "Content-Type": "application/json",
                "Cache-Control": "no-cache, must-revalidate",
              },
            }
          );
        }
      } catch {
        // ignore this project
      }
    }
  } catch (err) {
    console.warn(`[get-unit-portrait] Error scanning projects:`, err);
  }

  // Не найден ни в одном проекте
  console.log(`[get-unit-portrait] ✗ ${unitNid} NOT FOUND in any project`);
  return new Response(
    JSON.stringify({
      success: false,
      unitNid,
      error: "Unit not found in any project",
    }),
    {
      status: 404,
      headers: { "Content-Type": "application/json" },
    }
  );
}

export { handleGetUnitPortrait };