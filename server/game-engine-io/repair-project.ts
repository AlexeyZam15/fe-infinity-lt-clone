import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

export interface RepairReport {
  success: boolean;
  message: string;
  fixedItems: string[];
  errors: string[];
}

/**
 * Repairs common structural issues in an LT Maker project that cause engine crashes.
 * Uses ONLY native Deno APIs to avoid dependency conflicts with deprecated std modules.
 *
 * Semantics:
 * - success === false  -> hard failure (unreadable/invalid catalog, unresolved path, write error, exception).
 * - success === true   -> repair ran fine; missing images are reported as warnings in errors[].
 */
export default async function repairProject(
  projectNameEndingInDotLtProj: string
): Promise<RepairReport> {
  const logger = getCurrentLogger();
  logger.info("Starting project repair...", { project: projectNameEndingInDotLtProj });

  const report: RepairReport = {
    success: true,
    message: "",
    fixedItems: [],
    errors: [],
  };

  let hardFailure = false;

  try {
    // 1. Fix Tileset NID case mismatches
    hardFailure = await fixTilesetNidCase(projectNameEndingInDotLtProj, report);

    // 2. Fix Tilesets Image Paths with Smart Matching
    if (!hardFailure) {
      hardFailure = await fixTilesetImagesSmart(projectNameEndingInDotLtProj, report);
    }
  } catch (err) {
    hardFailure = true;
    report.errors.push(String(err));
    logger.error("Repair failed critically", { error: err });
  }

  if (hardFailure) {
    report.success = false;
    report.message = "Repair failed. See errors for details.";
  } else if (report.fixedItems.length > 0) {
    report.message = `Successfully repaired ${report.fixedItems.length} item(s).`;
    if (report.errors.length > 0) {
      report.message += ` ${report.errors.length} warning(s) need manual attention.`;
    }
  } else if (report.errors.length > 0) {
    report.success = true;
    report.message = `Nothing to repair. ${report.errors.length} warning(s) need manual attention.`;
  } else {
    report.message = "No repairs needed. Project looks healthy.";
  }

  return report;
}

/**
 * Fixes case mismatches between tileset NIDs in tileset.json and references in tilemap_data/*.json.
 * Returns true on hard failure (cannot read/write files).
 */
async function fixTilesetNidCase(
  projectNameEndingInDotLtProj: string,
  report: RepairReport
): Promise<boolean> {
  const logger = getCurrentLogger();

  const tilesetJsonRelPath = `${projectNameEndingInDotLtProj}/resources/tilesets/tileset.json`;
  const tilemapDataRelPath = `${projectNameEndingInDotLtProj}/resources/tilemaps/tilemap_data`;

  let tilesetJsonAbsPath: string;
  let tilemapDataAbsPath: string;

  try {
    tilesetJsonAbsPath = getPathWithinLtMaker(tilesetJsonRelPath);
    tilemapDataAbsPath = getPathWithinLtMaker(tilemapDataRelPath);
  } catch (err) {
    report.errors.push(`Cannot resolve lt-maker path: ${String(err)}`);
    logger.error("Cannot resolve lt-maker path", { error: err });
    return true;
  }

  // Check if tileset.json exists
  try {
    await Deno.stat(tilesetJsonAbsPath);
  } catch (_err) {
    report.errors.push(`Tileset JSON not found at ${tilesetJsonRelPath}`);
    return true;
  }

  // Read tileset.json
  let tilesetsData: any[];
  try {
    const content = await Deno.readTextFile(tilesetJsonAbsPath);
    tilesetsData = JSON.parse(content);
  } catch (err) {
    report.errors.push(`Failed to parse tileset.json: ${String(err)}`);
    return true;
  }

  if (!Array.isArray(tilesetsData)) {
    report.errors.push("tileset.json is not an array.");
    return true;
  }

  // Build case-insensitive map: lowercase nid -> entry
  const nidMap = new Map<string, any>();
  for (const entry of tilesetsData) {
    if (entry.nid) {
      nidMap.set(entry.nid.toLowerCase(), entry);
    }
  }

  // Collect all tileset NIDs used in tilemap_data/*.json
  const usedNids = new Set<string>();
  try {
    for await (const entry of Deno.readDir(tilemapDataAbsPath)) {
      if (entry.isFile && entry.name.endsWith(".json")) {
        const tilemapPath = `${tilemapDataAbsPath}/${entry.name}`;
        try {
          const content = await Deno.readTextFile(tilemapPath);
          const tilemaps = JSON.parse(content);

          // tilemaps can be array or single object
          const maps = Array.isArray(tilemaps) ? tilemaps : [tilemaps];
          for (const map of maps) {
            if (map.tilesets && Array.isArray(map.tilesets)) {
              for (const nid of map.tilesets) {
                if (typeof nid === "string") {
                  usedNids.add(nid);
                }
              }
            }
          }
        } catch (err) {
          logger.warn(`Could not parse tilemap ${entry.name}: ${String(err)}`);
        }
      }
    }
  } catch (err) {
    report.errors.push(`Could not read tilemap_data directory: ${String(err)}`);
    return true;
  }

  // Check for case mismatches and fix them
  let modified = false;
  for (const usedNid of usedNids) {
    const usedNidLower = usedNid.toLowerCase();
    const entry = nidMap.get(usedNidLower);

    if (entry && entry.nid !== usedNid) {
      // Case mismatch found: update the entry's nid to match what tilemaps expect
      const oldNid = entry.nid;
      entry.nid = usedNid;
      modified = true;
      report.fixedItems.push(`Fixed nid case for '${usedNid}' (was '${oldNid}') in tileset.json`);
      logger.info(`Fixed nid case: '${oldNid}' -> '${usedNid}'`);
    }
  }

  // Write back if modified
  if (modified) {
    try {
      await Deno.writeTextFile(tilesetJsonAbsPath, JSON.stringify(tilesetsData, null, 2));
      logger.info("Saved updated tileset.json with corrected NID cases");
    } catch (err) {
      report.errors.push(`Failed to save updated tileset.json: ${String(err)}`);
      return true;
    }
  }

  return false;
}

