import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import apiCall from "@/lib/api-call";
import { BlurFade } from "@/components/magicui/blur-fade";
import { BLUR_FADE_DELAY } from "@/components/ui/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Files,
  ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";

interface PortraitMeta {
  originalName: string;
  gender: "male" | "female";
  age: "child" | "young adult" | "mature adult" | "elderly";
  hairColor: string;
  eyeColor: string;
  vibe: string;
  clothing: string;
  blinkingOffset: [number, number];
  smilingOffset: [number, number];
  species?: string;
  skinColor?: string;
  distinctiveFeatures?: string;
  headgear?: string;
  facialHair?: string;
  accessories?: string;
}

interface PortraitEntry {
  metadata: PortraitMeta;
  hasImage: boolean;
  hasVector: boolean;
  inTsSource: boolean;
  inCheckpoint: boolean;
}

interface ListResponse {
  success: boolean;
  portraits: PortraitEntry[];
  error?: string;
}

interface AddResponse {
  success: boolean;
  vectorId?: string;
  width?: number;
  height?: number;
  warnings?: string[];
  error?: string;
}

interface AutoFrameResponse {
  success: boolean;
  blinkingOffset?: [number, number];
  smilingOffset?: [number, number];
  error?: string;
}

interface FormState {
  originalName: string;
  gender: "male" | "female";
  age: PortraitMeta["age"];
  species: string;
  skinColor: string;
  hairColor: string;
  eyeColor: string;
  vibe: string;
  clothing: string;
  distinctiveFeatures: string;
  headgear: string;
  facialHair: string;
  accessories: string;
  blinkX: string;
  blinkY: string;
  smileX: string;
  smileY: string;
}

interface SavedView {
  search?: string;
  genderFilter?: GenderFilter;
  ageFilter?: AgeFilter;
  speciesFilter?: string;
  issuesOnly?: boolean;
  sortKey?: SortKey;
}

type TextKey =
  | "originalName" | "species" | "skinColor" | "hairColor" | "eyeColor"
  | "vibe" | "clothing" | "distinctiveFeatures" | "headgear" | "facialHair"
  | "accessories" | "blinkX" | "blinkY" | "smileX" | "smileY";

type GenderFilter = "all" | "male" | "female";
type AgeFilter = "all" | PortraitMeta["age"];
type SortKey = "name-asc" | "name-desc" | "gender" | "age" | "species";

const AGE_ORDER: Record<PortraitMeta["age"], number> = {
  "child": 0,
  "young adult": 1,
  "mature adult": 2,
  "elderly": 3,
};

const VIEW_STORAGE_KEY = "portrait-manager-view-v1";

// Нативный select: фон ОБЯЗАТЕЛЬНО непрозрачный, а <option> красим переменными
// темы — иначе Windows рисует попап белым, а текст наследуется светлый.
const SELECT_CLS =
  "h-9 rounded-md border border-input bg-background px-3 text-sm [&>option]:bg-popover [&>option]:text-popover-foreground";

// Скроллбары в палитре приложения, а не системные.
const SCROLL_CLS =
  "[scrollbar-width:thin] [scrollbar-color:var(--color-border)_transparent] " +
  "[&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar]:h-2 " +
  "[&::-webkit-scrollbar-track]:bg-transparent " +
  "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border " +
  "[&::-webkit-scrollbar-thumb:hover]:bg-primary/60";

const EMPTY_FORM: FormState = {
  originalName: "",
  gender: "male",
  age: "young adult",
  species: "",
  skinColor: "",
  hairColor: "",
  eyeColor: "",
  vibe: "",
  clothing: "",
  distinctiveFeatures: "",
  headgear: "",
  facialHair: "",
  accessories: "",
  blinkX: "24",
  blinkY: "24",
  smileX: "16",
  smileY: "40",
};

function hasIssues(p: PortraitEntry): boolean {
  return !p.hasImage || !p.hasVector || !p.inTsSource;
}

