// Живописец рта: якоря → закрытая улыбка ИЛИ открытый овал/линза.
// 🆕 овал разговора без клыков уменьшен (~20–25% по высоте).
// 🆕 в кадрах улыбки остатки старой линии губ стираются (eraseOldMouthLine).
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox } from "../core/canvas";
import { sampleDarkColor, rgbStr } from "../core/color";
import { mouthAnchors1000, mouthInteriorColors, refineMouthLine1000, pasteFangPixels } from "./anchors";
import { drawClosedSmileFlick, drawTurnedSmileClosed, drawFangSmileClosed } from "./closed";
import { drawTicks } from "./ticks";
import { paintSmileLens } from "./lens";
import { eraseOldMouthLine } from "./erase-old-line";
import { smileSideForFace } from "../smile-side";
import type { MouthCtx } from "./ctx";

export function paintRefMouth(canvas, src, face, amount, smile, pastFang?) {
  if (!face.mouthRefined) { try { const mlr0 = refineMouthLine1000(src, face); if (mlr0) face = Object.assign({}, face, { mouthRefined: mlr0 }); } catch (e) { /* keep raw */ } }
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const an = mouthAnchors1000(face);
  const Ux = an.U / 1000 * W;
  const pastFangO = !!pastFang && an.hasFangBottom;
  const innerLx = an.innerL / 1000 * W, innerRx = an.innerR / 1000 * W;
  let Ax = an.top1000 / 1000 * H - (an.hasFangBottom ? Ux * 0.05 : 0);
  if (an.hasFangBottom && face.mouthRefined) {
    const refTop1000 = face.mouthRefined.top1000;
    const inNsMouthBand = refTop1000 >= face.mouth.y - face.mouth.h * 2.2 && refTop1000 <= face.mouth.y + face.mouth.h * 2.2;
    if (inNsMouthBand) Ax = refTop1000 / 1000 * H;
    else {
      const fangH1000 = Math.max(face.leftFang ? face.leftFang.h : 0, face.rightFang ? face.rightFang.h : 0);
      const topDiff1000 = an.top1000 - refTop1000;
      const topBound1000 = Math.max(an.U * 0.25, fangH1000 * 0.4);
      if (Math.abs(topDiff1000) >= an.U * 0.06 && Math.abs(topDiff1000) <= topBound1000) Ax = refTop1000 / 1000 * H;
    }
  }
  let teethLineO = null;
  let mbT;
  {
    try {
      const sdT = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      mbT = mapBox(face.mouth, src);
      const ty0 = clamp(Math.round(Math.min(mbT.y, Ax)) - 2, 0, H - 1), ty1 = clamp(Math.round(Math.max(mbT.y + mbT.h, Ax) + Ux * 0.45), ty0 + 1, H);
      const centersT = [];
      if (face.mouthRefined) centersT.push((face.mouthRefined.innerL + face.mouthRefined.innerR) / 2 / 1000 * W);
      centersT.push((innerLx + innerRx) / 2);
      centersT.push(mbT.x + mbT.w / 2);
      const uRefT = face.mouthRefined ? (face.mouthRefined.innerR - face.mouthRefined.innerL) / 1000 * W : Ux;
      const halvesT = [clamp(uRefT * 0.22, 5, 18), clamp(uRefT * 0.13, 4, 11)];
      const midBoxT = mbT.y + mbT.h / 2; let bestDistT = 1e18;
      const darkThrT = 0.75;
      for (let ciOff = 0; ciOff < centersT.length; ciOff++) for (let hiT2 = 0; hiT2 < halvesT.length; hiT2++) {
        const cxT = centersT[ciOff], halfT = halvesT[hiT2];
        const tx0 = clamp(Math.round(cxT - halfT), 0, W - 1), tx1 = clamp(Math.round(cxT + halfT), tx0 + 1, W);
        const trW = Math.max(4, tx1 - tx0);
        const brightRowT = [], darkRowT = [];
        for (let ty = ty0; ty <= ty1; ty++) {
          let bnT = 0, dnT = 0; const rowT = ty * W * 4;
          for (let tx = tx0; tx < tx1; tx++) {
            const tiT = rowT + tx * 4;
            if (sdT[tiT + 3] < 10) continue;
            const lumT = 0.299 * sdT[tiT] + 0.587 * sdT[tiT + 1] + 0.114 * sdT[tiT + 2];
            if (lumT > 165) bnT++; else if (lumT < 75) dnT++;
          }
          brightRowT.push(bnT / trW); darkRowT.push(dnT / trW);
        }
        const bandCountT = (loT, hiT) => { let nT = 0; for (let kT2 = Math.max(0, loT); kT2 <= Math.min(darkRowT.length - 1, hiT); kT2++) if (brightRowT[kT2] >= 0.75) nT++; return nT; };
        for (let ciT = 0; ciT < darkRowT.length; ciT++) {
          if (darkRowT[ciT] < darkThrT || darkRowT[ciT - 1] >= darkThrT) continue;
          if (bandCountT(ciT - 7, ciT - 2) < 3 || bandCountT(ciT + 2, ciT + 7) < 3) continue;
          let cEndT = ciT; while (cEndT + 1 < darkRowT.length && darkRowT[cEndT + 1] >= darkThrT) cEndT++;
          const ctrT = ty0 + (ciT + cEndT) / 2 + 0.5;
          const distT = Math.abs(ctrT - midBoxT);
          if (distT < bestDistT) { bestDistT = distT; teethLineO = ctrT; }
        }
      }
      if (teethLineO !== null) Ax = teethLineO;
    } catch (e) { teethLineO = null; }
  }
  const info = mouthInteriorColors(src, face);
  let alreadySmiling = face.mouthSmiling === true;
  const mb = mapBox(face.mouth, src);
  let effSmileSide = null, effSideTried = false;
  function getEffSmileSide() {
    if (effSideTried) return effSmileSide;
    effSideTried = true;
    if (face.smileSide) { effSmileSide = face.smileSide; return effSmileSide; }
    try { const ssE = smileSideForFace(src, face); if (ssE) effSmileSide = ssE; } catch (e) { /* frontal */ }
    return effSmileSide;
  }
  let lipThrC = null;
  function getLipThrC() {
    if (lipThrC !== null) return lipThrC;
    try {
      const mbT2 = mapBox(face.mouth, src);
      const dT = src.canvas.getContext("2d").getImageData(clamp(Math.round(mbT2.x), 0, W - 1), clamp(Math.round(mbT2.y), 0, H - 1), Math.max(1, Math.round(mbT2.w)), Math.max(1, Math.round(mbT2.h))).data;
      const lumsT = [];
      for (let ti2 = 0; ti2 < dT.length; ti2 += 16) { if (dT[ti2 + 3] < 10) continue; lumsT.push(0.299 * dT[ti2] + 0.587 * dT[ti2 + 1] + 0.114 * dT[ti2 + 2]); }
      lumsT.sort((a, b) => a - b);
      const medT = lumsT.length ? lumsT[Math.floor(lumsT.length / 2)] : 140;
      lipThrC = clamp(medT * 0.72, 65, 115);
    } catch (e) { lipThrC = 100; }
    return lipThrC;
  }
  function findCenterRun(dataR, y0R, y1R, winLR, winRR, cxR, bandHalfR, thrR, refYR) {
    let bestR = null;
    for (let ryR = y0R; ryR <= y1R; ryR++) {
      let rsR = -1, lastR = -99, gapR = 0;
      const flushR = (endR) => {
        if (rsR < 0) return;
        const LR = rsR, RR = endR;
        if (RR < cxR - bandHalfR || LR > cxR + bandHalfR) return;
        const lenR = RR - LR + 1;
        const scoreR = lenR - 0.8 * Math.abs(ryR - refYR);
        if (!bestR || scoreR > bestR.score) bestR = { y: ryR, L: LR, R: RR, len: lenR, score: scoreR };
      };
      for (let rxR = winLR; rxR <= winRR; rxR++) {
        const iiR = (ryR * W + rxR) * 4;
        if (dataR[iiR + 3] >= 10 && (0.299 * dataR[iiR] + 0.587 * dataR[iiR + 1] + 0.114 * dataR[iiR + 2]) < thrR) { if (rsR < 0) rsR = rxR; lastR = rxR; gapR = 0; }
        else if (rsR >= 0 && ++gapR > 2) { flushR(lastR); rsR = -1; lastR = -99; gapR = 0; }
      }
      if (rsR >= 0) flushR(lastR);
    }
    return bestR;
  }
  if (amount > 0 && !alreadySmiling && face.mouthSmiling === undefined) {
    try {
      const sdAsm = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const cxAsm = clamp(Math.round((innerLx + innerRx) / 2), 0, W - 1);
      const bestAsm = findCenterRun(sdAsm, clamp(Math.round(Ax - Ux * 0.35), 0, H - 1), clamp(Math.round(Ax + Ux * 0.60), 0, H - 1), clamp(Math.round(cxAsm - Ux * 1.6), 0, W - 1), clamp(Math.round(cxAsm + Ux * 1.6), 0, W - 1), cxAsm, Ux * 0.45, getLipThrC(), Ax);
      if (bestAsm && bestAsm.len >= Math.max(8, (innerRx - innerLx) * 0.4)) {
        const stepAsm = Math.max(1, W / Math.max(1, src.canvas.width));
        const thrAsm = getLipThrC();
        const cyAtAsm = (xxAsm) => {
          let bestYAsm = -1, bestDAsm = 1e9;
          const yy0Asm = clamp(Math.round(bestAsm.y - Ux * 0.5), 0, H - 1);
          const yy1Asm = clamp(Math.round(bestAsm.y + Ux * 0.5), yy0Asm, H - 1);
          for (let yyAsm = yy0Asm; yyAsm <= yy1Asm; yyAsm++) {
            const iiAsm = (yyAsm * W + xxAsm) * 4;
            if (sdAsm[iiAsm + 3] >= 10 && (0.299 * sdAsm[iiAsm] + 0.587 * sdAsm[iiAsm + 1] + 0.114 * sdAsm[iiAsm + 2]) < thrAsm) {
              const ddAsm = Math.abs(yyAsm - bestAsm.y);
              if (ddAsm < bestDAsm) { bestDAsm = ddAsm; bestYAsm = yyAsm; }
            }
          }
          return bestYAsm;
        };
        const cyCAsm = cyAtAsm(cxAsm), cyLAsm = cyAtAsm(clamp(Math.round(bestAsm.L + bestAsm.len * 0.06), 0, W - 1)), cyRAsm = cyAtAsm(clamp(Math.round(bestAsm.R - bestAsm.len * 0.06), 0, W - 1));
        if (cyCAsm >= 0 && cyLAsm >= 0 && cyRAsm >= 0) {
          const liftAsm = Math.max(stepAsm * 3, Ux * 0.18);
          if (cyCAsm - cyLAsm >= liftAsm && cyCAsm - cyRAsm >= liftAsm) alreadySmiling = true;
        }
      }
    } catch (e) { /* optional */ }
  }
  if (alreadySmiling) { if (amount > 0) smile = true; else if (smile) smile = false; }
  function restoreBgSpill() {
    try {
      const bx0 = clamp(Math.round(Math.min(innerLx, innerRx) - Ux * 2.2), 0, W - 1);
      const bx1 = clamp(Math.round(Math.max(innerLx, innerRx) + Ux * 2.2), bx0 + 1, W);
      const by0 = clamp(Math.round(Ax - Ux * 1.2), 0, H - 1);
      const by1 = clamp(Math.round(Ax + Ux * 2.0), by0 + 1, H);
      const bw2 = bx1 - bx0, bh2 = by1 - by0;
      if (bw2 < 4 || bh2 < 4) return;
      const sctxB = src.canvas.getContext("2d");
      const sdataB = sctxB.getImageData(bx0, by0, bw2, bh2).data;
      const cornersB = [];
      [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]].forEach((cp) => { const pp = sctxB.getImageData(clamp(cp[0], 0, W - 1), clamp(cp[1], 0, H - 1), 1, 1).data; if (pp[3] >= 10) cornersB.push([pp[0], pp[1], pp[2]]); });
      const isBgB = (idxB) => {
        const iB = idxB * 4;
        if (sdataB[iB + 3] < 10) return true;
        if (!cornersB.length) return false;
        const rB = sdataB[iB], gB = sdataB[iB + 1], bB = sdataB[iB + 2];
        for (let ciB = 0; ciB < cornersB.length; ciB++) { const cB = cornersB[ciB]; if ((rB - cB[0]) ** 2 + (gB - cB[1]) ** 2 + (bB - cB[2]) ** 2 < 900) return true; }
        return false;
      };
      const visB = new Uint8Array(bw2 * bh2), stackB = [];
      const seedB = (xB, yB) => { const idB = yB * bw2 + xB; if (!visB[idB] && isBgB(idB)) { visB[idB] = 1; stackB.push(idB); } };
      for (let sxB = 0; sxB < bw2; sxB++) { seedB(sxB, 0); seedB(sxB, bh2 - 1); }
      for (let syB = 0; syB < bh2; syB++) { seedB(0, syB); seedB(bw2 - 1, syB); }
      while (stackB.length) {
        const curB = stackB.pop(), cxB = curB % bw2, cyB = Math.floor(curB / bw2);
        if (cxB > 0 && !visB[curB - 1] && isBgB(curB - 1)) { visB[curB - 1] = 1; stackB.push(curB - 1); }
        if (cxB < bw2 - 1 && !visB[curB + 1] && isBgB(curB + 1)) { visB[curB + 1] = 1; stackB.push(curB + 1); }
        if (cyB > 0 && !visB[curB - bw2] && isBgB(curB - bw2)) { visB[curB - bw2] = 1; stackB.push(curB - bw2); }
        if (cyB < bh2 - 1 && !visB[curB + bw2] && isBgB(curB + bw2)) { visB[curB + bw2] = 1; stackB.push(curB + bw2); }
      }
      const cdataB = ctx.getImageData(bx0, by0, bw2, bh2);
      const cdB = cdataB.data; let touchedB = false;
      const tkX0B = Math.min(innerLx, innerRx) - Ux * 1.5, tkX1B = Math.max(innerLx, innerRx) + Ux * 1.5;
      const tkY0B = Ax - Ux * 0.6, tkY1B = Ax + Ux * 0.5;
      for (let viB = 0; viB < visB.length; viB++) {
        if (!visB[viB]) continue;
        if (smile) { const tkxB = bx0 + (viB % bw2), tkyB = by0 + Math.floor(viB / bw2); if (tkxB >= tkX0B && tkxB <= tkX1B && tkyB >= tkY0B && tkyB <= tkY1B) continue; }
        if (typeof ocxO === "number" && typeof orxO === "number" && orxO > 0 && typeof bendYAtO === "function") {
          const ovxB = bx0 + (viB % bw2), ovyB = by0 + Math.floor(viB / bw2);
          const useAxB = (typeof blkO === "number" && blkO > 1 && typeof axisXOp === "number");
          const odxB = ((ovxB + (useAxB ? 0.5 : 0)) - (useAxB ? axisXOp : ocxO)) / orxO;
          if (Math.abs(odxB) < 1) {
            const oexpB = (typeof expO === "number" ? expO : 2);
            const osinB = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(odxB), oexpB)), 1 / oexpB);
            const oampB = (typeof ampScaleO === "function") ? ampScaleO(ovxB) : 1;
            const otopB = (typeof topK_O === "number" ? topK_O : 1), obotB = (typeof botK_O === "number" ? botK_O : 1);
            const ocyB = bendYAtO(ovxB) + (useAxB && typeof axisYOp === "number" ? axisYOp - ocyO : 0);
            if (ovyB >= ocyB - oryO * otopB * osinB * oampB - 1 && ovyB <= ocyB + oryO * obotB * osinB * oampB + 1) continue;
          }
        }
        const siB = viB * 4; cdB[siB] = sdataB[siB]; cdB[siB + 1] = sdataB[siB + 1]; cdB[siB + 2] = sdataB[siB + 2]; cdB[siB + 3] = sdataB[siB + 3]; touchedB = true;
      }
      if (touchedB) ctx.putImageData(cdataB, bx0, by0);
    } catch (e) { /* optional */ }
  }
  const C: MouthCtx = {
    canvas, ctx, src, face, W, H, an, Ux, innerLx, innerRx, Ax, info, mb, amount, smile,
    pastFangO, teethLineO, alreadySmiling, getLipThrC, findCenterRun, getEffSmileSide, restoreBgSpill,
  };
  if (amount <= 0) {
    if (smile) {
      const effClosed = getEffSmileSide();
      let turnedDrawn = false;
      if (effClosed) {
        if (an.hasFangBottom) {
          turnedDrawn = drawFangSmileClosed(C, effClosed, pastFangO);
          if (!turnedDrawn) drawClosedSmileFlick(C, effClosed);
        } else {
          turnedDrawn = drawTurnedSmileClosed(C, effClosed);
          if (!turnedDrawn) drawClosedSmileFlick(C, effClosed);
        }
        turnedDrawn = true;
      }
      if (!turnedDrawn && an.hasFangBottom) {
        try { drawFangSmileClosed(C, "left", false); drawFangSmileClosed(C, "right", false); } catch (e) { /* optional */ }
      }
      if (!turnedDrawn) drawTicks(C);
      pasteFangPixels(canvas, src, face, 0);
      eraseOldMouthLine(C);
      restoreBgSpill();
    }
    return info;
  }
  const gapO = Math.max(2, innerRx - innerLx);
  let ocxO = (innerLx + innerRx) / 2;
  let orxO = an.hasFangBottom ? gapO * 0.60 : gapO / 2 + (face.mouthRefined ? gapO * 0.12 : gapO * 0.06);
  // 🆕 безклыкастый овал разговора уменьшен по высоте (~20–25%)
  let oryO = Math.max(1.2, an.hasFangBottom ? gapO * 0.52 * (0.25 + 0.21 * amount * amount) : orxO * (0.14 + 0.16 * amount * amount));
  let ocyO = Ax;
  let expO = 2;
  let bendSmileO = null, bentOvalO = false;
  if (an.hasFangBottom && smile && !bentOvalO) {
    const effFangO = getEffSmileSide();
    if (effFangO) { bendSmileO = effFangO; bentOvalO = true; }
  }
  let acceptedRunO129 = false;
  if (!an.hasFangBottom) {
    try {
      const sdO = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const cxO = clamp(Math.round((innerLx + innerRx) / 2), 0, W - 1);
      const bestO = findCenterRun(sdO, clamp(Math.round(Ax - Ux * 0.35), 0, H - 1), clamp(Math.round(Ax + Ux * 0.60), 0, H - 1), clamp(Math.round(cxO - Ux * 1.6), 0, W - 1), clamp(Math.round(cxO + Ux * 1.6), 0, W - 1), cxO, Ux * 0.45, getLipThrC(), Ax);
      if (bestO && bestO.len >= Math.max(8, gapO * 0.55) && bestO.len <= Math.max(gapO * 2.0, mb.w * 1.15, mb.w + Ux * 0.7) && bestO.L >= mb.x - Ux * 0.35 && bestO.R <= mb.x + mb.w + Ux * 0.35) {
        const effOpenO = smile ? getEffSmileSide() : null;
        acceptedRunO129 = true;
        const lipThrO = getLipThrC();
        let droopRO = bestO.R, droopLO = bestO.L, gapDroopR = 0, gapDroopL = 0, doneDroopR = false, doneDroopL = false;
        for (let dxO = 1; dxO <= Math.round(Ux * 0.5); dxO++) {
          let hitR = false, hitL = false;
          for (let dyO = Math.round(Ax); dyO <= Math.round(Ax + Ux * 0.22); dyO++) {
            const cR = bestO.R + dxO, cL = bestO.L - dxO;
            if (cR >= 0 && cR < W) { const iR = (dyO * W + cR) * 4; if (sdO[iR + 3] >= 10 && 0.299 * sdO[iR] + 0.587 * sdO[iR + 1] + 0.114 * sdO[iR + 2] < lipThrO) hitR = true; }
            if (cL >= 0 && cL < W) { const iL = (dyO * W + cL) * 4; if (sdO[iL + 3] >= 10 && 0.299 * sdO[iL] + 0.587 * sdO[iL + 1] + 0.114 * sdO[iL + 2] < lipThrO) hitL = true; }
          }
          if (!doneDroopR) { if (hitR) { droopRO = bestO.R + dxO; gapDroopR = 0; } else if (++gapDroopR > 1) doneDroopR = true; }
          if (!doneDroopL) { if (hitL) { droopLO = bestO.L - dxO; gapDroopL = 0; } else if (++gapDroopL > 1) doneDroopL = true; }
          if (doneDroopR && doneDroopL) break;
        }
        let endLO = Math.min(bestO.L - Ux * 0.27, droopLO - Ux * 0.10);
        let endRO = Math.max(bestO.R + Ux * 0.27, droopRO + Ux * 0.10);
        if (smile && effOpenO === "right") endRO = Math.max(endRO, bestO.R + Ux * 0.35);
        if (smile && effOpenO === "left") endLO = Math.min(endLO, bestO.L - Ux * 0.35);
        ocxO = (endLO + endRO) / 2;
        orxO = (endRO - endLO) / 2;
        ocyO = bestO.y;
        oryO = clamp(Math.max(oryO * 1.15, orxO * (0.14 + 0.22 * amount * amount) * 0.8), 1.2, Math.max(1.2, orxO * (0.14 + 0.22 * amount * amount)));
        expO = 2.6;
        if (smile && effOpenO) { bendSmileO = effOpenO; bentOvalO = true; }
      }
    } catch (e) { /* optional */ }
  }
  let smileChainO = null;
  if (!an.hasFangBottom && alreadySmiling && teethLineO === null) {
    try {
      const sdCh = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const thrCh = getLipThrC();
      const lumCh = (xCh, yCh) => { const iCh = (yCh * W + xCh) * 4; return 0.299 * sdCh[iCh] + 0.587 * sdCh[iCh + 1] + 0.114 * sdCh[iCh + 2]; };
      const y0Ch = clamp(Math.round(Ax - Ux * 1.15), 0, H - 1), y1Ch = clamp(Math.round(Ax + Ux * 0.65), y0Ch, H - 1);
      const segNearCh = (xCh, refYCh) => {
        const segsCh = []; let syCh = y0Ch;
        while (syCh <= y1Ch) {
          const iiCh = (syCh * W + xCh) * 4;
          if (sdCh[iiCh + 3] >= 10 && lumCh(xCh, syCh) < thrCh) {
            const aCh = syCh;
            while (syCh <= y1Ch && sdCh[(syCh * W + xCh) * 4 + 3] >= 10 && lumCh(xCh, syCh) < thrCh) syCh++;
            segsCh.push({ cy: (aCh + syCh - 1) / 2, th: syCh - aCh });
          } else syCh++;
        }
        if (!segsCh.length) return null;
        segsCh.sort((pCh, qCh) => Math.abs(pCh.cy - refYCh) - Math.abs(qCh.cy - refYCh));
        return Math.abs(segsCh[0].cy - refYCh) <= Math.max(3, Ux * 0.35) ? segsCh[0] : null;
      };
      const cxCh = clamp(Math.round((innerLx + innerRx) / 2), 0, W - 1);
      const startCh = segNearCh(cxCh, ocyO);
      if (startCh) {
        const colsCh = {};
        colsCh[cxCh] = { cy: startCh.cy, th: startCh.th };
        for (let dirCh = -1; dirCh <= 1; dirCh += 2) {
          let prevCyCh = startCh.cy, missCh = 0;
          for (let xCh = cxCh + dirCh; xCh >= 0 && xCh < W; xCh += dirCh) {
            const segCh = segNearCh(xCh, prevCyCh);
            if (segCh) { colsCh[xCh] = { cy: segCh.cy, th: segCh.th }; prevCyCh = segCh.cy; missCh = 0; }
            else if (++missCh > 2) break;
          }
        }
        const xsCh = Object.keys(colsCh).map(Number).sort((a, b) => a - b);
        if (xsCh.length >= Math.max(10, gapO * 0.8)) {
          const avgCh = (arrCh) => { let sCh = 0; arrCh.forEach((vCh) => { sCh += vCh; }); return arrCh.length ? sCh / arrCh.length : 0; };
          const ctrCysCh = [];
          for (let ciCh = -2; ciCh <= 2; ciCh++) if (colsCh[cxCh + ciCh]) ctrCysCh.push(colsCh[cxCh + ciCh].cy);
          const endCysCh = (fromCh) => { const outCh = []; for (let tiCh = 0; tiCh < 5; tiCh++) { const txxCh = fromCh + (fromCh === xsCh[0] ? tiCh : -tiCh); if (colsCh[txxCh]) outCh.push(colsCh[txxCh].cy); } return outCh; };
          const riseCh = Math.max(avgCh(ctrCysCh) - avgCh(endCysCh(xsCh[0])), avgCh(ctrCysCh) - avgCh(endCysCh(xsCh[xsCh.length - 1])));
          const stepPxCh = Math.max(1, W / Math.max(1, src.canvas.width));
          if (riseCh >= Math.max(stepPxCh * 1.5, Ux * 0.12)) {
            const smoothCh = {};
            xsCh.forEach((xSmCh) => {
              let sSmCh = 0, nSmCh = 0;
              for (let dSmCh = -2; dSmCh <= 2; dSmCh++) if (colsCh[xSmCh + dSmCh]) { sSmCh += colsCh[xSmCh + dSmCh].cy; nSmCh++; }
              smoothCh[xSmCh] = nSmCh ? sSmCh / nSmCh : colsCh[xSmCh].cy;
            });
            smileChainO = { cols: colsCh, smooth: smoothCh, L: xsCh[0], R: xsCh[xsCh.length - 1] };
            ocxO = (smileChainO.L + smileChainO.R) / 2;
            orxO = (smileChainO.R - smileChainO.L) / 2;
            bendSmileO = null; bentOvalO = false;
          }
        }
      }
    } catch (e) { /* optional */ }
  }
  if (teethLineO !== null) ocyO = teethLineO;
  if (!an.hasFangBottom) {
    let capOrxO = Math.max(gapO * 0.62, mb.w * 0.52);
    if (smileChainO) capOrxO = Math.max(capOrxO, (smileChainO.R - smileChainO.L) / 2 + 1);
    if (acceptedRunO129) capOrxO = Math.max(capOrxO, orxO);
    if (capOrxO > 2 && orxO > capOrxO) { orxO = capOrxO; oryO = Math.min(oryO, Math.max(1.2, orxO * (0.14 + 0.22 * amount * amount))); }
  }
  let extendedOvalO = false;
  let dirExtO = 0, outerExtO = 0, tipExtO = 0, farTipO = 0;
  if (an.hasFangBottom && smile && bentOvalO && bendSmileO) {
    dirExtO = bendSmileO === "left" ? -1 : 1;
    const fangExtO = dirExtO > 0 ? face.rightFang : face.leftFang;
    if (fangExtO) {
      const fbExtO = mapBox(fangExtO, src);
      outerExtO = dirExtO > 0 ? fbExtO.x + fbExtO.w : fbExtO.x;
      tipExtO = outerExtO + dirExtO * Ux * 0.44;
      if (mbT) {
        let tipCapO = dirExtO > 0 ? (mbT.x + mbT.w) + mbT.w * 0.25 : mbT.x - mbT.w * 0.25;
        const tipFloorO = dirExtO > 0 ? outerExtO + Ux * 0.30 : outerExtO - Ux * 0.30;
        if (pastFangO && (dirExtO > 0 ? (outerExtO <= tipCapO + Ux * 0.60 && tipFloorO > tipCapO) : (outerExtO >= tipCapO - Ux * 0.60 && tipFloorO < tipCapO))) tipCapO = tipFloorO;
        tipExtO = dirExtO > 0 ? Math.min(tipExtO, tipCapO) : Math.max(tipExtO, tipCapO);
      }
      farTipO = dirExtO > 0 ? (ocxO - orxO) : (ocxO + orxO);
      if (Math.abs(tipExtO - farTipO) > 4) {
        ocxO = (farTipO + tipExtO) / 2;
        orxO = Math.abs(tipExtO - farTipO) / 2;
        extendedOvalO = true;
      }
    }
  }
  if (an.hasFangBottom && !extendedOvalO) orxO *= 0.35 + 0.65 * clamp(amount, 0, 1);
  const frontalBendO = an.hasFangBottom && smile && !bendSmileO;
  const liftAtO = (x) => {
    if (!bendSmileO && !frontalBendO) return 0;
    let tO = frontalBendO && !bendSmileO ? Math.abs(x - ocxO) / Math.max(1, orxO) : bendSmileO === "right" ? (x - ocxO) / Math.max(1, orxO) : (ocxO - x) / Math.max(1, orxO);
    if (tO <= 0) return 0;
    tO = Math.min(1, tO);
    if (an.hasFangBottom) { const liftAmpF = frontalBendO && !bendSmileO ? 0.26 * (0.55 + 0.45 * clamp(amount, 0, 1)) : 0.26; return Ux * liftAmpF * (tO * tO * (3 - 2 * tO)); }
    return Ux * 0.62 * tO * tO;
  };
  function bendYAtO(x) {
    if (smileChainO && teethLineO === null) {
      const smCh2 = smileChainO.smooth[Math.round(x)];
      if (typeof smCh2 === "number") return smCh2;
      for (let ddCh2 = 1; ddCh2 <= 3; ddCh2++) {
        const sLCh2 = smileChainO.smooth[Math.round(x) - ddCh2], sRCh2 = smileChainO.smooth[Math.round(x) + ddCh2];
        if (typeof sLCh2 === "number" && typeof sRCh2 === "number") return (sLCh2 + sRCh2) / 2;
        if (typeof sLCh2 === "number") return sLCh2;
        if (typeof sRCh2 === "number") return sRCh2;
      }
      return ocyO;
    }
    const tD = clamp((x - ocxO) / Math.max(1, orxO), -1, 1);
    const droopD = an.hasFangBottom ? Ux * 0.03 * tD * tD : 0;
    return ocyO + droopD - liftAtO(x);
  }
  const liftTopO = (bendSmileO || frontalBendO) ? (an.hasFangBottom ? Ux * 0.26 : Ux * 0.42) : 0;
  let topK_O = teethLineO !== null ? 1 : (an.hasFangBottom ? 0.70 : 1);
  let botK_O = teethLineO !== null ? 1 : (an.hasFangBottom ? 1.30 : 1);
  let hangFangO154 = false;
  if (an.hasFangBottom && teethLineO === null) {
    try {
      const sd154 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const cream154 = (xx154, yy154) => {
        const ii154 = (yy154 * W + xx154) * 4;
        if (sd154[ii154 + 3] < 10) return false;
        const r154 = sd154[ii154], g154 = sd154[ii154 + 1], b154 = sd154[ii154 + 2];
        const lum154 = 0.299 * r154 + 0.587 * g154 + 0.114 * b154;
        const sat154 = Math.max(r154, g154, b154) - Math.min(r154, g154, b154);
        return lum154 > 165 && sat154 < 80 && r154 >= g154 - 6;
      };
      let topTot154 = 0, botTot154 = 0, vote154 = 0;
      [face.leftFang, face.rightFang].forEach((fb154) => {
        if (!fb154) return;
        const mb154 = mapBox(fb154, src);
        if (!mb154) return;
        const x0154 = Math.round(mb154.x + mb154.w * 0.15), x1154 = Math.round(mb154.x + mb154.w * 0.85);
        const qh154 = Math.max(2, Math.round(mb154.h * 0.25));
        let ct154 = 0, cb154 = 0;
        for (let yy154 = mb154.y; yy154 < mb154.y + qh154 && yy154 < H; yy154++) for (let xx154 = x0154; xx154 < x1154 && xx154 < W; xx154++) if (cream154(xx154, yy154)) ct154++;
        for (let yy154b = mb154.y + mb154.h - qh154; yy154b < mb154.y + mb154.h && yy154b < H; yy154b++) for (let xx154b = x0154; xx154b < x1154 && xx154b < W; xx154b++) if (cream154(xx154b, yy154b)) cb154++;
        if (ct154 + cb154 >= 20) { vote154++; topTot154 += ct154; botTot154 += cb154; }
      });
      if (vote154 && topTot154 > botTot154 * 1.35) hangFangO154 = true;
    } catch (e154) { /* optional */ }
  }
  if (hangFangO154) { topK_O = 0.70; botK_O = 1.30; }
  const ampScaleO = (xx) => {
    if (!extendedOvalO) return 1;
    const extBaseO = dirExtO > 0 ? innerRx : innerLx;
    const beyondO = dirExtO > 0 ? (xx - extBaseO) : (extBaseO - xx);
    if (beyondO <= 0) return 1;
    const tBeyO = clamp(beyondO / Math.max(1, Math.abs(outerExtO - extBaseO) + Ux * 0.44), 0, 1);
    return 1 - 0.78 * tBeyO;
  };
  const topYO = ocyO - oryO * topK_O - liftTopO, botYO = ocyO + oryO * botK_O;
  const blkO = an.hasFangBottom ? clamp(Math.round(gapO / 13), 2, 6) : 1;
  const axisYOp = Math.round(ocyO), axisXOp = Math.round(ocxO);
  Object.assign(C, { gapO, ocxO, orxO, ocyO, oryO, blkO, bendSmileO, extendedOvalO, outerExtO, tipExtO, farTipO });
  if (an.hasFangBottom && smile && bentOvalO && bendSmileO && extendedOvalO) {
    paintSmileLens(C);
    eraseOldMouthLine(C);
    return info;
  }
  const colTopO = {}, colBotO = {};
  const bandCoverO = {};
  if (!an.hasFangBottom || frontalBendO) {
    try {
      const sdB129 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const thrB129 = getLipThrC();
      const bxB0 = clamp(Math.floor(ocxO - orxO) - 2, 0, W - 1), bxB1 = clamp(Math.ceil(ocxO + orxO) + 2, bxB0, W - 1);
      for (let bxB = bxB0; bxB <= bxB1; bxB++) {
        const cyB129 = bendYAtO(bxB + 0.5);
        const yB0 = clamp(Math.round(cyB129 - oryO - 6), 0, H - 1);
        const yB1 = clamp(Math.round(cyB129 + oryO + 6 + (frontalBendO ? Ux * 0.30 : 0) + (bendSmileO && !an.hasFangBottom ? Math.max(0, ocyO - cyB129) : 0)), yB0, H - 1);
        const segsB129 = []; let yyB129 = yB0;
        while (yyB129 <= yB1) {
          const iiB129 = (yyB129 * W + bxB) * 4;
          if (sdB129[iiB129 + 3] >= 10 && 0.299 * sdB129[iiB129] + 0.587 * sdB129[iiB129 + 1] + 0.114 * sdB129[iiB129 + 2] < thrB129) {
            const saB129 = yyB129;
            while (yyB129 <= yB1 && sdB129[(yyB129 * W + bxB) * 4 + 3] >= 10 && 0.299 * sdB129[(yyB129 * W + bxB) * 4] + 0.587 * sdB129[(yyB129 * W + bxB) * 4 + 1] + 0.114 * sdB129[(yyB129 * W + bxB) * 4 + 2] < thrB129) yyB129++;
            segsB129.push({ top: saB129 - 1, bot: yyB129 });
          } else yyB129++;
        }
        let segB129 = null, segBD129 = 1e18;
        const refB129 = frontalBendO ? ocyO : cyB129;
        for (let siB = 0; siB < segsB129.length; siB++) { const scyB = (segsB129[siB].top + segsB129[siB].bot) / 2; if (Math.abs(scyB - refB129) < segBD129) { segBD129 = Math.abs(scyB - refB129); segB129 = segsB129[siB]; } }
        if (segB129) bandCoverO[bxB] = segB129;
      }
    } catch (e) { /* optional */ }
  }
  const xLOp = clamp(Math.floor(ocxO - orxO) - 1, 0, W - 1), xROp = clamp(Math.ceil(ocxO + orxO) + 1, xLOp, W - 1);
  const gridLeftXOp = blkO > 1 ? axisXOp - blkO / 2 : 0;
  const bxLOp = gridLeftXOp + Math.floor((xLOp - gridLeftXOp) / blkO) * blkO, bxROp = gridLeftXOp + Math.floor((xROp - gridLeftXOp) / blkO) * blkO;
  for (let bxOp = bxLOp; bxOp <= bxROp; bxOp += blkO) {
    const xcOp = bxOp + blkO / 2;
    const dxpO = (xcOp - (blkO > 1 ? axisXOp : ocxO)) / orxO;
    if (Math.abs(dxpO) >= 1) continue;
    let frpO = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(dxpO), expO)), 1 / expO) * ampScaleO(xcOp);
    if (!an.hasFangBottom) { const tEndO = clamp((Math.abs(dxpO) - 0.55) / 0.45, 0, 1); frpO *= 1 - 0.55 * tEndO; if (Math.abs(dxpO) > 0.98) continue; }
    if (!an.hasFangBottom && bendSmileO && ((bendSmileO === "right" && dxpO > 0.8) || (bendSmileO === "left" && dxpO < -0.8))) frpO = Math.max(frpO, 0.5);
    const cypO = bendYAtO(xcOp) + (blkO > 1 ? (axisYOp - ocyO) : 0);
    let yTpO = cypO - oryO * topK_O * frpO, yBpO = cypO + oryO * botK_O * frpO;
    if (!an.hasFangBottom && bendSmileO) { const liftO135 = Math.max(0, ocyO - bendYAtO(xcOp)); if (liftO135 > 0) yBpO += liftO135 * 0.45; }
    const geomBotO153 = yBpO;
    if (!an.hasFangBottom || frontalBendO) {
      const bandO129 = bandCoverO[Math.round(xcOp)];
      if (bandO129) {
        const botCapO135 = (!frontalBendO && Math.abs(dxpO) > 0.85) ? yBpO + 1 : cypO + oryO * botK_O + 6;
        yTpO = Math.max(Math.min(yTpO, bandO129.top), cypO - oryO * topK_O - 6);
        yBpO = Math.min(Math.max(yBpO, bandO129.bot), botCapO135);
        if (bendSmileO && ((bendSmileO === "right" && dxpO > 0.25 && dxpO <= 0.85) || (bendSmileO === "left" && dxpO < -0.25 && dxpO >= -0.85))) {
          const ext135 = 2 * (1 - clamp((Math.abs(dxpO) - 0.25) / 0.6, 0, 1));
          yBpO = Math.max(yBpO, Math.min(bandO129.bot + ext135, cypO + oryO * botK_O + 6));
        }
        if (!an.hasFangBottom && bendSmileO && ((bendSmileO === "right" && dxpO > 0.35) || (bendSmileO === "left" && dxpO < -0.35))) {
          const fade153 = clamp(1 - (Math.abs(dxpO) - 0.35) / 0.30, 0, 1);
          const ss153 = fade153 * fade153 * (3 - 2 * fade153);
          const want153 = geomBotO153 + Math.max(0, bandO129.bot - geomBotO153) * ss153;
          yBpO = Math.min(yBpO, Math.max(want153, yTpO + 1));
        }
      }
    }
    const gridTopOp = blkO > 1 ? axisYOp - blkO / 2 : 0;
    const byLOp = gridTopOp + Math.floor((yTpO - gridTopOp) / blkO) * blkO;
    for (let byOp = byLOp; byOp <= yBpO; byOp += blkO) {
      const ycOp = byOp + blkO / 2;
      if (ycOp < yTpO || ycOp > yBpO) continue;
      if (colTopO[bxOp] === undefined) colTopO[bxOp] = byOp;
      colBotO[bxOp] = byOp + blkO;
      const tpO = clamp((ycOp - topYO) / Math.max(1, botYO - topYO), 0, 1);
      let crO = info.top.r + (info.bottom.r - info.top.r) * tpO, cgO = info.top.g + (info.bottom.g - info.top.g) * tpO, cbO = info.top.b + (info.bottom.b - info.top.b) * tpO;
      if (an.hasFangBottom) { const gryO = clamp((0.299 * crO + 0.587 * cgO + 0.114 * cbO) * 0.5, 6, 26); crO = cgO = cbO = gryO; }
      ctx.fillStyle = rgbStr({ r: crO, g: cgO, b: cbO });
      const fxOp = clamp(bxOp, 0, W - 1), fyOp = clamp(byOp, 0, H - 1);
      const fwOp = clamp(bxOp + blkO - fxOp, 0, W - fxOp), fhOp = clamp(byOp + blkO - fyOp, 0, H - fyOp);
      if (fwOp > 0 && fhOp > 0) ctx.fillRect(fxOp, fyOp, fwOp, fhOp);
    }
  }
  if (blkO > 1) {
    const eraseBlockO = (bxE2, byE2) => {
      const fxE2 = clamp(Math.round(bxE2), 0, W - 1), fyE2 = clamp(Math.round(byE2), 0, H - 1);
      const fwE2 = clamp(Math.round(bxE2 + blkO) - fxE2, 0, W - fxE2), fhE2 = clamp(Math.round(byE2 + blkO) - fyE2, 0, H - fyE2);
      if (fwE2 > 0 && fhE2 > 0) ctx.drawImage(src.canvas, fxE2, fyE2, fwE2, fhE2, fxE2, fyE2, fwE2, fhE2);
    };
    for (let bxD2 = bxLOp + blkO; bxD2 <= bxROp - blkO; bxD2 += blkO) {
      const tD2 = colTopO[bxD2], tL2 = colTopO[bxD2 - blkO], tR2 = colTopO[bxD2 + blkO];
      if (tD2 !== undefined && tL2 !== undefined && tR2 !== undefined && tD2 < tL2 && tD2 < tR2) eraseBlockO(bxD2, tD2);
      const bD2 = colBotO[bxD2], bL2 = colBotO[bxD2 - blkO], bR2 = colBotO[bxD2 + blkO];
      if (bD2 !== undefined && bL2 !== undefined && bR2 !== undefined && bD2 > bL2 && bD2 > bR2) eraseBlockO(bxD2, bD2 - blkO);
    }
  }
  if (!an.hasFangBottom && bendSmileO && amount > 0) {
    try {
      const sd153 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const cd153 = ctx.getImageData(0, 0, W, H);
      const cdd153 = cd153.data; let changed153 = false;
      const thr153 = getLipThrC();
      const lum153 = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      for (let bx153 = bxLOp; bx153 <= bxROp; bx153 += blkO) {
        const xc153 = bx153 + blkO / 2;
        const dx153 = (xc153 - (blkO > 1 ? axisXOp : ocxO)) / orxO;
        if (bendSmileO === "right" ? dx153 <= 0.35 : dx153 >= -0.35) continue;
        const bot153 = colBotO[bx153];
        if (bot153 === undefined) continue;
        for (let xx153 = Math.max(0, Math.round(bx153)); xx153 < bx153 + blkO && xx153 < W; xx153++) {
          const seg153 = bandCoverO[xx153];
          if (!seg153) continue;
          for (let yy153 = Math.max(seg153.top + 1, Math.floor(bot153)); yy153 < seg153.bot && yy153 < H; yy153++) {
            const ii153 = (yy153 * W + xx153) * 4;
            if (sd153[ii153 + 3] < 10 || lum153(sd153, ii153) >= thr153) continue;
            let sy153 = -1;
            for (let ky153 = yy153 - 1; ky153 >= seg153.top && ky153 >= 0; ky153--) {
              const ki153 = (ky153 * W + xx153) * 4;
              if (sd153[ki153 + 3] >= 10 && lum153(sd153, ki153) >= thr153) { sy153 = ky153; break; }
            }
            if (sy153 < 0) continue;
            const si153 = (sy153 * W + xx153) * 4;
            cdd153[ii153] = sd153[si153]; cdd153[ii153 + 1] = sd153[si153 + 1]; cdd153[ii153 + 2] = sd153[si153 + 2]; cdd153[ii153 + 3] = 255;
            changed153 = true;
          }
        }
      }
      if (changed153) ctx.putImageData(cd153, 0, 0);
    } catch (e) { /* optional */ }
  }
  if (smile && !alreadySmiling && !bentOvalO) drawTicks(C);
  pasteFangPixels(canvas, src, face, 0);
  if (smile) eraseOldMouthLine(C);
  restoreBgSpill();
  if (blkO > 1 && an.hasFangBottom && !frontalBendO) {
    try {
      const sd139b = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const cd139b = ctx.getImageData(0, 0, W, H);
      const cdd139b = cd139b.data; let changed139b = false;
      for (let bx139b = bxLOp; bx139b <= bxROp; bx139b += blkO) {
        const tT139b = colTopO[bx139b];
        if (tT139b === undefined) continue;
        const yT139b = Math.round(tT139b);
        for (let yy139b = yT139b - 1; yy139b < yT139b + blkO * 2 && yy139b < H; yy139b++) {
          if (yy139b < 0 || yy139b >= ocyO) continue;
          for (let xx139b = Math.max(0, Math.round(bx139b)); xx139b < bx139b + blkO && xx139b < W; xx139b++) {
            const ii139b = (yy139b * W + xx139b) * 4;
            if (sd139b[ii139b + 3] < 10) continue;
            const sr139b = sd139b[ii139b], sg139b = sd139b[ii139b + 1], sb139b = sd139b[ii139b + 2];
            const sLum139b = 0.299 * sr139b + 0.587 * sg139b + 0.114 * sb139b;
            if (sLum139b <= 90 || sg139b <= sr139b + 6 || sg139b <= sb139b + 10) continue;
            const cLum139b = 0.299 * cdd139b[ii139b] + 0.587 * cdd139b[ii139b + 1] + 0.114 * cdd139b[ii139b + 2];
            if (cLum139b >= sLum139b - 40) continue;
            cdd139b[ii139b] = sr139b; cdd139b[ii139b + 1] = sg139b; cdd139b[ii139b + 2] = sb139b; cdd139b[ii139b + 3] = 255; changed139b = true;
          }
        }
      }
      if (changed139b) ctx.putImageData(cd139b, 0, 0);
    } catch (e) { /* optional */ }
  }
  return info;
}