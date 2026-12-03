import { BlurFade } from "@/components/magicui/blur-fade";
import { BLUR_FADE_DELAY } from "@/components/ui/constants";
import { getTitleImagePath } from "@/lib/asset-path";
import { useEffect, useRef } from "react";
import { GameDetailState } from "../types";

interface GameDetailHeaderProps {
  state: GameDetailState;
}

export default function GameDetailHeader({ state }: GameDetailHeaderProps) {
  const { data } = state;
  const titleImageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!data?.game?.directory) return;

    const handleUserAssetLoaded = (event: Event) => {
      const { gameDirectory, path } = (event as CustomEvent).detail;

      if (data.game?.directory === gameDirectory && titleImageRef.current) {
        console.log(
          `[Game Detail] Updating title image for ${gameDirectory} to ${path}`
        );
        const img = titleImageRef.current;
        img.src = path;

        if (img.style.display === "none") {
          img.style.display = "";
        }
      }
    };

    window.addEventListener("user-asset-loaded", handleUserAssetLoaded);

    return () => {
      window.removeEventListener("user-asset-loaded", handleUserAssetLoaded);
    };
  }, [data?.game?.directory]);

  if (!data?.game) return null;

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        {data.game?.directory && (
          <BlurFade delay={BLUR_FADE_DELAY}>
            <div className="md:col-span-1">
              <div className="rounded-md overflow-hidden shadow-lg">
                <img
                  ref={titleImageRef}
                  src={getTitleImagePath(data.game.directory)}
                  alt={`${data.game.title} title image`}
                  className="w-full aspect-[3/2] object-contain bg-black/10"
                  onError={(e) => {
                    const game = data.game;
                    if (!game) return;

                    console.error(
                      `[Title Image Error] Failed to load image for game: ${game.title}`,
                      {
                        src: e.currentTarget.src,
                        gameDirectory: game.directory,
                        isElectron:
                          typeof window !== "undefined" &&
                          !!(
                            window as Window & {
                              process?: { versions?: { electron?: string } };
                            }
                          )?.process?.versions?.electron,
                        error: e,
                      }
                    );
                    e.currentTarget.style.display = "none";
                  }}
                />
              </div>
            </div>
          </BlurFade>
        )}

        <BlurFade delay={BLUR_FADE_DELAY * 2}>
          <div className="md:col-span-2 flex flex-col justify-center">
            <h1 className="text-2xl font-bold mb-3">{data.game.title}</h1>
            <p className="mb-2">{data.game.description}</p>
            <p className="italic text-sm text-muted-foreground">
              Tone: {data.game.tone}
            </p>
          </div>
        </BlurFade>
      </div>

      {data.game.chapters.length > 0 && (
        <BlurFade delay={BLUR_FADE_DELAY * 3}>
          <>
            <div className="text-sm text-muted-foreground mb-1 uppercase tracking-wide">
              Current Chapter
            </div>
            <h2 className="text-xl font-semibold mb-4">
              {data.game.chapters.length === 1
                ? `Prologue: ${data.game.chapters[0].title}`
                : `Chapter ${data.game.chapters.length - 1}: ${
                    data.game.chapters[data.game.chapters.length - 1].title
                  }`}
            </h2>
          </>
        </BlurFade>
      )}
    </>
  );
}