function metaToForm(m: Partial<PortraitMeta>, base: FormState): FormState {
  const str = (v: unknown, fallback: string) => (typeof v === "string" ? v : fallback);
  return {
    ...base,
    originalName: str(m.originalName, base.originalName).replace(/\.png$/i, ""),
    gender: m.gender === "female" ? "female" : m.gender === "male" ? "male" : base.gender,
    age:
      m.age === "child" || m.age === "young adult" || m.age === "mature adult" || m.age === "elderly"
        ? m.age
        : base.age,
    species: str(m.species, base.species),
    skinColor: str(m.skinColor, base.skinColor),
    hairColor: str(m.hairColor, base.hairColor),
    eyeColor: str(m.eyeColor, base.eyeColor),
    vibe: str(m.vibe, base.vibe),
    clothing: str(m.clothing, base.clothing),
    distinctiveFeatures: str(m.distinctiveFeatures, base.distinctiveFeatures),
    headgear: str(m.headgear, base.headgear),
    facialHair: str(m.facialHair, base.facialHair),
    accessories: str(m.accessories, base.accessories),
    blinkX: Array.isArray(m.blinkingOffset) ? String(m.blinkingOffset[0]) : base.blinkX,
    blinkY: Array.isArray(m.blinkingOffset) ? String(m.blinkingOffset[1]) : base.blinkY,
    smileX: Array.isArray(m.smilingOffset) ? String(m.smilingOffset[0]) : base.smileX,
    smileY: Array.isArray(m.smilingOffset) ? String(m.smilingOffset[1]) : base.smileY,
  };
}

function describeAppearance(m: PortraitMeta): string {
  const parts: string[] = [];
  const article = /^[aeiou]/i.test(m.age) ? "An" : "A";
  parts.push(`${article} ${m.age} ${m.species || "human"} ${m.gender}.`);

  const look: string[] = [];
  if (m.skinColor) look.push(`${m.skinColor} skin`);
  if (m.hairColor) look.push(m.hairColor.toLowerCase() === "bald" ? "a bald head" : `${m.hairColor} hair`);
  if (m.eyeColor) look.push(`${m.eyeColor} eyes`);
  if (look.length) parts.push(`Features ${look.join(", ")}.`);

  if (m.vibe) parts.push(`Reads as ${m.vibe}.`);
  if (m.clothing) parts.push(`Wears ${m.clothing}.`);

  const extra = [
    m.headgear ? `headgear: ${m.headgear}` : "",
    m.facialHair ? `facial hair: ${m.facialHair}` : "",
    m.accessories ? `accessories: ${m.accessories}` : "",
  ].filter((s) => s.length > 0);
  if (extra.length) parts.push(`${extra.join("; ")}.`);

  if (m.distinctiveFeatures) parts.push(`Distinctive traits: ${m.distinctiveFeatures}.`);
  return parts.join(" ");
}

function Field({ id, label, value, onChange, placeholder, required }: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Input id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function StatusChip({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
        ok
          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
          : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-500" : "bg-rose-500"}`} />
      {label}
    </span>
  );
}

function DetailRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex gap-3 border-b border-border/40 py-1.5 last:border-0">
      <span className="w-32 shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 break-words text-sm">{value}</span>
    </div>
  );
}

/**
 * Схема атласа 128×112: main-фрейм 96×80 слева, справа strip с blink (96,48)
 * и mouth (96,80) патчами 32×16. Цветные рамки внутри main — куда эти патчи
 * приклеиваются (blinkingOffset / smilingOffset), как в auto-frame-portrait.ts.
 */
function AtlasMap({ meta, imgSrc, imgOk }: { meta: PortraitMeta; imgSrc: string; imgOk: boolean }) {
  const S = 1.5;
  const [bx, by] = meta.blinkingOffset;
  const [sx, sy] = meta.smilingOffset;
  const box = (x: number, y: number, w: number, h: number) => ({
    left: x * S,
    top: y * S,
    width: w * S,
    height: h * S,
  });

  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-muted-foreground">Atlas layout · 128×112</div>
      <div
        className="relative overflow-hidden rounded-md border border-border/60 bg-muted/30"
        style={{ width: 128 * S, height: 112 * S }}
      >
        <div className="absolute overflow-hidden border border-primary/40 bg-background/60" style={box(0, 0, 96, 80)}>
          {imgOk && (
            <img src={imgSrc} alt="" className="h-full w-full object-contain [image-rendering:pixelated]" />
          )}
        </div>
        <div
          className="absolute border border-sky-400/90 bg-sky-400/20"
          style={box(bx, by, 32, 16)}
          title={`blink destination (${bx}, ${by})`}
        />
        <div
          className="absolute border border-amber-400/90 bg-amber-400/20"
          style={box(sx, sy, 32, 16)}
          title={`smile destination (${sx}, ${sy})`}
        />
        <div className="absolute border border-dashed border-sky-400/60" style={box(96, 48, 32, 16)} />
        <div className="absolute border border-dashed border-amber-400/60" style={box(96, 80, 32, 16)} />
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-[1px] bg-sky-400" /> blink → ({bx}, {by})
        </span>
        <span className="flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-[1px] bg-amber-400" /> smile → ({sx}, {sy})
        </span>
        <span>dashed = source patches in the atlas strip</span>
      </div>
    </div>
  );
}

