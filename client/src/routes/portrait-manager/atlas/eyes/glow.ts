// Маска свечения глаза ∪ внутренность (запасной живописец века).
// @ts-nocheck
import { clamp } from "../core/num";
import { sampleMidColor, sampleAvgColor, parseColorToRgb, domChannel, chValOf, isSkinLike, isSkinLikeWide } from "../core/color";
export function glowMaskFill(C, halfMode) {
  const { canvas, ctx, src, eb, nsEb, isLeftEye, skinTopRgb } = C;
  let stepE = 1;
  if (src.pixelArt) {
    try {
      const probeRow = src.canvas.getContext("2d").getImageData(0, Math.floor(src.canvas.height / 2), src.canvas.width, 1).data;
      const runCounts = {}; let runLen = 1;
      for (let pi = 1; pi < src.canvas.width; pi++) {
        const pa = (pi - 1) * 4, pb = pi * 4;
        if (probeRow[pa] === probeRow[pb] && probeRow[pa + 1] === probeRow[pb + 1] && probeRow[pa + 2] === probeRow[pb + 2]) runLen++;
        else { if (runLen >= 2) runCounts[runLen] = (runCounts[runLen] || 0) + 1; runLen = 1; }
      }
      if (runLen >= 2) runCounts[runLen] = (runCounts[runLen] || 0) + 1;
      let bestRun = 1, bestN = 0;
      for (const rk in runCounts) { if (runCounts[rk] > bestN) { bestN = runCounts[rk]; bestRun = +rk; } }
      stepE = clamp(bestRun, 1, 16);
    } catch (e) { stepE = 1; }
  }
  const ecx = eb.x + eb.w / 2, ecy = eb.y + eb.h / 2;
  const erxI = eb.w * 0.44, eryI = eb.h * 0.46;
  const rx0 = clamp(Math.round(eb.x - eb.w * 1.1), 0, canvas.width - 1);
  const ry0 = clamp(Math.round(eb.y - Math.max(eb.h * 0.9, stepE * 3.0)), 0, canvas.height - 1);
  const rx1 = clamp(Math.round(eb.x + eb.w * 2.1), rx0 + 1, canvas.width);
  const ry1 = clamp(Math.round(eb.y + eb.h * 1.45), ry0 + 1, canvas.height);
  const rw = rx1 - rx0, rh = ry1 - ry0;
  const shiftY = Math.max(1, Math.round(eb.h * 1.35));
  let lidBase = parseColorToRgb(sampleMidColor(src.canvas, { x: eb.x - eb.w * 0.55, y: eb.y - eb.h * 0.65, w: eb.w * 2.1, h: eb.h * 2.3 }, true)) || skinTopRgb;
  let aboveBase = parseColorToRgb(sampleMidColor(src.canvas, { x: eb.x, y: Math.max(0, eb.y - eb.h * 0.55), w: eb.w, h: Math.max(1, eb.h * 0.5) }, true)) || lidBase;
  let belowBase = parseColorToRgb(sampleMidColor(src.canvas, { x: eb.x, y: eb.y + eb.h * 0.95, w: eb.w, h: Math.max(1, eb.h * 0.55) }, true)) || lidBase;
  const consDom = domChannel({ r: lidBase.r + belowBase.r, g: lidBase.g + belowBase.g, b: lidBase.b + belowBase.b });
  const aboveDom = domChannel(aboveBase);
  const aboveSat = Math.max(aboveBase.r, aboveBase.g, aboveBase.b) - Math.min(aboveBase.r, aboveBase.g, aboveBase.b);
  const consSat = (Math.max(lidBase.r + belowBase.r, lidBase.g + belowBase.g, lidBase.b + belowBase.b) - Math.min(lidBase.r + belowBase.r, lidBase.g + belowBase.g, lidBase.b + belowBase.b)) / 2;
  if ((aboveDom !== consDom && chValOf(aboveBase, aboveDom) - chValOf(aboveBase, consDom) > 6) || (aboveSat < 12 && consSat > 30)) {
    aboveBase = domChannel(belowBase) === domChannel(lidBase)
      ? { r: Math.round(lidBase.r * 0.35 + belowBase.r * 0.65), g: Math.round(lidBase.g * 0.35 + belowBase.g * 0.65), b: Math.round(lidBase.b * 0.35 + belowBase.b * 0.65) }
      : { r: lidBase.r, g: lidBase.g, b: lidBase.b };
  }
  const skinRefRing = parseColorToRgb(sampleAvgColor(src.canvas, { x: eb.x - eb.w * 0.55, y: eb.y - eb.h * 0.65, w: eb.w * 2.1, h: eb.h * 2.3 })) || belowBase;
  const id = ctx.getImageData(rx0, ry0, rw, rh), dd = id.data;
  const sH = clamp(rh + shiftY, 1, src.canvas.height - ry0);
  const sd = src.canvas.getContext("2d").getImageData(rx0, ry0, rw, sH).data;
  const isGlow = (r, g, b) => {
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return (lum > 110 && mx - mn > 50 && !(g > r + 12 && g > b)) || lum > 205;
  };
  const seed = new Uint8Array(rw * rh);
  const pupilSeed = new Uint8Array(rw * rh);
  const pupilSeed145 = new Uint8Array(rw * rh);
  let brightSeedCount = 0, pupilSeedCount = 0;
  let x, y;
  for (y = 0; y < rh; y++) for (x = 0; x < rw; x++) {
    const idx = (y * rw + x) * 4;
    if (dd[idx + 3] < 10) continue;
    const ax = rx0 + x, ay = ry0 + y;
    const esx = (ax - ecx) / (erxI * 2.6), esy = (ay - ecy) / (eryI * 1.4);
    const sr0 = dd[idx], sg0 = dd[idx + 1], sb0 = dd[idx + 2];
    const lum0 = 0.299 * sr0 + 0.587 * sg0 + 0.114 * sb0;
    const sat0 = Math.max(sr0, sg0, sb0) - Math.min(sr0, sg0, sb0);
    const cornerWhite = lum0 > 165 && (sat0 > 15 || lum0 > 190) && !(sg0 > sr0 + 12 && sg0 > sb0);
    let seedOk114 = (lum0 > 205 && sat0 < 25) || !isSkinLike(sr0, sg0, sb0, skinRefRing);
    if (cornerWhite && !isGlow(sr0, sg0, sb0) && lum0 <= 215 && sat0 >= 28 && sr0 > sg0 + 8) seedOk114 = false;
    if (esx * esx + esy * esy <= 1 && (isGlow(sr0, sg0, sb0) || cornerWhite) && seedOk114) { seed[y * rw + x] = 1; brightSeedCount++; }
    const esxP = (ax - ecx) / (erxI * 1.15), esyP = (ay - ecy) / (eryI * 1.15);
    if (esxP * esxP + esyP * esyP <= 1 && lum0 < 70) { pupilSeed[y * rw + x] = 1; pupilSeedCount++; }
    const esxP2 = (ax - ecx) / (erxI * 1.45), esyP2 = (ay - ecy) / (eryI * 1.45);
    if (esxP2 * esxP2 + esyP2 * esyP2 <= 1 && lum0 < 70) pupilSeed145[y * rw + x] = 1;
  }
  const seedEllipseArea = Math.PI * (erxI * 2.6) * (eryI * 1.4);
  let pupilMerged = false;
  const pTopY = Math.max(nsEb.y - nsEb.h * 0.10, eb.y - eb.h * 0.10);
  const pBotY = eb.y + eb.h * 1.02;
  const pLeftX = nsEb.x - nsEb.w * 0.15, pRightX = nsEb.x + nsEb.w * 1.15;
  const mergePupilSeeds = (pArr) => {
    for (let mi = 0; mi < pArr.length; mi++) {
      if (!pArr[mi]) continue;
      const ayM = ry0 + Math.floor(mi / rw);
      if (ayM < pTopY || ayM > pBotY) continue;
      const axM = rx0 + (mi % rw);
      if (axM < pLeftX || axM > pRightX) continue;
      seed[mi] = 1;
    }
  };
  if (pupilSeedCount > eb.w * eb.h * 0.33) { pupilMerged = true; mergePupilSeeds(pupilSeed145); }
  else if (brightSeedCount < seedEllipseArea * 0.15) { pupilMerged = true; mergePupilSeeds(pupilSeed); }
  else if (pupilSeedCount > nsEb.w * nsEb.h * 0.45) { pupilMerged = true; mergePupilSeeds(pupilSeed145); }
  let compMinX = Infinity, compMaxX = -Infinity, compMinY = Infinity, compMaxY = -Infinity;
  let tMinX = Infinity, tMaxX = -Infinity, tMinY = Infinity, tMaxY = -Infinity;
  let compPixArr = [];
  const compSeen = new Uint8Array(rw * rh);
  const ctrX0 = ecx - eb.w * 0.35, ctrX1 = ecx + eb.w * 0.35, ctrY0 = ecy - eb.h * 0.35, ctrY1 = ecy + eb.h * 0.35;
  const allComps = [];
  for (let ci = 0; ci < seed.length; ci++) {
    if (!seed[ci] || compSeen[ci]) continue;
    const stack2 = [ci]; compSeen[ci] = 1;
    const cPix2 = []; let cScore = 0;
    while (stack2.length) {
      const cur2 = stack2.pop(), px2 = cur2 % rw, py2 = Math.floor(cur2 / rw);
      cPix2.push(cur2);
      const axx = rx0 + px2, ayy = ry0 + py2;
      if (axx >= ctrX0 && axx <= ctrX1 && ayy >= ctrY0 && ayy <= ctrY1) cScore++;
      for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++) {
        if (!ddx && !ddy) continue;
        const nnx = px2 + ddx, nny = py2 + ddy;
        if (nnx < 0 || nnx >= rw || nny < 0 || nny >= rh) continue;
        const nni = nny * rw + nnx;
        if (seed[nni] && !compSeen[nni]) { compSeen[nni] = 1; stack2.push(nni); }
      }
    }
    allComps.push({ pix: cPix2, score: cScore });
  }
  let bestScore = 0;
  allComps.forEach((c9) => { if (c9.score > bestScore) bestScore = c9.score; });
  let chosenComps = allComps.filter((c9) => bestScore > 0 && c9.score >= Math.max(12, bestScore * 0.05));
  if (!chosenComps.length && allComps.length) {
    let biggest9 = allComps[0];
    allComps.forEach((c9) => { if (c9.pix.length > biggest9.pix.length) biggest9 = c9; });
    chosenComps = [biggest9];
  }
  let pupMinX = Infinity, pupMaxX = -Infinity, pupMinY = Infinity, pupMaxY = -Infinity, pupN = 0;
  if (pupilMerged) {
    const pupWinL = isLeftEye ? nsEb.x - nsEb.w * 0.45 : pLeftX;
    const pupWinR = isLeftEye ? pRightX : nsEb.x + nsEb.w * 1.45;
    const pupSet = new Uint8Array(rw * rh);
    for (let pbi = 0; pbi < pupilSeed145.length; pbi++) {
      if (!pupilSeed145[pbi]) continue;
      const pby = ry0 + Math.floor(pbi / rw), pbx = rx0 + (pbi % rw);
      if (pby < pTopY || pby > pBotY || pbx < pupWinL || pbx > pupWinR) continue;
      pupSet[pbi] = 1; pupN++;
      if (pbx < pupMinX) pupMinX = pbx; if (pbx > pupMaxX) pupMaxX = pbx;
      if (pby < pupMinY) pupMinY = pby; if (pby > pupMaxY) pupMaxY = pby;
    }
    if (pupN >= 12) {
      let seedP0 = -1, seedPD0 = Infinity;
      for (let pbi2 = 0; pbi2 < pupSet.length; pbi2++) {
        if (!pupSet[pbi2]) continue;
        const ddxP = (rx0 + (pbi2 % rw)) - ecx, ddyP = (ry0 + Math.floor(pbi2 / rw)) - ecy;
        const ddP = ddxP * ddxP + ddyP * ddyP;
        if (ddP < seedPD0) { seedPD0 = ddP; seedP0 = pbi2; }
      }
      if (seedP0 >= 0) {
        const seenP = new Uint8Array(rw * rh), stackP = [seedP0];
        seenP[seedP0] = 1;
        let fMinX = Infinity, fMaxX = -Infinity, fMinY = Infinity, fMaxY = -Infinity, fNp = 0;
        while (stackP.length) {
          const curP = stackP.pop(); fNp++;
          const cpxP = rx0 + (curP % rw), cpyP = ry0 + Math.floor(curP / rw);
          if (cpxP < fMinX) fMinX = cpxP; if (cpxP > fMaxX) fMaxX = cpxP;
          if (cpyP < fMinY) fMinY = cpyP; if (cpyP > fMaxY) fMaxY = cpyP;
          const cxxP = curP % rw, cyyP = Math.floor(curP / rw);
          for (let ddy3 = -1; ddy3 <= 1; ddy3++) for (let ddx3 = -1; ddx3 <= 1; ddx3++) {
            if (!ddx3 && !ddy3) continue;
            const nnxP = cxxP + ddx3, nnyP = cyyP + ddy3;
            if (nnxP < 0 || nnxP >= rw || nnyP < 0 || nnyP >= rh) continue;
            const nniP = nnyP * rw + nnxP;
            if (pupSet[nniP] && !seenP[nniP]) { seenP[nniP] = 1; stackP.push(nniP); }
          }
        }
        if (fNp >= 12) { pupMinX = fMinX; pupMaxX = fMaxX; pupMinY = fMinY; pupMaxY = fMaxY; }
      }
    }
  }
  if (pupilMerged && chosenComps.length && pupN >= 12) {
    const expA = stepE * 2.5;
    const anchored = chosenComps.filter((cA) => {
      let mnX = Infinity, mxX = -Infinity, mnY = Infinity, mxY = -Infinity;
      cA.pix.forEach((bidxA) => { const bxA = rx0 + (bidxA % rw), byA = ry0 + Math.floor(bidxA / rw); if (bxA < mnX) mnX = bxA; if (bxA > mxX) mxX = bxA; if (byA < mnY) mnY = byA; if (byA > mxY) mxY = byA; });
      const ccxA = (mnX + mxX) / 2, ccyA = (mnY + mxY) / 2;
      return ccxA >= pupMinX - expA && ccxA <= pupMaxX + expA && ccyA >= pupMinY - expA && ccyA <= pupMaxY + expA;
    });
    if (anchored.length) chosenComps = anchored;
  }
  let preWMinY = null, preWMaxY = null, widenedAdded = false;
  if (chosenComps.length) {
    const bestSet = new Uint8Array(rw * rh);
    chosenComps.forEach((c9) => {
      c9.pix.forEach((bidx) => {
        bestSet[bidx] = 1; compPixArr.push(bidx);
        const bax = rx0 + (bidx % rw), bay = ry0 + Math.floor(bidx / rw);
        if (bax < compMinX) compMinX = bax; if (bax > compMaxX) compMaxX = bax;
        if (bay < compMinY) compMinY = bay; if (bay > compMaxY) compMaxY = bay;
      });
    });
    for (let ci2 = 0; ci2 < seed.length; ci2++) if (seed[ci2] && !bestSet[ci2]) seed[ci2] = 0;
    if (pupilMerged && compPixArr.length >= 12) {
      const pcys = [];
      for (let pcpi = 0; pcpi < compPixArr.length; pcpi++) pcys.push(ry0 + Math.floor(compPixArr[pcpi] / rw));
      pcys.sort((a9, b9) => a9 - b9);
      const pcLo = Math.floor(pcys.length * 0.03), pcHi = Math.max(pcLo, Math.ceil(pcys.length * 0.97) - 1);
      preWMinY = pcys[pcLo]; preWMaxY = pcys[pcHi];
    }
    if (pupilMerged && isFinite(compMinX)) {
      const expP = stepE * 3 + 2;
      allComps.forEach((c10) => {
        if (bestSet[c10.pix[0]]) return;
        let mnX10 = Infinity, mxX10 = -Infinity, mnY10 = Infinity, mxY10 = -Infinity;
        c10.pix.forEach((bidx10) => { const bx10 = rx0 + (bidx10 % rw), by10 = ry0 + Math.floor(bidx10 / rw); if (bx10 < mnX10) mnX10 = bx10; if (bx10 > mxX10) mxX10 = bx10; if (by10 < mnY10) mnY10 = by10; if (by10 > mxY10) mxY10 = by10; });
        const cCx10 = (mnX10 + mxX10) / 2, cCy10 = (mnY10 + mxY10) / 2;
        if (cCx10 >= compMinX - expP && cCx10 <= compMaxX + expP && cCy10 >= compMinY - expP && cCy10 <= compMaxY + expP) {
          c10.pix.forEach((bidx10) => {
            if (bestSet[bidx10]) return;
            widenedAdded = true;
            bestSet[bidx10] = 1; seed[bidx10] = 1; compPixArr.push(bidx10);
            const bx11 = rx0 + (bidx10 % rw), by11 = ry0 + Math.floor(bidx10 / rw);
            if (bx11 < compMinX) compMinX = bx11; if (bx11 > compMaxX) compMaxX = bx11;
            if (by11 < compMinY) compMinY = by11; if (by11 > compMaxY) compMaxY = by11;
          });
        }
      });
    }
  }
  let compPruned = false;
  const pruneTo = (keep9) => {
    compPruned = true;
    const keepSet9 = new Uint8Array(rw * rh);
    keep9.forEach((ki9) => { keepSet9[ki9] = 1; });
    for (let zi9 = 0; zi9 < seed.length; zi9++) if (seed[zi9] && !keepSet9[zi9]) seed[zi9] = 0;
    compPixArr = keep9;
    compMinX = Infinity; compMaxX = -Infinity; compMinY = Infinity; compMaxY = -Infinity;
    keep9.forEach((ki10) => { const bx13 = rx0 + (ki10 % rw), by13 = ry0 + Math.floor(ki10 / rw); if (bx13 < compMinX) compMinX = bx13; if (bx13 > compMaxX) compMaxX = bx13; if (by13 < compMinY) compMinY = by13; if (by13 > compMaxY) compMaxY = by13; });
    if (preWMinY !== null) {
      const kys9 = [];
      keep9.forEach((ki11) => { kys9.push(ry0 + Math.floor(ki11 / rw)); });
      kys9.sort((a3, b3) => a3 - b3);
      preWMinY = kys9[Math.floor(kys9.length * 0.03)];
      preWMaxY = kys9[Math.max(0, Math.ceil(kys9.length * 0.97) - 1)];
    }
  };
  if (compPixArr.length >= 24 && isFinite(compMinX)) {
    const rawW9 = compMaxX - compMinX + 1, rawH9 = compMaxY - compMinY + 1;
    if (rawW9 > nsEb.w * 1.55 + stepE * 2 || rawH9 > nsEb.h * 1.55 + stepE * 2) {
      const pxs9 = [], pys9 = [];
      for (let ppi9 = 0; ppi9 < compPixArr.length; ppi9++) { pxs9.push(rx0 + (compPixArr[ppi9] % rw)); pys9.push(ry0 + Math.floor(compPixArr[ppi9] / rw)); }
      pxs9.sort((a3, b3) => a3 - b3); pys9.sort((a3, b3) => a3 - b3);
      const pAt9 = (arr9, f9) => arr9[clamp(Math.floor(arr9.length * f9), 0, arr9.length - 1)];
      const kMinX9 = pAt9(pxs9, 0.10), kMaxX9 = pAt9(pxs9, 0.90), kMinY9 = pAt9(pys9, 0.10), kMaxY9 = pAt9(pys9, 0.90);
      const keep9 = [];
      for (let ppi10 = 0; ppi10 < compPixArr.length; ppi10++) {
        const pxx9 = rx0 + (compPixArr[ppi10] % rw), pyy9 = ry0 + Math.floor(compPixArr[ppi10] / rw);
        if (pxx9 >= kMinX9 - stepE && pxx9 <= kMaxX9 + stepE && pyy9 >= kMinY9 - stepE && pyy9 <= kMaxY9 + stepE) keep9.push(compPixArr[ppi10]);
      }
      if (keep9.length >= 24 && keep9.length < compPixArr.length) pruneTo(keep9);
    }
  }
  if (compPixArr.length >= 24 && isFinite(compMinX)) {
    const rawW10 = compMaxX - compMinX + 1, rawH10 = compMaxY - compMinY + 1;
    const nsSized10 = nsEb.w >= eb.w * 0.5 && nsEb.h >= eb.h * 0.4;
    if (rawW10 > eb.w * 1.15 || rawH10 > eb.h * 1.15 || (nsSized10 && (rawW10 > nsEb.w * 1.45 || rawH10 > nsEb.h * 1.45))) {
      const winHW10 = Math.max(eb.w * 0.42, nsEb.w * 0.78), winHH10 = Math.max(eb.h * 0.42, nsEb.h * 0.78);
      const winKeep10 = [];
      for (let wki10 = 0; wki10 < compPixArr.length; wki10++) {
        const wxx10 = rx0 + (compPixArr[wki10] % rw), wyy10 = ry0 + Math.floor(compPixArr[wki10] / rw);
        if (Math.abs(wxx10 - ecx) <= winHW10 + stepE && Math.abs(wyy10 - ecy) <= winHH10 + stepE) winKeep10.push(compPixArr[wki10]);
      }
      if (winKeep10.length >= 24 && winKeep10.length < compPixArr.length) pruneTo(winKeep10);
    }
  }
  if (compPixArr.length >= 12) {
    const cxs = [], cys = [];
    for (let cpi = 0; cpi < compPixArr.length; cpi++) { cxs.push(rx0 + (compPixArr[cpi] % rw)); cys.push(ry0 + Math.floor(compPixArr[cpi] / rw)); }
    cxs.sort((a2, b2) => a2 - b2); cys.sort((a2, b2) => a2 - b2);
    const cLo = Math.floor(cxs.length * 0.03), cHi = Math.max(cLo, Math.ceil(cxs.length * 0.97) - 1);
    tMinX = cxs[cLo]; tMaxX = cxs[cHi]; tMinY = cys[cLo]; tMaxY = cys[cHi];
  }
  let rowSpanMapE2 = null;
  if (isFinite(tMinX) && isFinite(tMaxX)) {
    rowSpanMapE2 = {};
    const clipExpXE2 = stepE * 1.5 + Math.max(1, eb.w * 0.04);
    const clipSpanE2 = [eb.x - clipExpXE2, eb.x + eb.w + clipExpXE2];
    for (let rcy0E2 = ry0; rcy0E2 < ry0 + rh; rcy0E2++) rowSpanMapE2[rcy0E2] = clipSpanE2;
  }
  const rowClipAtE2 = (yyE2) => {
    if (!rowSpanMapE2) return null;
    const directE2 = rowSpanMapE2[yyE2];
    if (directE2) return directE2;
    let bestKyE2 = null, bestKdE2 = 1e9;
    for (const kkE2 in rowSpanMapE2) { const kdE2 = Math.abs(+kkE2 - yyE2); if (kdE2 < bestKdE2) { bestKdE2 = kdE2; bestKyE2 = +kkE2; } }
    if (bestKyE2 === null) return null;
    const spN2 = rowSpanMapE2[bestKyE2];
    const ctrN2 = (spN2[0] + spN2[1]) / 2;
    const fN2 = clamp(1 - (bestKdE2 / Math.max(1, stepE)) * 0.10, 0.5, 1);
    const hwN2 = (spN2[1] - spN2[0]) / 2 * fN2;
    return [ctrN2 - hwN2, ctrN2 + hwN2];
  };
  const hasT = isFinite(tMinX);
  const compCx = hasT ? (tMinX + tMaxX) / 2 : (isFinite(compMinX) ? (compMinX + compMaxX) / 2 : ecx);
  const compCy = hasT ? (tMinY + tMaxY) / 2 : (isFinite(compMinY) ? (compMinY + compMaxY) / 2 : ecy);
  const compW = hasT ? Math.max(1, tMaxX - tMinX + 1) : (isFinite(compMinX) ? Math.max(1, compMaxX - compMinX + 1) : eb.w);
  const compH = hasT ? Math.max(1, tMaxY - tMinY + 1) : (isFinite(compMinY) ? Math.max(1, compMaxY - compMinY + 1) : eb.h);
  const floodRx = Math.min(compW * 0.58 + stepE * 1.2, eb.w * 0.62 + stepE * 2);
  const floodRy = Math.min(compH * 0.60 + stepE * 1.2, eb.h * 0.66 + stepE * 2);
  if (hasT && (eb.w < compW * 1.05 || eb.h < compH * 1.25 || eb.w > compW * 1.45 || eb.h > compH * 1.55)) {
    let ringHalfW = compW * 1.05, ringHalfH = compH * 1.15;
    if (compW < 24) { ringHalfW = Math.max(ringHalfW, canvas.width * 0.035); ringHalfH = Math.max(ringHalfH, canvas.height * 0.06); }
    const lidBase2 = parseColorToRgb(sampleMidColor(src.canvas, { x: compCx - ringHalfW, y: compCy - ringHalfH, w: ringHalfW * 2, h: ringHalfH * 2 }, true));
    if (lidBase2) lidBase = lidBase2;
    let belowH2 = compH * 0.6;
    if (compH < 10) belowH2 = Math.max(belowH2, canvas.height * 0.04);
    const belowBase2 = parseColorToRgb(sampleMidColor(src.canvas, { x: compCx - compW * 0.5, y: tMaxY + compH * 0.35, w: compW, h: Math.max(1, belowH2) }, true));
    if (belowBase2) belowBase = belowBase2;
    aboveBase = { r: Math.round(lidBase.r * 0.35 + belowBase.r * 0.65), g: Math.round(lidBase.g * 0.35 + belowBase.g * 0.65), b: Math.round(lidBase.b * 0.35 + belowBase.b * 0.65) };
  }
  const iRx = compW * 0.50 + stepE * 0.5, iRy = compH * 0.50 + stepE * 0.5;
  const yMaxAbs = halfMode ? (hasT ? ((preWMinY !== null && widenedAdded) ? preWMinY + Math.max(1, preWMaxY - preWMinY + 1) * 0.62 : tMinY + compH * 0.62) : eb.y + eb.h * 0.6) : null;
  const inSuper = (ax3, ay3, cx3, cy3, rx3, ry3, p3) => Math.pow(Math.abs((ax3 - cx3) / rx3), p3 || 2.5) + Math.pow(Math.abs((ay3 - cy3) / ry3), p3 || 2.5) <= 1;
  let compRowSpan = null;
  if (compPixArr.length >= 12) {
    compRowSpan = {};
    for (let cspI = 0; cspI < compPixArr.length; cspI++) {
      const cspR = ry0 + Math.floor(compPixArr[cspI] / rw), cspC = rx0 + (compPixArr[cspI] % rw);
      const cspS = compRowSpan[cspR];
      if (!cspS) compRowSpan[cspR] = [cspC, cspC];
      else { if (cspC < cspS[0]) cspS[0] = cspC; if (cspC > cspS[1]) cspS[1] = cspC; }
    }
  }
  const inside = new Uint8Array(rw * rh);
  const stack = [];
  for (let si2 = 0; si2 < seed.length; si2++) if (seed[si2]) { inside[si2] = 1; stack.push(si2); }
  const nbDx = [1, -1, 0, 0], nbDy = [0, 0, 1, -1];
  while (stack.length) {
    const cur = stack.pop(), cxp = cur % rw, cyp = Math.floor(cur / rw);
    for (let nbi = 0; nbi < 4; nbi++) {
      const nx = cxp + nbDx[nbi], ny = cyp + nbDy[nbi];
      if (nx < 0 || nx >= rw || ny < 0 || ny >= rh) continue;
      const ni = ny * rw + nx;
      if (inside[ni]) continue;
      if (!inSuper(rx0 + nx, ry0 + ny, compCx, compCy, floodRx, floodRy)) continue;
      const nidx = ni * 4;
      if (dd[nidx + 3] < 10) continue;
      const nLum = 0.299 * dd[nidx] + 0.587 * dd[nidx + 1] + 0.114 * dd[nidx + 2];
      if (nLum < 128 && !seed[ni]) continue;
      const nax = rx0 + nx, nay = ry0 + ny;
      const zMinX = hasT ? tMinX : compMinX, zMaxX = hasT ? tMaxX : compMaxX, zMinY = hasT ? tMinY : compMinY, zMaxY = hasT ? tMaxY : compMaxY;
      const inCompZone = nax >= zMinX - stepE * 2 && nax <= zMaxX + stepE * 2 && nay >= zMinY - stepE * 2 && nay <= zMaxY + stepE * 2;
      if (!inCompZone && !seed[ni] && isSkinLikeWide(dd[nidx], dd[nidx + 1], dd[nidx + 2], skinRefRing)) continue;
      if (compRowSpan && !seed[ni]) {
        let okSpan114 = false;
        for (let dsp114 = -2; dsp114 <= 2 && !okSpan114; dsp114++) {
          const spRow114 = compRowSpan[nay + dsp114];
          if (spRow114 && nax >= spRow114[0] - stepE * 2 && nax <= spRow114[1] + stepE * 2) okSpan114 = true;
        }
        if (!okSpan114) continue;
      }
      inside[ni] = 1; stack.push(ni);
    }
  }
  const rd = Math.max(1, Math.round(stepE * 1.0));
  const capTop = (hasT && (eb.h > compH * 1.35 || eb.w > compW * 1.45)) ? (tMinY - Math.min(compH * 0.45, Math.max(stepE * 0.6, compH * 0.08))) : eb.y - Math.min(eb.h * 0.85, Math.max(stepE * 2.5, eb.h * 0.30));
  let capBot = eb.y + eb.h * 0.45;
  if (yMaxAbs !== null) capBot = Math.min(capBot, yMaxAbs);
  const capX0 = (isFinite(compMinX) ? compMinX : eb.x) - stepE * 2.0;
  const capX1 = (isFinite(compMaxX) ? compMaxX : eb.x + eb.w) + stepE * 2.0;
  const capRx = Math.min(compW * 0.54, eb.w * 0.55) + stepE * 1.1;
  const capCx2 = (eb.w < compW * 1.3) ? ecx : compCx;
  const capRy = compH * 0.5 + Math.max(0, compCy - capTop) + stepE * 0.5;
  let nearCompDI = null;
  if (hasT && compPixArr.length >= 12) {
    nearCompDI = new Uint8Array(rw * rh);
    const rdDI = Math.max(1, Math.round(stepE * 2));
    for (let nciDI = 0; nciDI < compPixArr.length; nciDI++) {
      const ncxDI = compPixArr[nciDI] % rw, ncyDI = Math.floor(compPixArr[nciDI] / rw);
      for (let ndyDI = -rdDI; ndyDI <= rdDI; ndyDI++) for (let ndxDI = -rdDI; ndxDI <= rdDI; ndxDI++) {
        const nnxDI = ncxDI + ndxDI, nnyDI = ncyDI + ndyDI;
        if (nnxDI >= 0 && nnxDI < rw && nnyDI >= 0 && nnyDI < rh) nearCompDI[nnyDI * rw + nnxDI] = 1;
      }
    }
  }
  let darkInteriorDI = null;
  if (nearCompDI) {
    darkInteriorDI = new Uint8Array(rw * rh);
    const stackDI = [];
    const diMinX2 = hasT ? tMinX : compMinX, diMaxX2 = hasT ? tMaxX : compMaxX;
    const diMinY2 = hasT ? tMinY : compMinY, diMaxY2 = hasT ? tMaxY : compMaxY;
    const diOkDI = (xxDI, yyDI) => {
      const axDI = rx0 + xxDI, ayDI = ry0 + yyDI;
      const sideOkDI = isLeftEye ? (axDI >= diMinX2 - stepE * 2 && axDI <= diMaxX2 + compW * 1.15) : (axDI <= diMaxX2 + stepE * 2 && axDI >= diMinX2 - compW * 1.15);
      if (!sideOkDI || ayDI < diMinY2 - compH * 0.18 || ayDI > diMaxY2 + compH * 0.18) return false;
      const deiDI = (axDI - compCx) / (compW * 1.15 + stepE), dejDI = (ayDI - compCy) / (compH * 0.78 + stepE * 0.5);
      if (deiDI * deiDI + dejDI * dejDI > 1) return false;
      const iiDI = (yyDI * rw + xxDI) * 4;
      return dd[iiDI + 3] >= 10 && (0.299 * dd[iiDI] + 0.587 * dd[iiDI + 1] + 0.114 * dd[iiDI + 2]) < 85;
    };
    for (let syDI = 0; syDI < rh; syDI++) for (let sxDI = 0; sxDI < rw; sxDI++) {
      const sidxDI = syDI * rw + sxDI;
      if (nearCompDI[sidxDI] || !diOkDI(sxDI, syDI)) continue;
      let dnSeedDI = 0;
      for (let ddySDI = -2; ddySDI <= 2; ddySDI++) for (let ddxSDI = -2; ddxSDI <= 2; ddxSDI++) {
        const ddx2SDI = sxDI + ddxSDI, ddy2SDI = syDI + ddySDI;
        if (ddx2SDI < 0 || ddx2SDI >= rw || ddy2SDI < 0 || ddy2SDI >= rh) continue;
        const diSDI = (ddy2SDI * rw + ddx2SDI) * 4;
        if (dd[diSDI + 3] >= 10 && (0.299 * dd[diSDI] + 0.587 * dd[diSDI + 1] + 0.114 * dd[diSDI + 2]) < 85) dnSeedDI++;
      }
      if (dnSeedDI >= 16) { darkInteriorDI[sidxDI] = 1; stackDI.push(sidxDI); }
    }
    while (stackDI.length) {
      const curDI = stackDI.pop(), cxDI = curDI % rw, cyDI = Math.floor(curDI / rw);
      const nbDI = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let nbiDI = 0; nbiDI < 4; nbiDI++) {
        const nxDI = cxDI + nbDI[nbiDI][0], nyDI = cyDI + nbDI[nbiDI][1];
        if (nxDI < 0 || nxDI >= rw || nyDI < 0 || nyDI >= rh) continue;
        const niDI = nyDI * rw + nxDI;
        if (darkInteriorDI[niDI] || !diOkDI(nxDI, nyDI)) continue;
        darkInteriorDI[niDI] = 1; stackDI.push(niDI);
      }
    }
  }
  let outerGlint = null;
  if (!halfMode && hasT) {
    const dirG = isLeftEye ? -1 : 1;
    const edgeG = isLeftEye ? tMinX : tMaxX;
    const reachG = Math.min(compW * 0.52, compH * 0.85);
    const radG = Math.max(2, Math.min(compH * 0.33, compW * 0.25));
    const lumG = (gx, gy) => { const gi = (gy * rw + gx) * 4; return dd[gi + 3] >= 10 ? dd[gi] * 0.299 + dd[gi + 1] * 0.587 + dd[gi + 2] * 0.114 : -1; };
    outerGlint = new Uint8Array(rw * rh);
    const darkStepG = Math.max(2, Math.round(radG));
    for (let gy = darkStepG; gy < rh - darkStepG; gy++) for (let gx = darkStepG; gx < rw - darkStepG; gx++) {
      const gi = gy * rw + gx;
      const gDist = (rx0 + gx - edgeG) * dirG;
      if (gDist < 0 || gDist > reachG || ry0 + gy < tMinY + compH * 0.10 || ry0 + gy > tMaxY - compH * 0.18 || inside[gi]) continue;
      if (lumG(gx, gy) < 155 || Math.max(dd[gi * 4], dd[gi * 4 + 1], dd[gi * 4 + 2]) - Math.min(dd[gi * 4], dd[gi * 4 + 1], dd[gi * 4 + 2]) > 32) continue;
      let darkSidesG = 0;
      for (let sideG = 0; sideG < 4; sideG++) {
        for (let dG = 1; dG <= darkStepG; dG++) {
          const nearG = lumG(gx + nbDx[sideG] * dG, gy + nbDy[sideG] * dG);
          if (nearG >= 0 && nearG < 70) { darkSidesG++; break; }
        }
      }
      if (darkSidesG < 3) continue;
      for (let dyG = -darkStepG; dyG <= darkStepG; dyG++) for (let dxG = -darkStepG; dxG <= darkStepG; dxG++) {
        if (dxG * dxG + dyG * dyG > radG * radG || ry0 + gy + dyG < tMinY || ry0 + gy + dyG > tMaxY) continue;
        const paintLumG = lumG(gx + dxG, gy + dyG);
        if (paintLumG >= 0 && (paintLumG < 85 || paintLumG >= 135)) outerGlint[(gy + dyG) * rw + gx + dxG] = 1;
      }
    }
  }
  const rowClipCacheE2 = {};
  if (rowSpanMapE2) {
    const clipExpYE2 = stepE * 2 + Math.max(1, eb.h * 0.2);
    for (let rcyE2 = ry0; rcyE2 < ry0 + rh; rcyE2++) rowClipCacheE2[rcyE2] = (rcyE2 < eb.y - clipExpYE2 || rcyE2 > eb.y + eb.h + clipExpYE2) ? [1e9, -1e9] : rowClipAtE2(rcyE2);
  }
  for (y = 0; y < rh; y++) for (x = 0; x < rw; x++) {
    const ax2 = rx0 + x, ay2 = ry0 + y;
    if (yMaxAbs !== null && ay2 > yMaxAbs) continue;
    const rowClipE2 = rowClipCacheE2[ay2];
    if (rowClipE2 && (ax2 < rowClipE2[0] || ax2 > rowClipE2[1])) continue;
    const ei = (ax2 - compCx) / iRx, ej = (ay2 - compCy) / iRy;
    let inMask = (ei * ei + ej * ej <= 1) || inside[y * rw + x];
    if (!inMask) {
      for (let dy = -rd; dy <= rd && !inMask; dy++) for (let dx = -rd; dx <= rd; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > rd) continue;
        const sx2 = x + dx, sy2 = y + dy;
        if (sx2 >= 0 && sx2 < rw && sy2 >= 0 && sy2 < rh && seed[sy2 * rw + sx2]) { inMask = true; break; }
      }
    }
    const inCap = ay2 >= capTop && ay2 <= capBot && ax2 >= capX0 && ax2 <= capX1 && inSuper(ax2, ay2, capCx2, compCy, capRx, capRy, 2.0);
    const idx2 = (y * rw + x) * 4;
    const oLum = 0.299 * dd[idx2] + 0.587 * dd[idx2 + 1] + 0.114 * dd[idx2 + 2];
    let pzMinX = isFinite(compMinX) ? compMinX : (hasT ? tMinX : compMinX), pzMaxX = isFinite(compMaxX) ? compMaxX : (hasT ? tMaxX : compMaxX);
    let pzMinY = isFinite(compMinY) ? compMinY : (hasT ? tMinY : compMinY), pzMaxY = isFinite(compMaxY) ? compMaxY : (hasT ? tMaxY : compMaxY);
    if (pupilMerged && isFinite(pupMinX) && pupN >= 12) {
      if (isFinite(pzMinX)) { pzMinX = Math.min(pzMinX, pupMinX); pzMaxX = Math.max(pzMaxX, pupMaxX); pzMinY = Math.min(pzMinY, pupMinY); pzMaxY = Math.max(pzMaxY, pupMaxY); }
      else { pzMinX = pupMinX; pzMaxX = pupMaxX; pzMinY = pupMinY; pzMaxY = pupMaxY; }
    }
    const pzM2 = pupilMerged ? -stepE * 0.5 : stepE * 0.5;
    const inPupilDark = oLum < 78 && isFinite(pzMinX) && ax2 > pzMinX + pzM2 && ax2 < pzMaxX - pzM2 && ay2 > pzMinY + pzM2 && ay2 < pzMaxY - pzM2;
    const inDarkInterior = !!((darkInteriorDI && darkInteriorDI[y * rw + x]) || (outerGlint && outerGlint[y * rw + x]));
    let inPupilGlow = false;
    if (pupilMerged && isFinite(pupMinX) && pupN >= 12) {
      const latMin = isLeftEye ? pupMinX - stepE * 5 : pupMinX - stepE * 2;
      const latMax = isLeftEye ? pupMaxX + stepE * 2 : pupMaxX + stepE * 5;
      const topClampY = Math.min(pupMinY, capTop) - stepE * 2;
      if ((ax2 < latMin || ax2 > latMax || ay2 < topClampY || ay2 > pupMaxY + stepE * 2) && !inDarkInterior) continue;
      if (isLeftEye && ax2 > nsEb.x + nsEb.w + stepE * 2.5 && !inDarkInterior) continue;
      if (!isLeftEye && ax2 < nsEb.x - stepE * 2.5 && !inDarkInterior) continue;
      if (isFinite(compMaxY) && ay2 > compMaxY + stepE * 2 && !inDarkInterior) continue;
      const oSat2 = Math.max(dd[idx2], dd[idx2 + 1], dd[idx2 + 2]) - Math.min(dd[idx2], dd[idx2 + 1], dd[idx2 + 2]);
      inPupilGlow = (oLum > 145 && (oSat2 > 12 || oLum > 185) && !(dd[idx2 + 1] > dd[idx2] + 12 && dd[idx2 + 1] > dd[idx2 + 2]))
        || (oLum >= 95 && oLum <= 175 && dd[idx2 + 2] >= dd[idx2] - 5);
    }
    if (!inMask && !inCap && !inPupilDark && !inPupilGlow && !inDarkInterior) continue;
    const ixi = (ax2 - ecx) / (erxI * 0.85), iyi = (ay2 - ecy) / (eryI * 0.85);
    if (!inCap && oLum < 78 && (ixi * ixi + iyi * iyi) > 1 && !inPupilDark && !inDarkInterior) continue;
    const gt = clamp((ay2 - (ecy - eryI)) / (2 * eryI), 0, 1);
    const grC = aboveBase.r + (belowBase.r - aboveBase.r) * gt;
    const ggC = aboveBase.g + (belowBase.g - aboveBase.g) * gt;
    const gbC = aboveBase.b + (belowBase.b - aboveBase.b) * gt;
    const srcY = y + shiftY;
    let usedShift = false;
    if (srcY < sH) {
      const si = (srcY * rw + x) * 4;
      const sr = sd[si], sg = sd[si + 1], sb = sd[si + 2];
      if (sd[si + 3] >= 10 && !isGlow(sr, sg, sb)) {
        const gtS = clamp(((ry0 + srcY) - (ecy - eryI)) / (2 * eryI), 0, 1);
        const dR = clamp((sr - (aboveBase.r + (belowBase.r - aboveBase.r) * gtS)) * 0.55, -18, 18);
        const dG = clamp((sg - (aboveBase.g + (belowBase.g - aboveBase.g) * gtS)) * 0.55, -18, 18);
        const dB = clamp((sb - (aboveBase.b + (belowBase.b - aboveBase.b) * gtS)) * 0.55, -18, 18);
        dd[idx2] = Math.round(grC + dR); dd[idx2 + 1] = Math.round(ggC + dG); dd[idx2 + 2] = Math.round(gbC + dB);
        usedShift = true;
      }
    }
    if (!usedShift) { dd[idx2] = Math.round(grC); dd[idx2 + 1] = Math.round(ggC); dd[idx2 + 2] = Math.round(gbC); }
  }
  ctx.putImageData(id, rx0, ry0);
  return hasT ? { x: tMinX, y: tMinY, w: tMaxX - tMinX + 1, h: tMaxY - tMinY + 1, pruned: compPruned, lidRgb: { r: Math.round((aboveBase.r + belowBase.r) / 2), g: Math.round((aboveBase.g + belowBase.g) / 2), b: Math.round((aboveBase.b + belowBase.b) / 2) } } : null;
}