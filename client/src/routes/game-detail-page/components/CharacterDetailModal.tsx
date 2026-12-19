import { useEffect, useRef, useState } from "react";
import {
  X, User, Sparkles, Sword, Shield, Heart, Skull, Target, Crown, Users, BookOpen,
  Quote, Activity, ScrollText, RefreshCw, Palette, Wand2, Copy, Check, Loader2,
  ImagePlus, Save, Dices, Smile, ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import apiCall from "@/lib/api-call";
import type {
  Character, DeadCharacterRecord, ClassInfo, AppearanceDossier,
} from "@/types/game";
import PortraitImage from "@/components/ui/portrait-image";
import PortraitPickerDialog from "./PortraitPickerDialog";
import {
  STAT_KEYS, getUsableWeaponRanks, prettifyNid, inferRace, tierLabel, chapterLabel,
} from "@/lib/unit-display";
import { splitHairDescription } from "@/routes/portrait-manager/helpers";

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
  /** force = новый случайный ролл внешности (характер/лор не меняются). */
  onGenerateAppearance?: (force?: boolean) => Promise<void>;
  /**
   * 🆕 Волна 15: точечный выбор выражения под характер (LLM меняет ТОЛЬКО
   * expression). Возвращает reason модели — чем этот блок подходит персонажу.
   */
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
  /** результат есть, но сделан по устаревшему канону промпта */
  stale?: boolean;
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

/** Разбор палитры "#RRGGBB name, …" для свотчей (hex берётся из EN-канона). */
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

/** 🆕 v20.3: accessories = только головной убор; 'none' не пишем в метаданные. */
function headwearValue(raw?: string): string | undefined {
  const v = (raw ?? "").trim();
  if (!v || /^(none|nothing|n\/a|—|-)$/i.test(v)) return undefined;
  return v;
}

export default function CharacterDetailModal({
  character, deadRecord, isProtagonist, classInfo, onClose, getPortraitUrl,
  gameNid, directory, onPortraitChanged, factionName, factionDesc,
  appearanceDossier, appearanceDossierTranslated,
  onGenerateAppearance, onRepickExpression,
}: CharacterDetailModalProps) {
  const { characterIdea, unitData, portraitMetadata } = character;
  const ideaT = character.characterIdea_translated;
  const name = characterIdea?.firstName || unitData?.nid || "Unknown";
  const isDead = !!deadRecord;
  const portraitUrl = getPortraitUrl(character);
  // Канон расы из досье приоритетнее эвристики по лору (inferRace — fallback).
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
  // 🆕 Портрет может отсутствовать: сервер отдаёт прозрачный 1×1 (PNG не найден)
  // или картинка не грузится. Показываем явный плейсхолдер; кнопка
  // «Assign portrait» при этом доступна ВСЕГДА — независимо от наличия портрета.
  const [portraitMissing, setPortraitMissing] = useState(false);
  useEffect(() => { setPortraitMissing(false); }, [portraitUrl]);
  const unitNid = unitData?.nid || characterIdea?.firstName || "";
  const currentPortraitNid = portraitMetadata?.originalName || unitData?.portrait_nid;
  const [appearanceBusy, setAppearanceBusy] = useState(false);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [promptCopied, setPromptCopied] = useState(false);
  // 🆕 Точечный выбор выражения: отдельный спиннер + reason от модели.
  const [expressionBusy, setExpressionBusy] = useState(false);
  const [expressionReason, setExpressionReason] = useState<string | null>(null);
  const [genBusy, setGenBusy] = useState(false);
  const [genSaving, setGenSaving] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genImage, setGenImage] = useState<GeneratedImage | null>(null);
  const [genSavedMsg, setGenSavedMsg] = useState<string | null>(null);
  const [genStale, setGenStale] = useState(false);

  const runGenerateAppearance = async (force: boolean) => {
    if (!onGenerateAppearance) return;
    setAppearanceBusy(true);
    setAppearanceError(null);
    setExpressionReason(null);
    try { await onGenerateAppearance(force); }
    catch (e) { setAppearanceError(e instanceof Error ? e.message : String(e)); }
    finally { setAppearanceBusy(false); }
  };

  /** 🆕 Меняется ТОЛЬКО выражение: лицо/волосы/одежда/палитра остаются как есть. */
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

  // Новый ролл ИЛИ новое выражение = новый промпт: старое превью уже не то лицо.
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
  }, [appearanceDossier?.portraitPrompt, genImage]);

  // Восстановление после закрытия карточки: при открытии читаем статус/результат.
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

  // Пока genBusy — поллим результат (генерация живёт на сервере, не в модалке).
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
          setGenBusy(false);
        } else if (r.status === "error") {
          setGenError(r.error ?? "Generation failed");
          setGenBusy(false);
        } else if (r.status === "idle") {
          // job исчез (рестарт сервера) или промпт сменился новым роллом
          setGenBusy(false);
          if (r.stale) setGenStale(true);
        }
      } catch { /* ждём следующего тика */ }
    }, 2000);
    return () => { stop = true; window.clearInterval(timer); };
  }, [genBusy, gameNid, unitNid]);

  const runGeneratePortrait = async () => {
    if (genBusy || genSaving) return;
    setGenBusy(true); setGenError(null); setGenSavedMsg(null); setGenStale(false);
    try {
      const res = await apiCall<GenResult>("portrait-manager/generate", {
        method: "POST", body: { gameNid, unitNid },
      });
      if (res.imageBase64) {
        setGenImage({ base64: res.imageBase64, width: res.width ?? 0, height: res.height ?? 0 });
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

  const saveGeneratedPortrait = async () => {
    if (!genImage || genSaving || !appearanceDossier) return;
    setGenSaving(true); setGenError(null);
    try {
      const d = appearanceDossier;
      const raceVal = race && race.toLowerCase() !== "human" ? race : undefined;
      // 🆕 Причёска ОТДЕЛЬНО от цвета: dossier.hair формата RANDOM ROLL
      // («jet black, greasy shoulder-length mane») сплитится на цвет + стрижку.
      // hairColor больше не хранит всю строку — hairstyle получает стилевую часть.
      const hair = splitHairDescription(d.hair);
      const baseMeta = {
        gender: (characterIdea?.gender === "female" ? "female" : "male") as "male" | "female",
        age: mapAge(characterIdea?.age),
        hairColor: hair.color || "unspecified",
        hairstyle: hair.style || undefined,
        // 🆕 v20.3: глаза залочены — сплошной тёмный круг, цвета радужки нет.
        eyeColor: "dark",
        vibe: d.vibe?.trim() || "unspecified",
        clothing: d.clothing?.trim() || "unspecified",
        blinkingOffset: [0, 0] as [number, number],
        smilingOffset: [0, 0] as [number, number],
        species: raceVal,
        skinColor: d.skin?.trim() || undefined,
        distinctiveFeatures: d.distinctiveFeatures?.trim() || undefined,
        // accessories досье = головной убор/украшение на голове, не снаряга.
        headgear: headwearValue(d.accessories),
      };
      const base = (unitNid || name).replace(/\.png$/i, "").replace(/[\/\\]/g, "_").replace(/\.\./g, "_") || "portrait";
      const candidates = [base, `${base}_ai`, `${base}_ai2`, `${base}_ai3`, `${base}_ai4`];
      let savedName: string | null = null;
      for (const cand of candidates) {
        try {
          await apiCall("portrait-manager/add", { method: "POST", body: { metadata: { ...baseMeta, originalName: cand }, imageBase64: genImage.base64 } });
          savedName = cand; break;
        } catch (e) {
          if (/already exists/i.test(e instanceof Error ? e.message : String(e))) continue;
          throw e;
        }
      }
      if (!savedName) throw new Error("All candidate names are taken — rename an existing portrait first.");
      await apiCall("portrait-manager/assign", { method: "POST", body: { directory, gameNid, unitNid, portraitName: savedName } });
      setGenImage(null);
      setGenStale(false);
      setGenSavedMsg(`Portrait «${savedName}» saved & assigned to ${name}: the library holds the baked 96×80 game frame, the full-resolution original stays in originals/. The face updates live.`);
      onPortraitChanged();
    } catch (e) { setGenError(e instanceof Error ? e.message : String(e)); }
    finally { setGenSaving(false); }
  };

  const dT = appearanceDossierTranslated;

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
              {/* 🆕 Отдельная кнопка назначения портрета — вместо hover-оверлея
                  «Replace» на картинке. Видима и работает ВСЕГДА, в том числе
                  когда портрета у персонажа нет. */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2 w-full max-w-[280px]"
                onClick={() => setPickerOpen(true)}
                title="Pick a portrait from the library for this character. Always available — including when the character has no portrait yet."
              >
                <ImagePlus className="h-3.5 w-3.5 mr-1" /> Assign portrait
              </Button>
              {portraitMissing && (
                <p className="mt-1 max-w-[280px] text-center text-[11px] leading-snug text-amber-600 dark:text-amber-400">
                  No portrait found for this character — assign one from the library.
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
              <Section title="Appearance (AI)" icon={<Palette className="h-4 w-4" />}>
                {appearanceDossier ? (
                  <div className="space-y-2">
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      Snapshot of the last <b className="font-medium text-foreground/80">random look roll</b> under the
                      <b className="font-medium text-foreground/80"> v20.3 portrait canon</b>: bust only (head, neck, shoulders),
                      locked plain dark round eyes, emotion carried by brows and mouth from a fixed expression library.
                      The <b className="font-medium text-foreground/80">EXPRESSION block is cast to fit this character</b> —
                      personality, role and lore decide it, not the dice.
                      <b className="font-medium text-foreground/80"> Re-pick expression</b> re-casts that block alone;
                      <b className="font-medium text-foreground/80"> Re-roll look</b> re-rolls the whole face.
                      Only explicit appearance facts from the lore are binding.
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
                      <Button size="sm" variant="outline" onClick={copyPortraitPrompt} disabled={!appearanceDossier.portraitPrompt}
                        title="Copy the English portrait prompt: v20.3 blocks (flat frontal light, locked dark round eyes, library EXPRESSION block with STRICTLY FORBIDDEN list, bust-only 4:3 1K frame, strictly 14 muted CRT colors, flat RGB(128,160,128) sage background)">
                        {promptCopied ? (<><Check className="h-3.5 w-3.5 mr-1" /> Copied</>) : (<><Copy className="h-3.5 w-3.5 mr-1" /> Copy prompt</>)}
                      </Button>
                      <Button size="sm" onClick={runGeneratePortrait} disabled={genBusy || genSaving || appearanceBusy || expressionBusy}
                        title="Generate the portrait image via the local proxy (Qwen in browser). The prompt is rebuilt server-side from this look snapshot and the story's tone/world. Closing the card no longer loses the result.">
                        {genBusy ? (<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />) : (<ImagePlus className="h-3.5 w-3.5 mr-1" />)}
                        {genImage ? "Regenerate image" : "Generate portrait"}
                      </Button>
                      <Button size="sm" variant="outline" disabled={expressionBusy || appearanceBusy || !onRepickExpression}
                        onClick={runRepickExpression}
                        title="Ask the model to cast the ONE expression block that best fits this character's personality, role and lore. Only the expression changes — face, hair, eye setting, skin, clothing, headwear, marks and palette stay exactly as they are. The portrait preview becomes stale, because the EXPRESSION block inside the prompt changed.">
                        {expressionBusy ? (<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />) : (<Smile className="h-3.5 w-3.5 mr-1" />)}
                        Re-pick expression
                      </Button>
                      <Button size="sm" variant="outline" disabled={appearanceBusy || expressionBusy || !onGenerateAppearance} onClick={() => runGenerateAppearance(true)}
                        title="Roll a brand-new random appearance (hair, eye setting, skin, face, build, expression block, clothing, marks, palette). Character, personality and lore are untouched; only explicit appearance facts written in the lore are kept. No weapons or props are ever rolled — the frame is bust-only.">
                        {appearanceBusy ? (<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />) : (<Dices className="h-3.5 w-3.5 mr-1" />)}
                        Re-roll look
                      </Button>
                      {appearanceError && (<span className="text-xs text-red-500">{appearanceError}</span>)}
                    </div>
                    {expressionReason && (
                      <p className="text-[11px] leading-relaxed text-emerald-600 dark:text-emerald-400">
                        <b className="font-semibold">Expression cast for this character:</b> {expressionReason}
                        {" "}Everything except the expression is unchanged — press <b className="font-semibold">Generate portrait</b> to render it.
                      </p>
                    )}
                    {genError && <p className="text-xs text-red-500 whitespace-pre-line">{genError}</p>}
                    {genSavedMsg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{genSavedMsg}</p>}
                    {genStale && !genImage && !genBusy && (
                      <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
                        <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          An earlier image exists for this character, but it was made for a previous look roll, a different
                          expression block or an older prompt canon. Press <b className="font-semibold">Generate portrait</b> to render the current one
                          (v20.3: bust-only 4:3 1K, strictly 14 muted colors, locked dark round eyes).
                        </span>
                      </div>
                    )}
                    {genBusy && (
                      <div className="flex items-center gap-2 rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Generating via Qwen (proxy :5000 → browser). Can take 1–3 minutes. You can close this card — the result is kept on the server and will reappear when you reopen it.
                      </div>
                    )}
                    {genImage && !genBusy && (
                      <div className="rounded-md border bg-background p-3 space-y-2">
                        <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
                          Generated {genImage.width}×{genImage.height} — source image (kept in originals/)
                        </div>
                        <img src={`data:image/png;base64,${genImage.base64}`} alt="Generated portrait" className="max-h-64 w-auto rounded border" />
                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                          On <b className="font-medium text-foreground/80">Save & assign</b> the server bakes the
                          96×80 game frame from this 4:3 source (crop → area-average → snap to its own palette, flat
                          <code className="mx-1 rounded bg-muted px-1">#80A080</code> background, bust flush to the bottom edge,
                          no background-colored fringe). The library, the site and the game all show that frame; this
                          full-resolution original stays in <code className="mx-1 rounded bg-muted px-1">assets/portraits/originals/</code>.
                          {" "}Metadata stores hair colour and <b className="font-medium text-foreground/80">hairstyle</b> separately.
                        </p>
                        <div className="flex items-center gap-2">
                          <Button size="sm" onClick={saveGeneratedPortrait} disabled={genSaving}>
                            {genSaving ? (<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />) : (<Save className="h-3.5 w-3.5 mr-1" />)}
                            Save & assign
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => { setGenImage(null); setGenStale(false); }} disabled={genSaving}>
                            <X className="h-3.5 w-3.5 mr-1" /> Discard
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Roll a random appearance for this character: race and species anatomy, face, an EXPRESSION block from
                      the fixed library cast to fit the character, skin with undertones, eye setting, hair, clothing, headwear,
                      right-cheek marks and a muted 14-color palette — plus the deterministic v20.3 block prompt (bust only,
                      4:3 1K, flat sage background). Only explicit appearance facts from the lore are kept — the rest is random.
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

/**
 * 🆕 Секция карточки = спойлер: клик по шапке сворачивает/раскрывает содержимое.
 * По умолчанию раскрыта. Состояние живёт в самой секции — сворачивание не
 * размонтирует логику карточки (поллинг генерации продолжает работать).
 */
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
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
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

/** Палитра: свотчи из EN-канона (hex не переводится) + строка описания. */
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