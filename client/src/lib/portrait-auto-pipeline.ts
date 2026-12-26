// ============================================================================
// 🆕 Headless-конвейер портрета: генерация → офлайн-атлас → save → assign → %.
// Тот же путь, что кнопка Generate portrait в карточке, но без UI — им
// пользуется пакетный проход при создании главы (галка «Generate portraits»).
//
//   1. score-chapter (force:false) → текущий % каждого персонажа
//   2. % < порога / портрета нет   → POST /portrait-manager/generate
//   3. buildAutoAtlas              → атлас 128×112 + offsets по перекраске
//   4. update (свой портрет) | add → библиотека + originals/<name>.source.png
//   5. /portrait-manager/assign    → units.json + portraits.json + БД
//   6. score-chapter { unitNid }   → новый % для нового портрета
//
// Сборщик атласа браузерный (Conveyor 7), поэтому весь проход идёт на клиенте.
// Ошибка одного персонажа не прерывает проход — она попадает в результат.
// ============================================================================

import apiCall from "@/lib/api-call";
import { inferRace } from "@/lib/unit-display";
import { buildAutoAtlas } from "@/routes/portrait-manager/atlas/auto-atlas";
import { bytesToBase64, splitHairDescription } from "@/routes/portrait-manager/helpers";
import type {
  AppearanceDossier,
  Character,
  PortraitMatchListResponse,
  PortraitMatchRecord,
  PortraitMatchScoreChapterResponse,
} from "@/types/game";

export type PortraitStage =
  | "score" | "generate" | "atlas" | "save" | "rescore" | "done" | "error";

export interface PortraitPipelineResult {
  unitNid: string;
  name: string;
  ok: boolean;
  portraitNid?: string;
  /** true = портрет заменён на месте (update), false = новая запись (add) */
  replaced?: boolean;
  atlasBuilt: boolean;
  blinkOffset?: [number, number];
  smileOffset?: [number, number];
  score?: number | null;
  previousScore?: number | null;
  reason?: string;
  error?: string;
  notes: string[];
}

export interface PortraitPrepProgress {
  total: number;
  done: number;
  current?: string;
  stage: PortraitStage;
  message: string;
  results: PortraitPipelineResult[];
}

export interface PortraitPrepOutcome {
  results: PortraitPipelineResult[];
  targets: number;
  skipped: number;
  deferred: number;
  cancelled: boolean;
}

export const DEFAULT_PORTRAIT_THRESHOLD = 55;
export const PORTRAIT_THRESHOLDS = [30, 40, 55, 70, 80];
export const PORTRAIT_PREP_MAX = 12;

const POLL_INTERVAL_MS = 2500;
const GENERATION_TIMEOUT_MS = 8 * 60 * 1000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function unitNidOf(c: Character): string {
  return c.unitData?.nid || c.characterIdea?.firstName || "";
}

export function characterNameOf(c: Character): string {
  return c.characterIdea?.firstName || c.unitData?.nid || "Unknown";
}

export function normPortraitNid(v?: string | null): string {
  return (v ?? "").trim().replace(/\.png$/i, "").toLowerCase();
}

export function effectivePortraitNidOf(c: Character): string {
  return c.unitData?.portrait_nid || c.portraitMetadata?.originalName || "";
}

function mapAge(raw?: string): "child" | "young adult" | "mature adult" | "elderly" {
  const s = (raw ?? "").toLowerCase();
  if (/child|kid|teen/.test(s)) return "child";
  if (/middle/.test(s)) return "mature adult";
  if (/elder|old|senior|ancient/.test(s)) return "elderly";
  if (/young|youth/.test(s)) return "young adult";
  if (/mature|adult/.test(s)) return "mature adult";
  return "young adult";
}

function headwearValue(raw?: string): string | undefined {
  const v = (raw ?? "").trim();
  if (!v || /^(none|nothing|n\/a|—|-)$/i.test(v)) return undefined;
  return v;
}

/** Имя файла библиотеки — правило карточки (пробелы сохраняются). */
function libraryBaseName(unitNid: string, name: string): string {
  return (
    (unitNid || name).replace(/\.png$/i, "").replace(/[\/\\]/g, "_").replace(/\.\./g, "").trim() ||
    "portrait"
  );
}

function nameCandidates(base: string): string[] {
  return [base, `${base}_ai`, `${base}_ai2`, `${base}_ai3`, `${base}_ai4`, `${base}_ai5`];
}

