// Закрытая улыбка: крючок у повёрнутого лица (без клыков и с клыками).
// Порт v241: R207 (smoothstep на весь ход), R186/207 (кожа не клык-крем и не
// насыщенная тату), R186 (линия за клык +0.30Ux), R184 (skinOverride).
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox, putPixels137 } from "../core/canvas";
import { sampleDarkColor, sampleAvgColor, parseColorToRgb, rgbStr } from "../core/color";
import type { MouthCtx } from "./ctx";

export function drawClosedSmileFlick(C: MouthCtx, sideC) {
  const { ctx, src, W, H, Ux, innerLx, innerRx, Ax, mb, findCenterRun, getLipThrC } = C;
  let runF = null;
  try {
    const sdF = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
    const cxF = clamp(Math.round((innerLx + innerRx) / 2), 0, W - 1);
    runF = findCenterRun(sdF, clamp(Math.round(Ax - Ux * 0.35), 0, H - 1), clamp(Math.round(Ax + Ux * 0.60), 0, H - 1), clamp(Math.round(cxF - Ux * 1.6), 0, W - 1), clamp(Math.round(cxF + Ux * 1.6), 0, W - 1), cxF, Ux * 0.45, getLipThrC(), Ax);
  } catch (e) { /* fallback below */ }
  const dirF = sideC === "left" ? -1 : 1;
  const endXF = runF ? (dirF > 0 ? runF.R : runF.L) : (dirF > 0 ? innerRx + Ux * 0.44 : innerLx - Ux * 0.44);
  const cyF = runF ? runF.y : Ax + Ux * 0.08;
  const lenF = Ux * 0.40, riseF = Ux * 0.26;
  const th0F = clamp(Ux * 0.09, 1.8, 4);
  const darkF = sampleDarkColor(src.canvas, mb, 0.12);
  ctx.strokeStyle = rgbStr(darkF, 0.9);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  const stepF = Math.max(1, W / Math.max(1, src.canvas.width));
  const snapF = (v) => Math.round(v / stepF) * stepF;
  const p0xF = endXF - dirF * Math.max(2, Ux * 0.10), p0yF = cyF;
  const NSEG_F = 5;
  for (let siF = 0; siF < NSEG_F; siF++) {
    const t0F = siF / NSEG_F, t1F = (siF + 1) / NSEG_F;
    ctx.lineWidth = Math.max(stepF * 0.9, th0F * (1 - (t0F + t1F) / 2) + stepF * 0.5);
    ctx.beginPath();
    ctx.moveTo(snapF(p0xF + dirF * lenF * t0F), snapF(p0yF - riseF * t0F * t0F));
    ctx.lineTo(snapF(p0xF + dirF * lenF * t1F), snapF(p0yF - riseF * t1F * t1F));
    ctx.stroke();
  }
}

