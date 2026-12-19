import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import apiCall from "@/lib/api-call";
import {
  choosePortraitsFolder,
  pickPortraitPng,
  probeServerPortraitPicker,
  PORTRAITS_DIR_HINT,
} from "@/lib/portrait-file-picker";
import { BlurFade } from "@/components/magicui/blur-fade";
import { BLUR_FADE_DELAY } from "@/components/ui/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ChevronLeft, FolderOpen, Loader2, Plus, RefreshCw, Search, X } from "lucide-react";
import { AGE_ORDER, EMPTY_FORM, SELECT_CLS, VALID_SORTS, VIEW_STORAGE_KEY } from "./constants";
import {
  backendOrigin,
  bytesToBase64,
  formToFullMeta,
  formToMeta,
  hasIssues,
  isPngBytes,
  metaToForm,
} from "./helpers";
import { preparePortraitPng } from "./optimize-portrait-png";
import type {
  AddResponse,
  AgeFilter,
  AssignResponse,
  AutoFrameResponse,
  DossierEditorApi,
  EditorMode,
  FillJsonResponse,
  FormState,
  GenderFilter,
  ImageDims,
  ListResponse,
  PortraitEntry,
  PortraitManagerProps,
  SavedView,
  SortKey,
  StatusMessage,
} from "./types";
import PortraitCard from "./components/portrait-card";
import PortraitDossier from "./components/portrait-dossier";

// ============================================================================
// Менеджер портретов: страница (/#/portraits) и пикер замены портрета.
//
// 🆕 FIX 2026-12-19: OFFSETS БОЛЬШЕ НЕ «ЗАЛИПАЮТ».
//   • Auto-detect всегда перезаписывает оба offsets и показывает их источник;
//   • Fill JSON применяет offsets сервера, если детект удался (offsetsSource
//     = "auto-frame"). Прежний keepOffsets сохранял ЛЮБЫЕ ненулевые значения —
//     включая библиотечные дефолты 24,24/16,40 — и молча выбрасывал детект,
//     из-за чего «ничего не менялось». Теперь свои значения сохраняются только
//     когда сервер не смог детектить (fallback) или это статик.
// ============================================================================

const DETAIL_IMG_MAX_RETRIES = 3;
const ASSIGN_FLASH_MS = 2400;

function normalizePortraitNid(raw?: string | null): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().replace(/\.png$/i, "");
  return v ? v.toLowerCase() : null;
}