/**
 * 🆕 Свой сгенерированный портрет: текущий nid попадает в неймспейс юнита.
 * Такой портрет ЗАМЕНЯЕТСЯ на месте (update), а не плодит «_ai2».
 * Чужой библиотечный портрет (Man1 и т.п.) в неймспейс не входит — не трогаем.
 */
function ownedGeneratedName(currentNid: string, base: string): string | null {
  const cur = normPortraitNid(currentNid);
  if (!cur) return null;
  const hit = nameCandidates(base).find((c) => normPortraitNid(c) === cur);
  return hit ?? null;
}

/** Нужна ли новая генерация: нет портрета / нет оценки / % ниже порога. */
export function needsNewPortrait(
  character: Character,
  record: PortraitMatchRecord | null | undefined,
  threshold: number,
): { needed: boolean; reason: string; score: number | null } {
  const current = effectivePortraitNidOf(character);
  if (!current) return { needed: true, reason: "no portrait assigned", score: null };
  if (!record || normPortraitNid(record.portraitNid) !== normPortraitNid(current)) {
    return { needed: true, reason: "current portrait has no fit score", score: null };
  }
  if (record.score < threshold) {
    return { needed: true, reason: `fit ${record.score}% < ${threshold}%`, score: record.score };
  }
  return { needed: false, reason: `fit ${record.score}% ≥ ${threshold}%`, score: record.score };
}

interface GeneratedImage { base64: string; width: number; height: number }

type GenResult = {
  success: boolean;
  status?: "idle" | "running" | "done" | "error";
  running?: boolean;
  imageBase64?: string;
  width?: number;
  height?: number;
  error?: string;
  stale?: boolean;
  generator?: string;
};

interface BuiltAtlas {
  base64: string;
  blinkOffset: [number, number];
  smileOffset: [number, number];
}

async function pollGeneratedImage(
  gameNid: string,
  unitNid: string,
  shouldCancel: (() => boolean) | undefined,
  report: (m: string) => void,
): Promise<GeneratedImage> {
  const started = Date.now();
  while (Date.now() - started < GENERATION_TIMEOUT_MS) {
    if (shouldCancel?.()) throw new Error("Cancelled while waiting for the image");
    await sleep(POLL_INTERVAL_MS);
    let r: GenResult;
    try {
      r = await apiCall<GenResult>(
        `portrait-manager/generate-result?gameNid=${encodeURIComponent(gameNid)}&unitNid=${encodeURIComponent(unitNid)}`,
      );
    } catch { continue; }
    if (r.status === "done" && r.imageBase64) {
      return { base64: r.imageBase64, width: r.width ?? 0, height: r.height ?? 0 };
    }
    if (r.status === "error") throw new Error(r.error || "Generation failed");
    if (r.status === "idle") {
      if (r.stale) throw new Error("The cached image belongs to an older look — no fresh image was produced.");
      throw new Error("The generated image was already saved by another window.");
    }
    report("still rendering via the proxy…");
  }
  throw new Error("Image generation timed out (8 min).");
}

function buildMetadata(
  character: Character,
  dossier: AppearanceDossier | undefined,
  atlas: BuiltAtlas | null,
) {
  const idea = character.characterIdea;
  const hair = splitHairDescription(dossier?.hair);
  const race = dossier?.race?.trim() || inferRace(character);
  const species = race && race.toLowerCase() !== "human" ? race : undefined;
  return {
    gender: (idea?.gender === "female" ? "female" : "male") as "male" | "female",
    age: mapAge(idea?.age),
    hairColor: hair.color || "unspecified",
    hairstyle: hair.style || undefined,
    eyeColor: "dark",
    vibe: dossier?.vibe?.trim() || "unspecified",
    clothing: dossier?.clothing?.trim() || "unspecified",
    blinkingOffset: (atlas ? atlas.blinkOffset : [0, 0]) as [number, number],
    smilingOffset: (atlas ? atlas.smileOffset : [0, 0]) as [number, number],
    species,
    skinColor: dossier?.skin?.trim() || undefined,
    distinctiveFeatures: dossier?.distinctiveFeatures?.trim() || undefined,
    headgear: headwearValue(dossier?.accessories),
  };
}

