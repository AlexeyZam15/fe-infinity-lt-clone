import { ChevronLeft, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { BlurFade } from "@/components/magicui/blur-fade";
import { Button } from "@/components/ui/button";
import { useGameDetail } from "./useGameDetail";
import NewGameModal from "./components/NewGameModal";
import ConfirmDialogs from "./components/ConfirmDialogs";
import ChapterGenerationModal from "./components/ChapterGenerationModal";
import FixGameBugsDialog from "./components/FixGameBugsDialog";
import GameDetailHeader from "./components/GameDetailHeader";
import GameDetailActions from "./components/GameDetailActions";

export default function GameDetailPage() {
  const navigate = useNavigate();
  const { state, actions, derived, nid } = useGameDetail();
  const { loading, data } = state;
  const { disabled, isNew } = derived;

  // 🚨 FIX: Determine if game is incomplete
  const isIncomplete = !data?.game?.chapters || data.game.chapters.length === 0;

  return (
    <>
      <NewGameModal
        nid={nid}
        state={state}
        actions={actions}
        isNew={isNew}
        isIncomplete={isIncomplete}
      />
      <ConfirmDialogs state={state} actions={actions} />
      <ChapterGenerationModal nid={nid} state={state} actions={actions} />
      <FixGameBugsDialog state={state} actions={actions} />

      <div className="p-6 space-y-4 max-w-4xl mx-auto">
        <BlurFade>
          <Button
            variant="ghost"
            className="inline-flex items-center mb-4"
            onClick={() => navigate("/")}
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Back
          </Button>
        </BlurFade>

        {loading ? (
          <></>
        ) : !data?.success || !data.game ? (
          <div>
            <h1 className="text-xl font-bold mb-4">Error</h1>
            <p>Could not find the game: {data?.error}</p>
          </div>
        ) : (
          <>
            <GameDetailHeader state={state} />
            <GameDetailActions
              state={state}
              actions={actions}
              disabled={disabled}
            />
          </>
        )}
      </div>
    </>
  );
}