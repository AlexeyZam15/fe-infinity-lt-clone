// ============================================================================
// 🆕 Portrait fit: процент соответствия портрета описанию персонажа.
//
// Три потребителя:
//   1) ШТАТНАЯ ГЕНЕРАЦИЯ главы — scoreChapterPortraitMatches() скорит уже
//      назначенный портрет каждого нового персонажа (батч-LLM, кэшируется
//      per-call кэшем главы, при отказе — детерминированный fallback).
//   2) Кнопка Auto-pick в карточке — scorePortraitCandidates() ранжирует
//      существующие портреты библиотеки по % и отдаёт причины.
//   3) 🆕 Кнопка Score portraits в панели — тот же scoreChapterPortraitMatches
//      для ВСЕХ персонажей главы (force = пересчёт даже свежих записей).
//
// Хранение: server/data/portrait-matches/<gameNid>.json (вне графа модулей,
// как race-dossiers / portrait-library). Запись атомарная, чтение синхронное.
// inputHash = лор + досье + метаданные портрета: сменился облик/портрет —
// запись считается устаревшей и пересчитывается при следующем скоринге.
// ============================================================================
import { join } from "node:path";
import { z } from "zod";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import generateStructuredData from "@/ai/lib/generate-structured-data.ts";
import { prefilterPortraits } from "@/ai/score-portrait-match.ts";
import { allPortraitOptions } from "@/portrait-processing/all-portrait-options.ts";
import { applyPortraitLibraryOverlay } from "@/portrait-processing/portrait-library-store.ts";
import buildPortraitEmbeddingText from "@/portrait-processing/build-portrait-embedding-text.ts";
import type { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";
import type { Character } from "@/types/character/character.ts";

export interface PortraitMatchRecord {
  unitNid: string;
  portraitNid: string;
  /** 0..100 — насколько портрет подходит описанию персонажа. */
  score: number;
  reasons: string[];
  verdict?: string;
  source: "llm" | "heuristic";
  scoredAt: string;
  inputHash: string;
}

export interface ScoredPortraitCandidate {
  portrait: PortraitMetadata;
  score: number;
  reasons: string[];
  verdict?: string;
  source: "llm" | "heuristic";
  prefilterScore: number;
  usedByOther: boolean;
  isCurrent: boolean;
}

interface MatchStore {
  version: number;
  updatedAt: string;
  matches: Record<string, PortraitMatchRecord>;
}

const STORE_DIR = getPathWithinServer("data/portrait-matches");
/** 🆕 Сколько персонажей уходит в один LLM-вызов批量-скоринга. */
const SCORE_CHUNK_SIZE = 10;

function storePath(gameNid: string): string {
  return join(STORE_DIR, `${gameNid.replace(/[^\w-]/g, "_")}.json`);
}

function emptyStore(): MatchStore {
  return { version: 1, updatedAt: new Date().toISOString(), matches: {} };
}

export function readMatchStore(gameNid: string): MatchStore {
  try {
    const parsed = JSON.parse(Deno.readTextFileSync(storePath(gameNid)));
    if (!parsed || typeof parsed !== "object") return emptyStore();
    const matches: Record<string, PortraitMatchRecord> = {};
    const raw = (parsed as MatchStore).matches;
    if (raw && typeof raw === "object") {
      for (const [nid, rec] of Object.entries(raw)) {
        if (
          rec && typeof rec.portraitNid === "string" &&
          typeof rec.score === "number" && Number.isFinite(rec.score)
        ) {
          matches[nid] = {
            unitNid: nid,
            portraitNid: rec.portraitNid,
            score: clampPercent(rec.score),
            reasons: Array.isArray(rec.reasons) ? rec.reasons.filter((r) => typeof r === "string") : [],
            verdict: typeof rec.verdict === "string" ? rec.verdict : undefined,
            source: rec.source === "llm" ? "llm" : "heuristic",
            scoredAt: typeof rec.scoredAt === "string" ? rec.scoredAt : new Date().toISOString(),
            inputHash: typeof rec.inputHash === "string" ? rec.inputHash : "",
          };
        }
      }
    }
    return { version: 1, updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(), matches };
  } catch {
    return emptyStore();
  }
}

function writeMatchStore(gameNid: string, store: MatchStore): void {
  store.updatedAt = new Date().toISOString();
  Deno.mkdirSync(STORE_DIR, { recursive: true });
  const path = storePath(gameNid);
  const tmp = `${path}.tmp`;
  Deno.writeTextFileSync(tmp, JSON.stringify(store, null, 2));
  try {
    Deno.renameSync(tmp, path);
  } catch {
    Deno.copyFileSync(tmp, path);
    try { Deno.removeSync(tmp); } catch { /* ignore */ }
  }
}

/** Записать один результат (assign из карточки / скоринг текущего портрета). */
export function recordMatch(gameNid: string, record: PortraitMatchRecord): void {
  const store = readMatchStore(gameNid);
  store.matches[record.unitNid] = record;
  writeMatchStore(gameNid, store);
}

function recordMany(gameNid: string, records: PortraitMatchRecord[]): void {
  if (records.length === 0) return;
  const store = readMatchStore(gameNid);
  for (const rec of records) store.matches[rec.unitNid] = rec;
  writeMatchStore(gameNid, store);
}

function clampPercent(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function normNid(v?: string | null): string {
  return (v ?? "").trim().replace(/\.png$/i, "").toLowerCase();
}

/** Детерминированный fallback: префильтр-балл → процент (LLM недоступен). */
export function heuristicPercent(prefilterScore: number): number {
  return Math.max(3, Math.min(96, Math.round(45 + prefilterScore * 3.2)));
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Хэш входов скоринга: лор + досье + метаданные портрета. */
export async function computeInputHash(character: Character, portraitNid: string): Promise<string> {
  const idea = character.characterIdea;
  const d = character.appearanceDossier;
  const meta = allPortraitOptions.find((m) => normNid(m.originalName) === normNid(portraitNid));
  const parts = [
    idea?.gender ?? "", idea?.age ?? "", idea?.role ?? "", idea?.classDirection ?? "",
    idea?.physicalDescription ?? "", idea?.personality ?? "",
    d?.summary ?? "", d?.race ?? "", d?.raceTraits ?? "", d?.face ?? "", d?.expression ?? "",
    d?.skin ?? "", d?.hair ?? "", d?.eyes ?? "", d?.clothing ?? "", d?.accessories ?? "",
    d?.distinctiveFeatures ?? "", d?.vibe ?? "",
    portraitNid, meta ? buildPortraitEmbeddingText(meta) : "",
  ];
  return await sha256Hex(parts.join("\u0001"));
}

function cut(v: string | undefined, max: number): string {
  const s = (v ?? "").replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

function characterBlock(character: Character): string {
  const idea = character.characterIdea;
  const d = character.appearanceDossier;
  const lines = [
    `Name: ${idea?.firstName ?? character.unitData?.nid ?? "?"}`,
    `Gender: ${idea?.gender ?? "?"} | Age: ${idea?.age ?? "?"}`,
    idea?.role ? `Role: ${cut(idea.role, 120)}` : "",
    idea?.classDirection ? `Class direction: ${cut(idea.classDirection, 120)}` : "",
    `Physical description (HARD lore facts): ${cut(idea?.physicalDescription, 700)}`,
    `Personality: ${cut(idea?.personality, 400)}`,
  ];
  if (d) {
    lines.push(
      `Current rolled look (appearance dossier): ` +
      [
        d.race ? `race ${cut(d.race, 40)}` : "",
        d.skin ? `skin ${cut(d.skin, 60)}` : "",
        d.hair ? `hair ${cut(d.hair, 60)}` : "",
        d.eyes ? `eye setting ${cut(d.eyes, 40)}` : "",
        d.face ? `face ${cut(d.face, 60)}` : "",
        d.expression ? `expression ${cut(d.expression, 60)}` : "",
        d.clothing ? `clothing ${cut(d.clothing, 70)}` : "",
        d.accessories ? `headwear ${cut(d.accessories, 50)}` : "",
        d.distinctiveFeatures ? `marks ${cut(d.distinctiveFeatures, 60)}` : "",
        d.vibe ? `vibe ${cut(d.vibe, 50)}` : "",
      ].filter(Boolean).join("; "),
    );
  }
  return lines.filter(Boolean).map((l) => `- ${l}`).join("\n");
}

function portraitLine(m: PortraitMetadata): string {
  return [
    m.originalName,
    `${m.gender}, ${m.age}`,
    `species: ${m.species || "human"}`,
    m.skinColor ? `skin: ${m.skinColor}` : "",
    `hair: ${m.hairColor}${m.hairstyle ? ` (${m.hairstyle})` : ""}`,
    `eyes: ${m.eyeColor}`,
    m.facialExpression ? `expression: ${m.facialExpression}` : "",
    `vibe: ${m.vibe}`,
    `clothing: ${m.clothing}`,
    m.headgear ? `headgear: ${m.headgear}` : "",
    m.facialHair ? `facial hair: ${m.facialHair}` : "",
    m.distinctiveFeatures ? `traits: ${m.distinctiveFeatures}` : "",
  ].filter(Boolean).join(" | ");
}

const FIT_SYSTEM = `You are scoring how well existing library portraits fit a character for a Fire Emblem-style game.
For EACH character and EACH listed candidate portrait, output a fit score 0-100 and short reasons.
Scoring rubric:
- 90-100: near-perfect match — species, age, hair, skin, expression, clothing and vibe all align with the lore AND the rolled look.
- 70-89: strong fit with only minor mismatches.
- 50-69: usable but with noticeable mismatches (hair/skin/clothing/vibe differ).
- 30-49: weak fit — several important traits contradict the description.
- 0-29: wrong species or age, or contradicts HARD physical facts from the lore.
Hard rules:
1. A non-human character given a human portrait (or vice versa) scores AT MOST 30.
2. Missing a HARD lore appearance fact (scar, missing eye, tusks, burn marks…) caps the score at 65.
3. The appearance dossier is the character's CURRENT rolled look — weigh it alongside the lore; hard lore facts override it.
4. Judge only what the metadata states; do not invent portrait details.
Reasons: 1-4 short English bullets naming concrete matches/mismatches. Verdict: one English sentence, max 12 words.
Return ONLY the JSON object required by the schema. No markdown, no commentary.`;

const fitSchema = z.object({
  results: z.array(z.object({
    character: z.string(),
    scores: z.array(z.object({
      name: z.string(),
      score: z.number(),
      reasons: z.array(z.string()).default([]),
      verdict: z.string().optional(),
    })),
  })),
});

interface ScoreBlock {
  key: string;
  character: Character;
  candidates: { meta: PortraitMetadata; prefilterScore: number }[];
}

type JudgedMap = Map<string, Map<string, { score: number; reasons: string[]; verdict?: string }>>;

/** Один батч-вызов LLM на все блоки; при отказе — детерминированный fallback. */
async function llmScoreBlocks(
  blocks: ScoreBlock[],
  fnName: string,
  context: { tone?: string; worldName?: string; universe?: string | null },
): Promise<JudgedMap> {
  const out: JudgedMap = new Map();
  if (blocks.length === 0) return out;
  const logger = getCurrentLogger();
  const promptBlocks = blocks.map((b, i) =>
    `Character ${i + 1} (key: "${b.key}"):\n${characterBlock(b.character)}\nCandidate portraits:\n` +
    b.candidates.map((c, j) => `  ${j + 1}. ${portraitLine(c.meta)}`).join("\n")
  );
  const contextLine = [
    context.universe ? `Universe canon: ${context.universe}` : "",
    context.worldName ? `World: ${context.worldName}` : "",
    context.tone ? `Tone: ${context.tone}` : "",
  ].filter(Boolean).join(" | ");
  const prompt =
    (contextLine ? contextLine + "\n\n" : "") +
    promptBlocks.join("\n\n") +
    `\n\nScore every candidate of every character. Return ONLY: {"results":[{"character":"<key>","scores":[{"name":"<portrait originalName>","score":0-100,"reasons":["..."],"verdict":"..."}]}]}`;
  try {
    const res = await generateStructuredData({
      fnName,
      schema: fitSchema,
      systemMessage: FIT_SYSTEM,
      prompt,
      temperature: 0,
      model: "fast",
      logResults: false,
    });
    for (const block of blocks) {
      const validNames = new Set(block.candidates.map((c) => normNid(c.meta.originalName)));
      const entry = res.results.find((r) => r.character === block.key);
      const perPortrait = new Map<string, { score: number; reasons: string[]; verdict?: string }>();
      for (const s of entry?.scores ?? []) {
        const key = normNid(s.name);
        if (!validNames.has(key) || perPortrait.has(key)) continue;
        perPortrait.set(key, {
          score: clampPercent(s.score),
          reasons: (s.reasons ?? []).map((r) => r.trim()).filter(Boolean).slice(0, 4),
          verdict: s.verdict?.trim() || undefined,
        });
      }
      out.set(block.key, perPortrait);
    }
  } catch (err) {
    logger.warn("Portrait fit LLM call failed — using deterministic fallback", {
      fnName, error: err instanceof Error ? err.message : String(err),
    });
  }
  return out;
}

function fallbackScore(prefilterScore: number): { score: number; reasons: string[]; verdict?: string; source: "heuristic" } {
  return {
    score: heuristicPercent(prefilterScore),
    reasons: ["Deterministic metadata match (LLM unavailable): species, age, colors, vibe and clothing overlap."],
    verdict: "Estimated from metadata overlap.",
    source: "heuristic",
  };
}

// ============================================================================
// AUTO-PICK: ранжирование существующих портретов библиотеки для персонажа.
// ============================================================================
export async function scorePortraitCandidates({
  character, usedPortraits, limit = 8, tone, worldName, universe,
}: {
  character: Character;
  usedPortraits: string[];
  limit?: number;
  tone?: string;
  worldName?: string;
  universe?: string | null;
}): Promise<{ candidates: ScoredPortraitCandidate[]; currentPortraitNid: string | null }> {
  applyPortraitLibraryOverlay();
  const logger = getCurrentLogger();
  const start = Date.now();
  const unitNid = character.unitData?.nid || character.characterIdea?.firstName || "";
  const currentPortraitNid =
    character.unitData?.portrait_nid || character.portraitMetadata?.originalName || null;
  const currentKey = normNid(currentPortraitNid);
  const used = new Set(usedPortraits.map(normNid));
  const take = Math.max(3, Math.min(12, Math.round(limit) || 8));

  // Префильтр по ВСЕЙ библиотеке (без исключений), чтобы текущий портрет тоже
  // получил детерминированный балл; занятые другими персонажами помечаются.
  const scoredAll = prefilterPortraits(character.characterIdea, [], Math.max(200, allPortraitOptions.length));
  const pool = scoredAll.filter((s) => {
    const key = normNid(s.portrait.originalName);
    return !used.has(key) || key === currentKey;
  });
  let top = pool.slice(0, take);
  if (currentKey && !top.some((s) => normNid(s.portrait.originalName) === currentKey)) {
    const cur = scoredAll.find((s) => normNid(s.portrait.originalName) === currentKey);
    if (cur) top = [cur, ...top.slice(0, take - 1)];
  }
  // Текущий портрет может быть другого пола (назначен вручную) — префильтр его
  // не видит; добавляем из библиотеки напрямую с штрафом.
  if (currentKey && !top.some((s) => normNid(s.portrait.originalName) === currentKey)) {
    const meta = allPortraitOptions.find((m) => normNid(m.originalName) === currentKey);
    if (meta) {
      top = [{ portrait: meta, score: -10, reasons: ["penalty: portrait gender differs from character"] }, ...top.slice(0, take - 1)];
    }
  }
  if (top.length === 0) return { candidates: [], currentPortraitNid };

  const blocks: ScoreBlock[] = [{
    key: unitNid,
    character,
    candidates: top.map((s) => ({ meta: s.portrait, prefilterScore: s.score })),
  }];
  const llm = await llmScoreBlocks(blocks, "scorePortraitFit", { tone, worldName, universe });
  const perPortrait = llm.get(unitNid);

  const candidates: ScoredPortraitCandidate[] = top.map((s) => {
    const key = normNid(s.portrait.originalName);
    const judged = perPortrait?.get(key);
    const base = judged
      ? { score: judged.score, reasons: judged.reasons, verdict: judged.verdict, source: "llm" as const }
      : fallbackScore(s.score);
    return {
      portrait: s.portrait,
      ...base,
      prefilterScore: s.score,
      usedByOther: used.has(key) && key !== currentKey,
      isCurrent: key === currentKey,
    };
  });
  candidates.sort((a, b) => b.score - a.score || a.portrait.originalName.localeCompare(b.portrait.originalName));
  logger.info("Portrait fit candidates scored", {
    unitNid, count: candidates.length,
    best: candidates[0]?.portrait.originalName, bestScore: candidates[0]?.score,
    elapsedMs: Date.now() - start,
  });
  return { candidates, currentPortraitNid };
}

// ============================================================================
// МАССОВЫЙ СКОРИНГ: процент для уже назначенного портрета каждого персонажа.
// Используется и штатной генерацией главы, и кнопкой Score portraits в панели.
// Свежие записи (тот же портрет + тот же inputHash) пропускаются, если force=false.
// 🆕 Большие ростеры режутся на чанки по SCORE_CHUNK_SIZE — один LLM-вызов на чанк.
// ============================================================================
export async function scoreChapterPortraitMatches({
  gameNid, characters, tone, worldName, universe, force = false,
}: {
  gameNid: string;
  characters: Character[];
  tone?: string;
  worldName?: string;
  universe?: string | null;
  force?: boolean;
}): Promise<{ scored: number; skipped: number; llm: boolean; average: number }> {
  applyPortraitLibraryOverlay();
  const logger = getCurrentLogger();
  const store = readMatchStore(gameNid);
  const pending: { character: Character; unitNid: string; portraitNid: string; inputHash: string; prefilterScore: number }[] = [];
  let skipped = 0;

  for (const character of characters) {
    const unitNid = character.unitData?.nid || character.characterIdea?.firstName || "";
    const portraitNid = character.unitData?.portrait_nid || character.portraitMetadata?.originalName || "";
    if (!unitNid || !portraitNid) { skipped++; continue; }
    const inputHash = await computeInputHash(character, portraitNid);
    const prev = store.matches[unitNid];
    if (!force && prev && normNid(prev.portraitNid) === normNid(portraitNid) && prev.inputHash === inputHash) {
      skipped++;
      continue;
    }
    const meta = character.portraitMetadata ??
      allPortraitOptions.find((m) => normNid(m.originalName) === normNid(portraitNid));
    if (!meta) { skipped++; continue; }
    const scoredAll = prefilterPortraits(character.characterIdea, [], Math.max(200, allPortraitOptions.length));
    const pre = scoredAll.find((s) => normNid(s.portrait.originalName) === normNid(portraitNid));
    pending.push({ character, unitNid, portraitNid, inputHash, prefilterScore: pre?.score ?? -10 });
  }
  if (pending.length === 0) return { scored: 0, skipped, llm: false, average: 0 };

  const blocks: ScoreBlock[] = pending.map((p) => ({
    key: p.unitNid,
    character: p.character,
    candidates: [{
      meta: p.character.portraitMetadata ??
        allPortraitOptions.find((m) => normNid(m.originalName) === normNid(p.portraitNid))!,
      prefilterScore: p.prefilterScore,
    }],
  }));

  const llm: JudgedMap = new Map();
  let usedLlm = false;
  for (let i = 0; i < blocks.length; i += SCORE_CHUNK_SIZE) {
    const part = await llmScoreBlocks(
      blocks.slice(i, i + SCORE_CHUNK_SIZE),
      "scorePortraitFitBatch",
      { tone, worldName, universe },
    );
    for (const [k, v] of part) llm.set(k, v);
    if ([...part.values()].some((m) => m.size > 0)) usedLlm = true;
  }

  const records: PortraitMatchRecord[] = pending.map((p) => {
    const judged = llm.get(p.unitNid)?.get(normNid(p.portraitNid));
    const base = judged
      ? { score: judged.score, reasons: judged.reasons, verdict: judged.verdict, source: "llm" as const }
      : fallbackScore(p.prefilterScore);
    return {
      unitNid: p.unitNid,
      portraitNid: p.portraitNid,
      ...base,
      scoredAt: new Date().toISOString(),
      inputHash: p.inputHash,
    };
  });
  recordMany(gameNid, records);
  const average = Math.round(records.reduce((s, r) => s + r.score, 0) / records.length);
  logger.info("Portrait fit scored for characters", {
    gameNid, scored: records.length, skipped, llm: usedLlm, force, average,
  });
  return { scored: records.length, skipped, llm: usedLlm, average };
}