/** Один персонаж: генерация → атлас → save → assign → %. Никогда не бросает. */
export async function generateAndAssignPortrait(params: {
  gameNid: string;
  directory: string;
  character: Character;
  reason?: string;
  previousScore?: number | null;
  onStage?: (stage: PortraitStage, message: string) => void;
  shouldCancel?: () => boolean;
}): Promise<PortraitPipelineResult> {
  const { gameNid, directory, character } = params;
  const unitNid = unitNidOf(character);
  const name = characterNameOf(character);
  const notes: string[] = [];
  const stage = (s: PortraitStage, m: string) => {
    try { params.onStage?.(s, m); } catch { /* UI не должен падать */ }
  };
  const base: PortraitPipelineResult = {
    unitNid, name, ok: false, atlasBuilt: false,
    reason: params.reason, previousScore: params.previousScore ?? null, notes,
  };

  try {
    if (!unitNid) throw new Error("Character has no unit nid");
    let dossier = character.appearanceDossier;

    stage("generate", "rendering the image via the proxy (1–3 min)…");
    const res = await apiCall<GenResult>("portrait-manager/generate", {
      method: "POST",
      body: { gameNid, unitNid, reroll: !dossier },
    });
    let image: GeneratedImage | null = null;
    if (res.imageBase64) {
      image = { base64: res.imageBase64, width: res.width ?? 0, height: res.height ?? 0 };
    } else if (res.running) {
      image = await pollGeneratedImage(gameNid, unitNid, params.shouldCancel, (m) => stage("generate", m));
    }
    if (!image) throw new Error(res.error || "The proxy returned no image");

    stage("atlas", "building the 128×112 atlas offline…");
    let atlas: BuiltAtlas | null = null;
    try {
      const built = await buildAutoAtlas(
        { dataUrl: `data:image/png;base64,${image.base64}`, name: unitNid || name },
        (m) => stage("atlas", m),
      );
      const atlasBase64 = bytesToBase64(new Uint8Array(await built.file.arrayBuffer()));
      atlas = {
        base64: atlasBase64,
        blinkOffset: built.blinkOffset,
        smileOffset: built.smileOffset,
      };
      if (built.mirrored) notes.push("mirrored to face left");
      if (built.eyeCoverage < 1 || built.mouthCoverage < 1) {
        notes.push(
          `patch coverage: eyes ${Math.round(built.eyeCoverage * 100)}% · mouth ${Math.round(built.mouthCoverage * 100)}%`,
        );
      }
    } catch (e) {
      notes.push(`Atlas not built (${errText(e)}) — saved as a static 96×80 frame.`);
    }

    // Досье могло появиться на сервере при reroll — забираем снапшот без LLM.
    if (!dossier) {
      try {
        const r = await apiCall<{ success: boolean; dossier?: AppearanceDossier }>(
          "appearance-dossier",
          { method: "POST", body: { gameNid, unitNid } },
        );
        if (r.success && r.dossier) dossier = r.dossier;
      } catch { /* метаданные соберём из characterIdea */ }
    }

    stage("save", "saving to the library & assigning…");
    const meta = buildMetadata(character, dossier, atlas);
    const imageBase64 = atlas ? atlas.base64 : image.base64;
    const baseName = libraryBaseName(unitNid, name);
    const owned = ownedGeneratedName(effectivePortraitNidOf(character), baseName);
    let savedName: string | null = null;
    let replaced = false;

    // 🆕 Свой сгенерированный портрет ЗАМЕНЯЕМ на месте — без дублей в библиотеке.
    if (owned) {
      try {
        await apiCall("portrait-manager/update", {
          method: "POST",
          body: {
            originalName: owned,
            metadata: { ...meta, originalName: owned },
            imageBase64,
            originalImageBase64: image.base64,
          },
        });
        savedName = owned;
        replaced = true;
      } catch (e) {
        if (!/not found/i.test(errText(e))) throw e;
        notes.push("Previous portrait is gone from the library — saving a new entry.");
      }
    }

    if (!savedName) {
      for (const cand of nameCandidates(baseName)) {
        try {
          await apiCall("portrait-manager/add", {
            method: "POST",
            body: {
              metadata: { ...meta, originalName: cand },
              imageBase64,
              originalImageBase64: image.base64,
            },
          });
          savedName = cand;
          break;
        } catch (e) {
          if (/already exists/i.test(errText(e))) continue;
          throw e;
        }
      }
    }
    if (!savedName) throw new Error("All candidate names are taken — rename an existing portrait first.");

    await apiCall("portrait-manager/assign", {
      method: "POST",
      body: { directory, gameNid, unitNid, portraitName: savedName },
    });

    stage("rescore", "scoring the new portrait…");
    let score: number | null = null;
    try {
      const r = await apiCall<PortraitMatchScoreChapterResponse>("portrait-match/score-chapter", {
        method: "POST",
        body: { gameNid, unitNid },
      });
      const rec = r.matches?.[unitNid];
      if (rec && normPortraitNid(rec.portraitNid) === normPortraitNid(savedName)) score = rec.score;
    } catch (e) {
      notes.push(`Fit re-scoring failed (${errText(e)}).`);
    }

    stage("done", `«${savedName}» assigned${score !== null ? ` — ${score}% fit` : ""}.`);
    return {
      ...base,
      ok: true,
      portraitNid: savedName,
      replaced,
      atlasBuilt: !!atlas,
      blinkOffset: atlas?.blinkOffset,
      smileOffset: atlas?.smileOffset,
      score,
    };
  } catch (e) {
    const error = errText(e);
    stage("error", error);
    return { ...base, ok: false, error };
  }
}

