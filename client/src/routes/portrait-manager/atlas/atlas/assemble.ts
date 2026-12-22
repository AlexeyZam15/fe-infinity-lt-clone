// ============================================================================
// Сборка атласа 128×112.
// • main = одношаговый даунскейл ИСХОДНИКА + снап к его палитре (чёткий);
// • 🆕 ФОН КЕИТСЯ В ТОЧНЫЙ #80A080: атлас движок берёт как есть и делает
//   прозрачным только точный COLORKEY — иначе вокруг лица виден прямоугольник.
//   Маска/кайма считаются один раз по main и копируются во ВСЕ кадры, поэтому
//   фон и патчи попиксельно согласованы (без мерцания и без ореолов);
// • окна патчей подбираются по фактической перекраске, offsets = начало окна;
// • мини-иконка кладётся и в (96,0), и в (96,16) — как в сборке движка.
// ============================================================================
// @ts-nocheck
import { clamp } from "../core/num";
import {
  FRAME_W, FRAME_H,
  frameCrop, toFrame, flattenFrame, nearestScale,
  sourcePixels, frameFromSourceRect,
  buildPaletteFromDrawable, buildSharedPalette, snapFrameToPalette,
} from "./crisp";
import {
  KEY_RGB, KEY_CSS,
  detectBackground, keyFrame, copyBackground, protectKeyEdges,
} from "./key-background";
import { buildChangedMask, bestPatchWindow, confineFrameToWindow, PATCH_W, PATCH_H } from "./patch-window";

const KEYS = ["base", "eyesHalf", "eyesClosed", "talkSmall", "talkWide", "smileClosed", "smileSmall", "smileWide"] as const;
const EYE_KEYS = ["eyesHalf", "eyesClosed"];
const MOUTH_KEYS = ["talkSmall", "talkWide", "smileClosed", "smileSmall", "smileWide"];
const CANON_BLINK: [number, number] = [24, 24];
const CANON_SMILE: [number, number] = [24, 40];

export function sampleAtlasBg(canvas, sx, sy, sw, sh) {
  try {
    sx = clamp(Math.round(sx), 0, canvas.width - 1); sy = clamp(Math.round(sy), 0, canvas.height - 1);
    sw = clamp(Math.round(sw), 1, canvas.width - sx); sh = clamp(Math.round(sh), 1, canvas.height - sy);
    const data = canvas.getContext("2d").getImageData(sx, sy, sw, sh).data;
    const counts = new Map();
    const bump = (x, y) => {
      const i = (y * sw + x) * 4;
      if (data[i + 3] < 10) return;
      const k = data[i] + "," + data[i + 1] + "," + data[i + 2];
      counts.set(k, (counts.get(k) || 0) + 1);
    };
    for (let x = 0; x < sw; x++) { bump(x, 0); if (sh > 1) bump(x, sh - 1); }
    for (let y = 1; y < sh - 1; y++) { bump(0, y); if (sw > 1) bump(sw - 1, y); }
    let bestK = null, bestN = 0;
    counts.forEach((n, k) => { if (n > bestN) { bestN = n; bestK = k; } });
    if (bestK) return "rgb(" + bestK + ")";
  } catch (e) { /* fallback */ }
  return KEY_CSS;
}

export function atlasDiffBbox(a, b) {
  if (!a || !b || a.width !== b.width || a.height !== b.height) return null;
  try {
    const W = a.width, H = a.height;
    const da = a.getContext("2d").getImageData(0, 0, W, H).data;
    const db = b.getContext("2d").getImageData(0, 0, W, H).data;
    let minx = W, miny = H, maxx = -1, maxy = -1;
    for (let y = 0; y < H; y++) {
      const row = y * W * 4;
      for (let x = 0; x < W; x++) {
        const i = row + x * 4;
        if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 24) {
          if (x < minx) minx = x;
          if (x > maxx) maxx = x;
          if (y < miny) miny = y;
          if (y > maxy) maxy = y;
        }
      }
    }
    return maxx >= 0 ? { x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1 } : null;
  } catch (e) { return null; }
}

