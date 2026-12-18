"use client";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import apiCall from "@/lib/api-call";
import { GAME_IDEAS, GameIdea } from "@/lib/game-ideas";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, ChevronLeft, RefreshCw, Wand2, Languages } from "lucide-react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious
} from "@/components/ui/carousel";
import { GlowCard } from "@/components/ui/glow-card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast, Toaster } from "sonner";
import { BlurFade } from "@/components/magicui/blur-fade";
import { BLUR_FADE_DELAY } from "@/components/ui/constants";

const tagCategories = {
  genre: [
    "dark fantasy",
    "high fantasy",
    "political intrigue",
    "epic adventure",
    "war chronicle",
    "mystery"
  ],
  tone: [
    "lighthearted",
    "strategic",
    "romantic",
    "tragic",
    "comedic",
    "suspenseful"
  ],
  setting: [
    "kingdom",
    "empire",
    "wilderness",
    "coastal",
    "mountain",
    "islands"
  ]
};

const AVAILABLE_LOCALES = [
  { code: "none", name: "No translation (English only)" },
  { code: "ru", name: "Русский" },
  { code: "de", name: "Deutsch" },
  { code: "fr", name: "Français" },
  { code: "es", name: "Español" },
  { code: "ja", name: "日本語" },
  { code: "zh_CN", name: "中文" },
  { code: "pt_BR", name: "Português (BR)" },
];

// 🆕 Известные вселенные (подсказки в datalist). Пустое поле = автодетект
// по концепту на сервере; неизвестное имя уважается как custom-сеттинг.
const UNIVERSE_OPTIONS = [
  "Warhammer 40,000",
  "Warhammer Fantasy (the Old World)",
  "Warhammer: Age of Sigmar",
  "Fire Emblem",
  "Fallout",
  "Star Wars",
  "Star Trek",
  "Middle-earth (Tolkien)",
  "Cyberpunk",
  "Dungeons & Dragons",
  "Warcraft (Azeroth)",
  "Souls / Elden Ring",
  "Mass Effect",
  "Halo",
];

