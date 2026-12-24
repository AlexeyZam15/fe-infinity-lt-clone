// ============================================================================
// Сборка атласа 128×112 — ПОРТ buildAtlas128 (orc-animator, Раунд 222 / ENGINE_V 243).
//
// Разметка референса:
//   (0,0)        96×80  главный портрет = base
//   (96,16)      32×32  мини-иконка: квадратный кроп по лицу (computeMiniCrop),
//                       со сглаживанием; В (96,0) МИНИ БОЛЬШЕ НЕ КЛАДЁТСЯ
//   (96,48)      32×16  глаза полузакрытые      → кроп по blinkingOffset
//   (96,64)      32×16  глаза закрытые          → кроп по blinkingOffset
//   (96,80)      32×16  рот по умолчанию (base) → кроп по smilingOffset
//   (0/32/64,80) 32×16  улыбка open/half/closed → кроп по smilingOffset
//   (0/32/64,96) 32×16  без улыбки open/half/base → кроп по smilingOffset
//   (96,0) и (96,96) 32×16 — фон (точный COLORKEY)
//
// 🆕 ОФФСЕТЫ НЕ ХАРДКОД: computeAtlasOffsets подбирает окна 32×16 по маске
// фактической перекраски кадров (максимум покрытия, тай-брейк по центроиду).
// Патч вырезается ровно по окну оффсета → наложенный обратно в свою точку
// ложится на main попиксельно. Фолбэк без перекраски: (24,24)/(24,40).
//
// ⚠️ ОФФСЕТЫ СЧИТАЮТСЯ ПО СЫРЫМ ПЕРЕКРАШЕННЫМ КАДРАМ (f), КАК В РЕФЕРЕНСЕ —
// ДО кейинга и снапа к палитре. Снап к ≤256 цветам исходника схлопывает тонкую
// перекраску век обратно в базовую кожу: маска глаз пустела → fallback (24,24),
// а ротовое окно уезжало. Покрасочная обработка одинакова во всех кадрах,
// поэтому обработанная перекраска ⊆ сырой и окно по сырой маске накрывает и
// финальные пиксели атласа — «вариант == main + патч» остаётся попиксельным.
//
// Отличия от референса — только требования движка FE:
//   • фон кеится в ТОЧНЫЙ COLORKEY #80A080 (иначе в игре прямоугольник);
//   • анти-мыло/палитра (crisp) до сборки;
//   • мини считается по уже закеенному 96×80 base — координаты в пространстве
//     главного кадра.
// ============================================================================
// @ts-nocheck
import { clamp } from "../core/num";
import {
  toFrame, flattenFrame,
  buildPaletteFromDrawable, buildSharedPalette, snapFrameToPalette,
} from "./crisp";
import {
  KEY_RGB, KEY_CSS,
  detectBackground, keyFrame, copyBackground, protectKeyEdges,
} from "./key-background";
import { computeAtlasOffsets } from "./offsets";

const KEYS = ["base", "eyesHalf", "eyesClosed", "talkSmall", "talkWide", "smileClosed", "smileSmall", "smileWide"] as const;

/** Раунд 137/164: зона берётся из area-уменьшенной копии 96×80, не из drawImage-сглаживания. */
function smallOf137(srcC, pixelArt) {
  if (!srcC) return srcC;
  if (pixelArt || (srcC.width === 96 && srcC.height === 80)) return srcC;
  return toFrame(srcC, pixelArt);
}

/** srcRect референса: прямоугольник в координатах 96×80 → координаты канваса. */
function srcRect(c, mx, my, mw, mh) {
  const sx = c.width / 96, sy = c.height / 80;
  return [
    Math.round(mx * sx), Math.round(my * sy),
    Math.max(1, Math.round(mw * sx)), Math.max(1, Math.round(mh * sy)),
  ];
}

/** bbox отличий кадров (порог — сумма |Δrgb| > 24), порт atlasDiffBbox. */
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

