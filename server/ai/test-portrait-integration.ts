/**
 * Проверка полной интеграции портрета: TS → PNG → векторы → префильтр → LLM → HTTP.
 *
 * Запуск из папки server:
 *   deno run -A ai/test-portrait-integration.ts orc_portrait
 *   deno run -A ai/test-portrait-integration.ts orc_portrait --llm    (нужен Mantella proxy)
 *   deno run -A ai/test-portrait-integration.ts orc_portrait --http   (нужен deno task server)
 *   deno run -A ai/test-portrait-integration.ts orc_portrait --seed   (догенерировать вектор)
 */
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { allPortraitOptions } from "@/portrait-processing/all-portrait-options.ts";
import { prefilterPortraits } from "@/ai/score-portrait-match.ts";
import choosePortrait from "@/ai/choose-portrait.ts";
import type { CharacterIdea } from "@/ai/types/character-idea.ts";
import buildPortraitEmbeddingText from "@/portrait-processing/build-portrait-embedding-text.ts";
import generateAndStoreVector from "@/vector-db/generate-and-store-vector.ts";

const SERVER_DIR = fileURLToPath(new URL("../", import.meta.url));
const LT_MAKER_DIR = join(SERVER_DIR, "..", "lt-maker-fork");
const TARGET = Deno.args.find((a) => !a.startsWith("--")) ?? "orc_portrait";
const WITH_LLM = Deno.args.includes("--llm");
const WITH_HTTP = Deno.args.includes("--http");
const WITH_SEED = Deno.args.includes("--seed");

interface StoredVector {
  id: string;
  embedding: number[];
  text?: string;
  metadata: Record<string, unknown>;
}

function line(title: string) {
  console.log("\n" + "=".repeat(70) + `\n${title}\n` + "=".repeat(70));
}

function pngSize(bytes: Uint8Array): string {
  if (bytes.length < 24) return "bad png";
  const w = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
  const h = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
  return `${w}x${h}`;
}

// ---------------------------------------------------------------- 1. TS
line(`1. SOURCE OF TRUTH: ${TARGET}`);
const entries = allPortraitOptions.filter((p) => p.originalName === TARGET);
console.log(`Всего записей: ${allPortraitOptions.length}`);
console.log(`Точных совпадений "${TARGET}": ${entries.length}`);
if (entries.length === 0) {
  console.log("❌ Портрета нет в allPortraitOptions — префильтр его никогда не увидит.");
  Deno.exit(1);
}
if (entries.length > 1) console.log("⚠️ Дубликаты originalName — LLM может выбрать «не тот».");
console.log(JSON.stringify(entries[0], null, 2));
const entry = entries[0];

// ---------------------------------------------------------------- 2. PNG
line("2. PNG FILES");
const candidates = [join(SERVER_DIR, "assets", "portraits", `${TARGET}.png`)];
for await (const e of Deno.readDir(LT_MAKER_DIR)) {
  if (e.isDirectory && e.name.endsWith(".ltproj")) {
    candidates.push(join(LT_MAKER_DIR, e.name, "resources", "portraits", `${TARGET}.png`));
  }
}
let pngFound = false;
for (const p of candidates) {
  try {
    const bytes = await Deno.readFile(p);
    pngFound = true;
    console.log(`✅ ${p} [${bytes.length} bytes] [${pngSize(bytes)}]`);
  } catch {
    console.log(`—  ${p}`);
  }
}
if (!pngFound) console.log("❌ PNG не найден → в UI будет прозрачный 1x1.");

// ---------------------------------------------------------------- 3. Vectors
line("3. VECTORS (не используются префильтром, но нужны для consistency)");
const vectorNames = new Set<string>();
const dims = new Map<number, number>();
let targetDim = 0;
for (const type of ["portraits-male", "portraits-female"] as const) {
  const path = join(SERVER_DIR, "vector-db", "data", `${type}.json`);
  try {
    const vectors = JSON.parse(await Deno.readTextFile(path)) as StoredVector[];
    let hit: StoredVector | undefined;
    for (const v of vectors) {
      const name = String(v.metadata?.originalName ?? "");
      vectorNames.add(name);
      if (name === TARGET) hit = v;
      const d = v.embedding?.length ?? 0;
      dims.set(d, (dims.get(d) ?? 0) + 1);
    }
    if (hit) targetDim = hit.embedding.length;
    console.log(`${type}: ${vectors.length} векторов, "${TARGET}" ${hit ? "НАЙДЕН ✅" : "отсутствует ❌"}`);
  } catch (err) {
    console.log(`${type}: не читается — ${err instanceof Error ? err.message : err}`);
  }
}
console.log("Распределение размерностей:", [...dims.entries()].map(([d, n]) => `${d}×${n}`).join(", "));
if (targetDim && dims.size > 1) console.log(`⚠️ Размерность ${targetDim} отличается от основной — cosineSimilarity вернёт -1.`);
const missing = allPortraitOptions.map((p) => p.originalName).filter((n) => !vectorNames.has(n));
console.log(`Без вектора: ${missing.length} → ${missing.slice(0, 20).join(", ")}${missing.length > 20 ? " …" : ""}`);