export default function PortraitManagerPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [portraits, setPortraits] = useState<PortraitEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [listVersion, setListVersion] = useState(Date.now());
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<{ kind: "success" | "error"; title: string; text?: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  // Сохранённый вид (фильтры/сортировка переживают перезаход на страницу)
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
    savedView?.sortKey === "name-desc" || savedView?.sortKey === "gender" || savedView?.sortKey === "age" || savedView?.sortKey === "species"
      ? savedView.sortKey
      : "name-asc",
  );

  // Досье портрета
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [detailImgFailed, setDetailImgFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  // Диалог добавления
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [jsonText, setJsonText] = useState("");
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [autoFraming, setAutoFraming] = useState(false);

  const setField = (k: TextKey) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    try {
      localStorage.setItem(
        VIEW_STORAGE_KEY,
        JSON.stringify({ search, genderFilter, ageFilter, speciesFilter, issuesOnly, sortKey }),
      );
    } catch {
      /* приватный режим — просто не сохраняем вид */
    }
  }, [search, genderFilter, ageFilter, speciesFilter, issuesOnly, sortKey]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiCall<ListResponse>("portrait-manager/list", {
        retry: true,
        retryDelay: 1000,
        maxRetries: 6,
      });
      setPortraits(res.portraits ?? []);
      setListVersion(Date.now());
      setFailedImages(new Set());
    } catch (err) {
      setStatus({ kind: "error", title: "Failed to load portraits", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  // После add/delete сервер перезапускается (--watch пишет TS-источник через ~1с).
  const scheduleReload = useCallback(() => {
    setTimeout(() => loadList(), 2500);
  }, [loadList]);

  const handleFile = useCallback((file: File) => {
    if (!file.type.includes("png") && !file.name.toLowerCase().endsWith(".png")) {
      setStatus({ kind: "error", title: "PNG required", text: "Upload a .png portrait (128×112 atlas or 96×80 frame)." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setPreviewUrl(dataUrl);
      setImageBase64(dataUrl.split(",")[1] ?? "");
      setDims(null);
      setForm((f) => (f.originalName.trim() ? f : { ...f, originalName: file.name.replace(/\.png$/i, "") }));
    };
    reader.readAsDataURL(file);
  }, []);

  const applyJson = useCallback(() => {
    try {
      const obj = JSON.parse(jsonText) as Partial<PortraitMeta>;
      setForm((f) => metaToForm(obj, f));
      setStatus(null);
    } catch (err) {
      setStatus({ kind: "error", title: "Invalid JSON", text: err instanceof Error ? err.message : String(err) });
    }
  }, [jsonText]);

  const handleAutoFrame = useCallback(async () => {
    if (!imageBase64) return;
    setAutoFraming(true);
    try {
      const res = await apiCall<AutoFrameResponse>("portrait-manager/auto-frame", {
        method: "POST",
        body: { imageBase64 },
      });
      const b = res.blinkingOffset;
      const s = res.smilingOffset;
      if (b && s) {
        setForm((f) => ({ ...f, blinkX: String(b[0]), blinkY: String(b[1]), smileX: String(s[0]), smileY: String(s[1]) }));
        setStatus({ kind: "success", title: "Offsets detected from the atlas" });
      }
    } catch (err) {
      setStatus({ kind: "error", title: "Auto-detect failed", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setAutoFraming(false);
    }
  }, [imageBase64]);

  const handleSubmit = useCallback(async () => {
    const required: Array<[string, string]> = [
      ["originalName", form.originalName],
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
    if (!imageBase64) {
      setStatus({ kind: "error", title: "Image required", text: "Drop or choose a PNG first." });
      return;
    }
    const nums = [form.blinkX, form.blinkY, form.smileX, form.smileY].map(Number);
    if (nums.some((n) => !Number.isFinite(n))) {
      setStatus({ kind: "error", title: "Offsets must be numbers" });
      return;
    }

    const metadata: PortraitMeta = {
      originalName: form.originalName.trim(),
      gender: form.gender,
      age: form.age,
      hairColor: form.hairColor.trim(),
      eyeColor: form.eyeColor.trim(),
      vibe: form.vibe.trim(),
      clothing: form.clothing.trim(),
      blinkingOffset: [nums[0], nums[1]],
      smilingOffset: [nums[2], nums[3]],
    };
    if (form.species.trim()) metadata.species = form.species.trim();
    if (form.skinColor.trim()) metadata.skinColor = form.skinColor.trim();
    if (form.distinctiveFeatures.trim()) metadata.distinctiveFeatures = form.distinctiveFeatures.trim();
    if (form.headgear.trim()) metadata.headgear = form.headgear.trim();
    if (form.facialHair.trim()) metadata.facialHair = form.facialHair.trim();
    if (form.accessories.trim()) metadata.accessories = form.accessories.trim();

    setSubmitting(true);
    try {
      const res = await apiCall<AddResponse>("portrait-manager/add", {
        method: "POST",
        body: { metadata, imageBase64 },
      });
      const warn = res.warnings?.length ? " " + res.warnings.join(" ") : "";
      setStatus({
        kind: "success",
        title: `Portrait "${metadata.originalName}" added`,
        text: `Image ${res.width}×${res.height}, vector saved. Server reloads in ~1s; the list refreshes automatically.${warn}`,
      });
      setDialogOpen(false);
      setForm(EMPTY_FORM);
      setImageBase64(null);
      setPreviewUrl(null);
      setDims(null);
      setJsonText("");
      scheduleReload();
    } catch (err) {
      setStatus({ kind: "error", title: "Add failed", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setSubmitting(false);
    }
  }, [form, imageBase64, scheduleReload]);

  const handleDelete = useCallback(async (name: string): Promise<boolean> => {
    if (!window.confirm(`Delete portrait "${name}"?\n\nRemoves the PNG, metadata and vector from the library.\nCopies inside existing game projects are NOT touched.`)) {
      return false;
    }
    setDeleting(name);
    try {
      await apiCall("portrait-manager/delete", { method: "POST", body: { originalName: name } });
      setStatus({ kind: "success", title: `Portrait "${name}" deleted`, text: "Server reloads in ~1s; the list refreshes automatically." });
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
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    const byName = (a: PortraitEntry, b: PortraitEntry) =>
      a.metadata.originalName.localeCompare(b.metadata.originalName);
    arr.sort((a, b) => {
      switch (sortKey) {
        case "name-desc":
          return byName(b, a);
        case "gender":
          return a.metadata.gender.localeCompare(b.metadata.gender) || byName(a, b);
        case "age":
          return (AGE_ORDER[a.metadata.age] ?? 99) - (AGE_ORDER[b.metadata.age] ?? 99) || byName(a, b);
        case "species":
          return (a.metadata.species ?? "").localeCompare(b.metadata.species ?? "") || byName(a, b);
        default:
          return byName(a, b);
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
  }, [selectedName]);

  const stepSelection = useCallback((delta: number) => {
    if (navList.length === 0) return;
    const cur = navList.findIndex((p) => p.metadata.originalName === selectedName);
    const next = cur < 0
      ? (delta > 0 ? 0 : navList.length - 1)
      : (cur + delta + navList.length) % navList.length;
    setSelectedName(navList[next].metadata.originalName);
  }, [navList, selectedName]);

  useEffect(() => {
    if (!selectedName || dialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        stepSelection(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepSelection(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedName, dialogOpen, stepSelection]);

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
    setForm(metaToForm({ ...m, originalName: `${m.originalName}_copy` }, EMPTY_FORM));
    setImageBase64(null);
    setPreviewUrl(null);
    setDims(null);
    setJsonText("");
    setSelectedName(null);
    setDialogOpen(true);
    setStatus({
      kind: "success",
      title: "Template loaded",
      text: "Drop the PNG for this variant, tweak the fields, then Add to library.",
    });
  }, [selected]);

  const deleteSelected = useCallback(async () => {
    if (!selected) return;
    const ok = await handleDelete(selected.metadata.originalName);
    if (ok) setSelectedName(null);
  }, [selected, handleDelete]);

  const detailImgSrc = selected
    ? `/portraits/${encodeURIComponent(selected.metadata.originalName)}.png?v=${listVersion}`
    : "";
  const detailImgOk = !!selected && selected.hasImage && !detailImgFailed;

  return (
    <div className="container mx-auto px-4 py-10 sm:px-6">
      <BlurFade>
        <Button variant="ghost" className="mb-2 flex items-center gap-1 pl-0" onClick={() => navigate(-1)}>
          <ChevronLeft className="h-4 w-4" /> Back
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight">Portrait Manager</h1>
            <p className="mt-1 text-muted-foreground">
              Click any portrait to inspect its dossier. New entries are picked up by scoring, vector search and LLM choice.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={loadList} disabled={loading}>
              <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Refresh
            </Button>
            <Button onClick={() => { setDialogOpen(true); setStatus(null); }}>
              <Plus className="h-4 w-4" /> Add portrait
            </Button>
          </div>
        </div>
      </BlurFade>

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
              const m = p.metadata;
              const imgSrc = `/portraits/${encodeURIComponent(m.originalName)}.png?v=${listVersion}`;
              return (
                <Card
                  key={m.originalName}
                  className="group relative overflow-hidden transition-colors hover:border-primary/60"
                >
                  <CardContent className="p-2">
                    <button
                      type="button"
                      onClick={() => setSelectedName(m.originalName)}
                      className="block w-full rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      title={`Inspect ${m.originalName}`}
                    >
                      <div className="relative flex h-24 items-end justify-center overflow-hidden rounded bg-muted/40">
                        {p.hasImage && !failedImages.has(m.originalName) ? (
                          <img
                            src={imgSrc}
                            alt={m.originalName}
                            className="max-h-24 object-contain [image-rendering:pixelated] transition-transform duration-200 group-hover:scale-105"
                            loading="lazy"
                            onError={() => setFailedImages((s) => new Set(s).add(m.originalName))}
                          />
                        ) : (
                          <ImageIcon className="h-8 w-8 self-center text-muted-foreground/50" />
                        )}
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/50 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                          <Eye className="h-5 w-5 text-primary" />
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs font-medium" title={m.originalName}>{m.originalName}</div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                        <span className="rounded bg-muted px-1">{m.gender}</span>
                        <span className="rounded bg-muted px-1">{m.age}</span>
                        {m.species && (
                          <span className="rounded bg-amber-500/20 px-1 text-amber-700 dark:text-amber-400">{m.species}</span>
                        )}
                      </div>
                      {hasIssues(p) && (
                        <div className="mt-1 text-[10px] text-destructive">
                          {!p.hasImage && "no image "}
                          {!p.hasVector && "no vector "}
                          {!p.inTsSource && "not in TS source"}
                        </div>
                      )}
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1 z-10 h-7 w-7 text-muted-foreground hover:text-destructive"
                      disabled={deleting === m.originalName}
                      onClick={() => handleDelete(m.originalName)}
                      title="Delete portrait"
                    >
                      {deleting === m.originalName ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </BlurFade>

      {/* ── Досье портрета ─────────────────────────────────────────────── */}
      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelectedName(null); }}>
        <DialogContent className={`max-h-[92vh] overflow-y-auto sm:max-w-4xl ${SCROLL_CLS}`}>
          {selected && (
            <>
              <DialogHeader className="pr-8">
                <DialogTitle className="break-words text-xl">{selected.metadata.originalName}</DialogTitle>
                <DialogDescription>
                  Library metadata used by portrait scoring, vector search and the LLM picker.
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-5 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
                <div className="space-y-4">
                  <div className="flex min-h-[240px] items-center justify-center rounded-lg border border-border/60 bg-[radial-gradient(circle_at_50%_35%,var(--color-primary)/12%,transparent_70%)] p-3">
                    {detailImgOk ? (
                      <img
                        src={detailImgSrc}
                        alt={selected.metadata.originalName}
                        className="h-[240px] w-auto max-w-full object-contain [image-rendering:pixelated]"
                        onError={() => setDetailImgFailed(true)}
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-muted-foreground">
                        <ImageIcon className="h-10 w-10 opacity-50" />
                        <span className="text-xs">No PNG in library</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <StatusChip ok={selected.hasImage} label="image" />
                    <StatusChip ok={selected.hasVector} label="vector" />
                    <StatusChip ok={selected.inTsSource} label="TS source" />
                    <StatusChip ok={selected.inCheckpoint} label="checkpoint" />
                  </div>

                  <AtlasMap meta={selected.metadata} imgSrc={detailImgSrc} imgOk={detailImgOk} />
                </div>

                <div className="min-w-0 space-y-4">
                  <div className="rounded-md border-l-2 border-primary bg-muted/30 p-3 text-sm leading-relaxed">
                    {describeAppearance(selected.metadata)}
                  </div>

                  <div>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Identity</div>
                    <DetailRow label="gender" value={selected.metadata.gender} />
                    <DetailRow label="age" value={selected.metadata.age} />
                    <DetailRow label="species" value={selected.metadata.species || "human (default)"} />
                    <DetailRow label="skinColor" value={selected.metadata.skinColor} />
                  </div>

                  <div>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Features</div>
                    <DetailRow label="hairColor" value={selected.metadata.hairColor} />
                    <DetailRow label="eyeColor" value={selected.metadata.eyeColor} />
                    <DetailRow label="headgear" value={selected.metadata.headgear} />
                    <DetailRow label="facialHair" value={selected.metadata.facialHair} />
                    <DetailRow label="accessories" value={selected.metadata.accessories} />
                    <DetailRow label="distinctiveFeatures" value={selected.metadata.distinctiveFeatures} />
                  </div>

                  <div>
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Presentation</div>
                    <DetailRow label="vibe" value={selected.metadata.vibe} />
                    <DetailRow label="clothing" value={selected.metadata.clothing} />
                    <DetailRow
                      label="offsets"
                      value={`blink (${selected.metadata.blinkingOffset.join(", ")}) · smile (${selected.metadata.smilingOffset.join(", ")})`}
                    />
                  </div>

                  <details className="rounded-md border border-border/50 bg-muted/20 p-2">
                    <summary className="cursor-pointer text-xs text-muted-foreground">
                      Metadata JSON — paste straight into “Add portrait”
                    </summary>
                    <pre className={`mt-2 max-h-56 overflow-auto text-[11px] leading-relaxed ${SCROLL_CLS}`}>
                      {JSON.stringify(selected.metadata, null, 2)}
                    </pre>
                  </details>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3">
                <div className="flex items-center gap-1">
                  <Button variant="outline" size="icon" onClick={() => stepSelection(-1)} disabled={navList.length < 2} title="Previous (←)">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="px-2 text-xs tabular-nums text-muted-foreground">
                    {navIndex >= 0 ? navIndex + 1 : "–"} / {navList.length}
                  </span>
                  <Button variant="outline" size="icon" onClick={() => stepSelection(1)} disabled={navList.length < 2} title="Next (→)">
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" onClick={copySelectedJson}>
                    {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Copied" : "Copy JSON"}
                  </Button>
                  <Button variant="outline" onClick={useAsTemplate}>
                    <Files className="h-4 w-4" /> Use as template
                  </Button>
                  <Button variant="destructive" onClick={deleteSelected} disabled={deleting === selected.metadata.originalName}>
                    {deleting === selected.metadata.originalName
                      ? <Loader2 className="h-4 w-4 animate-spin" />
                      : <Trash2 className="h-4 w-4" />}
                    Delete
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Добавление портрета ────────────────────────────────────────── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className={`max-h-[90vh] overflow-y-auto sm:max-w-2xl ${SCROLL_CLS}`}>
          <DialogHeader>
            <DialogTitle>Add portrait</DialogTitle>
            <DialogDescription>
              PNG (128×112 atlas with blink/smile frames, or 96×80 single frame) + metadata.
              The embedding is computed via the local proxy — it must be running.
            </DialogDescription>
          </DialogHeader>

          <div
            className="flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed p-4 text-center hover:border-primary/60"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) handleFile(f);
            }}
          >
            {previewUrl ? (
              <>
                <img
                  src={previewUrl}
                  alt="preview"
                  className="max-h-40 object-contain [image-rendering:pixelated]"
                  onLoad={(e) => setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                />
                <div className="mt-2 text-xs text-muted-foreground">
                  {dims ? `${dims.w}×${dims.h} ` : ""}
                  {dims && dims.w === 128 && dims.h === 112 ? "✓ atlas" : dims && dims.w === 96 && dims.h === 80 ? "✓ single frame" : dims ? "⚠ unexpected size" : ""}
                  {" — click to replace"}
                </div>
              </>
            ) : (
              <>
                <Upload className="h-6 w-6 text-muted-foreground" />
                <div className="mt-1 text-sm text-muted-foreground">Drop a PNG here or click to choose</div>
              </>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = "";
              }}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="pm-json">Paste metadata JSON (optional — fills the form)</Label>
            <div className="flex gap-2">
              <Textarea
                id="pm-json"
                rows={3}
                placeholder='{"gender":"male","age":"mature adult","species":"orc","skinColor":"olive green",...}'
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
              />
              <Button variant="outline" className="shrink-0" onClick={applyJson} disabled={!jsonText.trim()}>
                Apply
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field id="pm-name" label="originalName" required value={form.originalName} onChange={setField("originalName")} placeholder="orc_portrait (no .png)" />
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="pm-gender">gender *</Label>
                <select
                  id="pm-gender"
                  className={`${SELECT_CLS} w-full`}
                  value={form.gender}
                  onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value as "male" | "female" }))}
                >
                  <option value="male">male</option>
                  <option value="female">female</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pm-age">age *</Label>
                <select
                  id="pm-age"
                  className={`${SELECT_CLS} w-full`}
                  value={form.age}
                  onChange={(e) => setForm((f) => ({ ...f, age: e.target.value as PortraitMeta["age"] }))}
                >
                  <option value="child">child</option>
                  <option value="young adult">young adult</option>
                  <option value="mature adult">mature adult</option>
                  <option value="elderly">elderly</option>
                </select>
              </div>
            </div>
            <Field id="pm-hair" label="hairColor" required value={form.hairColor} onChange={setField("hairColor")} placeholder="bald / silver / black…" />
            <Field id="pm-eyes" label="eyeColor" required value={form.eyeColor} onChange={setField("eyeColor")} placeholder="dark / blue / red…" />
            <Field id="pm-vibe" label="vibe" required value={form.vibe} onChange={setField("vibe")} placeholder="brutal, fierce, aggressive" />
            <Field id="pm-clothing" label="clothing" required value={form.clothing} onChange={setField("clothing")} placeholder="bare-chested, muscular torso" />
            <Field id="pm-species" label="species (non-human)" value={form.species} onChange={setField("species")} placeholder="orc / goblin / elf… (empty = human)" />
            <Field id="pm-skin" label="skinColor (non-human)" value={form.skinColor} onChange={setField("skinColor")} placeholder="olive green / blue / grey…" />
          </div>

          <Field id="pm-features" label="distinctiveFeatures" value={form.distinctiveFeatures} onChange={setField("distinctiveFeatures")} placeholder="tusks, pointed ears, broad flat nose…" />

          <div className="grid grid-cols-3 gap-3">
            <Field id="pm-headgear" label="headgear" value={form.headgear} onChange={setField("headgear")} />
            <Field id="pm-facial" label="facialHair" value={form.facialHair} onChange={setField("facialHair")} />
            <Field id="pm-accessories" label="accessories" value={form.accessories} onChange={setField("accessories")} />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label>Frame offsets (128×112 atlas)</Label>
              <Button variant="outline" size="sm" onClick={handleAutoFrame} disabled={!imageBase64 || autoFraming}>
                {autoFraming ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />} Auto-detect
              </Button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <Input type="number" value={form.blinkX} onChange={(e) => setField("blinkX")(e.target.value)} />
              <Input type="number" value={form.blinkY} onChange={(e) => setField("blinkY")(e.target.value)} />
              <Input type="number" value={form.smileX} onChange={(e) => setField("smileX")(e.target.value)} />
              <Input type="number" value={form.smileY} onChange={(e) => setField("smileY")(e.target.value)} />
            </div>
            <div className="grid grid-cols-4 gap-2 text-[10px] text-muted-foreground">
              <span>blink X</span><span>blink Y</span><span>smile X</span><span>smile Y</span>
            </div>
          </div>

          {status?.kind === "error" && (
            <Alert variant="destructive">
              <AlertTitle>{status.title}</AlertTitle>
              {status.text && <AlertDescription>{status.text}</AlertDescription>}
            </Alert>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={submitting}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add to library
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}