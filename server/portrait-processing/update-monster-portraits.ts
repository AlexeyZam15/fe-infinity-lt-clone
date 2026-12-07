import { allPortraitOptions } from "@/portrait-processing/all-portrait-options.ts";
import buildPortraitEmbeddingText from "@/portrait-processing/build-portrait-embedding-text.ts";
import createEmbedding from "@/vector-db/create-embedding.ts";
import shortUuid from "@/lib/short-uuid.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { savePortraitMetadataToCheckpoint } from "@/portrait-processing/portrait-metadata-checkpoint.ts";

const TARGETS = ["orc_portrait_gba", "goblin_portrait_gba"];

for (const name of TARGETS) {
  const m = allPortraitOptions.find((p) => p.originalName === name);
  if (!m) throw new Error(`${name} не найден в all-portrait-options.ts`);
  if (!m.species) throw new Error(`${name}: нет поля species — запись не обновлена?`);

  const text = buildPortraitEmbeddingText(m);
  console.log(`\n=== ${name} ===\n${text}`);
  const embedding = await createEmbedding({ text });
  const vector = { id: shortUuid(), embedding, metadata: m };

  const file = m.gender === "male" ? "portraits-male.json" : "portraits-female.json";
  for (const rel of [`vector-db/seed-data/${file}`, `vector-db/data/${file}`]) {
    const p = getPathWithinServer(rel);
    let arr: any[] = [];
    try { arr = JSON.parse(await Deno.readTextFile(p)); } catch { /* файла нет — начнём с пустого */ }
    const before = arr.length;
    arr = arr.filter((v) => v?.metadata?.originalName !== name); // выкинуть старый вектор этого портрета
    arr.push(vector);
    await Deno.writeTextFile(p, JSON.stringify(arr, null, 2));
    console.log(`${rel}: ${before} -> ${arr.length}`);
  }

  // Сеем checkpoint: будущий прогон пайплайна возьмёт кэш и не перетрёт ручные метаданные/offset'ы
  await savePortraitMetadataToCheckpoint(`${name}.png`, m);
  console.log(`checkpoint <- ${name}.png`);
}
console.log("\nГотово. Запусти сервер заново.");