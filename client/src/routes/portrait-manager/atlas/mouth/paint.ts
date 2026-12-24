// Живописец рта: якоря → закрытая улыбка ИЛИ открытый овал/линза.
// Порт движка v241 (раунды 186–215). Исходные пиксели НЕ стираются (R149);
// линию закрывает bandCover + R153 (хвост под кончиком улыбки).
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox } from "../core/canvas";
import { sampleDarkColor, sampleAvgColor, parseColorToRgb, rgbStr } from "../core/color";
import {
  mouthAnchors1000, mouthInteriorColors, refineMouthLine1000, pasteFangPixels,
  strictIvoryAt, measureSpan204, measureFangBodies204, measureFangBodiesByBox205, pasteFangComps204,
} from "./anchors";
import { drawClosedSmileFlick, drawTurnedSmileClosed, drawFangSmileClosed } from "./closed";
import { drawTicks } from "./ticks";
import { paintSmileLens } from "./lens";
import { smileSideForFace } from "../smile-side";
import type { MouthCtx } from "./ctx";

export function paintRefMouth(canvas, src, face, amount, smile, pastFang?) {
  if (!face.mouthRefined) { try { const mlr0 = refineMouthLine1000(src, face); if (mlr0) face = Object.assign({}, face, { mouthRefined: mlr0 }); } catch (e) { /* keep raw */ } }
  // R211б: частично флипнутое сохранённое лицо — refined-центр далеко вне бокса
  // → бокс и клыки зеркалятся на месте (refined меряется по пикселям, ему верим).
  if (face.mouthRefined && face.mouth && typeof face.mouthRefined.innerL === "number") {
    try {
      const rc211b = (face.mouthRefined.innerL + face.mouthRefined.innerR) / 2;
      if (rc211b < face.mouth.x - face.mouth.w * 0.35 || rc211b > face.mouth.x + face.mouth.w * 1.35) {
        const fxB211 = (b) => b ? { x: 1000 - b.x - b.w, y: b.y, w: b.w, h: b.h } : b;
        face = Object.assign({}, face, { mouth: fxB211(face.mouth), leftFang: fxB211(face.rightFang), rightFang: fxB211(face.leftFang) });
      }
    } catch (e) { /* optional */ }
  }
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
  const mb = mapBox(face.mouth, src);
  let mbT: any = null;
  let teethLineO = null;
  let teethBand215 = null;
  // Геометрия овала (заполняется ниже; restoreBgSpill читает через typeof-гейты).
  let ocxO = 0, orxO = 0, ocyO = 0, oryO = 0, expO = 2, blkO = 1;
  let axisXOp = 0, axisYOp = 0, topK_O = 1, botK_O = 1;
  let bendYAtO: any = null, ampScaleO: any = null;
  let geomReady = false;
  let droopRO: any = null, droopLO: any = null, endLO: any = null, endRO: any = null;
  let fangTipO186: any = null;
  let smileChainO: any = null;
  let teethTop211O = -1, teethMid211O = -1;
  let teethSpan197O: any = null, teethFangL197O: any = null, teethFangR197O: any = null, teethFangComp197O: any = null;
  let bendSmileO: any = null, bentOvalO = false, extendedOvalO = false;
  let dirExtO = 0, outerExtO = 0, tipExtO = 0, farTipO = 0;
  let acceptedRunO129 = false;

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
  let lipThrC = null;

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

  // R188: страховочный подъём Ax на прогон НАД боксом (без клыков, без улыбки).
  if (!an.hasFangBottom && face.mouthSmiling === false) {
    try {
      const sd188 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const mb188 = mapBox(face.mouth, src);
      const cx188 = clamp(Math.round((innerLx + innerRx) / 2), 0, W - 1);
      let thr188 = 100;
      try {
        const lums188 = [];
        const d188 = src.canvas.getContext("2d").getImageData(clamp(Math.round(mb188.x), 0, W - 1), clamp(Math.round(mb188.y), 0, H - 1), Math.max(1, Math.round(mb188.w)), Math.max(1, Math.round(mb188.h))).data;
        for (let ti188 = 0; ti188 < d188.length; ti188 += 16) { if (d188[ti188 + 3] < 10) continue; lums188.push(0.299 * d188[ti188] + 0.587 * d188[ti188 + 1] + 0.114 * d188[ti188 + 2]); }
        lums188.sort((a, b) => a - b);
        if (lums188.length) thr188 = clamp(lums188[Math.floor(lums188.length / 2)] * 0.72, 65, 115);
      } catch (e) { /* inline thr */ }
      const dark188 = (xx, yy) => { const ii = (yy * W + xx) * 4; return sd188[ii + 3] >= 10 && (0.299 * sd188[ii] + 0.587 * sd188[ii + 1] + 0.114 * sd188[ii + 2]) < thr188; };
      const y0_188 = clamp(Math.round(mb188.y - Ux * 0.55), 0, H - 1);
      const y1_188 = clamp(Math.round(Ax), y0_188, H - 1);
      if (y1_188 - y0_188 >= 3) {
        const cand188 = findCenterRun(sd188, y0_188, y1_188, clamp(Math.round(cx188 - Ux * 1.6), 0, W - 1), clamp(Math.round(cx188 + Ux * 1.6), 0, W - 1), cx188, Ux * 0.45, thr188, y0_188);
        if (cand188 && cand188.y < mb188.y - 2 && cand188.y < Ax - 2 && cand188.L <= cx188 && cx188 <= cand188.R && cand188.len >= Math.max(10, (innerRx - innerLx) * 0.55)) {
          const yAx188 = clamp(Math.round(Ax), 0, H - 1);
          let lenAx188 = cand188.len;
          if (dark188(cx188, yAx188)) {
            let s188 = cx188, e188 = cx188;
            while (s188 > 0 && dark188(s188 - 1, yAx188)) s188--;
            while (e188 < W - 1 && dark188(e188 + 1, yAx188)) e188++;
            lenAx188 = e188 - s188 + 1;
          }
          let sepTot188 = 0, sepDark188 = 0;
          for (let yy188 = cand188.y + 3; yy188 <= yAx188 - 2; yy188++) { sepTot188++; if (dark188(cx188, yy188)) sepDark188++; }
          if (cand188.len >= lenAx188 * 0.8 && (sepTot188 === 0 || sepDark188 / sepTot188 < 0.4)) Ax = cand188.y;
        }
      }
    } catch (e) { /* optional */ }
  }

  // ---- линия зубов: двухфазный подбор (R190) + R189 + R215 ----
  {
    try {
      const sdT = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      mbT = mapBox(face.mouth, src);
      const ty0 = clamp(Math.round(Math.min(mbT.y, Ax) - Ux * 0.45) - 2, 0, H - 1);
      const ty1 = clamp(Math.round(Math.max(mbT.y + mbT.h, Ax) + Ux * 0.45), ty0 + 1, H);
      const centersT = [];
      if (face.mouthRefined) centersT.push((face.mouthRefined.innerL + face.mouthRefined.innerR) / 2 / 1000 * W);
      centersT.push((innerLx + innerRx) / 2);
      centersT.push(mbT.x + mbT.w / 2);
      const uRefT = face.mouthRefined ? (face.mouthRefined.innerR - face.mouthRefined.innerL) / 1000 * W : Ux;
      const halvesT = [clamp(uRefT * 0.22, 5, 18), clamp(uRefT * 0.13, 4, 11)];
      const midBoxT = mbT.y + mbT.h / 2;
      const darkThrT = 0.75;
      let bestA: any = null, bestB: any = null;
      const scanSliceT = (cxT, halfT, thrT, minBandT, phaseT) => {
        const tx0 = clamp(Math.round(cxT - halfT), 0, W - 1), tx1 = clamp(Math.round(cxT + halfT), tx0 + 1, W);
        const trW = Math.max(4, tx1 - tx0);
        const brightRowT = [], darkRowT = [];
        for (let ty = ty0; ty <= ty1; ty++) {
          let bnT = 0, dnT = 0; const rowT = ty * W * 4;
          for (let tx = tx0; tx < tx1; tx++) {
            const tiT = rowT + tx * 4;
            if (sdT[tiT + 3] < 10) continue;
            const lumT = 0.299 * sdT[tiT] + 0.587 * sdT[tiT + 1] + 0.114 * sdT[tiT + 2];
            const satT = Math.max(sdT[tiT], sdT[tiT + 1], sdT[tiT + 2]) - Math.min(sdT[tiT], sdT[tiT + 1], sdT[tiT + 2]);
            if (lumT > 165 && satT < 70) bnT++; else if (lumT < 75) dnT++;
          }
          brightRowT.push(bnT / trW); darkRowT.push(dnT / trW);
        }
        const bandCountS = (loT, hiT) => { let nT = 0; for (let kT2 = Math.max(0, loT); kT2 <= Math.min(darkRowT.length - 1, hiT); kT2++) if (brightRowT[kT2] >= 0.75) nT++; return nT; };
        for (let ciT = 0; ciT < darkRowT.length; ciT++) {
          if (darkRowT[ciT] < thrT || darkRowT[ciT - 1] >= thrT) continue;
          let cEndT = ciT; while (cEndT + 1 < darkRowT.length && darkRowT[cEndT + 1] >= thrT) cEndT++;
          const aboveNT = bandCountS(ciT - 7, ciT - 2), belowNT = bandCountS(cEndT + 1, cEndT + 9);
          if (aboveNT < minBandT || belowNT < minBandT) continue;
          const ctrT = ty0 + (ciT + cEndT) / 2 + 0.5;
          const mnT = Math.min(aboveNT, belowNT), ttT = aboveNT + belowNT, ddT = Math.abs(ctrT - midBoxT);
          if (phaseT === "A") { if (!bestA || ddT < bestA.dist) bestA = { ctr: ctrT, mn: mnT, tot: ttT, dist: ddT }; }
          else { if (!bestB || mnT > bestB.mn || (mnT === bestB.mn && (ttT > bestB.tot || (ttT === bestB.tot && ddT < bestB.dist)))) bestB = { ctr: ctrT, mn: mnT, tot: ttT, dist: ddT }; }
        }
      };
      for (let ciOff = 0; ciOff < centersT.length; ciOff++) for (let hiT2 = 0; hiT2 < halvesT.length; hiT2++) scanSliceT(centersT[ciOff], halvesT[hiT2], darkThrT, 3, "A");
      let scanLoT = mbT.x, scanHiT = mbT.x + mbT.w;
      if (face.mouthRefined) { scanLoT = Math.min(scanLoT, face.mouthRefined.innerL / 1000 * W); scanHiT = Math.max(scanHiT, face.mouthRefined.innerR / 1000 * W); }
      scanLoT = Math.min(scanLoT, innerLx); scanHiT = Math.max(scanHiT, innerRx);
      scanLoT = clamp(scanLoT - Ux * 0.1, 0, W - 1); scanHiT = clamp(scanHiT + Ux * 0.1, scanLoT + 1, W);
      for (let sxT = scanLoT + 5; sxT <= scanHiT - 5; sxT += 5) scanSliceT(sxT, 5, 0.55, 4, "B");
      if (bestA) {
        teethLineO = bestA.ctr;
        if (bestB && bestB.mn >= 5 && bestB.mn > bestA.mn && bestB.ctr < bestA.ctr - 2) teethLineO = bestB.ctr;
      }
      // R215: линия у верхней кромки полосы зубов → центрлиния = середина полосы.
      if (teethLineO !== null) {
        try {
          const ivory215 = (xx, yy) => strictIvoryAt(sdT, W, H, xx, yy);
          const cc215 = clamp(Math.round(centersT.length ? centersT[0] : (innerLx + innerRx) / 2), 0, W - 1);
          const hw215 = halvesT.length ? halvesT[0] : 12;
          const tops215 = [], bots215 = [];
          for (let bx215 = clamp(Math.round(cc215 - hw215), 0, W - 1); bx215 <= clamp(Math.round(cc215 + hw215), 0, W - 1); bx215++) {
            const ys215 = [];
            for (let by215 = clamp(Math.round(teethLineO - 45), 0, H - 1); by215 <= clamp(Math.round(teethLineO + 45), 0, H - 1); by215++) if (ivory215(bx215, by215)) ys215.push(by215);
            if (!ys215.length) continue;
            const runs215 = []; let rs215 = ys215[0], rp215 = ys215[0];
            for (let k215 = 1; k215 < ys215.length; k215++) { if (ys215[k215] <= rp215 + 4) rp215 = ys215[k215]; else { runs215.push([rs215, rp215]); rs215 = ys215[k215]; rp215 = ys215[k215]; } }
            runs215.push([rs215, rp215]);
            let best215 = null, bestD215 = 1e18, bestH215 = -1;
            for (let r215i = 0; r215i < runs215.length; r215i++) {
              const run215 = runs215[r215i];
              const dist215 = (teethLineO >= run215[0] && teethLineO <= run215[1]) ? 0 : Math.min(Math.abs(teethLineO - run215[0]), Math.abs(teethLineO - run215[1]));
              if (dist215 < bestD215 || (dist215 === bestD215 && run215[1] - run215[0] > bestH215)) { best215 = run215; bestD215 = dist215; bestH215 = run215[1] - run215[0]; }
            }
            if (!best215 || bestD215 > 10) continue;
            tops215.push(best215[0]); bots215.push(best215[1]);
          }
          if (tops215.length >= 10) {
            const med215 = (arr) => { const s = arr.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
            const topMed215 = med215(tops215), botMed215 = med215(bots215);
            teethBand215 = [topMed215, botMed215, Math.round(teethLineO * 10) / 10];
            if (teethLineO - topMed215 <= 2 && botMed215 - teethLineO >= 5 && botMed215 - topMed215 + 1 >= 8) teethLineO = (topMed215 + botMed215) / 2;
          }
        } catch (e215) { /* optional */ }
      }
      if (teethLineO !== null) Ax = teethLineO;
    } catch (e) { teethLineO = null; }
  }

  const info = mouthInteriorColors(src, face);
  let alreadySmiling = face.mouthSmiling === true;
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
  const animSmileO = smile; // R193: исходный флаг кадра до подмены alreadySmiling
  if (alreadySmiling) { if (amount > 0) smile = true; else if (smile) smile = false; }

  let effSmileSide = null, effSideTried = false;
  function getEffSmileSide() {
    if (effSideTried) return effSmileSide;
    effSideTried = true;
    if (face.smileSide) { effSmileSide = face.smileSide; return effSmileSide; }
    try { const ssE = smileSideForFace(src, face); if (ssE) effSmileSide = ssE; } catch (e) { /* frontal */ }
    return effSmileSide;
  }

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
        if (geomReady && orxO > 0 && bendYAtO) {
          const ovxB = bx0 + (viB % bw2), ovyB = by0 + Math.floor(viB / bw2);
          const useAxB = (blkO > 1);
          const odxB = ((ovxB + (useAxB ? 0.5 : 0)) - (useAxB ? axisXOp : ocxO)) / orxO;
          if (Math.abs(odxB) < 1) {
            const osinB = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(odxB), expO)), 1 / expO);
            const oampB = ampScaleO ? ampScaleO(ovxB) : 1;
            const ocyB = bendYAtO(ovxB) + (useAxB ? axisYOp - ocyO : 0);
            if (ovyB >= ocyB - oryO * topK_O * osinB * oampB - 1 && ovyB <= ocyB + oryO * botK_O * osinB * oampB + 1) continue;
          }
        }
        const siB = viB * 4; cdB[siB] = sdataB[siB]; cdB[siB + 1] = sdataB[siB + 1]; cdB[siB + 2] = sdataB[siB + 2]; cdB[siB + 3] = sdataB[siB + 3]; touchedB = true;
      }
      if (touchedB) ctx.putImageData(cdataB, bx0, by0);
    } catch (e) { /* optional */ }
  }

  const C: MouthCtx = {
    canvas, ctx, src, face, W, H, an, Ux, innerLx, innerRx, Ax, info, mb, amount, smile,
    pastFangO, teethLineO, alreadySmiling, animSmileO, getLipThrC, findCenterRun, getEffSmileSide, restoreBgSpill,
  } as any;

  // ---------------- ЗАКРЫТЫЙ КАДР ----------------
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
      // R184: фронтальное беззубое — подъём ОБОИХ уголков (явная кожа щеки).
      if (!turnedDrawn && !an.hasFangBottom) {
        let tdDone184 = false; let skin184 = null;
        try { skin184 = parseColorToRgb(sampleAvgColor(src.canvas, { x: Math.round(innerLx), y: clamp(Math.round(Ax - Ux * 0.6), 0, H - 1), w: Math.max(2, Math.round(innerRx - innerLx)), h: Math.max(2, Math.round(Ux * 0.35)) })); } catch (e) { /* optional */ }
        try { tdDone184 = drawTurnedSmileClosed(C, "left", skin184) || tdDone184; } catch (e) { /* optional */ }
        try { tdDone184 = drawTurnedSmileClosed(C, "right", skin184) || tdDone184; } catch (e) { /* optional */ }
        if (!tdDone184) { drawClosedSmileFlick(C, "left"); drawClosedSmileFlick(C, "right"); }
        turnedDrawn = true;
      }
      if (!turnedDrawn) drawTicks(C);
      pasteFangPixels(canvas, src, face, 0);
    }
    if (smile) restoreBgSpill();
    return info;
  }

  // ---------------- ОТКРЫТЫЙ КАДР ----------------
  const gapO = Math.max(2, innerRx - innerLx);
  ocxO = (innerLx + innerRx) / 2;
  orxO = an.hasFangBottom ? gapO * 0.60 : gapO / 2 + (face.mouthRefined ? gapO * 0.12 : gapO * 0.06);
  oryO = Math.max(1.2, an.hasFangBottom ? gapO * 0.52 * (0.25 + 0.21 * amount * amount) : orxO * (0.17 + 0.20 * amount * amount));
  ocyO = Ax;
  expO = 2;
  if (an.hasFangBottom && smile && !bentOvalO) {
    const effFangO = getEffSmileSide();
    if (effFangO) { bendSmileO = effFangO; bentOvalO = true; }
  }
  if (!an.hasFangBottom) {
    try {
      const sdO = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const cxO = clamp(Math.round((innerLx + innerRx) / 2), 0, W - 1);
      const bestO = findCenterRun(sdO, clamp(Math.round(Ax - Ux * 0.35), 0, H - 1), clamp(Math.round(Ax + Ux * 0.60), 0, H - 1), clamp(Math.round(cxO - Ux * 1.6), 0, W - 1), clamp(Math.round(cxO + Ux * 1.6), 0, W - 1), cxO, Ux * 0.45, getLipThrC(), Ax);
      if (bestO && bestO.len >= Math.max(8, gapO * 0.55) && bestO.len <= Math.max(gapO * 2.0, mb.w * 1.15, mb.w + Ux * 0.7) && bestO.L >= mb.x - Ux * (teethLineO !== null ? 1.6 : 0.75) && bestO.R <= mb.x + mb.w + Ux * (teethLineO !== null ? 1.6 : 0.75)) {
        const effOpenO = smile ? getEffSmileSide() : null;
        acceptedRunO129 = true;
        const lipThrO = getLipThrC();
        droopRO = bestO.R; droopLO = bestO.L;
        let gapDroopR = 0, gapDroopL = 0, doneDroopR = false, doneDroopL = false;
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
        // R188: концы по фактическому хвосту линии (обход тёмной цепочки).
        const thrChainO = Math.min(115, lipThrO * 1.25);
        const chainEndO = (fromX, dirChainO) => {
          let endChainO = fromX, prevCyChainO = bestO.y, missChainO = 0;
          const limChainO = dirChainO > 0 ? Math.min(W - 1, Math.round(mb.x + mb.w + Ux * 0.9)) : Math.max(0, Math.round(mb.x - Ux * 0.9));
          const y0ChainO = clamp(Math.round(Ax - Ux * 0.5), 0, H - 1), y1ChainO = clamp(Math.round(Ax + Ux * 0.7), y0ChainO, H - 1);
          for (let xChainO = fromX + dirChainO; xChainO >= 0 && xChainO < W && Math.abs(xChainO - fromX) <= Ux * 1.6; xChainO += dirChainO) {
            if (dirChainO > 0 && xChainO > limChainO) break;
            if (dirChainO < 0 && xChainO < limChainO) break;
            let segChainO = null, segDistChainO = 1e18, yyChainO = y0ChainO;
            while (yyChainO <= y1ChainO) {
              const iiChainO = (yyChainO * W + xChainO) * 4;
              if (sdO[iiChainO + 3] >= 10 && 0.299 * sdO[iiChainO] + 0.587 * sdO[iiChainO + 1] + 0.114 * sdO[iiChainO + 2] < thrChainO) {
                const saChainO = yyChainO;
                while (yyChainO <= y1ChainO && sdO[(yyChainO * W + xChainO) * 4 + 3] >= 10 && 0.299 * sdO[(yyChainO * W + xChainO) * 4] + 0.587 * sdO[(yyChainO * W + xChainO) * 4 + 1] + 0.114 * sdO[(yyChainO * W + xChainO) * 4 + 2] < thrChainO) yyChainO++;
                const cyChainO = (saChainO + yyChainO - 1) / 2, thChainO = yyChainO - saChainO;
                if (thChainO <= Math.max(4, Ux * 0.45) && Math.abs(cyChainO - prevCyChainO) < segDistChainO) { segDistChainO = Math.abs(cyChainO - prevCyChainO); segChainO = cyChainO; }
              } else yyChainO++;
            }
            if (segChainO !== null && segDistChainO <= Math.max(3, Ux * 0.35)) { endChainO = xChainO; prevCyChainO = segChainO; missChainO = 0; }
            else if (++missChainO > 2) break;
          }
          return endChainO;
        };
        const chainRO = chainEndO(bestO.R, 1), chainLO = chainEndO(bestO.L, -1);
        if (chainRO > droopRO) droopRO = chainRO;
        if (chainLO < droopLO) droopLO = chainLO;
        endLO = Math.min(bestO.L - Ux * 0.27, droopLO - Ux * 0.10);
        endRO = Math.max(bestO.R + Ux * 0.27, droopRO + Ux * 0.10);
        if (smile && effOpenO === "right") endRO = Math.max(endRO, bestO.R + Ux * 0.35);
        if (smile && effOpenO === "left") endLO = Math.min(endLO, bestO.L - Ux * 0.35);
        // R186: кончик smile-овала за клык (наружный край + 0.30Ux).
        try {
          if (smile && effOpenO === "right" && face.rightFang) { const fbRO186 = mapBox(face.rightFang, src); endRO = Math.max(endRO, Math.min(fbRO186.x + fbRO186.w + Ux * 0.30, W - 1)); fangTipO186 = endRO; }
          if (smile && effOpenO === "left" && face.leftFang) { const fbLO186 = mapBox(face.leftFang, src); endLO = Math.min(endLO, Math.max(fbLO186.x - Ux * 0.30, 0)); fangTipO186 = endLO; }
        } catch (e) { /* optional */ }
        ocxO = (endLO + endRO) / 2;
        orxO = (endRO - endLO) / 2;
        ocyO = bestO.y;
        oryO = clamp(Math.max(oryO * 1.4, orxO * (0.17 + 0.30 * amount * amount) * 0.8), 1.2, Math.max(1.2, orxO * (0.17 + 0.30 * amount * amount)));
        expO = 2.6;
        if (smile && effOpenO) { bendSmileO = effOpenO; bentOvalO = true; }
      }
    } catch (e) { /* optional */ }
  }

  // ---- цепочка исходной улыбки (R193/211/213) ----
  if (!an.hasFangBottom && alreadySmiling) {
    try {
      const sdCh = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const thrCh = getLipThrC();
      const lumCh = (xCh, yCh) => { const iCh = (yCh * W + xCh) * 4; return 0.299 * sdCh[iCh] + 0.587 * sdCh[iCh + 1] + 0.114 * sdCh[iCh + 2]; };
      let y0Ch = clamp(Math.round(Ax - Ux * 2.2), 0, H - 1);
      const y1Ch = clamp(Math.round(Ax + Ux * 1.1), y0Ch, H - 1);
      const thCapCh = teethLineO !== null ? Math.max(4, Ux * 0.45) : Math.max(5, Ux * 0.75);
      const tolCh = Math.max(3, Ux * 0.35);
      const boundF193 = teethLineO !== null ? 0.9 : 2.2, missLim193 = teethLineO !== null ? 2 : 20;
      const segsAtCh = (xCh) => {
        const segsCh = []; let syCh = y0Ch;
        while (syCh <= y1Ch) {
          const iiCh = (syCh * W + xCh) * 4;
          if (sdCh[iiCh + 3] >= 10 && lumCh(xCh, syCh) < thrCh) {
            const aCh = syCh;
            while (syCh <= y1Ch && sdCh[(syCh * W + xCh) * 4 + 3] >= 10 && lumCh(xCh, syCh) < thrCh) syCh++;
            segsCh.push({ cy: (aCh + syCh - 1) / 2, th: syCh - aCh });
          } else syCh++;
        }
        return segsCh;
      };
      const cxCh = clamp(Math.round((innerLx + innerRx) / 2), 0, W - 1);
      const avgCh = (arrCh) => { let sCh = 0; arrCh.forEach((vCh) => { sCh += vCh; }); return arrCh.length ? sCh / arrCh.length : 0; };
      const stepPxCh = Math.max(1, W / Math.max(1, src.canvas.width));
      // R211/213: страж зубов — плотная полоса под Ax капит окно хода; середина полосы.
      if (teethLineO === null) {
        try {
          const inL211 = Math.round(innerLx + (innerRx - innerLx) * 0.15), inR211 = Math.round(innerRx - (innerRx - innerLx) * 0.15);
          const teethBright211 = (x211, y211) => { const ii211 = (y211 * W + x211) * 4; if (sdCh[ii211 + 3] < 10) return false; const r211 = sdCh[ii211], g211 = sdCh[ii211 + 1], b211 = sdCh[ii211 + 2]; return (0.299 * r211 + 0.587 * g211 + 0.114 * b211) > 185 && (Math.max(r211, g211, b211) - Math.min(r211, g211, b211)) < 55; };
          const rowBright211 = (y211) => { let c211 = 0; for (let x211 = inL211; x211 <= inR211; x211++) if (teethBright211(x211, y211)) c211++; return c211; };
          const yTeeth0_211 = clamp(Math.round(Ax - Ux * 0.1), 0, H - 1), yTeeth1_211 = clamp(Math.round(Ax + Ux * 0.8), yTeeth0_211, H - 1);
          for (let ty211 = yTeeth0_211; ty211 <= yTeeth1_211 && teethTop211O < 0; ty211++) {
            if (rowBright211(ty211) < Math.max(6, (inR211 - inL211 + 1) * 0.35)) continue;
            let ok211 = true;
            for (let dy211 = 1; dy211 <= 2; dy211++) { if (ty211 + dy211 > H - 1 || rowBright211(ty211 + dy211) < Math.max(6, (inR211 - inL211 + 1) * 0.25)) { ok211 = false; break; } }
            if (ok211) teethTop211O = ty211;
          }
          if (teethTop211O >= 0) y0Ch = Math.max(y0Ch, clamp(Math.round(teethTop211O - Math.max(4, Ux * 0.35)), 0, H - 1));
          if (teethTop211O >= 0) {
            let bot211 = teethTop211O, gap211 = 0;
            for (let by211 = teethTop211O + 1; by211 <= clamp(Math.round(Ax + Ux * 1.6), 0, H - 1); by211++) {
              if (rowBright211(by211) >= Math.max(6, (inR211 - inL211 + 1) * 0.25)) { bot211 = by211; gap211 = 0; }
              else if (++gap211 > 1) break;
            }
            teethMid211O = (teethTop211O + bot211) / 2;
          }
        } catch (e211) { /* optional */ }
      }
      let seedList193 = segsAtCh(cxCh);
      if (teethLineO !== null) {
        // при линии зубов цепочка — только концы (запасной скан сепаратора).
        seedList193 = [];
        try {
          const thrSep193 = clamp(thrCh * 1.9, 80, 125);
          const bandSep193 = Math.max(3, Math.round(Ux * 0.1));
          const y0Sep193 = clamp(Math.round(teethLineO) - bandSep193, 0, H - 1), y1Sep193 = clamp(Math.round(teethLineO) + bandSep193, y0Sep193, H - 1);
          const hasDarkSep193 = (x193) => { for (let y193 = y0Sep193; y193 <= y1Sep193; y193++) { const ii193 = (y193 * W + x193) * 4; if (sdCh[ii193 + 3] >= 10 && lumCh(x193, y193) < thrSep193) return true; } return false; };
          let Lsep193 = cxCh, Rsep193 = cxCh, gapSep193 = 0;
          for (let xs193 = cxCh - 1; xs193 >= 0; xs193--) { if (hasDarkSep193(xs193)) { Lsep193 = xs193; gapSep193 = 0; } else if (++gapSep193 > 8) break; }
          gapSep193 = 0;
          for (let xsR193 = cxCh + 1; xsR193 < W; xsR193++) { if (hasDarkSep193(xsR193)) { Rsep193 = xsR193; gapSep193 = 0; } else if (++gapSep193 > 8) break; }
          if (!acceptedRunO129 && Rsep193 - Lsep193 >= Math.max(10, gapO * 0.8)) {
            smileChainO = { cols: {}, smooth: {}, L: Lsep193, R: Rsep193, cxC: cxCh, ctrCy: teethLineO, riseL: 0, riseR: 0, riseMax: 0 };
            ocxO = (Lsep193 + Rsep193) / 2;
            orxO = (Rsep193 - Lsep193) / 2;
            bendSmileO = null; bentOvalO = false;
          }
        } catch (eSep193) { /* optional */ }
      }
      let bestCh: any = null;
      const ssSideCh = getEffSmileSide(); // R193: сторона — внешняя переменная (не var в колбэке)
      seedList193.forEach((seedCh) => {
        if (teethLineO === null && seedCh.th > thCapCh) return;
        const colsCh = {};
        colsCh[cxCh] = { cy: seedCh.cy, th: seedCh.th };
        for (let dirCh = -1; dirCh <= 1; dirCh += 2) {
          let prevCyCh = seedCh.cy, missCh = 0;
          for (let xCh = cxCh + dirCh; xCh >= 0 && xCh < W; xCh += dirCh) {
            if (xCh < mb.x - Ux * boundF193 || xCh > mb.x + mb.w + Ux * boundF193) break;
            let segCh = null, segDistCh = 1e18;
            const limUpCh = Math.max(4, Ux * 0.25);
            const sideLimCh = ssSideCh === "right" ? dirCh < 0 : ssSideCh === "left" ? dirCh > 0 : false;
            segsAtCh(xCh).forEach((sgCh) => {
              if (sgCh.th > thCapCh) return;
              if (sideLimCh && sgCh.cy < seedCh.cy - limUpCh) return;
              const ddCh = Math.abs(sgCh.cy - prevCyCh);
              if (ddCh <= tolCh && ddCh < segDistCh) { segDistCh = ddCh; segCh = sgCh; }
            });
            if (segCh && segCh.th <= thCapCh) { colsCh[xCh] = { cy: segCh.cy, th: segCh.th }; prevCyCh = segCh.cy; missCh = 0; }
            else if (++missCh > missLim193) break;
          }
        }
        // R193: срезка коротких концевых захватов после перерыва ≥4 колонок.
        for (let trimI193 = 0; trimI193 < 4; trimI193++) {
          let xsT193 = Object.keys(colsCh).map(Number).sort((a, b) => a - b);
          if (xsT193.length < 4) break;
          let cutT193 = false;
          let segLT193 = 1;
          while (segLT193 < xsT193.length && xsT193[segLT193] - xsT193[segLT193 - 1] <= 1) segLT193++;
          if (segLT193 <= 3 && segLT193 < xsT193.length - 2 && xsT193[segLT193] - xsT193[segLT193 - 1] - 1 >= 4) { for (let ciLT193 = 0; ciLT193 < segLT193; ciLT193++) delete colsCh[xsT193[ciLT193]]; cutT193 = true; }
          xsT193 = Object.keys(colsCh).map(Number).sort((a, b) => a - b);
          if (xsT193.length < 4) break;
          let segRT193 = 1;
          while (segRT193 < xsT193.length && xsT193[xsT193.length - segRT193] - xsT193[xsT193.length - segRT193 - 1] <= 1) segRT193++;
          if (segRT193 <= 3 && segRT193 < xsT193.length - 2 && xsT193[xsT193.length - segRT193] - xsT193[xsT193.length - segRT193 - 1] - 1 >= 4) { for (let ciRT193 = 0; ciRT193 < segRT193; ciRT193++) delete colsCh[xsT193[xsT193.length - 1 - ciRT193]]; cutT193 = true; }
          if (!cutT193) break;
        }
        const xsCh = Object.keys(colsCh).map(Number).sort((a, b) => a - b);
        if (xsCh.length < Math.max(10, gapO * 0.8)) return;
        const ctrCysCh = [];
        for (let ciCh = -2; ciCh <= 2; ciCh++) if (colsCh[cxCh + ciCh]) ctrCysCh.push(colsCh[cxCh + ciCh].cy);
        const endCysCh = (fromCh) => { const outCh = []; for (let tiCh = 0; tiCh < 5; tiCh++) { const txxCh = fromCh + (fromCh === xsCh[0] ? tiCh : -tiCh); if (colsCh[txxCh]) outCh.push(colsCh[txxCh].cy); } return outCh; };
        const ctrCyCh = avgCh(ctrCysCh);
        const riseLCh = ctrCyCh - avgCh(endCysCh(xsCh[0])), riseRCh = ctrCyCh - avgCh(endCysCh(xsCh[xsCh.length - 1]));
        const riseCh = Math.max(riseLCh, riseRCh);
        if (riseCh < Math.max(stepPxCh * 1.5, Ux * 0.12)) return;
        let asymCh = 0;
        if (ssSideCh === "right") asymCh = riseRCh - riseLCh; else if (ssSideCh === "left") asymCh = riseLCh - riseRCh;
        const scoreCh = xsCh.length + asymCh * 2;
        if (!bestCh || scoreCh > bestCh.score) bestCh = { cols: colsCh, xs: xsCh, rise: riseCh, riseL: riseLCh, riseR: riseRCh, ctrCy: ctrCyCh, score: scoreCh };
      });
      if (bestCh) {
        const colsCh = bestCh.cols, xsCh = bestCh.xs;
        const filledCh = {}; let lastKnownCh = null;
        for (let fxCh = xsCh[0]; fxCh <= xsCh[xsCh.length - 1]; fxCh++) {
          if (colsCh[fxCh]) { filledCh[fxCh] = colsCh[fxCh].cy; lastKnownCh = fxCh; }
          else if (lastKnownCh !== null) {
            let nextKnownCh = fxCh + 1;
            while (nextKnownCh <= xsCh[xsCh.length - 1] && !colsCh[nextKnownCh]) nextKnownCh++;
            const vNextCh = colsCh[nextKnownCh] ? colsCh[nextKnownCh].cy : filledCh[lastKnownCh];
            filledCh[fxCh] = filledCh[lastKnownCh] + (vNextCh - filledCh[lastKnownCh]) * (fxCh - lastKnownCh) / Math.max(1, nextKnownCh - lastKnownCh);
          }
        }
        const smoothCh = {};
        xsCh.forEach((xSmCh) => {
          let sSmCh = 0, nSmCh = 0;
          for (let dSmCh = -2; dSmCh <= 2; dSmCh++) if (filledCh[xSmCh + dSmCh] !== undefined) { sSmCh += filledCh[xSmCh + dSmCh]; nSmCh++; }
          smoothCh[xSmCh] = nSmCh ? sSmCh / nSmCh : filledCh[xSmCh];
        });
        smileChainO = { cols: colsCh, smooth: smoothCh, L: xsCh[0], R: xsCh[xsCh.length - 1], cxC: cxCh, ctrCy: bestCh.ctrCy, riseL: bestCh.riseL, riseR: bestCh.riseR, riseMax: bestCh.rise };
        ocxO = (smileChainO.L + smileChainO.R) / 2;
        orxO = (smileChainO.R - smileChainO.L) / 2;
        bendSmileO = null; bentOvalO = false;
      }
    } catch (e) { /* optional */ }
  }
  // R193/196/197в: при зубах talk плоский; smile — подъём только правого угла (фронт).
  if (teethLineO !== null && !an.hasFangBottom && !animSmileO) { bendSmileO = null; bentOvalO = false; }
  if (teethLineO !== null && !an.hasFangBottom && animSmileO) {
    if (!bendSmileO) { try { bendSmileO = getEffSmileSide(); } catch (e) { /* optional */ } }
    if (face && face.facing === "front") bendSmileO = "right";
    bentOvalO = !!bendSmileO;
  }
  if (teethLineO !== null) ocyO = teethLineO;
  if (!an.hasFangBottom) {
    let capOrxO = Math.max(gapO * 0.62, mb.w * 0.52);
    if (smileChainO) capOrxO = Math.max(capOrxO, (smileChainO.R - smileChainO.L) / 2 + 1);
    if (acceptedRunO129) capOrxO = Math.max(capOrxO, orxO);
    if (capOrxO > 2 && orxO > capOrxO) { orxO = capOrxO; oryO = Math.min(oryO, Math.max(1.2, orxO * (0.17 + 0.30 * amount * amount))); }
  }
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
  const preShrink208ocx = ocxO, preShrink208orx = orxO, preShrink208ory = oryO;
  if (!extendedOvalO) { if (!smileChainO) orxO *= 0.75; oryO *= 0.75; } // R181/192
  if (fangTipO186 !== null && bendSmileO) {
    if (bendSmileO === "right" && fangTipO186 > ocxO) { const farL186 = ocxO - orxO; orxO = (fangTipO186 - farL186) / 2; ocxO = farL186 + orxO; }
    if (bendSmileO === "left" && fangTipO186 < ocxO) { const farR186 = ocxO + orxO; orxO = (farR186 - fangTipO186) / 2; ocxO = farR186 - orxO; }
  }
  // ---- R196/199/203/208: полоса зубов + тела клыков + стражи кожаной компоненты ----
  if (teethLineO !== null && !an.hasFangBottom) {
    try {
      const sd196w = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const ivory196w = (xx, yy) => strictIvoryAt(sd196w, W, H, xx, yy);
      const bandH196 = Math.max(10, Math.round(orxO * 0.45));
      const y0S196 = clamp(Math.round(teethLineO) - bandH196, 0, H - 1), y1S196 = clamp(Math.round(teethLineO) + bandH196, y0S196, H - 1);
      const cxS196 = clamp(Math.round(ocxO), 0, W - 1);
      const hasIv196 = (xx) => { for (let yy196 = y0S196; yy196 <= y1S196; yy196++) if (ivory196w(xx, yy196)) return true; return false; };
      if (hasIv196(cxS196)) {
        const limL196 = clamp(Math.round(ocxO - orxO * 2.2), 0, W - 1), limR196 = clamp(Math.round(ocxO + orxO * 2.2), limL196, W - 1);
        let spanL196 = cxS196, gapW196 = 0;
        for (let xsL196 = cxS196 - 1; xsL196 >= limL196; xsL196--) { if (hasIv196(xsL196)) { spanL196 = xsL196; gapW196 = 0; } else if (++gapW196 > 4) break; }
        let spanR196 = cxS196; gapW196 = 0;
        for (let xsR196 = cxS196 + 1; xsR196 <= limR196; xsR196++) { if (hasIv196(xsR196)) { spanR196 = xsR196; gapW196 = 0; } else if (++gapW196 > 4) break; }
        if (spanR196 - spanL196 >= 20) {
          const preSpan208ocx = ocxO, preSpan208orx = orxO, preSpan208ory = oryO;
          const inset196 = (spanR196 - spanL196) * 0.015;
          ocxO = (spanL196 + spanR196) / 2;
          orxO = Math.max(4, (spanR196 - spanL196) / 2 - inset196);
          try {
            const ty199 = Math.round(teethLineO);
            let top199 = ty199, bot199 = ty199, gap199 = 0;
            for (let yyU199 = ty199 - 1; yyU199 >= Math.max(0, ty199 - Math.round(orxO * 0.9)); yyU199--) { if (ivory196w(cxS196, yyU199)) { top199 = yyU199; gap199 = 0; } else if (++gap199 > 3) break; }
            gap199 = 0;
            for (let yyD199 = ty199 + 1; yyD199 <= Math.min(H - 1, ty199 + Math.round(orxO * 0.9)); yyD199++) { if (ivory196w(cxS196, yyD199)) { bot199 = yyD199; gap199 = 0; } else if (++gap199 > 3) break; }
            const bandRows199 = Math.max(6, bot199 - top199 + 1);
            const capOry199 = Math.max(4, bandRows199 * 0.52);
            if (oryO > capOry199) oryO = capOry199;
          } catch (eC199) { /* optional */ }
          teethSpan197O = [spanL196, spanR196];
          try {
            const spanW197b = spanR196 - spanL196;
            const fangTop197 = teethLineO - Math.max(15, orxO * 0.20);
            const isFangCol197 = (xxF197) => { for (let yyF197 = Math.max(0, Math.round(teethLineO - orxO * 0.5)); yyF197 <= Math.min(H - 1, Math.floor(fangTop197)); yyF197++) if (ivory196w(xxF197, yyF197)) return true; return false; };
            const zoneSide197 = (from197, dir197, lim197) => { let far197 = from197, gap197 = 0, found197 = 0; for (let xx197 = from197; dir197 > 0 ? xx197 <= lim197 : xx197 >= lim197; xx197 += dir197) { if (isFangCol197(xx197)) { far197 = xx197; gap197 = 0; found197++; } else if (found197 > 0 && ++gap197 > 5) break; } return found197 >= 3 ? (dir197 > 0 ? [from197, far197] : [far197, from197]) : null; };
            teethFangL197O = zoneSide197(spanL196, 1, Math.round(spanL196 + spanW197b * 0.4));
            teethFangR197O = zoneSide197(spanR196, -1, Math.round(spanR196 - spanW197b * 0.4));
            try {
              const compSide203 = (zone203) => {
                if (!zone203) return null;
                const cx0_203 = clamp(spanL196 - 6, 0, W - 1), cx1_203 = clamp(spanR196 + 6, cx0_203 + 1, W);
                const cy0_203 = clamp(Math.round(teethLineO - orxO * 0.85), 0, H - 1), cy1_203 = clamp(Math.round(teethLineO + orxO * 0.85), cy0_203 + 1, H);
                const cww203 = cx1_203 - cx0_203, chh203 = cy1_203 - cy0_203;
                const cseen203 = new Uint8Array(cww203 * chh203);
                const cstack203 = [], cpts203 = [];
                for (let sy203 = Math.max(0, Math.round(teethLineO - orxO * 0.5)); sy203 <= Math.min(H - 1, Math.floor(fangTop197)); sy203++) for (let sx203 = zone203[0]; sx203 <= zone203[1]; sx203++) {
                  if (sx203 < cx0_203 || sx203 >= cx1_203 || !ivory196w(sx203, sy203)) continue;
                  const sidx203 = (sy203 - cy0_203) * cww203 + (sx203 - cx0_203);
                  if (!cseen203[sidx203]) { cseen203[sidx203] = 1; cstack203.push([sx203, sy203]); }
                }
                if (!cstack203.length) return null;
                while (cstack203.length) {
                  const cp203 = cstack203.pop(), cxx203 = cp203[0], cyy203 = cp203[1];
                  cpts203.push(cp203);
                  for (let ddy203 = -1; ddy203 <= 1; ddy203++) for (let ddx203 = -1; ddx203 <= 1; ddx203++) {
                    if (!ddx203 && !ddy203) continue;
                    const nnx203 = cxx203 + ddx203, nny203 = cyy203 + ddy203;
                    if (nnx203 < cx0_203 || nny203 < cy0_203 || nnx203 >= cx1_203 || nny203 >= cy1_203) continue;
                    const nidx203 = (nny203 - cy0_203) * cww203 + (nnx203 - cx0_203);
                    if (cseen203[nidx203]) continue;
                    cseen203[nidx203] = 1;
                    if (ivory196w(nnx203, nny203)) cstack203.push([nnx203, nny203]);
                  }
                }
                return cpts203.length >= 40 ? cpts203 : null;
              };
              let compL203 = compSide203(teethFangL197O), compR203 = compSide203(teethFangR197O);
              // R208: стражи кожаной компоненты + откат кожного span.
              try {
                const winX0_208 = clamp(spanL196 - 6, 0, W - 1), winX1_208 = clamp(spanR196 + 6, winX0_208 + 1, W);
                const winY0_208 = clamp(Math.round(teethLineO - orxO * 0.85), 0, H - 1), winY1_208 = clamp(Math.round(teethLineO + orxO * 0.85), winY0_208 + 1, H);
                const spanW208 = Math.max(1, spanR196 - spanL196);
                const skinComp208 = (pts208, dir208) => {
                  if (!pts208 || !pts208.length) return false;
                  let mnx208 = 1e9, mny208 = 1e9, mxx208 = -1, mxy208 = -1;
                  for (let ci208b = 0; ci208b < pts208.length; ci208b++) { const pp208b = pts208[ci208b]; if (pp208b[0] < mnx208) mnx208 = pp208b[0]; if (pp208b[0] > mxx208) mxx208 = pp208b[0]; if (pp208b[1] < mny208) mny208 = pp208b[1]; if (pp208b[1] > mxy208) mxy208 = pp208b[1]; }
                  if ((mxx208 - mnx208 + 1) > spanW208 * 0.5) return true;
                  if (dir208 < 0 && mxx208 > cxS196 + 3) return true;
                  if (dir208 > 0 && mnx208 < cxS196 - 3) return true;
                  if (mny208 <= winY0_208 + 1 || mxy208 >= winY1_208 - 1) return true;
                  if (dir208 < 0 && mnx208 <= winX0_208 + 1) return true;
                  if (dir208 > 0 && mxx208 >= winX1_208 - 1) return true;
                  if (pts208.length > spanW208 * (winY1_208 - winY0_208) * 0.35) return true;
                  return false;
                };
                let measured208 = 0, legit208 = 0;
                if (compL203) { measured208++; if (skinComp208(compL203, -1)) { compL203 = null; teethFangL197O = null; } else legit208++; }
                if (compR203) { measured208++; if (skinComp208(compR203, 1)) { compR203 = null; teethFangR197O = null; } else legit208++; }
                if (compL203 || compR203) teethFangComp197O = { L: compL203, R: compR203 };
                if (measured208 > 0 && legit208 === 0) {
                  if (preShrink208orx > preSpan208orx) {
                    let endL208 = preSpan208ocx - preSpan208orx, endR208 = preSpan208ocx + preSpan208orx;
                    if (typeof droopRO === "number" && droopRO > endR208) endR208 = preShrink208ocx + preShrink208orx;
                    if (typeof droopLO === "number" && droopLO < endL208) endL208 = preShrink208ocx - preShrink208orx;
                    ocxO = (endL208 + endR208) / 2; orxO = Math.max(4, (endR208 - endL208) / 2); oryO = preShrink208ory;
                  } else { ocxO = preSpan208ocx; orxO = preSpan208orx; oryO = preSpan208ory; }
                  teethSpan197O = null; teethFangL197O = null; teethFangR197O = null; teethFangComp197O = null;
                }
              } catch (eV208) { if (compL203 || compR203) teethFangComp197O = { L: compL203, R: compR203 }; }
            } catch (eC203) { /* optional */ }
          } catch (eF197) { /* optional */ }
        }
      }
    } catch (eW196) { /* optional */ }
  }
  // R187/207: пол высоты в масштабе выходного кадра 96×80 (только вверх).
  if (!an.hasFangBottom) {
    const minOry187 = (W/96) * (teethLineO !== null ? (1.0 + 1.5 * clamp(amount, 0, 1)) : (0.55 + 0.85 * clamp(amount, 0, 1)));
    if (oryO < minOry187) oryO = minOry187;
  }
  const frontalBendO = smile && !bendSmileO;
  // R189: амплитуда bend у уже улыбавшихся капится фактическим углом источника.
  let bendAmpO189 = Ux * 0.62;
  if (!an.hasFangBottom && alreadySmiling && (bendSmileO || frontalBendO)) {
    try {
      const sdBend189 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const thrBend189 = getLipThrC();
      const sidesBend189 = bendSmileO ? [bendSmileO] : ["left", "right"];
      for (let siBend189 = 0; siBend189 < sidesBend189.length; siBend189++) {
        const xBend189 = clamp(Math.round(sidesBend189[siBend189] === "right" ? ocxO + orxO : ocxO - orxO), 0, W - 1);
        const yBendBot189 = clamp(Math.round(ocyO), 0, H - 1);
        const yBendTop189 = clamp(Math.round(ocyO - Ux * 0.55), 0, yBendBot189);
        let segBotBend189 = null;
        for (let yyBend189 = yBendBot189; yyBend189 >= yBendTop189; yyBend189--) {
          const iiBend189 = (yyBend189 * W + xBend189) * 4;
          if (sdBend189[iiBend189 + 3] >= 10 && 0.299 * sdBend189[iiBend189] + 0.587 * sdBend189[iiBend189 + 1] + 0.114 * sdBend189[iiBend189 + 2] < thrBend189) {
            const saBend189 = yyBend189;
            while (yyBend189 >= yBendTop189) { const iiB = (yyBend189 * W + xBend189) * 4; if (!(sdBend189[iiB + 3] >= 10 && 0.299 * sdBend189[iiB] + 0.587 * sdBend189[iiB + 1] + 0.114 * sdBend189[iiB + 2] < thrBend189)) break; yyBend189--; }
            if (saBend189 - yyBend189 <= Ux * 0.6) segBotBend189 = saBend189;
            break;
          }
        }
        const capBend189 = segBotBend189 !== null ? Math.max(0, ocyO - segBotBend189) + 6 : Ux * 0.18;
        if (capBend189 < bendAmpO189) bendAmpO189 = capBend189;
      }
    } catch (eBend189) { /* optional */ }
  }
  // R206/208: пол подъёма улыбчивого угла по крючку закрытой улыбки.
  let hookLift206 = 0;
  if (!an.hasFangBottom && teethLineO !== null && !alreadySmiling && animSmileO && bendSmileO) {
    try {
      const sdHook206 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const thrHook206 = getLipThrC();
      const lumHook206 = (xx, yy) => { const ii = (yy * W + xx) * 4; return sdHook206[ii + 3] >= 10 ? 0.299 * sdHook206[ii] + 0.587 * sdHook206[ii + 1] + 0.114 * sdHook206[ii + 2] : 1e9; };
      const segHook206 = (xx) => {
        const y0H = clamp(Math.round(ocyO - Ux * 0.35), 0, H - 1), y1H = clamp(Math.round(ocyO + Ux * 0.60), y0H, H - 1);
        let yyH = y0H, bestH = null, bestDH = 1e18;
        while (yyH <= y1H) {
          if (lumHook206(xx, yyH) < thrHook206) {
            const yaH = yyH;
            while (yyH <= y1H && lumHook206(xx, yyH) < thrHook206) yyH++;
            const cyH = (yaH + yyH - 1) / 2, dH = Math.abs(cyH - ocyO);
            if (dH < bestDH) { bestDH = dH; bestH = cyH; }
          } else yyH++;
        }
        return (bestH !== null && bestDH <= Math.max(3, Ux * 0.35)) ? bestH : null;
      };
      const smHook206 = (xx) => { let s = 0, n = 0; for (let d = -2; d <= 2; d++) { const v = segHook206(xx + d); if (v !== null) { s += v; n++; } } return n ? s / n : null; };
      const nearSm206 = smHook206(Math.round(bendSmileO === "left" ? innerLx : innerRx));
      const farSm206 = smHook206(Math.round(bendSmileO === "left" ? innerRx : innerLx));
      const dropH206 = (nearSm206 !== null && farSm206 !== null) ? (nearSm206 - farSm206) : 0;
      hookLift206 = clamp(dropH206 + Ux * 0.11, Ux * 0.16, Ux * 0.38);
      hookLift206 = Math.max(hookLift206, orxO * 0.30);
      hookLift206 = Math.max(hookLift206, Ux * 0.34);
    } catch (eHook206) { /* optional */ }
  }
  const liftAtO = (x) => {
    if (!bendSmileO && !frontalBendO) return 0;
    let tO = frontalBendO && !bendSmileO ? Math.abs(x - ocxO) / Math.max(1, orxO) : bendSmileO === "right" ? (x - ocxO) / Math.max(1, orxO) : (ocxO - x) / Math.max(1, orxO);
    if (tO <= 0) return 0;
    tO = Math.min(1, tO);
    if (an.hasFangBottom) { const liftAmpF = frontalBendO && !bendSmileO ? 0.26 * (0.55 + 0.45 * clamp(amount, 0, 1)) : 0.26; return Ux * liftAmpF * (tO * tO * (3 - 2 * tO)); }
    return bendAmpO189 * tO * tO;
  };
  bendYAtO = (x) => {
    if (teethLineO !== null && !an.hasFangBottom) {
      if (animSmileO && amount > 0 && bendSmileO) {
        const tB197 = clamp((x - ocxO) * (bendSmileO === "left" ? -1 : 1) / Math.max(1, orxO), 0, 1);
        if (tB197 > 0) { const ampB206 = Math.max(orxO * 0.16, hookLift206 || 0); const amtB206 = (hookLift206 > 0 && ampB206 > orxO * 0.16) ? (0.5 + 0.5 * clamp(amount, 0, 1)) : clamp(amount, 0, 1); return teethLineO - ampB206 * (tB197 * tB197 * (3 - 2 * tB197)) * amtB206; }
      }
      return teethLineO;
    }
    if (smileChainO) {
      let baseCh = null;
      const smCh2 = smileChainO.smooth[Math.round(x)];
      if (typeof smCh2 === "number") baseCh = smCh2;
      else {
        for (let ddCh2 = 1; ddCh2 <= 3 && baseCh === null; ddCh2++) {
          const sLCh2 = smileChainO.smooth[Math.round(x) - ddCh2], sRCh2 = smileChainO.smooth[Math.round(x) + ddCh2];
          if (typeof sLCh2 === "number" && typeof sRCh2 === "number") baseCh = (sLCh2 + sRCh2) / 2;
          else if (typeof sLCh2 === "number") baseCh = sLCh2;
          else if (typeof sRCh2 === "number") baseCh = sRCh2;
        }
      }
      if (baseCh === null) return ocyO;
      if (animSmileO && amount > 0 && smileChainO.riseMax > 0.5) {
        const upSideCh = smileChainO.riseR >= smileChainO.riseL ? 1 : -1;
        let tUpCh = upSideCh > 0 ? (x - smileChainO.cxC) / Math.max(1, smileChainO.R - smileChainO.cxC) : (smileChainO.cxC - x) / Math.max(1, smileChainO.cxC - smileChainO.L);
        if (tUpCh > 0) { tUpCh = Math.min(1, tUpCh); return baseCh - smileChainO.riseMax * 0.45 * (tUpCh * tUpCh * (3 - 2 * tUpCh)) * clamp(amount, 0, 1); }
      }
      return baseCh;
    }
    if (teethTop211O >= 0 && animSmileO && amount > 0) {
      const base211g = teethMid211O >= 0 ? teethMid211O : ocyO;
      const side211g = face && face.facing === "front" ? 1 : (bendSmileO === "left" ? -1 : 1);
      const t211g = clamp((x - ocxO) * side211g / Math.max(1, orxO), 0, 1);
      if (t211g > 0) { const amp211g = Math.min(Ux * 0.26, orxO * 0.30); return base211g - amp211g * (t211g * t211g * (3 - 2 * t211g)) * clamp(amount, 0, 1); }
      return base211g;
    }
    if (teethTop211O >= 0 && teethMid211O >= 0 && !animSmileO) return teethMid211O;
    const tD = clamp((x - ocxO) / Math.max(1, orxO), -1, 1);
    const droopD = an.hasFangBottom ? Ux * 0.03 * tD * tD : 0;
    return ocyO + droopD - liftAtO(x);
  };
  const liftTopO = (bendSmileO || frontalBendO) ? (an.hasFangBottom ? Ux * 0.26 : Ux * 0.42) : 0;
  topK_O = teethLineO !== null ? 1 : (an.hasFangBottom ? 0.70 : 1);
  botK_O = teethLineO !== null ? 1 : (an.hasFangBottom ? 1.30 : 1);
  // (hangFangO154 в v241 — no-op: асимметрия та же 0.70/1.30, детекция опущена.)
  ampScaleO = (xx) => {
    if (!extendedOvalO) return 1;
    const extBaseO = dirExtO > 0 ? innerRx : innerLx;
    const beyondO = dirExtO > 0 ? (xx - extBaseO) : (extBaseO - xx);
    if (beyondO <= 0) return 1;
    const tBeyO = clamp(beyondO / Math.max(1, Math.abs(outerExtO - extBaseO) + Ux * 0.44), 0, 1);
    return 1 - 0.78 * tBeyO;
  };
  const topYO = ocyO - oryO * topK_O - liftTopO, botYO = ocyO + oryO * botK_O;
  blkO = an.hasFangBottom ? clamp(Math.round(gapO / 13), 2, 6) : 1;
  axisYOp = Math.round(ocyO); axisXOp = Math.round(ocxO);
  geomReady = true;
  Object.assign(C, { gapO, ocxO, orxO, ocyO, oryO, blkO, bendSmileO, extendedOvalO, outerExtO, tipExtO, farTipO });
  if (an.hasFangBottom && smile && bentOvalO && bendSmileO && extendedOvalO) {
    paintSmileLens(C);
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
        const refB129 = frontalBendO && !smileChainO ? ocyO : cyB129;
        for (let siB = 0; siB < segsB129.length; siB++) {
          const scyB = (segsB129[siB].top + segsB129[siB].bot) / 2;
          let distB188 = Math.abs(scyB - refB129);
          if (bendSmileO && !frontalBendO) distB188 = Math.min(distB188, Math.abs(scyB - ocyO));
          if (distB188 < segBD129) { segBD129 = distB188; segB129 = segsB129[siB]; }
        }
        if (segB129 && segBD129 > oryO + 3) segB129 = null;
        if (segB129 && teethLineO !== null && (segB129.bot - segB129.top) > Math.max(8, oryO * 0.8)) segB129 = null;
        if (segB129 && teethLineO !== null && Math.abs((segB129.top + segB129.bot) / 2 - cyB129) > Math.max(4, oryO * 0.45)) {
          const segCy208 = (segB129.top + segB129.bot) / 2;
          const smileSideCol208 = bendSmileO && ((bendSmileO === "right" && bxB > ocxO + orxO * 0.35) || (bendSmileO === "left" && bxB < ocxO - orxO * 0.35));
          if (!(smileSideCol208 && Math.abs(segCy208 - ocyO) <= Math.max(4, oryO * 0.45))) segB129 = null;
        }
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
    if (teethLineO !== null && teethSpan197O && (xcOp < teethSpan197O[0] || xcOp > teethSpan197O[1])) { const capH197 = Math.max(3, oryO * 0.30); const cyC197 = bendYAtO(xcOp); yTpO = Math.max(yTpO, cyC197 - capH197); yBpO = Math.min(yBpO, cyC197 + capH197); }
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
  // R153: хвост старой линии под поднятым кончиком улыбки (только улыбчивая сторона).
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
  if (smile && !alreadySmiling && !bentOvalO && !an.hasFangBottom && !bendSmileO) { drawClosedSmileFlick(C, "left"); drawClosedSmileFlick(C, "right"); }
  if (smile && !alreadySmiling && !bentOvalO) drawTicks(C);
  pasteFangPixels(canvas, src, face, 0);
  // R197б/203/204: тела клыков поверх овала при линии зубов.
  if (teethLineO !== null && (teethFangComp197O || teethFangL197O || teethFangR197O || an.hasFangBottom)) {
    try {
      const sdF197 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const cdF197 = ctx.getImageData(0, 0, W, H);
      const cddF197 = cdF197.data; let chF197 = false;
      const pastePx197 = (xx197, yy197) => {
        if (xx197 < 0 || yy197 < 0 || xx197 >= W || yy197 >= H) return;
        const ii197 = (yy197 * W + xx197) * 4;
        if (sdF197[ii197 + 3] < 10) return;
        if (cddF197[ii197] !== sdF197[ii197] || cddF197[ii197 + 1] !== sdF197[ii197 + 1] || cddF197[ii197 + 2] !== sdF197[ii197 + 2]) {
          cddF197[ii197] = sdF197[ii197]; cddF197[ii197 + 1] = sdF197[ii197 + 1]; cddF197[ii197 + 2] = sdF197[ii197 + 2]; cddF197[ii197 + 3] = 255; chF197 = true;
        }
      };
      if (teethFangComp197O && (teethFangComp197O.L || teethFangComp197O.R)) {
        pasteFangComps204(pastePx197, sdF197, W, H, teethFangComp197O);
      } else if (!teethFangL197O && !teethFangR197O && an.hasFangBottom) {
        try {
          const ivoryF204 = (xx, yy) => strictIvoryAt(sdF197, W, H, xx, yy);
          const fbIv204 = (fb204) => {
            if (!fb204) return 0;
            const fm204 = mapBox(fb204, src);
            if (!fm204 || fm204.w < 2 || fm204.h < 2) return 0;
            let tot204 = 0, iv204 = 0;
            for (let fyv204 = Math.max(0, Math.round(fm204.y)); fyv204 < Math.min(H, fm204.y + fm204.h); fyv204 += 3)
              for (let fxv204 = Math.max(0, Math.round(fm204.x)); fxv204 < Math.min(W, fm204.x + fm204.w); fxv204 += 3) {
                const iiv204 = (fyv204 * W + fxv204) * 4;
                if (sdF197[iiv204 + 3] < 10) continue;
                tot204++;
                const frv204 = sdF197[iiv204], fgv204 = sdF197[iiv204 + 1], fbv204 = sdF197[iiv204 + 2];
                const flv204 = 0.299 * frv204 + 0.587 * fgv204 + 0.114 * fbv204;
                if (flv204 > 150 && Math.max(frv204, fgv204, fbv204) - Math.min(frv204, fgv204, fbv204) < 100 && (frv204 + fbv204) / 2 >= fgv204 - 30) iv204++;
              }
            return tot204 ? iv204 / tot204 : 0;
          };
          if (fbIv204(face.leftFang) < 0.25 || fbIv204(face.rightFang) < 0.25) {
            const span204 = measureSpan204(sdF197, W, H, ivoryF204, teethLineO, Math.round(ocxO), clamp(Math.round(ocxO - orxO) - 35, 0, W - 1), clamp(Math.round(ocxO + orxO) + 35, 0, W - 1));
            if (span204) {
              const comps204 = measureFangBodies204(sdF197, W, H, ivoryF204, span204[0], span204[1], teethLineO, Math.round(ocxO));
              if (comps204) pasteFangComps204(pastePx197, sdF197, W, H, comps204);
            }
          }
        } catch (eF204) { /* optional */ }
      } else {
        const yF0 = clamp(Math.round(teethLineO - oryO * 2.2), 0, H - 1), yF1 = clamp(Math.round(teethLineO + oryO * 2.2), yF0, H - 1);
        const pasteZone197 = (zone197) => {
          if (!zone197) return;
          for (let xx197 = zone197[0]; xx197 <= zone197[1]; xx197++) {
            for (let yy197 = yF0; yy197 <= yF1; yy197++) {
              if (strictIvoryAt(sdF197, W, H, xx197, yy197)) pastePx197(xx197, yy197);
            }
          }
        };
        pasteZone197(teethFangL197O); pasteZone197(teethFangR197O);
      }
      if (chF197) ctx.putImageData(cdF197, 0, 0);
    } catch (eP197) { /* optional */ }
  }
  // R198: силуэт-страховка — краска поверх настоящего фона возвращается исходнику.
  if (teethLineO !== null && !an.hasFangBottom && amount > 0) {
    try {
      const sctxS198 = src.canvas.getContext("2d");
      const cornersS198 = [];
      [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]].forEach((cp) => { const pp = sctxS198.getImageData(clamp(cp[0], 0, W - 1), clamp(cp[1], 0, H - 1), 1, 1).data; if (pp[3] >= 10) cornersS198.push([pp[0], pp[1], pp[2]]); });
      if (cornersS198.length) {
        const bx0S198 = clamp(Math.floor(ocxO - orxO) - 10, 0, W - 1), bx1S198 = clamp(Math.ceil(ocxO + orxO) + 10, bx0S198 + 1, W);
        const by0S198 = clamp(Math.floor(teethLineO - oryO * 2 - 12), 0, H - 1), by1S198 = clamp(Math.ceil(teethLineO + oryO * 2 + 12), by0S198 + 1, H);
        const bwS198 = bx1S198 - bx0S198, bhS198 = by1S198 - by0S198;
        const sdB198 = sctxS198.getImageData(bx0S198, by0S198, bwS198, bhS198).data;
        const isBgS198 = (idxS198) => {
          const iS198 = idxS198 * 4;
          if (sdB198[iS198 + 3] < 10) return true;
          const rS198 = sdB198[iS198], gS198 = sdB198[iS198 + 1], bS198 = sdB198[iS198 + 2];
          for (let ciS198 = 0; ciS198 < cornersS198.length; ciS198++) { const cS198 = cornersS198[ciS198]; if ((rS198 - cS198[0]) ** 2 + (gS198 - cS198[1]) ** 2 + (bS198 - cS198[2]) ** 2 < 900) return true; }
          return false;
        };
        const visS198 = new Uint8Array(bwS198 * bhS198), stackS198 = [];
        const seedS198 = (xS198, yS198) => { const idS198 = yS198 * bwS198 + xS198; if (!visS198[idS198] && isBgS198(idS198)) { visS198[idS198] = 1; stackS198.push(idS198); } };
        for (let sxS198 = bx0S198; sxS198 < bx1S198; sxS198++) { seedS198(sxS198 - bx0S198, 0); seedS198(sxS198 - bx0S198, bhS198 - 1); }
        for (let syS198 = 0; syS198 < bhS198; syS198++) { seedS198(0, syS198); seedS198(bwS198 - 1, syS198); }
        while (stackS198.length) {
          const curS198 = stackS198.pop(), cxS198 = curS198 % bwS198, cyS198 = Math.floor(curS198 / bwS198);
          if (cxS198 > 0 && !visS198[curS198 - 1] && isBgS198(curS198 - 1)) { visS198[curS198 - 1] = 1; stackS198.push(curS198 - 1); }
          if (cxS198 < bwS198 - 1 && !visS198[curS198 + 1] && isBgS198(curS198 + 1)) { visS198[curS198 + 1] = 1; stackS198.push(curS198 + 1); }
          if (cyS198 > 0 && !visS198[curS198 - bwS198] && isBgS198(curS198 - bwS198)) { visS198[curS198 - bwS198] = 1; stackS198.push(curS198 - bwS198); }
          if (cyS198 < bhS198 - 1 && !visS198[curS198 + bwS198] && isBgS198(curS198 + bwS198)) { visS198[curS198 + bwS198] = 1; stackS198.push(curS198 + bwS198); }
        }
        const cdB198 = ctx.getImageData(bx0S198, by0S198, bwS198, bhS198);
        const cddS198 = cdB198.data; let tchS198 = false;
        for (let viS198 = 0; viS198 < visS198.length; viS198++) {
          if (!visS198[viS198]) continue;
          const siS198 = viS198 * 4;
          if (cddS198[siS198] !== sdB198[siS198] || cddS198[siS198 + 1] !== sdB198[siS198 + 1] || cddS198[siS198 + 2] !== sdB198[siS198 + 2] || cddS198[siS198 + 3] !== sdB198[siS198 + 3]) {
            cddS198[siS198] = sdB198[siS198]; cddS198[siS198 + 1] = sdB198[siS198 + 1]; cddS198[siS198 + 2] = sdB198[siS198 + 2]; cddS198[siS198 + 3] = sdB198[siS198 + 3]; tchS198 = true;
          }
        }
        if (tchS198) ctx.putImageData(cdB198, bx0S198, by0S198);
      }
    } catch (eS198) { /* optional */ }
  }
  restoreBgSpill();
  // R139/154: реставрация зелёной кожи над кромкой (только строки ВЫШЕ линии губ).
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