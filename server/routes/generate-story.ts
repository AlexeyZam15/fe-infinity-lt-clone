import genGameIdea from "@/ai/gen-game-idea.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

/**
 * Handle POST /generate-story
 * Returns a generated game idea with title, description, narrativeOverview, and tone.
 * If targetLanguage is provided, the LLM generates both English and translated versions in one request.
 */
export async function handleGenerateStory(req: Request): Promise<Response> {
  const logger = getCurrentLogger();

  try {
    const body = (await req.json()) as {
      tags?: string[];
      blurb?: string;
      feedback?: string;
      previousIdea?: {
        title: string;
        description: string;
        narrativeOverview?: string;
        tone: string;
        title_translated?: string;
        description_translated?: string;
        narrativeOverview_translated?: string;
        tone_translated?: string;
      };
      targetLanguage?: string;
    };
    const { tags, blurb, feedback, previousIdea, targetLanguage } = body;

    logger.info("generate-story: calling genGameIdea", {
      hasTags: !!tags,
      hasBlurb: !!blurb,
      hasFeedback: !!feedback,
      hasPreviousIdea: !!previousIdea,
      targetLanguage: targetLanguage || "none"
    });

    const idea = await genGameIdea({
      tags,
      blurb,
      feedback,
      previousIdea,
      targetLanguage
    });

    const shouldTranslate = targetLanguage &&
                            typeof targetLanguage === "string" &&
                            targetLanguage.trim() !== "" &&
                            targetLanguage !== "none" &&
                            targetLanguage !== "en";

    let title = idea.title;
    let description = idea.description;
    let narrativeOverview = idea.narrativeOverview || "";
    let tone = idea.tone;

    if (shouldTranslate) {
      title = idea.title_translated || idea.title;
      description = idea.description_translated || idea.description;
      narrativeOverview = idea.narrativeOverview_translated || idea.narrativeOverview || "";
      tone = idea.tone_translated || idea.tone;

      logger.info("generate-story: using translated versions", {
        targetLanguage,
        hasTranslatedTitle: !!idea.title_translated,
        hasTranslatedDescription: !!idea.description_translated,
        hasTranslatedNarrativeOverview: !!idea.narrativeOverview_translated,
        hasTranslatedTone: !!idea.tone_translated,
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        title,
        description,
        narrativeOverview,
        tone,
        originalTitle: idea.title,
        originalDescription: idea.description,
        originalNarrativeOverview: idea.narrativeOverview,
        originalTone: idea.tone,
        language: shouldTranslate ? targetLanguage : "en",
      }),
      {
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error("generate-story: error", { error: message });
    return new Response(
      JSON.stringify({ success: false, error: message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}