import { getCurrentLogger } from "@/lib/current-logger.ts";
import translateLocale from "@/ai/translate-locale.ts";
import { getGameByNid, insertGame } from "@/db/games.ts";
import { translateCharacterLore } from "@/ai/translate-character-lore.ts";

export async function handleTranslateLocale(req: Request): Promise<Response> {
  const logger = getCurrentLogger();

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ success: false, message: "Method Not Allowed" }),
      { status: 405, headers: { "Content-Type": "application/json" } }
    );
  }

  // 🆕 batchSize убран: AI-функция чанкует по СИМВОЛАМ (maxBatchChars, 8000),
  // легаси-параметр «строк в батче» в её сигнатуре никогда не существовал.
  let body: { targetLocale?: string; directory?: string; gameNid?: string } = {};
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

  const { targetLocale, directory, gameNid } = body;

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
      directory,
      gameNid,
    });

    // 🆕 Перевод лора персонажей в БД (display-only копия characterIdea_translated).
    // Не зависит от успеха перевода событий/UI — отдельный шаг, не фатальный.
    let charactersTranslated = 0;
    if (gameNid) {
      try {
        const game = getGameByNid(gameNid);
        if (game && game.characters && game.characters.length > 0) {
          charactersTranslated = await translateCharacterLore(game.characters, targetLocale);
          if (charactersTranslated > 0) {
            insertGame(game);
          }
        }
      } catch (err) {
        logger.error("Character lore translation failed — continuing", {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return new Response(JSON.stringify({ ...result, charactersTranslated }), {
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
        charactersTranslated: 0,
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