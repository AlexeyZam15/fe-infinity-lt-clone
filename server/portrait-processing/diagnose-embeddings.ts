import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import createEmbedding from "@/vector-db/create-embedding.ts";

const arr: any[] = JSON.parse(
  await Deno.readTextFile(getPathWithinServer("vector-db/data/portraits-male.json")),
);

console.log(`Total vectors: ${arr.length}`);
console.log(`First 5 names: ${arr.slice(0, 5).map((v) => v.metadata?.originalName).join(", ")}`);

const dims = new Map<string, number>();
let bad = 0;
for (const v of arr) {
  const e = v.embedding;
  const ok = Array.isArray(e) && e.length > 0 &&
    e.every((x: unknown) => typeof x === "number" && Number.isFinite(x));
  if (!ok) {
    bad++;
    console.log(`BAD: ${v.metadata?.originalName} -> ${Array.isArray(e) ? `len=${e.length}` : typeof e}`);
  } else {
    dims.set(String(e.length), (dims.get(String(e.length)) ?? 0) + 1);
  }
}
console.log(`Dimension histogram (dim -> count):`, Object.fromEntries(dims));
console.log(`Bad vectors: ${bad}`);

for (const v of arr.slice(-2)) {
  console.log(`NEW: ${v.metadata?.originalName} dim=${v.embedding?.length} first3=${JSON.stringify(v.embedding?.slice(0, 3))}`);
}

try {
  const q: any = await createEmbedding({ text: "green-skinned orc brute with tusks" });
  const ok = Array.isArray(q) && q.length > 0 &&
    q.every((x: unknown) => typeof x === "number" && Number.isFinite(x));
  console.log(`Query embedding: isArray=${Array.isArray(q)} len=${q?.length} allFinite=${ok} first3=${JSON.stringify(q?.slice?.(0, 3))}`);
} catch (e) {
  console.log(`createEmbedding THREW: ${e}`);
}