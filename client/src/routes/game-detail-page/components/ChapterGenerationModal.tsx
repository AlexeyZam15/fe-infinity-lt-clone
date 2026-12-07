import { AlertCircle, Loader2, X } from "lucide-react";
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
    const { handleCloseGenerationError } = actions;

    const generationProgress = useGenerationProgress(
        nid,
        loadingAction === "generate" || loadingAction === "test" || loadingAction === "regenerate"
    );

    // ⭐ НОВОЕ: Определяем, пролог ли это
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
                        {generationError && (
                            <Button variant="ghost" size="icon" className="absolute right-4 top-4 z-[110]"
                                onClick={handleCloseGenerationError}
                            >
                                <X className="h-5 w-5" />
                            </Button>
                        )}
                        {generationError ? (
                            <div className="flex flex-col gap-4">
                                {/* ... error UI без изменений ... */}
                                <div className="text-center mb-8">
                                    <h3 className="text-lg font-semibold">Chapter Generation Failed</h3>
                                    <p className="text-sm text-destructive">
                                        An error occurred while generating the {isPrologue ? "prologue" : "next chapter"}
                                    </p>
                                </div>
                                <div className="flex items-start gap-2 p-3 bg-destructive/10 rounded-md text-destructive border border-destructive mx-6">
                                    <AlertCircle className="h-5 w-5 mt-0.5 flex-shrink-0" />
                                    <p>{generationError}</p>
                                </div>
                                <div className="flex justify-end mt-6 mx-6">
                                    <Button onClick={handleCloseGenerationError}>Close</Button>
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