import { getCurrentLogger } from "@/lib/current-logger.ts";
import { getGameByNid, insertGame } from "@/db/games.ts";
import genAppearanceDossier from "@/ai/gen-appearance-dossier.ts";
import { normalizeAppearanceDossier } from "@/ai/build-portrait-prompt.ts";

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
 * 🆕 Промпт всегда пересчитывается детерминированно (без LLM) и сохраняется,
 * поэтому старые промпты автоматически лечатся при любом обращении —
 * Regenerate для смены промпта больше не нужен.
 * 🆕 Стиль промпта выводится из стилистики истории (tone + описание мира).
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
    const worldName = game.worldSummary?.worldName;

    const cachedOk =
      !force &&
      character.appearanceDossier &&
      (character.appearanceDossier_lang ?? undefined) === (targetLanguage ?? undefined);

    let dossier;
    let dossierTranslated;
    let lang;

    if (cachedOk) {
      dossier = character.appearanceDossier!;
      dossierTranslated = character.appearanceDossier_translated;
      lang = character.appearanceDossier_lang;
    } else {
      const result = await genAppearanceDossier({
        characterIdea: character.characterIdea,
        worldName,
        worldDescription: game.worldSummary?.description,
        tone: game.tone,
        targetLanguage,
      });
      dossier = result.dossier;
      dossierTranslated = result.dossierTranslated;
      lang = result.lang;
    }

    // 🆕 Авто-обновление промпта: пересчитываем из полей + стилистики истории и пишем в БД.
    dossier = normalizeAppearanceDossier(dossier, game.tone, worldName, game.worldSummary?.description);
    character.appearanceDossier = dossier;
    character.appearanceDossier_translated = dossierTranslated;
    character.appearanceDossier_lang = lang;
    insertGame(game);

    logger.info(`[appearance-dossier] dossier for ${unitNid} (lang=${lang ?? "en"}, cached=${!!cachedOk})`);
    return json({ success: true, cached: !!cachedOk, dossier, dossierTranslated });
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