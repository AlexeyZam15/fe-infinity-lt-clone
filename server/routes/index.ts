import { handlePing } from "@/routes/ping.ts";
import { handleCreateGame, handleResumeGame } from "@/routes/create-game.ts";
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
import { handleNativePortraitPick } from "@/lib/native-portrait-picker.ts";
import { handleGetGameRoster } from "@/routes/get-game-roster.ts";
// 🆕 Читалка истории главы: живой events.json проекта (_source = перевод).
import { handleGetChapterStory } from "@/routes/get-chapter-story.ts";
import {
  handlePortraitMatch,
  handlePortraitMatchGet,
  handlePortraitMatchRecord,
  handlePortraitMatchScoreChapter,
} from "@/routes/portrait-match.ts";
// 🆕 FIX паники module map «RefCell already borrowed» (Deno 2.9.8):
// ВСЕ роуты импортируются СТАТИЧЕСКИ. Динамические import() с пересекающимися
// графами при параллельных запросах давали ре-ентранс ModuleMap. Граф строится
// один раз при старте — ре-ентранса нет.
import { handleCheckUpdate } from "@/routes/check-update.ts";
import { handleListGames } from "@/routes/list-games.ts";
import { handleGetGame } from "@/routes/get-game.ts";
import { handleTestSimilaritySearch } from "@/routes/test-similarity-search.ts";
import { handleTestApiKey } from "@/routes/test-api-key.ts";
import { handleGenerateStory } from "@/routes/generate-story.ts";
import { handleAddMockGame } from "@/routes/add-mock-game.ts";
import { handleRunGame } from "@/routes/run-game.ts";
import { handleGenerateNextChapter } from "@/routes/generate-next-chapter.ts";
import { handleDraftChapterIdea } from "@/routes/draft-chapter-idea.ts";
import { handleRegenerateCurrentChapter } from "@/routes/regenerate-current-chapter.ts";
import { handleDeleteGame } from "@/routes/delete-game.ts";
import { handleRunEditor } from "@/routes/run-editor.ts";
import {
  handleGetChapterGenerationProgress,
  handleGetGameCreationProgress,
} from "@/routes/generation-progress.ts";
import { handleTestChapterGeneration } from "@/routes/test-chapter-generation.ts";
import { handleAppearanceDossier } from "@/routes/appearance-dossier.ts";
import { handleRepairGame } from "@/routes/repair-game.ts";
import {
  handlePortraitManagerList,
  handlePortraitManagerAdd,
  handlePortraitManagerUpdate,
  handlePortraitManagerDelete,
  handlePortraitManagerAutoFrame,
  handlePortraitManagerImage,
  handlePortraitManagerAssign,
} from "@/routes/portrait-manager.ts";
import {
  scheduleMetadataBackfill,
  runBackfill,
} from "@/portrait-processing/backfill-portrait-metadata.ts";
import { handlePortraitManagerFillJson } from "@/routes/portrait-manager-fill-json.ts";
import {
  handlePortraitManagerGenerate,
  handlePortraitManagerGenerateResult,
} from "@/routes/portrait-manager-generate.ts";
import { handlePortraitLibraryVersion } from "@/routes/portrait-library-version.ts";
import { handleGetPortrait } from "@/routes/get-portrait.ts";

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
    response = await handleCheckUpdate(req);
  } else if (req.method === "GET" && url.pathname === "/games") {
    response = await handleListGames(req);
  } else if (req.method === "GET" && /^\/games\/[^/]+$/.test(url.pathname)) {
    response = await handleGetGame(req);
  } else if (req.method === "GET" && url.pathname === "/game-roster") {
    response = await handleGetGameRoster(req);
  } else if (req.method === "GET" && url.pathname === "/game-chapter-story") {
    response = await handleGetChapterStory(req);
  } else if (req.method === "GET" && url.pathname === "/test-similarity-search") {
    response = await handleTestSimilaritySearch(req);
  } else if (req.method === "POST" && url.pathname === "/test-api-key") {
    response = await handleTestApiKey(req);
  } else if (req.method === "POST" && url.pathname === "/create-game") {
    response = await handleCreateGame(req);
  } else if (req.method === "POST" && url.pathname === "/resume-game") {
    response = await handleResumeGame(req);
  } else if (req.method === "POST" && url.pathname === "/generate-story") {
    response = await handleGenerateStory(req);
  } else if (req.method === "POST" && url.pathname === "/add-mock-game") {
    response = await handleAddMockGame(req);
  } else if (req.method === "POST" && url.pathname === "/run-game") {
    response = await handleRunGame(req);
  } else if (req.method === "POST" && url.pathname === "/generate-next-chapter") {
    response = await handleGenerateNextChapter(req);
  } else if (req.method === "POST" && url.pathname === "/draft-chapter-idea") {
    response = await handleDraftChapterIdea(req);
  } else if (req.method === "POST" && url.pathname === "/regenerate-current-chapter") {
    response = await handleRegenerateCurrentChapter(req);
  } else if (req.method === "POST" && url.pathname === "/delete-game") {
    response = await handleDeleteGame(req);
  } else if (req.method === "POST" && url.pathname === "/run-editor") {
    response = await handleRunEditor(req);
  } else if (req.method === "GET" && url.pathname === "/generation-progress") {
    response = await handleGetChapterGenerationProgress(req);
  } else if (req.method === "GET" && url.pathname === "/game-creation-progress") {
    response = await handleGetGameCreationProgress(req);
  } else if (req.method === "POST" && url.pathname === "/test-chapter-generation") {
    response = await handleTestChapterGeneration(req);
  } else if (req.method === "POST" && url.pathname === "/translate-locale") {
    response = await handleTranslateLocale(req);
  } else if (req.method === "POST" && url.pathname === "/translate-json") {
    response = await handleTranslateJson(req);
  } else if (req.method === "POST" && url.pathname === "/appearance-dossier") {
    response = await handleAppearanceDossier(req);
  } else if (req.method === "GET" && url.pathname === "/portrait-match") {
    response = handlePortraitMatchGet(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-match") {
    response = await handlePortraitMatch(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-match/record") {
    response = await handlePortraitMatchRecord(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-match/score-chapter") {
    response = await handlePortraitMatchScoreChapter(req);
  } else if (req.method === "POST" && url.pathname === "/repair-game") {
    try {
      response = await handleRepairGame(req);
    } catch (err) {
      console.error("CRITICAL ERROR LOADING REPAIR MODULE:", err);
      response = new Response(JSON.stringify({
        success: false,
        message: "Server internal error loading repair module",
        error: String(err),
      }), { status: 500, headers: { "Content-Type": "application/json" } });
    }
  } else if (req.method === "GET" && url.pathname === "/portrait-manager/list") {
    scheduleMetadataBackfill();
    response = await handlePortraitManagerList();
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/add") {
    response = await handlePortraitManagerAdd(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/update") {
    response = await handlePortraitManagerUpdate(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/delete") {
    response = await handlePortraitManagerDelete(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/auto-frame") {
    response = await handlePortraitManagerAutoFrame(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/fill-json") {
    response = await handlePortraitManagerFillJson(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/backfill-metadata") {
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
    response = await handlePortraitManagerGenerate(req);
  } else if (req.method === "GET" && url.pathname === "/portrait-manager/generate-result") {
    response = await handlePortraitManagerGenerateResult(req);
  } else if (req.method === "GET" && url.pathname === "/portrait-manager/image") {
    response = await handlePortraitManagerImage(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/pick-file") {
    response = await handleNativePortraitPick(req);
  } else if (req.method === "POST" && url.pathname === "/portrait-manager/assign") {
    response = await handlePortraitManagerAssign(req);
  } else if (req.method === "GET" && url.pathname === "/portrait-library-version") {
    response = await handlePortraitLibraryVersion(req);
  } else if (req.method === "GET" && url.pathname.startsWith("/portraits/")) {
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