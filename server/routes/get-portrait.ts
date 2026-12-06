import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { join } from "node:path";

const TRANSPARENT_PIXEL_PNG = new Uint8Array([
  0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4, 0x89, 0x00, 0x00, 0x00,
  0x0D, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82,
]);

export async function handleGetPortrait(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const match = url.pathname.match(/^\/portraits\/(.+)$/);

  if (!match) {
    return new Response("Invalid portrait path", { status: 400 });
  }

  let portraitName = decodeURIComponent(match[1]);
  portraitName = portraitName.replace(/\.(png|jpg|jpeg|webp)$/i, "");

  if (
    portraitName.includes("..") ||
    portraitName.includes("/") ||
    portraitName.includes("\\")
  ) {
    return new Response("Invalid portrait name", { status: 400 });
  }

  const portraitsDir = getPathWithinServer("assets/portraits");
  const portraitPath = join(portraitsDir, `${portraitName}.png`);

  try {
    const file = await Deno.readFile(portraitPath);
    return new Response(file, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (error) {
    console.error(`[Portrait] Failed to load: ${portraitName}.png`, error);
    return new Response(TRANSPARENT_PIXEL_PNG, {
      status: 404,
      headers: { "Content-Type": "image/png" },
    });
  }
}