import { useState, type ReactNode } from "react";
import {
  BookOpen,
  Globe,
  ScrollText,
  Lightbulb,
  Quote,
  Music,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import type { Game } from "@/types/game";

interface WorldLorePanelProps {
  game: Game;
}

/** "memories-of-green" → "Memories Of Green" */
function prettifyMusicName(slug: string): string {
  return slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Перевод — только отображение: показываем переведённый текст основным,
 * оригинал (English) — под раскрывающимся спойлером.
 */
function LoreText({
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

/**
 * Список (Plot Directions) с переводом: переведённые пункты основным списком
 * (по индексу, с fallback на оригинал если перевода пункта нет),
 * оригинальный список — под спойлером.
 */
function LoreList({
  original,
  translated,
  bulletClass,
}: {
  original: string[];
  translated?: string[];
  bulletClass: string;
}) {
  const hasTranslation =
    !!translated &&
    translated.length > 0 &&
    translated.some((t, i) => t && t.trim() !== "" && t !== original[i]);
  const mainItems = hasTranslation
    ? original.map((o, i) => translated![i]?.trim() || o)
    : original;
  const renderList = (items: string[], muted: boolean) => (
    <ul className="space-y-1.5">
      {items.map((d, i) => (
        <li
          key={i}
          className={`${muted ? "text-xs" : "text-sm"} leading-relaxed flex gap-2`}
        >
          <span className={`${bulletClass} shrink-0`}>•</span>
          <span className={muted ? "text-muted-foreground" : ""}>{d}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-2">
      {renderList(mainItems, false)}
      {hasTranslation && (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground select-none">
            Original (English)
          </summary>
          <div className="mt-1">{renderList(original, true)}</div>
        </details>
      )}
    </div>
  );
}

/**
 * 🆕 Секция лора = спойлер: клик по шапке сворачивает/раскрывает содержимое.
 * По умолчанию раскрыта; шеврон той же конвенции, что у панели и групп ростера.
 */
function LoreSection({
  icon,
  title,
  colorClass,
  children,
}: {
  icon: ReactNode;
  title: string;
  colorClass: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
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
          <h4 className="font-semibold text-sm">{title}</h4>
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

/**
 * World & Lore — всё, что сгенерировалось на первом этапе (создание игры,
 * до пролога): 🆕 канон вселенной, лор мира, предыстория, сюжетные направления,
 * заметки, музыка. Переводы (*_translated) генерятся LLM в том же запросе и
 * используются ТОЛЬКО для отображения. Персонажи здесь не показываются — они
 * появляются в CharactersPanel после генерации главы.
 * До пролога панель раскрыта, после — свёрнута (клик по заголовку).
 * 🆕 Каждая секция внутри — тоже спойлер.
 */
export default function WorldLorePanel({ game }: WorldLorePanelProps) {
  const world = game.worldSummary;
  const idea = game.initialGameIdea;
  const plotDirections = idea?.plotDirections ?? [];
  const musicThemes = Array.from(
    new Set((game.previousChapterMusic ?? []).flat().filter(Boolean))
  );
  const hasContent = !!world || !!idea || musicThemes.length > 0;
  const isPrePrologue = game.chapters.length === 0;
  const [open, setOpen] = useState(isPrePrologue);

  if (!hasContent) return null;

  return (
    <div className="bg-card rounded-lg border shadow-sm">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-3 p-4 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <BookOpen className="h-5 w-5 text-emerald-500" />
          <h3 className="text-lg font-semibold">World & Lore</h3>
          <span className="text-sm text-muted-foreground hidden sm:inline">
            — generated during game creation
          </span>
          {/* 🆕 Канон вселенной виден сразу, даже когда панель свёрнута */}
          {world?.universe && (
            <span
              className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 border border-indigo-500/30 font-medium"
              title="Universe canon — binds species biology, factions, ranks, currency, materials and gear"
            >
              {world.universe}
            </span>
          )}
          {isPrePrologue && (
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-500 border border-blue-500/30 font-medium">
              <Sparkles className="h-3 w-3" /> Pre-prologue
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-5 w-5 text-muted-foreground shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-4">
          {game.originalTitle && game.originalTitle !== game.title && (
            <p className="text-xs text-muted-foreground">
              Original title:{" "}
              <span className="font-medium">{game.originalTitle}</span>
            </p>
          )}
          {world && (
            <LoreSection
              icon={<Globe className="h-4 w-4" />}
              title="World"
              colorClass="text-emerald-500 border-emerald-500/30 bg-emerald-500/5"
            >
              {/* 🆕 Вселенная/франшиза — канон, а не примесь в тексте мира */}
              {world.universe && (
                <p className="text-xs text-muted-foreground mb-1">
                  Universe:{" "}
                  <span className="font-medium text-foreground/80">
                    {world.universe}
                  </span>
                </p>
              )}
              <h4 className="font-bold text-base mb-1">
                {world.worldName_translated || world.worldName}
              </h4>
              {world.worldName_translated &&
                world.worldName_translated !== world.worldName && (
                  <p className="text-xs text-muted-foreground mb-2">
                    {world.worldName}
                  </p>
                )}
              <LoreText
                original={world.description}
                translated={world.description_translated}
              />
            </LoreSection>
          )}
          {idea?.backstory && (
            <LoreSection
              icon={<ScrollText className="h-4 w-4" />}
              title="Backstory"
              colorClass="text-amber-500 border-amber-500/30 bg-amber-500/5"
            >
              <LoreText
                original={idea.backstory}
                translated={idea.backstory_translated}
              />
            </LoreSection>
          )}
          {plotDirections.length > 0 && (
            <LoreSection
              icon={<Lightbulb className="h-4 w-4" />}
              title="Plot Directions"
              colorClass="text-purple-500 border-purple-500/30 bg-purple-500/5"
            >
              <LoreList
                original={plotDirections}
                translated={idea?.plotDirections_translated}
                bulletClass="text-purple-500"
              />
            </LoreSection>
          )}
          {idea?.additionalNotes && (
            <LoreSection
              icon={<Quote className="h-4 w-4" />}
              title="Additional Notes"
              colorClass="text-gray-500 border-gray-500/30 bg-gray-500/5"
            >
              <LoreText
                original={idea.additionalNotes}
                translated={idea.additionalNotes_translated}
              />
            </LoreSection>
          )}
          {musicThemes.length > 0 && (
            <LoreSection
              icon={<Music className="h-4 w-4" />}
              title="Main Themes"
              colorClass="text-rose-500 border-rose-500/30 bg-rose-500/5"
            >
              <div className="flex flex-wrap gap-2">
                {musicThemes.map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-background border text-foreground"
                  >
                    <Music className="h-3 w-3 text-rose-500" />
                    {prettifyMusicName(m)}
                  </span>
                ))}
              </div>
            </LoreSection>
          )}
          {!idea && isPrePrologue && (
            <p className="text-xs text-muted-foreground italic">
              Backstory and plot directions haven't been generated yet — resume
              creation to continue.
            </p>
          )}
        </div>
      )}
    </div>
  );
}