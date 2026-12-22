import { handlePing } from "@/routes/ping.ts";
import { handleCreateGame } from "@/routes/create-game.ts";
import { Context } from "https://deno.land/x/oak@v12.6.1/context.ts";
import { Status } from "https://deno.land/std@0.192.0/http/http_status.ts";
import { setApiKey } from "@/lib/api-key-manager.ts";
import {
  handleGetMapsList,
  handleGetTerrainGrid,
  handleUnitPlacement,
} from "@/routes/test-unit-placement.ts";
import { handleTranslateLocale } from "@/routes/translate-locale.ts";
import { handleTranslateJson } from "@/routes/translate-json.ts";
// 🆕 Прогрев пикера переехал в server.ts (после serve()): top-level вызов на
// импорте модулей конкурировал с инициализацией БД/библиотеки и ловил таймаут.
import { handleNativePortraitPick } from "@/lib/native-portrait-picker.ts";
// 🆕 ГОРЯЧИЕ роуты страницы игры — СТАТИЧЕСКИЕ импорты.
// Deno 2.9.8: конкурентные динамические import() с пересекающимися графами
// (game-roster + portrait-match летят одновременно при монтировании панели)
// роняют рантайм с паникой module map «RefCell already borrowed».
// Статический импорт строит граф один раз при старте — ре-ентранса нет.
import { handleGetGameRoster } from "@/routes/get-game-roster.ts";
import {
  handlePortraitMatch,
  handlePortraitMatchGet,
  handlePortraitMatchRecord,
  handlePortraitMatchScoreChapter,
} from "@/routes/portrait-match.ts";

async function processApiKeys(ctx: Context, next: () => Promise<unknown>) {
  try {
    if (ctx.request.method === "POST" || ctx.request.method === "PUT") {
      const body = await ctx.request.body().value;
      if (body && typeof body === "object") {
        if (body.openaiApiKey && typeof body.openaiApiKey === "string") {
          setApiKey(body.openaiApiKey);
          delete body.openaiApiKey;
        }
        if (body.anthropicApiKey && typeof body.anthropicApiKey === "string") {
          setApiKey(body.anthropicApiKey);
          delete body.anthropicApiKey;
        }
      }
    }
  } catch (error) {
    console.error("Error processing API keys:", error);
  }
  await next();
}

