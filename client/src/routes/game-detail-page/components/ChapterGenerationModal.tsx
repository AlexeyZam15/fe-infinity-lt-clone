import { AlertCircle, Check, ImagePlus, Loader2, RefreshCw, SkipForward, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ChapterGeneratorLoader } from "@/components/ui/chapter-generator-loader";
import useGenerationProgress from "@/lib/use-generation-progress";
import { GameDetailActions, GameDetailState, PortraitPrepState } from "../types";

interface ChapterGenerationModalProps {
  nid: string | undefined;
  state: GameDetailState;
  actions: GameDetailActions;
}

/** 🆕 Финальная стадия: портреты новых персонажей (сборка атласа — в браузере). */
function PortraitPrepPanel({
  prep, onSkip, onClose,
}: {
  prep: PortraitPrepState;
  onSkip: () => void;
  onClose: () => void;
}) {
  const running = !prep.finished;
  const pct = prep.total > 0 ? Math.round((prep.done / prep.total) * 100) : 0;
  const failed = prep.results.filter((r) => !r.ok).length;

  return (
    <div className="mx-4 space-y-4 rounded-lg border bg-card p-6 shadow-lg">
      <div className="flex items-start gap-3">
        <ImagePlus className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0">
          <h3 className="text-lg font-semibold">
            {prep.finished ? "Portraits ready" : "Generating portraits"}
          </h3>
          <p className="text-sm text-muted-foreground">
            The chapter is written. New characters below {prep.threshold}% fit get a freshly generated face —
            atlas 128×112 with fitted offsets, saved, assigned and re-scored.
          </p>
        </div>
      </div>

      {prep.total > 0 && (
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{prep.done}/{prep.total} portraits{failed > 0 ? ` · ${failed} failed` : ""}</span>
            <span className="tabular-nums">{pct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      <div className="flex items-start gap-2 text-sm">
        {running
          ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
          : <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />}
        <span className="text-muted-foreground break-words">{prep.message}</span>
      </div>

      {prep.results.length > 0 && (
        <ul className="max-h-64 space-y-1.5 overflow-y-auto">
          {prep.results.map((r) => (
            <li key={r.unitNid} className="flex items-start gap-2 rounded border bg-background p-2 text-xs">
              {r.ok
                ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                : <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />}
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{r.name}</div>
                {r.ok ? (
                  <div className="text-muted-foreground break-words">
                    <code className="rounded bg-muted px-1">{r.portraitNid}</code>
                    {r.replaced ? " · replaced in place" : " · new entry"}
                    {" · "}{r.atlasBuilt ? "atlas 128×112" : "static 96×80"}
                    {r.atlasBuilt && r.blinkOffset && r.smileOffset && (
                      <> · eyes ({r.blinkOffset.join(", ")}) mouth ({r.smileOffset.join(", ")})</>
                    )}
                    {typeof r.score === "number" && (
                      <> · {typeof r.previousScore === "number" ? `${r.previousScore}% → ` : ""}{r.score}%</>
                    )}
                  </div>
                ) : (
                  <div className="text-rose-500 break-words">{r.error}</div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {prep.finished && prep.skipped > 0 && (
        <p className="text-xs text-muted-foreground">
          {prep.skipped} character(s) already fit ≥ {prep.threshold}% — untouched.
        </p>
      )}

      <p className="text-[11px] leading-snug text-muted-foreground">
        The image comes from the local proxy; the atlas is built offline in this tab — keep it open.
        {prep.prologue && " The game has already launched: restart it to see the new faces."}
      </p>

      <div className="flex justify-end gap-2 border-t pt-3">
        {running ? (
          <Button variant="outline" onClick={onSkip}>
            <SkipForward className="mr-2 h-4 w-4" /> Skip remaining
          </Button>
        ) : (
          <Button onClick={onClose}>
            <Check className="mr-2 h-4 w-4" /> Done
          </Button>
        )}
      </div>
    </div>
  );
}

export default function ChapterGenerationModal({ nid, state, actions }: ChapterGenerationModalProps) {
  const { generatingChapterModalOpen, generationError, loadingAction, data, portraitPrep } = state;
  const {
    handleCloseGenerationError, handleRetryGeneration,
    handleSkipPortraitPrep, handleClosePortraitPrep,
  } = actions;

  const generationProgress = useGenerationProgress(
    nid,
    loadingAction === "generate" || loadingAction === "test" || loadingAction === "regenerate"
  );

  const effectiveError = generationError || generationProgress.error;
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

  const canClose = !!effectiveError || !!portraitPrep?.finished;

  return (
    <AnimatePresence>
      {generatingChapterModalOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-lg">
            {canClose && (
              <Button variant="ghost" size="icon" className="absolute right-4 top-4 z-[110]"
                onClick={effectiveError ? handleCloseGenerationError : handleClosePortraitPrep}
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
            ) : portraitPrep ? (
              <PortraitPrepPanel
                prep={portraitPrep}
                onSkip={handleSkipPortraitPrep}
                onClose={handleClosePortraitPrep}
              />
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