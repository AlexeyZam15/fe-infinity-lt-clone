import { useState } from "react";
import { ChevronDown, ScrollText } from "lucide-react";
import { BlurFade } from "@/components/magicui/blur-fade";
import { BLUR_FADE_DELAY } from "@/components/ui/constants";
import GameDetailHeader from "./components/GameDetailHeader";
import GameDetailActions from "./components/GameDetailActions";
import CharactersPanel from "./components/CharactersPanel";
import WorldLorePanel from "./components/WorldLorePanel";
import ChapterStoryPanel from "./components/ChapterStoryPanel";
import NewGameModal from "./components/NewGameModal";
import ChapterGenerationModal from "./components/ChapterGenerationModal";
import ConfirmDialogs from "./components/ConfirmDialogs";
import FixGameBugsDialog from "./components/FixGameBugsDialog";
import ChapterPromptDialog from "./components/ChapterPromptDialog";
import { useGameDetail } from "./useGameDetail";

/**
 * 🆕 Story Overview — спойлер: клик по шапке раскрывает/скрывает концепт кампании.
 * До пролога раскрыт (как World & Lore), после пролога свёрнут по умолчанию.
 */
function StoryOverviewPanel({
  text,
  defaultOpen,
}: {
  text: string;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-card rounded-lg border shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 p-4 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <ScrollText className="h-5 w-5 text-sky-500" />
          <h3 className="text-lg font-semibold">Story Overview</h3>
          <span className="text-sm text-muted-foreground hidden sm:inline">
            — campaign concept
          </span>
        </div>
        <ChevronDown
          className={`h-5 w-5 text-muted-foreground shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && (
        <div className="px-4 pb-4">
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{text}</p>
        </div>
      )}
    </div>
  );
}

export default function GameDetailPage() {
  const { state, actions, derived, nid } = useGameDetail();
  const { data, loading, creationError, newGameModalOpen, portraitsVersion } = state;
  const { disabled, isNew } = derived;
  const isIncomplete = data?.game && data.game.chapters.length === 0;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading game...</p>
        </div>
      </div>
    );
  }

  if (!data?.game && !newGameModalOpen && !creationError) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground">Game not found</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 space-y-8">
        {data?.game && (
          <>
            <GameDetailHeader state={state} />

            {/* Narrative Overview — спойлер, над остальными панелями */}
            {data.game.narrativeOverview && (
              <BlurFade delay={BLUR_FADE_DELAY * 1.5}>
                <StoryOverviewPanel
                  text={data.game.narrativeOverview}
                  defaultOpen={data.game.chapters.length === 0}
                />
              </BlurFade>
            )}

            {/* World & Lore — всё, что сгенерировалось на этапе создания игры (до пролога) */}
            <BlurFade delay={BLUR_FADE_DELAY * 2}>
              <WorldLorePanel game={data.game} />
            </BlurFade>

            {/* 🆕 Chapter Story — история конкретной главы: intro/battle/outro
                из ChapterIdea + сценарий диалогов из живого events.json.
                Панель сама прячется, пока глав нет. */}
            <BlurFade delay={BLUR_FADE_DELAY * 2.5}>
              <ChapterStoryPanel game={data.game} />
            </BlurFade>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-1">
                <GameDetailActions
                  state={state}
                  actions={actions}
                  disabled={disabled}
                />
              </div>
              <div className="lg:col-span-2">
                {/* 🆕 key = версия прохода авто-портретов: после assign живой
                    units.json и стор процентов меняются, а ростер в панели
                    кэширован по chapters.length. Remount перечитывает и то,
                    и другое — иначе stale portrait_nid перекрыл бы новые %. */}
                <CharactersPanel
                  key={`roster-${portraitsVersion}`}
                  characters={data.game.characters}
                  deadCharacters={data.game.deadCharacters}
                  chapters={data.game.chapters}
                  game={data.game}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Modals & Dialogs */}
      <NewGameModal
        nid={nid}
        state={state}
        actions={actions}
        isNew={isNew}
        isIncomplete={!!isIncomplete}
      />
      <ChapterGenerationModal nid={nid} state={state} actions={actions} />
      <ChapterPromptDialog state={state} actions={actions} />
      <ConfirmDialogs state={state} actions={actions} />
      <FixGameBugsDialog state={state} actions={actions} />
    </div>
  );
}