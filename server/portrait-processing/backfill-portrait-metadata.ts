// ============================================================================
// 🆕 BACKFILL METADATA v4: добор полей, ВЫВОДИМЫХ ИЗ ТЕКСТА, + канонизация species.
//
// ⚠️ hairstyle НАМЕРЕННО НЕ добирается текстовым LLM: в библиотечном описании
//    есть только цвет волос ("hair: blue"), стрижки там нет — модель вернёт ""
//    или выдумает "covered" из банданы. Это мусор для скоринга/эмбеддинга.
//    Реальные источники hairstyle: vision Fill JSON (смотрит на PNG),
//    Save & assign / games-pass из appearanceDossier.hair, ручная правка.
//    Из текста — только детерминированно bald/covered ИЗ hairColor (не headgear).
//
// 1) БИБЛИОТЕКА:
//    • cleanup-проход: снимает ложный hairstyle="covered", если hairColor не
//      "covered" (LLM угадал его из headgear), и добирает bald/covered из hairColor;
//    • species отсутствует → "human"; species НЕ канонический → canonicalSpecies;
//    • facialExpression / skinColor / не-человеческий species — пакетный LLM
//      ИЗ СУЩЕСТВУЮЩЕГО ОПИСАНИЯ (vibe / clothing / traits / headgear),
//      temperature 0.2, chunks по 20;
//    • запись: оверлей + checkpoint + пересчёт эмбеддинга только при изменении текста.
//    Маркер version 4 (done[]) — повторный прогон не дёргает LLM заново.
//
// 2) ИГРЫ: детерминированно из appearanceDossier (race→species, read→facialExpression,
//    первый тон skin→skinColor, 🆕 стилевая часть hair→hairstyle). insertGame при изменениях.
//
// Запуск: авто scheduleMetadataBackfill() из GET /portrait-manager/list;
// вручную POST /portrait-manager/backfill-metadata / deno task portraits:backfill-metadata.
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
// v4: cleanup ложных "covered" + hairstyle НЕ из текстового LLM.
const MARKER_VERSION = 4;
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
  hairstyleCleaned: number;
}

const EMPTY_SUMMARY: BackfillSummary = {
  skipped: true,
  portraitsUpdated: 0,
  vectorsRefreshed: 0,
  gamesUpdated: 0,
  charactersUpdated: 0,
  chunks: 0,
  remaining: 0,
  hairstyleCleaned: 0,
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
// 🆕 Детерминированная гигиена hairstyle (БЕЗ LLM):
//   • снимаем ложный "covered", угаданный из headgear (hairColor не "covered");
//   • добираем bald/covered ТОЛЬКО из hairColor (это уже факт, не догадка).
// ============================================================================
function sanitizeHairstyle(m: PortraitMetadata): boolean {
  const hc = (m.hairColor || "").toLowerCase();
  let changed = false;
  if (m.hairstyle === "covered" && hc !== "covered") {
    delete m.hairstyle;
    changed = true;
  }
  if (!m.hairstyle && (hc === "bald" || hc === "covered")) {
    m.hairstyle = hc;
    changed = true;
  }
  return changed;
}

// ============================================================================
// Пакетный LLM-вызов: только species / skinColor / facialExpression (БЕЗ hairstyle)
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
    .map((m, i) => `${i + 1}. NAME: ${m.originalName}\nDESCRIPTION: ${describeForBackfill(m)}`)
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

// 🆕 Разбор строки hair из appearanceDossier («jet black, greasy shoulder-length
// mane») на цвет и стрижку. Запятая — основной разделитель (формат RANDOM ROLL).
const HAIR_STYLE_HINT =
  /\b(braid\w*|plait\w*|topknot|ponytail|mohawk|bobbed|bob|mane|bun|dreadlocks?|cornrows?|cropped|crop|shaved|shaven|slick\w*|matted|wisps?|bristles?|stubble|tangle|queue|knot|ridge|scalp|locks)\b/i;

function hairParts(raw: string): { color: string; style: string } {
  const s = raw.replace(/\s+/g, " ").trim();
  if (!s) return { color: "", style: "" };
  const comma = s.indexOf(",");
  if (comma > 0 && comma < s.length - 1) {
    return { color: s.slice(0, comma).trim(), style: s.slice(comma + 1).trim() };
  }
  if (/^bald\b/i.test(s)) return { color: "bald", style: "bald" };
  if (/^(shaved|shaven)\b/i.test(s)) return { color: "shaved", style: s };
  const m = HAIR_STYLE_HINT.exec(s);
  if (m && m.index > 0) {
    const color = s.slice(0, m.index).trim().replace(/[,;]+$/, "");
    const style = s.slice(m.index).trim();
    if (color && style) return { color, style };
  }
  return { color: s, style: "" };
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
        // 🆕 Стрижка из dossier.hair (реальный источник, не догадка из цвета).
        if (!pm.hairstyle && typeof d.hair === "string") {
          const parts = hairParts(String(d.hair));
          if (parts.style) {
            pm.hairstyle = parts.style.slice(0, 80);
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

    // 🆕 Cleanup-проход (НЕ gated маркером): гигиена hairstyle по всей библиотеке.
    for (const m of allPortraitOptions) {
      const next: PortraitMetadata = { ...m };
      if (sanitizeHairstyle(next)) {
        upsertPortraitInLibrary(next);
        await savePortraitMetadataToCheckpoint(`${next.originalName}.png`, next);
        try {
          if (await refreshVector(next.originalName, next)) summary.vectorsRefreshed++;
        } catch (err) {
          console.warn(`[portrait-backfill] vector refresh failed for "${next.originalName}":`, err instanceof Error ? err.message : String(err));
        }
        summary.hairstyleCleaned++;
      }
    }

    const done = await readMarker();
    // Цели: только species / facialExpression / канонизация. hairstyle НЕ цель.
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

        if (!next.species) {
          const fromLlm = llm?.get(m.originalName)?.species;
          next.species = fromLlm && fromLlm !== "human" ? fromLlm : "human";
          changed = true;
        } else {
          const canon = canonicalSpecies(next.species);
          if (canon !== next.species) {
            next.species = canon;
            changed = true;
          }
        }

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
      `${summary.hairstyleCleaned} hairstyle(s) cleaned, ${summary.vectorsRefreshed} vector(s) refreshed, ` +
      `${summary.gamesUpdated} game(s) / ${summary.charactersUpdated} character(s) backfilled from dossiers`,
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
        if (s.portraitsUpdated || s.charactersUpdated || s.hairstyleCleaned) {
          console.log(
            `[portrait-backfill] auto-run: ${s.portraitsUpdated} portrait(s), ${s.hairstyleCleaned} hairstyle(s) cleaned, ${s.charactersUpdated} character(s) filled`,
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