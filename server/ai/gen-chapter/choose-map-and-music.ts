import chooseMap from "@/ai/choose-map.ts";
import { chooseMultipleMusic } from "@/ai/choose-music.ts";
import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { sluggify } from "@/lib/sluggify.ts";
import concatAllMusicOptions from "@/music-processing/concat-all-music-options.ts";
import type { SongMetadata } from "@/music-processing/types/song-list-with-links.ts";
import { allMapOptions } from "@/map-processing/all-map-options.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { MapMetadata } from "@/types/maps/map-metadata.ts";
import similaritySearch from "@/vector-db/similarity-search.ts";
import { z } from "zod";

export interface ChooseMapAndMusicParams {
  chapterIdea: ChapterIdea;
  usedMapNames?: string[];
  forceSmallMap?: boolean;
  disallowedSongIds?: string[];
}

export interface ChooseMapAndMusicResult {
  chosenMapName: string;
  playerPhaseMusic: string;
  enemyPhaseMusic: string;
  introMusic: string;
  outroMusic: string;
}

interface EphemeralMapOption {
  ephemeralId: "A" | "B" | "C";
  id: string;
  originalName?: string;
  similarityScore: number;
  metadata: Record<string, unknown>;
}

function buildMapSearchQuery(chapterIdea: ChapterIdea): string {
  const parts = [
    chapterIdea.title,
    chapterIdea.battle,
    chapterIdea.intro,
    chapterIdea.outro,
    chapterIdea.enemyFaction?.name,
    chapterIdea.boss?.classDirection,
  ].filter(Boolean);

  const query = parts.join(". ").replace(/\s+/g, " ").trim();
  return query.slice(0, 180);
}

function getMusicScenarios(chapterIdea: ChapterIdea) {
  return [
    {
      key: "playerPhase",
      description: `Player phase music for battle. Should be fast-paced and exciting and uplifting. Battle: ${chapterIdea.battle}`,
    },
    {
      key: "enemyPhase",
      description: `Enemy phase music for battle. Battle: ${chapterIdea.battle}`,
    },
    {
      key: "intro",
      description: `Music for intro scene. Title: ${chapterIdea.title}. Description: ${chapterIdea.intro}`,
    },
    {
      key: "outro",
      description: `Music for conclusion scene. Title: ${chapterIdea.title}. Description: ${chapterIdea.outro}`,
    },
  ];
}

/**
 * Validates that a map file exists on disk and has required structure.
 */
async function isValidMapOnDisk(mapName: string): Promise<boolean> {
  const jsonPath = getPathWithinServer(`assets/maps/${mapName}.json`);
  try {
    // Check existence first
    await Deno.stat(jsonPath);

    // Read and parse to ensure it's valid JSON with required fields
    const text = await Deno.readTextFile(jsonPath);
    const data = JSON.parse(text);

    // Basic structural checks for LT Maker maps
    if (!data.size || !Array.isArray(data.size)) return false;
    if (!data.tilesets || !Array.isArray(data.tilesets)) return false;

    // Ensure at least one tileset has an image reference (even if just a placeholder name)
    // Note: Some engines might allow empty images for logic-only tiles, but usually crash if None.
    // We check if the array is not empty. Deep validation of image paths happens in engine.
    if (data.tilesets.length === 0) return false;

    return true;
  } catch (_err) {
    return false;
  }
}

