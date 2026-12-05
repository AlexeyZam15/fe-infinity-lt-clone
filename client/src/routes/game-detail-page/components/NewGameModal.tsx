import { AlertCircle, Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ChapterGeneratorLoader } from "@/components/ui/chapter-generator-loader";
import { useGameCreationProgress } from "@/lib/use-generation-progress";
import { GameDetailActions, GameDetailState } from "../types";

interface NewGameModalProps {
  nid: string | undefined;
  state: GameDetailState;
  actions: GameDetailActions;
  isNew: boolean;
  isIncomplete: boolean;
}

export default function NewGameModal({
  nid,
  state,
  actions,
  isNew,
  isIncomplete,
}: NewGameModalProps) {
  const { creationError, newGameModalOpen, deletingFailedGame } = state;
  const { setNewGameModalOpen, handleReturnHome } = actions;

  // 🚨 FIX: Polling starts for BOTH new games AND incomplete games
  const gameCreationProgress = useGameCreationProgress(
    nid,
    (isNew || isIncomplete) && newGameModalOpen
  );

  return (
    <AnimatePresence>
      {newGameModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-lg">
            {creationError ? (
              <div className="flex flex-col gap-4">
                <div className="text-center mb-8">
                  <h3 className="text-lg font-semibold">Game Creation Failed</h3>
                  <p className="text-sm text-destructive">
                    An error occurred while creating your game
                  </p>
                </div>
                <div className="flex items-start gap-2 p-3 bg-destructive/10 rounded-md text-destructive border border-destructive mx-6">
                  <AlertCircle className="h-5 w-5 mt-0.5 flex-shrink-0" />
                  <p>{creationError}</p>
                </div>
                <div className="border border-muted p-3 rounded-md mx-6 mt-2 bg-muted/40">
                  <p className="text-sm font-medium">To report this bug:</p>
                  <ol className="text-sm list-decimal ml-4 mt-1 space-y-1">
                    <li>Go to Settings</li>
                    <li>Click the "Export Logs" button</li>
                    <li>
                      Send the logs file to the{" "}
                      <a
                        href="https://discord.gg/zkKjjRKeHk"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-primary"
                      >
                        #bugs channel
                      </a>{" "}
                      in the FE Infinity Discord
                    </li>
                  </ol>
                </div>
                <div className="flex justify-end mt-6 mx-6 gap-2">
                  <Button
                    onClick={() => {
                      setNewGameModalOpen(false);
                      handleReturnHome();
                    }}
                    variant="secondary"
                    disabled={deletingFailedGame}
                  >
                    {deletingFailedGame ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    Close
                  </Button>
                </div>
              </div>
            ) : (
              <ChapterGeneratorLoader
                progress={{
                  isGenerating: true,
                  currentStep: gameCreationProgress.progress.currentStep,
                  message:
                    gameCreationProgress.progress.message ||
                    "Creating your new game...",
                }}
                title="Creating New Game"
                description="The AI is generating your new game world, characters, and first chapter. This typically takes around 5 minutes, and will open automatically when complete. Do not close this window!"
                mode="game"
              />
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}