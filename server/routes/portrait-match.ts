// ============================================================================
// 🆕 Portrait fit endpoints.
//   GET  /portrait-match?gameNid=X            → все сохранённые проценты игры
//   POST /portrait-match                      → auto-pick: ранжирование кандидатов
//   POST /portrait-match/record               → запись процента после assign
//   POST /portrait-match/score-chapter        → массовый скоринг: весь ростер,
//                                               глава (chapterNumber) или один
//                                               персонаж (unitNid / unitNids)
// Назначение портрета идёт штатным POST /portrait-manager/assign (клиент).
// ============================================================================
import { join } from "node:path";
import { getCurrentLogger } from "@/lib/current-logger.ts";
import { getGameByNid } from "@/db/games.ts";
import { resolveUniverse } from "@/ai/universe-canon.ts";
import { allPortraitOptions } from "@/portrait-processing/all-portrait-options.ts";
import { applyPortraitLibraryOverlay } from "@/portrait-processing/portrait-library-store.ts";
import {
  readMatchStore,
  recordMatch,
  computeInputHash,
  scorePortraitCandidates,
  scoreChapterPortraitMatches,
} from "@/ai/portrait-match.ts";
import type { Character } from "@/types/character/character.ts";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

function normNid(v?: string | null): string {
  return (v ?? "").trim().replace(/\.png$/i, "").toLowerCase();
}

function charNid(c: Character): string {
  return c.unitData?.nid || c.characterIdea?.firstName || "";
}

/** 🆕 Живые portrait_nid из units.json проекта (БД-снапшот может отставать). */
function livePortraitNids(directory: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!directory || directory.includes("..") || /[\/\\]/.test(directory)) return map;
  try {
    const path = join(Deno.cwd(), "..", "lt-maker-fork", directory, "game_data", "units.json");
    const parsed = JSON.parse(Deno.readTextFileSync(path));
    if (Array.isArray(parsed)) {
      for (const u of parsed) {
        if (u?.nid && u?.portrait_nid) map.set(String(u.nid), String(u.portrait_nid));
      }
    }
  } catch { /* проекта/файла нет — работаем со снапшотом БД */ }
  return map;
}

/** GET /portrait-match?gameNid=X — сохранённые проценты (без LLM). */
export function handlePortraitMatchGet(req: Request): Response {
  const url = new URL(req.url);
  const gameNid = url.searchParams.get("gameNid") ?? "";
  if (!gameNid) return json({ success: false, error: "Missing gameNid" }, 400);
  const store = readMatchStore(gameNid);
  return json({ success: true, matches: store.matches, updatedAt: store.updatedAt });
}

