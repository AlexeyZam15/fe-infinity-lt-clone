// ============================================================================
// 🆕 BACKFILL METADATA v3: новые поля JSON для УЖЕ СОЗДАННЫХ портретов и
// персонажей + 🆕 канонизация species (убирает дубли orc/Ork/Ork (Warboss)).
//
// 1) БИБЛИОТЕКА (all-portrait-options + runtime-оверлей):
//    • species отсутствует        → детерминированно "human";
//    • species НЕ канонический    → canonicalSpecies ("Ork (Warboss)" → "orc");
//    • facialExpression / skinColor / не-человеческий species — пакетными LLM-вызовами
//      ИЗ СУЩЕСТВУЮЩЕГО ОПИСАНИЯ портрета (vibe / clothing / traits / headgear…),
//      temperature 0.2, chunks по 20 имён;
//    • запись: runtime-оверлей (upsertPortraitInLibrary) + checkpoint + пересчёт
//      детерминированного эмбеддинга (текст вектора меняется только там, где
//      дописались/изменились строки; species="human" строку не добавляет).
//    Прогресс — маркер data/portrait-checkpoints/portrait-metadata-backfill.json:
//    🆕 версия 3 = повторный прогон также канонизирует species у уже обработанных.
//
// 2) ИГРЫ (db/games): у персонажей с appearanceDossier новые поля портрета
//    добираются ДЕТЕРМИНИРОВАННО ИЗ ИХ ОПИСАНИЯ (без LLM):
//    species ← canonicalSpecies(dossier.race) || "human";
//    facialExpression ← read из dossier.expression; skinColor ← первый тон dossier.skin.
//    🆕 существующий не-канонический species тоже сворачивается. insertGame при изменениях.
//
// Запуск:
//   • автоматически: scheduleMetadataBackfill() из GET /portrait-manager/list
//     (один раз на процесс, fire-and-forget через 5 сек);
//   • вручную: POST /portrait-manager/backfill-metadata
//     или deno task portraits:backfill-metadata.
// ============================================================================
import { ensureDir } from "@std/fs";
import { join } from "@std/path";
import { z } from "zod";
import { allPortraitOptions } from "./all-portrait-options.ts";
import { applyPortraitLibraryOverlay, upsertPortraitInLibrary } from "./portrait-library-store.ts";
import { savePortraitMetadataToCheckpoint } from "./portrait-metadata-checkpoint.ts";
import buildPortraitEmbeddingText from "./build-portrait-embedding-text.ts";
import { canonicalSpecies } from "./canonical-species.ts";
import createEmbedding from "@/vector-db/create-embedding.ts";
import { getVectorStore } from "@/vector-db/init.ts";
import type { VectorType } from "@/vector-db/types/vector-type.ts";
import shortUuid from "@/lib/short-uuid.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { getAllGames, insertGame } from "@/db/games.ts";
import type { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";

const PORTRAIT_VECTOR_TYPES: VectorType[] = ["portraits-male", "portraits-female"];
const SEED_DIR = getPathWithinServer("vector-db/seed-data");
const MARKER_FILE = getPathWithinServer("data/portrait-checkpoints/portrait-metadata-backfill.json");
// 🆕 v3: канонизация species у уже обработанных записей.
const MARKER_VERSION = 3;
const CHUNK_SIZE = 20;

const HUMAN_SPECIES = /^(human|humankind|mortal|person|man|woman|male|female|none|)$/i;

export interface BackfillSummary {
  skipped: boolean;
  portraitsUpdated: number;
  vectorsRefreshed: number;
  gamesUpdated: number;
  charactersUpdated: number;
  chunks: number;
  remaining: number;
}

const EMPTY_SUMMARY: BackfillSummary = {
  skipped: true,
  portraitsUpdated: 0,
  vectorsRefreshed: 0,
  gamesUpdated: 0,
  charactersUpdated: 0,
  chunks: 0,
  remaining: 0,
};

let inFlight = false;
let scheduled = false;

// ============================================================================
// Маркер прогресса
// ============================================================================
interface Marker { version: number; done: string[] }

async function readMarker(): Promise<Set<string>> {
  try {
    const raw = JSON.parse(await Deno.readTextFile(MARKER_FILE)) as Marker;
    if (raw?.version !== MARKER_VERSION || !Array.isArray(raw.done)) return new Set();
    return new Set(raw.done.filter((s) => typeof s === "string"));
  } catch {
    return new Set();
  }
}

async function writeMarker(done: Set<string>): Promise<void> {
  try {
    await ensureDir(getPathWithinServer("data/portrait-checkpoints"));
    const tmp = `${MARKER_FILE}.tmp`;
    await Deno.writeTextFile(tmp, JSON.stringify({ version: MARKER_VERSION, done: [...done] }));
    await Deno.rename(tmp, MARKER_FILE);
  } catch (err) {
    console.warn("[portrait-backfill] marker write failed:", err instanceof Error ? err.message : String(err));
  }
}

// ============================================================================
// Описание портрета из существующих полей (то, ЧТО читает LLM)
// ============================================================================
function describeForBackfill(m: PortraitMetadata): string {
  const bits = [
    m.gender,
    m.age,
    m.species ? `species: ${m.species}` : "",
    m.skinColor ? `skin: ${m.skinColor}` : "",
    m.hairColor ? `hair: ${m.hairColor}` : "",
    m.eyeColor ? `eyes: ${m.eyeColor}` : "",
    m.vibe ? `vibe: ${m.vibe}` : "",
    m.clothing ? `clothing: ${m.clothing}` : "",
    m.headgear ? `headgear: ${m.headgear}` : "",
    m.facialHair ? `facial hair: ${m.facialHair}` : "",
    m.accessories ? `accessories: ${m.accessories}` : "",
    m.distinctiveFeatures ? `traits: ${m.distinctiveFeatures}` : "",
  ].filter(Boolean);
  return bits.join("; ");
}

function normSpecies(raw: unknown): string {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s || HUMAN_SPECIES.test(s)) return "human";
  return canonicalSpecies(s);
}