/**
 * Returns true when a HARD failure happened (catalog missing/invalid, path unresolved,
 * directory unreadable, write failed). Missing image files are soft warnings: they are
 * pushed into report.errors but do not make the whole repair a failure.
 */
async function fixTilesetImagesSmart(
  projectNameEndingInDotLtProj: string,
  report: RepairReport
): Promise<boolean> {
  const logger = getCurrentLogger();

  const tilesetJsonRelPath = `${projectNameEndingInDotLtProj}/resources/tilesets/tileset.json`;
  const tilesetsDirRelPath = `${projectNameEndingInDotLtProj}/resources/tilesets`;

  let tilesetJsonAbsPath: string;
  let tilesetsDirAbsPath: string;

  try {
    tilesetJsonAbsPath = getPathWithinLtMaker(tilesetJsonRelPath);
    tilesetsDirAbsPath = getPathWithinLtMaker(tilesetsDirRelPath);
  } catch (err) {
    report.errors.push(`Cannot resolve lt-maker path: ${String(err)}`);
    logger.error("Cannot resolve lt-maker path", { error: err });
    return true;
  }

  // Check if JSON exists using native stat
  try {
    await Deno.stat(tilesetJsonAbsPath);
  } catch (_err) {
    report.errors.push(`Tileset JSON not found at ${tilesetJsonRelPath}`);
    return true;
  }

  let tilesetsData: any[];
  try {
    const content = await Deno.readTextFile(tilesetJsonAbsPath);
    tilesetsData = JSON.parse(content);
  } catch (err) {
    report.errors.push(`Failed to parse tileset.json: ${String(err)}`);
    return true;
  }

  if (!Array.isArray(tilesetsData)) {
    report.errors.push("tileset.json is not an array.");
    return true;
  }

  let modified = false;

  // List available images using Deno.readDir (Async Iterator)
  const availableImages = new Map<string, string>(); // lowercase name -> real filename

  try {
    for await (const entry of Deno.readDir(tilesetsDirAbsPath)) {
      if (entry.isFile && (entry.name.toLowerCase().endsWith(".png") || entry.name.toLowerCase().endsWith(".jpg"))) {
        availableImages.set(entry.name.toLowerCase(), entry.name);
      }
    }
  } catch (err) {
    report.errors.push(`Could not read tilesets directory: ${String(err)}`);
    return true;
  }

  for (const tileset of tilesetsData) {
    if (!tileset.nid) continue;

    const expectedFileNameLower = `${tileset.nid}.png`.toLowerCase();

    let correctFileName: string | null = null;

    // 1. Exact match check
    if (availableImages.has(expectedFileNameLower)) {
      correctFileName = availableImages.get(expectedFileNameLower)!;
    }
    // 2. Fuzzy match with normalization
    else {
      // Normalize NID: remove all non-alphanumeric characters and lowercase
      const normalizedNid = tileset.nid.toLowerCase().replace(/[^a-z0-9]/g, "");

      for (const [imgNameLower, imgRealName] of availableImages.entries()) {
        const baseImgName = imgNameLower.replace(/\.(png|jpg)$/, "");
        const normalizedImgName = baseImgName.replace(/[^a-z0-9]/g, "");

        // Case A: Normalized image name is a substring of normalized NID (min 6 chars)
        if (normalizedImgName.length >= 6 && normalizedNid.includes(normalizedImgName)) {
          correctFileName = imgRealName;
          break;
        }

        // Case B: Normalized NID is a substring of normalized image name (min 6 chars)
        if (normalizedNid.length >= 6 && normalizedImgName.includes(normalizedNid)) {
          correctFileName = imgRealName;
          break;
        }
      }
    }

    if (correctFileName) {
      const newPath = `resources/tilesets/${correctFileName}`;

      // Only update if different from current or missing
      if (!tileset.image || tileset.image !== newPath) {
        tileset.image = newPath;
        modified = true;
        report.fixedItems.push(`Fixed image path for '${tileset.nid}' -> ${newPath}`);
        logger.info(`Repaired image path for '${tileset.nid}'. Set to: ${newPath}`);
      }
    } else {
      logger.warn(`Could not find matching image file for tileset NID: ${tileset.nid}`);
      report.errors.push(`Missing image file for tileset: ${tileset.nid}`);
    }
  }

  if (modified) {
    try {
      await Deno.writeTextFile(tilesetJsonAbsPath, JSON.stringify(tilesetsData, null, 2));
      logger.info("Saved repaired tileset.json");
    } catch (err) {
      report.errors.push(`Failed to save repaired tileset.json: ${String(err)}`);
      return true;
    }
  }

  return false;
}