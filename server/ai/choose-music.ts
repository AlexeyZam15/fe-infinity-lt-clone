import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { sluggify } from "@/lib/sluggify.ts";
import concatAllMusicOptions from "@/music-processing/concat-all-music-options.ts";
import { z } from "zod";
import type { SongMetadata } from "@/music-processing/types/song-list-with-links.ts";

export default async function chooseMusic({ scenario, disallowedSongIds = [] }: { scenario: string; disallowedSongIds?: string[]; }): Promise<string> {
  const logger = getCurrentLogger();
  const optionsJson = concatAllMusicOptions();
  let options: SongMetadata[] = JSON.parse(optionsJson);

  // Filter out disallowed songs
  if (disallowedSongIds.length > 0) {
    options = options.filter(option => !disallowedSongIds.includes(sluggify(option.songName)));
    if (options.length === 0) {
      logger.warn("All songs were filtered out by disallowedSongIds");
      throw new Error("No available songs after filtering disallowed songs");
    }
  }

  const schema = z.object({ songName: z.string() });
  const systemMessage = `You are given a description of a scenario and a list of song metadata options in JSON format.
Choose the most appropriate songName from the options based on the scenario.
Return an object with a single property songName set to the chosen name.`;

  let songName: string | undefined;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const result = await generateStructuredData({
      fnName: "allSongsInContext",
      schema,
      systemMessage,
      prompt: `scenario: ${scenario}\noptions: ${JSON.stringify(options)}`,
      model: "fast",
    });
    songName = result.songName;
    if (!songName) {
      throw new Error("No songName returned from LLM.");
    }
    if (options.some((opt) => opt.songName === songName)) {
      break;
    }
    logger.warn(`Chosen songName "${songName}" not in options, retrying (${attempt}/3).`);
    songName = undefined;
  }

  if (!songName) {
    throw new Error("LLM did not choose a valid songName after 3 attempts.");
  }

  const sluggified = sluggify(songName!);
  logger.debug("LLM chose music track:", { scenario, songName, sluggified, disallowedSongIds });
  return sluggified;
}

/**
 * Batched version: choose multiple music tracks in a single AI call.
 * Each scenario has a key for identification in the result.
 */
export async function chooseMultipleMusic({
  scenarios,
  disallowedSongIds = [],
}: {
  scenarios: Array<{ key: string; description: string }>;
  disallowedSongIds?: string[];
}): Promise<Record<string, string>> {
  const logger = getCurrentLogger();
  const optionsJson = concatAllMusicOptions();
  let options: SongMetadata[] = JSON.parse(optionsJson);

  if (disallowedSongIds.length > 0) {
    options = options.filter(
      (option) => !disallowedSongIds.includes(sluggify(option.songName))
    );
    if (options.length === 0) {
      logger.warn("All songs were filtered out by disallowedSongIds");
      throw new Error("No available songs after filtering disallowed songs");
    }
  }

  const schema = z.object({
    choices: z.record(z.string(), z.string()),
  });

  const systemMessage = `You are given a list of scenario descriptions (each with a key) and a list of song metadata options in JSON format.
For EACH scenario, choose the most appropriate songName from the options.
Return a JSON object with a "choices" property that is a record mapping each scenario key to the chosen song name.

Example: { "choices": { "playerPhase": "Song Name 1", "enemyPhase": "Song Name 2" } }

Do not add commentary. Use ONLY song names from the provided options list.`;

  const prompt = JSON.stringify({
    scenarios: scenarios.map((s) => ({ key: s.key, description: s.description })),
    options,
  });

  const { choices } = await generateStructuredData({
    fnName: "batchChooseMusic",
    schema,
    systemMessage,
    prompt,
    model: "fast",
  });

  // Validate all choices and sluggify
  const result: Record<string, string> = {};
  const validSongNames = new Set(options.map((o) => o.songName));

  for (const scenario of scenarios) {
    const chosen = choices[scenario.key];
    if (!chosen || !validSongNames.has(chosen)) {
      logger.warn(
        `Invalid or missing song choice for key "${scenario.key}": "${chosen}". Falling back to first option.`
      );
      result[scenario.key] = sluggify(options[0].songName);
    } else {
      result[scenario.key] = sluggify(chosen);
    }
  }

  logger.debug("Batch chose music:", { scenarios: scenarios.map(s => s.key), result });
  return result;
}

if (import.meta.main) {
  // chapter battle
  chooseMusic({ scenario: "Rumors spread swiftly that supporters of the executed commander are plotting revenge. As the group moves through the lively Jester's Fields—now shadowed with suspicion—they are ambushed by masked agitators from the Order of the Glorious Blade, seeking to avenge their fallen and discredit the heroes. In the chaos, Marin attempts to mediate, using her sharp wit to stall the attackers, while Evelyn and Silas protect festival-goers. Cassandra, disturbed by the consequences of their decision, fights with renewed determination, while Alden works to disarm magical traps set by the vengeful agitators. Midway through the battle, the party discovers a Vulnerary dropped by a fleeing combatant.", disallowedSongIds: ["hyrule-castle"] })
    .then((res) => {
      console.log("Chosen music track name:", res);
    })
    .catch((err) => {
      console.error("Error choosing music:", err);
    });
}