export function detectBrowTop(base, eyes) {
  try {
    const W = base.width, H = base.height;
    const x0 = clamp(Math.round(eyes.x - eyes.w * 0.10), 0, W - 1);
    const x1 = clamp(Math.round(eyes.x + eyes.w * 1.10), x0 + 1, W);
    const y0 = clamp(Math.round(eyes.y - eyes.h * 2.6), 0, H - 1);
    const y1 = clamp(Math.round(eyes.y + eyes.h * 0.4), y0 + 1, H);
    const rangeW = Math.max(1, x1 - x0);
    const needN = Math.max(3, rangeW * 0.13), needSpread = rangeW * 0.30;
    const data = base.getContext("2d").getImageData(0, 0, W, H).data;
    const okRows = [];
    for (let y = y0; y < y1; y++) {
      let n = 0, mn = x1, mx = x0 - 1;
      const row = y * W * 4;
      for (let x = x0; x < x1; x++) {
        const i = row + x * 4;
        if (data[i + 3] < 10) continue;
        if (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] < 70) { n++; if (x < mn) mn = x; if (x > mx) mx = x; }
      }
      if (n >= needN && (mx - mn + 1) >= needSpread) okRows.push(y);
    }
    if (!okRows.length) return null;
    let idx = -1;
    for (let k = okRows.length - 1; k >= 0; k--) { if (okRows[k] <= eyes.y + eyes.h * 0.3) { idx = k; break; } }
    if (idx < 0) return null;
    let top = okRows[idx];
    while (idx > 0 && okRows[idx - 1] >= top - 3) { idx--; top = okRows[idx]; }
    if (top < eyes.y - eyes.h * 1.6) top = Math.round(eyes.y - eyes.h * 1.6);
    return top;
  } catch (e) { return null; }
}

export function computeMiniCrop(base, f) {
  const W = base.width, H = base.height;
  const maxSide = Math.min(W, H);
  const eyes = atlasDiffBbox(base, f && f.eyesClosed);
  const mouth = atlasDiffBbox(base, f && f.talkWide);
  let cx = W / 2, cy = H * 0.42, side = maxSide, topAnchor = null, faceBot = null;

  if (eyes && mouth) {
    const faceTop = eyes.y;
    faceBot = mouth.y + mouth.h;
    const faceH = Math.max(6, faceBot - faceTop);
    let browTop = detectBrowTop(base, eyes);
    if (browTop === null) browTop = faceTop - eyes.h * 0.45;
    topAnchor = browTop - clamp(Math.round(eyes.h * 0.08), 0, 2);
    const botEst = faceBot + Math.max(1, Math.round(faceH * 0.05));
    const faceHf = Math.max(8, botEst - topAnchor);
    const faceWf = Math.max(eyes.w * 1.06, mouth.w * 1.5);
    side = clamp(Math.max(faceHf, faceWf), Math.min(maxSide, Math.max(10, maxSide * 0.26)), maxSide);
    cx = eyes.x + eyes.w / 2;
    cy = topAnchor + side / 2;
  } else if (eyes) {
    cx = eyes.x + eyes.w / 2; cy = eyes.y + eyes.h / 2;
    faceBot = eyes.y + eyes.h;
    side = clamp(eyes.w * 2.1, Math.min(maxSide, Math.max(10, maxSide * 0.28)), maxSide);
    topAnchor = cy - side * 0.40;
    cy = topAnchor + side / 2;
  } else if (mouth) {
    cx = mouth.x + mouth.w / 2; cy = mouth.y + mouth.h / 2;
    faceBot = mouth.y + mouth.h;
    side = clamp(mouth.w * 2.6, Math.min(maxSide, Math.max(10, maxSide * 0.28)), maxSide);
    topAnchor = cy - side * 0.60;
    cy = topAnchor + side / 2;
  }

  side = clamp(Math.round(side), 1, maxSide);
  let x0 = clamp(Math.round(cx - side / 2), 0, W - side);
  let y0 = clamp(Math.round(cy - side / 2), 0, H - side);
  if (faceBot !== null && y0 + side < faceBot + 1) y0 = clamp(Math.round(faceBot + 1 - side), 0, H - side);
  if (topAnchor !== null && y0 > topAnchor) y0 = clamp(Math.round(topAnchor), 0, H - side);
  return { x: x0, y: y0, side, eyes, mouth };
}

