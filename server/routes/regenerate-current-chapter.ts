import { getGameByNid, insertGame } from "@/db/games.ts";
import { createNextChapter, getChapterGenerationProgress } from "@/create-next-chapter.ts";
import { removeStubLevel } from "@/game-engine-io/write-chapter/remove-stub-level.ts";
import { removeStubEvent } from "@/game-engine-io/write-chapter/remove-stub-event.ts";
import { deleteSuspendSave } from "@/game-engine-io/delete-suspend-save.ts";
import { getCurrentLogger, setCurrentLogger } from "@/lib/current-logger.ts";
import { removeLastLevel } from "@/game-engine-io/write-chapter/remove-level.ts";
import { removeEventsByLevelNid } from "@/game-engine-io/write-chapter/remove-events.ts";
import runGame from "@/run-game.ts";
import { toFriendlyError } from "@/lib/friendly-error.ts";

/**
* 🆕 Откат ростера при перегенерации главы.
*
* Баг: chapters.pop() удалял главу, но её newCharacters оставались в
* game.characters. Следующая генерация добавляла их снова → ростер удваивался
* (16 записей на 8 юнитов), появлялись «призраки» вроде Krumpface и второй
* Gorgutz с другими статами.
*
* Удаляем ТОЛЬКО тех, кто больше нигде не используется: ни в оставшихся
* главах, ни на их картах. Портреты освобождаются, записи о смертях — тоже.
*/
function nidOf(c: {
  unitData?: { nid?: string };
  characterIdea?: { firstName?: string };
}): string {
  return c?.unitData?.nid ?? c?.characterIdea?.firstName ?? "";
}

export async function handleRegenerateCurrentChapter(req: Request): Promise<Response> {
  try {
    const { directory, gameNid, chapterPrompt, targetLanguage, nonlinear, autoPortraits } = await req.json();

    if (!directory || !gameNid) {
      return new Response(JSON.stringify({ success: false, error: "Missing directory or gameNid" }), {
        status: 400, headers: { "Content-Type": "application/json" },
      });
    }

    const existing = getGameByNid(gameNid);
    if (!existing || existing.chapters.length === 0) {
      return new Response(JSON.stringify({ success: false, error: "No chapter to regenerate" }), {
        status: 404, headers: { "Content-Type": "application/json" },
      });
    }

    setCurrentLogger({
      projectName: directory,
      chapterNumber: existing.chapters.length - 1,
    });
    const logger = getCurrentLogger();
    logger.info("Regenerating current chapter", {
      directory, gameNid, targetLanguage,
      nonlinear: nonlinear === true,
      autoPortraits: autoPortraits === true,
    });

    const lastChapter = existing.chapters[existing.chapters.length - 1];
    const levelNid = lastChapter.level.nid;

    await removeLastLevel({ projectNameEndingInDotLtProj: directory, gameNid });
    await removeEventsByLevelNid({ projectNameEndingInDotLtProj: directory, levelNid });
    existing.chapters.pop();

    // ============================================================
    // 🆕 Чистка ростера / портретов / смертей удалённой главы.
    // ============================================================
    const removedNids = new Set<string>(
      (lastChapter.newCharacters ?? []).map(nidOf).filter(Boolean)
    );

    const stillReferenced = new Set<string>();
    for (const ch of existing.chapters) {
      for (const c of ch.newCharacters ?? []) {
        const nid = nidOf(c);
        if (nid) stillReferenced.add(nid);
      }
      for (const u of ch.level?.units ?? []) {
        if (!u.generic && u.nid) stillReferenced.add(u.nid);
      }
    }

    const orphanNids = new Set(
      [...removedNids].filter((nid) => !stillReferenced.has(nid))
    );

    if (orphanNids.size > 0) {
      const before = existing.characters?.length ?? 0;
      const removedCharacters = (existing.characters ?? []).filter((c) =>
        orphanNids.has(nidOf(c))
      );
      existing.characters = (existing.characters ?? []).filter(
        (c) => !orphanNids.has(nidOf(c))
      );

      // Освобождаем портреты, которые больше никем не заняты.
      const freedPortraits = new Set(
        removedCharacters
          .map((c) => c.portraitMetadata?.originalName)
          .filter((p): p is string => !!p)
      );
      const keptPortraits = new Set(
        (existing.characters ?? [])
          .map((c) => c.portraitMetadata?.originalName)
          .filter((p): p is string => !!p)
      );
      existing.usedPortraits = (existing.usedPortraits ?? []).filter(
        (p) => !freedPortraits.has(p) || keptPortraits.has(p)
      );

      // Смерти удалённой главы не должны блокировать персонажей заново.
      existing.deadCharacters = (existing.deadCharacters ?? []).filter(
        (d) => !orphanNids.has(d?.name ?? "")
      );

      logger.info("Rolled back roster of the removed chapter", {
        gameNid,
        removed: [...orphanNids],
        charactersBefore: before,
        charactersAfter: existing.characters.length,
        freedPortraits: [...freedPortraits].filter((p) => !keptPortraits.has(p)),
      });
    }

    insertGame(existing);

    await removeStubLevel(directory);
    await removeStubEvent(directory);
    deleteSuspendSave();

    getChapterGenerationProgress().delete(gameNid);

    (async () => {
      try {
        await createNextChapter({
          projectNameEndingInDotLtProj: directory,
          gameNid,
          chapterPrompt,
          targetLanguage,
          nonlinear: nonlinear === true,
          autoPortraits: autoPortraits === true,
        });
        // 🆕 Когда включена авто-генерация портретов, игру запускает КЛИЕНТ —
        // после того, как соберёт атласы и назначит новые лица. Иначе игра
        // открывалась бы со старыми портретами ещё до конца прохода.
        if (autoPortraits === true) {
          logger.info("Game launch deferred to the client — portrait pass runs first", {
            gameNid, directory,
          });
        } else {
          runGame(directory);
        }
      } catch (err) {
        const logger = getCurrentLogger();
        const friendly = toFriendlyError(err);
        logger.error("Error regenerating chapter", {
          error: err instanceof Error ? err.message : err
        });
        getChapterGenerationProgress().set(gameNid, {
          step: -1,
          message: friendly
            ? `${friendly.title}: ${friendly.description}`
            : `Error: ${err instanceof Error ? err.message : "Failed to regenerate chapter"}`,
          error: true,
        });
      }
    })();

    return new Response(JSON.stringify({
      success: true,
      gameNid,
      message: "Regenerating current chapter"
    }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ success: false, error: msg }), {
      status: 500, headers: { "Content-Type": "application/json" },
    });
  }
}