async function getLocalFallbackMap(
  usedMapNames: string[],
  forceSmallMap: boolean
): Promise<string> {
  const logger = getCurrentLogger();

  let candidates = allMapOptions.filter(
    (m) => !usedMapNames.includes(m.originalName)
  );

  if (candidates.length === 0) {
    logger.warn("All maps are already used, reusing maps in local fallback.");
    candidates = [...allMapOptions];
  }

  if (candidates.length === 0) {
    throw new Error("No map options available at all.");
  }

  // Filter by validity on disk FIRST
  const validCandidates: typeof candidates = [];
  for (const map of candidates) {
    if (await isValidMapOnDisk(map.originalName)) {
      validCandidates.push(map);
    }
  }

  if (validCandidates.length === 0) {
    logger.error("CRITICAL: No valid map files found on disk among options!");
    // Last resort: pick any option name, hoping it exists or failing loudly later
    return candidates[0].originalName;
  }

  let finalCandidates = validCandidates;

  if (forceSmallMap) {
    const smallValidCandidates: typeof finalCandidates = [];
    for (const map of finalCandidates) {
      const jsonPath = getPathWithinServer(`assets/maps/${map.originalName}.json`);
      try {
        const jsonText = await Deno.readTextFile(jsonPath);
        const mapData = JSON.parse(jsonText) as { size?: unknown };

        if (
          Array.isArray(mapData.size) &&
          typeof mapData.size[0] === "number" &&
          typeof mapData.size[1] === "number" &&
          mapData.size[0] <= 17 &&
          mapData.size[1] <= 17
        ) {
          smallValidCandidates.push(map);
        }
      } catch (_err) {
        // Skip unreadable
      }
    }

    if (smallValidCandidates.length > 0) {
      finalCandidates = smallValidCandidates;
    } else {
      logger.warn("No small VALID maps found even in fallback, returning any valid map.");
    }
  }

  const chosen = finalCandidates[Math.floor(Math.random() * finalCandidates.length)];
  logger.warn("Using local fallback map.", {
    originalName: chosen.originalName,
  });

  return chosen.originalName;
}

const combinedSchema = z.object({
  chosenMapId: z.enum(["A", "B", "C"]),
  music: z.record(z.string(), z.string()),
});

async function chooseMapAndMusicBatch(
  params: ChooseMapAndMusicParams
): Promise<ChooseMapAndMusicResult> {
  const logger = getCurrentLogger();
  const {
    chapterIdea,
    usedMapNames = [],
    forceSmallMap = false,
    disallowedSongIds = [],
  } = params;

  const optionsJson = concatAllMusicOptions();
  let musicOptions: SongMetadata[] = JSON.parse(optionsJson);

  if (disallowedSongIds.length > 0) {
    musicOptions = musicOptions.filter(
      (option) => !disallowedSongIds.includes(sluggify(option.songName))
    );

    if (musicOptions.length === 0) {
      throw new Error("No available songs after filtering disallowed songs.");
    }
  }

  const searchQuery = buildMapSearchQuery(chapterIdea);

  const limit = forceSmallMap ? 15 : 5;
  const topResults = await similaritySearch<MapMetadata>({
    query: searchQuery,
    limit,
    vectorType: "maps",
  });

  let filteredResults = topResults.filter((res) => {
    const originalName = (res.metadata?.originalName as string) || "";
    return !usedMapNames.includes(originalName);
  });

  // CRITICAL FILTER: Only keep results that exist on disk and are structurally valid
  const validVectorResults: typeof filteredResults = [];
  for (const res of filteredResults) {
    const originalName = (res.metadata?.originalName as string) || "";
    if (!originalName) continue;

    if (await isValidMapOnDisk(originalName)) {
      validVectorResults.push(res);
    } else {
      logger.debug(`Skipping invalid/non-existent map from vector search: ${originalName}`);
    }
  }

  if (forceSmallMap) {
    const smallResults: typeof validVectorResults = [];

    for (const res of validVectorResults) {
      const originalName = (res.metadata?.originalName as string) || "";
      if (!originalName) continue;

      const jsonPath = getPathWithinServer(`assets/maps/${originalName}.json`);

      try {
        const jsonText = await Deno.readTextFile(jsonPath);
        const mapData = JSON.parse(jsonText) as { size?: unknown };
        const size = mapData.size;

        if (
          Array.isArray(size) &&
          typeof size[0] === "number" &&
          typeof size[1] === "number" &&
          size[0] <= 17 &&
          size[1] <= 17
        ) {
          smallResults.push(res);
        }
      } catch (_err) {
        // Skip unreadable
      }
    }

    filteredResults = smallResults;
  } else {
    filteredResults = validVectorResults;
  }

  let ephemeralOptions: EphemeralMapOption[];

  if (filteredResults.length === 0) {
    logger.warn("No valid maps found via vector search + disk check. Using local fallback.");
    const fallbackName = await getLocalFallbackMap(usedMapNames, forceSmallMap);
    ephemeralOptions = [
      {
        ephemeralId: "A",
        id: fallbackName,
        originalName: fallbackName,
        similarityScore: 0,
        metadata: { originalName: fallbackName },
      },
    ];
  } else {
    ephemeralOptions = filteredResults.slice(0, 3).map((res, idx) => {
      const ephemeralId = idx === 0 ? "A" : idx === 1 ? "B" : "C";
      return {
        ephemeralId,
        id: res.id,
        originalName: (res.metadata?.originalName as string) || "",
        similarityScore: res.score,
        metadata: (res.metadata ?? {}) as unknown as Record<string, unknown>,
      };
    });
  }

  const systemMessage = `You are a Fire Emblem fangame map and music chooser.

You receive:
- A ChapterIdea.
- Up to 3 map options with ephemeralId A/B/C. These maps have been verified to exist on disk.
- A list of music options.
- A list of music scenarios with keys.

Return one JSON object:
{
  "chosenMapId": "A",
  "music": {
    "playerPhase": "Exact Song Name",
    "enemyPhase": "Exact Song Name",
    "intro": "Exact Song Name",
    "outro": "Exact Song Name"
  }
}

Rules:
- chosenMapId must be one of the provided map ephemeralIds.
- Music values must be exact songName values from the provided music options.
- Do not add commentary.
- Do not invent map IDs or song names.`;

  const prompt = JSON.stringify({
    chapterIdea,
    mapOptions: ephemeralOptions,
    musicOptions,
    scenarios: getMusicScenarios(chapterIdea),
  });

  const result = await generateStructuredData({
    fnName: "chooseMapAndMusic",
    schema: combinedSchema,
    systemMessage,
    prompt,
    temperature: 0.3,
    model: "fast",
  });

  const chosenMapOption =
    ephemeralOptions.find((opt) => opt.ephemeralId === result.chosenMapId) ??
    ephemeralOptions[0];

  const chosenMapName = chosenMapOption.originalName || chosenMapOption.id;

  // Final sanity check before returning
  if (!(await isValidMapOnDisk(chosenMapName))) {
     logger.error("LLM chose an invalid map despite pre-filtering! Forcing local fallback.", { chosenMapName });
     const fallbackName = await getLocalFallbackMap(usedMapNames, forceSmallMap);
     return {
       chosenMapName: fallbackName,
       playerPhaseMusic: sluggify(musicOptions[0].songName), // Simple fallback music too
       enemyPhaseMusic: sluggify(musicOptions[0].songName),
       introMusic: sluggify(musicOptions[0].songName),
       outroMusic: sluggify(musicOptions[0].songName),
     };
  }

  const validSongNames = new Set(musicOptions.map((o) => o.songName));
  const fallbackSong = sluggify(musicOptions[0].songName);

  function pickSong(key: string): string {
    const chosen = result.music?.[key];
    if (chosen && validSongNames.has(chosen)) {
      return sluggify(chosen);
    }

    logger.warn("Invalid or missing music choice, using fallback.", {
      key,
      chosen,
    });

    return fallbackSong;
  }

  logger.info("Chose map and music in one batched call.", {
    chosenMapName,
  });

  return {
    chosenMapName,
    playerPhaseMusic: pickSong("playerPhase"),
    enemyPhaseMusic: pickSong("enemyPhase"),
    introMusic: pickSong("intro"),
    outroMusic: pickSong("outro"),
  };
}