function cleanPhrase(raw: unknown, limit: number): string {
  const s = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
  if (!s || /^(none|n\/a|unknown|not visible|-)$/i.test(s)) return "";
  return s;
}

// ============================================================================
// Пакетный LLM-вызов: новые поля ИЗ СУЩЕСТВУЮЩЕГО ОПИСАНИЯ
// ============================================================================
const BackfillBatchSchema = z.object({
  items: z.array(z.object({
    name: z.string(),
    species: z.string(),
    skinColor: z.string(),
    facialExpression: z.string(),
  })),
});

async function llmBackfillChunk(
  chunk: PortraitMetadata[],
): Promise<Map<string, { species: string; skinColor: string; facialExpression: string }>> {
  const list = chunk
    .map((m, i) => `${i + 1}. NAME: ${m.originalName}\n   DESCRIPTION: ${describeForBackfill(m)}`)
    .join("\n");

  const out = await generateStructuredData({
    fnName: "backfillPortraitMetadata",
    schema: BackfillBatchSchema,
    model: "fast",
    temperature: 0.2,
    systemMessage:
      "You backfill library metadata for 16-bit pixel-art RPG portraits FROM THEIR EXISTING TEXTUAL DESCRIPTION. " +
      "You never invent races or marks: derive only what the description supports. Return JSON only.",
    prompt: `For EVERY portrait below return exactly one item with the same NAME.
RULES:
- species: ONE lowercase base race word, no parentheses/subspecies: the race the description implies (orc, goblin, grot, elf, dwarf, lizardman, dragon, demon, beastkin, skeleton…). Write "orc" (not "Ork"/"Ork (Warboss)"). If nothing implies a non-human race → "human".
- skinColor: the concrete skin tone the description or species implies ("green" for orc, "pale" for a noble, "olive"…). If the description gives nothing and the species is human → "" (empty string).
- facialExpression: ALWAYS a 2-6 word facial read derived from the vibe/features/clothing mood ("stern, unsmiling frown", "faint confident smirk", "calm neutral stare", "wide battle grin"). Brows/mouth/read only — never eye shape.
- Keep values lowercase English, no sentences.

PORTRAITS:
${list}

Return {"items":[…]} with exactly ${chunk.length} entries in the same order.`,
  });

  const map = new Map<string, { species: string; skinColor: string; facialExpression: string }>();
  for (const it of out.items) {
    map.set(it.name, {
      species: normSpecies(it.species),
      skinColor: cleanPhrase(it.skinColor, 60).toLowerCase(),
      facialExpression: cleanPhrase(it.facialExpression, 80).toLowerCase(),
    });
  }
  return map;
}

