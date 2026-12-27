import { Loader2, Wand2, X, ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatePresence, motion } from "framer-motion";
import { PORTRAIT_THRESHOLDS } from "@/lib/portrait-auto-pipeline";
import { GameDetailState, GameDetailActions } from "../types";

interface ChapterPromptDialogProps {
  state: GameDetailState;
  actions: GameDetailActions;
}

export default function ChapterPromptDialog({ state, actions }: ChapterPromptDialogProps) {
  const {
    chapterPrompt, chapterPromptDialogOpen, chapterPromptDialogMode,
    chapterPromptDrafting, chapterPromptDraftError, chapterPromptPhase,
    chapterPromptOriginal, chapterPromptReDraftFeedback, data,
    chapterNonlinear, chapterPromptDraftNonlinear,
    chapterAutoPortraits, chapterPortraitThreshold,
  } = state;
  const {
    setChapterPrompt, setChapterPromptDialogOpen, setChapterPromptDraftError,
    handleConfirmNextChapter, handleConfirmRegenerate,
    handleDraftChapterConcept, handleBackToConceptInput,
    setChapterPromptReDraftFeedback, setChapterNonlinear,
    setChapterAutoPortraits, setChapterPortraitThreshold,
  } = actions;

  const isNext = chapterPromptDialogMode === "next";
  const isPrologue = isNext && !!data?.game && data.game.chapters.length === 0;
  const isReview = chapterPromptPhase === "review";
  const chapterWord = isPrologue ? "prologue" : "chapter";

  const linearityChanged = isReview && chapterNonlinear !== chapterPromptDraftNonlinear;

  const title = isPrologue
    ? "Generate Prologue"
    : isNext
      ? "Generate Next Chapter"
      : "Regenerate Last Chapter";

  const confirmLabel = isPrologue
    ? "Generate Prologue"
    : isNext
      ? "Generate Chapter"
      : "Regenerate Chapter";

  const handleConfirm = () => {
    if (!isReview) {
      handleDraftChapterConcept();
      return;
    }
    setChapterPromptDialogOpen(false);
    if (isNext) {
      handleConfirmNextChapter();
    } else {
      handleConfirmRegenerate();
    }
  };

  const handleClose = () => {
    setChapterPromptDialogOpen(false);
    setChapterPromptDraftError(null);
    setChapterPromptReDraftFeedback("");
  };

  const handleReDraft = () => {
    handleDraftChapterConcept(chapterPromptReDraftFeedback || undefined);
  };

  const subtitle = chapterPromptDrafting
    ? `The AI is drafting a structured ${chapterWord} concept from your input. Please wait...`
    : chapterPromptDraftError
      ? `Failed to draft the concept. Adjust your input if needed and click "${confirmLabel}" to retry.`
      : isReview
        ? `Review and edit the generated ${chapterWord} concept. The AI will use it as the blueprint for the full ${chapterWord}.`
        : `Optionally describe what should happen in this ${chapterWord} — or leave it empty and let the AI decide. Clicking "${confirmLabel}" will first create a structured AI concept for your review.`;

  return (
    <AnimatePresence>
      {chapterPromptDialogOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm"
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
                <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
              </div>

              {chapterPromptDrafting && (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-primary mr-3" />
                  <span className="text-muted-foreground">
                    Drafting {chapterWord} concept...
                  </span>
                </div>
              )}

              {!chapterPromptDrafting && chapterPromptDraftError && (
                <div className="flex items-start gap-2 p-3 bg-destructive/10 rounded-md text-destructive border border-destructive">
                  <p className="text-sm">{chapterPromptDraftError}</p>
                </div>
              )}

              {!chapterPromptDrafting && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    {isReview
                      ? `Generated ${chapterWord} concept (editable)`
                      : `Your ${chapterWord} concept (optional)`}
                  </label>
                  <textarea value={chapterPrompt}
                    onChange={(e) => setChapterPrompt(e.target.value)}
                    placeholder={isReview
                      ? "The AI will use this text as the blueprint..."
                      : "Describe what should happen: plot, characters, boss, setting, twists... Leave empty to let the AI decide everything."}
                    className="w-full h-[50vh] px-3 py-2 border rounded-md text-sm resize-y font-mono leading-relaxed"
                    spellCheck={false}
                  />
                  {isReview && chapterPromptOriginal && (
                    <details className="text-xs">
                      <summary className="cursor-pointer text-muted-foreground hover:text-foreground select-none">
                        Original (English) — canonical blueprint
                      </summary>
                      <pre className="mt-1 whitespace-pre-wrap font-mono text-muted-foreground border rounded-md p-3 max-h-64 overflow-y-auto">
                        {chapterPromptOriginal}
                      </pre>
                    </details>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {isReview
                      ? `Edit freely. If you leave the translated text untouched, the English original is used as the blueprint. The AI will build the ${chapterWord} around what you leave here.`
                      : `"${confirmLabel}" always starts with a structured AI draft of the ${chapterWord} (in your language). You'll review and edit it before the full generation begins.`}
                  </p>

                  {/* Линейно / нелинейно: по умолчанию линейная глава. */}
                  <label className="flex items-start gap-2 cursor-pointer select-none pt-1">
                    <input
                      type="checkbox"
                      checked={chapterNonlinear}
                      onChange={(e) => setChapterNonlinear(e.target.checked)}
                      className="mt-0.5 h-4 w-4 cursor-pointer accent-primary"
                    />
                    <span className="text-sm font-medium">
                      Non-linear {chapterWord} (player choice at the end)
                      <span className="block text-xs font-normal text-muted-foreground">
                        Unchecked = linear: the {chapterWord} ends naturally and no end-of-chapter choice is invented.
                      </span>
                    </span>
                  </label>

                  {linearityChanged && (
                    <p className="text-xs text-amber-600">
                      Linearity changed since this draft. Click "Re-draft" to update the concept text
                      (recommended), or generate directly — the end-of-chapter choice will be{" "}
                      {chapterNonlinear ? "added" : "removed"} accordingly.
                    </p>
                  )}

                  {/* 🆕 Авто-генерация портретов: галка ДО создания главы.
                      Работа идёт финальной стадией того же модала — атлас
                      собирается офлайн в браузере, сервер его собрать не может. */}
                  <label className="flex items-start gap-2 cursor-pointer select-none pt-2 border-t">
                    <input
                      type="checkbox"
                      checked={chapterAutoPortraits}
                      onChange={(e) => setChapterAutoPortraits(e.target.checked)}
                      className="mt-0.5 h-4 w-4 cursor-pointer accent-primary"
                    />
                    <span className="text-sm font-medium">
                      Generate portraits for weak fits
                      <span className="block text-xs font-normal text-muted-foreground">
                        After the {chapterWord} is written, every new character whose portrait fit is below the
                        threshold gets a freshly generated face: offline 128×112 atlas with fitted offsets,
                        saved to the library (the untouched source is kept), assigned and re-scored automatically.
                        An existing generated portrait is replaced in place — no duplicates.
                      </span>
                    </span>
                  </label>

                  {chapterAutoPortraits && (
                    <div className="flex flex-wrap items-center gap-2 pl-6">
                      <label className="text-xs font-medium" htmlFor="portrait-threshold">
                        Re-generate below
                      </label>
                      <select
                        id="portrait-threshold"
                        value={chapterPortraitThreshold}
                        onChange={(e) => setChapterPortraitThreshold(Number(e.target.value))}
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs [&>option]:bg-popover [&>option]:text-popover-foreground"
                      >
                        {PORTRAIT_THRESHOLDS.map((t) => (
                          <option key={t} value={t}>{t}%</option>
                        ))}
                      </select>
                      <span className="text-xs text-muted-foreground">
                        fit · worst first · up to 12 per pass · ~1–3 min per portrait (image proxy).
                        Keep this tab open — the atlas is built here, offline.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {isReview && !chapterPromptDrafting && (
                <div className="space-y-2 border-t pt-4">
                  <label className="text-sm font-medium">
                    Re-draft feedback (optional)
                  </label>
                  <textarea
                    value={chapterPromptReDraftFeedback}
                    onChange={(e) => setChapterPromptReDraftFeedback(e.target.value)}
                    placeholder="What should change? Add more details, remove something, adjust tone, focus on specific character..."
                    className="w-full h-24 px-3 py-2 border rounded-md text-sm resize-y"
                  />
                  <p className="text-xs text-muted-foreground">
                    Describe what to improve in the draft above. Click "Re-draft" to regenerate with your feedback.
                  </p>
                </div>
              )}

              {!chapterPromptDrafting && (
                <div className="flex flex-wrap justify-end gap-2 pt-4 border-t">
                  <Button variant="outline" onClick={handleClose}>Cancel</Button>
                  {isReview && (
                    <>
                      <Button variant="outline" onClick={handleBackToConceptInput}>
                        <ArrowLeft className="mr-2 h-4 w-4" /> Back
                      </Button>
                      <Button
                        variant="outline"
                        onClick={handleReDraft}
                        disabled={!chapterPromptReDraftFeedback.trim() && !linearityChanged}
                      >
                        <RefreshCw className="mr-2 h-4 w-4" /> Re-draft
                      </Button>
                    </>
                  )}
                  <Button onClick={handleConfirm}>
                    <Wand2 className="mr-2 h-4 w-4" />
                    {confirmLabel}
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