function overlayChanged(base: HTMLCanvasElement, variant: HTMLCanvasElement, mask: Uint8Array): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = FRAME_W; out.height = FRAME_H;
  const octx = out.getContext("2d")!;
  const bd = base.getContext("2d")!.getImageData(0, 0, FRAME_W, FRAME_H);
  const vd = variant.getContext("2d")!.getImageData(0, 0, FRAME_W, FRAME_H).data;
  const od = bd.data;
  for (let p = 0; p < mask.length; p++) {
    if (!mask[p]) continue;
    const i = p * 4;
    od[i] = vd[i]; od[i + 1] = vd[i + 1]; od[i + 2] = vd[i + 2]; od[i + 3] = 255;
  }
  octx.putImageData(bd, 0, 0);
  return out;
}

export function buildAtlas128(f, opts?) {
  opts = opts || {};
  if (!f || !f.base) return null;
  const pixelArt = !!opts.pixelArt;
  const crisp = opts.crisp !== false;
  const palMax = opts.paletteMax || 256;
  const notes: string[] = [];

  // 1) рабочие кадры → 96×80, альфа режется на ТОЧНЫЙ ключ
  const raw: Record<string, HTMLCanvasElement> = {};
  for (const k of KEYS) raw[k] = flattenFrame(toFrame(f[k] || f.base, pixelArt), KEY_RGB);

  // 2) чёткий main из ИСХОДНИКА
  let main = raw.base;
  if (crisp && opts.source) {
    const px = sourcePixels(opts.source);
    const crop = frameCrop(f.base.width, f.base.height);
    const sx = px.w / f.base.width, sy = px.h / f.base.height;
    main = flattenFrame(
      frameFromSourceRect(px, { x: crop.x * sx, y: crop.y * sy, w: crop.w * sx, h: crop.h * sy }, pixelArt),
      KEY_RGB,
    );
  }

  // 3) 🆕 КЕЙИНГ: фон main → точный #80A080 + деконтаминация каймы,
  //    затем тот же фон копируется во все кадры (попиксельно одинаковый).
  const det = detectBackground(main);
  const kr = keyFrame(main, det);
  for (const k of KEYS) if (k !== "base") copyBackground(main, raw[k], kr);
  if (det.bg) {
    notes.push(
      `Background rgb(${det.bg.join(",")}) keyed to the engine COLORKEY #80A080 ` +
      `(${kr.keyed} px, ${kr.matte} edge px decontaminated).`,
    );
  } else {
    notes.push("Source has no flat border background — only transparent pixels were keyed to #80A080.");
  }
  if (kr.strict) notes.push("Strict keying fallback was used to protect the character's own colors.");

  // 4) палитра ИСХОДНИКА без околоключевого цвета + снап (ключ не трогаем)
  if (crisp) {
    const pal = opts.source
      ? buildPaletteFromDrawable(opts.source, palMax, true)
      : buildSharedPalette(KEYS.map((k) => raw[k]), palMax, true);
    snapFrameToPalette(main, pal, true);
    for (const k of KEYS) if (k !== "base") snapFrameToPalette(raw[k], pal, true);
  }
  let protectedPx = protectKeyEdges(main);
  for (const k of KEYS) if (k !== "base") protectedPx += protectKeyEdges(raw[k]);
  if (protectedPx) notes.push(`${protectedPx} near-key pixels pushed away from #80A080 (no holes in the body).`);

  // 5) окна патчей по фактической перекраске + обрезка кадров по окнам
  const mainData = main.getContext("2d").getImageData(0, 0, FRAME_W, FRAME_H).data;
  const datas: Record<string, Uint8ClampedArray> = {};
  for (const k of KEYS) {
    if (k === "base") continue;
    datas[k] = raw[k].getContext("2d").getImageData(0, 0, FRAME_W, FRAME_H).data;
  }
  const eyeWin = bestPatchWindow(
    buildChangedMask(mainData, EYE_KEYS.map((k) => datas[k]), FRAME_W, FRAME_H),
    FRAME_W, FRAME_H, CANON_BLINK,
  );
  const mouthWin = bestPatchWindow(
    buildChangedMask(mainData, MOUTH_KEYS.map((k) => datas[k]), FRAME_W, FRAME_H),
    FRAME_W, FRAME_H, CANON_SMILE,
  );

  const frames: Record<string, HTMLCanvasElement> = { base: main };
  for (const k of KEYS) {
    if (k === "base") continue;
    const win = EYE_KEYS.includes(k) ? eyeWin : mouthWin;
    frames[k] = confineFrameToWindow(main, raw[k], win);
  }
  if (eyeWin.total && eyeWin.coverage < eyeWin.total) {
    notes.push(`Eye patch covers ${eyeWin.covered}/${eyeWin.total} repainted px (32×16 is the engine's patch size).`);
  }
  if (mouthWin.total && mouthWin.coverage < mouthWin.total) {
    notes.push(`Mouth patch covers ${mouthWin.covered}/${mouthWin.total} repainted px (32×16 is the engine's patch size).`);
  }

  // 6) раскладка: main, мини в (96,0) И (96,16) — как в сборке движка,
  //    патчи из окон, неиспользуемый угол залит точным ключом.
  const out = document.createElement("canvas");
  out.width = 128; out.height = 112;
  const ctx = out.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = KEY_CSS;
  ctx.fillRect(0, 0, 128, 112);

  ctx.drawImage(frames.base, 0, 0, 96, 80, 0, 0, 96, 80);
  const miniCrop = computeMiniCrop(frames.base, frames);
  const mini = nearestScale(frames.base, miniCrop.x, miniCrop.y, miniCrop.side, 32, 32);
  ctx.drawImage(mini, 96, 0);
  ctx.drawImage(mini, 96, 16);

  const patch = (srcC, win, dx, dy) => {
    ctx.drawImage(srcC, win.x, win.y, win.w, win.h, dx, dy, PATCH_W, PATCH_H);
  };
  patch(frames.eyesHalf, eyeWin, 96, 48);
  patch(frames.eyesClosed, eyeWin, 96, 64);
  patch(frames.base, mouthWin, 96, 80);
  patch(frames.smileWide, mouthWin, 0, 80);
  patch(frames.smileSmall, mouthWin, 32, 80);
  patch(frames.smileClosed, mouthWin, 64, 80);
  patch(frames.talkWide, mouthWin, 0, 96);
  patch(frames.talkSmall, mouthWin, 32, 96);
  patch(frames.base, mouthWin, 64, 96);

  return {
    canvas: out, bg: KEY_CSS, pixelArt, crisp, miniCrop, main: frames.base,
    blinkOffset: [eyeWin.x, eyeWin.y] as [number, number],
    smileOffset: [mouthWin.x, mouthWin.y] as [number, number],
    eyeWindow: eyeWin, mouthWindow: mouthWin,
    keyedPixels: kr.keyed, mattePixels: kr.matte, protectedPixels: protectedPx,
    notes,
  };
}

export function atlasFramesFromList(list) {
  if (!list || list.length < 3 || list[0].type !== "blink") return null;
  const fc = (a, i) => (a && a.frames && a.frames[i] && a.frames[i].canvas) || null;
  const base = fc(list[0], 0);
  if (!base) return null;
  return {
    base,
    eyesHalf: fc(list[0], 2) || base, eyesClosed: fc(list[0], 3) || base,
    talkSmall: fc(list[1], 1) || base, talkWide: fc(list[1], 2) || base,
    smileClosed: fc(list[2], 0) || base, smileSmall: fc(list[2], 1) || base, smileWide: fc(list[2], 2) || base,
  };
}