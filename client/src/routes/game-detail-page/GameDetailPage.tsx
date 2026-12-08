import { BlurFade } from "@/components/magicui/blur-fade";
import { BLUR_FADE_DELAY } from "@/components/ui/constants";
import GameDetailHeader from "./components/GameDetailHeader";
import GameDetailActions from "./components/GameDetailActions";
import CharactersPanel from "./components/CharactersPanel";
import WorldLorePanel from "./components/WorldLorePanel";
import NewGameModal from "./components/NewGameModal";
import ChapterGenerationModal from "./components/ChapterGenerationModal";
import ConfirmDialogs from "./components/ConfirmDialogs";
import FixGameBugsDialog from "./components/FixGameBugsDialog";
import ChapterPromptDialog from "./components/ChapterPromptDialog";
import { useGameDetail } from "./useGameDetail";

export default function GameDetailPage() {
  const { state, actions, derived, nid } = useGameDetail();
  const { data, loading, creationError, newGameModalOpen } = state;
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

            {/* Narrative Overview — shown if present, above other panels */}
            {data.game.narrativeOverview && (
              <BlurFade delay={BLUR_FADE_DELAY * 1.5}>
                <div className="p-4 bg-card rounded-lg border shadow-sm">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                    Story Overview
                  </h3>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">
                    {data.game.narrativeOverview}
                  </p>
                </div>
              </BlurFade>
            )}

            {/* World & Lore — всё, что сгенерировалось на этапе создания игры (до пролога) */}
            <BlurFade delay={BLUR_FADE_DELAY * 2}>
              <WorldLorePanel game={data.game} />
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
                <CharactersPanel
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