import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight, Braces, Check, ChevronLeft, ChevronRight, Copy, Files, ImageIcon, Layers, Loader2,
  Pencil, Plus, RefreshCw, SlidersHorizontal, Sparkles, Trash2, Upload, Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PORTRAITS_DIR_HINT } from "@/lib/portrait-file-picker";
import { SCROLL_CLS, SELECT_SM_CLS } from "../constants";
import { describeAppearance, formatAddedDate, formToFullMeta, formToMeta, metaToForm } from "../helpers";
import type { DossierEditorApi, EditorMode, FormState, PortraitEntry, PortraitMeta, StatusMessage } from "../types";
import AtlasMap from "./atlas-map";
import { DetailRow, EditRow, StatusChip } from "./rows";
import { buildAutoAtlas } from "../atlas/auto-atlas";

type DossierTab = "fields" | "json";

interface PortraitDossierProps {
  open: boolean;
  onClose: () => void;
  entry: PortraitEntry | null;
  meta: PortraitMeta | null;
  mode: EditorMode;
  editor: DossierEditorApi;
  detailImgSrc: string;
  detailImgOk: boolean;
  onDetailImgError: () => void;
  error: StatusMessage | null;
  nav: { index: number; total: number; step: (d: number) => void };
  copied: boolean;
  deleting: boolean;
  onEdit: () => void;
  onCopyJson: () => void;
  onUseAsTemplate: () => void;
  onDelete: () => void;
  onChooseFolder?: () => void;
  selection?: {
    unitName: string;
    isCurrent: boolean;
    assigning: boolean;
    busy?: boolean;
    justAssigned?: boolean;
    onAssign: (n: string) => void;
  };
}

const PREVIEW_IMG_CLS = "h-[240px] w-auto max-w-full object-contain [image-rendering:pixelated]";

