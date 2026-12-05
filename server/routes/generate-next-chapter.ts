import { createNextChapter, getChapterGenerationProgress } from "../create-next-chapter.ts";

export async function handleGenerateNextChapter(req: Request): Promise<Response> {
  try {
    const { projectName, targetLanguage } = await req.json();

    if (!projectName) {
      return new Response(
        JSON.stringify({ error: "projectName is required" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // Start generation in background
    createNextChapter(projectName, targetLanguage).catch((error) => {
      console.error("Error in createNextChapter:", error);
    });

    return new Response(
      JSON.stringify({ success: true, message: "Chapter generation started" }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : String(error) }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}

export async function handleGetGenerationProgress(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const gameNid = url.searchParams.get('gameNid');

  if (!gameNid) {
    return new Response(
      JSON.stringify({ error: "gameNid query parameter is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const progress = getChapterGenerationProgress().get(gameNid);

  if (!progress) {
    return new Response(
      JSON.stringify({ step: -1, message: "No generation in progress" }),
      { headers: { "Content-Type": "application/json" } }
    );
  }

  return new Response(
    JSON.stringify(progress),
    { headers: { "Content-Type": "application/json" } }
  );
}