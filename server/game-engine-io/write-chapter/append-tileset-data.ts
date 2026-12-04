import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import readOrCreateJSON from "@/game-engine-io/read-or-create-json.ts";
import { Logger } from "@/lib/logger.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

type TilesetData = {
  nid: string;
  image: string; // ADDED: Required by engine to load texture
  terrain_grid: Record<string, unknown>;
  autotiles: Record<string, unknown>;
};

export default async function appendTilesetData({
  projectNameEndingInDotLtProj,
  mapNid,
}: {
  projectNameEndingInDotLtProj: string;
  mapNid: string;
}): Promise<void> {
  const logger = getCurrentLogger();
  const filePath = getPathWithinLtMaker(
    `${projectNameEndingInDotLtProj}/resources/tilesets/tileset.json`
  );

  // Construct the relative path to the tileset image within the project resources
  // Assuming images are copied to resources/tilesets/<name>.png by copyTilesetsToProject
  const imagePath = `resources/tilesets/${mapNid}.png`;

  const newTileset: TilesetData = {
    nid: mapNid,
    image: imagePath, // SET IMAGE PATH
    terrain_grid: {},
    autotiles: {},
  };

  const [tilesets, wasFallback] = await readOrCreateJSON<TilesetData[]>(
    filePath,
    [newTileset],
    projectNameEndingInDotLtProj
  );

  if (wasFallback) {
    return;
  }

  if (tilesets.some((t) => t.nid === mapNid)) {
    logger.info(`Tileset data with nid ${mapNid} already exists. Skipping...`);
    return;
  }

  tilesets.push(newTileset);
  await Deno.writeTextFile(filePath, JSON.stringify(tilesets, null, 2));

  logger.debug(`Appended tileset data for ${mapNid} with image path: ${imagePath}`);
}

if (import.meta.main) {
  await appendTilesetData({
    projectNameEndingInDotLtProj: "_test.ltproj",
    mapNid: "SomeMap",
  });
  console.log("Appended tileset data successfully.");
}