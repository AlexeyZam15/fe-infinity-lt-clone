import { getPathWithinServer } from "@/file-io/get-path-within-server.ts";
import { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";

// ============================================================================
// Запись TS-источника библиотеки портретов.
// ⚠️ Рантайм (Portrait Manager) эту функцию БОЛЬШЕ НЕ вызывает: файл входит в
// граф модулей и его запись перезапускала `deno run --watch`.
// Runtime-правки живут в data/portrait-library.json (portrait-library-store.ts).
// Здесь — только ручной экспорт: `deno task portraits:export-ts`.
// Запись атомарная (tmp + rename) и пропускается, если контент не изменился.
// ============================================================================
export default function writeAllPortraitOptions(
  portraitMetadatas: PortraitMetadata[],
): boolean {
  const outputPath = getPathWithinServer(
    "portrait-processing/all-portrait-options.ts",
  );
  const outputContent = `import { PortraitMetadata } from "@/types/portraits/portrait-metadata.ts";

export const allPortraitOptions: PortraitMetadata[] = ${
    JSON.stringify(portraitMetadatas, null, 2)
  };
`;

  try {
    if (Deno.readTextFileSync(outputPath) === outputContent) return false;
  } catch {
    // файла нет — пишем
  }

  const tmpPath = `${outputPath}.tmp`;
  Deno.writeTextFileSync(tmpPath, outputContent);
  try {
    Deno.renameSync(tmpPath, outputPath);
  } catch {
    // Windows: файл может держать антивирус/индексатор — fallback на копию
    Deno.copyFileSync(tmpPath, outputPath);
    try {
      Deno.removeSync(tmpPath);
    } catch { /* ignore */ }
  }
  return true;
}

if (import.meta.main) {
  // Раньше здесь был демо-массив из 4 портретов, который ЗАТИРАЛ всю библиотеку.
  console.log(
    "[write-all-portrait-options] This module is a library — nothing was written.",
  );
  console.log(
    "To refresh the TS source from the live library run: deno task portraits:export-ts",
  );
}