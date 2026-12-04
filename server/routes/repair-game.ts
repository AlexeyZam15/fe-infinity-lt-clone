import repairProject from "@/game-engine-io/repair-project.ts";
import { getCurrentLogger } from "@/lib/current-logger.ts";

const JSON_HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
};

export async function handleRepairGame(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({
        success: false,
        message: "Method Not Allowed",
        error: "Method Not Allowed",
      }),
      { status: 405, headers: JSON_HEADERS },
    );
  }

  try {
    const logger = getCurrentLogger();
    const body = await req.json();
    const projectName = body?.projectName;

    if (!projectName || typeof projectName !== "string") {
      return new Response(
        JSON.stringify({
          success: false,
          message: "Missing projectName in request body",
          error: "Missing projectName in request body",
        }),
        { status: 400, headers: JSON_HEADERS },
      );
    }

    logger.info(`Received repair request for: ${projectName}`);

    // Run the repair logic
    const report = await repairProject(projectName);

    // A repair report is a work result, not a transport error:
    // always HTTP 200, the outcome is carried by report.success.
    return new Response(JSON.stringify(report), {
      status: 200,
      headers: JSON_HEADERS,
    });
  } catch (error) {
    const errorText = error instanceof Error
      ? `${error.name}: ${error.message}`
      : String(error);

    try {
      getCurrentLogger().error("Repair endpoint error:", { error });
    } catch (_loggerError) {
      console.error("Repair endpoint error:", error);
    }

    return new Response(
      JSON.stringify({
        success: false,
        message: "Internal Server Error during repair",
        error: errorText,
        fixedItems: [],
        errors: [errorText],
      }),
      { status: 500, headers: JSON_HEADERS },
    );
  }
}