import { Loader2, Pencil, RefreshCw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { GameDetailActions, GameDetailState } from "../types";

interface FixGameBugsDialogProps {
  state: GameDetailState;
  actions: GameDetailActions;
}

export default function FixGameBugsDialog({
  state,
  actions,
}: FixGameBugsDialogProps) {
  const { fixGameBugsModalOpen, loadingAction } = state;
  const {
    setFixGameBugsModalOpen,
    setConfirmRegenerateOpen,
    handleOpenInEditor,
  } = actions;

  return (
    <Dialog open={fixGameBugsModalOpen} onOpenChange={setFixGameBugsModalOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Fix Game Issues</DialogTitle>
          <DialogDescription>
            Sometimes the AI may generate content that causes issues in your
            game. You have two options:
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <div className="space-y-4">
            <div className="rounded-md bg-muted p-4">
              <h3 className="font-medium mb-2">
                Option 1: Regenerate the current chapter
              </h3>
              <p className="text-sm mb-3">
                This will completely overwrite your current chapter with a new
                AI-generated version. This is useful if the current chapter has
                serious issues.
                <br />
                <i>
                  This does not work if the current chapter is the prologue. In
                  that case, you must delete the game and start over.
                </i>
              </p>
              <Button
                variant="default"
                onClick={() => {
                  setFixGameBugsModalOpen(false);
                  setConfirmRegenerateOpen(true);
                }}
                disabled={loadingAction !== null}
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Regenerate Chapter
              </Button>
            </div>

            <div className="rounded-md bg-muted p-4">
              <h3 className="font-medium mb-2">Option 2: Edit the game manually</h3>
              <p className="text-sm mb-4">
                Open the game in the Lex Talionis Editor to make specific
                changes yourself.
                <br />
                <a
                  href="https://lt-maker.readthedocs.io/en/latest/source/getting_started/Getting-Started.html#level-editor"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs underline underline-offset-2 hover:text-primary"
                >
                  View Lex Talionis Editor Documentation
                </a>
              </p>
              <div className="flex flex-col gap-3">
                <Button
                  variant="default"
                  onClick={handleOpenInEditor}
                  disabled={loadingAction !== null}
                  className="w-fit"
                >
                  {loadingAction === "editor" && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  <Pencil className="mr-2 h-4 w-4" />
                  Open in Editor
                </Button>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setFixGameBugsModalOpen(false)}
          >
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}