export function drawTurnedSmileClosed(C: MouthCtx, sideS, skinOverride184?) {
  const { ctx, src, face, W, H, Ux, innerLx, innerRx, Ax, mb, findCenterRun, getLipThrC } = C;
  const sdS = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
  const thrS = getLipThrC();
  const lumS = (x, y) => { const i = (y * W + x) * 4; return 0.299 * sdS[i] + 0.587 * sdS[i + 1] + 0.114 * sdS[i + 2]; };
  const cxS = clamp(Math.round((innerLx + innerRx) / 2), 0, W - 1);
  const y0S = clamp(Math.round(Ax - Ux * 0.35), 0, H - 1), y1S = clamp(Math.round(Ax + Ux * 0.60), y0S, H - 1);
  const runS = findCenterRun(sdS, y0S, y1S, clamp(Math.round(cxS - Ux * 1.6), 0, W - 1), clamp(Math.round(cxS + Ux * 1.6), 0, W - 1), cxS, Ux * 0.45, thrS, Ax);
  if (!runS || runS.len < 8) return false;
  const dirS = sideS === "left" ? -1 : 1;
  const colsS = {}; let prevCyS = runS.y;
  for (let xS = runS.L; xS <= runS.R; xS++) {
    const segsS = []; let syS = y0S;
    while (syS <= y1S) {
      const iiS = (syS * W + xS) * 4;
      if (sdS[iiS + 3] >= 10 && lumS(xS, syS) < thrS) {
        const aS = syS;
        while (syS <= y1S && sdS[(syS * W + xS) * 4 + 3] >= 10 && lumS(xS, syS) < thrS) syS++;
        segsS.push({ y0: aS, y1: syS - 1, cy: (aS + syS - 1) / 2, th: syS - aS });
      } else syS++;
    }
    if (!segsS.length) continue;
    segsS.sort((p, q) => Math.abs(p.cy - prevCyS) - Math.abs(q.cy - prevCyS));
    const segS = segsS[0];
    if (Math.abs(segS.cy - prevCyS) > Math.max(3, Ux * 0.35) && Object.keys(colsS).length > 3) continue;
    colsS[xS] = { x: xS, cy: segS.cy, th: segS.th, y0: segS.y0, y1: segS.y1 };
    prevCyS = segS.cy;
  }
  let xsS = Object.keys(colsS).map(Number).sort((a, b) => a - b);
  if (xsS.length < 8) return false;
  for (let giS = 0; giS < xsS.length - 1; giS++) {
    const gx0 = xsS[giS], gx1 = xsS[giS + 1];
    if (gx1 - gx0 > 1 && gx1 - gx0 <= 5) {
      for (let gxS = gx0 + 1; gxS < gx1; gxS++) {
        const ttS = (gxS - gx0) / (gx1 - gx0);
        colsS[gxS] = { x: gxS, cy: colsS[gx0].cy + (colsS[gx1].cy - colsS[gx0].cy) * ttS, th: Math.round(colsS[gx0].th + (colsS[gx1].th - colsS[gx0].th) * ttS), y0: null, y1: null };
      }
    }
  }
  xsS = Object.keys(colsS).map(Number).sort((a, b) => a - b);
  const xMinS = xsS[0], xMaxS = xsS[xsS.length - 1];
  const smoothCyS = (x) => { let s = 0, n = 0; for (let d = -2; d <= 2; d++) { const c = colsS[x + d]; if (c) { s += c.cy; n++; } } return n ? s / n : colsS[x].cy; };
  const smoothThS = (x) => { let s = 0, n = 0; for (let d = -2; d <= 2; d++) { const c = colsS[x + d]; if (c) { s += c.th; n++; } } return n ? Math.round(s / n) : 2; };
  const liftMaxS = Ux * 0.34;
  const flickStartS = dirS > 0 ? xMaxS - Ux * 0.45 : xMinS + Ux * 0.45;
  // R207: smoothstep на ВЕСЬ ход (0.45Ux до конца линии + 0.45Ux за ним) —
  // кончик приходит с нулевым slope, излома-«семёрки» нет.
  const liftSpanS = Math.max(4, Ux * 0.90);
  const liftAtS = (x) => { const tS = clamp(dirS > 0 ? (x - flickStartS) / liftSpanS : (flickStartS - x) / liftSpanS, 0, 1); return liftMaxS * (tS * tS * (3 - 2 * tS)); };
  const flickLiftAtDistS = (distS) => { const tS = clamp((Ux * 0.45 + distS) / liftSpanS, 0, 1); return liftMaxS * (tS * tS * (3 - 2 * tS)); };
  const refLS = clamp(Math.round(xMinS - Ux * 1.2), 0, W - 1), refRS = clamp(Math.round(xMaxS + Ux * 1.2), refLS, W - 1);
  const rowRefS = {};
  for (let ryS = y0S; ryS <= y1S; ryS++) {
    const lsS = [];
    for (let rxS = refLS; rxS <= refRS; rxS++) lsS.push(lumS(rxS, ryS));
    lsS.sort((a, b) => a - b);
    rowRefS[ryS] = lsS[Math.floor(lsS.length * 0.85)] || 255;
  }
  // R186: клык-крем не «кожа»; R207: насыщенная тату/бирюза не «кожа».
  const isToothPxS = (x, y) => {
    const ii = (y * W + x) * 4;
    if (sdS[ii + 3] < 10) return true;
    const rT = sdS[ii], gT = sdS[ii + 1], bT = sdS[ii + 2];
    const lumT = 0.299 * rT + 0.587 * gT + 0.114 * bT;
    const satT = Math.max(rT, gT, bT) - Math.min(rT, gT, bT);
    return lumT > 105 && satT < 85 && (rT + bT) / 2 >= gT - 20;
  };
  const isSatPxS = (x, y) => {
    const ii = (y * W + x) * 4;
    if (sdS[ii + 3] < 10) return true;
    const satPxS = Math.max(sdS[ii], sdS[ii + 1], sdS[ii + 2]) - Math.min(sdS[ii], sdS[ii + 1], sdS[ii + 2]);
    const tealPxS = sdS[ii + 2] > sdS[ii] + 15 && sdS[ii + 1] > sdS[ii] + 15;
    return satPxS >= 90 || tealPxS;
  };
  const fangBoxesS = [];
  try {
    [face.leftFang, face.rightFang].forEach((fbS) => {
      if (!fbS) return;
      const mbS = mapBox(fbS, src);
      if (mbS) fangBoxesS.push({ x0: mbS.x - 1, x1: mbS.x + mbS.w + 1, y0: mbS.y - 1, y1: mbS.y + mbS.h + 1 });
    });
  } catch (e) { /* optional */ }
  const inFangBoxS = (x, y) => { for (let fbI = 0; fbI < fangBoxesS.length; fbI++) { const bbS = fangBoxesS[fbI]; if (x >= bbS.x0 && x <= bbS.x1 && y >= bbS.y0 && y <= bbS.y1) return true; } return false; };
  const pickRowS = (x, y) => {
    const maxD = Math.max(6, Math.round(Ux * 1.2));
    for (let passS = 0; passS < 2; passS++) {
      const thrP2 = (rowRefS[y] || 255) - (passS ? 25 : 8);
      for (let ddS = 1; ddS <= maxD; ddS++) {
        if (x - ddS >= 0 && lumS(x - ddS, y) >= thrP2 && !isToothPxS(x - ddS, y) && !isSatPxS(x - ddS, y)) { const liS = ((y * W) + x - ddS) * 4; return [sdS[liS], sdS[liS + 1], sdS[liS + 2]]; }
        if (x + ddS < W && lumS(x + ddS, y) >= thrP2 && !isToothPxS(x + ddS, y) && !isSatPxS(x + ddS, y)) { const riS = ((y * W) + x + ddS) * 4; return [sdS[riS], sdS[riS + 1], sdS[riS + 2]]; }
      }
    }
    return null;
  };
  const skinFbS = parseColorToRgb(sampleAvgColor(src.canvas, { x: Math.round(innerLx), y: clamp(Math.round(Ax - Ux * 0.6), 0, H - 1), w: Math.max(2, Math.round(innerRx - innerLx)), h: Math.max(2, Math.round(Ux * 0.35)) })) || { r: 190, g: 165, b: 135 };
  const stepS = Math.max(1, W / Math.max(1, src.canvas.width));
  const maxThS = Math.max(stepS, Math.min(4, Math.round(Ux * 0.14)));
  const cdataS = ctx.getImageData(0, 0, W, H).data;
  const farEndS = dirS > 0 ? xMinS : xMaxS;
  let farCyS = 0, farNS = 0;
  for (let fxS = 0; fxS < 5; fxS++) { const fxxS = farEndS + (dirS > 0 ? fxS : -fxS); if (colsS[fxxS]) { farCyS += smoothCyS(fxxS); farNS++; } }
  const tipCysS = []; let prevTipS = smoothCyS(dirS > 0 ? xMaxS : xMinS);
  const extScanS = Math.round(Ux * 0.45);
  for (let txS = 1; txS <= extScanS; txS++) {
    const txxS = (dirS > 0 ? xMaxS : xMinS) + dirS * txS;
    if (txxS < 0 || txxS >= W) break;
    let bestTipS = null, tyS = y0S;
    while (tyS <= y1S) {
      const tiiS = (tyS * W + txxS) * 4;
      if (sdS[tiiS + 3] >= 10 && lumS(txxS, tyS) < thrS) {
        const taS = tyS;
        while (tyS <= y1S && sdS[(tyS * W + txxS) * 4 + 3] >= 10 && lumS(txxS, tyS) < thrS) tyS++;
        const tcyS = (taS + tyS - 1) / 2;
        if (!bestTipS || Math.abs(tcyS - prevTipS) < Math.abs(bestTipS - prevTipS)) bestTipS = tcyS;
      } else tyS++;
    }
    if (bestTipS !== null && Math.abs(bestTipS - prevTipS) <= Math.max(3, Ux * 0.35)) { tipCysS.push(bestTipS); prevTipS = bestTipS; }
  }
  if (farNS && tipCysS.length >= 3) {
    const tipTailS = tipCysS.slice(-5); let tipCyS = 0;
    tipTailS.forEach((v) => { tipCyS += v; });
    tipCyS /= tipTailS.length;
    if ((farCyS / farNS) - tipCyS >= Math.max(stepS * 2, Ux * 0.15)) return true;
  }
  const eraseYMaxS = clamp(Math.round(Ax + Ux * 0.50), y0S, H - 1);
  const erasePxS = (x, y) => {
    if (inFangBoxS(x, y)) return; // R186: тело клыка не стираем
    const pkS = skinOverride184 ? [skinOverride184.r, skinOverride184.g, skinOverride184.b] : (pickRowS(x, y) || [skinFbS.r, skinFbS.g, skinFbS.b]);
    const ii2S = (y * W + x) * 4;
    cdataS[ii2S] = pkS[0]; cdataS[ii2S + 1] = pkS[1]; cdataS[ii2S + 2] = pkS[2]; cdataS[ii2S + 3] = 255;
  };
  for (let xiS = 0; xiS < xsS.length; xiS++) {
    const xcS = xsS[xiS], colS = colsS[xcS];
    if (colS.y0 === null) continue;
    const liftS2 = liftAtS(xcS);
    if (liftS2 < stepS * 0.5) continue;
    const thNewS = clamp(smoothThS(xcS), 1, maxThS);
    const botS = (smoothCyS(xcS) - liftS2) + thNewS / 2;
    const yyStartS = Math.max(y0S, Math.floor(botS) + 1);
    for (let yyS = yyStartS; yyS <= eraseYMaxS; yyS++) {
      const lmS = lumS(xcS, yyS);
      if (lmS < thrS || (lmS < (rowRefS[yyS] || 255) - 10 && yyS <= botS + Ux * 0.65)) erasePxS(xcS, yyS);
    }
  }
  const endXEr = dirS > 0 ? xMaxS : xMinS;
  const baseCyEndEr = smoothCyS(endXEr), thEndEr = clamp(smoothThS(endXEr), 1, maxThS);
  const extLenEr = Ux * 0.45 + Ux * 0.20;
  for (let exEr = stepS; exEr <= extLenEr + 0.001; exEr += stepS) {
    const tEr = exEr / Math.max(1, Ux * 0.45);
    const xxEr = Math.round(endXEr + dirS * exEr);
    if (xxEr < 0 || xxEr >= W) break;
    const thEr = Math.max(stepS, Math.round((thEndEr * (1 - Math.min(1, tEr)) + stepS * 0.6) / stepS) * stepS);
    const botEr = (baseCyEndEr - flickLiftAtDistS(exEr)) + thEr / 2;
    const yy0Er = Math.max(y0S, Math.floor(botEr) + 1);
    for (let yyEr = yy0Er; yyEr <= eraseYMaxS; yyEr++) {
      const lmEr = lumS(xxEr, yyEr);
      if (lmEr < thrS || (lmEr < (rowRefS[yyEr] || 255) - 10 && yyEr <= botEr + Ux * 0.65)) erasePxS(xxEr, yyEr);
    }
  }
  putPixels137(ctx, cdataS, W, H);
  const darkS = sampleDarkColor(src.canvas, mb, 0.12);
  ctx.fillStyle = rgbStr(darkS, 0.9);
  const snapS = (v) => Math.round(v / stepS) * stepS;
  const colNearS = (x) => {
    const bx = clamp(Math.round(x), xMinS, xMaxS);
    for (let dd2 = 0; dd2 <= Math.max(2, stepS); dd2++) { if (colsS[bx - dd2]) return bx - dd2; if (colsS[bx + dd2]) return bx + dd2; }
    return bx;
  };
  const drawBlockS = (bxS, cyLineS, thS) => {
    const thB = Math.max(stepS, Math.round(thS / stepS) * stepS);
    ctx.fillRect(bxS, snapS(cyLineS - thB / 2), stepS, thB);
  };
  let drawnS = false;
  for (let bxS = Math.floor(xMinS / stepS) * stepS; bxS <= xMaxS; bxS += stepS) {
    const ccS = colNearS(bxS + stepS / 2);
    if (!colsS[ccS] || liftAtS(ccS) < stepS * 0.25) continue;
    drawBlockS(bxS, smoothCyS(ccS) - liftAtS(ccS), clamp(smoothThS(ccS), 1, maxThS));
    drawnS = true;
  }
  const endXS = dirS > 0 ? xMaxS : xMinS;
  const baseCyEndS = smoothCyS(endXS), thEndS = clamp(smoothThS(endXS), 1, maxThS);
  let extLenS = Ux * 0.45;
  // R186: линия за клык — до наружного края клыка + 0.30Ux (кап 1.35Ux).
  try {
    const fangExtS = dirS > 0 ? face.rightFang : face.leftFang;
    if (fangExtS) {
      const fbExtS = mapBox(fangExtS, src);
      const outExtS = dirS > 0 ? fbExtS.x + fbExtS.w : fbExtS.x;
      const beyondExtS = dirS > 0 ? outExtS > endXS : outExtS < endXS;
      if (beyondExtS) extLenS = Math.max(extLenS, Math.min(Math.abs(outExtS - endXS) + Ux * 0.30, Ux * 1.35));
    }
  } catch (e) { /* optional */ }
  for (let exS = stepS; exS <= extLenS + 0.001; exS += stepS) {
    const tES = exS / Math.max(1, extLenS);
    const xxS = endXS + dirS * exS;
    if (xxS < 0 || xxS >= W) break;
    const thES = Math.max(stepS, Math.round((thEndS * (1 - tES) + stepS * 0.6) / stepS) * stepS);
    ctx.fillRect(Math.floor(xxS / stepS) * stepS, snapS((baseCyEndS - flickLiftAtDistS(exS)) - thES / 2), stepS, thES);
    drawnS = true;
  }
  return drawnS;
}

