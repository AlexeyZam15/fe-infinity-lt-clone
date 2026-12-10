import { getPathWithinLtMaker } from "@/file-io/get-path-within-lt-maker.ts";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { allPortraitOptions } from "@/portrait-processing/all-portrait-options.ts";
import type { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";

// ============================================================================
// GET /game-roster?directory=_x.ltproj
//
// Отдаёт клиенту "ростер" проекта для расширенных карточек юнитов:
//   - units:    полный units.json (UnitData[]) — статы, wexp, предметы, desc
//   - classes:  classes.json, урезанный до полей, нужных UI
//   - portraits: индекс PortraitMetadata ПО ФАКТИЧЕСКИМ portrait_nid из units.json
//
// Зачем portraits: в БД character.portraitMetadata — снапшот на момент генерации.
// Если портрет потом переназначили (редактор / repair / monster-portraits),
// units.json обновляется, а БД нет → сайт показывал лицо орка с метаданными
// старого человеческого портрета. Клиент гидратирует персонажей этим индексом,
// и Appearance всегда описывает ТО лицо, которое реально показывается.
// ============================================================================

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function readJsonSafe<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await Deno.readTextFile(path)) as T;
  } catch {
    return fallback;
  }
}

// ============================================================================
// Индекс метаданных портретов: checkpoint (runtime, включая кастомные/monster
// портреты) + all-portrait-options.ts (источник правды — перекрывает checkpoint).
// Строится один раз на процесс (сервер --watch перезапускается при правках).
// ============================================================================
let portraitMetaCache: Map<string, PortraitMetadata> | null = null;

async function getPortraitMetadataIndex(): Promise<Map<string, PortraitMetadata>> {
  if (portraitMetaCache) return portraitMetaCache;
  const map = new Map<string, PortraitMetadata>();

  // 1) Runtime-checkpoint: может содержать портреты, которых нет в TS-источнике
  try {
    const raw = JSON.parse(
      await Deno.readTextFile(
        getPathWithinServer("data/portrait-checkpoints/portrait-metadata.json"),
      ),
    );
    // deno-lint-ignore no-explicit-any
    const entries: any[] = Array.isArray(raw) ? raw : Object.values(raw ?? {});
    for (const m of entries) {
      if (m?.originalName) map.set(String(m.originalName), m as PortraitMetadata);
    }
  } catch {
    // checkpoint отсутствует/битый — не фатально, есть TS-источник
  }

  // 2) Источник правды перекрывает checkpoint
  for (const m of allPortraitOptions) {
    if (m?.originalName) map.set(m.originalName, m);
  }

  portraitMetaCache = map;
  return map;
}

export async function handleGetGameRoster(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const directory = url.searchParams.get("directory") ?? "";

    // Защита от traversal: только имя проекта вида *.ltproj
    if (
      !directory ||
      !directory.endsWith(".ltproj") ||
      directory.includes("..") ||
      directory.includes("/") ||
      directory.includes("\\")
    ) {
      return jsonResponse(
        { success: false, error: "Invalid or missing directory parameter" },
        400,
      );
    }

    const unitsRaw = await readJsonSafe<unknown[]>(
      getPathWithinLtMaker(`${directory}/game_data/units.json`),
      [],
    );
    const classesRaw = await readJsonSafe<Record<string, unknown>[]>(
      getPathWithinLtMaker(`${directory}/game_data/classes.json`),
      [],
    );

    const classes = (Array.isArray(classesRaw) ? classesRaw : []).map(
      // deno-lint-ignore no-explicit-any
      (c: any) => ({
        nid: c?.nid,
        name: c?.name ?? c?.nid,
        desc: c?.desc ?? "",
        tier: c?.tier ?? 1,
        movement_group: c?.movement_group ?? null,
        max_level: c?.max_level ?? 20,
        bases: c?.bases ?? {},
        growths: c?.growths ?? {},
        max_stats: c?.max_stats ?? {},
        wexp_gain: c?.wexp_gain ?? {},
        learned_skills: c?.learned_skills ?? [],
        promotes_from: c?.promotes_from ?? null,
        turns_into: c?.turns_into ?? [],
        tags: c?.tags ?? [],
        icon_nid: c?.icon_nid ?? null,
        icon_index: c?.icon_index ?? [0, 0],
      }),
    ).filter((c) => typeof c.nid === "string");

    // 🆕 Метаданные только для портретов, реально используемых в units.json
    // (небольшой ответ вместо всего индекса на ~200 портретов)
    const units = Array.isArray(unitsRaw) ? unitsRaw : [];
    const metaIndex = await getPortraitMetadataIndex();
    const portraits: Record<string, PortraitMetadata> = {};
    for (const u of units) {
      // deno-lint-ignore no-explicit-any
      const unit = u as any;
      const nid = typeof unit?.portrait_nid === "string" && unit.portrait_nid
        ? unit.portrait_nid
        : typeof unit?.nid === "string" ? unit.nid : null;
      if (!nid || portraits[nid]) continue;
      const meta = metaIndex.get(nid);
      if (meta) portraits[nid] = meta;
    }

    return jsonResponse({ success: true, units, classes, portraits });
  } catch (error) {
    console.error("[game-roster] Error:", error);
    return jsonResponse({ success: false, error: String(error) }, 500);
  }
}

export { handleGetGameRoster as default };