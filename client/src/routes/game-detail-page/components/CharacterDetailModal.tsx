// client/src/routes/game-detail-page/components/CharacterDetailModal.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import {
  X, User, Sparkles, Sword, Shield, Heart, Skull, Target, Crown, Users, BookOpen,
  Quote, Activity, ScrollText, RefreshCw, Palette, Wand2, Copy, Check, Loader2,
  ImagePlus, Save, Dices, Smile, ChevronDown, Layers, Gauge,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import apiCall from "@/lib/api-call";
import type {
  Character, DeadCharacterRecord, ClassInfo, AppearanceDossier,
  PortraitMatchRecord, PortraitMatchCandidate, PortraitMatchResponse,
  PortraitMatchListResponse, PortraitMatchRecordResponse,
  PortraitMatchScoreChapterResponse,
} from "@/types/game";
import PortraitImage from "@/components/ui/portrait-image";
import PortraitPickerDialog from "./PortraitPickerDialog";
import {
  STAT_KEYS, getUsableWeaponRanks, prettifyNid, inferRace, tierLabel, chapterLabel,
} from "@/lib/unit-display";
import { splitHairDescription, bytesToBase64, backendOrigin } from "@/routes/portrait-manager/helpers";
import { buildAutoAtlas } from "@/routes/portrait-manager/atlas/auto-atlas";

interface CharacterDetailModalProps {
  character: Character;
  deadRecord?: DeadCharacterRecord;
  isProtagonist?: boolean;
  classInfo?: ClassInfo;
  onClose: () => void;
  getPortraitUrl: (character: Character) => string;
  gameNid: string;
  directory: string;
  onPortraitChanged: () => void;
  factionName?: string;
  factionDesc?: string;
  appearanceDossier?: AppearanceDossier;
  appearanceDossierTranslated?: Partial<AppearanceDossier>;
  portraitMatch?: PortraitMatchRecord | null;
  onPortraitMatchUpdated?: () => void;
  onGenerateAppearance?: (force?: boolean) => Promise<void>;
  onRepickExpression?: () => Promise<string | undefined>;
}

type GeneratedImage = { base64: string; width: number; height: number };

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

type BuiltAtlas = {
  base64: string;
  dataUrl: string;
  mainPreview: string;
  blinkOffset: [number, number];
  smileOffset: [number, number];
  mirrored: boolean;
  eyeCoverage: number;
  mouthCoverage: number;
  notes: string[];
};

function mapAge(raw?: string): "child" | "young adult" | "mature adult" | "elderly" {
  const s = (raw ?? "").toLowerCase();
  if (/child|kid|teen/.test(s)) return "child";
  if (/middle/.test(s)) return "mature adult";
  if (/elder|old|senior|ancient/.test(s)) return "elderly";
  if (/young|youth/.test(s)) return "young adult";
  if (/mature|adult/.test(s)) return "mature adult";
  return "young adult";
}

function parsePalette(text?: string): { hex: string; name: string }[] {
  const out: { hex: string; name: string }[] = [];
  for (const part of (text ?? "").split(/[,;]/)) {
    const m = /#([0-9a-fA-F]{6})/.exec(part);
    if (!m) continue;
    const name = part
      .replace(/#[0-9a-fA-F]{6}/g, "")
      .replace(/^[\s:–—-]+/, "")
      .replace(/[\s.]+$/, "")
      .trim();
    out.push({ hex: `#${m[1].toUpperCase()}`, name });
  }
  return out;
}

function headwearValue(raw?: string): string | undefined {
  const v = (raw ?? "").trim();
  if (!v || /^(none|nothing|n\/a|—|-)$/i.test(v)) return undefined;
  return v;
}

function normPortraitNid(v?: string | null): string {
  return (v ?? "").trim().replace(/\.png$/i, "").toLowerCase();
}

/**
 * 🆕 Имя файла библиотеки для сгенерированного портрета этого юнита.
 * Пробелы СОХРАНЯЮТСЯ (в отличие от стема кэша генерации на сервере).
 */
function libraryBaseName(unitNid: string, name: string): string {
  return (
    (unitNid || name).replace(/\.png$/i, "").replace(/[\/\\]/g, "_").replace(/\.\./g, "_") ||
    "portrait"
  );
}

/** 🆕 Неймспейс сгенерированных портретов юнита: base, base_ai, base_ai2… */
function generatedNameCandidates(base: string): string[] {
  return [base, `${base}_ai`, `${base}_ai2`, `${base}_ai3`, `${base}_ai4`, `${base}_ai5`];
}

/**
 * 🆕 Свой сгенерированный портрет: текущий nid попадает в неймспейс юнита.
 * Такой портрет ЗАМЕНЯЕТСЯ на месте (update) — повторные генерации больше не
 * плодят «_ai2 / _ai3». Чужой библиотечный портрет (Man1 и т.п.) в неймспейс
 * не входит и никогда не перезаписывается.
 */
function ownedGeneratedName(currentNid: string | undefined | null, base: string): string | null {
  const cur = normPortraitNid(currentNid);
  if (!cur) return null;
  return generatedNameCandidates(base).find((c) => normPortraitNid(c) === cur) ?? null;
}

function fitTextClass(score: number): string {
  if (score >= 80) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 55) return "text-amber-600 dark:text-amber-400";
  return "text-rose-600 dark:text-rose-400";
}

function fitBarClass(score: number): string {
  if (score >= 80) return "bg-gradient-to-r from-emerald-500 to-teal-400";
  if (score >= 55) return "bg-gradient-to-r from-amber-500 to-yellow-400";
  return "bg-gradient-to-r from-rose-500 to-red-400";
}

function fitBadgeClass(score: number): string {
  if (score >= 80) return "bg-emerald-500/90 text-white";
  if (score >= 55) return "bg-amber-500/90 text-black";
  return "bg-rose-500/90 text-white";
}

function fitLabel(score: number): string {
  if (score >= 90) return "near-perfect fit";
  if (score >= 80) return "strong fit";
  if (score >= 55) return "usable fit";
  if (score >= 30) return "weak fit";
  return "poor fit";
}

function FitBar({ score }: { score: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div
        className={`h-full rounded-full transition-all duration-500 ${fitBarClass(score)}`}
        style={{ width: `${Math.max(2, Math.min(100, score))}%` }}
      />
    </div>
  );
}

