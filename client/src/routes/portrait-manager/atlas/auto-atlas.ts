// ============================================================================
// Автосоздание атласа 128×112 из любой картинки портрета — полностью офлайн.
// Сборка = порт buildAtlas128 orc-animator (ENGINE_V 246): окна патчей 32×16
// по фактической перекраске, offsets пишутся в форму сразу.
// FE-обработка (точный COLORKEY #80A080 + палитра ≤256) ПО УМОЛЧАНИЮ ВКЛЮЧЕНА —
// атлас без фона в редакторе и игре. Opt-out для паритета со страницей:
// { crisp:false, keyBackground:false }. Вход 128×112 не кропится (как на странице).
// ============================================================================
import { canvasToBlobPromise, loadImgFromBlob, normalizeSource, renderFlippedCanvas } from "./core/canvas";
import { analyzeFaceAndPalette, detectMirrorForImage } from "./face/analyze";
import { buildPixelAnimations } from "./frames";
import { atlasFramesFromList, buildAtlas128 } from "./atlas/assemble";

export const AUTO_ATLAS_W = 128;
export const AUTO_ATLAS_H = 112;
export const AUTO_ATLAS_BLINK: [number, number] = [24, 24];
export const AUTO_ATLAS_SMILE: [number, number] = [24, 40];

const MIRROR_CONF = 0.40;

export interface AutoAtlasSource {
  dataUrl?: string | null;
  blob?: Blob | null;
  img?: HTMLImageElement | HTMLCanvasElement | null;
  name?: string;
  /** Палитра ≤256 (по умолчанию true; false — как на странице). */
  crisp?: boolean;
  /** Кейинг фона в точный COLORKEY (по умолчанию true; false — sampled-фон страницы). */
  keyBackground?: boolean;
  mirror?: "auto" | "force" | "never";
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

function detectInputFor(d: HTMLImageElement | HTMLCanvasElement) {
  const s = drawableSize(d);
  return Math.max(s.w, s.h) <= 200 ? renderFlippedCanvas(d, false, 400) : d;
}

function asymmetryFacing(face: any): string | null {
  const le = face?.leftEye, re = face?.rightEye, m = face?.mouth;
  if (!le || !re || !m) return null;
  const leC = le.x + le.w / 2, reC = re.x + re.w / 2;
  const sep = reC - leC;
  if (sep < 40) return null;
  const eyeMid = (leC + reC) / 2;
  const mouthC = m.x + m.w / 2;
  const offNorm = (mouthC - eyeMid) / sep;
  const eyeAsym = (re.w - le.w) / Math.max(1, re.w + le.w);
  const areaL = le.w * le.h, areaR = re.w * re.h;
  const areaAsym = (areaR - areaL) / Math.max(1, areaR + areaL);
  const right = (eyeAsym > 0.14 || areaAsym > 0.18) && offNorm > 0.05;
  const left = (eyeAsym < -0.14 || areaAsym < -0.18) && offNorm < -0.05;
  if (right && !left) return "right";
  if (left && !right) return "left";
  return null;
}

export async function buildAutoAtlas(source: AutoAtlasSource, onProgress?: (m: string) => void): Promise<AutoAtlasResult> {
  const report = (m: string) => { try { onProgress?.(m); } catch { /* UI must not break */ } };

  report("Loading the portrait…");
  let drawable: HTMLImageElement | HTMLCanvasElement;
  if (source.img) drawable = source.img;
  else if (source.blob) drawable = await loadImgFromBlob(source.blob);
  else if (source.dataUrl) drawable = await loadImageFromDataUrl(source.dataUrl);
  else throw new Error("No image to build an atlas from — load a PNG first.");

  const size0 = drawableSize(drawable);
  if (!size0.w || !size0.h) throw new Error("The portrait image has no size.");
  await tick();

  report("Checking facing (offline detector)…");
  let mirror: { facing: string; shouldMirror: boolean; confidence: number } | null = null;
  try { mirror = await detectMirrorForImage(detectInputFor(drawable)); } catch { mirror = null; }
  let facing = mirror?.facing ?? "unknown";
  const mode = source.mirror ?? "auto";
  let doMirror = mode === "force";
  if (mode === "auto" && mirror && mirror.shouldMirror && mirror.confidence >= MIRROR_CONF) doMirror = true;

  report("Detecting eyes, mouth and fangs (offline)…");
  let face = await analyzeFaceAndPalette(detectInputFor(drawable));
  if (!face || !face.hasFace || !face.leftEye || !face.rightEye || !face.mouth) {
    throw new Error(
      "The offline detector could not find a full face (both eyes + mouth). " +
      "Use a bust portrait with the face large in frame — the same kind of image the generator page accepts.",
    );
  }

  if (mode === "auto" && !doMirror) {
    const weak = !mirror || mirror.facing === "front" || mirror.confidence < MIRROR_CONF;
    if (weak) {
      const asym = asymmetryFacing(face);
      if (asym === "right") { doMirror = true; facing = "right"; }
      else if (asym === "left") facing = "left";
    }
  }

  let mirrored = false;
  if (doMirror) {
    report("Character faces right — mirroring to face left…");
    drawable = renderFlippedCanvas(drawable, true, null);
    mirrored = true;
    await tick();
    const reface = await analyzeFaceAndPalette(detectInputFor(drawable));
    if (reface && reface.hasFace && reface.leftEye && reface.rightEye && reface.mouth) face = reface;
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
    keyBackground: source.keyBackground !== false,
    source: drawable,
  });
  if (!atlas || !atlas.canvas) throw new Error("Atlas assembly failed.");

  // FIX TS2322: canvasToBlobPromise под @ts-nocheck типизируется как Promise<{}>.
  const blob = (await canvasToBlobPromise(atlas.canvas, "image/png")) as Blob | null;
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