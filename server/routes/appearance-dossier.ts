import { getCurrentLogger } from "@/lib/current-logger.ts";
import { getGameByNid, insertGame } from "@/db/games.ts";
import genAppearanceDossier, {
  refreshDossierSnapshot,
  translateDossierFields,
  speciesTraitsFromCanon,
} from "@/ai/gen-appearance-dossier.ts";
import { ensureRaceDossier } from "@/ai/gen-race-dossier.ts";
import { raceKeyOf } from "@/ai/race-dossier-store.ts";
import { buildPortraitPrompt, promptContextForCharacter } from "@/ai/build-portrait-prompt.ts";
import { inferRaceForCharacter } from "@/ai/infer-race.ts";
import { resolveUniverse, universeLabel } from "@/ai/universe-canon.ts";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

function clean(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

/**
 * POST /appearance-dossier
 *   { gameNid, unitNid, targetLanguage?, force?, reroll?, forceRace? }
 *
 * 🆕 v20.3 + UNIVERSE CANON: внешность — случайный ролл, раса — общий канон
 * (франшизный), выражение — блок библиотеки, промпт — блочный (бюст 4:3).
 *   • нет снапшота            → новый ролл (LLM);
 *   • force / reroll = true   → НОВЫЙ ролл с нуля (раса sticky), seed новый;
 *   • снапшот + тот же язык   → отдаём как есть + выравнивание raceTraits;
 *   • снапшот + другой язык   → только перевод снапшота, лицо НЕ меняется;
 *   • forceRace = true        → новый ОБЩИЙ канон анатомии расы и применение
 *                               его ко ВСЕМ персонажам этой расы в игре.
 *
 * 🆕 Вселенная берётся из game.worldSummary.universe (или детектится по лору)
 * и пробрасывается в канон расы и в ролл; при отсутствии — бэкфиллится в БД.
 *
 * Ответ: { success, cached, rerolled, seed?, universe?, dossier,
 *          dossierTranslated, speciesCanon?, speciesUpdated?, raceBackfilled }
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
    reroll?: boolean;
    forceRace?: boolean;
  } = {};
  try {
    body = await req.json();
  } catch (err) {
    return json({ success: false, error: `Invalid JSON body: ${String(err)}` }, 400);
  }

  const { gameNid, unitNid } = body;
  if (!gameNid || !unitNid) {
    return json({ success: false, error: "Missing gameNid or unitNid" }, 400);
  }

  const wantReroll = !!(body.force || body.reroll);
  const wantSpecies = !!body.forceRace;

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

    let dirty = false;
    let cached = false;
    let seed: string | undefined;
    let raceBackfilled = false;
    let speciesUpdated = 0;
    let speciesCanon: { race: string; anatomy: string; translated?: string } | undefined;

    // 🆕 Канон вселенной + lazy-бэкфилл для старых игр (без LLM).
    const universe = resolveUniverse(
      game.worldSummary?.universe,
      game.narrativeOverview,
      worldName,
      worldDescription,
      game.tone,
    );
    if (game.worldSummary && universe && !game.worldSummary.universe) {
      game.worldSummary = { ...game.worldSummary, universe: universe.label };
      dirty = true;
      logger.info("Universe canon backfilled for game", {
        gameNid, universe: universe.label,
      });
    }

    // ========================================================================
    // ОБЩИЙ КАНОН РАСЫ: перегенерация + применение ко всем её персонажам.
    // ========================================================================
    if (wantSpecies) {
      const raceName = clean(character.appearanceDossier?.race) ||
        clean(inferRaceForCharacter(
          character.characterIdea,
          character.appearanceDossier ?? null,
          character.unitData?.desc,
        ));
      if (!raceName) {
        return json({
          success: false,
          error: "Race is unknown for this character — the lore names no species. Re-roll the look first.",
        }, 400);
      }

      const entry = await ensureRaceDossier({
        gameNid,
        race: raceName,
        worldName,
        worldDescription,
        tone: game.tone,
        targetLanguage,
        force: true,
        universe: universe?.label,
      });
      if (!entry) {
        return json({ success: false, error: "Species canon generation failed" }, 502);
      }

      const traits = speciesTraitsFromCanon(entry.dossier);
      const key = raceKeyOf(raceName);
      for (const c of game.characters) {
        const d = c.appearanceDossier;
        if (!d) continue;
        if (raceKeyOf(d.race) !== key) continue;
        d.raceTraits = traits;
        if (entry.translated?.anatomy) {
          c.appearanceDossier_translated = {
            ...(c.appearanceDossier_translated ?? {}),
            raceTraits: entry.translated.anatomy,
          };
        }
        d.portraitPrompt = buildPortraitPrompt(d, {
          ...promptContextForCharacter(c, game),
          race: d.race,
        });
        speciesUpdated++;
      }

      speciesCanon = { race: entry.race, anatomy: traits, translated: entry.translated?.anatomy };
      dirty = true;
      logger.info(
        `[appearance-dossier] species canon "${entry.race}" regenerated → applied to ${speciesUpdated} character(s) of ${gameNid} (universe=${universeLabel(universe)})`,
      );
    }

    const snapshot = character.appearanceDossier;

    if (snapshot && !wantReroll) {
      // Снапшот живёт до следующего ролла: раса/канон/промпт, LLM не дёргаем.
      const refresh = await refreshDossierSnapshot({
        dossier: snapshot,
        characterIdea: character.characterIdea,
        unitDesc: character.unitData?.desc,
        gameNid,
        worldName,
        worldDescription,
        tone: game.tone,
        targetLanguage,
      });
      character.appearanceDossier = refresh.dossier;
      if (refresh.translatedPatch) {
        character.appearanceDossier_translated = {
          ...(character.appearanceDossier_translated ?? {}),
          ...refresh.translatedPatch,
        };
      }
      raceBackfilled = refresh.changed;
      dirty = dirty || refresh.changed;
      cached = true;

      // Смена языка = перевод того же лица, а не новый ролл.
      const haveLang = character.appearanceDossier_lang ?? undefined;
      if ((targetLanguage ?? undefined) !== haveLang) {
        try {
          const translated = await translateDossierFields(refresh.dossier, targetLanguage);
          character.appearanceDossier_translated = translated;
          character.appearanceDossier_lang = targetLanguage;
          dirty = true;
        } catch (err) {
          logger.error("Appearance dossier translation failed — keeping previous display copy", {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    } else {
      // 🎲 Новый случайный ролл. Прошлое досье НЕ подаётся; имя расы — sticky.
      const result = await genAppearanceDossier({
        characterIdea: character.characterIdea,
        unitDesc: character.unitData?.desc,
        worldName,
        worldDescription,
        tone: game.tone,
        targetLanguage,
        gameNid,
        knownRace: snapshot?.race,
        universe: universe?.label,
      });
      character.appearanceDossier = result.dossier;
      character.appearanceDossier_translated = result.dossierTranslated;
      character.appearanceDossier_lang = result.lang;
      seed = result.seed;
      dirty = true;
    }

    if (dirty) insertGame(game);

    const dossier = character.appearanceDossier!;
    logger.info(
      `[appearance-dossier] ${unitNid}: ${wantReroll ? "rerolled" : cached ? "snapshot" : "rolled"} (lang=${character.appearanceDossier_lang ?? "en"}, race=${dossier.race || "—"}, universe=${universeLabel(universe)}${seed ? `, seed=${seed}` : ""})`,
    );

    return json({
      success: true,
      cached,
      rerolled: wantReroll,
      seed,
      universe: universe?.label,
      dossier,
      dossierTranslated: character.appearanceDossier_translated,
      speciesCanon,
      speciesUpdated,
      raceBackfilled,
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