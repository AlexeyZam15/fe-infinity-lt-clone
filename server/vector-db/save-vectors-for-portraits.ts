import { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import generateAndStoreVector from "./generate-and-store-vector.ts";
import { VectorType } from "./types/vector-type.ts";
import buildPortraitEmbeddingText from "@/portrait-processing/build-portrait-embedding-text.ts";

export default async function saveVectorsForAllPortraits(
  portraitMetadatas: PortraitMetadata[]
): Promise<void> {
  for (const portraitMetadata of portraitMetadatas) {
    // Старый формат (без species/skinColor/distinctiveFeatures) даёт тот же текст,
    // что и раньше — старые векторы не нужно пересчитывать.
    const text = buildPortraitEmbeddingText(portraitMetadata);

    // Determine which gender-specific table to use
    const vectorType: VectorType =
      portraitMetadata.gender === "male"
        ? "portraits-male"
        : "portraits-female";

    await generateAndStoreVector({
      text,
      metadata: portraitMetadata,
      vectorType,
    });
  }
}

if (import.meta.main) {
  const samplePortraits: PortraitMetadata[] = [
    {
      gender: "male",
      age: "mature adult",
      hairColor: "silver",
      eyeColor: "red",
      vibe: "mysterious, regal, enigmatic",
      clothing: "dark robe with gold accents",
      originalName: "portrait-1",
      blinkingOffset: [32, 24],
      smilingOffset: [32, 40],
    },
    {
      gender: "female",
      age: "young adult",
      hairColor: "purple",
      eyeColor: "purple",
      vibe: "confident, bold, adventurous",
      clothing: "red and gold outfit",
      accessories: "earrings, headband",
      originalName: "portrait-2",
      blinkingOffset: [24, 24],
      smilingOffset: [24, 40],
    },
  ];

  saveVectorsForAllPortraits(samplePortraits)
    .then(() => console.log("Saved vectors for portraits"))
    .catch(console.error);
}