// Линза улыбки (клыкастое повёрнутое лицо, овал продлён за клык).
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox, putPixels137 } from "../core/canvas";
import { rgbStr } from "../core/color";
import { pasteFangPixels } from "./anchors";
import type { MouthCtx } from "./ctx";
export function paintSmileLens(C: MouthCtx) {
  const { ctx, src, face, W, H, an, Ux, innerLx, innerRx, info, amount, teethLineO,
    gapO, ocxO, orxO, ocyO, oryO, blkO, bendSmileO, outerExtO, tipExtO, farTipO, restoreBgSpill } = C;
  const dirL100 = bendSmileO === "left" ? -1 : 1;
  const tipSmile100 = (typeof tipExtO === "number") ? tipExtO : (dirL100 > 0 ? ocxO + orxO : ocxO - orxO);
  const tipFar100 = (typeof farTipO === "number") ? farTipO : (dirL100 > 0 ? ocxO - orxO : ocxO + orxO);
  const L100 = Math.min(tipFar100, tipSmile100), R100 = Math.max(tipFar100, tipSmile100);
  const cC100 = (innerLx + innerRx) / 2;
  const baseY100 = (teethLineO !== null ? teethLineO : ocyO);
  const lift100 = Ux * 0.38;
  let anchSmile100 = dirL100 > 0 ? innerRx : innerLx;
  if (teethLineO === null) anchSmile100 = cC100;
  const tipSmileX100 = dirL100 > 0 ? R100 : L100;
  const sst100 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const centerY100 = (x) => {
    const d100 = (x - anchSmile100) * dirL100;
    if (d100 <= 0) return baseY100;
    const span100 = Math.max(4, Math.abs(tipSmileX100 - anchSmile100));
    let t100 = d100 / span100;
    if (teethLineO === null) t100 = Math.pow(Math.min(1, t100), 1.6);
    return baseY100 - lift100 * sst100(t100);
  };
  const prof100 = (x) => {
    const hw100 = x < cC100 ? Math.max(4, cC100 - L100) : Math.max(4, R100 - cC100);
    const u100 = Math.abs((x - cC100) / hw100);
    if (u100 >= 1) return 0;
    return Math.pow(Math.max(0, 1 - Math.pow(u100, 2.4)), 1 / 2.4);
  };
  const wedge100 = (x) => {
    const d100 = (x - anchSmile100) * dirL100;
    if (d100 <= 0) return 1;
    const span100 = Math.max(4, Math.abs(tipSmileX100 - anchSmile100));
    return 1 - 0.15 * sst100(d100 / span100);
  };
  const needTop100 = {}, needBot100 = {};
  if (teethLineO !== null) {
    const sd100 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
    const yTopBand100 = clamp(Math.round(baseY100 - Ux * 0.45), 0, H - 1), yBotBand100 = clamp(Math.round(baseY100 + Ux * 0.60), 0, H - 1);
    const topArr100 = {}, botArr100 = {}, validCols100 = [];
    const lumAt100 = (xx100, yy100) => { const ii100 = (yy100 * W + xx100) * 4; return sd100[ii100 + 3] >= 10 ? 0.299 * sd100[ii100] + 0.587 * sd100[ii100 + 1] + 0.114 * sd100[ii100 + 2] : 0; };
    for (let tx100 = Math.ceil(innerLx); tx100 <= Math.floor(innerRx); tx100++) {
      let tTop100 = -1, gap100 = 0;
      for (let ty100 = Math.floor(baseY100) - 1; ty100 >= yTopBand100; ty100--) {
        if (lumAt100(tx100, ty100) > 175) { tTop100 = ty100; gap100 = 0; } else if (tTop100 >= 0 && ++gap100 > 3) break;
      }
      let tBot100 = -1; gap100 = 0;
      for (let ty100b = Math.ceil(baseY100) + 1; ty100b <= yBotBand100; ty100b++) {
        if (lumAt100(tx100, ty100b) > 175) { tBot100 = ty100b; gap100 = 0; } else if (tBot100 >= 0 && ++gap100 > 3) break;
      }
      const valid100 = tTop100 >= 0 && tBot100 >= 0 && (Math.floor(baseY100) - tTop100) <= Ux * 0.30 && (tBot100 - Math.ceil(baseY100)) <= Ux * 0.30;
      if (valid100) { topArr100[tx100] = tTop100; botArr100[tx100] = tBot100; validCols100.push(tx100); }
    }
    const med100 = (arr100, x100) => {
      const vals100 = [];
      for (let mx100 = x100 - 3; mx100 <= x100 + 3; mx100++) if (arr100[mx100] !== undefined) vals100.push(arr100[mx100]);
      if (!vals100.length) return -1;
      vals100.sort((a, b) => a - b);
      return vals100[Math.floor(vals100.length / 2)];
    };
    for (let nx100 = Math.ceil(innerLx); nx100 <= Math.floor(innerRx); nx100++) {
      let mt100 = med100(topArr100, nx100), mb100 = med100(botArr100, nx100);
      if ((mt100 < 0 || mb100 < 0) && validCols100.length) {
        let near100 = validCols100[0], nearD100 = Math.abs(validCols100[0] - nx100);
        for (let vi100 = 1; vi100 < validCols100.length; vi100++) { const vd100 = Math.abs(validCols100[vi100] - nx100); if (vd100 < nearD100) { nearD100 = vd100; near100 = validCols100[vi100]; } }
        if (mt100 < 0) mt100 = topArr100[near100];
        if (mb100 < 0) mb100 = botArr100[near100];
      }
      if (mt100 >= 0) needTop100[nx100] = baseY100 - mt100;
      if (mb100 >= 0) needBot100[nx100] = mb100 - baseY100;
    }
  }
  const hs100 = 0.55 + 0.45 * clamp(amount, 0, 1);
  const halfAt100 = (x, isTop100) => {
    let h100 = oryO * hs100 * prof100(x) * wedge100(x);
    if (isTop100 && teethLineO === null) h100 *= 0.40;
    if (x >= innerLx && x <= innerRx) {
      const nd100 = isTop100 ? needTop100[Math.round(x)] : needBot100[Math.round(x)];
      if (typeof nd100 === "number" && (nd100 + 2.5) * hs100 > h100) h100 = Math.min((nd100 + 2.5) * hs100, h100);
    } else if (!isTop100 && (x - anchSmile100) * dirL100 > 0) h100 += 2.5;
    return clamp(h100, 0, gapO * 0.32);
  };
  const axisX100 = Math.round(cC100), axisY100 = Math.round(baseY100);
  const gridL100 = axisX100 - blkO / 2, gridT100 = axisY100 - blkO / 2;
  const bx0_100 = gridL100 + Math.floor((L100 - 1 - gridL100) / blkO) * blkO;
  const bx1_100 = gridL100 + Math.floor((R100 + 1 - gridL100) / blkO) * blkO;
  const colT100 = {}, colB100 = {};
  const fillBlock = (bx, by, yTop, yBot) => {
    const yc = by + blkO / 2;
    const tp = clamp((yc - yTop) / Math.max(1, yBot - yTop), 0, 1);
    const cr = info.top.r + (info.bottom.r - info.top.r) * tp, cg = info.top.g + (info.bottom.g - info.top.g) * tp, cb = info.top.b + (info.bottom.b - info.top.b) * tp;
    const gry = clamp((0.299 * cr + 0.587 * cg + 0.114 * cb) * 0.5, 6, 26);
    ctx.fillStyle = rgbStr({ r: gry, g: gry, b: gry });
    const fx = clamp(bx, 0, W - 1), fy = clamp(by, 0, H - 1);
    const fw = clamp(bx + blkO - fx, 0, W - fx), fh = clamp(by + blkO - fy, 0, H - fy);
    if (fw > 0 && fh > 0) ctx.fillRect(fx, fy, fw, fh);
  };
  for (let bx100 = bx0_100; bx100 <= bx1_100; bx100 += blkO) {
    const xc100 = bx100 + blkO / 2;
    if (xc100 < L100 - blkO || xc100 > R100 + blkO) continue;
    const cy100 = centerY100(xc100);
    const hT100 = halfAt100(xc100, true), hB100 = halfAt100(xc100, false);
    if (hT100 + hB100 <= 0.5) continue;
    const yTop100 = cy100 - hT100, yBot100 = cy100 + hB100;
    const by0_100 = gridT100 + Math.floor((yTop100 - gridT100) / blkO) * blkO;
    for (let by100 = by0_100; by100 <= yBot100; by100 += blkO) {
      const yc100 = by100 + blkO / 2;
      if (yc100 < yTop100 || yc100 > yBot100) continue;
      if (colT100[bx100] === undefined) colT100[bx100] = by100;
      colB100[bx100] = by100 + blkO;
      fillBlock(bx100, by100, yTop100, yBot100);
    }
  }
  const eraseBlock100 = (bxE100, byE100) => {
    const fxE100 = clamp(Math.round(bxE100), 0, W - 1), fyE100 = clamp(Math.round(byE100), 0, H - 1);
    const fwE100 = clamp(Math.round(bxE100 + blkO) - fxE100, 0, W - fxE100), fhE100 = clamp(Math.round(byE100 + blkO) - fyE100, 0, H - fyE100);
    if (fwE100 > 0 && fhE100 > 0) ctx.drawImage(src.canvas, fxE100, fyE100, fwE100, fhE100, fxE100, fyE100, fwE100, fhE100);
  };
  if (blkO > 1) {
    for (let bxD100 = bx0_100 + blkO; bxD100 <= bx1_100 - blkO; bxD100 += blkO) {
      const tD100 = colT100[bxD100], tL100 = colT100[bxD100 - blkO], tR100 = colT100[bxD100 + blkO];
      if (tD100 !== undefined && tL100 !== undefined && tR100 !== undefined && tD100 < tL100 && tD100 < tR100) eraseBlock100(bxD100, tD100);
      const bDd100 = colB100[bxD100], bL100 = colB100[bxD100 - blkO], bR100 = colB100[bxD100 + blkO];
      if (bDd100 !== undefined && bL100 !== undefined && bR100 !== undefined && bDd100 > bL100 && bDd100 > bR100) eraseBlock100(bxD100, bDd100 - blkO);
    }
  }
  pasteFangPixels(C.canvas, src, face, 0, 0);
  for (let bxW103 = bx0_100; bxW103 <= bx1_100; bxW103 += blkO) {
    if (dirL100 > 0 ? bxW103 < outerExtO : bxW103 + blkO > outerExtO) continue;
    const xcW103 = bxW103 + blkO / 2;
    const cyW103 = centerY100(xcW103);
    const hTW103 = halfAt100(xcW103, true), hBW103 = halfAt100(xcW103, false);
    if (hTW103 + hBW103 <= 0.5) continue;
    const yTopW103 = cyW103 - hTW103, yBotW103 = cyW103 + hBW103;
    const by0W103 = gridT100 + Math.floor((yTopW103 - gridT100) / blkO) * blkO;
    for (let byW103 = by0W103; byW103 <= yBotW103; byW103 += blkO) {
      const ycW103 = byW103 + blkO / 2;
      if (ycW103 < yTopW103 || ycW103 > yBotW103) continue;
      fillBlock(bxW103, byW103, yTopW103, yBotW103);
    }
  }
  if (blkO > 1) {
    try {
      const sd139 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const cd139 = ctx.getImageData(0, 0, W, H);
      const cdd139 = cd139.data; let changed139 = false;
      for (let bx139 = bx0_100; bx139 <= bx1_100; bx139 += blkO) {
        const tT139 = colT100[bx139];
        if (tT139 === undefined) continue;
        const yT139 = Math.round(tT139);
        for (let yy139 = yT139 - 1; yy139 < yT139 + blkO * 2 && yy139 < H; yy139++) {
          if (yy139 < 0) continue;
          for (let xx139 = Math.max(0, Math.round(bx139)); xx139 < bx139 + blkO && xx139 < W; xx139++) {
            const ii139 = (yy139 * W + xx139) * 4;
            if (sd139[ii139 + 3] < 10) continue;
            const sr139 = sd139[ii139], sg139 = sd139[ii139 + 1], sb139 = sd139[ii139 + 2];
            const sLum139 = 0.299 * sr139 + 0.587 * sg139 + 0.114 * sb139;
            if (sLum139 <= 90 || sg139 <= sr139 + 6 || sg139 <= sb139 + 10) continue;
            const cLum139 = 0.299 * cdd139[ii139] + 0.587 * cdd139[ii139 + 1] + 0.114 * cdd139[ii139 + 2];
            if (cLum139 >= sLum139 - 40) continue;
            cdd139[ii139] = sr139; cdd139[ii139 + 1] = sg139; cdd139[ii139 + 2] = sb139; cdd139[ii139 + 3] = 255; changed139 = true;
          }
        }
      }
      if (changed139) ctx.putImageData(cd139, 0, 0);
    } catch (e) { /* optional */ }
  }
  [face.leftFang, face.rightFang].forEach((fb1000_104) => {
    if (!fb1000_104) return;
    const fb104 = mapBox(fb1000_104, src);
    const fx104 = clamp(Math.round(fb104.x), 0, W - 1), fy104 = clamp(Math.round(fb104.y), 0, H - 1);
    const fw104 = clamp(Math.round(fb104.x + fb104.w) - fx104, 0, W - fx104), fh104 = clamp(Math.round(fb104.y + fb104.h) - fy104, 0, H - fy104);
    if (fw104 <= 0 || fh104 <= 0) return;
    const sd104 = src.canvas.getContext("2d").getImageData(fx104, fy104, fw104, fh104).data;
    const cd104 = ctx.getImageData(fx104, fy104, fw104, fh104);
    const cdd104 = cd104.data; let changed104 = false;
    for (let yy104 = 0; yy104 < fh104; yy104++) for (let xx104 = 0; xx104 < fw104; xx104++) {
      const ii104 = (yy104 * fw104 + xx104) * 4;
      if (sd104[ii104 + 3] < 10) continue;
      const sr104 = sd104[ii104], sg104 = sd104[ii104 + 1], sb104 = sd104[ii104 + 2];
      const sLum104 = 0.299 * sr104 + 0.587 * sg104 + 0.114 * sb104;
      if (sLum104 <= 105) continue;
      const sSat104 = Math.max(sr104, sg104, sb104) - Math.min(sr104, sg104, sb104);
      if (sSat104 >= 92 || (sr104 + sb104) / 2 < sg104 - 34) continue;
      if (sg104 > sr104 + 6) continue;
      const cLum104 = 0.299 * cdd104[ii104] + 0.587 * cdd104[ii104 + 1] + 0.114 * cdd104[ii104 + 2];
      if (cLum104 >= 45) continue;
      cdd104[ii104] = sr104; cdd104[ii104 + 1] = sg104; cdd104[ii104 + 2] = sb104; cdd104[ii104 + 3] = 255; changed104 = true;
    }
    if (changed104) ctx.putImageData(cd104, fx104, fy104);
  });
  try {
    if (teethLineO === null) {
      const cd116 = ctx.getImageData(0, 0, W, H);
      const cdd116 = cd116.data; let changed116 = false;
      for (let bx116 = bx0_100; bx116 <= bx1_100; bx116 += blkO) {
        const tT116 = colT100[bx116], tB116 = colB100[bx116];
        if (tT116 === undefined || tB116 === undefined) continue;
        for (let yy116 = Math.round(tT116); yy116 < Math.round(tB116); yy116++) {
          const tp116 = clamp((yy116 + 0.5 - tT116) / Math.max(1, tB116 - tT116), 0, 1);
          const lumG116 = 0.299 * (info.top.r + (info.bottom.r - info.top.r) * tp116) + 0.587 * (info.top.g + (info.bottom.g - info.top.g) * tp116) + 0.114 * (info.top.b + (info.bottom.b - info.top.b) * tp116);
          const gry116 = clamp(lumG116 * 0.5, 6, 26);
          for (let xx116 = Math.max(0, Math.round(bx116)); xx116 < bx116 + blkO && xx116 < W; xx116++) {
            const ii116 = (yy116 * W + xx116) * 4;
            const cr116 = cdd116[ii116], cg116 = cdd116[ii116 + 1], cb116 = cdd116[ii116 + 2];
            const cLum116 = 0.299 * cr116 + 0.587 * cg116 + 0.114 * cb116;
            const cSat116 = Math.max(cr116, cg116, cb116) - Math.min(cr116, cg116, cb116);
            const isCream116 = cLum116 > 165 && cSat116 < 80 && cr116 >= cg116 - 6;
            if (!isCream116 && cg116 > cr116 + 6 && cg116 > cb116 + 10 && cLum116 > 95) {
              cdd116[ii116] = gry116; cdd116[ii116 + 1] = gry116; cdd116[ii116 + 2] = gry116; cdd116[ii116 + 3] = 255; changed116 = true;
            }
          }
        }
      }
      if (changed116) ctx.putImageData(cd116, 0, 0);
    }
  } catch (e) { /* optional */ }
  restoreBgSpill();
}