// ============================================================================
// Вектор: пересчёт детерминированного эмбеддинга при изменившемся тексте
// ============================================================================
async function readSeed(type: VectorType): Promise<Record<string, unknown>[]> {
  try { return JSON.parse(await Deno.readTextFile(join(SEED_DIR, `${type}.json`))); } catch { return []; }
}

async function writeSeed(type: VectorType, rows: Record<string, unknown>[]): Promise<void> {
  await Deno.writeTextFile(join(SEED_DIR, `${type}.json`), JSON.stringify(rows, null, 2));
}

async function refreshVector(name: string, meta: PortraitMetadata): Promise<boolean> {
  const text = buildPortraitEmbeddingText(meta);
  const store = await getVectorStore();
  let oldId: string | null = null;
  for (const t of PORTRAIT_VECTOR_TYPES) {
    const v = store.vectors[t].find((x) => x.metadata?.originalName === name);
    if (v) {
      if (v.text === text) return false; // текст не изменился — вектор актуален
      oldId = typeof v.id === "string" ? v.id : null;
      break;
    }
  }
  let embedding: number[];
  try {
    embedding = await createEmbedding({ text });
  } catch (err) {
    console.warn(`[portrait-backfill] embedding skipped for "${name}":`, err instanceof Error ? err.message : String(err));
    return false;
  }
  for (const t of PORTRAIT_VECTOR_TYPES) {
    const before = store.vectors[t].length;
    store.vectors[t] = store.vectors[t].filter((v) => v.metadata?.originalName !== name);
    if (store.vectors[t].length !== before) {
      await store.saveVectors(t);
      const seed = await readSeed(t);
      const filtered = seed.filter((v) => (v.metadata as Record<string, unknown> | undefined)?.originalName !== name);
      if (filtered.length !== seed.length) await writeSeed(t, filtered);
    }
  }
  const type: VectorType = meta.gender === "male" ? "portraits-male" : "portraits-female";
  const id = oldId ?? shortUuid();
  const metadata = meta as unknown as Record<string, unknown>;
  await store.addVector(type, id, embedding, text, metadata);
  const seed = await readSeed(type);
  seed.push({ id, embedding, text, metadata });
  await writeSeed(type, seed);
  return true;
}

// ============================================================================
// Игры: детерминированный добор новых полей из appearanceDossier
// ============================================================================
function expressionRead(expr: string): string {
  const s = (expr || "").trim();
  if (!s) return "";
  const dash = s.indexOf("—");
  const read = dash >= 0 ? s.slice(dash + 1).trim() : s;
  return read.slice(0, 80);
}

function backfillGameCharacters(): { games: number; characters: number } {
  let games = 0;
  let characters = 0;
  try {
    for (const game of getAllGames()) {
      // deno-lint-ignore no-explicit-any
      const chars = (game as any)?.characters;
      if (!Array.isArray(chars)) continue;
      let changed = false;
      for (const c of chars) {
        // deno-lint-ignore no-explicit-any
        const pm = (c as any)?.portraitMetadata as PortraitMetadata | undefined;
        // deno-lint-ignore no-explicit-any
        const d = (c as any)?.appearanceDossier as Record<string, unknown> | undefined;
        if (!pm || !d) continue;
        let touched = false;
        if (!pm.species) {
          pm.species = normSpecies(d.race);
          touched = true;
        } else {
          // 🆕 сворачиваем не-канонический species ("Ork (Warboss)" → "orc").
          const canon = canonicalSpecies(pm.species);
          if (canon !== pm.species) {
            pm.species = canon;
            touched = true;
          }
        }
        if (!pm.facialExpression && typeof d.expression === "string") {
          const read = expressionRead(d.expression);
          if (read) {
            pm.facialExpression = read;
            touched = true;
          }
        }
        if (!pm.skinColor && typeof d.skin === "string") {
          const tone = cleanPhrase(String(d.skin).split(/[,.]/)[0], 60).toLowerCase();
          if (tone) {
            pm.skinColor = tone;
            touched = true;
          }
        }
        if (touched) {
          changed = true;
          characters++;
        }
      }
      if (changed) {
        insertGame(game);
        games++;
      }
    }
  } catch (err) {
    console.warn("[portrait-backfill] games pass failed:", err instanceof Error ? err.message : String(err));
  }
  return { games, characters };
}