export default function CharacterDetailModal({
  character, deadRecord, isProtagonist, classInfo, onClose, getPortraitUrl,
  gameNid, directory, onPortraitChanged, factionName, factionDesc,
  appearanceDossier, appearanceDossierTranslated,
  portraitMatch, onPortraitMatchUpdated,
  onGenerateAppearance, onRepickExpression,
}: CharacterDetailModalProps) {
  const { characterIdea, unitData, portraitMetadata } = character;
  const ideaT = character.characterIdea_translated;
  const name = characterIdea?.firstName || unitData?.nid || "Unknown";
  const isDead = !!deadRecord;
  const portraitUrl = getPortraitUrl(character);
  const loreRace = inferRace(character);
  const race = appearanceDossier?.race?.trim() || loreRace;
  const affinity = unitData?.affinity || characterIdea?.affinity;
  const isNonCombat = characterIdea?.firstSeenAs === "non-playable character";
  const showStats = !isNonCombat && !!unitData?.bases;
  const weaponRanks = getUsableWeaponRanks(unitData?.wexp_gain);
  const inGameDescOriginal = unitData?.desc || characterIdea?.inGameDescription;
  const showInGameDesc = !!(ideaT?.inGameDescription || inGameDescOriginal);
  const allSkills = [...(unitData?.starting_skills ?? []), ...(unitData?.learned_skills ?? [])];

  const [pickerOpen, setPickerOpen] = useState(false);
  const [portraitMissing, setPortraitMissing] = useState(false);
  useEffect(() => { setPortraitMissing(false); }, [portraitUrl]);

  const unitNid = unitData?.nid || characterIdea?.firstName || "";
  const currentPortraitNid = portraitMetadata?.originalName || unitData?.portrait_nid;

  const [appearanceBusy, setAppearanceBusy] = useState(false);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [promptCopied, setPromptCopied] = useState(false);
  const [expressionBusy, setExpressionBusy] = useState(false);
  const [expressionReason, setExpressionReason] = useState<string | null>(null);

  const [genBusy, setGenBusy] = useState(false);
  const [genSaving, setGenSaving] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genImage, setGenImage] = useState<GeneratedImage | null>(null);
  const [genSavedMsg, setGenSavedMsg] = useState<string | null>(null);
  const [genStale, setGenStale] = useState(false);
  const [genGenerator, setGenGenerator] = useState<string | null>(null);

  // ==========================================================================
  // Офлайн-сборка атласа 128×112 после генерации.
  // ==========================================================================
  const [atlasBusy, setAtlasBusy] = useState(false);
  const [atlasProgress, setAtlasProgress] = useState<string | null>(null);
  const [atlas, setAtlas] = useState<BuiltAtlas | null>(null);
  const [atlasError, setAtlasError] = useState<string | null>(null);
  const atlasTokenRef = useRef(0);
  const atlasBuiltForRef = useRef<string | null>(null);

  const resetAtlas = useCallback(() => {
    atlasTokenRef.current++;
    atlasBuiltForRef.current = null;
    setAtlasBusy(false);
    setAtlasProgress(null);
    setAtlas(null);
    setAtlasError(null);
  }, []);

  const startAtlasBuild = useCallback((image: GeneratedImage) => {
    const token = ++atlasTokenRef.current;
    atlasBuiltForRef.current = image.base64;
    setAtlasBusy(true);
    setAtlasProgress("Loading the portrait…");
    setAtlas(null);
    setAtlasError(null);
    void (async () => {
      try {
        const res = await buildAutoAtlas(
          { dataUrl: `data:image/png;base64,${image.base64}`, name: unitNid || name },
          (m) => { if (atlasTokenRef.current === token) setAtlasProgress(m); },
        );
        if (atlasTokenRef.current !== token) return;
        const base64 = bytesToBase64(new Uint8Array(await res.file.arrayBuffer()));
        if (atlasTokenRef.current !== token) return;
        setAtlas({
          base64,
          dataUrl: res.dataUrl,
          mainPreview: res.mainPreview,
          blinkOffset: res.blinkOffset,
          smileOffset: res.smileOffset,
          mirrored: res.mirrored,
          eyeCoverage: res.eyeCoverage,
          mouthCoverage: res.mouthCoverage,
          notes: res.notes,
        });
      } catch (e) {
        if (atlasTokenRef.current !== token) return;
        setAtlasError(e instanceof Error ? e.message : String(e));
      } finally {
        if (atlasTokenRef.current === token) {
          setAtlasBusy(false);
          setAtlasProgress(null);
        }
      }
    })();
  }, [unitNid, name]);

  // ==========================================================================
  // Portrait fit / auto-pick
  // ==========================================================================
  const [fitBusy, setFitBusy] = useState(false);
  const [fitError, setFitError] = useState<string | null>(null);
  const [fitMsg, setFitMsg] = useState<string | null>(null);
  const [fitCandidates, setFitCandidates] = useState<PortraitMatchCandidate[] | null>(null);
  const [fitAssigning, setFitAssigning] = useState<string | null>(null);
  const [fitScoring, setFitScoring] = useState(false);
  const [liveMatch, setLiveMatch] = useState<PortraitMatchRecord | null>(portraitMatch ?? null);
  const [localAssigned, setLocalAssigned] = useState<string | null>(null);
  const fitTokenRef = useRef(0);
  const fitScoreTokenRef = useRef(0);

  useEffect(() => { setLiveMatch(portraitMatch ?? null); }, [portraitMatch]);

  useEffect(() => {
    fitTokenRef.current++;
    fitScoreTokenRef.current++;
    setFitCandidates(null);
    setFitError(null);
    setFitMsg(null);
    setFitAssigning(null);
    setFitScoring(false);
    setLocalAssigned(null);
  }, [unitNid]);

  useEffect(() => {
    if (localAssigned && normPortraitNid(currentPortraitNid) === normPortraitNid(localAssigned)) {
      setLocalAssigned(null);
    }
  }, [currentPortraitNid, localAssigned]);

  useEffect(() => () => { fitTokenRef.current++; fitScoreTokenRef.current++; }, []);

  const effectiveCurrentNid = localAssigned ?? currentPortraitNid;
  const matchIsCurrent = !!liveMatch &&
    normPortraitNid(liveMatch.portraitNid) === normPortraitNid(effectiveCurrentNid);
  const matchIsStale = !!liveMatch && !matchIsCurrent;

  // 🆕 Куда пойдёт сохранение: замена своего портрета или новая запись.
  const generatedBase = libraryBaseName(unitNid, name);
  const ownedGenerated = ownedGeneratedName(effectiveCurrentNid, generatedBase);

  const refreshLiveMatch = useCallback(async () => {
    try {
      const res = await apiCall<PortraitMatchListResponse>(
        `portrait-match?gameNid=${encodeURIComponent(gameNid)}`,
      );
      if (res.success) setLiveMatch(res.matches?.[unitNid] ?? null);
    } catch { /* display-only */ }
  }, [gameNid, unitNid]);

  /**
   * 🆕 Пересчёт процента для ТЕКУЩЕГО (живого) портрета.
   * force=false (авто-пайплайн): сервер сам пропустит свежую запись по
   * inputHash, а для НОВОГО портрета записи ещё нет → он посчитается один раз.
   * force=true — только явная кнопка «пересчитать», когда пользователь хочет
   * обновить оценку принудительно. Больше не гоняем LLM вслепую после assign.
   */
  const scoreCurrentPortrait = useCallback(async (force = false): Promise<void> => {
    const token = ++fitScoreTokenRef.current;
    setFitScoring(true);
    try {
      const res = await apiCall<PortraitMatchScoreChapterResponse>(
        "portrait-match/score-chapter",
        { method: "POST", body: { gameNid, unitNid, force } },
      );
      if (fitScoreTokenRef.current !== token) return;
      if (res.success) {
        const rec = res.matches?.[unitNid] ?? null;
        setLiveMatch(rec);
        onPortraitMatchUpdated?.();
        if (rec) {
          setFitMsg(`Portrait «${rec.portraitNid}» scored: ${rec.score}% (${rec.source === "llm" ? "LLM-judged" : "metadata estimate"}).`);
        }
      }
    } catch (e) {
      if (fitScoreTokenRef.current !== token) return;
      setFitError(e instanceof Error ? e.message : String(e));
    } finally {
      if (fitScoreTokenRef.current === token) setFitScoring(false);
    }
  }, [gameNid, unitNid, onPortraitMatchUpdated]);

  const runAutoPick = useCallback(async () => {
    if (fitBusy || fitAssigning) return;
    const token = ++fitTokenRef.current;
    setFitBusy(true);
    setFitError(null);
    setFitMsg(null);
    try {
      const res = await apiCall<PortraitMatchResponse>("portrait-match", {
        method: "POST",
        body: { gameNid, unitNid, limit: 8 },
      });
      if (fitTokenRef.current !== token) return;
      if (!res.success) throw new Error(res.error || "Auto-pick failed");
      setFitCandidates(res.candidates ?? []);
      if (res.recordedCurrent) await refreshLiveMatch();
      onPortraitMatchUpdated?.();
      const best = (res.candidates ?? [])[0];
      setFitMsg(best
        ? `Scored ${res.candidates!.length} library portrait(s). Best fit: «${best.portrait.originalName}» — ${best.score}%.`
        : "No candidates survived the prefilter — the library has no portrait of this gender.");
    } catch (e) {
      if (fitTokenRef.current !== token) return;
      setFitError(e instanceof Error ? e.message : String(e));
    } finally {
      if (fitTokenRef.current === token) setFitBusy(false);
    }
  }, [fitBusy, fitAssigning, gameNid, unitNid, refreshLiveMatch, onPortraitMatchUpdated]);

  const assignFitCandidate = useCallback(async (c: PortraitMatchCandidate) => {
    if (fitAssigning || c.isCurrent) return;
    const token = fitTokenRef.current;
    setFitAssigning(c.portrait.originalName);
    setFitError(null);
    try {
      await apiCall("portrait-manager/assign", {
        method: "POST",
        body: { directory, gameNid, unitNid, portraitName: c.portrait.originalName },
      });
      const rec = await apiCall<PortraitMatchRecordResponse>("portrait-match/record", {
        method: "POST",
        body: {
          gameNid, unitNid,
          portraitNid: c.portrait.originalName,
          score: c.score, reasons: c.reasons, verdict: c.verdict, source: c.source,
        },
      });
      if (fitTokenRef.current !== token) return;
      if (rec.success && rec.record) setLiveMatch(rec.record);
      setLocalAssigned(c.portrait.originalName);
      setFitMsg(`«${c.portrait.originalName}» (${c.score}%) assigned to ${name} — the face updates live.`);
      onPortraitChanged();
      onPortraitMatchUpdated?.();
    } catch (e) {
      if (fitTokenRef.current !== token) return;
      setFitError(e instanceof Error ? e.message : String(e));
    } finally {
      if (fitTokenRef.current === token) setFitAssigning(null);
    }
  }, [fitAssigning, directory, gameNid, unitNid, name, onPortraitChanged, onPortraitMatchUpdated]);

  const runGenerateAppearance = async (force: boolean) => {
    if (!onGenerateAppearance) return;
    setAppearanceBusy(true);
    setAppearanceError(null);
    setExpressionReason(null);
    try { await onGenerateAppearance(force); }
    catch (e) { setAppearanceError(e instanceof Error ? e.message : String(e)); }
    finally { setAppearanceBusy(false); }
  };

  const runRepickExpression = async () => {
    if (!onRepickExpression || expressionBusy) return;
    setExpressionBusy(true);
    setAppearanceError(null);
    setExpressionReason(null);
    try {
      const reason = await onRepickExpression();
      setExpressionReason(reason?.trim() || "Expression re-picked to fit this character.");
    } catch (e) {
      setAppearanceError(e instanceof Error ? e.message : String(e));
    } finally {
      setExpressionBusy(false);
    }
  };

  const copyPortraitPrompt = async () => {
    if (!appearanceDossier?.portraitPrompt) return;
    try {
      await navigator.clipboard.writeText(appearanceDossier.portraitPrompt);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 1500);
    } catch { /* clipboard недоступен */ }
  };

  const promptKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const key = appearanceDossier?.portraitPrompt ?? "";
    if (promptKeyRef.current === null) { promptKeyRef.current = key; return; }
    if (promptKeyRef.current === key) return;
    promptKeyRef.current = key;
    if (genImage) setGenStale(true);
    setGenImage(null);
    setGenError(null);
    setGenSavedMsg(null);
    setFitCandidates(null);
    setFitMsg(null);
    setFitError(null);
  }, [appearanceDossier?.portraitPrompt, genImage]);

  useEffect(() => {
    let stop = false;
    setExpressionReason(null);
    (async () => {
      try {
        const r = await apiCall<GenResult>(
          `portrait-manager/generate-result?gameNid=${encodeURIComponent(gameNid)}&unitNid=${encodeURIComponent(unitNid)}`
        );
        if (stop) return;
        if (r.status === "done" && r.imageBase64) {
          setGenImage({ base64: r.imageBase64, width: r.width ?? 0, height: r.height ?? 0 });
          setGenGenerator(r.generator ?? null);
        } else if (r.status === "running") {
          setGenBusy(true);
        } else if (r.status === "error") {
          setGenError(r.error ?? "Generation failed");
        } else if (r.stale) {
          setGenStale(true);
        }
      } catch { /* сервер недоступен — не фатально */ }
    })();
    return () => { stop = true; };
  }, [gameNid, unitNid]);

  useEffect(() => {
    if (!genBusy) return;
    let stop = false;
    const timer = window.setInterval(async () => {
      try {
        const r = await apiCall<GenResult>(
          `portrait-manager/generate-result?gameNid=${encodeURIComponent(gameNid)}&unitNid=${encodeURIComponent(unitNid)}`
        );
        if (stop) return;
        if (r.status === "done" && r.imageBase64) {
          setGenImage({ base64: r.imageBase64, width: r.width ?? 0, height: r.height ?? 0 });
          setGenGenerator(r.generator ?? null);
          setGenBusy(false);
        } else if (r.status === "error") {
          setGenError(r.error ?? "Generation failed");
          setGenBusy(false);
        } else if (r.status === "idle") {
          setGenBusy(false);
          if (r.stale) setGenStale(true);
        }
      } catch { /* ждём следующего тика */ }
    }, 2000);
    return () => { stop = true; window.clearInterval(timer); };
  }, [genBusy, gameNid, unitNid]);

  useEffect(() => {
    if (!genImage) { resetAtlas(); return; }
    if (atlasBuiltForRef.current === genImage.base64) return;
    startAtlasBuild(genImage);
  }, [genImage, startAtlasBuild, resetAtlas]);

  useEffect(() => () => { atlasTokenRef.current++; }, []);

  const runGeneratePortrait = async () => {
    if (genBusy || genSaving || atlasBusy) return;
    setGenBusy(true); setGenError(null); setGenSavedMsg(null); setGenStale(false);
    autoSavedForRef.current = null;
    try {
      const res = await apiCall<GenResult>("portrait-manager/generate", {
        method: "POST", body: { gameNid, unitNid },
      });
      if (res.imageBase64) {
        setGenImage({ base64: res.imageBase64, width: res.width ?? 0, height: res.height ?? 0 });
        setGenGenerator(res.generator ?? null);
        setGenBusy(false);
      } else if (res.running) {
        // уже генерится на сервере — поллинг подхватит
      } else if (!res.success) {
        throw new Error(res.error || "Generation failed");
      }
    } catch (e) {
      setGenError(e instanceof Error ? e.message : String(e));
      setGenBusy(false);
    }
  };

  const retryAtlasBuild = () => {
    if (!genImage || genBusy || genSaving || atlasBusy) return;
    autoSavedForRef.current = null;
    startAtlasBuild(genImage);
  };

  // ==========================================================================
  // SAVE & ASSIGN — автоматически после генерации + сборки атласа.
  //
  // 🆕 ДУБЛЕЙ БОЛЬШЕ НЕТ: если текущий портрет — наш же сгенерированный
  //    (base / base_aiN от nid этого юнита), идёт POST /portrait-manager/update
  //    ПОВЕРХ него, а не add под следующим свободным именем. Новая запись
  //    создаётся только когда портрета нет или он чужой библиотечный.
  // 🆕 ИСХОДНИК: вместе с атласом уходит originalImageBase64 — нетронутый кадр
  //    генератора. Сервер кладёт его в originals/<name>.source.png (атлас —
  //    производный артефакт, восстановить его из атласа нельзя).
  // 🆕 После assign пересчитываем процент для НОВОГО портрета БЕЗ force:
  //    для нового имени записи ещё нет → сервер посчитает один раз; если
  //    запись уже свежая — сервер сам пропустит (никакого лишнего LLM).
  // ==========================================================================
  const autoSavedForRef = useRef<string | null>(null);

  const saveGeneratedPortrait = useCallback(async () => {
    if (!genImage || genBusy || genSaving || atlasBusy || !appearanceDossier) return;
    setGenSaving(true); setGenError(null);
    try {
      const d = appearanceDossier;
      const raceVal = race && race.toLowerCase() !== "human" ? race : undefined;
      const hair = splitHairDescription(d.hair);
      const usedAtlas = atlas;
      const imageBase64 = usedAtlas ? usedAtlas.base64 : genImage.base64;
      // Исходник имеет смысл слать только когда на диск ляжет НЕ он сам.
      const originalImageBase64 = usedAtlas ? genImage.base64 : undefined;
      const baseMeta = {
        gender: (characterIdea?.gender === "female" ? "female" : "male") as "male" | "female",
        age: mapAge(characterIdea?.age),
        hairColor: hair.color || "unspecified",
        hairstyle: hair.style || undefined,
        eyeColor: "dark",
        vibe: d.vibe?.trim() || "unspecified",
        clothing: d.clothing?.trim() || "unspecified",
        blinkingOffset: (usedAtlas ? usedAtlas.blinkOffset : [0, 0]) as [number, number],
        smilingOffset: (usedAtlas ? usedAtlas.smileOffset : [0, 0]) as [number, number],
        species: raceVal,
        skinColor: d.skin?.trim() || undefined,
        distinctiveFeatures: d.distinctiveFeatures?.trim() || undefined,
        headgear: headwearValue(d.accessories),
      };

      const base = libraryBaseName(unitNid, name);
      const owned = ownedGeneratedName(effectiveCurrentNid, base);
      let savedName: string | null = null;
      let replaced = false;

      // 1) Свой сгенерированный портрет — заменяем на месте.
      if (owned) {
        try {
          await apiCall("portrait-manager/update", {
            method: "POST",
            body: {
              originalName: owned,
              metadata: { ...baseMeta, originalName: owned },
              imageBase64,
              originalImageBase64,
            },
          });
          savedName = owned;
          replaced = true;
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          // Запись исчезла из библиотеки (удалили/переименовали) — создаём новую.
          if (!/not found/i.test(msg)) throw e;
        }
      }

      // 2) Новая запись: первое свободное имя в неймспейсе юнита.
      if (!savedName) {
        for (const cand of generatedNameCandidates(base)) {
          try {
            await apiCall("portrait-manager/add", {
              method: "POST",
              body: {
                metadata: { ...baseMeta, originalName: cand },
                imageBase64,
                originalImageBase64,
              },
            });
            savedName = cand;
            break;
          } catch (e) {
            if (/already exists/i.test(e instanceof Error ? e.message : String(e))) continue;
            throw e;
          }
        }
      }
      if (!savedName) throw new Error("All candidate names are taken — rename an existing portrait first.");

      await apiCall("portrait-manager/assign", {
        method: "POST",
        body: { directory, gameNid, unitNid, portraitName: savedName },
      });

      const sourceNote = usedAtlas
        ? ` Untouched ${genImage.width}×${genImage.height} source kept in originals/${savedName}.source.png.`
        : "";
      const head = replaced
        ? `Replaced «${savedName}» in place (no duplicate entry)`
        : `Saved «${savedName}» to the library`;
      const body = usedAtlas
        ? `animated 128×112 atlas (blink + talk + smile), stored losslessly. Eyes (${usedAtlas.blinkOffset.join(", ")}) · mouth (${usedAtlas.smileOffset.join(", ")}).`
        : `baked 96×80 game frame, full-resolution original kept in originals/.`;

      setGenImage(null);
      setGenStale(false);
      setLocalAssigned(savedName);
      setLiveMatch(null);
      setFitCandidates(null);
      setFitMsg(null);
      setGenSavedMsg(`${head} and assigned it to ${name}: ${body}${sourceNote} The face is already updated.`);
      onPortraitChanged();
      // 🆕 без force: новый портрет посчитается один раз, свежая запись — пропустится.
      void scoreCurrentPortrait();
    } catch (e) {
      setGenError(e instanceof Error ? e.message : String(e));
    } finally {
      setGenSaving(false);
    }
  }, [
    genImage, genBusy, genSaving, atlasBusy, appearanceDossier, atlas, race,
    characterIdea?.gender, characterIdea?.age, unitNid, name, directory, gameNid,
    effectiveCurrentNid, onPortraitChanged, scoreCurrentPortrait,
  ]);

  useEffect(() => {
    if (!genImage || genBusy || genSaving || atlasBusy || !appearanceDossier) return;
    if (!atlas && !atlasError) return;
    if (autoSavedForRef.current === genImage.base64) return;
    autoSavedForRef.current = genImage.base64;
    void saveGeneratedPortrait();
  }, [genImage, genBusy, genSaving, atlasBusy, atlas, atlasError, appearanceDossier, saveGeneratedPortrait]);

  const dT = appearanceDossierTranslated;
  const genActive = genBusy || !!genImage || !!genError || !!genSavedMsg || genStale || fitScoring;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150" onClick={onClose}>
        <div className="relative bg-card rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto border animate-in zoom-in-95 duration-150" onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="icon" className="absolute top-3 right-3 h-8 w-8 z-10 bg-background/80 hover:bg-background" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>

          <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-6 p-6">
            <div className="flex flex-col items-center">
              <div className={`group relative w-full max-w-[280px] rounded-lg overflow-hidden border-2 shadow-lg bg-muted ${isDead ? "grayscale" : ""} ${isProtagonist ? "border-yellow-500 ring-4 ring-yellow-500/30" : ""}`}>
                <PortraitImage
                  url={portraitUrl}
                  alt={name}
                  containerClassName="w-full"
                  className="w-full"
                  onMissing={() => setPortraitMissing(true)}
                />
                {portraitMissing && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-muted-foreground">
                    <User className="h-16 w-16 opacity-40" />
                    <span className="text-[11px] font-medium">No portrait</span>
                  </div>
                )}
                {matchIsCurrent && liveMatch && !portraitMissing && (
                  <span
                    title={`Portrait fit ${liveMatch.score}% — ${fitLabel(liveMatch.score)}${liveMatch.verdict ? `: ${liveMatch.verdict}` : ""}`}
                    className={`absolute bottom-2 left-2 z-10 rounded px-2 py-0.5 text-xs font-bold tabular-nums shadow-lg ${fitBadgeClass(liveMatch.score)}`}
                  >
                    {liveMatch.score}% fit
                  </span>
                )}
                {fitScoring && !portraitMissing && (
                  <span className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 rounded bg-background/90 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground shadow-lg">
                    <Loader2 className="h-3 w-3 animate-spin" /> scoring…
                  </span>
                )}
                {isProtagonist && !isDead && (
                  <div className="absolute top-2 left-2 bg-yellow-500 text-white rounded-full p-1.5 shadow-lg"><Crown className="h-5 w-5" /></div>
                )}
                {isDead && (
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                    <div className="flex flex-col items-center">
                      <Skull className="h-12 w-12 text-red-400 mb-2" />
                      <span className="text-sm font-bold text-white bg-red-600 px-3 py-1 rounded uppercase tracking-wider">Fallen</span>
                    </div>
                  </div>
                )}
              </div>

              <Button
                type="button" variant="outline" size="sm"
                className="mt-2 w-full max-w-[280px]"
                onClick={() => setPickerOpen(true)}
                title="Pick a portrait from the library for this character. Always available — including when the character has no portrait yet."
              >
                <ImagePlus className="h-3.5 w-3.5 mr-1" /> Assign portrait
              </Button>

              <Button
                type="button" size="sm"
                className="mt-1.5 w-full max-w-[280px]"
                onClick={runAutoPick}
                disabled={fitBusy || !!fitAssigning}
                title="Score existing library portraits against this character's lore and appearance dossier (LLM, 0–100% with reasons), then assign the best fit in one click."
              >
                {fitBusy ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Gauge className="h-3.5 w-3.5 mr-1" />}
                {fitBusy ? "Scoring portraits…" : "Auto-pick portrait"}
              </Button>

              <Button
                type="button" size="sm"
                className="mt-1.5 w-full max-w-[280px]"
                onClick={runGeneratePortrait}
                disabled={genBusy || genSaving || atlasBusy || appearanceBusy || expressionBusy || !appearanceDossier}
                title={!appearanceDossier
                  ? "First roll an appearance in the Appearance (AI) section — the image prompt is built from that look snapshot."
                  : ownedGenerated
                    ? `Generate the image via the local proxy, build the 128×112 atlas offline, REPLACE «${ownedGenerated}» in place, assign it and re-score its fit % automatically. The untouched source is kept.`
                    : "Generate the image via the local proxy, build the 128×112 atlas offline, SAVE it to the library, ASSIGN it to this character and re-score its fit % automatically. The untouched source is kept."}
              >
                {genBusy ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5 mr-1" />}
                {genBusy ? "Generating…" : "Generate portrait"}
              </Button>

              {genActive && (
                <div className="mt-2 w-full max-w-[280px] space-y-2 rounded-md border bg-background p-2.5">
                  <div className="flex flex-wrap items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
                    <span>Pipeline</span>
                    {genGenerator && (
                      <span className="rounded bg-muted px-1 py-0.5 normal-case tracking-normal">{genGenerator}</span>
                    )}
                    {atlas ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1 py-0.5 normal-case tracking-normal text-emerald-600 dark:text-emerald-400">
                        <Layers className="h-3 w-3" /> atlas 128×112
                      </span>
                    ) : atlasBusy ? (
                      <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-1 py-0.5 normal-case tracking-normal text-primary">
                        <Loader2 className="h-3 w-3 animate-spin" /> atlas…
                      </span>
                    ) : genImage ? (
                      <span className="rounded bg-amber-500/15 px-1 py-0.5 normal-case tracking-normal text-amber-600 dark:text-amber-400">static fallback</span>
                    ) : null}
                  </div>

                  {genBusy && (
                    <div className="flex items-start gap-2 text-[11px] leading-snug text-muted-foreground">
                      <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
                      <span>Generating via the proxy — 1–3 min. You can close the card: the result is kept on the server.</span>
                    </div>
                  )}
                  {atlasBusy && (
                    <div className="flex items-start gap-2 text-[11px] leading-snug text-muted-foreground">
                      <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
                      <span>{atlasProgress ?? "Building the atlas…"} <span className="opacity-70">(offline)</span></span>
                    </div>
                  )}
                  {genSaving && (
                    <div className="flex items-start gap-2 text-[11px] leading-snug text-muted-foreground">
                      <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
                      <span>
                        {ownedGenerated
                          ? <>Replacing <b className="font-semibold">«{ownedGenerated}»</b> & assigning to {name}…</>
                          : <>Saving to the library & assigning to {name}…</>}
                      </span>
                    </div>
                  )}
                  {fitScoring && (
                    <div className="flex items-start gap-2 text-[11px] leading-snug text-muted-foreground">
                      <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
                      <span>Re-scoring the fit % for the new portrait…</span>
                    </div>
                  )}

                  {genStale && !genImage && !genBusy && (
                    <p className="text-[11px] leading-snug text-amber-600 dark:text-amber-400">
                      The cached image was made for an older look/prompt. Press <b>Generate portrait</b> to render the current one.
                    </p>
                  )}
                  {genError && (
                    <p className="whitespace-pre-line text-[11px] leading-snug text-red-500">{genError}</p>
                  )}
                  {genSavedMsg && (
                    <p className="text-[11px] leading-snug text-emerald-600 dark:text-emerald-400">{genSavedMsg}</p>
                  )}

                  {genImage && !genBusy && (
                    <>
                      <img
                        src={atlas ? atlas.mainPreview : `data:image/png;base64,${genImage.base64}`}
                        alt={atlas ? "Atlas main frame" : "Generated portrait"}
                        className={`w-full rounded border ${atlas ? "[image-rendering:pixelated]" : ""}`}
                      />
                      <div className="text-[10px] text-muted-foreground">
                        {atlas
                          ? "Main 96×80 frame — what the game renders"
                          : `Source ${genImage.width}×${genImage.height}`}
                      </div>

                      {/* 🆕 Куда ляжет сохранение — видно ДО нажатия Save. */}
                      <div className={`rounded border px-1.5 py-1 text-[10px] leading-snug ${
                        ownedGenerated
                          ? "border-sky-400/40 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                          : "border-border bg-muted/40 text-muted-foreground"
                      }`}>
                        {ownedGenerated ? (
                          <>Will <b className="font-semibold">replace «{ownedGenerated}»</b> in place — no duplicate library entry.</>
                        ) : (
                          <>Will be saved as a new library entry <code className="rounded bg-muted px-1">{generatedBase}</code>.</>
                        )}
                        {atlas && (
                          <> Source {genImage.width}×{genImage.height} is kept in <code className="rounded bg-muted px-1">originals/</code>.</>
                        )}
                      </div>

                      {atlas && (
                        <>
                          <img src={atlas.dataUrl} alt="Full atlas" className="w-full rounded border [image-rendering:pixelated]" />
                          <div className="flex flex-wrap gap-1 text-[10px]">
                            <span className="rounded border bg-muted px-1 py-0.5">eyes ({atlas.blinkOffset[0]}, {atlas.blinkOffset[1]})</span>
                            <span className="rounded border bg-muted px-1 py-0.5">mouth ({atlas.smileOffset[0]}, {atlas.smileOffset[1]})</span>
                            {atlas.mirrored && <span className="rounded border border-sky-400/40 bg-sky-500/10 px-1 py-0.5 text-sky-600 dark:text-sky-400">mirrored</span>}
                          </div>
                          {(atlas.eyeCoverage < 1 || atlas.mouthCoverage < 1) && (
                            <p className="text-[10px] leading-snug text-amber-600 dark:text-amber-400">
                              ⚠ coverage: eyes {Math.round(atlas.eyeCoverage * 100)}% · mouth {Math.round(atlas.mouthCoverage * 100)}% (patch is fixed 32×16)
                            </p>
                          )}
                          {atlas.notes.length > 0 && (
                            <details className="rounded border bg-muted/20 p-1.5">
                              <summary className="cursor-pointer select-none text-[10px] uppercase tracking-wide text-muted-foreground">
                                Atlas notes ({atlas.notes.length})
                              </summary>
                              <ul className="mt-1 list-disc space-y-0.5 pl-3 text-[10px] leading-snug text-muted-foreground">
                                {atlas.notes.map((n, i) => (<li key={i}>{n}</li>))}
                              </ul>
                            </details>
                          )}
                        </>
                      )}
                      {atlasError && (
                        <p className="text-[10px] leading-snug text-amber-600 dark:text-amber-400">
                          Atlas not built ({atlasError}) — saving as a static portrait.
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        <Button size="sm" className="flex-1" onClick={saveGeneratedPortrait} disabled={genSaving || atlasBusy}
                          title={ownedGenerated
                            ? `Replace «${ownedGenerated}» with this image, assign it and re-score its fit % (runs automatically after generation).`
                            : "Save this image to the library, assign it and re-score its fit % (runs automatically after generation)."}>
                          {genSaving ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1" />}
                          {ownedGenerated ? "Replace & assign" : "Save & assign"}
                        </Button>
                        {!atlas && !atlasBusy && (
                          <Button size="sm" variant="outline" onClick={retryAtlasBuild} disabled={genSaving} title="Retry the offline atlas build">
                            <Layers className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button size="sm" variant="outline" onClick={() => { setGenImage(null); setGenStale(false); setGenError(null); }} disabled={genSaving} title="Discard this image">
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {portraitMissing && (
                <p className="mt-1 max-w-[280px] text-center text-[11px] leading-snug text-amber-600 dark:text-amber-400">
                  No portrait found for this character — assign one from the library or run Auto-pick.
                </p>
              )}

              <div className="mt-4 text-center w-full">
                {isProtagonist && (
                  <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 rounded text-xs font-semibold mb-2">
                    <Crown className="h-3 w-3" /> PROTAGONIST / LORD
                  </div>
                )}
                <h2 className="text-2xl font-bold">{name}</h2>
                {characterIdea?.fullName && characterIdea.fullName !== name && (
                  <p className="text-xs text-muted-foreground italic mt-0.5">{characterIdea.fullName}</p>
                )}
                {unitData?.klass && (
                  <p className="text-sm text-muted-foreground flex items-center justify-center gap-1 mt-1">
                    <Sword className="h-3 w-3" /> {classInfo?.name ?? unitData.klass}
                    {unitData.level !== undefined && unitData.level !== null && (<span className="text-xs">(Lv. {unitData.level})</span>)}
                  </p>
                )}
                {unitData?.faction && (
                  <div className="mt-1">
                    <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                      <Shield className="h-3 w-3" /> {factionName ?? prettifyNid(unitData.faction)}
                    </p>
                    {factionDesc && (<p className="text-[10px] text-muted-foreground/80 italic mt-0.5 leading-snug">{factionDesc}</p>)}
                  </div>
                )}
                {character.introducedInChapter !== undefined && (
                  <p className="text-[10px] text-muted-foreground mt-2">Introduced in {chapterLabel(character.introducedInChapter)}</p>
                )}
              </div>
            </div>

            <div className="space-y-4 min-w-0">
              {isDead && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-md">
                  <div className="flex items-start gap-2">
                    <Skull className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-red-500">
                        {deadRecord?.chapter !== undefined ? `Fallen in Chapter ${deadRecord.chapter}` : "Fallen in battle"}
                      </p>
                      {deadRecord?.cause && (<p className="text-xs text-muted-foreground mt-1">{deadRecord.cause}</p>)}
                    </div>
                  </div>
                </div>
              )}

              {characterIdea?.firstSeenAs && (
                <Section title="Role" icon={<Users className="h-4 w-4" />}>
                  <div className="flex flex-wrap gap-2">
                    <span className={`inline-block px-2.5 py-1 text-xs font-medium rounded-full ${
                      characterIdea.firstSeenAs === "ally" ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30"
                        : characterIdea.firstSeenAs === "boss" ? "bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30"
                          : characterIdea.firstSeenAs === "enemy non-boss" ? "bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30"
                            : "bg-green-500/15 text-green-700 dark:text-green-300 border border-green-500/30"}`}>
                      {(ideaT?.firstSeenAs || characterIdea.firstSeenAs).toUpperCase()}
                    </span>
                    {characterIdea?.role && (
                      <span className="inline-block px-2.5 py-1 text-xs font-medium rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                        {ideaT?.role || characterIdea.role}
                      </span>
                    )}
                    {unitData?.tags?.includes("Boss") && (
                      <span className="inline-block px-2.5 py-1 text-xs font-bold rounded-full bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30">BOSS</span>
                    )}
                  </div>
                </Section>
              )}

              <Section title="Character" icon={<User className="h-4 w-4" />}>
                <InfoGrid>
                  {race && <InfoItem label="Race" value={dT?.race || race} />}
                  <InfoItem label="Gender" value={ideaT?.gender || characterIdea?.gender} />
                  <InfoItem label="Age" value={ideaT?.age || characterIdea?.age} />
                  {affinity && (<InfoItem label="Affinity" value={ideaT?.affinity || affinity} />)}
                  {characterIdea?.classDirection && (<InfoItem label="Class direction" value={ideaT?.classDirection || characterIdea.classDirection} />)}
                </InfoGrid>
                {unitData?.tags && unitData.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {unitData.tags.map((tag) => (
                      <span key={tag} className="px-2 py-0.5 text-[10px] rounded bg-muted text-muted-foreground border font-medium">{tag}</span>
                    ))}
                  </div>
                )}
              </Section>

              {characterIdea?.personality && (
                <Section title="Personality" icon={<Sparkles className="h-4 w-4" />}>
                  <LoreText translated={ideaT?.personality} original={characterIdea.personality} className="text-sm text-foreground/90 leading-relaxed italic" />
                </Section>
              )}

              {characterIdea?.physicalDescription && (
                <Section title="Physical Description" icon={<ScrollText className="h-4 w-4" />}>
                  <LoreText translated={ideaT?.physicalDescription} original={characterIdea.physicalDescription} className="text-sm text-foreground/90 leading-relaxed" />
                </Section>
              )}

              <Section title="Portrait fit (AI)" icon={<Gauge className="h-4 w-4" />}>
                <div className="space-y-3">
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    How well the portrait matches this character: the deterministic prefilter shortlists library portraits
                    by species, age, colors and vibe, then the <b className="font-medium text-foreground/80">LLM judges each fit 0–100%</b> with
                    concrete reasons against the lore and the current appearance dossier.
                    <b className="font-medium text-foreground/80"> Generation re-scores the new portrait automatically</b>; chapter generation
                    scores every new character — the % badge is visible on roster cards.
                  </p>

                  {matchIsCurrent && liveMatch ? (
                    <div className="rounded-md border bg-background p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
                          Current portrait · <code className="rounded bg-muted px-1 normal-case">{liveMatch.portraitNid}</code>
                        </span>
                        <span className={`text-lg font-bold tabular-nums ${fitTextClass(liveMatch.score)}`}>{liveMatch.score}%</span>
                      </div>
                      <FitBar score={liveMatch.score} />
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className={`rounded px-1.5 py-0.5 font-semibold ${fitBadgeClass(liveMatch.score)}`}>{fitLabel(liveMatch.score)}</span>
                        <span className="rounded border bg-muted px-1.5 py-0.5 text-muted-foreground">
                          {liveMatch.source === "llm" ? "LLM-judged" : "metadata estimate"}
                        </span>
                        {liveMatch.verdict && <span className="text-muted-foreground italic">{liveMatch.verdict}</span>}
                      </div>
                      {liveMatch.reasons.length > 0 && (
                        <ul className="list-disc space-y-0.5 pl-4 text-[11px] leading-relaxed text-muted-foreground">
                          {liveMatch.reasons.map((r, i) => (<li key={i}>{r}</li>))}
                        </ul>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-md border border-dashed p-3 text-[11px] leading-relaxed text-muted-foreground">
                      {matchIsStale && liveMatch ? (
                        <>
                          The stored <b className="font-semibold">{liveMatch.score}%</b> belongs to the previous portrait
                          {" "}<code className="rounded bg-muted px-1">{liveMatch.portraitNid}</code>, not to
                          {" "}<code className="rounded bg-muted px-1">{effectiveCurrentNid || "the current face"}</code>.
                          Press <b className="font-medium text-foreground/80">Score current portrait</b> to refresh it.
                        </>
                      ) : effectiveCurrentNid ? (
                        <>The current portrait <code className="rounded bg-muted px-1">{effectiveCurrentNid}</code> hasn't been scored yet. Press <b className="font-medium text-foreground/80">Score current portrait</b>, or run Auto-pick to compare it against the library.</>
                      ) : (
                        <>This character has no portrait yet. Run <b className="font-medium text-foreground/80">Auto-pick</b> to find the best-fitting face in the library.</>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => scoreCurrentPortrait(true)}
                      disabled={fitScoring || fitBusy || !!fitAssigning || !effectiveCurrentNid}
                      title="Re-score the fit % for the portrait that is actually assigned right now (reads portrait_nid from units.json)">
                      {fitScoring ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-1" />}
                      {fitScoring ? "Scoring current…" : "Score current portrait"}
                    </Button>
                    <Button size="sm" onClick={runAutoPick} disabled={fitBusy || !!fitAssigning}
                      title="Shortlist + LLM-score existing library portraits (0–100%) with reasons. Nothing is assigned until you press «Use this portrait».">
                      {fitBusy ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Gauge className="h-3.5 w-3.5 mr-1" />}
                      {fitBusy ? "Scoring library…" : fitCandidates ? "Re-score & find candidates" : "Auto-pick from library"}
                    </Button>
                    {(fitBusy || fitScoring) && (
                      <span className="text-[11px] text-muted-foreground">
                        LLM fit judgment — usually 10–40 s. Nothing is assigned by scoring.
                      </span>
                    )}
                  </div>

                  {fitError && <p className="text-xs text-red-500 whitespace-pre-line">{fitError}</p>}
                  {fitMsg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{fitMsg}</p>}

                  {fitCandidates && fitCandidates.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {fitCandidates.map((c) => {
                        const isCurrent = c.isCurrent ||
                          normPortraitNid(c.portrait.originalName) === normPortraitNid(effectiveCurrentNid);
                        const assigning = fitAssigning === c.portrait.originalName;
                        return (
                          <div key={c.portrait.originalName}
                            className={`rounded-md border p-2.5 space-y-2 transition-colors ${isCurrent ? "border-emerald-500/50 bg-emerald-500/5" : "bg-background hover:bg-accent/30"}`}>
                            <div className="flex items-start gap-2.5">
                              <img
                                src={`${backendOrigin()}/portrait-manager/image?crop=1&name=${encodeURIComponent(c.portrait.originalName)}`}
                                alt={c.portrait.originalName}
                                className="h-20 w-auto shrink-0 rounded border bg-muted [image-rendering:pixelated]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate text-xs font-semibold">{c.portrait.originalName}</span>
                                  <span className={`text-sm font-bold tabular-nums shrink-0 ${fitTextClass(c.score)}`}>{c.score}%</span>
                                </div>
                                <FitBar score={c.score} />
                                <div className="mt-1 flex flex-wrap gap-1 text-[9px]">
                                  <span className={`rounded px-1 py-0.5 font-semibold ${fitBadgeClass(c.score)}`}>{fitLabel(c.score)}</span>
                                  {isCurrent && <span className="rounded bg-emerald-500/15 px-1 py-0.5 font-semibold text-emerald-600 dark:text-emerald-400">current</span>}
                                  {c.usedByOther && !isCurrent && (
                                    <span className="rounded bg-amber-500/15 px-1 py-0.5 font-semibold text-amber-600 dark:text-amber-400" title="Already assigned to another character in this game — assigning reuses the same face.">
                                      used by another
                                    </span>
                                  )}
                                  <span className="rounded border bg-muted px-1 py-0.5 text-muted-foreground">
                                    {c.source === "llm" ? "LLM" : "estimate"}
                                  </span>
                                </div>
                                <div className="mt-1 text-[10px] text-muted-foreground truncate">
                                  {[c.portrait.species || "human", c.portrait.age, c.portrait.hairColor, c.portrait.vibe].filter(Boolean).join(" · ")}
                                </div>
                              </div>
                            </div>
                            {c.verdict && <p className="text-[11px] italic text-muted-foreground leading-snug">{c.verdict}</p>}
                            {c.reasons.length > 0 && (
                              <details className="text-[11px]">
                                <summary className="cursor-pointer select-none text-[10px] uppercase tracking-wide text-muted-foreground font-medium hover:text-foreground">
                                  Why {c.score}% ({c.reasons.length})
                                </summary>
                                <ul className="mt-1 list-disc space-y-0.5 pl-4 leading-relaxed text-muted-foreground">
                                  {c.reasons.map((r, i) => (<li key={i}>{r}</li>))}
                                </ul>
                              </details>
                            )}
                            <Button
                              size="sm"
                              variant={isCurrent ? "outline" : "default"}
                              className="w-full"
                              disabled={isCurrent || !!fitAssigning || fitBusy}
                              onClick={() => assignFitCandidate(c)}
                            >
                              {assigning ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Check className="h-3.5 w-3.5 mr-1" />}
                              {isCurrent ? "Current portrait" : assigning ? "Assigning…" : "Use this portrait"}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {fitCandidates && fitCandidates.length === 0 && !fitBusy && (
                    <p className="text-[11px] text-muted-foreground">
                      No library portrait matches this character's gender — add portraits in the Portrait Manager first.
                    </p>
                  )}
                </div>
              </Section>

              <Section title="Appearance (AI)" icon={<Palette className="h-4 w-4" />}>
                {appearanceDossier ? (
                  <div className="space-y-2">
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      Snapshot of the last <b className="font-medium text-foreground/80">random look roll</b> under the
                      <b className="font-medium text-foreground/80"> v20.3 portrait canon</b>. The image itself is generated,
                      atlas-built, <b className="font-medium text-foreground/80">saved, assigned and re-scored automatically</b> by the
                      <b className="font-medium text-foreground/80"> Generate portrait</b> button under the portrait on the left.
                      {ownedGenerated && (
                        <> Your generated portrait <code className="rounded bg-muted px-1">{ownedGenerated}</code> is
                          <b className="font-medium text-foreground/80"> replaced in place</b> on the next generation — the library keeps one entry per character.</>
                      )}
                    </p>
                    <DossierRow label="Summary" translated={dT?.summary} original={appearanceDossier.summary} />
                    <DossierRow label="Race" translated={dT?.race} original={appearanceDossier.race} />
                    <DossierRow label="Species anatomy" translated={dT?.raceTraits} original={appearanceDossier.raceTraits} />
                    <DossierRow label="Face" translated={dT?.face} original={appearanceDossier.face} />
                    <DossierRow label="Expression (character-fit block)" translated={dT?.expression} original={appearanceDossier.expression} />
                    <DossierRow label="Build" translated={dT?.build} original={appearanceDossier.build} />
                    <DossierRow label="Skin" translated={dT?.skin} original={appearanceDossier.skin} />
                    <DossierRow label="Hair" translated={dT?.hair} original={appearanceDossier.hair} />
                    <DossierRow label="Eye setting (eyes locked dark)" translated={dT?.eyes} original={appearanceDossier.eyes} />
                    <DossierRow label="Clothing / Armor" translated={dT?.clothing} original={appearanceDossier.clothing} />
                    <DossierRow label="Headwear" translated={dT?.accessories} original={appearanceDossier.accessories} />
                    <DossierRow label="Distinctive features" translated={dT?.distinctiveFeatures} original={appearanceDossier.distinctiveFeatures} />
                    <PaletteRow label="Palette" translated={dT?.palette} original={appearanceDossier.palette} />
                    <DossierRow label="Vibe" translated={dT?.vibe} original={appearanceDossier.vibe} />

                    <details className="mt-2 rounded-md border bg-background p-3">
                      <summary className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium cursor-pointer select-none hover:text-foreground">
                        Portrait prompt (EN — v20.3 blocks, {appearanceDossier.portraitPrompt?.length ?? 0} chars)
                      </summary>
                      <p className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-foreground/90 break-words">
                        {appearanceDossier.portraitPrompt}
                      </p>
                    </details>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button size="sm" variant="outline" onClick={copyPortraitPrompt} disabled={!appearanceDossier.portraitPrompt}>
                        {promptCopied ? (<><Check className="h-3.5 w-3.5 mr-1" /> Copied</>) : (<><Copy className="h-3.5 w-3.5 mr-1" /> Copy prompt</>)}
                      </Button>
                      <Button size="sm" onClick={runGeneratePortrait} disabled={genBusy || genSaving || atlasBusy || appearanceBusy || expressionBusy}
                        title="Generate → build atlas → save to library → assign → re-score fit %. Status appears under the portrait on the left.">
                        {genBusy ? (<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />) : (<ImagePlus className="h-3.5 w-3.5 mr-1" />)}
                        Generate portrait
                      </Button>
                      <Button size="sm" variant="outline" disabled={expressionBusy || appearanceBusy || !onRepickExpression}
                        onClick={runRepickExpression}
                        title="Re-cast only the EXPRESSION block to fit this character. Everything else stays identical.">
                        {expressionBusy ? (<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />) : (<Smile className="h-3.5 w-3.5 mr-1" />)}
                        Re-pick expression
                      </Button>
                      <Button size="sm" variant="outline" disabled={appearanceBusy || expressionBusy || !onGenerateAppearance} onClick={() => runGenerateAppearance(true)}
                        title="Roll a brand-new random appearance. Character, personality and lore are untouched.">
                        {appearanceBusy ? (<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />) : (<Dices className="h-3.5 w-3.5 mr-1" />)}
                        Re-roll look
                      </Button>
                      {appearanceError && (<span className="text-xs text-red-500">{appearanceError}</span>)}
                    </div>
                    {expressionReason && (
                      <p className="text-[11px] leading-relaxed text-emerald-600 dark:text-emerald-400">
                        <b className="font-semibold">Expression cast for this character:</b> {expressionReason}
                        {" "}Press <b className="font-semibold">Generate portrait</b> to render and assign it.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Roll a random appearance for this character: race and species anatomy, face, an EXPRESSION block cast
                      to fit the character, skin, eye setting, hair, clothing, headwear, marks and a muted 14-color palette —
                      plus the deterministic v20.3 block prompt. Then press <b>Generate portrait</b> on the left.
                    </p>
                    <Button size="sm" disabled={appearanceBusy || !onGenerateAppearance} onClick={() => runGenerateAppearance(false)}>
                      {appearanceBusy ? (<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />) : (<Wand2 className="h-3.5 w-3.5 mr-1" />)}
                      Generate appearance
                    </Button>
                    {appearanceError && (<p className="text-xs text-red-500">{appearanceError}</p>)}
                  </div>
                )}
              </Section>

              {showInGameDesc && (
                <Section title="In-Game Description" icon={<Quote className="h-4 w-4" />}>
                  <LoreText translated={ideaT?.inGameDescription} original={inGameDescOriginal} className="text-sm text-muted-foreground italic border-l-2 border-muted-foreground/30 pl-3" />
                </Section>
              )}

              {characterIdea?.description && (
                <Section title="Description" icon={<Sparkles className="h-4 w-4" />}>
                  <LoreText translated={ideaT?.description} original={characterIdea.description} className="text-sm text-foreground/90 leading-relaxed" />
                </Section>
              )}

              {characterIdea?.backstory && (
                <Section title="Backstory" icon={<Heart className="h-4 w-4" />}>
                  <LoreText translated={ideaT?.backstory} original={characterIdea.backstory} className="text-sm text-foreground/90 leading-relaxed italic" />
                </Section>
              )}

              {characterIdea?.motivation && (
                <Section title="Motivation" icon={<Target className="h-4 w-4" />}>
                  <LoreText translated={ideaT?.motivation} original={characterIdea.motivation} className="text-sm text-foreground/90 leading-relaxed" />
                </Section>
              )}

              {classInfo && (
                <Section title="Class" icon={<BookOpen className="h-4 w-4" />}>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold">{classInfo.name}</span>
                      {tierLabel(classInfo.tier) && (<span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">{tierLabel(classInfo.tier)}</span>)}
                      {classInfo.movement_group && (<span className="text-xs text-muted-foreground">{classInfo.movement_group}</span>)}
                      {typeof classInfo.max_level === "number" && (<span className="text-xs text-muted-foreground">Max Lv. {classInfo.max_level}</span>)}
                    </div>
                    {classInfo.desc && (<p className="text-xs text-muted-foreground whitespace-pre-line">{classInfo.desc}</p>)}
                    {classInfo.promotes_from && (Array.isArray(classInfo.promotes_from) ? classInfo.promotes_from.length > 0 : true) && (
                      <p className="text-xs text-muted-foreground">Promotes from: {(Array.isArray(classInfo.promotes_from) ? classInfo.promotes_from : [classInfo.promotes_from]).map(prettifyNid).join(", ")}</p>
                    )}
                    {classInfo.turns_into && classInfo.turns_into.length > 0 && (
                      <p className="text-xs text-muted-foreground">Promotes to: {classInfo.turns_into.map(prettifyNid).join(", ")}</p>
                    )}
                    {classInfo.learned_skills && classInfo.learned_skills.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {classInfo.learned_skills.map(([lvl, skill], i) => (
                          <span key={i} className="px-2 py-0.5 text-xs bg-purple-500/10 text-purple-700 dark:text-purple-300 rounded border border-purple-500/20">Lv{lvl} {prettifyNid(skill)}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </Section>
              )}

              {showStats && (
                <Section title="Stats" icon={<Activity className="h-4 w-4" />}>
                  <StatsGrid bases={unitData!.bases!} growths={unitData?.growths} capMods={unitData?.stat_cap_modifiers} basesTitle="Base stats" growthsTitle="Growth rates" />
                </Section>
              )}

              {weaponRanks.length > 0 && (
                <Section title="Weapon Proficiency" icon={<Sword className="h-4 w-4" />}>
                  <div className="flex flex-wrap gap-1.5">
                    {weaponRanks.map(({ weapon, rank }) => (
                      <span key={weapon} className="px-2 py-0.5 text-xs rounded border bg-background font-medium">{weapon} <span className="font-bold text-primary">{rank}</span></span>
                    ))}
                  </div>
                </Section>
              )}

              {(allSkills.length > 0 || unitData?.starting_items?.length) && (
                <Section title="Combat" icon={<Sword className="h-4 w-4" />}>
                  {allSkills.length > 0 && (
                    <div className="mb-3">
                      <p className="text-xs font-medium text-muted-foreground mb-1.5">Skills</p>
                      <div className="flex flex-wrap gap-1">
                        {allSkills.map((skill, i) => (<span key={i} className="px-2 py-0.5 text-xs bg-purple-500/10 text-purple-700 dark:text-purple-300 rounded border border-purple-500/20">{prettifyNid(skill)}</span>))}
                      </div>
                    </div>
                  )}
                  {unitData?.starting_items && unitData.starting_items.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground mb-1.5">Starting Items</p>
                      <div className="flex flex-wrap gap-1">
                        {unitData.starting_items.map(([itemName, droppable], i) => (
                          <span key={i} className={`px-2 py-0.5 text-xs rounded border ${droppable ? "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/20" : "bg-gray-500/10 text-gray-600 dark:text-gray-400 border-gray-500/20"}`}>
                            {prettifyNid(itemName)} {droppable && "(drop)"}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </Section>
              )}

              {characterIdea?.deathQuote && (
                <Section title="Death Quote" icon={<Quote className="h-4 w-4" />}>
                  <LoreText translated={ideaT?.deathQuote} original={characterIdea.deathQuote} quote
                    className={`text-sm italic border-l-2 pl-3 ${isDead ? "border-red-500/60 text-red-600 dark:text-red-400" : "border-muted-foreground/30 text-muted-foreground"}`} />
                </Section>
              )}
            </div>
          </div>
        </div>
      </div>

      <PortraitPickerDialog
        open={pickerOpen} onOpenChange={setPickerOpen}
        unitNid={unitNid} unitName={name} gameNid={gameNid} directory={directory}
        currentPortraitNid={currentPortraitNid} onAssigned={() => onPortraitChanged()}
      />
    </>
  );
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer border-b pb-1"
      >
        <h3 className="text-sm font-semibold flex items-center gap-1.5 text-foreground/90 min-w-0">
          {icon}{title}
        </h3>
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div>{children}</div>}
    </div>
  );
}

function InfoGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-3 gap-y-2">{children}</div>;
}

function InfoItem({ label, value, highlight }: { label: string; value?: string; highlight?: boolean }) {
  if (!value) return null;
  return (
    <div className={highlight ? "col-span-2" : ""}>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">{label}</div>
      <div className={`text-sm ${highlight ? "italic text-foreground/90" : "text-foreground/90"}`}>{value}</div>
    </div>
  );
}

function DossierRow({ label, translated, original }: { label: string; translated?: string; original?: string }) {
  if (!original && !translated) return null;
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">{label}</div>
      <LoreText translated={translated} original={original} className="text-sm text-foreground/90 leading-relaxed" />
    </div>
  );
}

function PaletteRow({ label, translated, original }: { label: string; translated?: string; original?: string }) {
  if (!original && !translated) return null;
  const swatches = parsePalette(original);
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">{label}</div>
      {swatches.length > 0 && (
        <div className="mt-1 mb-1 flex flex-wrap gap-1">
          {swatches.map((s, i) => (
            <span key={`${s.hex}-${i}`} title={`${s.hex}${s.name ? ` — ${s.name}` : ""}`}
              className="inline-flex items-center gap-1 rounded border bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
              <span className="h-3 w-3 rounded-sm border" style={{ backgroundColor: s.hex }} />
              {s.name || s.hex}
            </span>
          ))}
        </div>
      )}
      <LoreText translated={translated} original={original} className="text-sm text-foreground/90 leading-relaxed" />
    </div>
  );
}

function LoreText({ translated, original, className, quote }: { translated?: string; original?: string; className?: string; quote?: boolean }) {
  const primary = translated || original;
  if (!primary) return null;
  const showOriginal = !!translated && !!original && translated !== original;
  const Tag = quote ? "blockquote" : "p";
  const wrap = (s: string) => (quote ? `“${s}”` : s);
  return (
    <div>
      <Tag className={className}>{wrap(primary)}</Tag>
      {showOriginal && (
        <details className="mt-1.5">
          <summary className="text-[10px] text-muted-foreground cursor-pointer select-none hover:text-foreground">Original (English)</summary>
          <Tag className={`${className ?? ""} opacity-70 mt-1`}>{wrap(original!)}</Tag>
        </details>
      )}
    </div>
  );
}

function StatsGrid({ bases, growths, capMods, basesTitle, growthsTitle }: {
  bases: Record<string, number>; growths?: Record<string, number>; capMods?: Record<string, number>;
  basesTitle: string; growthsTitle: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] uppercase tracking-wide text-muted-foreground font-medium mb-1.5">
        <span>{basesTitle}</span>{growths && <span>{growthsTitle} (%)</span>}
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {STAT_KEYS.filter((k) => typeof bases[k] === "number").map((k) => (
          <div key={k} className="rounded border bg-background px-1.5 py-1 text-center">
            <div className="text-[9px] uppercase text-muted-foreground font-medium">{k}</div>
            <div className="text-sm font-bold">{bases[k]}</div>
            {growths && typeof growths[k] === "number" && (<div className="text-[9px] text-muted-foreground">{growths[k]}%</div>)}
            {capMods && typeof capMods[k] === "number" && capMods[k] !== 0 && (
              <div className="text-[9px] text-amber-600 dark:text-amber-400" title="Stat cap modifier">cap {capMods[k] > 0 ? `+${capMods[k]}` : capMods[k]}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}