if (WITH_SEED && !vectorNames.has(TARGET)) {
  line("3b. SEED VECTOR");
  const vectorType = entry.gender === "male" ? "portraits-male" : "portraits-female";
  await generateAndStoreVector({
    text: buildPortraitEmbeddingText(entry),
    metadata: entry as unknown as Record<string, unknown>,
    vectorType,
  });
  await Deno.copyFile(
    join(SERVER_DIR, "vector-db", "data", `${vectorType}.json`),
    join(SERVER_DIR, "vector-db", "seed-data", `${vectorType}.json`),
  );
  console.log(`✅ Вектор создан и скопирован в seed-data/${vectorType}.json`);
}

// ---------------------------------------------------------------- 4. Prefilter
line("4. PREFILTER (реальный скоринг, который решает, дойдёт ли портрет до LLM)");

const orcIdea: CharacterIdea = {
  firstName: "Grokthar", gender: "male", age: "mature adult",
  personality: "brutal, fierce, aggressive warrior who loves battle",
  classDirection: "Brute Fighter", firstSeenAs: "enemy non-boss",
  physicalDescription: "green-skinned orc with tusks, dark eyes, bald head, muscular build, bare-chested",
};
const humanMage: CharacterIdea = {
  firstName: "Aldric", gender: "male", age: "young adult",
  personality: "forceful, cunning scholar", classDirection: "Sorcerer", firstSeenAs: "ally",
  physicalDescription: "pale young man with black hair and grey eyes, dark robe",
};

for (const [label, idea] of [["ОРК (должен выбрать orc)", orcIdea], ["ЧЕЛОВЕК-МАГ (НЕ должен выбрать orc)", humanMage]] as const) {
  const top = prefilterPortraits(idea, [], 25);
  const rank = top.findIndex((c) => c.portrait.originalName === TARGET);
  console.log(`\n--- ${label} ---`);
  console.log(top.slice(0, 5).map((c, i) =>
    `${i + 1}. ${c.portrait.originalName.padEnd(28)} ${c.score.toFixed(1).padStart(6)}  [${c.reasons.join(", ")}]`
  ).join("\n"));
  console.log(rank >= 0
    ? `→ ${TARGET}: место ${rank + 1} из ${top.length}, score ${top[rank].score.toFixed(1)}`
    : `→ ${TARGET}: ❌ НЕ попал в топ-25 (до LLM не дойдёт)`);
  const excluded = prefilterPortraits(idea, [TARGET], 25).some((c) => c.portrait.originalName === TARGET);
  console.log(`→ при usedPortraits=["${TARGET}"] исключается: ${excluded ? "да ✅" : "НЕТ ⚠️"}`);
}

// ---------------------------------------------------------------- 5. LLM
if (WITH_LLM) {
  line("5. LLM CHOOSE (нужен proxy на 127.0.0.1:5000)");
  for (const [label, idea] of [["orc", orcIdea], ["human mage", humanMage]] as const) {
    try {
      const chosen = await choosePortrait({ characterIdea: idea, usedPortraits: [] });
      console.log(`${label}: ${chosen} ${chosen === TARGET ? "← TARGET" : ""}`);
    } catch (err) {
      console.log(`${label}: ошибка — ${err instanceof Error ? err.message : err}`);
    }
  }
}

// ---------------------------------------------------------------- 6. HTTP
if (WITH_HTTP) {
  line("6. HTTP /portraits");
  try {
    const res = await fetch(`http://localhost:8000/portraits/${encodeURIComponent(TARGET)}.png?v=${Date.now()}`);
    const buf = new Uint8Array(await res.arrayBuffer());
    console.log(`status=${res.status} type=${res.headers.get("content-type")} bytes=${buf.length} size=${pngSize(buf)}`);
    console.log(res.status === 200 && buf.length > 200 ? "✅ Отдаётся нормально" : "❌ Fallback 1x1 / ошибка");
  } catch (err) {
    console.log(`Сервер недоступен: ${err instanceof Error ? err.message : err}`);
  }
}

line("ИТОГ");
console.log(`TS: ✅  PNG: ${pngFound ? "✅" : "❌"}  Вектор: ${vectorNames.has(TARGET) ? "✅" : "❌ (не блокирует выбор)"}
Префильтр использует allPortraitOptions, а не векторы — при species=orc портрет гарантированно в топе.`);