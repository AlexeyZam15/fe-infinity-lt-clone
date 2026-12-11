import { getCurrentLogger } from "@/lib/current-logger.ts";
import { getGameByNid, insertGame } from "@/db/games.ts";
import genAppearanceDossier from "@/ai/gen-appearance-dossier.ts";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

/**
 * POST /appearance-dossier { gameNid, unitNid, targetLanguage?, force? }
 * Генерирует (или возвращает закэшированное) досье внешности персонажа.
 * Язык перевода по умолчанию = язык лора (characterIdea_translated_lang).
 * Идемпотентно: при том же языке и force=false LLM не вызывается.
 */
export async function handleAppearanceDossier(req: Request): Promise<Response> {
  const logger = getCurrentLogger();

  if (req.method !== "POST") {
    return json({ success: false, error: "Method Not Allowed" }, 405);
  }

  let body: { gameNid?: string; unitNid?: string; targetLanguage?: string; force?: boolean } = {};
  try {
    body = await req.json();
  } catch (err) {
    return json({ success: false, error: `Invalid JSON body: ${String(err)}` }, 400);
  }

  const { gameNid, unitNid, force } = body;
  if (!gameNid || !unitNid) {
    return json({ success: false, error: "Missing gameNid or unitNid" }, 400);
  }

  try {
    const game = getGameByNid(gameNid);
    if (!game) return json({ success: false, error: "Game not found" }, 404);

    const character = game.characters.find(
      (c) => (c.unitData?.nid || c.characterIdea?.firstName) === unitNid
    );
    if (!character) return json({ success: false, error: "Character not found" }, 404);

    const targetLanguage =
      body.targetLanguage || character.characterIdea_translated_lang || undefined;

    // Кэш: досье уже есть на том же языке и не запрошен force — без LLM.
    if (
      !force &&
      character.appearanceDossier &&
      (character.appearanceDossier_lang ?? undefined) === (targetLanguage ?? undefined)
    ) {
      return json({
        success: true,
        cached: true,
        dossier: character.appearanceDossier,
        dossierTranslated: character.appearanceDossier_translated,
      });
    }

    const result = await genAppearanceDossier({
      characterIdea: character.characterIdea,
      worldName: game.worldSummary?.worldName,
      worldDescription: game.worldSummary?.description,
      tone: game.tone,
      targetLanguage,
    });

    character.appearanceDossier = result.dossier;
    character.appearanceDossier_translated = result.dossierTranslated;
    character.appearanceDossier_lang = result.lang;
    insertGame(game);

    logger.info(`[appearance-dossier] Generated dossier for ${unitNid} (lang=${result.lang ?? "en"})`);

    return json({
      success: true,
      cached: false,
      dossier: result.dossier,
      dossierTranslated: result.dossierTranslated,
    });
  } catch (err) {
    logger.error("appearance-dossier endpoint error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return json(
      { success: false, error: err instanceof Error ? err.message : String(err) },
      500
    );
  }
}