export default async function chooseMapAndMusic(
  params: ChooseMapAndMusicParams
): Promise<ChooseMapAndMusicResult> {
  const logger = getCurrentLogger();
  const {
    chapterIdea,
    usedMapNames = [],
    forceSmallMap = false,
    disallowedSongIds = [],
  } = params;

  try {
    return await chooseMapAndMusicBatch(params);
  } catch (err) {
    logger.warn("chooseMapAndMusic batch failed, falling back to separate calls.", {
      error: err,
    });

    // Even in fallback, we should ideally use validated maps,
    // but chooseMap itself might have its own issues.
    // For now, we rely on the old chooseMap which might still fail if vector DB is bad.
    // But since we fixed the main path, this fallback is less critical.

    const [chosenMapName, musicChoices] = await Promise.all([
      chooseMap({
        chapterIdea,
        usedMapNames,
        forceSmallMap,
      }),
      chooseMultipleMusic({
        scenarios: getMusicScenarios(chapterIdea),
        disallowedSongIds,
      }),
    ]);

    return {
      chosenMapName,
      playerPhaseMusic: musicChoices.playerPhase,
      enemyPhaseMusic: musicChoices.enemyPhase,
      introMusic: musicChoices.intro,
      outroMusic: musicChoices.outro,
    };
  }
}