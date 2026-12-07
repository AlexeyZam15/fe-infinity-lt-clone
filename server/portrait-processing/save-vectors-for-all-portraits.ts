import shortUuid from "@/lib/short-uuid.ts";
import { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import generateAndStoreVector from "../vector-db/generate-and-store-vector.ts";
import { VectorType } from "../vector-db/types/vector-type.ts";
import buildPortraitEmbeddingText from "./build-portrait-embedding-text.ts";

export default async function saveVectorsForAllPortraits(
  portraitMetadatas: PortraitMetadata[]
): Promise<void> {
  let maleCount = 0;
  let femaleCount = 0;

  console.log(`Processing ${portraitMetadatas.length} portraits...`);

  for (const portraitMetadata of portraitMetadatas) {
    // Поддержка обоих форматов:
    // - старый (без species/skinColor/distinctiveFeatures) -> текст идентичен прежнему,
    //   существующие векторы остаются валидными;
    // - новый -> дополнительные строки дописываются в конец.
    const text = buildPortraitEmbeddingText(portraitMetadata);

    // Determine which gender-specific table to use
    const genderSpecificVectorType: VectorType =
      portraitMetadata.gender === "male"
        ? "portraits-male"
        : "portraits-female";

    // Update count
    if (portraitMetadata.gender === "male") {
      maleCount++;
    } else {
      femaleCount++;
    }

    // Save to gender-specific table
    await generateAndStoreVector({
      id: shortUuid(),
      text,
      metadata: portraitMetadata,
      vectorType: genderSpecificVectorType,
    });
  }

  console.log(
    `Finished processing portraits: ${maleCount} male, ${femaleCount} female`
  );
}

if (import.meta.main) {
  await saveVectorsForAllPortraits([
    {
      gender: "male",
      age: "mature adult",
      hairColor: "silver",
      eyeColor: "red",
      vibe: "mysterious, regal, enigmatic",
      clothing: "dark robe with gold accents",
      originalName: "2",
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
      originalName: "3",
      blinkingOffset: [24, 24],
      smilingOffset: [24, 40],
    },
    {
      gender: "male",
      age: "young adult",
      hairColor: "red",
      eyeColor: "yellow",
      vibe: "mysterious, confident, regal",
      clothing: "fur-lined cloak",
      accessories: "earrings",
      originalName: "1",
      blinkingOffset: [24, 24],
      smilingOffset: [24, 40],
    },
    {
      gender: "female",
      age: "young adult",
      hairColor: "teal",
      eyeColor: "purple",
      vibe: "mystical,elegant,calm",
      clothing: "white and gold outfit",
      accessories: "headband, earrings",
      originalName: "0",
      blinkingOffset: [24, 32],
      smilingOffset: [24, 48],
    },
  ]);
}