/** Пакетный проход по персонажам главы: скоринг → отбор слабых → генерация. */
export async function runPortraitPrep(params: {
  gameNid: string;
  directory: string;
  characters: Character[];
  chapterNumber?: number;
  threshold: number;
  maxCharacters?: number;
  onProgress: (p: PortraitPrepProgress) => void;
  shouldCancel: () => boolean;
}): Promise<PortraitPrepOutcome> {
  const {
    gameNid, directory, characters, chapterNumber, threshold,
    maxCharacters = PORTRAIT_PREP_MAX, onProgress, shouldCancel,
  } = params;

  const results: PortraitPipelineResult[] = [];
  let total = 0, done = 0;
  let current: string | undefined;
  const emit = (stage: PortraitStage, message: string) =>
    onProgress({ total, done, current, stage, message, results: [...results] });

  emit("score", "Checking portrait fit for the new characters…");
  let matches: Record<string, PortraitMatchRecord> = {};
  try {
    const res = await apiCall<PortraitMatchScoreChapterResponse>("portrait-match/score-chapter", {
      method: "POST",
      body: { gameNid, chapterNumber, force: false },
    });
    if (res.success && res.matches) matches = res.matches;
  } catch { /* не фатально — попробуем прочитать стор */ }
  if (Object.keys(matches).length === 0) {
    try {
      const res = await apiCall<PortraitMatchListResponse>(
        `portrait-match?gameNid=${encodeURIComponent(gameNid)}`,
      );
      if (res.success) matches = res.matches ?? {};
    } catch { /* считаем, что оценок нет */ }
  }

  const targets = characters
    .map((c) => ({ character: c, decision: needsNewPortrait(c, matches[unitNidOf(c)], threshold) }))
    .filter((t) => t.decision.needed)
    .sort((a, b) => (a.decision.score ?? -1) - (b.decision.score ?? -1));

  const capped = targets.slice(0, Math.max(1, maxCharacters));
  const skipped = characters.length - targets.length;
  const deferred = targets.length - capped.length;
  total = capped.length;

  if (total === 0) {
    emit("done", `All ${characters.length} character(s) already fit ≥ ${threshold}% — nothing to generate.`);
    return { results, targets: 0, skipped, deferred: 0, cancelled: false };
  }

  emit("generate", `${total} character(s) below ${threshold}% — generating portraits…`);

  for (const t of capped) {
    if (shouldCancel()) return { results, targets: targets.length, skipped, deferred, cancelled: true };
    current = characterNameOf(t.character);
    emit("generate", `${current} — ${t.decision.reason}`);
    const res = await generateAndAssignPortrait({
      gameNid,
      directory,
      character: t.character,
      reason: t.decision.reason,
      previousScore: t.decision.score,
      shouldCancel,
      onStage: (stage, message) => emit(stage, `${current}: ${message}`),
    });
    results.push(res);
    done++;
    current = undefined;
    emit(
      res.ok ? "done" : "error",
      res.ok
        ? `${res.name} — «${res.portraitNid}»${res.score !== null && res.score !== undefined ? ` (${res.score}%)` : ""}`
        : `${res.name} — ${res.error}`,
    );
  }

  return { results, targets: targets.length, skipped, deferred, cancelled: shouldCancel() };
}