function handleHealthCheck(): Response {
  return new Response(JSON.stringify({ status: "ok" }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);

  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      },
    });
  }

  if (req.method === "GET" || req.method === "HEAD") {
    try {
      const openaiApiKey = url.searchParams.get("openaiApiKey");
      if (openaiApiKey) {
        if (openaiApiKey.trim() === "") setApiKey("");
        else setApiKey(openaiApiKey);
        url.searchParams.delete("openaiApiKey");
      }
    } catch (error) {
      console.error("Error processing API key from query parameters:", error);
    }
  }

  if (req.method === "POST" || req.method === "PUT") {
    try {
      const reqClone = req.clone();
      const contentType = req.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        const body = await reqClone.json();
        if (body && typeof body === "object" && "openaiApiKey" in body) {
          const openaiApiKey = body.openaiApiKey;
          if (typeof openaiApiKey === "string") {
            if (openaiApiKey.trim() === "") setApiKey("");
            else setApiKey(openaiApiKey);
          }
        }
      }
    } catch (error) {
      console.error("Error processing API key:", error);
    }
  }

  let response: Response;

  if (req.method === "GET" && url.pathname === "/health") {
    response = handleHealthCheck();
  } else if (req.method === "GET" && url.pathname === "/test-unit-placement/maps") {
    response = await handleGetMapsList(req);
  } else if (req.method === "GET" && url.pathname.startsWith("/test-unit-placement/terrain/")) {
    response = await handleGetTerrainGrid(req);
  } else if (req.method === "POST" && url.pathname === "/test-unit-placement/unit-placement") {
    response = await handleUnitPlacement(req);
  } else if (req.method === "GET" && url.pathname === "/ping") {
    response = await handlePing();
  } else if (req.method === "GET" && url.pathname === "/check-update") {
    const { handleCheckUpdate } = await import("./check-update.ts");
    response = await handleCheckUpdate(req);
  } else if (req.method === "GET" && url.pathname === "/games") {
    const { handleListGames } = await import("./list-games.ts");
    response = await handleListGames(req);
  } else if (req.method === "GET" && /^\/games\/[^/]+$/.test(url.pathname)) {
    const { handleGetGame } = await import("./get-game.ts");
    response = await handleGetGame(req);
  } else if (req.method === "GET" && url.pathname === "/game-roster") {
    // 🆕 статический импорт (см. шапку) — без динамического import() в рантайме
    response = await handleGetGameRoster(req);
  } else if (req.method === "GET" && url.pathname === "/test-similarity-search") {
    const { handleTestSimilaritySearch } = await import("./test-similarity-search.ts");
    response = await handleTestSimilaritySearch(req);
  } else if (req.method === "POST" && url.pathname === "/test-api-key") {
    const { handleTestApiKey } = await import("./test-api-key.ts");
    response = await handleTestApiKey(req);
  } else if (req.method === "POST" && url.pathname === "/create-game") {
    response = await handleCreateGame(req);
  } else if (req.method === "POST" && url.pathname === "/resume-game") {
    const { handleResumeGame } = await import("./create-game.ts");
    response = await handleResumeGame(req);
  } else if (req.method === "POST" && url.pathname === "/generate-story") {
    const { handleGenerateStory } = await import("./generate-story.ts");
    response = await handleGenerateStory(req);
  } else if (req.method === "POST" && url.pathname === "/add-mock-game") {
    const { handleAddMockGame } = await import("./add-mock-game.ts");
    response = await handleAddMockGame(req);
  } else if (req.method === "POST" && url.pathname === "/run-game") {
    const { handleRunGame } = await import("./run-game.ts");
    response = await handleRunGame(req);
  } else if (req.method === "POST" && url.pathname === "/generate-next-chapter") {
    const { handleGenerateNextChapter } = await import("./generate-next-chapter.ts");
    response = await handleGenerateNextChapter(req);
  } else if (req.method === "POST" && url.pathname === "/draft-chapter-idea") {
    const { handleDraftChapterIdea } = await import("./draft-chapter-idea.ts");
    response = await handleDraftChapterIdea(req);
  } else if (req.method === "POST" && url.pathname === "/regenerate-current-chapter") {
    const { handleRegenerateCurrentChapter } = await import("./regenerate-current-chapter.ts");
    response = await handleRegenerateCurrentChapter(req);
  } else if (req.method === "POST" && url.pathname === "/delete-game") {
    const { handleDeleteGame } = await import("./delete-game.ts");
    response = await handleDeleteGame(req);
  } else if (req.method === "POST" && url.pathname === "/run-editor") {
    const { handleRunEditor } = await import("./run-editor.ts");
    response = await handleRunEditor(req);
  } else if (req.method === "GET" && url.pathname === "/generation-progress") {
    const { handleGetChapterGenerationProgress } = await import("./generation-progress.ts");
    response = await handleGetChapterGenerationProgress(req);
  } else if (req.method === "GET" && url.pathname === "/game-creation-progress") {
    const { handleGetGameCreationProgress } = await import("./generation-progress.ts");
    response = await handleGetGameCreationProgress(req);
  } else if (req.method === "POST" && url.pathname === "/test-chapter-generation") {
    const { handleTestChapterGeneration } = await import("./test-chapter-generation.ts");
    response = await handleTestChapterGeneration(req);
  } else if (req.method === "POST" && url.pathname === "/translate-locale") {
    response = await handleTranslateLocale(req);
  } else if (req.method === "POST" && url.pathname === "/translate-json") {
    response = await handleTranslateJson(req);
  } else if (req.method === "POST" && url.pathname === "/appearance-dossier") {
    const { handleAppearanceDossier } = await import("./appearance-dossier.ts");
    response = await handleAppearanceDossier(req);
  } else if (req.method === "GET" && url.pathname === "/portrait-match") {
    // 🆕 Сохранённые проценты соответствия портретов персонажам игры
    // (статический импорт — горячий путь панели, без динамического import())
    response = handlePortraitMatchGet(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-match") {
    // 🆕 Auto-pick: LLM-ранжирование существующих портретов по % соответствия
    response = await handlePortraitMatch(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-match/record") {
    // 🆕 Фиксация процента после назначения портрета из карточки
    response = await handlePortraitMatchRecord(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-match/score-chapter") {
    // 🆕 Массовый скоринг портретов всех персонажей главы (или всего ростера)
    response = await handlePortraitMatchScoreChapter(req);
  } else if (req.method === "POST" && url.pathname === "/repair-game") {
    try {
      const { handleRepairGame } = await import("./repair-game.ts");
      response = await handleRepairGame(req);
    } catch (err) {
      console.error("CRITICAL ERROR LOADING REPAIR MODULE:", err);
      response = new Response(JSON.stringify({
        success: false,
        message: "Server internal error loading repair module",
        error: String(err)
      }), { status: 500, headers: { "Content-Type": "application/json" } });
    }
  } else if (req.method === "GET" && url.pathname === "/portrait-manager/list") {
    const { handlePortraitManagerList } = await import("./portrait-manager.ts");
    // 🆕 Автобэкапилл новых полей метаданных (один раз на процесс, fire-and-forget):
    // species → "human" если не указан, facialExpression/skinColor — из описания.
    const { scheduleMetadataBackfill } = await import("@/portrait-processing/backfill-portrait-metadata.ts");
    scheduleMetadataBackfill();
    response = await handlePortraitManagerList();
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/add") {
    const { handlePortraitManagerAdd } = await import("./portrait-manager.ts");
    response = await handlePortraitManagerAdd(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/update") {
    const { handlePortraitManagerUpdate } = await import("./portrait-manager.ts");
    response = await handlePortraitManagerUpdate(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/delete") {
    const { handlePortraitManagerDelete } = await import("./portrait-manager.ts");
    response = await handlePortraitManagerDelete(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/auto-frame") {
    const { handlePortraitManagerAutoFrame } = await import("./portrait-manager.ts");
    response = await handlePortraitManagerAutoFrame(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/fill-json") {
    // 🆕 Fill JSON: загруженная картинка + промпт → vision-LLM → метаданные
    const { handlePortraitManagerFillJson } = await import("./portrait-manager-fill-json.ts");
    response = await handlePortraitManagerFillJson(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/backfill-metadata") {
    // 🆕 Ручной прогон бэкапилла новых полей (species/facialExpression/skinColor)
    const { runBackfill } = await import("@/portrait-processing/backfill-portrait-metadata.ts");
    try {
      const summary = await runBackfill();
      response = new Response(JSON.stringify({ success: true, ...summary }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err) {
      response = new Response(JSON.stringify({
        success: false,
        error: err instanceof Error ? err.message : String(err),
      }), { status: 500, headers: { "Content-Type": "application/json" } });
    }
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/generate") {
    const { handlePortraitManagerGenerate } = await import("./portrait-manager-generate.ts");
    response = await handlePortraitManagerGenerate(req);
  } else if (req.method === "GET" && url.pathname === "/portrait-manager/generate-result") {
    // 🆕 Восстановление превью/статуса генерации после закрытия карточки
    const { handlePortraitManagerGenerateResult } = await import("./portrait-manager-generate.ts");
    response = await handlePortraitManagerGenerateResult(req);
  } else if (req.method === "GET" && url.pathname === "/portrait-manager/image") {
    const { handlePortraitManagerImage } = await import("./portrait-manager.ts");
    response = await handlePortraitManagerImage(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/pick-file") {
    response = await handleNativePortraitPick(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/assign") {
    const { handlePortraitManagerAssign } = await import("./portrait-manager.ts");
    response = await handlePortraitManagerAssign(req);
  } else if (req.method === "GET" && url.pathname === "/portrait-library-version") {
    const { handlePortraitLibraryVersion } = await import("./portrait-library-version.ts");
    response = await handlePortraitLibraryVersion(req);
  } else if (req.method === "GET" && url.pathname.startsWith("/portraits/")) {
    const { handleGetPortrait } = await import("./get-portrait.ts");
    response = await handleGetPortrait(req);
  } else {
    response = new Response("Not Found", { status: 404 });
  }

  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

if (import.meta.main) {
  const request = new Request("https://example.com/ping", { method: "GET" });
  handleRequest(request).then(async (res) => {
    console.log("Test route responded with:", await res.text());
  });
}