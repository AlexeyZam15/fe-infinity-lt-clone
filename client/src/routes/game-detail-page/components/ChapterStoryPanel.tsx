import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  Loader2,
  MessageSquare,
  Quote,
  RefreshCw,
  ScrollText,
  Swords,
} from "lucide-react";
import apiCall from "@/lib/api-call";
import type { Chapter, Game } from "@/types/game";

// ============================================================================
// Chapter Story — читалка истории главы.
//
// Два источника, оба уже доступны странице игры:
//   1) chapter.idea (БД)  → проза главы: intro / battle / outro
//      (+ displayTranslation — display-only перевод, канон остаётся EN);
//   2) GET /game-chapter-story → ЖИВОЙ events.json проекта: сценарий диалогов
//      ровно в том виде, в котором его покажет движок (_source = перевод,
//      _source_original = EN-канон под спойлером).
//
// Паттерн спойлеров — как у World & Lore / ростера: кнопка-шапка + шеврон,
// aria-expanded, содержимое рендерится только при open.
// ============================================================================

type StoryLineKind = "speak" | "narrate" | "text" | "choice";

interface StoryLine {
  kind: StoryLineKind;
  speaker?: string;
  text: string;
  textOriginal?: string;
  options?: string[];
  optionsOriginal?: string[];
  raw: string;
  rawOriginal?: string;
}

interface StoryScene {
  name: string;
  trigger: string;
  condition: string;
  lines: StoryLine[];
  source: string[];
  sourceOriginal: string[];
}

interface StoryChapter {
  levelNid: string;
  number: number | null;
  title: string;
  scenes: StoryScene[];
}

interface ChapterStoryResponse {
  success: boolean;
  directory?: string;
  chapters?: StoryChapter[];
  globalScenes?: StoryScene[];
  eventCount?: number;
  error?: string;
}

const CYRILLIC = /[\u0400-\u04FF]/;

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function readString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

/**
 * Перевод поля ChapterIdea — display-only и исторически лежит в разных формах.
 * Читаем толерантно: displayTranslation.<field>, <field>_translated,
 * displayTranslation.fields.<field>, displayTranslation.<lang>.<field>,
 * idea.<field>_translated. Нет перевода → показываем английский канон.
 */
function translatedField(idea: unknown, field: string): string | undefined {
  const root = asRecord(idea);
  if (!root) return undefined;
  const original = readString(root[field]);
  const candidates: unknown[] = [];
  const dt = asRecord(root.displayTranslation);
  if (dt) {
    candidates.push(dt[field], dt[`${field}_translated`]);
    const fields = asRecord(dt.fields);
    if (fields) candidates.push(fields[field]);
    const inner = asRecord(dt.idea);
    if (inner) candidates.push(inner[field]);
    for (const v of Object.values(dt)) {
      const r = asRecord(v);
      if (r) candidates.push(r[field]);
    }
  }
  candidates.push(root[`${field}_translated`]);
  for (const c of candidates) {
    const s = readString(c);
    if (s && s !== original) return s;
  }
  return undefined;
}

function chapterLabel(number: number, title?: string): string {
  const base = number === 0 ? "Prologue" : `Chapter ${number}`;
  return title ? `${base} — ${title}` : base;
}

