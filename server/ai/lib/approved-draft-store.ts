import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

/**
 * Хранилище УТВЕРЖДЁННОГО драфта главы + концепта кампании.
 *
 * Лечит двойной драфт: ревью сохраняет ChapterIdea целиком, genChapter берёт
 * её как есть, если blueprint не редактировался. Здесь же лежит
 * narrativeOverview — постоянный blueprint кампании, чтобы концепт не
 * приходилось повторять на каждой главе.
 */

const SERVER_DIR = fileURLToPath(new URL("../../", import.meta.url));
const STORE_DIR = join(SERVER_DIR, "data", "approved-drafts");
const TTL_MS = 24 * 60 * 60 * 1000;

export interface ApprovedDraft {
  projectName: string;
  chapterNumber: number;
  idea: ChapterIdea;
  draftTextOriginal: string;
  draftText: string;
  /** 🆕 Полный концепт кампании (game.narrativeOverview). */
  narrativeOverview?: string;
  savedAt: string;
}

function warn(message: string, data?: unknown): void {
  try {
    const logger = getCurrentLogger();
    if (logger && typeof logger.warn === "function") {
      logger.warn(message, data as Record<string, unknown>);
      return;
    }
  } catch { /* логгер может быть не инициализирован */ }
  console.warn(message, data ?? "");
}

function storePath(projectName: string, chapterNumber: number): string {
  const key = `${projectName.replace(/[^\w.-]/g, "_")}-${chapterNumber}`;
  return join(STORE_DIR, `${key}.json`);
}

export async function saveApprovedDraft(draft: ApprovedDraft): Promise<void> {
  try {
    await Deno.mkdir(STORE_DIR, { recursive: true });
    await Deno.writeTextFile(
      storePath(draft.projectName, draft.chapterNumber),
      JSON.stringify(draft, null, 2)
    );
  } catch (err) {
    warn("[approved-draft] Failed to save approved draft", {
      error: err instanceof Error ? err.message : String(err),
      projectName: draft.projectName,
      chapterNumber: draft.chapterNumber,
    });
  }
}

export async function loadApprovedDraft(
  projectName: string,
  chapterNumber: number
): Promise<ApprovedDraft | null> {
  try {
    const raw = await Deno.readTextFile(storePath(projectName, chapterNumber));
    const parsed = JSON.parse(raw) as ApprovedDraft;
    if (!parsed?.idea?.boss?.firstName) return null;
    const age = Date.now() - new Date(parsed.savedAt).getTime();
    if (!Number.isFinite(age) || age > TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** 🆕 Концепт кампании для fallback-драфта (когда blueprint правили руками). */
export async function loadCampaignConcept(
  projectName: string,
  chapterNumber: number
): Promise<string | undefined> {
  const draft = await loadApprovedDraft(projectName, chapterNumber);
  return draft?.narrativeOverview?.trim() || undefined;
}

export async function clearApprovedDraft(
  projectName: string,
  chapterNumber: number
): Promise<void> {
  try {
    await Deno.remove(storePath(projectName, chapterNumber));
  } catch { /* файла нет — ок */ }
}

export function matchesBlueprint(draft: ApprovedDraft, chapterPrompt?: string): boolean {
  const prompt = (chapterPrompt ?? "").trim();
  if (!prompt) return false;
  return (
    prompt === (draft.draftTextOriginal ?? "").trim() ||
    prompt === (draft.draftText ?? "").trim()
  );
}

export async function resolveApprovedIdea({
  projectName,
  chapterNumber,
  chapterPrompt,
  explicitIdea,
}: {
  projectName?: string;
  chapterNumber: number;
  chapterPrompt?: string;
  explicitIdea?: ChapterIdea;
}): Promise<{ idea: ChapterIdea; source: "explicit" | "store" } | null> {
  if (explicitIdea?.boss?.firstName) return { idea: explicitIdea, source: "explicit" };
  if (!projectName) return null;

  const draft = await loadApprovedDraft(projectName, chapterNumber);
  if (!draft) return null;

  if (!matchesBlueprint(draft, chapterPrompt)) {
    try {
      getCurrentLogger()?.info(
        "[approved-draft] Blueprint was edited by the user — re-drafting from text",
        { projectName, chapterNumber }
      );
    } catch { /* noop */ }
    return null;
  }

  return { idea: draft.idea, source: "store" };
}