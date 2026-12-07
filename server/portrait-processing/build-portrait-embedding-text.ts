import { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";

export default function buildPortraitEmbeddingText(m: PortraitMetadata): string {
  const lines = [
    `Portrait Details:`,
    `Original Name: ${m.originalName}`,
    `Gender: ${m.gender}`,
    `Age: ${m.age}`,
    `Hair Color: ${m.hairColor}`,
    `Eye Color: ${m.eyeColor}`,
    `Vibe: ${m.vibe}`,
    `Clothing: ${m.clothing}`,
    `Headgear: ${m.headgear || "None"}`,
    `Facial Hair: ${m.facialHair || "None"}`,
    `Accessories: ${m.accessories || "None"}`,
  ];
  // Дописываем ТОЛЬКО если поля есть -> для записей старого формата
  // текст байт-в-байт совпадает с прежним, старые векторы остаются валидными.
  if (m.species && m.species.toLowerCase() !== "human") lines.push(`Species: ${m.species}`);
  if (m.skinColor) lines.push(`Skin Color: ${m.skinColor}`);
  if (m.distinctiveFeatures) lines.push(`Distinctive Features: ${m.distinctiveFeatures}`);
  return lines.join("\n");
}