/** POST /portrait-match { gameNid, unitNid, limit? } — auto-pick кандидатов. */
export async function handlePortraitMatch(req: Request): Promise<Response> {
  const logger = getCurrentLogger();
  if (req.method !== "POST") return json({ success: false, error: "Method Not Allowed" }, 405);
  let body: { gameNid?: string; unitNid?: string; limit?: number } = {};
  try {
    body = await req.json();
  } catch (err) {
    return json({ success: false, error: `Invalid JSON body: ${String(err)}` }, 400);
  }
  const { gameNid, unitNid } = body;
  if (!gameNid || !unitNid) return json({ success: false, error: "Missing gameNid or unitNid" }, 400);
  try {
    const game = getGameByNid(gameNid);
    if (!game) return json({ success: false, error: "Game not found" }, 404);
    const character = game.characters.find((c) => charNid(c) === unitNid);
    if (!character) return json({ success: false, error: "Character not found" }, 404);
    const universe = resolveUniverse(
      game.worldSummary?.universe, game.narrativeOverview,
      game.worldSummary?.worldName, game.worldSummary?.description, game.tone,
    );
    const { candidates, currentPortraitNid } = await scorePortraitCandidates({
      character,
      usedPortraits: game.usedPortraits ?? [],
      limit: body.limit,
      tone: game.tone,
      worldName: game.worldSummary?.worldName,
      universe: universe?.label,
    });
    // Текущий портрет только что оценён — сразу фиксируем его процент, чтобы
    // бейдж в ростере обновился без отдельного запроса.
    let recordedCurrent = false;
    const current = candidates.find((c) => c.isCurrent);
    if (current && currentPortraitNid) {
      const inputHash = await computeInputHash(character, currentPortraitNid);
      recordMatch(gameNid, {
        unitNid,
        portraitNid: currentPortraitNid,
        score: current.score,
        reasons: current.reasons,
        verdict: current.verdict,
        source: current.source,
        scoredAt: new Date().toISOString(),
        inputHash,
      });
      recordedCurrent = true;
    }
    return json({ success: true, unitNid, currentPortraitNid, candidates, recordedCurrent });
  } catch (err) {
    logger.error("portrait-match endpoint error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return json({ success: false, error: err instanceof Error ? err.message : String(err) }, 500);
  }
}

/** POST /portrait-match/record — фиксируем процент выбранного портрета. */
export async function handlePortraitMatchRecord(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ success: false, error: "Method Not Allowed" }, 405);
  let body: {
    gameNid?: string; unitNid?: string; portraitNid?: string;
    score?: number; reasons?: string[]; verdict?: string; source?: string;
  } = {};
  try {
    body = await req.json();
  } catch (err) {
    return json({ success: false, error: `Invalid JSON body: ${String(err)}` }, 400);
  }
  const { gameNid, unitNid, portraitNid } = body;
  if (!gameNid || !unitNid || !portraitNid) {
    return json({ success: false, error: "Missing gameNid, unitNid or portraitNid" }, 400);
  }
  if (typeof body.score !== "number" || !Number.isFinite(body.score)) {
    return json({ success: false, error: "score must be a number 0-100" }, 400);
  }
  try {
    const game = getGameByNid(gameNid);
    if (!game) return json({ success: false, error: "Game not found" }, 404);
    const character = game.characters.find((c) => charNid(c) === unitNid);
    if (!character) return json({ success: false, error: "Character not found" }, 404);
    applyPortraitLibraryOverlay();
    const meta = allPortraitOptions.find((m) => normNid(m.originalName) === normNid(portraitNid));
    if (!meta) return json({ success: false, error: "Portrait not found in the library" }, 404);
    const record = {
      unitNid,
      portraitNid: meta.originalName,
      score: Math.max(0, Math.min(100, Math.round(body.score))),
      reasons: Array.isArray(body.reasons) ? body.reasons.filter((r) => typeof r === "string").slice(0, 4) : [],
      verdict: typeof body.verdict === "string" ? body.verdict : undefined,
      source: body.source === "llm" ? "llm" as const : "heuristic" as const,
      scoredAt: new Date().toISOString(),
      inputHash: await computeInputHash(character, meta.originalName),
    };
    recordMatch(gameNid, record);
    return json({ success: true, record });
  } catch (err) {
    return json({ success: false, error: err instanceof Error ? err.message : String(err) }, 500);
  }
}

/**
 * 🆕 POST /portrait-match/score-chapter
 *   { gameNid, chapterNumber?, unitNid?, unitNids?, force? }
 *
 * Скоуп (в порядке приоритета):
 *   • unitNid / unitNids — конкретные персонажи (карточка после Save & assign
 *     шлёт unitNid + force:true, чтобы % сразу считался для НОВОГО портрета);
 *   • chapterNumber      — персонажи этой главы;
 *   • ничего             — весь ростер.
 *
 * Портрет берётся из ЖИВОГО units.json, поэтому после assign скорится именно
 * новый файл, а не устаревший снапшот БД.
 * Ответ: { success, scored, skipped, llm, average, total, matches }.
 */
