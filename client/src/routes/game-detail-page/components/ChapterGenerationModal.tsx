import { AlertCircle, RefreshCw, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ChapterGeneratorLoader } from "@/components/ui/chapter-generator-loader";
import useGenerationProgress from "@/lib/use-generation-progress";
import { GameDetailActions, GameDetailState } from "../types";

interface ChapterGenerationModalProps {
    nid: string | undefined;
    state: GameDetailState;
    actions: GameDetailActions;
}

export default function ChapterGenerationModal({ nid, state, actions }: ChapterGenerationModalProps) {
    const { generatingChapterModalOpen, generationError, loadingAction, data } = state;
    const { handleCloseGenerationError, handleRetryGeneration } = actions;

    const generationProgress = useGenerationProgress(
        nid,
        loadingAction === "generate" || loadingAction === "test" || loadingAction === "regenerate"
    );

    // Ошибка может прийти из двух источников: polling в useGameDetail и хук прогресса
    const effectiveError = generationError || generationProgress.error;

    // Пролог ли это
    const isPrologue = data?.game && data.game.chapters.length === 0 && loadingAction === "generate";

    const title = loadingAction === "test"
        ? "Testing Chapter Generation"
        : loadingAction === "regenerate"
            ? "Re-generating Chapter"
            : isPrologue
                ? "Generating Prologue"
                : "Generating Next Chapter";

    const description = loadingAction === "test"
        ? "This is a test simulation..."
        : loadingAction === "regenerate"
            ? "Overwriting your current chapter. Please wait—do not close this window."
            : isPrologue
                ? "The AI is creating your prologue based on the world and characters. This typically takes around 5 minutes. The game will launch automatically when complete."
                : "The AI is creating your next chapter. This typically takes around 5 minutes, and the game will launch automatically when complete.";

    return (
        <AnimatePresence>
            {generatingChapterModalOpen && (
                <motion.div
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm"
                >
                    <div className="relative w-full max-w-lg">
                        {effectiveError && (
                            <Button variant="ghost" size="icon" className="absolute right-4 top-4 z-[110]"
                                onClick={handleCloseGenerationError}
                            >
                                <X className="h-5 w-5" />
                            </Button>
                        )}
                        {effectiveError ? (
                            <div className="flex flex-col gap-4">
                                <div className="text-center mb-8">
                                    <h3 className="text-lg font-semibold">Chapter Generation Failed</h3>
                                    <p className="text-sm text-destructive">
                                        An error occurred while generating the {isPrologue ? "prologue" : "next chapter"}
                                    </p>
                                </div>
                                <div className="flex items-start gap-2 p-3 bg-destructive/10 rounded-md text-destructive border border-destructive mx-6">
                                    <AlertCircle className="h-5 w-5 mt-0.5 flex-shrink-0" />
                                    <p className="text-sm break-words">{effectiveError}</p>
                                </div>
                                <p className="text-xs text-muted-foreground mx-6">
                                    Every completed AI step is saved to disk. «Try Again» reuses them and
                                    only re-runs what failed or never finished — nothing starts over from scratch.
                                </p>
                                <p className="text-xs text-muted-foreground mx-6">
                                    Closing this window keeps your concept draft: you can start generation again
                                    from the chapter dialog without re-drafting.
                                </p>
                                <div className="flex justify-end gap-2 mt-6 mx-6">
                                    <Button variant="outline" onClick={handleCloseGenerationError}>Close</Button>
                                    <Button onClick={handleRetryGeneration}>
                                        <RefreshCw className="mr-2 h-4 w-4" /> Try Again
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <ChapterGeneratorLoader
                                progress={{
                                    isGenerating: loadingAction === "generate" || loadingAction === "test" || loadingAction === "regenerate",
                                    currentStep: generationProgress.progress.currentStep,
                                    message: generationProgress.progress.message,
                                }}
                                title={title}
                                description={description}
                                mode="chapter"
                            />
                        )}
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}