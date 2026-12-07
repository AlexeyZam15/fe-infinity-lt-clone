import { Loader2, Wand2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatePresence, motion } from "framer-motion";
import { GameDetailState, GameDetailActions } from "../types";

interface ChapterPromptDialogProps {
    state: GameDetailState;
    actions: GameDetailActions;
}

export default function ChapterPromptDialog({ state, actions }: ChapterPromptDialogProps) {
    const {
        chapterPrompt, chapterPromptDialogOpen, chapterPromptDialogMode,
        chapterPromptDrafting, chapterPromptDraftError, data,
    } = state;
    const {
        setChapterPrompt, setChapterPromptDialogOpen, setChapterPromptDraftError,
        handleConfirmNextChapter, handleConfirmRegenerate, handleOpenChapterPromptDialog,
    } = actions;

    const isNext = chapterPromptDialogMode === "next";
    const isPrologue = data?.game && data.game.chapters.length === 0;

    // ⭐ НОВОЕ: Пролог-специфичные заголовки
    const title = isPrologue
        ? "Generate Prologue"
        : isNext
            ? "Generate Next Chapter"
            : "Regenerate Last Chapter";

    const handleConfirm = () => {
        setChapterPromptDialogOpen(false);
        if (isNext) {
            handleConfirmNextChapter();
        } else {
            handleConfirmRegenerate();
        }
    };

    const handleRetryDraft = () => {
        setChapterPromptDraftError(null);
        handleOpenChapterPromptDialog(chapterPromptDialogMode);
    };

    const handleClose = () => {
        setChapterPromptDialogOpen(false);
        setChapterPromptDraftError(null);
    };

    return (
        <AnimatePresence>
            {chapterPromptDialogOpen && (
                <motion.div
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm"
                >
                    <div className="relative w-full max-w-3xl mx-4 bg-card border rounded-lg shadow-lg max-h-[90vh] flex flex-col">
                        <Button variant="ghost" size="icon" className="absolute right-4 top-4 z-[110]"
                            onClick={handleClose} disabled={chapterPromptDrafting}
                        >
                            <X className="h-5 w-5" />
                        </Button>
                        <div className="p-6 space-y-4 overflow-y-auto flex-1">
                            <div>
                                <h3 className="text-xl font-semibold">{title}</h3>
                                <p className="text-sm text-muted-foreground mt-1">
                                    {chapterPromptDrafting
                                        ? (isPrologue
                                            ? "The AI is drafting a prologue concept for you. Please wait..."
                                            : "The AI is drafting a chapter concept for you. Please wait...")
                                        : chapterPromptDraftError
                                            ? "Failed to draft concept. You can retry or write it manually."
                                            : isPrologue
                                                ? "Review and edit the prologue concept. The AI will use this as a blueprint for the opening chapter."
                                                : "Review and edit the chapter concept below. The AI will use this as a blueprint when generating the full chapter."
                                    }
                                </p>
                            </div>

                            {chapterPromptDrafting && (
                                <div className="flex items-center justify-center py-12">
                                    <Loader2 className="h-8 w-8 animate-spin text-primary mr-3" />
                                    <span className="text-muted-foreground">
                                        Drafting {isPrologue ? "prologue" : "chapter"} concept...
                                    </span>
                                </div>
                            )}

                            {!chapterPromptDrafting && chapterPromptDraftError && (
                                <div className="space-y-4">
                                    <div className="flex items-start gap-2 p-3 bg-destructive/10 rounded-md text-destructive border border-destructive">
                                        <p className="text-sm">{chapterPromptDraftError}</p>
                                    </div>
                                    <div className="flex gap-2">
                                        <Button variant="outline" onClick={handleClose}>Cancel</Button>
                                        <Button onClick={handleRetryDraft}>
                                            <Wand2 className="mr-2 h-4 w-4" /> Retry Draft
                                        </Button>
                                    </div>
                                    <div className="border-t pt-4">
                                        <label className="block text-sm font-medium mb-2">
                                            Or write your own {isPrologue ? "prologue" : "chapter"} concept:
                                        </label>
                                        <textarea value={chapterPrompt}
                                            onChange={(e) => setChapterPrompt(e.target.value)}
                                            placeholder="Describe what should happen..."
                                            className="w-full h-64 px-3 py-2 border rounded-md text-sm resize-y font-mono"
                                        />
                                    </div>
                                </div>
                            )}

                            {!chapterPromptDrafting && !chapterPromptDraftError && (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-sm font-medium">
                                            {isPrologue ? "Prologue" : "Chapter"} Concept (editable)
                                        </label>
                                        <Button variant="ghost" size="sm" onClick={handleRetryDraft}>
                                            <Wand2 className="mr-1 h-3 w-3" /> Re-draft
                                        </Button>
                                    </div>
                                    <textarea value={chapterPrompt}
                                        onChange={(e) => setChapterPrompt(e.target.value)}
                                        placeholder="The AI will use this text as the blueprint..."
                                        className="w-full h-[55vh] px-3 py-2 border rounded-md text-sm resize-y font-mono leading-relaxed"
                                        spellCheck={false}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        Edit freely. The AI will build the {isPrologue ? "prologue" : "chapter"} around what you leave here.
                                        Leave empty to let the AI decide everything.
                                    </p>
                                </div>
                            )}

                            {!chapterPromptDrafting && (
                                <div className="flex justify-end gap-2 pt-4 border-t">
                                    <Button variant="outline" onClick={handleClose}>Cancel</Button>
                                    <Button onClick={handleConfirm} disabled={chapterPromptDrafting}>
                                        <Wand2 className="mr-2 h-4 w-4" />
                                        {isPrologue ? "Generate Prologue" : isNext ? "Generate Chapter" : "Regenerate Chapter"}
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}