import { getCurrentLogger } from "@/lib/current-logger.ts";
import { getGameByNid, insertGame } from "@/db/games.ts";
import genAppearanceDossier, { backfillDossierRace } from "@/ai/gen-appearance-dossier.ts";
import { getCachedRaceEntry } from "@/ai/race-dossier-store.ts";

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
 * POST /appearance-dossier { gameNid, unitNid, targetLanguage?, force?, forceRace? }
 *
 * 🆕 Волна 12: помимо досье персонажа генерируется/берётся из кэша ВИДОВОЙ
 * канон расы (один на мир+расу) — он входит в промпт блоком RACE: и приходит
 * клиенту как raceDossier / raceDossierTranslated.
 *
 * 🆕 ЛЕНИВАЯ ДОЗАЛИВКА: если досье старое (11 полей, без race), раса выводится
 * из лора детерминированно и канон догенерируется БЕЗ перегенерации остальных
 * полей — лицо/одежда/палитра персонажа не меняются.
 *
 * force=true    — перегенерировать досье персонажа (LLM, все 14 полей);
 * forceRace=true — перегенерировать видовой канон расы (LLM, 1 вызов на расу).
 */
export async function handleAppearanceDossier(req: Request): Promise<Response> {
  const logger = getCurrentLogger();
  if (req.method !== "POST") {
    return json({ success: false, error: "Method Not Allowed" }, 405);
  }

  let body: {
    gameNid?: string;
    unitNid?: string;
    targetLanguage?: string;
    force?: boolean;
    forceRace?: boolean;
  } = {};
  try {
    body = await req.json();
  } catch (err) {
    return json({ success: false, error: `Invalid JSON body: ${String(err)}` }, 400);
  }

  const { gameNid, unitNid, force, forceRace } = body;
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
    const worldDescription = game.worldSummary?.description;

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
      // Известный канон расы этого персонажа (если есть) — чтобы перегенерация
      // досье не спорила с видовым каноном мира.
      const knownRace = character.appearanceDossier?.race;
      const raceCanon = knownRace ? getCachedRaceEntry(gameNid, knownRace)?.dossier : undefined;

      const result = await genAppearanceDossier({
        characterIdea: character.characterIdea,
        worldName,
        worldDescription,
        tone: game.tone,
        targetLanguage,
        gameNid,
        raceCanon,
      });
      dossier = result.dossier;
      dossierTranslated = result.dossierTranslated;
      lang = result.lang;
    }

    // 🆕 Дозаливка расы + видовой канон + пересборка промпта (идемпотентно).
    const backfill = await backfillDossierRace({
      dossier,
      characterIdea: character.characterIdea,
      unitDesc: character.unitData?.desc,
      gameNid,
      worldName,
      worldDescription,
      tone: game.tone,
      targetLanguage,
      forceRace: !!forceRace,
    });
    dossier = backfill.dossier;
    if (backfill.translatedPatch) {
      dossierTranslated = { ...(dossierTranslated ?? {}), ...backfill.translatedPatch };
    }

    character.appearanceDossier = dossier;
    character.appearanceDossier_translated = dossierTranslated;
    character.appearanceDossier_lang = lang;
    insertGame(game);

    logger.info(
      `[appearance-dossier] dossier for ${unitNid} (lang=${lang ?? "en"}, cached=${!!cachedOk}, race=${backfill.raceEntry?.race ?? dossier.race ?? "—"}, backfilled=${backfill.changed})`,
    );
    return json({
      success: true,
      cached: !!cachedOk,
      dossier,
      dossierTranslated,
      raceDossier: backfill.raceEntry?.dossier,
      raceDossierTranslated: backfill.raceEntry?.translated,
      raceBackfilled: backfill.changed,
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