export default function CreateStoryPage() {
  const navigate = useNavigate();
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [blurb, setBlurb] = useState("");
  const [feedback, setFeedback] = useState("");
  const [generated, setGenerated] = useState<GameIdea | null>(null);
  // 🆕 Отдельное поле для narrativeOverview (длинный концепт)
  const [narrativeOverview, setNarrativeOverview] = useState<string>("");
  // 🆕 Канон вселенной/франшизы (опционально)
  const [universe, setUniverse] = useState<string>("");
  const [isTweakLoading, setIsTweakLoading] = useState(false);
  const [isCreateLoading, setIsCreateLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTweakOptions, setShowTweakOptions] = useState(false);
  const [isUserGenerated, setIsUserGenerated] = useState(false);
  const [selectedLocale, setSelectedLocale] = useState<string>("ru");

  const hasUserMadeChoices = selectedPreset !== null ||
    selectedTags.length > 0 ||
    blurb !== "" ||
    generated !== null;

  const targetLanguage =
    selectedLocale && selectedLocale !== "none" ? selectedLocale : undefined;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleReset = () => {
    setSelectedPreset(null);
    setSelectedTags([]);
    setBlurb("");
    setFeedback("");
    setGenerated(null);
    setNarrativeOverview("");  // 🆕
    setUniverse("");           // 🆕
    setError(null);
    setIsUserGenerated(false);
  };

  const handleGenerate = async () => {
    setError(null);
    setIsTweakLoading(true);
    try {
      const res = await apiCall<{
        success: boolean;
        title?: string;
        originalTitle?: string;
        description?: string;
        narrativeOverview?: string;  // 🆕
        tone?: string;
        error?: string;
      }>("generate-story", {
        method: "POST",
        body: {
          tags: selectedTags,
          blurb,
          targetLanguage,
        },
      });
      if (res.success && res.title && res.description && res.tone) {
        setGenerated({
          title: res.title,
          description: res.description,
          tone: res.tone,
          originalTitle: res.originalTitle || res.title,
        });
        setNarrativeOverview(res.narrativeOverview || "");  // 🆕
        setIsUserGenerated(true);
      } else {
        const errorMessage = res.error || "Failed to generate story";
        setError(errorMessage);
        toast.error("Failed to generate story", { description: errorMessage });
      }
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : "Unknown error";
      setError(errorMessage);
      toast.error("Error generating story", { description: errorMessage });
    } finally {
      setIsTweakLoading(false);
    }
  };

  const handleTweak = async () => {
    if (!generated) return;
    setError(null);
    setIsTweakLoading(true);
    try {
      const res = await apiCall<{
        success: boolean;
        title?: string;
        originalTitle?: string;
        description?: string;
        narrativeOverview?: string;  // 🆕
        tone?: string;
        error?: string;
      }>("generate-story", {
        method: "POST",
        body: {
          tags: selectedTags,
          blurb,
          feedback,
          previousIdea: {
            ...generated,
            narrativeOverview,  // 🆕 передаём текущий длинный концепт для сохранения
          },
          targetLanguage,
        },
      });
      if (res.success && res.title && res.description && res.tone) {
        setGenerated({
          title: res.title,
          description: res.description,
          tone: res.tone,
          originalTitle: res.originalTitle || generated.originalTitle || res.title,
        });
        setNarrativeOverview(res.narrativeOverview || narrativeOverview);  // 🆕
        setFeedback("");
      } else {
        const errorMessage = res.error || "Failed to tweak story";
        setError(errorMessage);
        toast.error("Failed to tweak story", { description: errorMessage });
      }
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : "Unknown error";
      setError(errorMessage);
      toast.error("Error tweaking story", { description: errorMessage });
    } finally {
      setIsTweakLoading(false);
    }
  };

  const handleCreateStory = async () => {
    if (!generated) return;
    setError(null);
    setIsCreateLoading(true);
    try {
      const generateCustomImage = localStorage.getItem("generateCustomImages") !== "false";

      const res = await apiCall<{
        success: boolean;
        gameId?: string;
        gameNid?: string;
        error?: string;
        message?: string;
      }>("create-game", {
        method: "POST",
        body: {
          title: generated.title,
          originalTitle: generated.originalTitle || generated.title,
          description: generated.description,
          narrativeOverview: narrativeOverview || undefined,  // 🆕
          universe: universe.trim() || undefined,             // 🆕 канон франшизы
          tone: generated.tone,
          generateCustomImage,
          targetLanguage,
        },
      });

      if (res.success && (res.gameId || res.gameNid)) {
        const gameIdentifier = res.gameId || res.gameNid;
        navigate(`/games/${gameIdentifier}?new=true`);
        const langLabel = targetLanguage
          ? ` Translating to: ${AVAILABLE_LOCALES.find((l) => l.code === targetLanguage)?.name || targetLanguage}.`
          : "";
        const universeLabel = universe.trim() ? ` Universe: ${universe.trim()}.` : "";
        toast.success(res.message || "Game creation started", {
          description: `Your game is being generated and will be ready shortly.${universeLabel}${langLabel}`
        });
      } else {
        const errorMessage = res.error || "Failed to create game";
        setError(errorMessage);
        setIsCreateLoading(false);
        toast.error("Failed to start game creation", { description: errorMessage });
      }
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : "Unknown error";
      setError(errorMessage);
      setIsCreateLoading(false);
      toast.error("Error creating game", { description: errorMessage });
    }
  };

  const handleSelectPreset = async (preset: GameIdea) => {
    setSelectedPreset(preset.title);
    setIsUserGenerated(false);
    // Пресеты не имеют narrativeOverview — сбрасываем его
    setNarrativeOverview("");  // 🆕

    if (!targetLanguage) {
      setGenerated({ ...preset, originalTitle: preset.originalTitle || preset.title });
      return;
    }

    setIsTweakLoading(true);
    try {
      const res = await apiCall<{
        success: boolean;
        title?: string;
        originalTitle?: string;
        description?: string;
        narrativeOverview?: string;  // 🆕
        tone?: string;
        error?: string;
      }>("generate-story", {
        method: "POST",
        body: {
          previousIdea: preset,
          targetLanguage,
        },
      });
      if (res.success && res.title && res.description && res.tone) {
        setGenerated({
          title: res.title,
          description: res.description,
          tone: res.tone,
          originalTitle: res.originalTitle || preset.title,
        });
        setNarrativeOverview(res.narrativeOverview || "");  // 🆕
      } else {
        setGenerated({ ...preset, originalTitle: preset.originalTitle || preset.title });
      }
    } catch {
      setGenerated({ ...preset, originalTitle: preset.originalTitle || preset.title });
    } finally {
      setIsTweakLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-6">
      <Toaster position="top-right" />

      <BlurFade>
        <div className="flex items-center justify-between mb-4">
          <Button
            variant="ghost"
            className="inline-flex items-center"
            onClick={() => navigate("/")}
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Back
          </Button>

          {hasUserMadeChoices && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      handleReset();
                      setIsUserGenerated(false);
                    }}
                    aria-label="Reset"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Reset</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>

        <header className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <h1 className="text-2xl font-bold">Create New Story</h1>

          <div className="flex items-center gap-2">
            <Languages className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            <label className="text-sm font-medium text-muted-foreground flex-shrink-0">
              Language:
            </label>
            <select
              value={selectedLocale}
              onChange={(e) => setSelectedLocale(e.target.value)}
              className="px-3 py-1.5 border rounded-md text-sm bg-background"
              disabled={isCreateLoading || isTweakLoading}
            >
              {AVAILABLE_LOCALES.map((locale) => (
                <option key={locale.code} value={locale.code}>
                  {locale.name}
                </option>
              ))}
            </select>
          </div>
        </header>
      </BlurFade>

      {!isUserGenerated && (
        <BlurFade delay={BLUR_FADE_DELAY * 2}>
          <section className="mb-8">
            <h2 className="text-lg font-semibold mb-4">Presets</h2>
            <div className="relative px-12">
              <Carousel
                opts={{ align: "start" }}
                className="w-full"
              >
                <CarouselContent className="-ml-4">
                  {GAME_IDEAS.map((p) => (
                    <CarouselItem key={p.title} className="pl-4 md:basis-1/2 lg:basis-1/3">
                      <div
                        className="cursor-pointer h-full p-1"
                        onClick={() => handleSelectPreset(p)}
                      >
                        <GlowCard className={selectedPreset === p.title ? "bg-muted" : ""}>
                          <h3 className="font-bold">{p.title}</h3>
                          <p className="text-sm mt-2">{p.description}</p>
                          <p className="mt-2 italic text-xs">Tone: {p.tone}</p>
                        </GlowCard>
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                <CarouselPrevious className="-left-10" />
                <CarouselNext className="-right-10" />
              </Carousel>
            </div>
          </section>
        </BlurFade>
      )}

      {generated && (
        <BlurFade delay={BLUR_FADE_DELAY * 3}>
          <section className="mt-8 max-w-4xl">
            <h2 className="text-lg font-semibold mb-2">Your Story Idea</h2>
            <div className="p-6 border rounded-lg space-y-4">
              <h3 className="font-bold text-xl">{generated.title}</h3>
              {generated.originalTitle && generated.originalTitle !== generated.title && (
                <p className="text-xs text-muted-foreground">Original: {generated.originalTitle}</p>
              )}
              <p className="mt-2">{generated.description}</p>
              <p className="mt-1 italic">Tone: {generated.tone}</p>

              {targetLanguage && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Displaying in: {AVAILABLE_LOCALES.find((l) => l.code === targetLanguage)?.name}
                </p>
              )}

              {/* 🆕 Universe / setting — канон франшизы для видов, каста и снаряги */}
              <div className="pt-4 border-t">
                <label className="block text-sm font-semibold mb-2">
                  Universe / setting (optional)
                </label>
                <input
                  list="universe-options"
                  value={universe}
                  onChange={(e) => setUniverse(e.target.value)}
                  placeholder="Warhammer 40,000 · Fallout · Middle-earth — leave empty to auto-detect"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  disabled={isCreateLoading}
                />
                <datalist id="universe-options">
                  {UNIVERSE_OPTIONS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
                <p className="text-xs text-muted-foreground mt-1">
                  Binds species biology, factions, ranks, currency, materials and gear across the whole game —
                  world, cast, shared race anatomy and portraits. Empty = detected from your concept.
                  The FE8 engine's classes and items stay vanilla either way.
                </p>
              </div>

              {/* 🆕 Narrative Overview — editable textarea */}
              <div className="pt-4 border-t">
                <label className="block text-sm font-semibold mb-2">
                  Story Overview (optional)
                </label>
                <Textarea
                  value={narrativeOverview}
                  onChange={(e) => setNarrativeOverview(e.target.value)}
                  placeholder="Full story concept: characters, arc, themes, setting, ending... This will be preserved as the game's canonical lore. Leave empty to let the AI decide during chapter generation."
                  className="w-full min-h-[160px] resize-y"
                  disabled={isCreateLoading}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  This detailed concept is saved to the game and used directly by the AI when generating chapters.
                </p>
              </div>

              <div className="mt-6 flex gap-4">
                <Button
                  variant="outline"
                  onClick={() => setShowTweakOptions(!showTweakOptions)}
                  className="flex-1"
                >
                  <Wand2 className="mr-2 h-4 w-4" />
                  {showTweakOptions ? "Hide Tweak Options" : "Tweak"}
                </Button>

                <Button
                  onClick={handleCreateStory}
                  disabled={isCreateLoading || isTweakLoading}
                  className="flex-1"
                >
                  {isCreateLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create Game
                </Button>
              </div>

              {showTweakOptions && (
                <div className="mt-6 border-t pt-6">
                  <h4 className="font-semibold mb-2">Feedback / Tweak</h4>
                  <Textarea
                    placeholder="Enter feedback about what you'd like to change..."
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    className="mb-4 w-full"
                  />
                  <Button onClick={handleTweak} disabled={isTweakLoading || isCreateLoading}>
                    {isTweakLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Apply Tweaks
                  </Button>
                  {error && <p className="text-red-500 mt-2">{error}</p>}
                </div>
              )}
            </div>
          </section>
        </BlurFade>
      )}

      {!generated && (
        <>
          <hr className="my-6" />
          <BlurFade delay={BLUR_FADE_DELAY * 3}>
            <section>
              <h2 className="text-lg font-semibold mb-2">Or, Create Your Own</h2>
              <p className="text-muted-foreground mb-6">
                Select tags from each category below to influence your story idea. You can choose multiple tags, a single tag, or no tags from any category—it's completely optional. Add a brief concept if you wish, then click "Generate Story." After the AI creates your idea, you can further tweak and refine it to your liking.
              </p>

              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-medium mb-2">Genre</h3>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {tagCategories.genre.map((tag) => (
                      <Button
                        key={tag}
                        size="sm"
                        variant={selectedTags.includes(tag) ? "secondary" : "outline"}
                        onClick={() => toggleTag(tag)}
                      >
                        {tag}
                      </Button>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-medium mb-2">Tone</h3>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {tagCategories.tone.map((tag) => (
                      <Button
                        key={tag}
                        size="sm"
                        variant={selectedTags.includes(tag) ? "secondary" : "outline"}
                        onClick={() => toggleTag(tag)}
                      >
                        {tag}
                      </Button>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-medium mb-2">Setting</h3>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {tagCategories.setting.map((tag) => (
                      <Button
                        key={tag}
                        size="sm"
                        variant={selectedTags.includes(tag) ? "secondary" : "outline"}
                        onClick={() => toggleTag(tag)}
                      >
                        {tag}
                      </Button>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-medium mb-2">Concept (Optional)</h3>
                  <Textarea
                    placeholder="Describe your story concept in a few words..."
                    value={blurb}
                    onChange={(e) => setBlurb(e.target.value)}
                    className="mb-4 w-full md:w-1/2"
                  />
                </div>

                <div className="flex gap-2">
                  <Button onClick={handleGenerate} disabled={isTweakLoading}>
                    {isTweakLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Generate Story{targetLanguage ? ` (in ${AVAILABLE_LOCALES.find((l) => l.code === targetLanguage)?.name})` : ""}
                  </Button>
                </div>

                {error && <p className="text-red-500 mt-2">{error}</p>}
              </div>
            </section>
          </BlurFade>
        </>
      )}
    </div>
  );
}