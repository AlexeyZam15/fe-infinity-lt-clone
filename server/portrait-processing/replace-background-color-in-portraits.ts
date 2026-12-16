// ============================================================================
// LEGACY-CLI «заменить цвет фона». Раньше тупо красил цвет пикселя (1,1) во
// всём изображении — это ломало тело и оставляло кайму. Теперь это тонкая
// обёртка над optimizePortraitPng: статик запекается в игровой кадр 96×80 с
// деконтаминацией каймы, атлас пережимается lossless. Оригинал → originals/.
// ============================================================================
import { join } from "@std/path";
import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import {
  optimizePortraitPng,
  readOriginalPortrait,
  saveOriginalPortrait,
} from "@/portrait-processing/optimize-portrait-png.ts";
import { invalidatePortraitImageCache } from "@/portrait-processing/library-portrait-image.ts";

export default async function replaceBackgroundColorInPortraits(): Promise<void> {
  const portraitsDir = getPathWithinServer("assets/portraits");
  let processed = 0, skipped = 0;

  for await (const entry of Deno.readDir(portraitsDir)) {
    if (!entry.isFile || !entry.name.toLowerCase().endsWith(".png")) continue;
    const name = entry.name.replace(/\.png$/i, "");
    const path = join(portraitsDir, entry.name);

    let current: Uint8Array;
    try {
      current = await Deno.readFile(path);
    } catch (err) {
      console.warn(`[replace-bg] cannot read ${entry.name}:`, err);
      continue;
    }

    const source = (await readOriginalPortrait(name)) ?? current;
    const res = await optimizePortraitPng(source, { keyBackground: true });
    if (!res) { skipped++; continue; }

    await saveOriginalPortrait(name, source, false);
    await Deno.writeFile(path, res.bytes);
    invalidatePortraitImageCache(name);
    processed++;
    console.log(
      `[replace-bg] ${name}: ${res.sourceWidth}×${res.sourceHeight} → ${res.width}×${res.height}, ` +
      `${(res.beforeBytes / 1024).toFixed(0)} KB → ${(res.afterBytes / 1024).toFixed(0)} KB` +
      (res.mattePixels ? `, decontaminated ${res.mattePixels} px` : ""),
    );
  }

  console.log(`[replace-bg] done: ${processed} processed, ${skipped} already optimal`);
}

if (import.meta.main) {
  await replaceBackgroundColorInPortraits();
}