export async function handlePortraitMatchScoreChapter(req: Request): Promise<Response> {
  const logger = getCurrentLogger();
  if (req.method !== "POST") return json({ success: false, error: "Method Not Allowed" }, 405);
  let body: {
    gameNid?: string;
    chapterNumber?: number;
    unitNid?: string;
    unitNids?: string[];
    force?: boolean;
  } = {};
  try {
    body = await req.json();
  } catch (err) {
    return json({ success: false, error: `Invalid JSON body: ${String(err)}` }, 400);
  }
  const { gameNid } = body;
  if (!gameNid) return json({ success: false, error: "Missing gameNid" }, 400);
  const chapterNumber = typeof body.chapterNumber === "number" && Number.isFinite(body.chapterNumber)
    ? Math.round(body.chapterNumber)
    : undefined;
  const requestedNids = new Set<string>();
  if (typeof body.unitNid === "string" && body.unitNid.trim()) requestedNids.add(body.unitNid.trim());
  if (Array.isArray(body.unitNids)) {
    for (const n of body.unitNids) {
      if (typeof n === "string" && n.trim()) requestedNids.add(n.trim());
    }
  }
  try {
    const game = getGameByNid(gameNid);
    if (!game) return json({ success: false, error: "Game not found" }, 404);

    let targets = game.characters ?? [];
    let scope: string = "all";
    if (requestedNids.size > 0) {
      scope = `units:${[...requestedNids].join(",")}`;
      targets = targets.filter((c) => requestedNids.has(charNid(c)));
      if (targets.length === 0) {
        return json({ success: false, error: "Character not found" }, 404);
      }
    } else if (chapterNumber !== undefined) {
      scope = `chapter:${chapterNumber}`;
      const chapter = (game.chapters ?? []).find((c) => c.number === chapterNumber);
      if (!chapter) return json({ success: false, error: `Chapter ${chapterNumber} not found` }, 404);
      const nids = new Set<string>();
      for (const c of chapter.newCharacters ?? []) {
        const nid = charNid(c);
        if (nid) nids.add(nid);
      }
      for (const c of game.characters ?? []) {
        if (c.introducedInChapter === chapterNumber) {
          const nid = charNid(c);
          if (nid) nids.add(nid);
        }
      }
      targets = (game.characters ?? []).filter((c) => nids.has(charNid(c)));
    }
    if (targets.length === 0) {
      return json({
        success: true, scored: 0, skipped: 0, llm: false, average: 0, total: 0,
        matches: readMatchStore(gameNid).matches,
      });
    }

    // Живой портрет из units.json важнее БД-снапшота (assign/редактор/починка).
    applyPortraitLibraryOverlay();
    const live = livePortraitNids(game.directory);
    const prepared: Character[] = targets.map((c) => {
      const liveNid = live.get(charNid(c));
      if (!liveNid) return c;
      const meta = allPortraitOptions.find((m) => normNid(m.originalName) === normNid(liveNid));
      return {
        ...c,
        unitData: { ...c.unitData, portrait_nid: liveNid },
        portraitMetadata: meta ?? c.portraitMetadata,
      };
    });

    const universe = resolveUniverse(
      game.worldSummary?.universe, game.narrativeOverview,
      game.worldSummary?.worldName, game.worldSummary?.description, game.tone,
    );
    const result = await scoreChapterPortraitMatches({
      gameNid,
      characters: prepared,
      tone: game.tone,
      worldName: game.worldSummary?.worldName,
      universe: universe?.label,
      force: !!body.force,
    });
    logger.info("Portrait fit scoring finished", {
      gameNid, scope, total: prepared.length, force: !!body.force, ...result,
    });
    return json({
      success: true,
      ...result,
      total: prepared.length,
      matches: readMatchStore(gameNid).matches,
    });
  } catch (err) {
    logger.error("portrait-match/score-chapter endpoint error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return json({ success: false, error: err instanceof Error ? err.message : String(err) }, 500);
  }
}