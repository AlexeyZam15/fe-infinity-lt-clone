// ============================================================================
// Автосоздание атласа 128×112 из любой картинки портрета — полностью офлайн.
// 🆕 offsets больше НЕ канонические константы: их считает сборка атласа по
// фактической зоне перекраски глаз/рта (окно патча 32×16).
// ============================================================================
import { canvasToBlobPromise, loadImgFromBlob, normalizeSource, renderFlippedCanvas } from "./core/canvas";
import { analyzeFaceAndPalette, detectMirrorForImage } from "./face/analyze";
import { buildPixelAnimations } from "./frames";
import { atlasFramesFromList, buildAtlas128 } from "./atlas/assemble";

export const AUTO_ATLAS_W = 128;
export const AUTO_ATLAS_H = 112;
/** Запасные значения (используются только если сборка не вернула окно). */
export const AUTO_ATLAS_BLINK: [number, number] = [24, 24];
export const AUTO_ATLAS_SMILE: [number, number] = [24, 40];

export interface AutoAtlasSource {
  dataUrl?: string | null;
  blob?: Blob | null;
  img?: HTMLImageElement | HTMLCanvasElement | null;
  name?: string;
  crisp?: boolean;
}
export interface AutoAtlasResult {
  file: File;
  dataUrl: string;
  width: number;
  height: number;
  mirrored: boolean;
  facing: string;
  faceFound: boolean;
  description: string;
  mainPreview: string;
  /** 🆕 Окна патчей: куда движок клеит глаза и рот. */
  blinkOffset: [number, number];
  smileOffset: [number, number];
  eyeCoverage: number;
  mouthCoverage: number;
  notes: string[];
}
const tick = () => new Promise<void>((r) => setTimeout(r, 0));
function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("Could not decode the current portrait image."));
    im.src = dataUrl;
  });
}
function drawableSize(d: HTMLImageElement | HTMLCanvasElement) {
  return { w: (d as HTMLImageElement).naturalWidth || d.width, h: (d as HTMLImageElement).naturalHeight || d.height };
}
function cropMainFromAtlas(img: HTMLImageElement | HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 96; c.height = 80;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, 96, 80, 0, 0, 96, 80);
  return c;
}
function detectInputFor(d: HTMLImageElement | HTMLCanvasElement) {
  const s = drawableSize(d);
  return Math.max(s.w, s.h) <= 200 ? renderFlippedCanvas(d, false, 400) : d;
}
export async function buildAutoAtlas(source: AutoAtlasSource, onProgress?: (m: string) => void): Promise<AutoAtlasResult> {
  const report = (m: string) => { try { onProgress?.(m); } catch { /* UI must not break the build */ } };
  report("Loading the portrait…");
  let drawable: HTMLImageElement | HTMLCanvasElement;
  if (source.img) drawable = source.img;
  else if (source.blob) drawable = await loadImgFromBlob(source.blob);
  else if (source.dataUrl) drawable = await loadImageFromDataUrl(source.dataUrl);
  else throw new Error("No image to build an atlas from — load a PNG first.");
  const size0 = drawableSize(drawable);
  if (!size0.w || !size0.h) throw new Error("The portrait image has no size.");
  if (size0.w === AUTO_ATLAS_W && size0.h === AUTO_ATLAS_H) drawable = cropMainFromAtlas(drawable);
  await tick();

  report("Checking facing (offline detector)…");
  let mirror: { facing: string; shouldMirror: boolean; confidence: number } | null = null;
  try { mirror = await detectMirrorForImage(detectInputFor(drawable)); } catch { mirror = null; }
  let mirrored = false;
  const facing = mirror?.facing ?? "unknown";
  if (mirror && mirror.shouldMirror && mirror.confidence >= 0.45) {
    report("Character faces right — mirroring to face left…");
    drawable = renderFlippedCanvas(drawable, true, null);
    mirrored = true;
    await tick();
  }

  report("Detecting eyes, mouth and fangs (offline)…");
  const face = await analyzeFaceAndPalette(detectInputFor(drawable));
  if (!face || !face.hasFace || !face.leftEye || !face.rightEye || !face.mouth) {
    throw new Error(
      "The offline detector could not find a full face (both eyes + mouth). " +
      "Use a bust portrait with the face large in frame — the same kind of image the generator page accepts.",
    );
  }
  await tick();

  report("Painting blink / talk / smile frames…");
  const src = normalizeSource(drawable);
  const list = buildPixelAnimations(src, face, { mouthPastFang: true });
  await tick();

  report("Fitting the eye/mouth patch windows and assembling the atlas…");
  const frames = atlasFramesFromList(list);
  if (!frames) throw new Error("Frame set is incomplete — atlas was not assembled.");
  const atlas = buildAtlas128(frames, {
    pixelArt: src.pixelArt,
    crisp: source.crisp !== false,
    source: drawable,
  });
  if (!atlas || !atlas.canvas) throw new Error("Atlas assembly failed.");
  const blob = await canvasToBlobPromise(atlas.canvas, "image/png");
  if (!blob) throw new Error("Could not encode the atlas PNG.");
  const dataUrl = atlas.canvas.toDataURL("image/png");
  const baseName = (source.name || "portrait").trim().replace(/\.png$/i, "") || "portrait";
  const file = new File([blob], `${baseName}-atlas.png`, { type: "image/png" });
  return {
    file, dataUrl,
    width: AUTO_ATLAS_W, height: AUTO_ATLAS_H,
    mirrored, facing, faceFound: true,
    description: face.description || "",
    mainPreview: atlas.main ? atlas.main.toDataURL("image/png") : dataUrl,
    blinkOffset: atlas.blinkOffset ?? [...AUTO_ATLAS_BLINK],
    smileOffset: atlas.smileOffset ?? [...AUTO_ATLAS_SMILE],
    eyeCoverage: atlas.eyeWindow?.coverage ?? 1,
    mouthCoverage: atlas.mouthWindow?.coverage ?? 1,
    notes: atlas.notes ?? [],
  };
}