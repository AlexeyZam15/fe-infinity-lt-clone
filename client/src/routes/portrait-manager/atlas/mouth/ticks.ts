// Уголки улыбки (штрихи снаружи клыков / у концов овала без клыков).
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox } from "../core/canvas";
import { sampleDarkColor, sampleBrightColor, parseColorToRgb, rgbStr } from "../core/color";
import type { MouthCtx } from "./ctx";
export function drawTicks(C: MouthCtx) {
  const { ctx, src, face, W, H, an, Ux, innerLx, innerRx, Ax, info, mb, amount, getEffSmileSide } = C;
  const ocxO = C.ocxO, orxO = C.orxO;
  const darkObj = sampleDarkColor(src.canvas, mb, 0.12);
  const lipRgbT = parseColorToRgb(face.palette && face.palette.lip) || info.top;
  const lipDark = { r: Math.round(lipRgbT.r * 0.38), g: Math.round(lipRgbT.g * 0.38), b: Math.round(lipRgbT.b * 0.38) };
  const lumOf = (c) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  const tickRgb = lumOf(darkObj) <= lumOf(lipDark) ? darkObj : lipDark;
  const tickCol = rgbStr(tickRgb, 0.9);
  const toothObjT = (face.palette && face.palette.tooth) ? parseColorToRgb(face.palette.tooth) : null;
  const toothColT = (toothObjT && lumOf(toothObjT) > 140) ? face.palette.tooth : rgbStr(sampleBrightColor(src.canvas, mb));
  const stepPx = Math.max(1, W / Math.max(1, src.canvas.width));
  const snap = (v) => Math.round(v / stepPx) * stepPx;
  let segPts = [[0.62, -0.26], [0.50, -0.12], [0.37, -0.03], [0.06, 0.06]];
  let segW = [0.09, 0.08, 0.06, 0.04];
  if (!an.hasFangBottom) { segPts = [[0.70, -0.34], [0.52, -0.16], [0.30, 0.04], [0.04, 0.08]]; segW = [0.07, 0.09, 0.11, 0.13]; }
  const tickEndExt = an.hasFangBottom ? 0 : (face.mouthRefined ? Ux * 0.44 : Ux * 0.06);
  let anchorL = innerLx - tickEndExt, anchorR = innerRx + tickEndExt;
  if (!an.hasFangBottom && amount > 0 && typeof ocxO === "number" && typeof orxO === "number" && orxO > 0) {
    anchorR = Math.min(anchorR, ocxO + orxO - Ux * 0.10);
    anchorL = Math.max(anchorL, ocxO - orxO + Ux * 0.10);
  }
  let sideScaleL = 1, sideScaleR = 1;
  let fangRunL = 0.62, fangRunR = 0.62, fangWUxL = 0.28, fangWUxR = 0.28;
  if (an.hasFangBottom) {
    if (face.leftFang) { fangWUxL = mapBox(face.leftFang, src).w / Math.max(1, Ux); fangRunL = clamp(fangWUxL + 0.34, 0.62, 1.35); }
    if (face.rightFang) { fangWUxR = mapBox(face.rightFang, src).w / Math.max(1, Ux); fangRunR = clamp(fangWUxR + 0.34, 0.62, 1.35); }
  }
  try {
    const sctx3 = src.canvas.getContext("2d");
    const sumBg = [0, 0, 0];
    [[2, 2], [W - 3, 2]].forEach((cp) => { const px3 = sctx3.getImageData(clamp(cp[0], 0, W - 1), clamp(cp[1], 0, H - 1), 1, 1).data; sumBg[0] += px3[0]; sumBg[1] += px3[1]; sumBg[2] += px3[2]; });
    const bgR = sumBg[0] / 2, bgG = sumBg[1] / 2, bgB = sumBg[2] / 2;
    const fangBoxesT = [];
    if (an.hasFangBottom) {
      if (face.leftFang) { const fbLT = mapBox(face.leftFang, src); fangBoxesT.push({ x0: fbLT.x - 2, x1: fbLT.x + fbLT.w + 2, y0: fbLT.y - 2, y1: fbLT.y + fbLT.h + 2 }); }
      if (face.rightFang) { const fbRT = mapBox(face.rightFang, src); fangBoxesT.push({ x0: fbRT.x - 2, x1: fbRT.x + fbRT.w + 2, y0: fbRT.y - 2, y1: fbRT.y + fbRT.h + 2 }); }
    }
    const scanSide = (anchorX, sign, runUx) => {
      const tipX = anchorX + sign * runUx * Ux, tipY = Ax - (an.hasFangBottom ? 0.26 : 0.27) * Ux;
      const steps = Math.max(4, Math.round(Math.hypot(tipX - anchorX, tipY - Ax)));
      let badRun = 0, allowed = steps;
      for (let sti = 1; sti <= steps; sti++) {
        const sx = Math.round(anchorX + (tipX - anchorX) * sti / steps), sy = Math.round(Ax + (tipY - Ax) * sti / steps);
        if (sx < 0 || sx >= W || sy < 0 || sy >= H) { allowed = sti - 1; break; }
        const spx = sctx3.getImageData(sx, sy, 1, 1).data;
        const sSatPx = Math.max(spx[0], spx[1], spx[2]) - Math.min(spx[0], spx[1], spx[2]);
        const sLumPx = 0.299 * spx[0] + 0.587 * spx[1] + 0.114 * spx[2];
        let badPx = Math.hypot(spx[0] - bgR, spx[1] - bgG, spx[2] - bgB) < 42 || (sSatPx < 26 && sLumPx >= 30 && sLumPx < 190 && !(spx[1] >= spx[0] + 10 && spx[1] >= spx[2] + 15));
        if (badPx && fangBoxesT.length) { for (let fbiT = 0; fbiT < fangBoxesT.length; fbiT++) { const fbT = fangBoxesT[fbiT]; if (sx >= fbT.x0 && sx <= fbT.x1 && sy >= fbT.y0 && sy <= fbT.y1) { badPx = false; break; } } }
        if (!an.hasFangBottom && (sti - 1) * (Math.hypot(tipX - anchorX, tipY - Ax) / steps) < Ux * 0.18) continue;
        if (badPx) { badRun++; if (badRun >= 3) { allowed = sti - 3; break; } } else badRun = 0;
      }
      return clamp(allowed / steps, 0.30, 1);
    };
    sideScaleL = scanSide(anchorL, -1, fangRunL);
    sideScaleR = scanSide(anchorR, 1, fangRunR);
  } catch (e) { /* scan optional */ }
  const tickSeg = (anchorX, sign, dyU, wScale, col, alpha, xScale) => {
    const xs = xScale || 1;
    ctx.strokeStyle = col; ctx.globalAlpha = alpha; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (let si = 0; si < segPts.length - 1; si++) {
      ctx.lineWidth = Math.max(stepPx * 0.9, Ux * (segW[si] + segW[si + 1]) / 2 * wScale);
      ctx.beginPath();
      ctx.moveTo(snap(anchorX + sign * segPts[si][0] * Ux * xs), snap(Ax + (segPts[si][1] + dyU) * Ux));
      ctx.lineTo(snap(anchorX + sign * segPts[si + 1][0] * Ux * xs), snap(Ax + (segPts[si + 1][1] + dyU) * Ux));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  const effSideT = getEffSmileSide();
  let sideL = effSideT !== "right", sideR = effSideT !== "left";
  if (an.hasFangBottom) {
    if (sideL && sideScaleL * fangRunL - fangWUxL < 0.15) sideL = false;
    if (sideR && sideScaleR * fangRunR - fangWUxR < 0.15) sideR = false;
  }
  const haloW = 1.15;
  if (sideL) tickSeg(anchorL, -1, 0.01, haloW, tickCol, 0.25, fangRunL / 0.62 * sideScaleL);
  if (sideR) tickSeg(anchorR, 1, 0.01, haloW, tickCol, 0.25, fangRunR / 0.62 * sideScaleR);
  if (sideL) tickSeg(anchorL, -1, 0, 1, tickCol, 1, fangRunL / 0.62 * sideScaleL);
  if (sideR) tickSeg(anchorR, 1, 0, 1, tickCol, 1, fangRunR / 0.62 * sideScaleR);
  const isSrcCreamT = (pxT, pyT, srcDataT, srcWT, srcHT) => {
    if (pxT < 0 || pyT < 0 || pxT >= srcWT || pyT >= srcHT) return false;
    const siT = (pyT * srcWT + pxT) * 4;
    if (srcDataT[siT + 3] < 10) return false;
    const rT = srcDataT[siT], gT = srcDataT[siT + 1], bT = srcDataT[siT + 2];
    const lumT = 0.299 * rT + 0.587 * gT + 0.114 * bT;
    const satT = Math.max(rT, gT, bT) - Math.min(rT, gT, bT);
    return lumT > 175 && satT < 85 && (rT + bT) / 2 >= gT - 20;
  };
  if (amount > 0 && !info.darkMode) {
    if (sideL) tickSeg(innerLx, -1, 0.06, 0.5, rgbStr(info.top), 1);
    if (sideR) tickSeg(innerRx, 1, 0.06, 0.5, rgbStr(info.top), 1);
    try {
      const srcDataT = src.canvas.getContext("2d").getImageData(0, 0, src.canvas.width, src.canvas.height).data;
      const srcWT = src.canvas.width, srcHT = src.canvas.height;
      ctx.fillStyle = toothColT;
      const tw = Math.max(stepPx, Ux * 0.12), th = Math.max(stepPx, Ux * 0.10);
      [innerLx, innerRx].forEach((anchorX, sideIdx) => {
        if (sideIdx === 0 && !sideL) return;
        if (sideIdx === 1 && !sideR) return;
        const sgn = sideIdx === 0 ? -1 : 1;
        for (let ti = 0; ti < 3; ti++) {
          const tt = ti / 2;
          const cx = snap(anchorX + sgn * (0.46 - 0.34 * tt) * Ux);
          const cy = snap(Ax + (-0.06 + 0.20 * tt) * Ux);
          for (let pxT2 = Math.round(cx - tw / 2); pxT2 < Math.round(cx + tw / 2); pxT2++)
            for (let pyT2 = Math.round(cy - th / 2); pyT2 < Math.round(cy + th / 2); pyT2++)
              if (isSrcCreamT(pxT2, pyT2, srcDataT, srcWT, srcHT)) ctx.fillRect(pxT2, pyT2, 1, 1);
        }
      });
    } catch (e) { /* optional */ }
  }
  try {
    const tkXb0 = clamp(Math.round(Math.min(innerLx, innerRx) - Ux * 0.75), 0, W - 1), tkXb1 = clamp(Math.round(Math.max(innerLx, innerRx) + Ux * 0.75), tkXb0 + 1, W);
    const tkYb0 = clamp(Math.round(Ax - Ux * 0.45), 0, H - 1), tkYb1 = clamp(Math.round(Ax + Ux * 0.45), tkYb0 + 1, H);
    const tkWb = tkXb1 - tkXb0, tkHb = tkYb1 - tkYb0;
    const tkId = ctx.getImageData(tkXb0, tkYb0, tkWb, tkHb);
    const tkD = tkId.data; let tkChanged = false;
    const tkSrc = src.canvas.getContext("2d").getImageData(tkXb0, tkYb0, tkWb, tkHb).data;
    for (let tky = 0; tky < tkHb; tky++) for (let tkx = 0; tkx < tkWb; tkx++) {
      const tki = (tky * tkWb + tkx) * 4;
      const trC = tkD[tki], tgC = tkD[tki + 1], tbC = tkD[tki + 2];
      const tLumC = 0.299 * trC + 0.587 * tgC + 0.114 * tbC;
      if (tLumC <= 165 || Math.max(trC, tgC, tbC) - Math.min(trC, tgC, tbC) >= 90) continue;
      if (isSrcCreamT(tkXb0 + tkx, tkYb0 + tky, tkSrc, src.canvas.width, src.canvas.height)) continue;
      tkD[tki] = tkSrc[tki]; tkD[tki + 1] = tkSrc[tki + 1]; tkD[tki + 2] = tkSrc[tki + 2]; tkD[tki + 3] = 255; tkChanged = true;
    }
    if (tkChanged) ctx.putImageData(tkId, tkXb0, tkYb0);
  } catch (e) { /* optional */ }
  if (!effSideT) {
    if (sideL) tickSeg(anchorL, -1, 0.09, 0.45, rgbStr(lipRgbT, 0.85), 1, fangRunL / 0.62 * sideScaleL);
    if (sideR) tickSeg(anchorR, 1, 0.09, 0.45, rgbStr(lipRgbT, 0.85), 1, fangRunR / 0.62 * sideScaleR);
  }
  try {
    const clX0 = clamp(Math.round(Math.min(anchorL, anchorR) - Ux * 1.5), 0, W - 1);
    const clX1 = clamp(Math.round(Math.max(anchorL, anchorR) + Ux * 1.5), clX0 + 1, W);
    const clY0 = clamp(Math.round(Ax - Ux * 0.6), 0, H - 1);
    const clY1 = clamp(Math.round(Ax + Ux * 0.5), clY0 + 1, H);
    const clW = clX1 - clX0, clH = clY1 - clY0;
    const srcDatT = src.canvas.getContext("2d").getImageData(clX0, clY0, clW, clH).data;
    const canDatT = ctx.getImageData(clX0, clY0, clW, clH);
    const cdT = canDatT.data; let touchedT = false;
    for (let cli = 0; cli < srcDatT.length; cli += 4) {
      if (srcDatT[cli + 3] < 10) continue;
      const srT = srcDatT[cli], sgT = srcDatT[cli + 1], sbT = srcDatT[cli + 2];
      const sSatT = Math.max(srT, sgT, sbT) - Math.min(srT, sgT, sbT);
      const sLumT = 0.299 * srT + 0.587 * sgT + 0.114 * sbT;
      let isArmorT = sSatT < 26 && sLumT >= 30 && sLumT < 190 && !(sgT >= srT + 10 && sgT >= sbT + 15);
      if (isArmorT && !an.hasFangBottom && amount > 0 && typeof ocxO === "number" && typeof orxO === "number" && orxO > 0) {
        const piT = cli / 4, pxT = clX0 + (piT % clW), pyT = clY0 + Math.floor(piT / clW);
        const skipDroopT = (sideR && pxT > ocxO + orxO - 1 && pxT < anchorR + Ux * 0.9 && pyT > Ax - Ux * 0.15 && pyT < Ax + Ux * 0.55) || (sideL && pxT < ocxO - orxO + 1 && pxT > anchorL - Ux * 0.9 && pyT > Ax - Ux * 0.15 && pyT < Ax + Ux * 0.55);
        if (skipDroopT) isArmorT = false;
      }
      if (isArmorT) { cdT[cli] = srT; cdT[cli + 1] = sgT; cdT[cli + 2] = sbT; cdT[cli + 3] = srcDatT[cli + 3]; touchedT = true; }
    }
    if (touchedT) ctx.putImageData(canDatT, clX0, clY0);
  } catch (e) { /* optional */ }
}