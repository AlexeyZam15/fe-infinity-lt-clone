import {
  CardHeader,
  CardTitle,
  CardDescription
} from "@/components/ui/card";
import { DashedBorderCard } from "@/components/ui/dashed-border-card";
import { GlowCard } from "@/components/ui/glow-card";
import { Button } from "@/components/ui/button";
import apiCall from "@/lib/api-call";
import { getTitleImagePath } from "@/lib/asset-path";
import { Game } from "@/types/game";
import { Plus, Play, Loader2 } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BlurFade } from "@/components/magicui/blur-fade";
import { BLUR_FADE_DELAY } from "./constants";

export default function GamesGrid() {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [resumingNid, setResumingNid] = useState<string | null>(null);
  const imageRefs = useRef<Record<string, HTMLImageElement>>({});
  const navigate = useNavigate();

  const fetchGames = async () => {
    try {
      const response = await apiCall<{
        success: boolean;
        games: Game[];
        error?: string;
      }>("games", {
        retry: retryCount < 3,
        retryDelay: 100 * Math.pow(2, retryCount),
        maxRetries: 3
      });

      if (response.success && response.games) {
        setGames(response.games);
        setError(null);
      } else if (response.error) {
        setError(response.error);
      }
    } catch (err) {
      console.error("Error fetching games:", err);

      if (retryCount >= 2) {
        setError("Failed to fetch games");
      }

      setRetryCount(prev => prev + 1);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handleUserAssetLoaded = (event: Event) => {
      const { gameDirectory, path } = (event as CustomEvent).detail;

      if (imageRefs.current[gameDirectory]) {
        console.log(`[Games Grid] Updating image for ${gameDirectory} to ${path}`);
        const img = imageRefs.current[gameDirectory];
        img.src = path;

        if (img.style.display === 'none') {
          img.style.display = '';
        }
      }
    };

    window.addEventListener('user-asset-loaded', handleUserAssetLoaded);

    return () => {
      window.removeEventListener('user-asset-loaded', handleUserAssetLoaded);
    };
  }, []);

  useEffect(() => {
    const initialDelay = setTimeout(() => {
      fetchGames();
    }, 1500);

    const interval = setInterval(fetchGames, 5000);

    return () => {
      clearTimeout(initialDelay);
      clearInterval(interval);
    };
  }, []);

  const handleResumeGame = async (gameNid: string) => {
    setResumingNid(gameNid);
    try {
      const res = await apiCall<{ success: boolean; gameNid?: string; error?: string }>(
        "resume-game",
        {
          method: "POST",
          body: { gameNid },
        }
      );

      if (res.success && res.gameNid) {
        navigate(`/games/${res.gameNid}?new=true`);
      } else if (res.error) {
        console.error("Resume failed:", res.error);
        setResumingNid(null);
      }
    } catch (err) {
      console.error("Error resuming game:", err);
      setResumingNid(null);
    }
  };

  // ИСПРАВЛЕНО: Игра считается незавершенной, если в ней нет глав.
  // Наличие worldSummary больше не является обязательным условием.
  const isGameIncomplete = (game: Game): boolean => {
    return !game.chapters || game.chapters.length === 0;
  };

  if (loading) {
    return (
      <div className="grid w-full max-w-[600px] grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="invisible h-[240px]"></div>
        <div className="invisible h-[240px]"></div>
      </div>
    );
  }

  if (error) {
    return <div className="w-full text-center py-4 text-red-500">{error}</div>;
  }

  if (games.length === 0) {
    return (
      <div className="grid w-full max-w-[600px] grid-cols-1 gap-4 mx-auto">
        <BlurFade delay={BLUR_FADE_DELAY * 4}>
          <Link to="/create-story" className="cursor-pointer">
            <DashedBorderCard className="hover:bg-accent/20 transition-colors duration-200 flex items-center justify-center h-full">
              <div className="flex flex-col items-center justify-center py-8">
                <div className="rounded-full bg-primary/10 p-3 mb-2">
                  <Plus className="h-8 w-8 text-primary" />
                </div>
                <CardTitle className="text-center">Create New</CardTitle>
                <CardDescription className="text-center mt-2">
                  Start your first game adventure
                </CardDescription>
              </div>
            </DashedBorderCard>
          </Link>
        </BlurFade>
      </div>
    );
  }

  return (
    <div className="grid w-full max-w-[600px] grid-cols-1 gap-4 sm:grid-cols-2">
      {games.map((game, index) => {
        const incomplete = isGameIncomplete(game);
        const isResuming = resumingNid === game.nid;

        return (
          <BlurFade key={game.nid} delay={BLUR_FADE_DELAY * (index + 4)}>
            {incomplete ? (
              <div className="relative block">
                <GlowCard className="hover:bg-accent/50 transition-colors duration-200 overflow-hidden">
                  <div className="w-full aspect-[3/2] overflow-hidden bg-black/10 rounded-t-md">
                    <img
                      ref={el => {
                        if (el) imageRefs.current[game.directory] = el;
                      }}
                      src={getTitleImagePath(game.directory)}
                      alt={game.title}
                      className="w-full h-full object-cover opacity-60"
                      onError={(e) => {
                        console.error(`[Games Grid Image Error] Failed to load image for game: ${game.title}`, {
                          src: e.currentTarget.src,
                          gameDirectory: game.directory,
                          error: e
                        });
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                  <CardHeader className="py-3">
                    <CardTitle className="text-center">{game.title}</CardTitle>
                    <CardDescription className="text-center text-xs text-amber-500">
                      Incomplete — creation was interrupted
                    </CardDescription>
                  </CardHeader>
                  <div className="px-4 pb-4">
                    <Button
                      onClick={() => handleResumeGame(game.nid)}
                      disabled={isResuming}
                      className="w-full"
                      variant="default"
                    >
                      {isResuming ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Resuming...
                        </>
                      ) : (
                        <>
                          <Play className="mr-2 h-4 w-4" />
                          Continue Creation
                        </>
                      )}
                    </Button>
                  </div>
                </GlowCard>
              </div>
            ) : (
              <Link
                to={`/games/${game.nid}`}
                className="relative block"
              >
                <GlowCard className="hover:bg-accent/50 transition-colors duration-200 overflow-hidden">
                  <div className="w-full aspect-[3/2] overflow-hidden bg-black/10 rounded-t-md">
                    <img
                      ref={el => {
                        if (el) imageRefs.current[game.directory] = el;
                      }}
                      src={getTitleImagePath(game.directory)}
                      alt={game.title}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        console.error(`[Games Grid Image Error] Failed to load image for game: ${game.title}`, {
                          src: e.currentTarget.src,
                          gameDirectory: game.directory,
                          error: e
                        });
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                  <CardHeader className="py-3">
                    <CardTitle className="text-center">{game.title}</CardTitle>
                  </CardHeader>
                </GlowCard>
              </Link>
            )}
          </BlurFade>
        );
      })}

      {/* Create New Game Card */}
      <BlurFade delay={BLUR_FADE_DELAY * (games.length + 4)}>
        <Link to="/create-story" className="cursor-pointer">
          <DashedBorderCard className="hover:bg-accent/20 transition-colors duration-200 flex items-center justify-center h-full">
            <div className="flex flex-col items-center justify-center py-8">
              <div className="rounded-full bg-primary/10 p-3 mb-2">
                <Plus className="h-8 w-8 text-primary" />
              </div>
              <CardTitle className="text-center">Create New</CardTitle>
            </div>
          </DashedBorderCard>
        </Link>
      </BlurFade>
    </div>
  );
}