export function drawFangSmileClosed(C: MouthCtx, sideC, pastFangC) {
  const { ctx, src, face, W, H, Ux, innerLx, innerRx, Ax, mb, findCenterRun, getLipThrC } = C;
  const sdFC = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
  const lumFC = (x, y) => { const i = (y * W + x) * 4; return 0.299 * sdFC[i] + 0.587 * sdFC[i + 1] + 0.114 * sdFC[i + 2]; };
  const thrFC = getLipThrC();
  const gapFC = Math.max(1, innerRx - innerLx);
  const cxFC = clamp(Math.round((innerLx + innerRx) / 2), 0, W - 1);
  const y0FC = clamp(Math.round(Ax - Ux * 0.35), 0, H - 1), y1FC = clamp(Math.round(Ax + Ux * 0.60), y0FC, H - 1);
  const runFC = findCenterRun(sdFC, y0FC, y1FC, clamp(Math.round(innerLx - Ux * 0.1), 0, W - 1), clamp(Math.round(innerRx + Ux * 0.1), 0, W - 1), cxFC, gapFC * 0.45, thrFC, Ax);
  if (!runFC || runFC.len < Math.max(8, gapFC * 0.4)) return false;
  const colsFC = {};
  const segNearFC = (x, refY) => {
    const segs = []; let sy = y0FC;
    while (sy <= y1FC) {
      const ii = (sy * W + x) * 4;
      if (sdFC[ii + 3] >= 10 && lumFC(x, sy) < thrFC) {
        const a = sy;
        while (sy <= y1FC && sdFC[(sy * W + x) * 4 + 3] >= 10 && lumFC(x, sy) < thrFC) sy++;
        segs.push({ cy: (a + sy - 1) / 2, th: sy - a });
      } else sy++;
    }
    if (!segs.length) return null;
    segs.sort((p, q) => Math.abs(p.cy - refY) - Math.abs(q.cy - refY));
    return Math.abs(segs[0].cy - refY) <= Math.max(3, Ux * 0.35) ? segs[0] : null;
  };
  const gapLoFC = Math.round(innerLx), gapHiFC = Math.round(innerRx);
  let startFC = clamp(cxFC, gapLoFC, gapHiFC), startSegFC = segNearFC(startFC, runFC.y);
  if (!startSegFC) {
    for (let dFC = 1; dFC <= 6 && !startSegFC; dFC++) {
      let candFC = segNearFC(startFC + dFC, runFC.y);
      if (candFC) { startSegFC = candFC; startFC = startFC + dFC; }
      else { candFC = segNearFC(startFC - dFC, runFC.y); if (candFC) { startSegFC = candFC; startFC = startFC - dFC; } }
    }
  }
  if (startSegFC) {
    colsFC[startFC] = { cy: startSegFC.cy, th: startSegFC.th };
    for (let diFC = 0; diFC < 2; diFC++) {
      const dirStepFC = [1, -1][diFC];
      let lastCyFC = startSegFC.cy, lastThFC = startSegFC.th, missFC = 0;
      for (let xFC2 = startFC + dirStepFC; xFC2 >= gapLoFC && xFC2 <= gapHiFC; xFC2 += dirStepFC) {
        const segFC2 = segNearFC(xFC2, lastCyFC);
        if (segFC2) { colsFC[xFC2] = { cy: segFC2.cy, th: segFC2.th }; lastCyFC = segFC2.cy; lastThFC = segFC2.th; missFC = 0; }
        else if (++missFC <= 6) colsFC[xFC2] = { cy: lastCyFC, th: lastThFC };
        else break;
      }
    }
  }
  const xsFC = Object.keys(colsFC).map(Number).sort((a, b) => a - b);
  if (xsFC.length < 8) return false;
  const smCyFC = (x) => { let s = 0, n = 0; for (let d = -2; d <= 2; d++) if (colsFC[x + d]) { s += colsFC[x + d].cy; n++; } return n ? s / n : colsFC[x].cy; };
  const smThFC = (x) => { let s = 0, n = 0; for (let d = -2; d <= 2; d++) if (colsFC[x + d]) { s += colsFC[x + d].th; n++; } return n ? Math.round(s / n) : 2; };
  const dirFC = sideC === "left" ? -1 : 1;
  const nearEndFC = dirFC > 0 ? xsFC[xsFC.length - 1] : xsFC[0];
  const farEndFC = dirFC > 0 ? xsFC[0] : xsFC[xsFC.length - 1];
  const midFC = (farEndFC + nearEndFC) / 2;
  let farCyFC = 0, farNFC = 0, nearCyFC = 0, nearNFC = 0;
  for (let fcI = 0; fcI < 4; fcI++) {
    const fcXF = farEndFC + dirFC * fcI;
    if (colsFC[fcXF]) { farCyFC += smCyFC(fcXF); farNFC++; }
    const fcXN = nearEndFC - dirFC * fcI;
    if (colsFC[fcXN]) { nearCyFC += smCyFC(fcXN); nearNFC++; }
  }
  if (farNFC) farCyFC /= farNFC;
  if (nearNFC) nearCyFC /= nearNFC;
  const dropFC = (farNFC && nearNFC) ? (nearCyFC - farCyFC) : 0;
  const liftMaxFC = clamp(dropFC + Ux * 0.11, Ux * 0.16, Ux * 0.38);
  let hookSpanFC = clamp(Math.round(Math.abs(nearEndFC - midFC) * 0.62), 6, 24);
  let dipSpanFC = 0;
  for (let dxDip = 0; dxDip <= Math.abs(nearEndFC - midFC); dxDip++) {
    const xxDip = nearEndFC - dirFC * dxDip;
    if (!colsFC[xxDip]) continue;
    if (smCyFC(xxDip) > farCyFC + Math.max(2, Ux * 0.04)) dipSpanFC = dxDip + 1; else break;
  }
  hookSpanFC = clamp(Math.max(hookSpanFC, dipSpanFC), 6, Math.max(6, Math.round(Math.abs(nearEndFC - midFC))));
  const hookStartFC = dirFC > 0 ? nearEndFC - hookSpanFC : nearEndFC + hookSpanFC;
  const liftFC = (x) => {
    let t = dirFC > 0 ? (x - hookStartFC) / Math.max(1, hookSpanFC) : (hookStartFC - x) / Math.max(1, hookSpanFC);
    if (t <= 0) return 0;
    t = Math.min(1, t);
    return liftMaxFC * (t * t * (3 - 2 * t));
  };
  const inHookFC = (x) => dirFC > 0 ? (x >= hookStartFC && x <= nearEndFC) : (x <= hookStartFC && x >= nearEndFC);
  const darkFC = sampleDarkColor(src.canvas, mb, 0.12) || { r: 30, g: 30, b: 28 };
  const sumFC = [0, 0, 0]; let cntFC = 0;
  for (let xcFC2 = 0; xcFC2 < xsFC.length; xcFC2++) {
    const xx0FC = xsFC[xcFC2];
    if (!inHookFC(xx0FC)) continue;
    const th0FC = clamp(smThFC(xx0FC), 1, 3);
    const cy0FC = Math.round(smCyFC(xx0FC));
    for (let kk0FC = 0; kk0FC < th0FC; kk0FC++) {
      const yy0FC = cy0FC - Math.floor((th0FC - 1) / 2) + kk0FC;
      if (yy0FC < 0 || yy0FC >= H) continue;
      const ii0FC = (yy0FC * W + xx0FC) * 4;
      if (sdFC[ii0FC + 3] < 10 || lumFC(xx0FC, yy0FC) >= thrFC + 25) continue;
      sumFC[0] += sdFC[ii0FC]; sumFC[1] += sdFC[ii0FC + 1]; sumFC[2] += sdFC[ii0FC + 2]; cntFC++;
    }
  }
  const hookColFC = cntFC >= 6 ? rgbStr({ r: Math.round(sumFC[0] / cntFC), g: Math.round(sumFC[1] / cntFC), b: Math.round(sumFC[2] / cntFC) }) : rgbStr(darkFC);
  try {
    const ecDatFC = ctx.getImageData(0, 0, W, H).data;
    let ecTouchedFC = false;
    // R186: любой крем клыка (предикат pasteFangPixels), не только яркий.
    const isToothFC = (ii) => {
      const fl = 0.299 * sdFC[ii] + 0.587 * sdFC[ii + 1] + 0.114 * sdFC[ii + 2];
      const fsat = Math.max(sdFC[ii], sdFC[ii + 1], sdFC[ii + 2]) - Math.min(sdFC[ii], sdFC[ii + 1], sdFC[ii + 2]);
      return fl > 105 && fsat < 85 && (sdFC[ii] + sdFC[ii + 2]) / 2 >= sdFC[ii + 1] - 20;
    };
    // R207: насыщенная тату/бирюза не кожа.
    const isSatFC = (xxFCs, yyFCs) => {
      const iiFCs = (yyFCs * W + xxFCs) * 4;
      if (sdFC[iiFCs + 3] < 10) return true;
      const satFCs = Math.max(sdFC[iiFCs], sdFC[iiFCs + 1], sdFC[iiFCs + 2]) - Math.min(sdFC[iiFCs], sdFC[iiFCs + 1], sdFC[iiFCs + 2]);
      const tealFCs = sdFC[iiFCs + 2] > sdFC[iiFCs] + 15 && sdFC[iiFCs + 1] > sdFC[iiFCs] + 15;
      return satFCs >= 90 || tealFCs;
    };
    const pickSkinFC = (x, y) => {
      for (let dyU = 2; dyU <= Math.max(4, Math.round(Ux * 0.6)); dyU++) {
        const yuU = y - dyU;
        if (yuU < 0) break;
        const iiU = (yuU * W + x) * 4;
        if (sdFC[iiU + 3] < 10 || isToothFC(iiU)) continue;
        if (lumFC(x, yuU) >= thrFC + 12 && !isSatFC(x, yuU)) return [sdFC[iiU], sdFC[iiU + 1], sdFC[iiU + 2]];
      }
      const awayFC = dirFC > 0 ? -1 : 1;
      const maxD = Math.max(4, Math.round(Ux * 0.5));
      for (let dd = 1; dd <= maxD; dd++) {
        const cands = [x + awayFC * dd, x - awayFC * dd];
        for (let ci = 0; ci < 2; ci++) {
          const xc = cands[ci];
          if (xc < 0 || xc >= W) continue;
          const ii = (y * W + xc) * 4;
          if (sdFC[ii + 3] < 10 || isToothFC(ii)) continue;
          if (lumFC(xc, y) >= thrFC + 12 && !isSatFC(xc, y)) return [sdFC[ii], sdFC[ii + 1], sdFC[ii + 2]];
        }
      }
      return null;
    };
    for (let xiE = 0; xiE < xsFC.length; xiE++) {
      const xxE = xsFC[xiE];
      if (!inHookFC(xxE)) continue;
      const thE = clamp(smThFC(xxE), 1, 3);
      const yCurveE = smCyFC(xxE) - liftFC(xxE);
      const yBotNewE = Math.round(yCurveE) + Math.floor(thE / 2);
      const yBotOldE = Math.round(smCyFC(xxE)) + Math.floor((thE - 1) / 2) + 2;
      if (yBotOldE <= yBotNewE + 1) continue;
      for (let yyE = yBotNewE + 1; yyE <= yBotOldE; yyE++) {
        if (yyE < 0 || yyE >= H) continue;
        const iiE = (yyE * W + xxE) * 4;
        if (sdFC[iiE + 3] < 10 || lumFC(xxE, yyE) >= thrFC + 25) continue;
        const pkE = pickSkinFC(xxE, yyE);
        if (!pkE) continue;
        ecDatFC[iiE] = pkE[0]; ecDatFC[iiE + 1] = pkE[1]; ecDatFC[iiE + 2] = pkE[2]; ecDatFC[iiE + 3] = 255;
        ecTouchedFC = true;
      }
    }
    if (ecTouchedFC) putPixels137(ctx, ecDatFC, W, H);
  } catch (e) { /* cleanup optional */ }
  let drawnFC = 0;
  ctx.fillStyle = hookColFC;
  for (let xdFC = 0; xdFC < xsFC.length; xdFC++) {
    const xxFC = xsFC[xdFC];
    if (!inHookFC(xxFC)) continue;
    const thD_dgFC = clamp(smThFC(xxFC), 1, 3);
    const yCurveFC = smCyFC(xxFC) - liftFC(xxFC);
    const yTopFC = Math.round(yCurveFC) - Math.floor((thD_dgFC - 1) / 2);
    for (let yyD_dFC = yTopFC; yyD_dFC < yTopFC + thD_dgFC; yyD_dFC++) {
      if (yyD_dFC < 0 || yyD_dFC >= H) continue;
      ctx.fillRect(xxFC, yyD_dFC, 1, 1);
    }
    drawnFC++;
  }
  if (pastFangC && drawnFC >= 4) {
    const cyNearFC = smCyFC(nearEndFC) - liftMaxFC;
    const thNearFC = clamp(smThFC(nearEndFC), 1, 3);
    const fangNearFC = dirFC > 0 ? face.rightFang : face.leftFang;
    let fangOutXFC = nearEndFC;
    if (fangNearFC) { const fbNearFC = mapBox(fangNearFC, src); fangOutXFC = dirFC > 0 ? fbNearFC.x + fbNearFC.w : fbNearFC.x; }
    const extFC = Math.max(2, Math.round(Math.abs(fangOutXFC - nearEndFC) + Ux * 0.30));
    const fangWFC = Math.abs(fangOutXFC - nearEndFC);
    const visExtFC = Math.max(2, Math.round(Ux * 0.30));
    const thWedgeFC = clamp(thNearFC, 2, 3);
    for (let dxFC = 1; dxFC <= extFC; dxFC++) {
      const xxEFC = nearEndFC + dirFC * dxFC;
      if (xxEFC < 0 || xxEFC >= W) break;
      const tEFC = dxFC / extFC;
      const riseEFC = Ux * 0.04 * (tEFC * tEFC * (3 - 2 * tEFC)) + Math.max(0, dxFC - fangWFC) * 0.50;
      const tBeyondFC = clamp((dxFC - fangWFC) / visExtFC, 0, 1);
      const thEFC = Math.max(1, Math.round(thWedgeFC * (1 - tBeyondFC * 0.6)));
      const yExtFC = Math.round(cyNearFC - riseEFC) - Math.floor((thEFC - 1) / 2);
      for (let yyEFC = yExtFC; yyEFC < yExtFC + thEFC; yyEFC++) {
        if (yyEFC < 0 || yyEFC >= H) continue;
        ctx.fillRect(xxEFC, yyEFC, 1, 1);
      }
    }
  }
  return drawnFC >= 4;
}