// ============================================================================
// Основной прогон
// ============================================================================
export async function runBackfill(): Promise<BackfillSummary> {
  if (inFlight) return { ...EMPTY_SUMMARY };
  inFlight = true;
  const summary: BackfillSummary = { ...EMPTY_SUMMARY, skipped: false };
  try {
    applyPortraitLibraryOverlay();
    const done = await readMarker();

    // 🆕 цели: нет species / нет facialExpression / species НЕ канонический.
    const targets = allPortraitOptions.filter(
      (m) =>
        (!m.species ||
          !m.facialExpression ||
          (m.species && canonicalSpecies(m.species) !== m.species)) &&
        !done.has(m.originalName),
    );
    summary.remaining = targets.length;

    for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
      const chunk = targets.slice(i, i + CHUNK_SIZE);
      let llm: Map<string, { species: string; skinColor: string; facialExpression: string }> | null = null;
      try {
        llm = await llmBackfillChunk(chunk);
      } catch (err) {
        console.warn(
          `[portrait-backfill] chunk ${Math.floor(i / CHUNK_SIZE) + 1} LLM failed — deterministic part only:`,
          err instanceof Error ? err.message : String(err),
        );
      }
      summary.chunks++;

      for (const m of chunk) {
        const next: PortraitMetadata = { ...m };
        let changed = false;

        // species: если не указан — человек (детерминированно), иначе подсказка LLM.
        if (!next.species) {
          const fromLlm = llm?.get(m.originalName)?.species;
          next.species = fromLlm && fromLlm !== "human" ? fromLlm : "human";
          changed = true;
        } else {
          // 🆕 канонизация существующего species.
          const canon = canonicalSpecies(next.species);
          if (canon !== next.species) {
            next.species = canon;
            changed = true;
          }
        }
        // facialExpression / skinColor: только если поля пустые и LLM дал значение.
        if (!next.facialExpression) {
          const fx = llm?.get(m.originalName)?.facialExpression ?? "";
          if (fx) {
            next.facialExpression = fx;
            changed = true;
          }
        }
        if (!next.skinColor) {
          const sk = llm?.get(m.originalName)?.skinColor ?? "";
          if (sk) {
            next.skinColor = sk;
            changed = true;
          }
        }

        if (changed) {
          upsertPortraitInLibrary(next);
          await savePortraitMetadataToCheckpoint(`${next.originalName}.png`, next);
          try {
            if (await refreshVector(next.originalName, next)) summary.vectorsRefreshed++;
          } catch (err) {
            console.warn(`[portrait-backfill] vector refresh failed for "${next.originalName}":`, err instanceof Error ? err.message : String(err));
          }
          summary.portraitsUpdated++;
        }
        done.add(m.originalName);
      }
      await writeMarker(done);
    }

    const gamesPart = backfillGameCharacters();
    summary.gamesUpdated = gamesPart.games;
    summary.charactersUpdated = gamesPart.characters;
    summary.remaining = 0;

    console.log(
      `[portrait-backfill] done: ${summary.portraitsUpdated} portrait(s) updated, ` +
        `${summary.vectorsRefreshed} vector(s) refreshed, ${summary.gamesUpdated} game(s) / ` +
        `${summary.charactersUpdated} character(s) backfilled from dossiers`,
    );
    return summary;
  } finally {
    inFlight = false;
  }
}

/** Fire-and-forget автозапуск (один раз на процесс). Вызывается из GET /portrait-manager/list. */
export function scheduleMetadataBackfill(): void {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    runBackfill()
      .then((s) => {
        if (s.portraitsUpdated || s.charactersUpdated) {
          console.log(
            `[portrait-backfill] auto-run: ${s.portraitsUpdated} portrait(s), ${s.charactersUpdated} character(s) filled`,
          );
        }
      })
      .catch((err) => {
        console.warn("[portrait-backfill] auto-run failed:", err instanceof Error ? err.message : String(err));
      });
  }, 5000);
}

if (import.meta.main) {
  const s = await runBackfill();
  console.log(JSON.stringify(s, null, 2));
}