/** Верх брови над глазами: строки с большим числом тёмных px и широким разбросом. */
export function detectBrowTop(base, eyes) {
  try {
    const W = base.width, H = base.height;
    const x0 = clamp(Math.round(eyes.x - eyes.w * 0.10), 0, W - 1);
    const x1 = clamp(Math.round(eyes.x + eyes.w * 1.10), x0 + 1, W);
    const y0 = clamp(Math.round(eyes.y - eyes.h * 2.6), 0, H - 1);
    const y1 = clamp(Math.round(eyes.y + eyes.h * 0.4), y0 + 1, H);
    const rangeW = Math.max(1, x1 - x0);
    const needN = Math.max(4, rangeW * 0.13), needSpread = rangeW * 0.30;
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

const miniCropCache = (typeof WeakMap !== "undefined") ? new WeakMap() : null;

/**
 * computeMiniCrop референса (Раунд 89/90): квадратный кроп по лицу, верх ровно
 * над бровью, сторона по вертикали больше НЕ центрируется. Считается по уже
 * закеенному 96×80 base — координаты в пространстве главного кадра.
 */
export function computeMiniCrop(base, f) {
  const W = base.width, H = base.height;
  if (miniCropCache) { const hit = miniCropCache.get(base); if (hit) return hit; }
  const maxSide = Math.min(W, H);
  const eyes = atlasDiffBbox(base, f && f.eyesClosed);
  const mouth = atlasDiffBbox(base, f && f.talkWide);
  let cx = W / 2, cy = H * 0.42, side = maxSide, cyAtSideTop = null;
  if (eyes && mouth) {
    const faceTop = eyes.y, faceBot = mouth.y + mouth.h;
    const faceH = Math.max(8, faceBot - faceTop);
    let browTop = detectBrowTop(base, eyes);
    if (browTop === null) browTop = faceTop - eyes.h * 0.7;
    const topY = browTop - clamp(Math.round(eyes.h * 0.38), 4, 12);
    const botEst = faceBot + faceH * 0.26;
    const faceHf = Math.max(8, botEst - topY);
    const faceLeft = eyes.x - eyes.w * 0.12;
    const faceRight = eyes.x + eyes.w + eyes.w * 0.14;
    // Раунд 90: полость рта расширена под клыки — фактор снижен, чтобы кадр не распухал.
    const faceWf = Math.max(faceRight - faceLeft, mouth.w * 2.15);
    side = clamp(Math.max(faceHf, faceWf), Math.min(maxSide, Math.max(24, maxSide * 0.30)), maxSide);
    cx = (faceLeft + faceRight) / 2;
    cy = topY + side / 2;
  } else if (eyes) {
    cx = eyes.x + eyes.w / 2; cy = eyes.y + eyes.h / 2;
    cyAtSideTop = 0.42;
    side = clamp(eyes.w * 2.7, Math.min(maxSide, Math.max(24, maxSide * 0.35)), maxSide);
  } else if (mouth) {
    cx = mouth.x + mouth.w / 2; cy = mouth.y + mouth.h / 2;
    cyAtSideTop = 0.62;
    side = clamp(mouth.w * 3.4, Math.min(maxSide, Math.max(24, maxSide * 0.35)), maxSide);
  }
  side = clamp(Math.round(side), 1, maxSide);
  const x0 = clamp(Math.round(cx - side / 2), 0, W - side);
  const y0 = (cyAtSideTop !== null)
    ? clamp(Math.round(cy - side * cyAtSideTop), 0, H - side)
    : clamp(Math.round(cy - side / 2), 0, H - side);
  const res = { x: x0, y: y0, side, eyes, mouth };
  if (miniCropCache) miniCropCache.set(base, res);
  return res;
}

export function buildAtlas128(f, opts?) {
  opts = opts || {};
  if (!f || !f.base) return null;
  const pixelArt = !!opts.pixelArt;
  const crisp = opts.crisp !== false;
  const palMax = opts.paletteMax || 256;
  const notes: string[] = [];

  // 0) 🆕 ОФФСЕТЫ ПО СЫРОЙ ПЕРЕКРАСКЕ (Раунд 222) — ДО кейинга/палитры.
  // computeAtlasOffsets сам уменьшает кадры до 96×80 через smallFrame164 (area),
  // один в один как референс. Снап к палитре ниже не должен влиять на маску.
  const offs = computeAtlasOffsets(f);
  const blinkOff = offs.blinkingOffset, mouthOff = offs.smilingOffset;
  const eyePct = Math.round(offs.eyeWindow.coverage * 100);
  const mouthPct = Math.round(offs.mouthWindow.coverage * 100);
  notes.push(
    `Patch windows fitted to the raw repaint: eyes (${blinkOff[0]},${blinkOff[1]}) ${eyePct}% covered, ` +
    `mouth (${mouthOff[0]},${mouthOff[1]}) ${mouthPct}% covered.`,
  );
  if (offs.eyeWindow.coverage < 1) notes.push(`Eyes repaint does not fully fit the 32×16 patch (${eyePct}% covered) — the uncovered part stays as in the main frame.`);
  if (offs.mouthWindow.coverage < 1) notes.push(`Mouth repaint does not fully fit the 32×16 patch (${mouthPct}% covered) — the uncovered part stays as in the main frame.`);

  // 1) кадры → area-уменьшенные 96×80 (smallOf137 референса)
  const small: Record<string, HTMLCanvasElement> = {};
  for (const k of KEYS) small[k] = flattenFrame(smallOf137(f[k] || f.base, pixelArt), KEY_RGB);

  // 2) FE: фон кеится в точный COLORKEY, маска/кайма копируются во все кадры
  const main = small.base;
  const det = detectBackground(main);
  const kr = keyFrame(main, det);
  for (const k of KEYS) if (k !== "base") copyBackground(main, small[k], kr);
  if (det.bg) {
    notes.push(
      `Background rgb(${det.bg.join(",")}) keyed to the engine COLORKEY #80A080 ` +
      `(${kr.keyed} px, ${kr.matte} edge px decontaminated).`,
    );
  } else {
    notes.push("Source has no flat border background — only transparent pixels were keyed to #80A080.");
  }
  if (kr.strict) notes.push("Strict keying fallback was used to protect the character's own colors.");
  if (crisp) {
    const pal = opts.source
      ? buildPaletteFromDrawable(opts.source, palMax, true)
      : buildSharedPalette(KEYS.map((k) => small[k]), palMax, true);
    for (const k of KEYS) snapFrameToPalette(small[k], pal, true);
  }
  let protectedPx = 0;
  for (const k of KEYS) protectedPx += protectKeyEdges(small[k]);
  if (protectedPx) notes.push(`${protectedPx} near-key pixels pushed away from #80A080 (no holes in the body).`);

  // 3) сборка по разметке референса; зоны режутся из ОБРАБОТАННЫХ кадров
  //    по окнам, подобранным по сырой перекраске (шаг 0).
  const out = document.createElement("canvas");
  out.width = 128; out.height = 112;
  const ctx = out.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  const base = small.base;

  // Пустые углы — точный COLORKEY (в игре прозрачные). Референс льёт sampled bg;
  // после кейинга фон и так == KEY, поэтому пишем KEY напрямую.
  ctx.fillStyle = KEY_CSS;
  ctx.fillRect(96, 0, 32, 16);
  ctx.fillRect(96, 96, 32, 16);

  const drawZone = (srcC, mx, my, mw, mh, dx, dy, dw, dh) => {
    if (!srcC) return;
    const r = srcRect(srcC, mx, my, mw, mh);
    ctx.drawImage(srcC, r[0], r[1], r[2], r[3], dx, dy, dw, dh);
  };

  drawZone(base, 0, 0, 96, 80, 0, 0, 96, 80); // 1 главный портрет

  // 2 мини-иконка: квадратный кроп по лицу, со сглаживанием (читается лучше nearest).
  const miniCrop = computeMiniCrop(base, small);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(base, miniCrop.x, miniCrop.y, miniCrop.side, miniCrop.side, 96, 16, 32, 32);
  ctx.restore();

  drawZone(small.eyesHalf || base, blinkOff[0], blinkOff[1], 32, 16, 96, 48, 32, 16);   // 3 глаза полузакрытые
  drawZone(small.eyesClosed || base, blinkOff[0], blinkOff[1], 32, 16, 96, 64, 32, 16); // 4 глаза закрытые
  drawZone(base, mouthOff[0], mouthOff[1], 32, 16, 96, 80, 32, 16);                      // 5 рот по умолчанию
  drawZone(small.smileWide || base, mouthOff[0], mouthOff[1], 32, 16, 0, 80, 32, 16);    // 6.1 улыбка: открыт
  drawZone(small.smileSmall || base, mouthOff[0], mouthOff[1], 32, 16, 32, 80, 32, 16);  // 6.2 улыбка: полуоткрыт
  drawZone(small.smileClosed || base, mouthOff[0], mouthOff[1], 32, 16, 64, 80, 32, 16); // 6.3 улыбка: закрыт
  drawZone(small.talkWide || base, mouthOff[0], mouthOff[1], 32, 16, 0, 96, 32, 16);     // 7.1 без улыбки: открыт
  drawZone(small.talkSmall || base, mouthOff[0], mouthOff[1], 32, 16, 32, 96, 32, 16);   // 7.2 без улыбки: полуоткрыт
  drawZone(base, mouthOff[0], mouthOff[1], 32, 16, 64, 96, 32, 16);                      // 7.3 без улыбки: закрыт

  notes.push("Layout: mini icon (brow-anchored square) at (96,16); corners (96,0)/(96,96) filled with the exact COLORKEY.");

  return {
    canvas: out, bg: KEY_CSS, pixelArt, crisp, miniCrop, main: base,
    // имена референса
    blinkingOffset: offs.blinkingOffset,
    smilingOffset: offs.smilingOffset,
    talkingOffset: offs.talkingOffset,
    blinkingCoverage: offs.eyeWindow.coverage,
    smilingCoverage: offs.mouthWindow.coverage,
    talkingCoverage: offs.mouthWindow.coverage,
    // алиасы старого читателя
    blinkOffset: offs.blinkingOffset,
    smileOffset: offs.smilingOffset,
    eyeWindow: offs.eyeWindow,
    mouthWindow: offs.mouthWindow,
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