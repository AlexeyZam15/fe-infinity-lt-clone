import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

/**
 * 🆕 ГАРАНТИЯ СУЩЕСТВОВАНИЯ ПАРТИИ ПРОТАГОНИСТА.
 *
 * Баг: assembleLevel ставит level.party = protagonistNid (например "Gorgutz"),
 * но parties.json шаблона содержит только "Eirika". Ссылка ведёт в пустоту:
 *  - сайт помечает протагонистом Eirika (level.party не резолвится);
 *  - редактор LT при перезаписи проекта сбрасывает party на дефолтную Eirika
 *    (в дампе levels.json / units.json / classes.json имели одинаковый mtime —
 *    это перезапись редактором, а не сервером).
 *
 * Создаём партию с nid протагониста, клонируя существующую запись (чтобы
 * сохранить все поля схемы LT) и меняя только nid / name / leader.
 */
export async function appendParty({
  projectNameEndingInDotLtProj,
  partyNid,
  partyName,
  leaderNid,
}: {
  projectNameEndingInDotLtProj: string;
  partyNid: string;
  partyName?: string;
  leaderNid?: string;
}): Promise<void> {
  const logger = getCurrentLogger();

  if (!partyNid) return;

  const filePath = getPathWithinLtMaker(
    `${projectNameEndingInDotLtProj}/game_data/parties.json`
  );

  // deno-lint-ignore no-explicit-any
  let parties: any[] = [];
  try {
    const raw = await Deno.readTextFile(filePath);
    const parsed = JSON.parse(raw);
    parties = Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (!(err instanceof Deno.errors.NotFound)) {
      logger.warn("[append-party] Could not read parties.json — skipping", {
        error: err instanceof Error ? err.message : String(err),
      });
      return;
    }
  }

  if (parties.some((p) => p?.nid === partyNid)) {
    return; // партия уже есть — не трогаем пользовательские правки
  }

  const template = parties[0];
  const newParty = template
    ? { ...template, nid: partyNid }
    : { nid: partyNid };

  newParty.name = partyName ?? `${partyNid}'s Army`;
  if (leaderNid) newParty.leader = leaderNid;

  parties.push(newParty);

  try {
    const dir = filePath.substring(0, Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\")));
    if (dir) await Deno.mkdir(dir, { recursive: true });
    await Deno.writeTextFile(filePath, JSON.stringify(parties, null, 2));
    logger.info("[append-party] Created party for protagonist", {
      partyNid,
      leader: newParty.leader ?? null,
      clonedFrom: template?.nid ?? null,
    });
  } catch (err) {
    logger.error("[append-party] Failed to write parties.json", {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}