/** Спойлер секции — та же конвенция, что у LoreSection. */
function Section({
  icon,
  title,
  hint,
  colorClass,
  defaultOpen = true,
  children,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
  colorClass: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`rounded-lg border p-3 ${colorClass}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span className="shrink-0">{icon}</span>
          <h4 className="font-semibold text-sm truncate">{title}</h4>
          {hint && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full border border-current/30 opacity-70 shrink-0">
              {hint}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 opacity-60 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && (
        <div className="text-foreground mt-2 pt-2 border-t border-current/10">
          {children}
        </div>
      )}
    </div>
  );
}

/** Проза главы: перевод основным текстом, английский — под спойлером. */
function Prose({
  original,
  translated,
}: {
  original?: string;
  translated?: string;
}) {
  if (!original && !translated) return null;
  const main = translated || original;
  return (
    <div className="space-y-2">
      <p className="text-sm leading-relaxed whitespace-pre-wrap">{main}</p>
      {translated && original && translated !== original && (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground select-none">
            Original (English)
          </summary>
          <p className="mt-1 leading-relaxed whitespace-pre-wrap text-muted-foreground">
            {original}
          </p>
        </details>
      )}
    </div>
  );
}

function LineView({
  line,
  useOriginal,
}: {
  line: StoryLine;
  useOriginal: boolean;
}) {
  const text = useOriginal ? line.textOriginal || line.text : line.text;
  const options = useOriginal
    ? line.optionsOriginal || line.options
    : line.options;

  if (line.kind === "choice") {
    return (
      <div className="rounded border border-purple-500/30 bg-purple-500/5 p-2">
        <p className="text-sm leading-relaxed whitespace-pre-wrap">{text}</p>
        {!!options?.length && (
          <ul className="mt-1.5 space-y-1">
            {options.map((o, i) => (
              <li key={i} className="text-xs flex gap-2 text-muted-foreground">
                <span className="text-purple-500 shrink-0">▸</span>
                <span className="whitespace-pre-wrap">{o}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (line.kind === "narrate" || (line.kind === "text" && !line.speaker)) {
    return (
      <p className="text-sm italic leading-relaxed whitespace-pre-wrap text-muted-foreground">
        {text}
      </p>
    );
  }

  return (
    <div className="text-sm">
      {line.speaker && (
        <span className="font-semibold text-sky-500">{line.speaker}</span>
      )}
      <p className="leading-relaxed whitespace-pre-wrap">{text}</p>
    </div>
  );
}

function SceneView({
  scene,
  defaultOpen,
}: {
  scene: StoryScene;
  defaultOpen: boolean;
}) {
  const hasOriginal = scene.lines.some((l) => !!l.textOriginal);
  return (
    <Section
      icon={<MessageSquare className="h-4 w-4" />}
      title={scene.name}
      hint={scene.trigger}
      colorClass="text-sky-500 border-sky-500/30 bg-sky-500/5"
      defaultOpen={defaultOpen}
    >
      <div className="space-y-3">
        {scene.condition && (
          <p className="text-[11px] text-muted-foreground font-mono">
            if: {scene.condition}
          </p>
        )}
        {scene.lines.map((l, i) => (
          <LineView key={i} line={l} useOriginal={false} />
        ))}
        {hasOriginal && (
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground select-none">
              Original (English)
            </summary>
            <div className="mt-2 space-y-3 opacity-80">
              {scene.lines.map((l, i) => (
                <LineView key={i} line={l} useOriginal />
              ))}
            </div>
          </details>
        )}
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground select-none">
            Raw event script ({scene.source.length} lines)
          </summary>
          <pre className="mt-2 max-h-72 overflow-auto rounded bg-background/60 p-2 text-[11px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
            {scene.source.join("\n")}
          </pre>
        </details>
      </div>
    </Section>
  );
}

export default function ChapterStoryPanel({ game }: { game: Game }) {
  const chapters: Chapter[] = game.chapters ?? [];
  const [open, setOpen] = useState(chapters.length > 0);
  const [selected, setSelected] = useState<number | null>(null);
  const [story, setStory] = useState<ChapterStoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!game.directory) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiCall<ChapterStoryResponse>(
        `game-chapter-story?directory=${encodeURIComponent(game.directory)}`,
      );
      if (res.success) setStory(res);
      else setError(res.error || "Failed to read the chapter script");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [game.directory]);

  // Ленивая загрузка: только когда панель раскрыта; после новой главы или
  // после Translate перегружаем (chapters.length / ручной Refresh).
  useEffect(() => {
    if (open) void load();
  }, [open, load, chapters.length]);

  if (chapters.length === 0) return null;

  const lastNumber = chapters[chapters.length - 1]?.number ?? 0;
  const activeNumber =
    selected !== null && chapters.some((c) => c.number === selected)
      ? selected
      : lastNumber;
  const chapter = chapters.find((c) => c.number === activeNumber);
  const idea = chapter?.idea;

  const storyChapter =
    story?.chapters?.find((c) => c.number === activeNumber) ??
    story?.chapters?.find((c) => c.levelNid === String(activeNumber));

  const intro = readString(asRecord(idea)?.intro);
  const battle = readString(asRecord(idea)?.battle);
  const outro = readString(asRecord(idea)?.outro);
  const hasProse = !!(intro || battle || outro);

  const scenes = storyChapter?.scenes ?? [];
  const globalScenes = story?.globalScenes ?? [];
  const scriptTranslated = scenes.some((s) =>
    s.lines.some((l) => CYRILLIC.test(l.text)),
  );
  const objective = chapter?.level?.objective?.simple;

  return (
    <div className="bg-card rounded-lg border shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 p-4 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <BookOpen className="h-5 w-5 text-sky-500" />
          <h3 className="text-lg font-semibold">Chapter Story</h3>
          <span className="text-sm text-muted-foreground hidden sm:inline">
            — read the chapter: summary &amp; dialogue script
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-500 border border-sky-500/30 font-medium">
            {chapters.length} chapter{chapters.length === 1 ? "" : "s"}
          </span>
        </div>
        <ChevronDown
          className={`h-5 w-5 text-muted-foreground shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4">
          {/* Выбор главы + перечитать файл проекта */}
          <div className="flex items-center gap-2 flex-wrap">
            {chapters.map((c) => {
              const active = c.number === activeNumber;
              return (
                <button
                  key={c.number}
                  type="button"
                  onClick={() => setSelected(c.number)}
                  className={`text-xs px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                    active
                      ? "bg-sky-500/15 border-sky-500/50 text-sky-500 font-medium"
                      : "bg-background border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {chapterLabel(c.number, c.title)}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              title="Re-read events.json (after Translate or edits in LT Maker)"
              className="ml-auto inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border bg-background text-muted-foreground hover:text-foreground disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              Refresh
            </button>
          </div>

          {objective && (
            <p className="text-xs text-muted-foreground">
              Objective: <span className="text-foreground/80">{objective}</span>
            </p>
          )}

          {/* Проза главы из ChapterIdea (БД) */}
          {hasProse ? (
            <div className="space-y-3">
              {intro && (
                <Section
                  icon={<ScrollText className="h-4 w-4" />}
                  title="Intro"
                  colorClass="text-amber-500 border-amber-500/30 bg-amber-500/5"
                >
                  <Prose
                    original={intro}
                    translated={translatedField(idea, "intro")}
                  />
                </Section>
              )}
              {battle && (
                <Section
                  icon={<Swords className="h-4 w-4" />}
                  title="Battle"
                  colorClass="text-rose-500 border-rose-500/30 bg-rose-500/5"
                >
                  <Prose
                    original={battle}
                    translated={translatedField(idea, "battle")}
                  />
                </Section>
              )}
              {outro && (
                <Section
                  icon={<Quote className="h-4 w-4" />}
                  title="Outro"
                  colorClass="text-emerald-500 border-emerald-500/30 bg-emerald-500/5"
                >
                  <Prose
                    original={outro}
                    translated={translatedField(idea, "outro")}
                  />
                </Section>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground italic">
              This chapter has no stored summary (older chapter) — the dialogue
              script below is the full story text.
            </p>
          )}

          {/* Сценарий из живого events.json */}
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium">Couldn't read the dialogue script</p>
                <p className="text-xs opacity-80 break-all">{error}</p>
                <button
                  type="button"
                  onClick={() => void load()}
                  className="text-xs underline cursor-pointer"
                >
                  Try again
                </button>
              </div>
            </div>
          )}

          {loading && scenes.length === 0 && !error && (
            <p className="text-xs text-muted-foreground inline-flex items-center gap-2">
              <Loader2 className="h-3 w-3 animate-spin" /> Reading events.json…
            </p>
          )}

          {!loading && !error && scenes.length === 0 && (
            <p className="text-xs text-muted-foreground italic">
              No dialogue events found for this chapter in the project.
            </p>
          )}

          {scenes.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-semibold">Dialogue script</h4>
                <span className="text-[10px] px-2 py-0.5 rounded-full border text-muted-foreground">
                  {scenes.length} scenes
                </span>
                {!scriptTranslated && (
                  <span className="text-[10px] text-muted-foreground italic">
                    English only — press Translate to get the localized script
                  </span>
                )}
              </div>
              {scenes.map((s, i) => (
                <SceneView
                  key={`${s.name}-${i}`}
                  scene={s}
                  defaultOpen={i === 0}
                />
              ))}
            </div>
          )}

          {globalScenes.length > 0 && (
            <Section
              icon={<Quote className="h-4 w-4" />}
              title="Death quotes & global events"
              hint={`${globalScenes.length}`}
              colorClass="text-gray-500 border-gray-500/30 bg-gray-500/5"
              defaultOpen={false}
            >
              <div className="space-y-3">
                {globalScenes.map((s, i) => (
                  <SceneView
                    key={`${s.name}-${i}`}
                    scene={s}
                    defaultOpen={false}
                  />
                ))}
              </div>
            </Section>
          )}
        </div>
      )}
    </div>
  );
}