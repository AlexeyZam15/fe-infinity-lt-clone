import similaritySearch from "@/vector-db/similarity-search.ts";
import { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";

for (const query of [
  "green-skinned orc brute with tusks, brutal warrior in leather armor",
  "sneaky goblin with yellow eyes and large pointed ears",
  "handsome young knight with blue eyes and shiny silver armor", // негативный контроль
]) {
  const res = await similaritySearch<PortraitMetadata>({ vectorType: "portraits-male", query, limit: 5 });
  console.log(`\nQuery: ${query}`);
  for (const r of res) console.log(`  ${r.score.toFixed(4)}  ${r.metadata.originalName}`);
}