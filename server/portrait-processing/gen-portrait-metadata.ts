import {
  PortraitMetadata,
  PortraitMetadataSchema,
} from "@/types/portraits/portrait-metadata.ts";
import generateStructuredDataWithImage from "../ai/lib/generate-structured-data-with-image.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import autoFramePortrait from "@/portrait-processing/auto-frame-portrait.ts";
import {
  getPortraitMetadataFromCheckpoint,
  savePortraitMetadataToCheckpoint
} from "./portrait-metadata-checkpoint.ts";

const systemMessage = `Generate metadata for a portrait of this character.
Guidelines:
- "vibe" should be a three-word description of the character's vibe separated by commas.
- "hairstyle": the haircut/style in 2-6 words, separate from the colour (e.g. "short cropped", "long braided", "topknot", "shoulder-length mane"). Use "bald" for a bare head and "covered" if the hair is fully hidden under headgear. Omit if unclear.
- "accessories" should include any eye wear, jewelry, etc.
- If you do not know the character's gender, default to "male"
- "species": include ONLY if the character is clearly non-human (e.g. orc, goblin, elf, dwarf, lizardman, dragon, demon). Use a single lowercase word. Omit for humans.
- "skinColor": include only for notable non-human skin colors (e.g. green, blue, red, grey). Omit for normal human skin tones.
- "distinctiveFeatures": a short comma-separated list of prominent non-human traits (e.g. tusks, pointed ears, horns, scales, fangs). Omit if none.
If the thing does not exist, simply do not include it in the return value. For example if there is no facial hair or accessories, simply don't include the "facialHair" or "accessories" field in the return value.`;

export default async function genPortraitMetadata(
  imagePath: string,
  forceRefresh = false,
): Promise<PortraitMetadata> {
  // Check if portrait metadata already exists in checkpoint (unless forced refresh)
  if (!forceRefresh) {
    const cachedMetadata = await getPortraitMetadataFromCheckpoint(imagePath);
    if (cachedMetadata) {
      // Старые записи checkpoint без species/skinColor/distinctiveFeatures/hairstyle
      // остаются валидными — все новые поля опциональные.
      console.log(`Using cached portrait metadata for: ${imagePath}`);
      return cachedMetadata;
    }
  }

  console.log(`${forceRefresh ? "Force refreshing" : "Not found in checkpoint"}, processing portrait: ${imagePath}`);

  const metadata = await generateStructuredDataWithImage({
    systemMessage,
    imagePath,
    schema: PortraitMetadataSchema.omit({
      originalName: true,
      smilingOffset: true,
      blinkingOffset: true,
    }),
  });

  const originalName = imagePath
    .split("/")
    .pop()
    ?.replace(/\.png$/, "");

  if (!originalName) {
    throw new Error(
      "Failed to extract original name from image path: " + imagePath
    );
  }

  const { blinkingOffset, smilingOffset } = await autoFramePortrait(imagePath);

  const portraitMetadata: PortraitMetadata = {
    ...metadata,
    originalName,
    blinkingOffset,
    smilingOffset,
  };

  // Save portrait metadata to checkpoint for future use
  await savePortraitMetadataToCheckpoint(imagePath, portraitMetadata);
  console.log(`Saved portrait metadata to checkpoint for: ${imagePath}`);

  return portraitMetadata;
}

if (import.meta.main) {
  const res = await genPortraitMetadata(
    getPathWithinServer("assets/test/portrait0.png")
  );
  console.log(res);
}