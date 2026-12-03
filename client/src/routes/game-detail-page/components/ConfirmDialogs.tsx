import { RefreshCw } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { GameDetailActions, GameDetailState } from "../types";

interface ConfirmDialogsProps {
  state: GameDetailState;
  actions: GameDetailActions;
}

export default function ConfirmDialogs({ state, actions }: ConfirmDialogsProps) {
  const {
    confirmRegenerateOpen,
    confirmNextChapterOpen,
    dialogOpen,
    loadingAction,
  } = state;
  const {
    setConfirmRegenerateOpen,
    setConfirmNextChapterOpen,
    setDialogOpen,
    handleConfirmRegenerate,
    handleConfirmNextChapter,
    handleConfirmDelete,
  } = actions;

  return (
    <>
      <AlertDialog
        open={confirmRegenerateOpen}
        onOpenChange={setConfirmRegenerateOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Regenerate Current Chapter?</AlertDialogTitle>
            <AlertDialogDescription>
              This will overwrite your current chapter. This is useful if the AI
              made a mistake in the current chapter. This is irreversible, but
              will not affect your previous chapters or game save.
              <br />
              <br />
              <i>
                This does not work if the current chapter is the prologue. In
                that case, you must delete the game and start over.
              </i>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRegenerate}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Regenerate Chapter
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={confirmNextChapterOpen}
        onOpenChange={setConfirmNextChapterOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Generate Next Chapter?</AlertDialogTitle>
            <AlertDialogDescription>
              Make sure you have completed the current chapter before generating
              the next one. Your choices and actions in the current chapter will
              affect the story and characters in the next chapter.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmNextChapter}>
              Generate Next Chapter
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the game&apos;s data and files. This
              action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loadingAction === "delete"}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={loadingAction === "delete"}
            >
              {loadingAction === "delete" && (
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
              )}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}