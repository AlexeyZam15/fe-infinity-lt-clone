import {
  AlertDialog,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { BlurFade } from "@/components/magicui/blur-fade";
import { BLUR_FADE_DELAY } from "@/components/ui/constants";
import { Loader2, Pencil, Wrench } from "lucide-react";
import { GameDetailActions as ActionsType, GameDetailState } from "../types";

interface GameDetailActionsProps {
  state: GameDetailState;
  actions: ActionsType;
  disabled: boolean;
}

const showDebugButtons = false;

export default function GameDetailActions({
  state,
  actions,
  disabled,
}: GameDetailActionsProps) {
  const { loadingAction, dialogOpen, setDialogOpen } = state;
  const {
    handlePlay,
    handleGenerateNextChapter,
    handleFixGameBugs,
    handleTestGeneration,
  } = actions;

  return (
    <BlurFade delay={BLUR_FADE_DELAY * 4}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-6">
        <Button onClick={handlePlay} disabled={disabled}>
          {loadingAction === "play" && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          )}
          Play Game
        </Button>

        <Button
          variant="secondary"
          onClick={handleGenerateNextChapter}
          disabled={disabled}
        >
          {loadingAction === "generate" && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          )}
          Generate Next Chapter
        </Button>

        <Button
          variant="outline"
          onClick={handleFixGameBugs}
          disabled={disabled}
        >
          {loadingAction === "regenerate" && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          )}
          <Wrench className="mr-2 h-4 w-4" />
          Fix Game Bugs
        </Button>

        {showDebugButtons && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleTestGeneration}
            disabled={disabled}
            className="ml-2"
          >
            {loadingAction === "test" && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Test Generation
          </Button>
        )}

        <AlertDialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" noGlow disabled={disabled}>
              {loadingAction === "delete" && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Delete Game
            </Button>
          </AlertDialogTrigger>
        </AlertDialog>
      </div>
    </BlurFade>
  );
}