export function PortraitManager({ selection, embedded = false }: PortraitManagerProps) {
  const navigate = useNavigate();
  const [portraits, setPortraits] = useState<PortraitEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [imageVersions, setImageVersions] = useState<Record<string, number>>({});
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [assigningName, setAssigningName] = useState<string | null>(null);

  const propCurrentNid = selection?.currentPortraitNid ?? null;
  const [currentPortrait, setCurrentPortrait] = useState<string | null>(propCurrentNid);
  const [justAssignedNid, setJustAssignedNid] = useState<string | null>(null);
  const propCurrentRef = useRef<string | null>(normalizePortraitNid(propCurrentNid));
  const assignFlashTimer = useRef<number | undefined>(undefined);

  const [savedView] = useState<SavedView | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(VIEW_STORAGE_KEY) ?? "null") as SavedView | null;
    } catch {
      return null;
    }
  });

  const [search, setSearch] = useState(savedView?.search ?? "");
  const [genderFilter, setGenderFilter] = useState<GenderFilter>(
    savedView?.genderFilter === "male" || savedView?.genderFilter === "female" ? savedView.genderFilter : "all",
  );
  const [ageFilter, setAgeFilter] = useState<AgeFilter>(
    savedView?.ageFilter && savedView.ageFilter in AGE_ORDER ? savedView.ageFilter : "all",
  );
  const [speciesFilter, setSpeciesFilter] = useState<string>(savedView?.speciesFilter ?? "all");
  const [issuesOnly, setIssuesOnly] = useState(savedView?.issuesOnly === true);
  const [sortKey, setSortKey] = useState<SortKey>(
    savedView?.sortKey && VALID_SORTS.includes(savedView.sortKey) ? savedView.sortKey : "name-asc",
  );

  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [detailImgFailed, setDetailImgFailed] = useState(false);
  const [detailRetry, setDetailRetry] = useState(0);
  const detailRetryRef = useRef(0);
  const detailTimerRef = useRef<number | undefined>(undefined);
  const reloadTimerRef = useRef<number | undefined>(undefined);
  const [copied, setCopied] = useState(false);

  const [editorMode, setEditorMode] = useState<EditorMode>(null);
  const [loadingEditImage, setLoadingEditImage] = useState(false);
  const editImageToken = useRef(0);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [jsonText, setJsonText] = useState("");
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dims, setDims] = useState<ImageDims | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [autoFraming, setAutoFraming] = useState(false);
  const [pickingImage, setPickingImage] = useState(false);

  const [fillingJson, setFillingJson] = useState(false);
  const [jsonFillToken, setJsonFillToken] = useState(0);
  const [jsonFillNote, setJsonFillNote] = useState<string | null>(null);

  const setFormField = useCallback(
    <K extends keyof FormState>(key: K, value: FormState[K]) => {
      setForm((f) => ({ ...f, [key]: value }));
    },
    [],
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        VIEW_STORAGE_KEY,
        JSON.stringify({ search, genderFilter, ageFilter, speciesFilter, issuesOnly, sortKey }),
      );
    } catch { /* приватный режим */ }
  }, [search, genderFilter, ageFilter, speciesFilter, issuesOnly, sortKey]);

  useEffect(() => { probeServerPortraitPicker(); }, []);

  useEffect(() => () => {
    window.clearTimeout(detailTimerRef.current);
    window.clearTimeout(reloadTimerRef.current);
    window.clearTimeout(assignFlashTimer.current);
  }, []);

  useEffect(() => {
    const next = normalizePortraitNid(propCurrentNid);
    if (propCurrentRef.current === next) return;
    propCurrentRef.current = next;
    setCurrentPortrait(propCurrentNid);
  }, [propCurrentNid]);

  const currentNidNormalized = normalizePortraitNid(currentPortrait);

  const isCurrentPortrait = useCallback(
    (entry: PortraitEntry) =>
      !!selection &&
      !!currentNidNormalized &&
      normalizePortraitNid(entry.metadata.originalName) === currentNidNormalized,
    [selection, currentNidNormalized],
  );

  const resetDetailRetry = useCallback(() => {
    window.clearTimeout(detailTimerRef.current);
    detailRetryRef.current = 0;
    setDetailRetry(0);
  }, []);

  const libraryImageUrl = useCallback((name: string, version: number, retry = 0) => {
    const base = `${backendOrigin()}/portrait-manager/image?crop=1&name=${encodeURIComponent(name)}&v=${version}`;
    return retry > 0 ? `${base}&r=${retry}` : base;
  }, []);

  const versionFor = useCallback(
    (entry: PortraitEntry) =>
      imageVersions[entry.metadata.originalName] ?? entry.imageMtimeMs ?? 0,
    [imageVersions],
  );

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiCall<ListResponse>("portrait-manager/list", {
        retry: true, retryDelay: 1000, maxRetries: 6,
      });
      setPortraits(res.portraits ?? []);
      setImageVersions({});
      setFailedImages(new Set());
      resetDetailRetry();
      setDetailImgFailed(false);
    } catch (err) {
      setStatus({ kind: "error", title: "Failed to load portraits", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setLoading(false);
    }
  }, [resetDetailRetry]);

  useEffect(() => { loadList(); }, [loadList]);

  const scheduleReload = useCallback((delayMs = 400) => {
    window.clearTimeout(reloadTimerRef.current);
    reloadTimerRef.current = window.setTimeout(() => loadList(), delayMs);
  }, [loadList]);

  const handleFile = useCallback((file: File) => {
    if (!file.type.includes("png") && !file.name.toLowerCase().endsWith(".png")) {
      setStatus({
        kind: "error",
        title: "PNG required",
        text: "Upload a .png portrait — a 128×112 atlas, or any other size (it becomes a static portrait).",
      });
      return;
    }
    setLoadingEditImage(true);
    void (async () => {
      try {
        const prepared = await preparePortraitPng(file);
        setPreviewUrl(prepared.dataUrl);
        setImageBase64(prepared.base64);
        setDims({ w: prepared.width, h: prepared.height });
        setForm((f) => (f.originalName.trim() ? f : { ...f, originalName: file.name.replace(/\.png$/i, "") }));
        if (prepared.note) {
          setStatus({ kind: "success", title: "Image ready for upload", text: prepared.note });
        } else {
          setStatus(null);
        }
      } catch (err) {
        setPreviewUrl(null);
        setImageBase64(null);
        setDims(null);
        setStatus({
          kind: "error",
          title: "Could not read the PNG",
          text: `${err instanceof Error ? err.message : String(err)} Try re-exporting the image as a plain 8-bit RGBA PNG.`,
        });
      } finally {
        setLoadingEditImage(false);
      }
    })();
  }, []);

  const handlePickImage = useCallback(async () => {
    if (pickingImage) return;
    setPickingImage(true);
    try {
      const file = await pickPortraitPng();
      if (file) handleFile(file);
    } catch (err) {
      setStatus({
        kind: "error",
        title: "File dialog failed",
        text: `${err instanceof Error ? err.message : String(err)} You can also drag & drop a PNG onto the preview area.`,
      });
    } finally {
      setPickingImage(false);
    }
  }, [handleFile, pickingImage]);

  const handleChooseFolder = useCallback(async () => {
    const ok = await choosePortraitsFolder();
    setStatus(
      ok
        ? { kind: "success", title: "Portraits folder remembered", text: "The file picker will now always start in this folder." }
        : { kind: "error", title: "Folder picker unavailable", text: `Navigate manually to: ${PORTRAITS_DIR_HINT}` },
    );
  }, []);

  const handlePreviewError = useCallback(() => {
    setPreviewUrl(null);
    setImageBase64(null);
    setDims(null);
    setStatus({ kind: "error", title: "Preview failed to decode", text: "Falling back to the rendered face. Drop a PNG to replace it." });
  }, []);

  // ============================================================================
  // 🆕 AUTO-DETECT: всегда перезаписывает оба offsets и показывает источник.
  // ============================================================================
  const handleAutoFrame = useCallback(async () => {
    if (!imageBase64 || autoFraming) return;
    setAutoFraming(true);
    try {
      const res = await apiCall<AutoFrameResponse>("portrait-manager/auto-frame", {
        method: "POST",
        body: { imageBase64 },
      });
      const b = res.blinkingOffset;
      const s = res.smilingOffset;
      if (!b || !s) throw new Error("The server returned no offsets");
      setForm((f) => ({
        ...f,
        blinkX: String(b[0]), blinkY: String(b[1]),
        smileX: String(s[0]), smileY: String(s[1]),
      }));
      const notes = res.notes?.length ? " " + res.notes.join(" ") : "";
      setStatus({
        kind: "success",
        title: "Offsets detected from the atlas",
        text: `eyes (${b[0]}, ${b[1]}) · mouth (${s[0]}, ${s[1]}) — ` +
          `source: ${res.blinkSource ?? "?"} / ${res.mouthSource ?? "?"}.${notes}`,
      });
    } catch (err) {
      setStatus({ kind: "error", title: "Auto-detect failed", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setAutoFraming(false);
    }
  }, [imageBase64, autoFraming]);

  // ============================================================================
  // 🆕 FILL JSON: offsets сервера применяются, если детект удался.
  // Свои значения сохраняются ТОЛЬКО при fallback/static.
  // ============================================================================
  const handleFillJson = useCallback(async () => {
    if (!imageBase64 || fillingJson) return;
    const token = editImageToken.current;
    const isNewMode = editorMode === "new";
    setFillingJson(true);
    setStatus(null);
    try {
      const res = await apiCall<FillJsonResponse>("portrait-manager/fill-json", {
        method: "POST",
        body: {
          imageBase64,
          originalName: form.originalName.trim() || undefined,
        },
      });
      if (editImageToken.current !== token) return;
      if (!res.metadata) throw new Error("The model returned no metadata");

      const detected = res.offsetsSource === "auto-frame";
      const keepOffsets = !isNewMode && !detected &&
        [form.blinkX, form.blinkY, form.smileX, form.smileY].some((v) => Number(v) !== 0);

      const next: FormState = {
        ...metaToForm(res.metadata, form),
        originalName: form.originalName,
        ...(keepOffsets
          ? { blinkX: form.blinkX, blinkY: form.blinkY, smileX: form.smileX, smileY: form.smileY }
          : {}),
      };

      setForm(next);
      setJsonText(JSON.stringify(formToFullMeta(next), null, 2));

      const filled = res.filled?.length ? res.filled.join(", ") : "metadata";
      const size = res.width && res.height ? `${res.width}×${res.height}` : "image";
      const warn = res.warnings?.length ? " " + res.warnings.join(" ") : "";
      const offsetsInfo = detected
        ? ` Offsets applied from the server: eyes (${next.blinkX}, ${next.blinkY}) · mouth (${next.smileX}, ${next.smileY}).`
        : keepOffsets
        ? " Your existing offsets were kept (the server could not detect them)."
        : "";
      const note = `${res.atlas ? "Atlas" : "Static portrait"} ${size}. Filled: ${filled}.` +
        offsetsInfo + `${res.note ? " " + res.note : ""}${warn}`;

      setJsonFillNote(note);
      setJsonFillToken((t) => t + 1);
      setStatus({ kind: "success", title: "JSON filled from the image", text: note });
    } catch (err) {
      if (editImageToken.current === token) {
        setStatus({
          kind: "error",
          title: "Fill JSON failed",
          text: err instanceof Error ? err.message : String(err),
        });
      }
    } finally {
      setFillingJson(false);
    }
  }, [imageBase64, fillingJson, form, editorMode]);

  const resetEditorState = useCallback(() => {
    editImageToken.current++;
    setEditorMode(null);
    setForm(EMPTY_FORM);
    setImageBase64(null);
    setPreviewUrl(null);
    setDims(null);
    setJsonText("");
    setLoadingEditImage(false);
    setSubmitting(false);
    setFillingJson(false);
    setJsonFillNote(null);
  }, []);

  const closeDossier = useCallback(() => {
    setSelectedName(null);
    resetEditorState();
  }, [resetEditorState]);

  const cancelEdit = useCallback(() => {
    if (editorMode === "new") closeDossier();
    else resetEditorState();
  }, [editorMode, closeDossier, resetEditorState]);

  const openAddDialog = useCallback(() => {
    editImageToken.current++;
    setSelectedName(null);
    setEditorMode("new");
    setForm(EMPTY_FORM);
    setImageBase64(null);
    setPreviewUrl(null);
    setDims(null);
    setJsonText("");
    setLoadingEditImage(false);
    setFillingJson(false);
    setJsonFillNote(null);
    setStatus(null);
  }, []);

  const handleAssign = useCallback(async (name: string) => {
    if (!selection || assigningName) return;
    setAssigningName(name);
    setStatus(null);
    try {
      const res = await apiCall<AssignResponse>("portrait-manager/assign", {
        method: "POST",
        body: {
          directory: selection.directory,
          gameNid: selection.gameNid,
          unitNid: selection.unitNid,
          portraitName: name,
        },
      });
      const nid = res.portraitNid ?? name;
      const normalized = normalizePortraitNid(nid);
      setCurrentPortrait(nid);
      propCurrentRef.current = normalizePortraitNid(selection.currentPortraitNid);
      setJustAssignedNid(normalized);
      window.clearTimeout(assignFlashTimer.current);
      assignFlashTimer.current = window.setTimeout(() => setJustAssignedNid(null), ASSIGN_FLASH_MS);
      setStatus({
        kind: "success",
        title: `Portrait assigned to ${selection.unitName}`,
        text: `«${nid}» is now the current portrait. units.json, portraits.json and the game database are updated.`,
      });
      try {
        selection.onAssigned(nid);
      } catch (cbErr) {
        console.warn("[portrait-manager] onAssigned callback failed:", cbErr);
      }
    } catch (err) {
      setStatus({ kind: "error", title: "Replace failed", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setAssigningName(null);
    }
  }, [selection, assigningName]);

  const handleDelete = useCallback(async (name: string): Promise<boolean> => {
    if (!window.confirm(`Delete portrait "${name}"?
Removes the PNG, metadata and vector from the library.
Copies inside existing game projects are NOT touched.`)) {
      return false;
    }
    setDeleting(name);
    try {
      await apiCall("portrait-manager/delete", { method: "POST", body: { originalName: name } });
      setStatus({ kind: "success", title: `Portrait "${name}" deleted`, text: "Library updated instantly — no server restart. Project copies are kept." });
      scheduleReload();
      return true;
    } catch (err) {
      setStatus({ kind: "error", title: "Delete failed", text: err instanceof Error ? err.message : String(err) });
      return false;
    } finally {
      setDeleting(null);
    }
  }, [scheduleReload]);

  const resetFilters = useCallback(() => {
    setSearch("");
    setGenderFilter("all");
    setAgeFilter("all");
    setSpeciesFilter("all");
    setIssuesOnly(false);
    setSortKey("name-asc");
  }, []);

  const hasActiveFilters =
    search.trim() !== "" ||
    genderFilter !== "all" ||
    ageFilter !== "all" ||
    speciesFilter !== "all" ||
    issuesOnly ||
    sortKey !== "name-asc";

  const speciesOptions = useMemo(() => {
    const s = new Set<string>();
    for (const p of portraits) {
      if (p.metadata.species) s.add(p.metadata.species);
    }
    return [...s].sort((a, b) => a.localeCompare(b));
  }, [portraits]);

  const issuesCount = useMemo(() => portraits.filter(hasIssues).length, [portraits]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const arr = portraits.filter((p) => {
      const m = p.metadata;
      if (genderFilter !== "all" && m.gender !== genderFilter) return false;
      if (ageFilter !== "all" && m.age !== ageFilter) return false;
      if (speciesFilter === "human" && m.species) return false;
      if (speciesFilter !== "all" && speciesFilter !== "human" && m.species !== speciesFilter) return false;
      if (issuesOnly && !hasIssues(p)) return false;
      if (!q) return true;
      return [
        m.originalName, m.gender, m.age, m.species ?? "", m.vibe,
        m.hairColor, m.eyeColor, m.clothing, m.skinColor ?? "", m.distinctiveFeatures ?? "",
      ].join(" ").toLowerCase().includes(q);
    });

    const byName = (a: PortraitEntry, b: PortraitEntry) =>
      a.metadata.originalName.localeCompare(b.metadata.originalName);
    const dateVal = (p: PortraitEntry) => (p.addedAt ? Date.parse(p.addedAt) || 0 : 0);

    arr.sort((a, b) => {
      switch (sortKey) {
        case "name-desc": return byName(b, a);
        case "gender": return a.metadata.gender.localeCompare(b.metadata.gender) || byName(a, b);
        case "age": return (AGE_ORDER[a.metadata.age] ?? 99) - (AGE_ORDER[b.metadata.age] ?? 99) || byName(a, b);
        case "species": return (a.metadata.species ?? "").localeCompare(b.metadata.species ?? "") || byName(a, b);
        case "date-desc": return dateVal(b) - dateVal(a) || byName(a, b);
        case "date-asc": return dateVal(a) - dateVal(b) || byName(a, b);
        default: return byName(a, b);
      }
    });
    return arr;
  }, [portraits, search, genderFilter, ageFilter, speciesFilter, issuesOnly, sortKey]);

  const selected = useMemo(
    () => portraits.find((p) => p.metadata.originalName === selectedName) ?? null,
    [portraits, selectedName],
  );

  const navList = filtered.length > 0 ? filtered : portraits;
  const navIndex = selected
    ? navList.findIndex((p) => p.metadata.originalName === selected.metadata.originalName)
    : -1;

  useEffect(() => {
    setDetailImgFailed(false);
    setCopied(false);
    resetDetailRetry();
  }, [selectedName, resetDetailRetry]);

  const handleDetailImgError = useCallback(() => {
    if (detailRetryRef.current >= DETAIL_IMG_MAX_RETRIES) {
      setDetailImgFailed(true);
      return;
    }
    detailRetryRef.current += 1;
    const attempt = detailRetryRef.current;
    window.clearTimeout(detailTimerRef.current);
    detailTimerRef.current = window.setTimeout(() => setDetailRetry(attempt), 400 * attempt);
  }, []);

  const stepSelection = useCallback((delta: number) => {
    if (navList.length === 0) return;
    const cur = navList.findIndex((p) => p.metadata.originalName === selectedName);
    const next = cur < 0
      ? (delta > 0 ? 0 : navList.length - 1)
      : (cur + delta + navList.length) % navList.length;
    setSelectedName(navList[next].metadata.originalName);
  }, [navList, selectedName]);

  const isNew = editorMode === "new";
  const isEditing = editorMode !== null;

  useEffect(() => {
    if (!selectedName || isEditing) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); stepSelection(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); stepSelection(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedName, isEditing, stepSelection]);

  const applyJson = useCallback(() => {
    try {
      const obj = JSON.parse(jsonText) as Partial<import("./types").PortraitMeta>;
      setForm((f) => metaToForm(obj, f));
      setStatus(null);
    } catch (err) {
      setStatus({ kind: "error", title: "Invalid JSON", text: err instanceof Error ? err.message : String(err) });
    }
  }, [jsonText]);

  const beginEdit = useCallback(async (entry: PortraitEntry) => {
    const name = entry.metadata.originalName;
    const token = ++editImageToken.current;
    setEditorMode("edit");
    setForm(metaToForm(entry.metadata, EMPTY_FORM));
    setJsonText("");
    setImageBase64(null);
    setPreviewUrl(null);
    setDims(null);
    setJsonFillNote(null);
    setFillingJson(false);
    setStatus(null);
    setLoadingEditImage(true);
    try {
      const res = await fetch(
        `${backendOrigin()}/portrait-manager/image?name=${encodeURIComponent(name)}`,
        { headers: { Accept: "image/png" } },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = new Uint8Array(await res.arrayBuffer());
      if (!isPngBytes(buf)) {
        throw new Error("Response is not a PNG — is the /portrait-manager/image route registered on the server?");
      }
      const b64 = bytesToBase64(buf);
      if (editImageToken.current === token) {
        setImageBase64(b64);
        setPreviewUrl(`data:image/png;base64,${b64}`);
      }
    } catch (err) {
      if (editImageToken.current === token) {
        setStatus({
          kind: "error",
          title: "Could not load current image",
          text: `${err instanceof Error ? err.message : String(err)} You can still edit metadata, or drop a new PNG.`,
        });
      }
    } finally {
      if (editImageToken.current === token) setLoadingEditImage(false);
    }
  }, []);

  const handleEdit = useCallback(() => {
    if (!selected) return;
    void beginEdit(selected);
  }, [selected, beginEdit]);

  const handleEditCard = useCallback((name: string) => {
    const entry = portraits.find((p) => p.metadata.originalName === name);
    if (!entry) return;
    setSelectedName(name);
    void beginEdit(entry);
  }, [portraits, beginEdit]);

  const handleSubmit = useCallback(async () => {
    const isNewMode = editorMode === "new";
    const oldName = editorMode === "edit" ? selected?.metadata.originalName ?? null : null;
    if (editorMode === "edit" && !oldName) return;

    const typedName = form.originalName.trim().replace(/\.png$/i, "");
    const isRename = !isNewMode && !!oldName && typedName !== oldName;
    const name = isNewMode ? typedName : (isRename ? typedName : oldName!);

    const required: Array<[string, string]> = [
      ["originalName", name],
      ["hairColor", form.hairColor],
      ["eyeColor", form.eyeColor],
      ["vibe", form.vibe],
      ["clothing", form.clothing],
    ];
    const missing = required.filter(([, v]) => !v.trim()).map(([k]) => k);
    if (missing.length) {
      setStatus({ kind: "error", title: "Missing required fields", text: missing.join(", ") });
      return;
    }
    if (/[\/\\]|\.\.|\0/.test(name)) {
      setStatus({ kind: "error", title: "Invalid name", text: "Use letters, digits, _ and - only — no path separators." });
      return;
    }
    if (!imageBase64 && isNewMode) {
      setStatus({ kind: "error", title: "Image required", text: "Drop or choose a PNG first." });
      return;
    }
    const nums = [form.blinkX, form.blinkY, form.smileX, form.smileY].map(Number);
    if (nums.some((n) => !Number.isFinite(n))) {
      setStatus({ kind: "error", title: "Offsets must be numbers" });
      return;
    }
    if (isRename && portraits.some((p) => p.metadata.originalName === typedName)) {
      setStatus({ kind: "error", title: "Name already taken", text: `Portrait "${typedName}" already exists — pick another name.` });
      return;
    }
    if (isRename && !window.confirm(
      `Rename portrait "${oldName}" → "${typedName}"?
This moves the library PNG, its metadata and vector, and re-points every game project that uses it:
portraits.json, units.json and portrait references inside events.`,
    )) return;

    const metadata = { ...formToMeta(form), originalName: name };
    setSubmitting(true);
    try {
      if (isNewMode) {
        const res = await apiCall<AddResponse>("portrait-manager/add", {
          method: "POST",
          body: { metadata, imageBase64 },
        });
        const warn = res.warnings?.length ? " " + res.warnings.join(" ") : "";
        setStatus({
          kind: "success",
          title: `Portrait "${name}" added`,
          text: `Image ${res.width}×${res.height}, vector saved. Library updated instantly — no server restart.${warn}`,
        });
        closeDossier();
      } else {
        const res = await apiCall<AddResponse>("portrait-manager/update", {
          method: "POST",
          body: {
            originalName: oldName,
            metadata,
            ...(isRename ? { rename: true } : {}),
            ...(imageBase64 ? { imageBase64 } : {}),
          },
        });
        const warn = res.warnings?.length ? " " + res.warnings.join(" ") : "";
        const nextVersion = res.imageMtimeMs ?? Date.now();
        setPortraits((prev) =>
          prev.map((p) =>
            p.metadata.originalName === oldName
              ? {
                ...p,
                metadata: res.portrait ?? metadata,
                hasImage: p.hasImage || !!imageBase64,
                imageMtimeMs: res.imageMtimeMs ?? p.imageMtimeMs ?? null,
              }
              : p
          ),
        );
        setImageVersions((prev) => {
          const next = { ...prev };
          if (isRename) delete next[oldName!];
          next[name] = nextVersion;
          return next;
        });
        setFailedImages((prev) => {
          const next = new Set(prev);
          next.delete(oldName!);
          next.delete(name);
          return next;
        });
        if (isRename && normalizePortraitNid(currentPortrait) === normalizePortraitNid(oldName)) {
          setCurrentPortrait(name);
          if (selection) {
            try {
              await apiCall<AssignResponse>("portrait-manager/assign", {
                method: "POST",
                body: {
                  directory: selection.directory,
                  gameNid: selection.gameNid,
                  unitNid: selection.unitNid,
                  portraitName: name,
                },
              });
              propCurrentRef.current = normalizePortraitNid(name);
              try { selection.onAssigned(name); } catch (cbErr) {
                console.warn("[portrait-manager] onAssigned after rename failed:", cbErr);
              }
            } catch (assignErr) {
              console.warn("[portrait-manager] re-assign after rename failed:", assignErr);
            }
          }
        }
        setDetailImgFailed(false);
        resetDetailRetry();
        setStatus({
          kind: "success",
          title: isRename ? `Renamed to "${name}"` : `Portrait "${name}" updated`,
          text: isRename
            ? `Library and every game project now use "${name}". Restart the game/editor if it is running.${warn}`
            : `Library and game projects updated — no server restart, no re-assign needed. Open game pages pick up the new face automatically; restart the game/editor if it is running.${warn}`,
        });
        closeDossier();
      }
      scheduleReload();
    } catch (err) {
      setStatus({
        kind: "error",
        title: isNewMode ? "Add failed" : isRename ? "Rename failed" : "Update failed",
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSubmitting(false);
    }
  }, [editorMode, selected, form, imageBase64, portraits, currentPortrait, selection, closeDossier, resetDetailRetry, scheduleReload]);

  const copySelectedJson = useCallback(async () => {
    if (!selected) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(selected.metadata, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setStatus({ kind: "error", title: "Clipboard unavailable", text: "Open the JSON block below and copy it manually." });
    }
  }, [selected]);

  const useAsTemplate = useCallback(() => {
    if (!selected) return;
    const m = selected.metadata;
    editImageToken.current++;
    setSelectedName(null);
    setEditorMode("new");
    setForm(metaToForm({ ...m, originalName: `${m.originalName}_copy` }, EMPTY_FORM));
    setImageBase64(null);
    setPreviewUrl(null);
    setDims(null);
    setJsonText("");
    setLoadingEditImage(false);
    setFillingJson(false);
    setJsonFillNote(null);
    setStatus({
      kind: "success",
      title: "Template loaded",
      text: "Drop the PNG for this variant, tweak the fields, then Add to library.",
    });
  }, [selected]);

  const deleteSelected = useCallback(async () => {
    if (!selected) return;
    const ok = await handleDelete(selected.metadata.originalName);
    if (ok) closeDossier();
  }, [selected, handleDelete, closeDossier]);

  const dossierMeta = isNew ? formToMeta(form) : selected?.metadata ?? null;
  const detailImgSrc = selected
    ? libraryImageUrl(selected.metadata.originalName, versionFor(selected), detailRetry)
    : "";
  const detailImgOk = !!selected && selected.hasImage && !detailImgFailed;
  const selectedIsCurrent = !!selected && isCurrentPortrait(selected);
  const selectedJustAssigned = !!selected &&
    !!justAssignedNid &&
    normalizePortraitNid(selected.metadata.originalName) === justAssignedNid;

  const editorApi: DossierEditorApi = {
    form,
    set: setFormField,
    jsonText,
    setJsonText,
    applyJson,
    previewUrl,
    dims,
    setDims,
    loadingImage: loadingEditImage,
    picking: pickingImage,
    hasImageBase64: !!imageBase64,
    autoFraming,
    autoFrame: handleAutoFrame,
    fillJson: handleFillJson,
    fillingJson,
    jsonFillToken,
    jsonFillNote,
    submit: handleSubmit,
    submitting,
    cancel: cancelEdit,
    pickImage: handlePickImage,
    onFile: handleFile,
    onPreviewError: handlePreviewError,
  };

  return (
    <div className={embedded ? "px-5 py-5 sm:px-6" : "container mx-auto px-4 py-10 sm:px-6"}>
      <BlurFade>
        {!embedded && !selection && (
          <Button variant="ghost" className="mb-2 flex items-center gap-1 pl-0" onClick={() => navigate(-1)}>
            <ChevronLeft className="h-4 w-4" /> Back
          </Button>
        )}
        <div className={`flex flex-wrap items-center justify-between gap-3 ${embedded ? "pr-10" : ""}`}>
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight">
              {selection ? <>Replace portrait — {selection.unitName}</> : "Portrait Manager"}
            </h1>
            <p className="mt-1 text-muted-foreground">
              {selection
                ? "Same library, filters and sorting. Pick a face, inspect it, then use it."
                : "Click any portrait to inspect its dossier — the dossier itself is the edit form. Hover a card and hit the pencil to edit directly."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleChooseFolder} title="Remember the portraits folder for the file picker">
              <FolderOpen className="h-4 w-4" /> Portraits folder
            </Button>
            <Button variant="outline" onClick={loadList} disabled={loading}>
              <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Refresh
            </Button>
            <Button onClick={openAddDialog}>
              <Plus className="h-4 w-4" /> Add portrait
            </Button>
            {selection && (
              <Button variant="outline" onClick={() => selection.onCancel?.()}>
                <X className="h-4 w-4" /> Cancel
              </Button>
            )}
          </div>
        </div>
      </BlurFade>

      {selection && (
        <div className="mt-4 rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">
          <div className="font-medium">
            Replacing portrait for <span className="text-primary">{selection.unitName}</span>
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Current:{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-[11px]">
              {currentPortrait ?? "unknown"}
            </code>
            {" — "}click a card to open its dossier and press «Use this portrait», or hit the ✓ button on a card for a quick replace.
          </div>
        </div>
      )}

      {status && (
        <Alert variant={status.kind === "error" ? "destructive" : "default"} className="mt-4">
          <AlertTitle>{status.title}</AlertTitle>
          {status.text && <AlertDescription>{status.text}</AlertDescription>}
        </Alert>
      )}

      <BlurFade delay={BLUR_FADE_DELAY}>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search name, species, vibe…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className={SELECT_CLS} value={genderFilter} onChange={(e) => setGenderFilter(e.target.value as GenderFilter)} title="Filter by gender">
            <option value="all">All genders</option>
            <option value="male">male</option>
            <option value="female">female</option>
          </select>
          <select className={SELECT_CLS} value={ageFilter} onChange={(e) => setAgeFilter(e.target.value as AgeFilter)} title="Filter by age">
            <option value="all">All ages</option>
            <option value="child">child</option>
            <option value="young adult">young adult</option>
            <option value="mature adult">mature adult</option>
            <option value="elderly">elderly</option>
          </select>
          <select className={SELECT_CLS} value={speciesFilter} onChange={(e) => setSpeciesFilter(e.target.value)} title="Filter by species">
            <option value="all">All species</option>
            <option value="human">human (no species)</option>
            {speciesOptions.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select className={SELECT_CLS} value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} title="Sort order">
            <option value="name-asc">Name A–Z</option>
            <option value="name-desc">Name Z–A</option>
            <option value="gender">Gender</option>
            <option value="age">Age</option>
            <option value="species">Species (human first)</option>
            <option value="date-desc">Newest first</option>
            <option value="date-asc">Oldest first</option>
          </select>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={issuesOnly} onCheckedChange={setIssuesOnly} />
            Issues only
          </label>
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <X className="h-4 w-4" /> Reset
            </Button>
          )}
        </div>
        <div className="mt-2 text-sm text-muted-foreground">
          {filtered.length} / {portraits.length} portraits
          {issuesCount > 0 && <span className="text-destructive"> · {issuesCount} with issues</span>}
        </div>

        {loading && portraits.length === 0 ? (
          <div className="flex items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="mr-2 h-6 w-6 animate-spin" /> Loading portraits…
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground">
            {portraits.length === 0 ? "No portraits in the library yet." : "Nothing matches the current filters."}
            {portraits.length > 0 && (
              <div className="mt-3">
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  <X className="h-4 w-4" /> Reset filters
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {filtered.map((p) => {
              const isCurrent = isCurrentPortrait(p);
              const normalized = normalizePortraitNid(p.metadata.originalName);
              return (
                <PortraitCard
                  key={p.metadata.originalName}
                  entry={p}
                  imgSrc={libraryImageUrl(p.metadata.originalName, versionFor(p))}
                  imgFailed={failedImages.has(p.metadata.originalName)}
                  onImgError={() => setFailedImages((s) => new Set(s).add(p.metadata.originalName))}
                  onInspect={() => setSelectedName(p.metadata.originalName)}
                  onEdit={() => handleEditCard(p.metadata.originalName)}
                  onDelete={() => handleDelete(p.metadata.originalName)}
                  deleting={deleting === p.metadata.originalName}
                  isCurrent={isCurrent}
                  justAssigned={isCurrent && !!justAssignedNid && normalized === justAssignedNid}
                  selection={selection ? {
                    unitName: selection.unitName,
                    busy: !!assigningName,
                    assigning: assigningName === p.metadata.originalName,
                    onAssign: () => handleAssign(p.metadata.originalName),
                  } : undefined}
                />
              );
            })}
          </div>
        )}
      </BlurFade>

      <PortraitDossier
        open={!!selected || isNew}
        onClose={closeDossier}
        entry={selected}
        meta={dossierMeta}
        mode={editorMode}
        editor={editorApi}
        detailImgSrc={detailImgSrc}
        detailImgOk={detailImgOk}
        onDetailImgError={handleDetailImgError}
        error={status?.kind === "error" ? status : null}
        nav={{ index: navIndex, total: navList.length, step: stepSelection }}
        copied={copied}
        deleting={deleting === selected?.metadata.originalName}
        onEdit={handleEdit}
        onCopyJson={copySelectedJson}
        onUseAsTemplate={useAsTemplate}
        onDelete={deleteSelected}
        onChooseFolder={handleChooseFolder}
        selection={selection ? {
          unitName: selection.unitName,
          isCurrent: selectedIsCurrent,
          assigning: assigningName === selected?.metadata.originalName,
          busy: !!assigningName,
          justAssigned: selectedJustAssigned,
          onAssign: handleAssign,
        } : undefined}
      />
    </div>
  );
}

export default PortraitManager;