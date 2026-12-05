// Файл: C:\fe-infinity-lt-clone\fe-infinity-lt\server\routes\translate-json.ts
import { translateStrings } from "@/ai/translate-strings.ts";

export async function handleTranslateJson(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ success: false, message: "Method Not Allowed" }),
      { status: 405, headers: { "Content-Type": "application/json" } }
    );
  }

  let body: { strings?: string[]; targetLanguage?: string } = {};
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ success: false, message: "Invalid JSON body" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const { strings, targetLanguage } = body;
  if (!Array.isArray(strings) || !targetLanguage) {
    return new Response(
      JSON.stringify({ success: false, message: "Missing strings array or targetLanguage" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const translations = await translateStrings(strings, targetLanguage);
    return new Response(
      JSON.stringify({ success: true, translations }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        message: `Internal Server Error: ${String(error)}`,
      }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  }
}