export default function PortraitDossier(p: PortraitDossierProps) {
  const { open, onClose, entry, meta, mode, editor, detailImgSrc, detailImgOk, onDetailImgError, error, nav, copied, deleting, onEdit, onCopyJson, onUseAsTemplate, onDelete, selection } = p;
  const isNew = mode === "new";
  const isEditing = mode !== null;
  const liveMeta = isEditing ? formToMeta(editor.form) : meta;

  const [tab, setTab] = useState<DossierTab>("fields");
  const [applyMsg, setApplyMsg] = useState<StatusMessage | null>(null);
  const [atlasBusy, setAtlasBusy] = useState(false);
  const [atlasMsg, setAtlasMsg] = useState<StatusMessage | null>(null);

  useEffect(() => { setTab("fields"); setApplyMsg(null); setAtlasMsg(null); }, [open, mode, meta?.originalName]);

  useEffect(() => {
    if (!editor.jsonFillToken || !editor.jsonFillNote) return;
    setTab("json");
    setApplyMsg({ kind: "success", title: "JSON filled from the image", text: editor.jsonFillNote });
  }, [editor.jsonFillToken, editor.jsonFillNote]);

  const dimsSayStatic = editor.dims ? !(editor.dims.w === 128 && editor.dims.h === 112) : null;
  const isStaticPortrait = isEditing && dimsSayStatic !== null
    ? dimsSayStatic
    : meta?.staticPortrait === true;

  const typedName = editor.form.originalName.trim().replace(/\.png$/i, "");
  const storedName = meta?.originalName ?? "";
  const isRenaming = !isNew && isEditing && !!storedName && typedName !== storedName;
  const nameInvalid = isEditing && typedName.length > 0 && /[\/\\]|\.\.|\0/.test(typedName);

  const atlasDims = !!editor.dims && editor.dims.w === 128 && editor.dims.h === 112;
  const frameDims = !!editor.dims && editor.dims.w === 96 && editor.dims.h === 80;
  const dimsNote = !editor.dims
    ? (isNew ? "PNG is required for a new portrait." : "Image is optional — leave unchanged to keep the current PNG.")
    : atlasDims
      ? `${editor.dims.w}×${editor.dims.h} · ✓ atlas (blink + talk frames) — stored as-is`
      : editor.hasImageBase64
        ? `${editor.dims.w}×${editor.dims.h} · → baked into a 96×80 game frame on save; this original is kept in originals/`
        : frameDims
          ? `${editor.dims.w}×${editor.dims.h} · ✓ game frame — exactly what the game renders (original in originals/)`
          : `${editor.dims.w}×${editor.dims.h} · ✓ static portrait — re-baked to 96×80 on save`;

  const canonicalJson = useMemo(() => JSON.stringify(formToFullMeta(editor.form), null, 2), [editor.form]);
  const jsonError = useMemo(() => {
    if (!isEditing) return null;
    try { JSON.parse(editor.jsonText); return null; } catch (e) { return e instanceof Error ? e.message : String(e); }
  }, [editor.jsonText, isEditing]);
  const jsonDirty = isEditing && editor.jsonText.trim().length > 0 && editor.jsonText.trim() !== canonicalJson.trim();

  const fillDisabled = !editor.hasImageBase64 || editor.fillingJson || editor.loadingImage;
  const fillTitle = !editor.hasImageBase64
    ? "Load a PNG first — the image itself is sent to the LLM"
    : atlasDims
      ? "Send the atlas + a ×4 crop of the main 96×80 frame to the LLM. Eyes/mouth offsets are detected on the server and ALWAYS applied."
      : "Send this portrait to the LLM and fill the metadata JSON (static portrait: offsets stay 0,0)";
  const fillHint = editor.fillingJson
    ? "the model is looking at the picture — usually 20–60 s"
    : !editor.hasImageBase64
      ? "load a PNG first"
      : atlasDims
        ? "atlas-aware: describes the main frame, offsets applied from the server"
        : "static portrait: describes the bust";

  // 🆕 Окна патчей считает сборка атласа по фактической перекраске глаз/рта.
  const atlasDisabled = !editor.previewUrl || editor.loadingImage || editor.picking || atlasBusy || editor.submitting;
  const atlasTitle = !editor.previewUrl
    ? "Load a PNG first — the atlas is built from the loaded picture"
    : atlasDims
      ? "Rebuild the atlas from its main 96×80 frame (offline face detector + pixel repaint, no network)"
      : "Offline: face detector → blink/talk/smile frames → 128×112 atlas, right in the browser";

  const buildAtlas = async () => {
    if (atlasDisabled || !editor.previewUrl) return;
    setAtlasBusy(true);
    setAtlasMsg(null);
    try {
      const res = await buildAutoAtlas(
        { dataUrl: editor.previewUrl, name: typedName || storedName || "portrait" },
        (m) => setAtlasMsg({ kind: "success", title: "Building the atlas…", text: m }),
      );
      editor.onFile(res.file);
      const [bx, by] = res.blinkOffset;
      const [sx, sy] = res.smileOffset;
      editor.set("blinkX", String(bx));
      editor.set("blinkY", String(by));
      editor.set("smileX", String(sx));
      editor.set("smileY", String(sy));

      // 🆕 FIX: синхронизируем JSON-таб с новой формой сразу после сборки.
      // Без этого textarea держит СТАРЫЙ снимок: горит «unapplied», и
      // «Apply to fields» парсит старые оффсеты и возвращает их поверх
      // только что подобранных. После синка jsonText === canonicalJson →
      // бейдж «in sync», Apply неактивна, в JSON сразу новые координаты.
      const nextForm: FormState = {
        ...editor.form,
        blinkX: String(bx),
        blinkY: String(by),
        smileX: String(sx),
        smileY: String(sy),
      };
      editor.setJsonText(JSON.stringify(formToFullMeta(nextForm), null, 2));
      setApplyMsg(null);

      const cut = [
        res.eyeCoverage < 1 ? "eyes patch covers only part of the repaint" : "",
        res.mouthCoverage < 1 ? "mouth patch covers only part of the repaint" : "",
      ].filter(Boolean).join("; ");
      setAtlasMsg({
        kind: "success",
        title: "Atlas 128×112 built",
        text:
          (res.mirrored ? "The character faced right — the picture was mirrored to face left. " : "") +
          `Patch windows fitted to the actual repaint: eyes → (${bx}, ${by}), mouth → (${sx}, ${sy}). ` +
          "Each frame is clipped to its window, so the patch replaces the whole painted area — no second mouth line. " +
          (cut ? `⚠ ${cut} (the engine's patch is 32×16). ` : "") +
          "Review the atlas map and save — the server stores the atlas losslessly.",
      });
    } catch (e) {
      setAtlasMsg({ kind: "error", title: "Atlas was not built", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setAtlasBusy(false);
    }
  };

  const atlasButton = (
    <Button variant="outline" size="sm" onClick={buildAtlas} disabled={atlasDisabled} title={atlasTitle}>
      {atlasBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Layers className="h-3 w-3" />}
      {atlasBusy ? "Building atlas…" : "Build atlas 128×112"}
    </Button>
  );

  const atlasAlert = atlasMsg && (
    <Alert variant={atlasMsg.kind === "error" ? "destructive" : "default"}>
      <AlertTitle>{atlasMsg.title}</AlertTitle>
      {atlasMsg.text && <AlertDescription>{atlasMsg.text}</AlertDescription>}
    </Alert>
  );

  const switchTab = (t: DossierTab) => {
    setTab(t); setApplyMsg(null);
    if (t === "json" && isEditing && !editor.jsonText.trim()) editor.setJsonText(canonicalJson);
  };

  const applyJsonToFields = () => {
    try {
      const obj = JSON.parse(editor.jsonText) as Partial<PortraitMeta>;
      const next = metaToForm(obj, editor.form);
      (Object.keys(next) as (keyof FormState)[]).forEach((k) => editor.set(k, next[k]));
      editor.setJsonText(JSON.stringify(formToFullMeta(next), null, 2));
      const nextName = next.originalName.trim().replace(/\.png$/i, "");
      if (!isNew && storedName && nextName !== storedName) {
        setApplyMsg({
          kind: "success",
          title: "JSON applied — rename pending",
          text: `"${storedName}" → "${nextName}". Saving moves the library PNG, metadata and vector, and re-points portraits.json, units.json and event commands in every game project that uses it.`,
        });
      } else {
        setApplyMsg({ kind: "success", title: "JSON applied", text: "Fields now match the JSON. Review and Save." });
      }
    } catch (e) {
      setApplyMsg({ kind: "error", title: "Invalid JSON", text: e instanceof Error ? e.message : String(e) });
    }
  };

  const tabBtn = (t: DossierTab, label: string, icon: React.ReactNode, badge?: boolean) => (
    <button type="button" role="tab" aria-selected={tab === t} onClick={() => switchTab(t)}
      className={`relative inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${tab === t ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
      {icon}{label}{badge && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-400" />}
    </button>
  );

  const assignBusy = !!selection && (selection.assigning || !!selection.busy);
  const showFooter = isEditing || !!entry;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        {meta && liveMeta && (
          <>
            <div className={`min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-6 ${SCROLL_CLS}`}>
              <div className="space-y-4">
                <DialogHeader className="pr-8">
                  <DialogTitle className="break-words text-xl">
                    {isEditing ? (typedName || "New portrait") : meta.originalName}
                    {isEditing && <span className="ml-2 rounded bg-primary/15 px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase text-primary">{isNew ? "new" : "editing"}</span>}
                    {isRenaming && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase text-amber-600 dark:text-amber-400">
                        renaming
                      </span>
                    )}
                    {isStaticPortrait && <span className="ml-2 rounded bg-sky-500/15 px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase text-sky-600 dark:text-sky-400">static</span>}
                    {!isEditing && selection?.isCurrent && (
                      <span className={`ml-2 rounded px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase ${selection.justAssigned ? "bg-emerald-500 text-white" : "bg-primary/15 text-primary"}`}>
                        {selection.justAssigned ? "assigned ✓" : "current"}
                      </span>
                    )}
                  </DialogTitle>
                  <DialogDescription>
                    {isNew ? "Pick a PNG (OS dialog opens in the portraits folder), then fill the metadata by hand or press «Fill JSON from image». «Build atlas 128×112» turns the picture into an animated atlas offline and fits the eye/mouth patch windows to the actual repaint."
                      : isEditing ? "Edit the fields or the JSON tab — including the name. «Fill JSON from image» reads the loaded picture; «Build atlas 128×112» builds blink/talk/smile frames offline and sets the offsets from the fitted patch windows."
                      : "Library metadata used by portrait scoring, vector search and the LLM picker."}
                  </DialogDescription>
                </DialogHeader>

                <div className="grid gap-5 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
                  <div className="space-y-4">
                    {isEditing ? (
                      <>
                        <div
                          className={`relative flex min-h-[240px] ${editor.picking ? "cursor-wait" : "cursor-pointer"} flex-col items-center justify-center rounded-lg border-2 border-dashed border-primary/40 bg-muted/20 p-3 text-center transition-colors hover:border-primary/70`}
                          onClick={() => { if (!editor.picking) editor.pickImage(); }}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) editor.onFile(f); }}
                          title="Open the OS file dialog in the portraits folder (or drop a PNG)"
                        >
                          {editor.picking ? (
                            <>
                              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                              <div className="mt-2 text-xs text-muted-foreground">Opening OS file dialog…</div>
                              <div className="mt-1 text-[10px] text-muted-foreground/70">Not visible? Check the taskbar — it can open behind this window.</div>
                            </>
                          ) : editor.loadingImage ? (
                            <><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /><div className="mt-2 text-xs text-muted-foreground">Loading current image…</div></>
                          ) : editor.previewUrl ? (
                            <img src={editor.previewUrl} alt="preview" className={PREVIEW_IMG_CLS}
                              onLoad={(e) => editor.setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                              onError={editor.onPreviewError} />
                          ) : detailImgOk ? (
                            <img src={detailImgSrc} alt={meta.originalName} className={PREVIEW_IMG_CLS} onError={onDetailImgError} />
                          ) : (
                            <><Upload className="h-8 w-8 text-muted-foreground/60" /><div className="mt-2 text-sm text-muted-foreground">Choose a PNG (opens in portraits folder)</div><div className="mt-1 text-[11px] text-muted-foreground/70">or drop a PNG here</div></>
                          )}
                          {!editor.picking && !editor.loadingImage && (editor.previewUrl || detailImgOk) && (
                            <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-background/85 px-1.5 py-0.5 text-[10px] text-muted-foreground shadow"><Upload className="h-3 w-3" /> replace</span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground">{dimsNote}</div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button variant="outline" size="sm" onClick={editor.fillJson} disabled={fillDisabled} title={fillTitle}>
                            {editor.fillingJson ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                            {editor.fillingJson ? "Reading the portrait…" : "Fill JSON from image"}
                          </Button>
                          {atlasButton}
                        </div>
                        <div className="text-[10px] text-muted-foreground">{fillHint} · atlas build is fully offline (no LLM)</div>
                        {atlasAlert}
                        <div className="text-[10px] text-muted-foreground/70">Library folder: <code className="rounded bg-muted px-1">{PORTRAITS_DIR_HINT}</code></div>
                      </>
                    ) : (
                      <div className={`flex min-h-[240px] items-center justify-center rounded-lg border p-3 transition-colors ${selection?.justAssigned ? "border-emerald-500/60 bg-emerald-500/5" : "border-border/60 bg-[radial-gradient(circle_at_50%_35%,var(--color-primary)/12%,transparent_70%)]"}`}>
                        {detailImgOk ? (
                          <img src={detailImgSrc} alt={meta.originalName} className={PREVIEW_IMG_CLS} onError={onDetailImgError} />
                        ) : (
                          <div className="flex flex-col items-center gap-2 text-muted-foreground"><ImageIcon className="h-10 w-10 opacity-50" /><span className="text-xs">No PNG in library</span></div>
                        )}
                      </div>
                    )}
                    {entry && (
                      <div className="flex flex-wrap gap-1.5">
                        <StatusChip ok={entry.hasImage} label="image" />
                        <StatusChip ok={entry.hasVector} label="vector" />
                        <StatusChip ok={entry.inTsSource} label="TS source" />
                        <StatusChip ok={entry.inCheckpoint} label="checkpoint" />
                      </div>
                    )}
                    <AtlasMap meta={liveMeta} imgSrc={isEditing ? (editor.previewUrl || detailImgSrc) : detailImgSrc}
                      imgOk={isEditing ? (!!editor.previewUrl || detailImgOk) : detailImgOk}
                      atlasSize={isEditing && editor.previewUrl ? editor.dims : null}
                      staticPortrait={isStaticPortrait} />
                  </div>

                  <div className="min-w-0 space-y-4">
                    <div role="tablist" aria-label="Dossier view" className="inline-flex rounded-md border border-border/60 bg-muted/40 p-0.5">
                      {tabBtn("fields", "Fields", <SlidersHorizontal className="h-3.5 w-3.5" />)}
                      {tabBtn("json", "JSON", <Braces className="h-3.5 w-3.5" />, jsonDirty)}
                    </div>

                    {tab === "fields" ? (
                      <>
                        <div className="rounded-md border-l-2 border-primary bg-muted/30 p-3 text-sm leading-relaxed">{describeAppearance(liveMeta)}</div>
                        <div>
                          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Identity</div>
                          {isEditing ? (
                            <>
                              <EditRow label="originalName" required>
                                <div className="min-w-0 flex-1 space-y-1">
                                  <Input
                                    className={`h-8 text-sm ${nameInvalid ? "border-destructive" : ""}`}
                                    value={editor.form.originalName}
                                    onChange={(e) => editor.set("originalName", e.target.value)}
                                    placeholder="elfiechka (no .png)"
                                    aria-label="originalName"
                                    spellCheck={false}
                                  />
                                  {isRenaming ? (
                                    <div className="flex flex-wrap items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400">
                                      <code className="rounded bg-muted px-1 line-through opacity-70">{storedName}</code>
                                      <ArrowRight className="h-3 w-3" />
                                      <code className="rounded bg-amber-500/15 px-1 font-semibold">{typedName || "…"}</code>
                                      <span className="text-muted-foreground">— saving renames the file and all project references</span>
                                    </div>
                                  ) : nameInvalid ? (
                                    <div className="text-[10px] text-destructive">No path separators, ".." or null bytes.</div>
                                  ) : (
                                    <div className="text-[10px] text-muted-foreground">
                                      {isNew ? "File name in the library, without .png" : "Editable — changing it renames the portrait everywhere"}
                                    </div>
                                  )}
                                </div>
                              </EditRow>
                              <EditRow label="gender" required>
                                <select className={SELECT_SM_CLS} value={editor.form.gender} onChange={(e) => editor.set("gender", e.target.value as "male" | "female")} aria-label="gender"><option value="male">male</option><option value="female">female</option></select>
                              </EditRow>
                              <EditRow label="age" required>
                                <select className={SELECT_SM_CLS} value={editor.form.age} onChange={(e) => editor.set("age", e.target.value as PortraitMeta["age"])} aria-label="age"><option value="child">child</option><option value="young adult">young adult</option><option value="mature adult">mature adult</option><option value="elderly">elderly</option></select>
                              </EditRow>
                              <EditRow label="species"><Input className="h-8 text-sm" value={editor.form.species} onChange={(e) => editor.set("species", e.target.value)} placeholder="human / orc / goblin / elf…" aria-label="species" /></EditRow>
                              <EditRow label="skinColor"><Input className="h-8 text-sm" value={editor.form.skinColor} onChange={(e) => editor.set("skinColor", e.target.value)} placeholder="fair / tan / olive / green…" aria-label="skinColor" /></EditRow>
                            </>
                          ) : (
                            <>
                              <DetailRow label="gender" value={meta.gender} />
                              <DetailRow label="age" value={meta.age} />
                              <DetailRow label="species" value={meta.species || "human (default)"} />
                              <DetailRow label="skinColor" value={meta.skinColor} />
                              <DetailRow label="added" value={formatAddedDate(entry?.addedAt)} />
                            </>
                          )}
                        </div>
                        <div>
                          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Features</div>
                          {isEditing ? (
                            <>
                              <EditRow label="hairColor" required><Input className="h-8 text-sm" value={editor.form.hairColor} onChange={(e) => editor.set("hairColor", e.target.value)} placeholder="bald / silver / black…" aria-label="hairColor" /></EditRow>
                              <EditRow label="hairstyle"><Input className="h-8 text-sm" value={editor.form.hairstyle} onChange={(e) => editor.set("hairstyle", e.target.value)} placeholder="short cropped / long braided / topknot / bald…" aria-label="hairstyle" /></EditRow>
                              <EditRow label="eyeColor" required><Input className="h-8 text-sm" value={editor.form.eyeColor} onChange={(e) => editor.set("eyeColor", e.target.value)} placeholder="dark / blue / red…" aria-label="eyeColor" /></EditRow>
                              <EditRow label="facialExpression"><Input className="h-8 text-sm" value={editor.form.facialExpression} onChange={(e) => editor.set("facialExpression", e.target.value)} placeholder="stern frown / faint smirk / battle grin…" aria-label="facialExpression" /></EditRow>
                              <EditRow label="headgear"><Input className="h-8 text-sm" value={editor.form.headgear} onChange={(e) => editor.set("headgear", e.target.value)} aria-label="headgear" /></EditRow>
                              <EditRow label="facialHair"><Input className="h-8 text-sm" value={editor.form.facialHair} onChange={(e) => editor.set("facialHair", e.target.value)} aria-label="facialHair" /></EditRow>
                              <EditRow label="accessories"><Input className="h-8 text-sm" value={editor.form.accessories} onChange={(e) => editor.set("accessories", e.target.value)} aria-label="accessories" /></EditRow>
                              <EditRow label="distinctiveFeatures"><Input className="h-8 text-sm" value={editor.form.distinctiveFeatures} onChange={(e) => editor.set("distinctiveFeatures", e.target.value)} placeholder="tusks, pointed ears…" aria-label="distinctiveFeatures" /></EditRow>
                            </>
                          ) : (
                            <>
                              <DetailRow label="hairColor" value={meta.hairColor} />
                              <DetailRow label="hairstyle" value={meta.hairstyle} />
                              <DetailRow label="eyeColor" value={meta.eyeColor} />
                              <DetailRow label="facialExpression" value={meta.facialExpression} />
                              <DetailRow label="headgear" value={meta.headgear} />
                              <DetailRow label="facialHair" value={meta.facialHair} />
                              <DetailRow label="accessories" value={meta.accessories} />
                              <DetailRow label="distinctiveFeatures" value={meta.distinctiveFeatures} />
                            </>
                          )}
                        </div>
                        <div>
                          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Presentation</div>
                          {isEditing ? (
                            <>
                              <EditRow label="vibe" required><Input className="h-8 text-sm" value={editor.form.vibe} onChange={(e) => editor.set("vibe", e.target.value)} placeholder="brutal, fierce, aggressive" aria-label="vibe" /></EditRow>
                              <EditRow label="clothing" required><Input className="h-8 text-sm" value={editor.form.clothing} onChange={(e) => editor.set("clothing", e.target.value)} placeholder="bare-chested, muscular torso" aria-label="clothing" /></EditRow>
                              {isStaticPortrait ? (
                                <div className="mt-2 rounded-md border border-sky-400/40 bg-sky-500/5 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
                                  <div className="mb-0.5 font-semibold text-sky-600 dark:text-sky-400">Static portrait — no offsets</div>
                                  This PNG is not a 128×112 atlas, so it is used as a single static face: no blinking, no talking frames.
                                  Blink/smile offsets are not used and are saved as 0,0. On save the server bakes the
                                  <b className="mx-1 font-medium text-foreground/80">96×80 game frame</b>
                                  and keeps your full-resolution upload in
                                  <code className="mx-1 rounded bg-muted px-1">originals/</code>.
                                  Press <b className="mx-1 font-medium text-foreground/80">Build atlas 128×112</b> above to turn it into an animated atlas offline.
                                </div>
                              ) : (
                                <>
                                  <EditRow label="eyes offset"><div className="flex items-center gap-2"><Input type="number" className="h-8 w-20 text-sm" value={editor.form.blinkX} onChange={(e) => editor.set("blinkX", e.target.value)} aria-label="blink X" /><Input type="number" className="h-8 w-20 text-sm" value={editor.form.blinkY} onChange={(e) => editor.set("blinkY", e.target.value)} aria-label="blink Y" /><span className="text-[10px] text-muted-foreground">X / Y</span></div></EditRow>
                                  <EditRow label="mouth offset"><div className="flex items-center gap-2"><Input type="number" className="h-8 w-20 text-sm" value={editor.form.smileX} onChange={(e) => editor.set("smileX", e.target.value)} aria-label="smile X" /><Input type="number" className="h-8 w-20 text-sm" value={editor.form.smileY} onChange={(e) => editor.set("smileY", e.target.value)} aria-label="smile Y" /><span className="text-[10px] text-muted-foreground">X / Y</span></div></EditRow>
                                  <div className="flex flex-wrap items-center gap-2 pt-2">
                                    <Button variant="outline" size="sm" onClick={editor.autoFrame} disabled={!editor.hasImageBase64 || editor.autoFraming} title="Detect eyes/mouth placement from the atlas pixels — always overwrites both offsets">
                                      {editor.autoFraming ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />} Auto-detect offsets
                                    </Button>
                                    <span className="text-[10px] text-muted-foreground">128×112 atlases · overwrites both offsets and shows their source</span>
                                  </div>
                                </>
                              )}
                            </>
                          ) : (
                            <>
                              <DetailRow label="vibe" value={meta.vibe} />
                              <DetailRow label="clothing" value={meta.clothing} />
                              <DetailRow label="type" value={isStaticPortrait ? "static portrait — 96×80 game frame (original in originals/)" : "128×112 atlas (blink + talk)"} />
                              <DetailRow label="offsets" value={isStaticPortrait ? "not used — static portrait" : `eyes (${meta.blinkingOffset.join(", ")}) · mouth (${meta.smilingOffset.join(", ")})`} />
                              {selection && (
                                <DetailRow label="assigned to" value={selection.isCurrent ? `${selection.unitName} (current)` : selection.unitName} />
                              )}
                            </>
                          )}
                        </div>
                      </>
                    ) : isEditing ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono text-muted-foreground">metadata.json</span>
                            {jsonError ? <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-medium text-rose-600 dark:text-rose-400">invalid</span>
                              : jsonDirty ? <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-600 dark:text-amber-400">unapplied</span>
                              : <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">in sync</span>}
                            {isRenaming && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-600 dark:text-amber-400">rename pending</span>}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button variant="outline" size="sm" onClick={editor.fillJson} disabled={fillDisabled} title={fillTitle}>
                              {editor.fillingJson ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                              {editor.fillingJson ? "Reading…" : "Fill JSON"}
                            </Button>
                            {atlasButton}
                            <Button variant="outline" size="sm" onClick={() => { editor.setJsonText(canonicalJson); setApplyMsg(null); }}><RefreshCw className="h-3 w-3" /> Reset</Button>
                            <Button size="sm" onClick={applyJsonToFields} disabled={!!jsonError || !jsonDirty}><Check className="h-3 w-3" /> Apply to fields</Button>
                          </div>
                        </div>
                        <Textarea rows={16} spellCheck={false} className={`font-mono text-[11px] leading-relaxed ${SCROLL_CLS}`} value={editor.jsonText} onChange={(e) => editor.setJsonText(e.target.value)} aria-label="Portrait metadata JSON" />
                        <div className="text-[11px] text-muted-foreground">
                          {jsonError
                            ? jsonError
                            : editor.fillingJson
                              ? `Sending the picture to the LLM — ${fillHint}. Nothing is saved until you press Save.`
                              : "«Fill JSON» sends the loaded picture to the LLM and returns the complete JSON. «Build atlas 128×112» works offline: it detects the face, paints blink/talk/smile frames, fits the 32×16 patch windows to the actual repaint and replaces the image with a game-ready atlas. Edit any value, then Apply to fields."}
                        </div>
                        {atlasAlert}
                        {applyMsg && <Alert variant={applyMsg.kind === "error" ? "destructive" : "default"}><AlertTitle>{applyMsg.title}</AlertTitle>{applyMsg.text && <AlertDescription>{applyMsg.text}</AlertDescription>}</Alert>}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs text-muted-foreground">metadata.json</span>
                          <Button variant="outline" size="sm" onClick={onCopyJson}>{copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}{copied ? "Copied" : "Copy"}</Button>
                        </div>
                        <pre className={`max-h-[420px] overflow-auto rounded-md border border-border/50 bg-muted/20 p-3 text-[11px] leading-relaxed ${SCROLL_CLS}`}>{JSON.stringify(meta, null, 2)}</pre>
                      </div>
                    )}
                  </div>
                </div>

                {isEditing && error && <Alert variant="destructive"><AlertTitle>{error.title}</AlertTitle>{error.text && <AlertDescription>{error.text}</AlertDescription>}</Alert>}
                {isEditing && isRenaming && (
                  <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Saving renames <b className="font-semibold">{storedName}</b> → <b className="font-semibold">{typedName}</b>:
                      library PNG and its original backup, metadata, checkpoint and vector, plus
                      <code className="mx-1 rounded bg-muted px-1">portraits.json</code>,
                      <code className="mx-1 rounded bg-muted px-1">units.json</code> and portrait commands inside events
                      in every game project that uses it.
                    </span>
                  </div>
                )}
                {!isEditing && selection?.justAssigned && entry && (
                  <div className="flex items-start gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <b className="font-semibold">{entry.metadata.originalName}</b> is now the portrait of{" "}
                      <b className="font-semibold">{selection.unitName}</b>. units.json, portraits.json and the game
                      database are updated — the game page shows the new face right away.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {showFooter && (
              <div className="shrink-0 border-t border-border/50 bg-background px-6 py-3">
                {isEditing ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-muted-foreground">
                      {editor.fillingJson
                        ? "Reading the portrait with the LLM — nothing is saved yet."
                        : atlasBusy
                          ? "Building the atlas offline — nothing is saved yet."
                          : isNew ? "Required: name, hair, eyes, vibe, clothing + PNG." : "Image optional. Changing the name renames it everywhere."}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" onClick={editor.cancel} disabled={editor.submitting || atlasBusy}>Cancel</Button>
                      <Button onClick={editor.submit} disabled={editor.submitting || editor.loadingImage || editor.fillingJson || atlasBusy || nameInvalid || (isEditing && !typedName)}>
                        {editor.submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : isNew ? <Plus className="h-4 w-4" /> : isRenaming ? <ArrowRight className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                        {isNew ? "Add to library" : isRenaming ? "Rename & save" : "Save changes"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  entry && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <Button variant="outline" size="icon" onClick={() => nav.step(-1)} disabled={nav.total < 2} title="Previous (←)"><ChevronLeft className="h-4 w-4" /></Button>
                        <span className="px-2 text-xs tabular-nums text-muted-foreground">{nav.index >= 0 ? nav.index + 1 : "–"} / {nav.total}</span>
                        <Button variant="outline" size="icon" onClick={() => nav.step(1)} disabled={nav.total < 2} title="Next (→)"><ChevronRight className="h-4 w-4" /></Button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {selection && (
                          <Button
                            variant={selection.isCurrent ? "outline" : "default"}
                            onClick={() => selection.onAssign(entry.metadata.originalName)}
                            disabled={!entry.hasImage || assignBusy || selection.isCurrent}
                            title={selection.isCurrent
                              ? `${entry.metadata.originalName} is already the portrait of ${selection.unitName}`
                              : `Assign ${entry.metadata.originalName} to ${selection.unitName}`}
                          >
                            {selection.assigning
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : <Check className={`h-4 w-4 ${selection.isCurrent ? "text-emerald-500" : ""}`} />}
                            {selection.isCurrent
                              ? (selection.justAssigned ? "Assigned — current" : "Already current")
                              : "Use this portrait"}
                          </Button>
                        )}
                        <Button variant="outline" onClick={onEdit}><Pencil className="h-4 w-4" /> Edit</Button>
                        <Button variant="outline" onClick={onCopyJson}>{copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}{copied ? "Copied" : "Copy JSON"}</Button>
                        {!selection && <Button variant="outline" onClick={onUseAsTemplate}><Files className="h-4 w-4" /> Use as template</Button>}
                        <Button variant="destructive" onClick={onDelete} disabled={deleting}>{deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Delete</Button>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}