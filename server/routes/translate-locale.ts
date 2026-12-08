import { getCurrentLogger } from "@/lib/current-logger.ts";
import translateLocale from "@/ai/translate-locale.ts";

export async function handleTranslateLocale(req: Request): Promise<Response> {
  const logger = getCurrentLogger();

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ success: false, message: "Method Not Allowed" }),
      { status: 405, headers: { "Content-Type": "application/json" } }
    );
  }

  let body: { targetLocale?: string; batchSize?: number; directory?: string; gameNid?: string } = {};
  try {
    body = await req.json();
  } catch (err) {
    return new Response(
      JSON.stringify({
        success: false,
        message: `Invalid JSON body: ${String(err)}`,
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const { targetLocale, batchSize, directory, gameNid } = body;

  if (!targetLocale || typeof targetLocale !== "string") {
    return new Response(
      JSON.stringify({
        success: false,
        message: "Missing or invalid 'targetLocale' in request body. Expected e.g. 'ru', 'de_DE', 'fr_FR'.",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  logger.info(`Received translate-locale request for: ${targetLocale}, directory: ${directory ?? "N/A"}`);

  try {
    const result = await translateLocale({
      targetLocale,
      batchSize: typeof batchSize === "number" ? batchSize : 30,
      directory,
      gameNid,
    });

    return new Response(JSON.stringify(result), {
      status: result.success ? 200 : 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (error) {
    logger.error("translate-locale endpoint error:", { error });
    return new Response(
      JSON.stringify({
        success: false,
        message: `Internal Server Error: ${String(error)}`,
        translatedCount: 0,
        poFilePath: null,
        eventsTranslated: 0,
      }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  }
}