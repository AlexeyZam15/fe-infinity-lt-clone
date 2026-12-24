// ============================================================================
// Офлайн-детектор лица (порт src/offline-face.js, Раунды 170–182 + штамп 216).
// Боксы 0..1000. Алгоритм и пороги сохранены; общие примитивы — в ./px.
// 🆕 R182: правило (а2) для лысых/маловолосых в 3/4 вправо.
// 🆕 R216: MIRROR_RULES_V — штамп версии правил facing (любое изменение правил
//          ниже = поднять версию; analyze.ts пробрасывает её в detectMirror).
// ============================================================================
// @ts-nocheck
import { medianOf, medianColor, toHex, buildIntegral, makeLocalMean, components as componentsOf } from "./px";

export const MIRROR_RULES_V = 3;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function noFaceFace() {
  return {
    description: "Лицо на картинке не найдено офлайн-детектором.",
    hasFace: false, leftEye: null, rightEye: null, mouth: null, mouthSmiling: false,
    leftFang: null, rightFang: null,
    palette: { skin: null, lash: null, mouthDark: null, lip: null, tooth: null },
    animations: [], confidence: 0, eyeScore: 0, mouthScore: 0, facing: "none", facingConfidence: 0.3,
    mirrorRulesV: MIRROR_RULES_V,
  };
}

export function detectFromRGBA(data, W, H) {
  const N = W * H;
  const lum = new Float32Array(N), sat = new Uint8Array(N), red = new Float32Array(N);
  const conD = new Float32Array(N), conB = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    let r = data[j], g = data[j + 1], b = data[j + 2];
    if (data[j + 3] < 8) { r = 255; g = 255; b = 255; }
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    sat[i] = mx - mn; red[i] = r - 0.5 * (g + b);
  }
  const { integ, IW } = buildIntegral(lum, W, H);
  const localMean = makeLocalMean(integ, IW, W, H, Math.max(3, Math.round(H * 0.035)));
  const components = (mask, type, minArea, maxArea) => componentsOf(mask, type, minArea, maxArea, W, H, conD, conB);

  function cornerMedian(cx, cy) {
    const rs = [], gs = [], bs = [], sz = 14;
    for (let yy = cy; yy < Math.min(H, cy + sz); yy++) for (let xx = cx; xx < Math.min(W, cx + sz); xx++) { const jj = (yy * W + xx) * 4; rs.push(data[jj]); gs.push(data[jj + 1]); bs.push(data[jj + 2]); }
    return [medianOf(rs), medianOf(gs), medianOf(bs)];
  }
  const bgCols = [cornerMedian(0, 0), cornerMedian(Math.max(0, W - 14), 0)];
  function isBgAt(x, y) {
    const jj = (y * W + x) * 4;
    for (let k = 0; k < bgCols.length; k++) { const c = bgCols[k]; if (Math.abs(data[jj] - c[0]) + Math.abs(data[jj + 1] - c[1]) + Math.abs(data[jj + 2] - c[2]) < 44) return true; }
    return false;
  }
  function nearBg(x, y) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; if (isBgAt(xx, yy)) return true; }
    return false;
  }

  function diskMedian(cx, cy, rr) {
    const px = [];
    for (let yy = Math.max(0, cy - rr); yy <= Math.min(H - 1, cy + rr); yy += 2)
      for (let xx = Math.max(0, cx - rr); xx <= Math.min(W - 1, cx + rr); xx += 2) {
        if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) > rr * rr) continue;
        const jj = (yy * W + xx) * 4; px.push([data[jj], data[jj + 1], data[jj + 2]]);
      }
    return { med: medianColor(px), px };
  }
  function skinLike(c) {
    if (!c) return false;
    const r = c[0], g = c[1], b = c[2], l = 0.299 * r + 0.587 * g + 0.114 * b;
    if (l < 55 || l > 242) return false;
    return (g > r + 4 && g > b + 10) || (r > g + 2 && g > b && (r - b) > 28);
  }
  const colorDist = (a, bb) => Math.abs(a[0] - bb[0]) + Math.abs(a[1] - bb[1]) + Math.abs(a[2] - bb[2]);
  const chromaOf = (c) => [c[0] - c[1], c[1] - c[2]];

  const diskR = Math.max(5, Math.round(Math.min(W, H) * 0.035));
  const diskPts = [[0.50, 0.44], [0.44, 0.48], [0.56, 0.48], [0.50, 0.54], [0.40, 0.42], [0.60, 0.42], [0.47, 0.38], [0.53, 0.38]];
  let skinSeed = null, bestSupport = -1;
  for (let dp = 0; dp < diskPts.length; dp++) {
    const dm = diskMedian(Math.round(diskPts[dp][0] * W), Math.round(diskPts[dp][1] * H), diskR);
    if (!dm.med || !skinLike(dm.med)) continue;
    let bad = 0; const medCh = chromaOf(dm.med);
    for (let k2 = 0; k2 < bgCols.length; k2++) {
      const bgCh = chromaOf(bgCols[k2]);
      if (Math.abs(medCh[0] - bgCh[0]) + Math.abs(medCh[1] - bgCh[1]) < 14) bad = 1;
      if (colorDist(dm.med, bgCols[k2]) < 26) bad = 1;
    }
    if (bad) continue;
    let near = 0;
    for (let pi = 0; pi < dm.px.length; pi++) if (colorDist(dm.px[pi], dm.med) < 60) near++;
    if (dm.px.length && near / dm.px.length < 0.30) continue;
    let sup = 0;
    const sx0 = Math.round(W * 0.18), sx1 = Math.round(W * 0.82), sy0 = Math.round(H * 0.12), sy1 = Math.round(H * 0.72);
    for (let yy2 = sy0; yy2 < sy1; yy2 += 3) for (let xx2 = sx0; xx2 < sx1; xx2 += 3) {
      const jj2 = (yy2 * W + xx2) * 4;
      if (Math.abs((data[jj2] - data[jj2 + 1]) - medCh[0]) + Math.abs((data[jj2 + 1] - data[jj2 + 2]) - medCh[1]) < 30) sup++;
    }
    const wsup = sup * (0.35 + 0.65 * (dm.px.length ? near / dm.px.length : 0));
    if (wsup > bestSupport) { bestSupport = wsup; skinSeed = dm.med; }
  }
  if (!skinSeed) return noFaceFace();

  const skinCol = skinSeed;
  let skinChroma = chromaOf(skinSeed);
  const skinLum = 0.299 * skinCol[0] + 0.587 * skinCol[1] + 0.114 * skinCol[2];
  for (let chIt = 0; chIt < 2; chIt++) {
    const chA = [], chB = [];
    for (let cyy = Math.round(H * 0.12); cyy < Math.round(H * 0.72); cyy += 3)
      for (let cxx = Math.round(W * 0.18); cxx < Math.round(W * 0.82); cxx += 3) {
        if (nearBg(cxx, cyy)) continue;
        const cjj = (cyy * W + cxx) * 4;
        const c1 = data[cjj] - data[cjj + 1], c2 = data[cjj + 1] - data[cjj + 2];
        if (Math.abs(c1 - skinChroma[0]) + Math.abs(c2 - skinChroma[1]) < 36) { chA.push(c1); chB.push(c2); }
      }
    if (chA.length < 50) break;
    skinChroma = [medianOf(chA), medianOf(chB)];
  }
  function isSkinChromaAt(x, y) {
    const ii = (y * W + x) * 4;
    if (data[ii + 3] < 8) return false;
    const rr = data[ii], gg = data[ii + 1], bb = data[ii + 2];
    return Math.abs((rr - gg) - skinChroma[0]) + Math.abs((gg - bb) - skinChroma[1]) < 34;
  }
  const isSkinAt = (x, y) => isSkinChromaAt(x, y) && Math.abs(lum[y * W + x] - skinLum) < 65;

  const nonBg = new Uint8Array(N);
  for (let ni = 0; ni < N; ni++) { const nxp = ni % W, nyp = (ni - nxp) / W; if (!isBgAt(nxp, nyp)) nonBg[ni] = 1; }
  const silComps = components(nonBg, "dark", Math.max(100, N * 0.01), N);
  if (!silComps.length) return noFaceFace();
  silComps.sort((a3, b3) => b3.area - a3.area);
  const sil = silComps[0];
  const rowMinA = new Int32Array(sil.h), rowMaxA = new Int32Array(sil.h);
  for (let rmi = 0; rmi < sil.h; rmi++) { rowMinA[rmi] = W; rowMaxA[rmi] = -1; }
  for (let spi = 0; spi < sil.pix.length; spi++) {
    const spp = sil.pix[spi], spx = spp % W, spy = (spp - spx) / W - sil.y;
    if (spx < rowMinA[spy]) rowMinA[spy] = spx;
    if (spx > rowMaxA[spy]) rowMaxA[spy] = spx;
  }
  const headTop = sil.y;
  let headMaxW = 0;
  const hmY0 = Math.max(0, Math.round(headTop + 0.04 * H - sil.y)), hmY1 = Math.min(sil.h - 1, Math.round(headTop + 0.45 * H - sil.y));
  for (let hmy = hmY0; hmy <= hmY1; hmy++) { const hmw = rowMaxA[hmy] - rowMinA[hmy] + 1; if (hmw > headMaxW) headMaxW = hmw; }
  let headBottom = Math.min(sil.y + sil.h - 1, Math.round(headTop + 0.78 * H));
  for (let hry = hmY0; hry < sil.h; hry++) {
    if (sil.y + hry < headTop + 0.30 * H) continue;
    if (rowMaxA[hry] - rowMinA[hry] + 1 > 1.4 * headMaxW) { headBottom = sil.y + hry; break; }
  }
  const headH = Math.max(24, headBottom - headTop + 1);
  let headMinX = W, headMaxX = 0;
  const hxY0 = Math.max(0, Math.round(headTop + 0.10 * headH - sil.y)), hxY1 = Math.min(sil.h - 1, Math.round(headTop + headH - sil.y));
  for (let hxy = hxY0; hxy <= hxY1; hxy++) {
    if (rowMaxA[hxy] - rowMinA[hxy] + 1 > 1.15 * headMaxW) continue;
    if (rowMinA[hxy] < headMinX) headMinX = rowMinA[hxy];
    if (rowMaxA[hxy] > headMaxX) headMaxX = rowMaxA[hxy];
  }
  const fX0 = headMinX, fY0 = headTop, fX1 = headMaxX;
  const faceW = Math.max(1, headMaxX - headMinX + 1), faceH = headH;
  if (faceW < 0.16 * W || faceH < 0.22 * H) return noFaceFace();

  const darkMask = new Uint8Array(N), coreMask = new Uint8Array(N), brightMask = new Uint8Array(N), pupilMask = new Uint8Array(N);
  for (let yy4 = 0; yy4 < H; yy4++) for (let xx4 = 0; xx4 < W; xx4++) {
    const id4 = yy4 * W + xx4, lm4 = localMean(xx4, yy4), l4 = lum[id4];
    conD[id4] = lm4 - l4; conB[id4] = l4 - lm4;
    if (l4 < lm4 - Math.max(20, lm4 * 0.17)) darkMask[id4] = 1;
    if (l4 < 88 && (lm4 - l4) > 40) coreMask[id4] = 1;
    if (l4 < 48 && (lm4 - l4) > 45) pupilMask[id4] = 1;
    if (l4 > lm4 + 26 && l4 > 148 && sat[id4] < 120) brightMask[id4] = 1;
  }
  const brightAll = components(brightMask, "bright", Math.max(10, N * 0.00004), N * 0.012);
  const rawCands = [];
  const coreComps = components(coreMask, "dark", Math.max(10, N * 0.00004), N * 0.008);
  const darkComps = components(darkMask, "dark", Math.max(10, N * 0.00004), N * 0.012);
  const pupilComps = components(pupilMask, "dark", Math.max(8, N * 0.00003), N * 0.004);
  for (let i1 = 0; i1 < coreComps.length; i1++) rawCands.push(coreComps[i1]);
  for (let i1 = 0; i1 < darkComps.length; i1++) rawCands.push(darkComps[i1]);
  for (let i1 = 0; i1 < pupilComps.length; i1++) { pupilComps[i1].fromPupil = true; rawCands.push(pupilComps[i1]); }
  for (let i1 = 0; i1 < brightAll.length; i1++) rawCands.push(brightAll[i1]);

  const compContrastAt = (c, p) => (c.type === "dark" ? conD[p] : conB[p]);
  function coreTrim(c) {
    if (!c.pix || !c.pix.length) return c;
    let maxC = 0;
    for (let ii2 = 0; ii2 < c.pix.length; ii2++) { const cc = compContrastAt(c, c.pix[ii2]); if (cc > maxC) maxC = cc; }
    if (maxC <= 0) return c;
    const thr = maxC * 0.55;
    let x0 = W, x1 = -1, y0 = H, y1 = -1, cnt = 0;
    for (let ii2 = 0; ii2 < c.pix.length; ii2++) {
      const pp = c.pix[ii2]; if (compContrastAt(c, pp) < thr) continue;
      const px3 = pp % W, py3 = (pp - px3) / W; cnt++;
      if (px3 < x0) x0 = px3; if (px3 > x1) x1 = px3;
      if (py3 < y0) y0 = py3; if (py3 > y1) y1 = py3;
    }
    if (x1 < x0 || cnt < 6) return c;
    return { type: c.type, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, area: cnt, contrast: c.contrast, pix: c.pix };
  }
  function pixInBox(c) {
    const out = [];
    for (let ii3 = 0; ii3 < c.pix.length; ii3++) {
      const pp = c.pix[ii3], px4 = pp % W, py4 = (pp - px4) / W;
      if (px4 >= c.x && px4 < c.x + c.w && py4 >= c.y && py4 < c.y + c.h) out.push(pp);
    }
    return out;
  }
  function splitRow(c) {
    if (!c.pix || !c.pix.length || c.h < 8) return [c];
    const rowCnt = new Int32Array(c.h), pix = pixInBox(c);
    for (let ii4 = 0; ii4 < pix.length; ii4++) { const pp2 = pix[ii4], py5 = (pp2 - (pp2 % W)) / W; const ry = py5 - c.y; if (ry >= 0 && ry < c.h) rowCnt[ry]++; }
    let maxR = 0;
    for (let rr2 = 0; rr2 < c.h; rr2++) if (rowCnt[rr2] > maxR) maxR = rowCnt[rr2];
    if (!maxR) return [c];
    let bestRow = -1, bestCnt = 1e9;
    for (let r3 = Math.round(c.h * 0.28); r3 <= Math.round(c.h * 0.75); r3++) if (rowCnt[r3] < bestCnt) { bestCnt = rowCnt[r3]; bestRow = r3; }
    const thrRow = (c.h > c.w * 0.8) ? 0.5 : 0.35;
    if (bestRow < 0 || bestCnt >= thrRow * maxR) return [c];
    const cutY = c.y + bestRow;
    let x0 = W, x1 = -1, y0 = H, y1 = -1; const sub = [];
    for (let j4 = 0; j4 < pix.length; j4++) {
      const p4 = pix[j4], px5 = p4 % W, py6 = (p4 - px5) / W;
      if (py6 <= cutY) continue;
      sub.push(p4);
      if (px5 < x0) x0 = px5; if (px5 > x1) x1 = px5;
      if (py6 < y0) y0 = py6; if (py6 > y1) y1 = py6;
    }
    if (x1 < x0 || sub.length < 6) return [c];
    return [{ type: c.type, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, area: sub.length, contrast: c.contrast, pix: sub }];
  }
  function splitCol(c) {
    if (c.type !== "dark" || !c.pix || !c.pix.length || c.w < 10) return [c];
    const colCnt = new Int32Array(c.w), pix = pixInBox(c);
    for (let ii5 = 0; ii5 < pix.length; ii5++) { const pp3 = pix[ii5], cx3 = (pp3 % W) - c.x; if (cx3 >= 0 && cx3 < c.w) colCnt[cx3]++; }
    let maxC2 = 0;
    for (let cc2 = 0; cc2 < c.w; cc2++) if (colCnt[cc2] > maxC2) maxC2 = colCnt[cc2];
    if (!maxC2) return [c];
    let bestCol = -1, bestCnt2 = 1e9;
    for (let c3 = Math.round(c.w * 0.30); c3 <= Math.round(c.w * 0.70); c3++) if (colCnt[c3] < bestCnt2) { bestCnt2 = colCnt[c3]; bestCol = c3; }
    const thrCol = (c.w > 0.13 * W) ? 0.45 : 0.30;
    if (bestCol < 0 || bestCnt2 > thrCol * maxC2) return [c];
    const cutX = c.x + bestCol;
    const subComp = (list) => {
      let x0 = W, x1 = -1, y0 = H, y1 = -1;
      for (let t5 = 0; t5 < list.length; t5++) { const p5 = list[t5], px7 = p5 % W, py7 = (p5 - px7) / W; if (px7 < x0) x0 = px7; if (px7 > x1) x1 = px7; if (py7 < y0) y0 = py7; if (py7 > y1) y1 = py7; }
      return { type: c.type, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, area: list.length, contrast: c.contrast, pix: list };
    };
    const left = [], right = [];
    for (let j5 = 0; j5 < pix.length; j5++) { const p6 = pix[j5]; if (p6 % W < cutX) left.push(p6); else right.push(p6); }
    if (left.length < 6 || right.length < 6) return [c];
    const subL = subComp(left), subR = subComp(right);
    if (subL.w < 0.016 * W || subR.w < 0.016 * W) return [c];
    return [subL, subR];
  }

  const eyeBandY0 = fY0 + 0.26 * faceH, eyeBandY1 = fY0 + 0.72 * faceH;
  const cands = [];
  function allParts(c0) {
    let out3 = [c0];
    const rp3 = splitRow(c0), cp3 = splitCol(c0);
    out3 = out3.concat(rp3, cp3);
    for (let q3 = 0; q3 < rp3.length; q3++) out3 = out3.concat(splitCol(rp3[q3]));
    for (let q4 = 0; q4 < cp3.length; q4++) out3 = out3.concat(splitRow(cp3[q4]));
    const seen = {}, uniq = [];
    for (let q5 = 0; q5 < out3.length; q5++) {
      const kk = out3[q5].type + "|" + out3[q5].x + "," + out3[q5].y + "," + out3[q5].w + "," + out3[q5].h;
      if (seen[kk]) continue;
      seen[kk] = 1; uniq.push(out3[q5]);
    }
    return uniq;
  }
  for (let i1 = 0; i1 < rawCands.length; i1++) {
    const rc = rawCands[i1], trimmed = coreTrim(rc);
    trimmed.fromPupil = rc.fromPupil;
    const parts2 = allParts(trimmed);
    for (let pi4 = 0; pi4 < parts2.length; pi4++) {
      const cc4 = parts2[pi4];
      cc4.pix = pixInBox(cc4); cc4.area = cc4.pix.length; cc4.fromPupil = !!trimmed.fromPupil;
      const ar4 = cc4.w / Math.max(1, cc4.h);
      const cheapOk = !(cc4.area < Math.max(10, N * 0.00004) || cc4.area > N * 0.006 ||
        cc4.w < 0.018 * W || cc4.w > 0.17 * W || cc4.h < 0.022 * H || cc4.h > 0.21 * H ||
        ar4 < 0.28 || ar4 > 3.4 || cc4.cy < eyeBandY0 || cc4.cy > eyeBandY1 ||
        cc4.cx < fX0 - 0.06 * W || cc4.cx > fX1 + 0.06 * W || cc4.contrast < 9);
      if (!cheapOk) continue;
      const ew4 = Math.max(2, Math.round(cc4.w * 0.40)), eh4 = Math.max(2, Math.round(cc4.h * 0.40));
      let skinN = 0, bgN = 0, allN = 0;
      for (let ryy = Math.max(0, cc4.y - eh4); ryy <= Math.min(H - 1, cc4.y + cc4.h - 1 + eh4); ryy++)
        for (let rxx = Math.max(0, cc4.x - ew4); rxx <= Math.min(W - 1, cc4.x + cc4.w - 1 + ew4); rxx++) {
          if (rxx >= cc4.x && rxx < cc4.x + cc4.w && ryy >= cc4.y && ryy < cc4.y + cc4.h) continue;
          allN++;
          if (isSkinChromaAt(rxx, ryy)) skinN++; else if (isBgAt(rxx, ryy)) bgN++;
        }
      cc4.skinRing = allN ? skinN / allN : 0; cc4.bgRing = allN ? bgN / allN : 0;
      const padFar = Math.max(Math.round(0.024 * W), Math.round(0.7 * Math.max(cc4.w, cc4.h)));
      let bgFarN = 0, allFarN = 0;
      const farStride = padFar > 36 ? 2 : 1;
      for (let ryy2 = Math.max(0, cc4.y - padFar); ryy2 <= Math.min(H - 1, cc4.y + cc4.h - 1 + padFar); ryy2++)
        for (let rxx2 = Math.max(0, cc4.x - padFar); rxx2 <= Math.min(W - 1, cc4.x + cc4.w - 1 + padFar); rxx2 += farStride) {
          if (rxx2 >= cc4.x - ew4 && rxx2 < cc4.x + cc4.w + ew4 && ryy2 >= cc4.y - eh4 && ryy2 < cc4.y + cc4.h + eh4) continue;
          allFarN++; if (isBgAt(rxx2, ryy2)) bgFarN++;
        }
      cc4.bgFar = allFarN ? bgFarN / allFarN : 0;
      if (cc4.skinRing < (cc4.fromPupil ? 0.18 : 0.26) || cc4.bgFar > 0.30) continue;
      cands.push(cc4);
    }
  }

  const nearBoxes = (a, b, pad) => !(a.x + a.w + pad < b.x || b.x + b.w + pad < a.x || a.y + a.h + pad < b.y || b.y + b.h + pad < a.y);
  let bestPair = null, bestScore = -1;
  for (let a2 = 0; a2 < cands.length; a2++) {
    for (let b2 = a2 + 1; b2 < cands.length; b2++) {
      const A2 = cands[a2], B2 = cands[b2];
      const dx2 = Math.abs(A2.cx - B2.cx), dy2 = Math.abs(A2.cy - B2.cy);
      const maxW2 = Math.max(A2.w, B2.w), minH2 = Math.min(A2.h, B2.h);
      if (dx2 < 0.055 * W || dx2 > 0.46 * W) continue;
      if (dx2 < 0.8 * maxW2 || dx2 < 0.75 * (A2.w + B2.w)) continue;
      if (dy2 > 0.05 * H + 0.35 * minH2) continue;
      const wr2 = A2.w / B2.w, hr2 = A2.h / B2.h;
      if (wr2 < 0.25 || wr2 > 4 || hr2 < 0.25 || hr2 > 4) continue;
      const cy2 = (A2.cy + B2.cy) / 2;
      const ox3 = Math.max(0, Math.min(A2.x + A2.w, B2.x + B2.w) - Math.max(A2.x, B2.x));
      const oy3 = Math.max(0, Math.min(A2.y + A2.h, B2.y + B2.h) - Math.max(A2.y, B2.y));
      if (ox3 * oy3 > Math.min(A2.area, B2.area) * 0.5) continue;
      const sizeSim = 1 - Math.min(1, Math.abs(Math.log(wr2)) / Math.log(2.5));
      const align = 1 - Math.min(1, dy2 / (0.05 * H + 0.35 * minH2));
      const yPrior = Math.exp(-Math.pow(((cy2 - fY0) / faceH - 0.52) / 0.15, 2));
      const sepPrior = Math.exp(-Math.pow(Math.log(Math.max(0.03, dx2 / faceW) / 0.30) / 0.45, 2));
      const wSep = ((A2.w + B2.w) / 2) / dx2;
      const wSepPrior = Math.exp(-Math.pow(Math.log(Math.max(0.05, wSep)) - Math.log(0.30), 2) / (2 * 0.65 * 0.65));
      const contrastN = Math.min(1, (A2.contrast + B2.contrast) / 200);
      let score2 = 1.5 * sizeSim + 1.2 * align + 1.1 * contrastN + 0.9 * yPrior + 1.3 * sepPrior + 0.6 * wSepPrior + 0.5 * ((A2.skinRing + B2.skinRing) / 2 - 0.26) - 1.5 * ((A2.bgFar + B2.bgFar) / 2);
      if (A2.type === B2.type) score2 += 0.15;
      if (A2.type === "bright" && B2.type === "bright") score2 += 1.15;
      const hasMate2 = (C) => { for (let m2 = 0; m2 < cands.length; m2++) { const M2 = cands[m2]; if (M2 === C || M2.type === C.type) continue; if (nearBoxes(C, M2, 3)) return true; } return false; };
      if (hasMate2(A2)) score2 += 0.45;
      if (hasMate2(B2)) score2 += 0.45;
      if (score2 > bestScore) { bestScore = score2; bestPair = [A2, B2]; }
    }
  }

  const absDark = new Uint8Array(N);
  for (let adi = 0; adi < N; adi++) if (lum[adi] < 72) absDark[adi] = 1;
  const erR = Math.max(4, Math.round(Math.min(W, H) * 0.010));
  const intDW = W + 1, intD2 = new Float64Array(intDW * (H + 1));
  for (let eyy = 0; eyy < H; eyy++) { let rowD = 0; for (let exx = 0; exx < W; exx++) { rowD += absDark[eyy * W + exx]; intD2[(eyy + 1) * intDW + exx + 1] = intD2[eyy * intDW + exx + 1] + rowD; } }
  const pupilCoreMask = new Uint8Array(N);
  for (let pyy = 0; pyy < H; pyy++) for (let pxx = 0; pxx < W; pxx++) {
    const wx0 = Math.max(0, pxx - erR), wx1 = Math.min(W - 1, pxx + erR);
    const wy0 = Math.max(0, pyy - erR), wy1 = Math.min(H - 1, pyy + erR);
    const wsum = intD2[(wy1 + 1) * intDW + wx1 + 1] - intD2[wy0 * intDW + wx1 + 1] - intD2[(wy1 + 1) * intDW + wx0] + intD2[wy0 * intDW + wx0];
    if (wsum / ((wx1 - wx0 + 1) * (wy1 - wy0 + 1)) >= 0.82) pupilCoreMask[pyy * W + pxx] = 1;
  }
  const pupilCoreRaw = components(pupilCoreMask, "dark", Math.max(20, N * 0.00012), N * 0.012);

  const erRB = Math.max(3, Math.round(Math.min(W, H) * 0.006));
  const intBW = W + 1, intB2 = new Float64Array(intBW * (H + 1));
  for (let byy9 = 0; byy9 < H; byy9++) { let browB9 = 0; for (let bxx9 = 0; bxx9 < W; bxx9++) { browB9 += brightMask[byy9 * W + bxx9]; intB2[(byy9 + 1) * intBW + bxx9 + 1] = intB2[byy9 * intBW + bxx9 + 1] + browB9; } }
  const brightCoreMask = new Uint8Array(N);
  for (let byy8 = 0; byy8 < H; byy8++) for (let bxx8 = 0; bxx8 < W; bxx8++) {
    const bx08 = Math.max(0, bxx8 - erRB), bx18 = Math.min(W - 1, bxx8 + erRB);
    const by08 = Math.max(0, byy8 - erRB), by18 = Math.min(H - 1, byy8 + erRB);
    const bsum8 = intB2[(by18 + 1) * intBW + bx18 + 1] - intB2[by08 * intBW + bx18 + 1] - intB2[(by18 + 1) * intBW + bx08] + intB2[by08 * intBW + bx08];
    if (bsum8 / ((bx18 - bx08 + 1) * (by18 - by08 + 1)) >= 0.82) brightCoreMask[byy8 * W + bxx8] = 1;
  }
  const brightCoreRaw = components(brightCoreMask, "bright", Math.max(20, N * 0.00015), N * 0.01);
  const brightCoreComps = [];
  for (let bci9 = 0; bci9 < brightCoreRaw.length; bci9++) {
    const bcc9 = brightCoreRaw[bci9];
    const ebx0 = Math.max(0, bcc9.x - erRB), eby0 = Math.max(0, bcc9.y - erRB);
    const ebx1 = Math.min(W - 1, bcc9.x + bcc9.w - 1 + erRB), eby1 = Math.min(H - 1, bcc9.y + bcc9.h - 1 + erRB);
    const ebw9 = ebx1 - ebx0 + 1, ebh9 = eby1 - eby0 + 1;
    if (ebw9 < 0.012 * W || ebw9 > 0.17 * W || ebh9 < 0.03 * H || ebh9 > 0.32 * H) continue;
    brightCoreComps.push({ type: "bright", x: ebx0, y: eby0, w: ebw9, h: ebh9, cx: (ebx0 + ebx1) / 2, cy: (eby0 + eby1) / 2, area: bcc9.area, contrast: bcc9.contrast, pix: bcc9.pix });
  }

  let pupilCands = [];
  for (let pci = 0; pci < pupilCoreRaw.length; pci++) {
    const pcc = pupilCoreRaw[pci];
    const bx0 = Math.max(0, pcc.x - erR), by0 = Math.max(0, pcc.y - erR);
    const bx1 = Math.min(W - 1, pcc.x + pcc.w - 1 + erR), by1 = Math.min(H - 1, pcc.y + pcc.h - 1 + erR);
    const bw2 = bx1 - bx0 + 1, bh2 = by1 - by0 + 1;
    const bcx2 = (bx0 + bx1) / 2, bcy2 = (by0 + by1) / 2;
    if (bw2 < 0.018 * W || bw2 > 0.115 * W || bh2 < 0.02 * H || bh2 > 0.14 * H) continue;
    const bar2 = bw2 / Math.max(1, bh2);
    if (bar2 < 0.35 || bar2 > 2.6) continue;
    if (bcy2 < fY0 + 0.18 * faceH || bcy2 > fY0 + 0.78 * faceH) continue;
    if (bcx2 < fX0 - 0.02 * W || bcx2 > fX1 + 0.02 * W) continue;
    let fillN = 0, fillAll = 0;
    for (let fyy = by0; fyy <= by1; fyy++) for (let fxx = bx0; fxx <= bx1; fxx++) { fillAll++; if (absDark[fyy * W + fxx]) fillN++; }
    const fillR = fillAll ? fillN / fillAll : 0;
    if (fillR < 0.34) continue;
    const pew = Math.max(2, Math.round(bw2 * 0.4)), peh = Math.max(2, Math.round(bh2 * 0.4));
    let pSkinN = 0, pAllN = 0;
    for (let ryy3 = Math.max(0, by0 - peh); ryy3 <= Math.min(H - 1, by1 + peh); ryy3++)
      for (let rxx3 = Math.max(0, bx0 - pew); rxx3 <= Math.min(W - 1, bx1 + pew); rxx3++) {
        if (rxx3 >= bx0 && rxx3 <= bx1 && ryy3 >= by0 && ryy3 <= by1) continue;
        pAllN++; if (isSkinChromaAt(rxx3, ryy3)) pSkinN++;
      }
    const pSkinR = pAllN ? pSkinN / pAllN : 0;
    if (pSkinR < 0.14) continue;
    let scleraNear = 0;
    for (let sni = 0; sni < brightAll.length; sni++) {
      const sbc = brightAll[sni];
      if (sbc.cx > bx0 - bw2 * 0.6 && sbc.cx < bx1 + bw2 * 0.6 && sbc.cy > by0 - bh2 * 0.6 && sbc.cy < by1 + bh2 * 0.6) { scleraNear = 1; break; }
    }
    pupilCands.push({ type: "dark", x: bx0, y: by0, w: bw2, h: bh2, cx: bcx2, cy: bcy2, area: pcc.area, contrast: pcc.contrast, pix: pcc.pix, skinRing: pSkinR, bgFar: 0, fill: fillR, scleraNear, fromPupil: true });
  }
  for (let gpi = 0; gpi < cands.length; gpi++) {
    const gc9 = cands[gpi];
    if (gc9.type !== "dark") continue;
    if (gc9.w < 0.018 * W || gc9.w > 0.095 * W || gc9.h < 0.022 * H || gc9.h > 0.115 * H) continue;
    const gar9 = gc9.w / Math.max(1, gc9.h);
    if (gar9 < 0.35 || gar9 > 2.4 || gc9.contrast < 40) continue;
    let gFillN = 0, gFillAll = 0;
    for (let gfyy = gc9.y; gfyy < gc9.y + gc9.h; gfyy++) for (let gfxx = gc9.x; gfxx < gc9.x + gc9.w; gfxx++) { gFillAll++; if (absDark[gfyy * W + gfxx]) gFillN++; }
    if (gFillAll && gFillN / gFillAll < 0.28) continue;
    pupilCands.push({ type: "dark", x: gc9.x, y: gc9.y, w: gc9.w, h: gc9.h, cx: gc9.cx, cy: gc9.cy, area: gc9.area, contrast: gc9.contrast, pix: gc9.pix, skinRing: gc9.skinRing || 0, bgFar: gc9.bgFar || 0, fill: gFillAll ? gFillN / gFillAll : 0, scleraNear: 0, fromPupil: true });
  }
  for (let sci = 0; sci < pupilCands.length; sci++) {
    const sc9 = pupilCands[sci];
    const wPadX9 = Math.round(sc9.w * 0.3), wPadY9 = Math.round(sc9.h * 0.12);
    let wN9 = 0, wSX9 = 0, wSY9 = 0;
    for (let wyy9 = Math.max(0, sc9.y - wPadY9); wyy9 <= Math.min(H - 1, sc9.y + sc9.h - 1 + wPadY9); wyy9++)
      for (let wxx9 = Math.max(0, sc9.x - wPadX9); wxx9 <= Math.min(W - 1, sc9.x + sc9.w - 1 + wPadX9); wxx9++) {
        const wid9 = wyy9 * W + wxx9;
        if (lum[wid9] > 198 && sat[wid9] < 48) { wN9++; wSX9 += wxx9; wSY9 += wyy9; }
      }
    let strongS = 0;
    if (wN9 >= 45) {
      const wAvgY9 = wSY9 / wN9, wAvgX9 = wSX9 / wN9;
      if (Math.abs(wAvgY9 - sc9.cy) <= 0.32 * sc9.h && wAvgX9 > sc9.x - sc9.w * 0.35 && wAvgX9 < sc9.x + sc9.w + sc9.w * 0.35) strongS = 1;
    }
    sc9.scleraStrong = strongS;
  }
  pupilCands = pupilCands.filter((pc9) => {
    const off9 = Math.max(0.045 * H, 1.1 * pc9.h);
    for (let dr9 = -1; dr9 <= 1; dr9 += 2) {
      const rowY9 = clamp(Math.round(pc9.cy + dr9 * off9), 0, H - 1);
      let sMin9 = W, sMax9 = -1;
      for (let sxx9 = 0; sxx9 < W; sxx9 += 3) if (isSkinChromaAt(sxx9, rowY9)) { if (sxx9 < sMin9) sMin9 = sxx9; sMax9 = sxx9; }
      if (sMax9 <= sMin9) continue;
      const span9 = sMax9 - sMin9;
      if (pc9.cx < sMin9 + 0.06 * span9 || pc9.cx > sMax9 - 0.06 * span9) return false;
    }
    return true;
  });
  pupilCands.sort((a9, b9) => b9.area - a9.area);
  const pupilUniq = [];
  for (let pu1 = 0; pu1 < pupilCands.length; pu1++) {
    const pcx = pupilCands[pu1]; let dup9 = false;
    for (let pu2 = 0; pu2 < pupilUniq.length; pu2++) if (Math.abs(pcx.cx - pupilUniq[pu2].cx) < 0.012 * W && Math.abs(pcx.cy - pupilUniq[pu2].cy) < 0.012 * H) { dup9 = true; break; }
    if (!dup9) pupilUniq.push(pcx);
  }

  let bestPupilPair = null, bestPupilScore = -1;
  const skinRowCache = {};
  let skinMinX9 = W, skinMaxX9 = -1, skinCnt9 = 0;
  for (let skyy = fY0; skyy <= fY0 + faceH; skyy += 3) for (let skxx = fX0; skxx <= fX1; skxx += 3) if (isSkinChromaAt(skxx, skyy)) { skinCnt9++; if (skxx < skinMinX9) skinMinX9 = skxx; if (skxx > skinMaxX9) skinMaxX9 = skxx; }
  const skinCx = skinCnt9 >= 100 ? (skinMinX9 + skinMaxX9) / 2 : (fX0 + fX1) / 2;
  for (let pa2 = 0; pa2 < pupilUniq.length; pa2++) {
    for (let pb2 = pa2 + 1; pb2 < pupilUniq.length; pb2++) {
      const PA3 = pupilUniq[pa2], PB3 = pupilUniq[pb2];
      const pdx3 = Math.abs(PA3.cx - PB3.cx), pdy3 = Math.abs(PA3.cy - PB3.cy);
      const pminH3 = Math.min(PA3.h, PB3.h);
      if (pdx3 < 0.06 * W || pdx3 > 0.34 * W) continue;
      if (pdy3 > 0.045 * H + 0.3 * pminH3) continue;
      const pwr3 = PA3.w / PB3.w, phr3 = PA3.h / PB3.h;
      if (pwr3 < 0.35 || pwr3 > 2.8 || phr3 < 0.35 || phr3 > 2.8) continue;
      if (pdx3 < 0.7 * (PA3.w + PB3.w)) continue;
      const pcy3 = (PA3.cy + PB3.cy) / 2;
      const pSizeSim = 1 - Math.min(1, Math.abs(Math.log(pwr3)) / Math.log(2.8));
      const pAlign = 1 - Math.min(1, pdy3 / (0.045 * H + 0.3 * pminH3));
      const pYPrior = Math.exp(-Math.pow(((pcy3 - fY0) / faceH - 0.52) / 0.16, 2));
      const pSepPrior = Math.exp(-Math.pow(Math.log(Math.max(0.03, pdx3 / W) / 0.145) / 0.30, 2));
      const pContrastN = Math.min(1, (PA3.contrast + PB3.contrast) / 220);
      const pWSep = ((PA3.w + PB3.w) / 2) / pdx3;
      const pWSepPrior = Math.exp(-Math.pow(Math.log(Math.max(0.05, pWSep) / 0.22), 2) / (2 * 0.6 * 0.6));
      let pScore = 1.5 * pSizeSim + 1.2 * pAlign + 0.6 * pContrastN + 0.9 * pYPrior + 1.6 * pSepPrior + 0.5 * pWSepPrior + 0.4 * ((PA3.skinRing + PB3.skinRing) / 2) + 1.0 * (PA3.scleraStrong + PB3.scleraStrong) - 0.7 * ((1 - PA3.scleraStrong) + (1 - PB3.scleraStrong)) + 0.5 * ((PA3.fill + PB3.fill) / 2 - 0.34);
      const pMid3 = (PA3.cx + PB3.cx) / 2;
      let rowCx3 = skinCx;
      const rcY3 = clamp(Math.round(pcy3), 0, H - 1);
      if (skinRowCache[rcY3] !== undefined) rowCx3 = skinRowCache[rcY3];
      else {
        let rcMin3 = W, rcMax3 = -1;
        for (let rcx3 = 0; rcx3 < W; rcx3 += 3) if (isSkinChromaAt(rcx3, rcY3)) { if (rcx3 < rcMin3) rcMin3 = rcx3; rcMax3 = rcx3; }
        if (rcMax3 > rcMin3) rowCx3 = (rcMin3 + rcMax3) / 2;
        skinRowCache[rcY3] = rowCx3;
      }
      pScore += 1.6 * Math.exp(-Math.pow((pMid3 - rowCx3) / (0.55 * pdx3), 2));
      if (pScore > bestPupilScore) { bestPupilScore = pScore; bestPupilPair = [PA3, PB3]; }
    }
  }
  let pupilPath = false;
  if (bestPupilPair && bestPupilScore >= 3.0 && bestPupilScore >= bestScore - 0.4) { pupilPath = true; bestPair = bestPupilPair; bestScore = bestPupilScore; }

  const face = noFaceFace();
  face.description = "";
  if (!bestPair || bestScore < 2.6) { face.eyeScore = Math.round(bestScore * 100) / 100; face.description = noFaceFace().description; return face; }
  let L2 = bestPair[0], R2 = bestPair[1];
  if (L2.cx > R2.cx) { const tmp2 = L2; L2 = R2; R2 = tmp2; }

  function mergeMate(C) {
    let bestM = null;
    for (let mi = 0; mi < cands.length; mi++) {
      const Mc = cands[mi];
      if (Mc === C || Mc.type === C.type || !nearBoxes(C, Mc, 3)) continue;
      if (Mc.cx < C.x - C.w * 0.45 || Mc.cx > C.x + C.w + C.w * 0.45 || Mc.cy < C.y - C.h * 0.45 || Mc.cy > C.y + C.h + C.h * 0.45) continue;
      if (Mc.area < C.area * 0.3 || Mc.area > C.area * 8) continue;
      const ux = Math.min(C.x, Mc.x), uy = Math.min(C.y, Mc.y);
      const ux1 = Math.max(C.x + C.w, Mc.x + Mc.w), uy1 = Math.max(C.y + C.h, Mc.y + Mc.h);
      if ((ux1 - ux) > Math.max(C.w * 1.9, C.w + 0.018 * W) || (uy1 - uy) > Math.max(C.h * 1.55, C.h + 0.014 * H)) continue;
      if (!bestM || Mc.area > bestM.area) bestM = Mc;
    }
    if (!bestM) return C;
    const nx = Math.min(C.x, bestM.x), ny = Math.min(C.y, bestM.y);
    const nx1 = Math.max(C.x + C.w, bestM.x + bestM.w), ny1 = Math.max(C.y + C.h, bestM.y + bestM.h);
    return { type: C.type, x: nx, y: ny, w: nx1 - nx, h: ny1 - ny, cx: (nx + nx1) / 2, cy: (ny + ny1) / 2, area: C.area, contrast: C.contrast, pix: C.pix };
  }
  if (pupilPath) {
    const srL = splitRow(L2); if (srL.length && srL[0] !== L2 && srL[0].h >= 0.5 * L2.h && srL[0].w >= 0.65 * L2.w) L2 = srL[0];
    const srR = splitRow(R2); if (srR.length && srR[0] !== R2 && srR[0].h >= 0.5 * R2.h && srR[0].w >= 0.65 * R2.w) R2 = srR[0];
  } else { L2 = mergeMate(L2); R2 = mergeMate(R2); }

  const eyeSep = Math.abs(L2.cx - R2.cx), eyeCy = (L2.cy + R2.cy) / 2, faceCx = (L2.cx + R2.cx) / 2;
  const sepY = eyeSep * H / W;

  function sampleBox(x0, y0, x1, y1) {
    const px = [];
    x0 = clamp(Math.round(x0), 0, W - 1); x1 = clamp(Math.round(x1), x0, W - 1);
    y0 = clamp(Math.round(y0), 0, H - 1); y1 = clamp(Math.round(y1), y0, H - 1);
    const stepX = Math.max(1, Math.floor((x1 - x0 + 1) / 24)), stepY = Math.max(1, Math.floor((y1 - y0 + 1) / 24));
    for (let sy2 = y0; sy2 <= y1; sy2 += stepY) for (let sx2 = x0; sx2 <= x1; sx2 += stepX) { const ii = (sy2 * W + sx2) * 4; if (data[ii + 3] < 8) continue; px.push([data[ii], data[ii + 1], data[ii + 2]]); }
    return px;
  }
  const colorOf = (pixels) => { const c = medianColor(pixels); return c ? toHex(c[0], c[1], c[2]) : null; };
  function darkestOf(pixels, frac) {
    if (!pixels.length) return null;
    const sorted = pixels.slice().sort((p, q) => (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]) - (0.299 * q[0] + 0.587 * q[1] + 0.114 * q[2]));
    return colorOf(sorted.slice(0, Math.max(1, Math.floor(sorted.length * frac))));
  }
  function reddestOf(pixels, frac) {
    if (!pixels.length) return null;
    const sorted = pixels.slice().sort((p, q) => (q[0] - 0.5 * (q[1] + q[2])) - (p[0] - 0.5 * (p[1] + p[2])));
    const top = sorted.slice(0, Math.max(1, Math.floor(sorted.length * frac)));
    let redSum = 0;
    for (let ri = 0; ri < top.length; ri++) redSum += top[ri][0] - 0.5 * (top[ri][1] + top[ri][2]);
    if (redSum / top.length < 6) return null;
    return colorOf(top);
  }
  function brightestOf(pixels) {
    if (!pixels.length) return null;
    const cand = [];
    for (let bi = 0; bi < pixels.length; bi++) {
      const p = pixels[bi], l = 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2];
      const st = Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]);
      if (l > 140 && st < 80) cand.push(p);
    }
    return cand.length >= 4 ? colorOf(cand) : null;
  }

  const mw = {
    x0: Math.round(clamp(faceCx - 1.5 * eyeSep, 0, W - 1)), x1: Math.round(clamp(faceCx + 1.5 * eyeSep, 0, W - 1)),
    y0: Math.round(clamp(eyeCy + 0.15 * sepY, 0, H - 1)), y1: Math.round(clamp(eyeCy + 2.6 * sepY, 0, H - 1)),
  };
  if (mw.y1 <= mw.y0 + 2) mw.y1 = Math.min(H - 1, mw.y0 + Math.round(0.6 * sepY));
  const sw = mw.x1 - mw.x0 + 1, sh = mw.y1 - mw.y0 + 1;
  const nmask = new Uint8Array(sw * sh);
  for (let my = 0; my < sh; my++) for (let mx2 = 0; mx2 < sw; mx2++) { const gx0 = mw.x0 + mx2, gy0 = mw.y0 + my; if (!isSkinAt(gx0, gy0) && !nearBg(gx0, gy0)) nmask[my * sw + mx2] = 1; }
  function skinFracRow(ry, xa, xb) {
    if (ry < 0 || ry >= H) return 0;
    let good = 0, all = 0;
    const st2 = Math.max(1, Math.floor((xb - xa) / 12));
    for (let xx5 = xa; xx5 <= xb; xx5 += st2) { all++; if (isSkinAt(xx5, ry)) good++; }
    return all ? good / all : 0;
  }
  const mvisited = new Uint8Array(sw * sh), mstack = new Int32Array(sw * sh);
  const mouthCands = [];
  for (let ms = 0; ms < sw * sh; ms++) {
    if (!nmask[ms] || mvisited[ms]) continue;
    let msp = 0; mstack[msp++] = ms; mvisited[ms] = 1;
    let mnx = sw, mxx = -1, mny = sh, mxy = -1, marea = 0, msumRed = 0, msumDark = 0, mbright = 0, mcnt = 0;
    while (msp) {
      const mp = mstack[--msp], mpx = mp % sw, mpy = (mp - mpx) / sw;
      marea++;
      if (mpx < mnx) mnx = mpx; if (mpx > mxx) mxx = mpx;
      if (mpy < mny) mny = mpy; if (mpy > mxy) mxy = mpy;
      const gid = (mw.y0 + mpy) * W + (mw.x0 + mpx);
      msumRed += Math.max(0, red[gid]); msumDark += Math.max(0, conD[gid]);
      if (brightMask[gid]) mbright++;
      mcnt++;
      if (mpx > 0) { const mq = mp - 1; if (nmask[mq] && !mvisited[mq]) { mvisited[mq] = 1; mstack[msp++] = mq; } }
      if (mpx < sw - 1) { const mq2 = mp + 1; if (nmask[mq2] && !mvisited[mq2]) { mvisited[mq2] = 1; mstack[msp++] = mq2; } }
      if (mpy > 0) { const mq3 = mp - sw; if (nmask[mq3] && !mvisited[mq3]) { mvisited[mq3] = 1; mstack[msp++] = mq3; } }
      if (mpy < sh - 1) { const mq4 = mp + sw; if (nmask[mq4] && !mvisited[mq4]) { mvisited[mq4] = 1; mstack[msp++] = mq4; } }
    }
    const mcw = mxx - mnx + 1, mch = mxy - mny + 1;
    const mcx2 = mw.x0 + (mnx + mxx) / 2, mcy2 = mw.y0 + (mny + mxy) / 2;
    if (marea < Math.max(8, 0.0006 * eyeSep * eyeSep)) continue;
    if (mcw < 0.15 * eyeSep || mcw > 2.6 * eyeSep) continue;
    if (mch < Math.max(2, 0.02 * sepY) || mch > 1.1 * sepY) continue;
    if (mcy2 < eyeCy + 0.85 * sepY || mcy2 > eyeCy + 2.6 * sepY) continue;
    const ax0 = Math.round(mcx2 - mcw * 0.30), ax1 = Math.round(mcx2 + mcw * 0.30);
    const above = skinFracRow(Math.round(mw.y0 + mny) - 2, ax0, ax1);
    const below2 = skinFracRow(Math.round(mw.y0 + mxy) + 2, ax0, ax1);
    if (above < 0.30) continue;
    const meanRed = msumRed / mcnt / 255, meanDark = msumDark / mcnt / 255, brightFrac = mbright / mcnt;
    const areaNorm = Math.min(1, marea / (0.45 * eyeSep * sepY));
    const surround = (0.5 + 0.5 * above) * (0.72 + 0.28 * below2);
    const posPrior = Math.exp(-Math.pow(((mcy2 - eyeCy) / sepY - 1.95) / 0.42, 2));
    let mScore = areaNorm * (0.55 + 2.2 * Math.min(1, meanRed * 3) + Math.min(1, meanDark * 2)) * surround * (0.45 + 0.55 * posPrior);
    if (brightFrac > 0.18) mScore *= 1.3;
    mouthCands.push({ x: mnx, y: mny, w: mcw, h: mch, area: marea, score: mScore, meanRed, meanDark, brightFrac, cx: mcx2 });
  }
  mouthCands.sort((p2, q2) => q2.score - p2.score);

  let mBox = null, teethComp = null;
  for (let tci = 0; tci < brightAll.length; tci++) {
    const tcc = brightAll[tci];
    if (tcc.w < 0.5 * eyeSep || tcc.h > 0.5 * sepY) continue;
    if (tcc.cy < eyeCy + 0.9 * sepY || tcc.cy > eyeCy + 2.35 * sepY) continue;
    if (Math.abs(tcc.cx - faceCx) > 0.9 * eyeSep) continue;
    let tSL = 0, tSS = 0, tSN = 0;
    for (let tkk = 0; tkk < tcc.pix.length; tkk += 3) { tSL += lum[tcc.pix[tkk]]; tSS += sat[tcc.pix[tkk]]; tSN++; }
    if (!tSN || tSL / tSN < 205 || tSS / tSN > 70) continue;
    if (!teethComp || tcc.area > teethComp.area) teethComp = tcc;
  }
  if (teethComp) {
    let tuX0 = teethComp.x, tuY0 = teethComp.y, tuX1 = teethComp.x + teethComp.w, tuY1 = teethComp.y + teethComp.h;
    const unionPool9 = brightAll.concat(brightCoreComps);
    for (let tuf = 0; tuf < unionPool9.length; tuf++) {
      const tfc = unionPool9[tuf];
      if (tfc === teethComp) continue;
      if (tfc.h < 0.35 * sepY || tfc.h > 1.15 * sepY || tfc.w < 0.12 * eyeSep || tfc.w > 0.5 * eyeSep) continue;
      if (tfc.area < 0.0009 * N) continue;
      if (Math.abs(tfc.cx - teethComp.cx) > 0.85 * eyeSep || Math.abs(tfc.cy - teethComp.cy) > 0.7 * sepY) continue;
      if (!(tfc.y < teethComp.y + teethComp.h + 0.2 * sepY && tfc.y + tfc.h > teethComp.y - 0.2 * sepY)) continue;
      if (Math.min(tfc.y + tfc.h, teethComp.y + teethComp.h) - Math.max(tfc.y, teethComp.y) < 0.12 * sepY) continue;
      if (Math.min(tfc.x + tfc.w, teethComp.x + teethComp.w) - Math.max(tfc.x, teethComp.x) > 0.5 * tfc.w) continue;
      if (tfc.cx > teethComp.x - 0.05 * eyeSep && tfc.cx < teethComp.x + teethComp.w + 0.05 * eyeSep) continue;
      let tfSL = 0, tfSS = 0, tfSN = 0;
      for (let tfk = 0; tfk < tfc.pix.length; tfk += 3) { tfSL += lum[tfc.pix[tfk]]; tfSS += sat[tfc.pix[tfk]]; tfSN++; }
      if (!tfSN || tfSL / tfSN < 135 || tfSS / tfSN > 85) continue;
      if (tfc.x < tuX0) tuX0 = tfc.x;
      if (tfc.y < tuY0) tuY0 = tfc.y;
      if (tfc.x + tfc.w > tuX1) tuX1 = tfc.x + tfc.w;
      if (tfc.y + tfc.h > tuY1) tuY1 = tfc.y + tfc.h;
    }
    tuY0 = Math.max(tuY0, Math.round(teethComp.y - 0.22 * sepY));
    const padMx = Math.round(0.06 * eyeSep), padMy = Math.round(0.08 * sepY);
    mBox = {
      x: clamp(tuX0 - padMx, 0, W - 1), y: clamp(tuY0 - padMy, 0, H - 1),
      w: clamp(tuX1 + padMx, 0, W) - clamp(tuX0 - padMx, 0, W),
      h: clamp(tuY1 + padMy, 0, H) - clamp(tuY0 - padMy, 0, H),
      mean: 0.5, score: 1, brightFrac: 0.6, fromTeeth: true,
    };
  } else if (mouthCands.length && mouthCands[0].score > 0.04) {
    const mc = mouthCands[0];
    const colCnt = new Int32Array(mc.w), rowCnt2 = new Int32Array(mc.h);
    for (let yy3 = 0; yy3 < mc.h; yy3++) for (let xx3 = 0; xx3 < mc.w; xx3++) if (nmask[(mc.y + yy3) * sw + (mc.x + xx3)]) { colCnt[xx3]++; rowCnt2[yy3]++; }
    let maxC3 = 0, maxR3 = 0;
    for (let ci2 = 0; ci2 < mc.w; ci2++) if (colCnt[ci2] > maxC3) maxC3 = colCnt[ci2];
    for (let ri3 = 0; ri3 < mc.h; ri3++) if (rowCnt2[ri3] > maxR3) maxR3 = rowCnt2[ri3];
    let tx0 = 0, tx1 = mc.w - 1, ty0 = 0, ty1 = mc.h - 1;
    while (tx0 < tx1 && colCnt[tx0] < 0.12 * maxC3) tx0++;
    while (tx1 > tx0 && colCnt[tx1] < 0.12 * maxC3) tx1--;
    while (ty0 < ty1 && rowCnt2[ty0] < 0.12 * maxR3) ty0++;
    while (ty1 > ty0 && rowCnt2[ty1] < 0.12 * maxR3) ty1--;
    mBox = { x: mw.x0 + mc.x + tx0, y: mw.y0 + mc.y + ty0, w: tx1 - tx0 + 1, h: ty1 - ty0 + 1, mean: Math.min(1, mc.meanRed * 3 + mc.meanDark * 2), score: mc.score, brightFrac: mc.brightFrac };
    if (mBox.h > 0.55 * sepY && mc.brightFrac < 0.5) {
      const rowCnt3 = new Int32Array(mBox.h);
      for (let ryy4 = 0; ryy4 < mBox.h; ryy4++) {
        const gy4 = Math.round(mBox.y + ryy4);
        if (gy4 < mw.y0 || gy4 >= mw.y0 + sh) continue;
        let cnt4 = 0;
        for (let rxx4 = Math.round(mBox.x); rxx4 < Math.round(mBox.x + mBox.w); rxx4++) { const lx4 = rxx4 - mw.x0; if (lx4 >= 0 && lx4 < sw && nmask[(gy4 - mw.y0) * sw + lx4]) cnt4 += Math.max(0, conD[gy4 * W + rxx4]); }
        rowCnt3[ryy4] = cnt4;
      }
      let bestRow4 = -1, bestCnt4 = -1;
      for (let rb4 = Math.round(mBox.h * 0.15); rb4 <= Math.round(mBox.h * 0.85); rb4++) if (rowCnt3[rb4] > bestCnt4) { bestCnt4 = rowCnt3[rb4]; bestRow4 = rb4; }
      if (bestRow4 >= 0) { const bandH4 = Math.round(0.36 * sepY); mBox.y = clamp(Math.round(mBox.y + bestRow4 - bandH4 / 2), 0, H - bandH4); mBox.h = bandH4; }
    }
  }
  if (!teethComp && (!mBox || mBox.score < 0.15)) {
    const ly0 = Math.max(0, Math.round(eyeCy + 1.1 * sepY)), ly1 = Math.min(H - 1, Math.round(eyeCy + 2.6 * sepY));
    const lx0 = Math.max(0, Math.round(faceCx - 1.15 * eyeSep)), lx1 = Math.min(W - 1, Math.round(faceCx + 1.15 * eyeSep));
    const rowSc = new Float32Array(H);
    for (let lyy = ly0; lyy <= ly1; lyy++) {
      let rsc = 0;
      for (let lxx = lx0; lxx <= lx1; lxx++) { const lid = lyy * W + lxx; if (lum[lid] < skinLum - 18 && conD[lid] > 15 && !isSkinAt(lxx, lyy) && !nearBg(lxx, lyy)) rsc += conD[lid]; }
      rowSc[lyy] = rsc;
    }
    let peakY2 = -1, peakS2 = 0;
    for (let pyy2 = ly0 + 1; pyy2 < ly1; pyy2++) { const sm2 = rowSc[pyy2 - 1] + rowSc[pyy2] * 1.6 + rowSc[pyy2 + 1]; if (sm2 > peakS2) { peakS2 = sm2; peakY2 = pyy2; } }
    if (peakY2 > 0 && peakS2 > 0) {
      const thr2 = 0.35 * (rowSc[peakY2 - 1] + rowSc[peakY2] * 1.6 + rowSc[peakY2 + 1]);
      let by0 = peakY2, by1 = peakY2;
      while (by0 > ly0 && rowSc[by0 - 1] + rowSc[by0] > thr2 && peakY2 - by0 < 0.3 * sepY) by0--;
      while (by1 < ly1 && rowSc[by1 + 1] + rowSc[by1] > thr2 && by1 - peakY2 < 0.3 * sepY) by1++;
      const colCntL = new Int32Array(W);
      for (let cyy2 = by0; cyy2 <= by1; cyy2++) for (let cxx2 = lx0; cxx2 <= lx1; cxx2++) { const cid2 = cyy2 * W + cxx2; if (lum[cid2] < skinLum - 18 && conD[cid2] > 15 && !isSkinAt(cxx2, cyy2)) colCntL[cxx2]++; }
      let maxCL = 0;
      for (let cm2 = lx0; cm2 <= lx1; cm2++) if (colCntL[cm2] > maxCL) maxCL = colCntL[cm2];
      const thrCL = Math.max(1, 0.15 * maxCL);
      let seedCol = clamp(Math.round(faceCx), lx0, lx1);
      while (seedCol > lx0 && colCntL[seedCol] < thrCL) seedCol--;
      while (seedCol < lx1 && colCntL[seedCol] < thrCL) seedCol++;
      let bx0L = seedCol, bx1L = seedCol, gapL = 0;
      while (bx0L > lx0) { if (colCntL[bx0L - 1] >= thrCL) { bx0L--; gapL = 0; } else { gapL++; if (gapL > 3) break; bx0L--; } }
      bx0L += gapL; gapL = 0;
      while (bx1L < lx1) { if (colCntL[bx1L + 1] >= thrCL) { bx1L++; gapL = 0; } else { gapL++; if (gapL > 3) break; bx1L++; } }
      bx1L -= gapL;
      if (bx1L - bx0L + 1 >= 0.3 * eyeSep) mBox = { x: bx0L, y: by0, w: bx1L - bx0L + 1, h: by1 - by0 + 1, mean: 0.3, score: 0.5, brightFrac: 0, lineMouth: true };
    }
  }
  let mouthFallback = false;
  if (!mBox) { mouthFallback = true; const cyM = eyeCy + 1.95 * sepY, fw2 = 1.05 * eyeSep, fh2 = 0.18 * sepY; mBox = { x: faceCx - fw2 / 2, y: cyM - fh2 / 2, w: fw2, h: fh2, mean: 0.04, brightFrac: 0 }; }

  let teethFound = false, fangL = null, fangR = null;
  const fangCands = [];
  const fangPool9 = brightAll.concat(brightCoreComps);
  for (let fi = 0; fi < fangPool9.length; fi++) {
    const fc = fangPool9[fi];
    if (fc.cx < faceCx - 1.3 * eyeSep || fc.cx > faceCx + 1.3 * eyeSep) continue;
    if (fc.cy < mBox.y - 1.0 * sepY || fc.cy > mBox.y + mBox.h + 0.3 * sepY) continue;
    let sumL = 0, sumS = 0, cnt2 = 0;
    for (let fj = 0; fj < fc.pix.length; fj += 3) { sumL += lum[fc.pix[fj]]; sumS += sat[fc.pix[fj]]; cnt2++; }
    if (!cnt2) continue;
    const meanLumF = sumL / cnt2, meanSatF = sumS / cnt2;
    if (meanLumF < 165 || meanSatF > 65) continue;
    fangCands.push({ c: fc, meanLum: meanLumF });
  }
  for (let ti = 0; ti < fangCands.length; ti++) {
    const tc = fangCands[ti].c;
    if (tc.w > 0.55 * eyeSep && Math.abs(tc.cx - (mBox.x + mBox.w / 2)) < 0.35 * eyeSep && tc.cy > mBox.y - 0.2 * sepY && tc.cy < mBox.y + mBox.h + 0.2 * sepY) teethFound = true;
  }
  function pickFang(side) {
    let bestF = null, bestV = -1;
    for (let gi = 0; gi < fangCands.length; gi++) {
      const gc = fangCands[gi].c;
      if (gc.h < 0.42 * sepY || gc.w > 0.62 * eyeSep || gc.w < 0.16 * eyeSep) continue;
      const arF = gc.w / gc.h;
      if (arF < 0.22 || arF > 1.25) continue;
      if (side < 0 && gc.cx > mBox.x + mBox.w * 0.45) continue;
      if (side > 0 && gc.cx < mBox.x + mBox.w * 0.55) continue;
      if (gc.cx < mBox.x - 0.45 * eyeSep || gc.cx > mBox.x + mBox.w + 0.45 * eyeSep) continue;
      if (gc.y + gc.h < mBox.y - 0.25 * sepY) continue;
      if (gc.y > mBox.y + mBox.h + 0.35 * sepY) continue;
      const ovY9 = Math.min(gc.y + gc.h, mBox.y + mBox.h) - Math.max(gc.y, mBox.y);
      if (ovY9 < 0.22 * gc.h) continue;
      const v = gc.area * (0.5 + gc.h / sepY) * (0.4 + Math.max(0, ovY9) / Math.max(1, gc.h));
      if (side < 0 && fangR && Math.abs(gc.cx - fangR.cx) < 0.2 * eyeSep) continue;
      if (v > bestV) { bestV = v; bestF = gc; }
    }
    return bestF;
  }
  fangL = pickFang(-1); fangR = pickFang(1);
  if (fangL && fangR && Math.abs(fangL.cx - fangR.cx) < 0.35 * eyeSep) fangR = null;
  if ((fangL && !fangR) || (fangR && !fangL)) {
    const srcF = fangL || fangR, mCx2 = mBox.x + mBox.w / 2;
    const mirX = clamp(Math.round(2 * mCx2 - (srcF.x + srcF.w)), 0, W - 1);
    const mir = { type: "bright", x: mirX, y: srcF.y, w: srcF.w, h: srcF.h, cx: mirX + srcF.w / 2, cy: srcF.cy, area: srcF.area, contrast: srcF.contrast, pix: srcF.pix, mirrored: true };
    if (fangL && !fangR) fangR = mir; else fangL = mir;
  }

  let smiling = false;
  if (teethFound) smiling = true;
  else if (!mouthFallback) {
    const rowsSm = [];
    for (let qx = 0; qx < mBox.w; qx++) {
      const bx2 = Math.round(clamp(mBox.x + qx, 0, W - 1));
      let bestY2 = -1, bestL2 = 1e9;
      for (let qy = Math.max(0, Math.round(mBox.y)); qy < Math.min(H, Math.round(mBox.y + mBox.h)); qy++) { const ll2 = lum[qy * W + bx2]; if (ll2 < bestL2) { bestL2 = ll2; bestY2 = qy; } }
      if (bestY2 >= 0) rowsSm.push(bestY2);
    }
    if (rowsSm.length >= 8) {
      const meanAt2 = (from, to) => {
        const seg2 = [];
        for (let ri4 = Math.max(0, Math.floor(from * rowsSm.length)); ri4 < Math.min(rowsSm.length, Math.ceil(to * rowsSm.length)); ri4++) seg2.push(rowsSm[ri4]);
        if (!seg2.length) return 0;
        seg2.sort((a2, b2) => a2 - b2);
        return seg2[seg2.length >> 1];
      };
      const cRow2 = meanAt2(0.35, 0.65), lRow2 = meanAt2(0.02, 0.18), rRow2 = meanAt2(0.82, 0.98);
      if (Math.min(lRow2, rRow2) < cRow2 - Math.max(1.6, 0.16 * mBox.h)) smiling = true;
    }
  }

  let skinHex = null;
  const foreheadPx = [];
  [L2, R2].forEach((eb) => { const boxPx = sampleBox(eb.x - eb.w * 0.2, eyeCy - 0.52 * eyeSep, eb.x + eb.w * 1.2, eyeCy - 0.16 * eyeSep); for (let t6 = 0; t6 < boxPx.length; t6++) foreheadPx.push(boxPx[t6]); });
  const foreheadSkin = foreheadPx.filter((p) => Math.abs((p[0] - p[1]) - skinChroma[0]) + Math.abs((p[1] - p[2]) - skinChroma[1]) < 38);
  if (foreheadSkin.length >= 6) skinHex = colorOf(foreheadSkin);
  if (!skinHex) skinHex = toHex(skinCol[0], skinCol[1], skinCol[2]);
  let eyePx = [];
  [L2, R2].forEach((eb) => { eyePx = eyePx.concat(sampleBox(eb.x, eb.y, eb.x + eb.w, eb.y + eb.h)); });
  const lashHex = darkestOf(eyePx, 0.18);
  const mouthPx = sampleBox(mBox.x, mBox.y, mBox.x + mBox.w, mBox.y + mBox.h);
  const mouthDarkHex = darkestOf(mouthPx, 0.22);
  const lipHex = reddestOf(mouthPx, 0.3) || mouthDarkHex;
  let toothHex = brightestOf(mouthPx) || lipHex;
  if ((fangL || fangR) && (!toothHex || toothHex === lipHex)) {
    const fangPx = [];
    [fangL, fangR].forEach((fb) => { if (fb && !fb.mirrored) fangPx.push(...sampleBox(fb.x, fb.y, fb.x + fb.w, fb.y + fb.h)); });
    const fh3 = brightestOf(fangPx);
    if (fh3) toothHex = fh3;
  }

  // ---- направление (facing): масса волос сзади + сдвиг центра рта ----
  let hairSumX = 0, hairN2 = 0;
  const hairYMax = eyeCy - 0.25 * eyeSep;
  const hairX0 = Math.max(0, Math.round(faceCx - 2.4 * eyeSep)), hairX1 = Math.min(W - 1, Math.round(faceCx + 2.4 * eyeSep));
  for (let hy = 0; hy < Math.min(H, hairYMax); hy++) for (let hx2 = hairX0; hx2 <= hairX1; hx2++) {
    const hid = hy * W + hx2;
    if (lum[hid] <= 65 || isSkinChromaAt(hx2, hy) || isBgAt(hx2, hy)) continue;
    hairSumX += hx2; hairN2++;
  }
  let hairOffSep = 0;
  if (hairN2 >= 40) hairOffSep = ((hairSumX / hairN2) - faceCx) / eyeSep;
  const hairWeight = Math.min(1, hairN2 / (0.035 * N));
  const mouthCxOff = ((mBox.x + mBox.w / 2) - faceCx) / eyeSep;
  const earSkinCount174 = (x0e, x1e) => {
    let nn174 = 0;
    for (let ey174 = Math.max(0, Math.round(eyeCy - 0.45 * eyeSep)); ey174 < Math.min(H, Math.round(eyeCy + 0.5 * eyeSep)); ey174++)
      for (let ex174 = Math.max(0, Math.round(x0e)); ex174 < Math.min(W, Math.round(x1e)); ex174++) if (isSkinAt(ex174, ey174)) nn174++;
    return nn174;
  };
  const earL174 = earSkinCount174(L2.cx - 1.5 * eyeSep, L2.cx - 0.45 * eyeSep);
  const earR174 = earSkinCount174(R2.cx + 0.45 * eyeSep, R2.cx + 1.5 * eyeSep);
  const earTot174 = earL174 + earR174;
  const rightScore = -hairOffSep * hairWeight + 2.2 * mouthCxOff;
  let facing = "front", facingConf = 0.85;
  if (hairWeight >= 0.5 && hairOffSep <= -0.55) { facing = "right"; facingConf = clamp(0.65 + (-hairOffSep - 0.55) * 0.5, 0.65, 0.95); }
  else if (hairWeight >= 0.5 && hairOffSep >= 0.80) { facing = "left"; facingConf = clamp(0.65 + (hairOffSep - 0.80) * 0.5, 0.65, 0.92); }
  else if (hairOffSep <= -0.35 && hairN2 >= 0.008 * N) { facing = "right"; facingConf = clamp(0.62 + (-hairOffSep - 0.35) * 0.5, 0.62, 0.90); }
  // 🆕 R182: лысый/маловолосый в 3/4 вправо — масса волос мала (hairWeight ~0.04),
  // но её центр сильно левее центра лица. Зеркального левого правила нет намеренно.
  else if (hairOffSep <= -0.50 && hairN2 >= 0.001 * N) { facing = "right"; facingConf = clamp(0.60 + (-hairOffSep - 0.50) * 0.8, 0.60, 0.85); }
  else if (earTot174 >= 0.0005 * N && earR174 <= 0.05 * earTot174 && earL174 >= 0.5 * earTot174 && hairOffSep < -0.1) { facing = "right"; facingConf = 0.68; }
  else if (rightScore > 1.1) { facing = "right"; facingConf = clamp(0.6 + (rightScore - 1.1) * 0.3, 0.6, 0.95); }
  else if (rightScore < -1.3) { facing = "left"; facingConf = clamp(0.6 + (-rightScore - 1.3) * 0.3, 0.6, 0.92); }
  face.facing = facing; face.facingConfidence = Math.round(facingConf * 100) / 100;
  face.mirrorRulesV = MIRROR_RULES_V;
  face.debugFacing = {
    hairOffSep: Math.round(hairOffSep * 100) / 100, hairWeight: Math.round(hairWeight * 100) / 100,
    mouthOffSep: Math.round(mouthCxOff * 100) / 100, rightScore: Math.round(rightScore * 100) / 100,
    earL: earL174, earR: earR174,
  };

  function box1000(b, padX, padY, minH) {
    const w = b.w * (1 + padX), h = Math.max(b.h * (1 + padY), minH || 0);
    const cxb = b.x + b.w / 2, cyb = b.y + b.h / 2;
    const x0 = clamp(cxb - w / 2, 0, W), x1 = clamp(cxb + w / 2, 0, W);
    const y0 = clamp(cyb - h / 2, 0, H), y1 = clamp(cyb + h / 2, 0, H);
    return { x: Math.round(x0 / W * 1000), y: Math.round(y0 / H * 1000), w: Math.max(1, Math.round((x1 - x0) / W * 1000)), h: Math.max(1, Math.round((y1 - y0) / H * 1000)) };
  }
  const fangBox1000 = (b) => b ? { x: Math.round(b.x / W * 1000), y: Math.round(b.y / H * 1000), w: Math.max(1, Math.round(b.w / W * 1000)), h: Math.max(1, Math.round(b.h / H * 1000)) } : null;
  const eyePadX = pupilPath ? 0.08 : 0.30, eyePadY = pupilPath ? 0.08 : 0.42;
  const leftEyeB = box1000(L2, eyePadX, eyePadY, 0.08 * eyeSep);
  const rightEyeB = box1000(R2, eyePadX, eyePadY, 0.08 * eyeSep);
  const mouthB = mBox.fromTeeth ? box1000(mBox, 0.04, 0.06, 0.08 * eyeSep) : (mBox.lineMouth ? box1000(mBox, 0.14, 1.4, 0.08 * eyeSep) : box1000(mBox, 0.14, 0.45, 0.08 * eyeSep));
  const gap = rightEyeB.x - (leftEyeB.x + leftEyeB.w);
  if (gap < 0) {
    const mid2 = Math.round((leftEyeB.x + leftEyeB.w + rightEyeB.x) / 2);
    leftEyeB.w = Math.max(4, mid2 - leftEyeB.x - 2);
    rightEyeB.w = Math.max(4, rightEyeB.x + rightEyeB.w - mid2 - 2);
    rightEyeB.x = mid2 + 2;
  }
  face.hasFace = true;
  face.leftEye = leftEyeB; face.rightEye = rightEyeB; face.mouth = mouthB;
  face.mouthSmiling = smiling;
  face.leftFang = fangBox1000(fangL); face.rightFang = fangBox1000(fangR);
  face.palette = { skin: skinHex, lash: lashHex, mouthDark: mouthDarkHex, lip: lipHex, tooth: toothHex };
  face.eyeScore = Math.round(bestScore * 100) / 100;
  face.mouthScore = mouthFallback ? 0 : Math.round(mBox.score * 100) / 100;
  face.confidence = Math.round(Math.min(1, bestScore / 5) * 100) / 100;
  face.animations = [
    { title: "Моргание", description: "Глаза закрываются и открываются: веки перекрашены по пикселям.", type: "blink" },
    { title: "Разговор", description: "Рот открывается и закрывается в ритме речи.", type: "talk" },
    { title: "Разговор с улыбкой", description: "Тот же разговор, но с приподнятыми уголками рта.", type: "talk" },
  ];
  face.description = "Офлайн-детектор нашёл лицо: глаза, рот и клыки определены по пикселям картинки, цвета взяты с неё же.";
  return face;
}

export function detect(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (!iw || !ih) return null;
  const s = Math.min(1, 900 / Math.max(iw, ih));
  const W = Math.max(24, Math.round(iw * s)), H = Math.max(24, Math.round(ih * s));
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  try { ctx.imageSmoothingQuality = "high"; } catch (e) { /* older WebKit */ }
  ctx.drawImage(img, 0, 0, W, H);
  return detectFromRGBA(ctx.getImageData(0, 0, W, H).data, W, H);
}