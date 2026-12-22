// Якоря рта/клыков: уточнение линии губ, боксов клыков, перенос пикселей клыка.
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox } from "../core/canvas";
import { sampleDarkColor, parseColorToRgb } from "../core/color";
export function mouthInteriorColors(src, face) {
  const mb = mapBox(face.mouth, src);
  const mbExp = { x: mb.x, y: Math.max(0, Math.round(mb.y - mb.h * 0.4)), w: mb.w, h: Math.max(2, Math.round(mb.h * 3)) };
  const darkLine = sampleDarkColor(src.canvas, mbExp, 0.12);
  const lumDL = darkLine ? (0.299 * darkLine.r + 0.587 * darkLine.g + 0.114 * darkLine.b) : 0;
  const Ld = clamp(lumDL * 1.5 + 8, 16, 44);
  let top;
  if (darkLine && lumDL > 2) {
    const scd2 = Ld / lumDL;
    top = { r: Math.round(clamp(darkLine.r * scd2, 0, 255)), g: Math.round(clamp(darkLine.g * scd2, 0, 255)), b: Math.round(clamp(darkLine.b * scd2, 0, 255)) };
  } else top = { r: 26, g: 24, b: 22 };
  const bottom = { r: Math.min(255, Math.round(top.r * 1.18 + 4)), g: Math.min(255, Math.round(top.g * 1.18 + 4)), b: Math.min(255, Math.round(top.b * 1.18 + 4)) };
  const mid = { r: Math.round((top.r + bottom.r) / 2), g: Math.round((top.g + bottom.g) / 2), b: Math.round((top.b + bottom.b) / 2) };
  return { top, bottom, mid, darkMode: true };
}
export function fangCoreAt(i, data) {
  const r = data[i], g = data[i + 1], b = data[i + 2];
  if (data[i + 3] < 10) return false;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return lum > 118 && (mx - mn) < 70 && b >= g * 0.6 && r >= g - 10;
}
export function refineFangBox(src, fb1000, mouth1000, isLeft) {
  try {
    const mb = mapBox(mouth1000, src);
    const fb = fb1000 ? mapBox(fb1000, src) : null;
    const cxM = mb.x + mb.w / 2;
    let rx0, ry0, rx1, ry1;
    if (fb) {
      rx0 = clamp(Math.round(Math.min(fb.x - fb.w * 2.4, isLeft ? mb.x - mb.w * 0.2 : cxM - mb.w * 0.1)), 0, src.canvas.width - 1);
      ry0 = clamp(Math.round(fb.y - fb.h * 1.2), 0, src.canvas.height - 1);
      rx1 = clamp(Math.round(Math.max(fb.x + fb.w * 3.6, isLeft ? cxM + mb.w * 0.1 : mb.x + mb.w * 1.2)), rx0 + 1, src.canvas.width);
      ry1 = clamp(Math.round(fb.y + fb.h * 2.2), ry0 + 1, src.canvas.height);
    } else {
      rx0 = clamp(Math.round(isLeft ? mb.x - mb.w * 1.1 : cxM - mb.w * 0.3), 0, src.canvas.width - 1);
      rx1 = clamp(Math.round(isLeft ? cxM + mb.w * 0.3 : mb.x + mb.w * 2.3), rx0 + 1, src.canvas.width);
      ry0 = clamp(Math.round(mb.y - mb.h * 1.2), 0, src.canvas.height - 1);
      ry1 = clamp(Math.round(mb.y + mb.h * 2.2), ry0 + 1, src.canvas.height);
    }
    const w = rx1 - rx0, h = ry1 - ry0;
    if (w < 3 || h < 3) return fb1000 || null;
    const data = src.canvas.getContext("2d").getImageData(rx0, ry0, w, h).data;
    const grid = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fangCoreAt((y * w + x) * 4, data)) grid[y * w + x] = 1;
    const seen = new Uint8Array(w * h), cands = [];
    for (let si = 0; si < grid.length; si++) {
      if (!grid[si] || seen[si]) continue;
      const stack = [si]; seen[si] = 1;
      let minx = w, maxx = -1, miny = h, maxy = -1, n = 0;
      while (stack.length) {
        const cur = stack.pop(), px = cur % w, py = Math.floor(cur / w);
        n++;
        if (px < minx) minx = px; if (px > maxx) maxx = px;
        if (py < miny) miny = py; if (py > maxy) maxy = py;
        for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++) {
          if (!ddx && !ddy) continue;
          const nnx = px + ddx, nny = py + ddy;
          if (nnx < 0 || nnx >= w || nny < 0 || nny >= h) continue;
          const nni = nny * w + nnx;
          if (grid[nni] && !seen[nni]) { seen[nni] = 1; stack.push(nni); }
        }
      }
      if (n < 10) continue;
      const bw = maxx - minx + 1, bh = maxy - miny + 1;
      if (bh < bw * 1.05) continue;
      const ccx1000 = (rx0 + (minx + maxx) / 2) / src.canvas.width * 1000;
      const ccy1000 = (ry0 + (miny + maxy) / 2) / src.canvas.height * 1000;
      const cxMidM = mouth1000.x + mouth1000.w * 0.5;
      const cxLo = isLeft ? mouth1000.x - mouth1000.w * 0.85 : cxMidM - mouth1000.w * 0.10;
      const cxHi = isLeft ? cxMidM + mouth1000.w * 0.10 : mouth1000.x + mouth1000.w * 1.85;
      if (ccx1000 < cxLo || ccx1000 > cxHi) continue;
      const compL1000 = (rx0 + minx) / src.canvas.width * 1000;
      const compR1000 = (rx0 + maxx) / src.canvas.width * 1000;
      const ovLp = isLeft ? mouth1000.x - mouth1000.w * 0.45 : cxMidM - mouth1000.w * 0.30;
      const ovRp = isLeft ? cxMidM + mouth1000.w * 0.30 : mouth1000.x + mouth1000.w * 1.45;
      if (compR1000 < ovLp || compL1000 > ovRp) continue;
      if (bh > Math.max(mb.h * 2.2, src.canvas.height * 0.16)) continue;
      if (ccy1000 < mouth1000.y - mouth1000.h * 1.6 || ccy1000 > mouth1000.y + mouth1000.h * 1.05) continue;
      if (bw > Math.max(mb.w * 0.30, src.canvas.width * 0.075) || bh > Math.max(mb.h * 0.85, src.canvas.height * 0.16)) continue;
      cands.push({ minx, maxx, miny, maxy, n, ccx1000 });
    }
    if (!cands.length) return fb1000 || null;
    let maxN = 0;
    for (let ci2 = 0; ci2 < cands.length; ci2++) if (cands[ci2].n > maxN) maxN = cands[ci2].n;
    let best = null;
    for (let ci3 = 0; ci3 < cands.length; ci3++) {
      const cd2 = cands[ci3];
      if (cd2.n < maxN * 0.35) continue;
      if (!best || (isLeft ? (cd2.ccx1000 < best.ccx1000 || (cd2.ccx1000 === best.ccx1000 && cd2.n > best.n)) : (cd2.ccx1000 > best.ccx1000 || (cd2.ccx1000 === best.ccx1000 && cd2.n > best.n)))) best = cd2;
    }
    if (!best) return fb1000 || null;
    const bw2 = best.maxx - best.minx + 1, bh2 = best.maxy - best.miny + 1;
    if (bw2 > Math.max(mb.w * 0.45, src.canvas.width * 0.10) || bh2 > Math.max(mb.h * 1.6, src.canvas.height * 0.22)) return fb1000 || null;
    return {
      x: Math.round((rx0 + best.minx) / src.canvas.width * 1000),
      y: Math.round((ry0 + best.miny) / src.canvas.height * 1000),
      w: Math.max(1, Math.round(bw2 / src.canvas.width * 1000)),
      h: Math.max(1, Math.round(bh2 / src.canvas.height * 1000)),
    };
  } catch (e) { return fb1000 || null; }
}
export function pasteFangPixels(canvas, src, face, dyPx, dilatePasses?) {
  const ctx = canvas.getContext("2d");
  const srcCtx = src.canvas.getContext("2d");
  [face.leftFang, face.rightFang].forEach((fb1000) => {
    if (!fb1000) return;
    let fb = mapBox(fb1000, src);
    if (fb.w < 2 || fb.h < 2) return;
    let fw = fb.w, fh = fb.h;
    const oFx = fb.x, oFy = fb.y, oFw = fb.w, oFh = fb.h;
    const ocxL = fb.x + fb.w / 2, ocyL = fb.y + fb.h / 2;
    const fbEx2 = { x: Math.max(0, Math.round(fb.x - fw * 0.35)), y: Math.max(0, Math.round(fb.y - fh * 0.15)), w: Math.round(fw * 1.7), h: Math.round(fh * 1.3) };
    fbEx2.w = Math.min(fbEx2.w, canvas.width - fbEx2.x); fbEx2.h = Math.min(fbEx2.h, canvas.height - fbEx2.y);
    if (fbEx2.w > fw || fbEx2.h > fh) { fb = fbEx2; fw = fb.w; fh = fb.h; }
    const sdata = srcCtx.getImageData(fb.x, fb.y, fw, fh).data;
    let mask = new Uint8Array(fw * fh);
    let x, y, idx;
    for (y = 0; y < fh; y++) for (x = 0; x < fw; x++) {
      idx = y * fw + x;
      const fp4 = idx * 4;
      if (sdata[fp4 + 3] < 10) continue;
      const fl5 = 0.299 * sdata[fp4] + 0.587 * sdata[fp4 + 1] + 0.114 * sdata[fp4 + 2];
      const fs5 = Math.max(sdata[fp4], sdata[fp4 + 1], sdata[fp4 + 2]) - Math.min(sdata[fp4], sdata[fp4 + 1], sdata[fp4 + 2]);
      if (fl5 > 105 && fs5 < 75 && (sdata[fp4] + sdata[fp4 + 2]) / 2 >= sdata[fp4 + 1] - 20) mask[idx] = 1;
    }
    const seedFx = clamp(Math.round(ocxL - fb.x), 0, fw - 1), seedFy = clamp(Math.round(ocyL - fb.y), 0, fh - 1);
    let seedFI = -1, seedFD = 1e9;
    for (y = 0; y < fh; y++) for (x = 0; x < fw; x++) {
      idx = y * fw + x;
      if (!mask[idx]) continue;
      const sddF = (x - seedFx) * (x - seedFx) + (y - seedFy) * (y - seedFy);
      if (sddF < seedFD) { seedFD = sddF; seedFI = idx; }
    }
    if (seedFI >= 0) {
      const compF = new Uint8Array(fw * fh);
      const stackF = [seedFI]; compF[seedFI] = 1;
      while (stackF.length) {
        const curF2 = stackF.pop(), pxF3 = curF2 % fw, pyF3 = Math.floor(curF2 / fw);
        for (let ddyF = -1; ddyF <= 1; ddyF++) for (let ddxF = -1; ddxF <= 1; ddxF++) {
          if (!ddxF && !ddyF) continue;
          const nxF = pxF3 + ddxF, nyF = pyF3 + ddyF;
          if (nxF < 0 || nxF >= fw || nyF < 0 || nyF >= fh) continue;
          const niF = nyF * fw + nxF;
          if (compF[niF] || !mask[niF]) continue;
          compF[niF] = 1; stackF.push(niF);
        }
      }
      mask = compF;
      for (y = 0; y < fh; y++) for (x = 0; x < fw; x++) {
        idx = y * fw + x;
        if (!mask[idx]) continue;
        const gx5 = fb.x + x, gy5 = fb.y + y;
        if (gx5 < oFx - oFw * 0.2 || gx5 > oFx + oFw * 1.2 || gy5 < oFy - oFh * 0.2 || gy5 > oFy + oFh * 1.2) mask[idx] = 0;
      }
    }
    const dilPassesF = (typeof dilatePasses === "number" && dilatePasses >= 0) ? Math.floor(dilatePasses) : 1;
    let dil = mask;
    for (let dilPF = 0; dilPF < dilPassesF; dilPF++) {
      const dilNextF = new Uint8Array(fw * fh);
      for (y = 0; y < fh; y++) for (x = 0; x < fw; x++) {
        idx = y * fw + x;
        if (dil[idx] || (x > 0 && dil[idx - 1]) || (x < fw - 1 && dil[idx + 1]) || (y > 0 && dil[idx - fw]) || (y < fh - 1 && dil[idx + fw])) dilNextF[idx] = 1;
      }
      dil = dilNextF;
    }
    const destY = fb.y + dyPx;
    if (destY < 0) return;
    const dh = Math.min(fh, canvas.height - destY);
    if (dh <= 0) return;
    const ddata = ctx.getImageData(fb.x, destY, fw, dh), dd = ddata.data;
    for (y = 0; y < dh; y++) for (x = 0; x < fw; x++) {
      idx = y * fw + x;
      if (!dil[idx]) continue;
      const si = idx * 4;
      dd[idx * 4] = sdata[si]; dd[idx * 4 + 1] = sdata[si + 1]; dd[idx * 4 + 2] = sdata[si + 2]; dd[idx * 4 + 3] = 255;
    }
    ctx.putImageData(ddata, fb.x, destY);
  });
}
export function refineMouthLine1000(src, face) {
  try {
    const m = face.mouth; if (!m || !m.w || !m.h) return null;
    if (m.h / m.w > 0.85) return null;
    const SW = src.canvas.width, SH = src.canvas.height;
    let x0 = clamp(Math.round((m.x - m.w * 0.20) / 1000 * SW), 0, SW - 1);
    let x1 = clamp(Math.round((m.x + m.w * 1.20) / 1000 * SW), x0 + 1, SW);
    let y0 = clamp(Math.round((m.y - m.h * 0.35) / 1000 * SH), 0, SH - 1);
    let y1 = clamp(Math.round((m.y + m.h * 1.25) / 1000 * SH), y0 + 1, SH);
    let fangRefY = null, fangCxR = null, fangBandR = null, fangHFrameR = 0;
    let fInL = 0, fInR = 0;
    if (face.leftFang && face.rightFang) {
      const fBotL = (face.leftFang.y + face.leftFang.h) / 1000 * SH;
      const fBotR = (face.rightFang.y + face.rightFang.h) / 1000 * SH;
      fInL = (face.leftFang.x + face.leftFang.w) / 1000 * SW;
      fInR = face.rightFang.x / 1000 * SW;
      if (isFinite(fBotL) && isFinite(fBotR) && fInR > fInL + 8) {
        fangRefY = (fBotL + fBotR) / 2;
        fangCxR = (fInL + fInR) / 2;
        fangBandR = (fInR - fInL) * 0.45;
        const fWinHalf = Math.max((fInR - fInL) * 0.5, m.h / 1000 * SH * 0.7);
        y0 = clamp(Math.round(fangRefY - fWinHalf), 0, SH - 1);
        y1 = clamp(Math.round(fangRefY + fWinHalf * 0.9), y0 + 1, SH);
        fangHFrameR = (face.leftFang.h + face.rightFang.h) * 0.5 / 1000 * SH;
        const lipEstYR = fangRefY - fangHFrameR * 0.35;
        if (lipEstYR < y0) {
          const nsBandTopYR = (m.y - m.h * 2.2) / 1000 * SH;
          y0 = clamp(Math.round(Math.min(y0, Math.max(nsBandTopYR, lipEstYR - fWinHalf * 0.5))), 0, SH - 1);
        }
        const fOutL = face.leftFang.x / 1000 * SW, fOutR = (face.rightFang.x + face.rightFang.w) / 1000 * SW;
        const fSpan = Math.max(10, fOutR - fOutL);
        x0 = Math.min(x0, clamp(Math.round(fOutL - fSpan * 0.25), 0, SW - 1));
        x1 = Math.max(x1, clamp(Math.round(fOutR + fSpan * 0.25), x0 + 1, SW));
      }
    } else if (face.leftFang || face.rightFang) {
      const fOne = face.leftFang || face.rightFang;
      const fBot1 = (fOne.y + fOne.h) / 1000 * SH;
      if (isFinite(fBot1)) {
        fangRefY = fBot1;
        const fWin1 = Math.max(m.h / 1000 * SH * 0.8, 10);
        const fTop1 = fOne.y / 1000 * SH;
        y0 = clamp(Math.round(Math.min(fangRefY - fWin1, fTop1 - fWin1 * 0.5)), 0, SH - 1);
        y1 = clamp(Math.round(fangRefY + fWin1 * 0.9), y0 + 1, SH);
        fangHFrameR = fOne.h / 1000 * SH;
      }
    }
    const w = x1 - x0, h = y1 - y0; if (w < 8 || h < 3) return null;
    const sctxR = src.canvas.getContext("2d");
    const data = sctxR.getImageData(x0, y0, w, h).data;
    const mbR = mapBox(m, src);
    const boxDataR = sctxR.getImageData(clamp(Math.round(mbR.x), 0, SW - 1), clamp(Math.round(mbR.y), 0, SH - 1), Math.max(1, Math.round(mbR.w)), Math.max(1, Math.round(mbR.h))).data;
    const lumsR = [];
    for (let liR = 0; liR < boxDataR.length; liR += 16) { if (boxDataR[liR + 3] < 10) continue; lumsR.push(0.299 * boxDataR[liR] + 0.587 * boxDataR[liR + 1] + 0.114 * boxDataR[liR + 2]); }
    if (!lumsR.length) return null;
    lumsR.sort((a, b) => a - b);
    const thrR = clamp(lumsR[Math.floor(lumsR.length / 2)] * 0.72, 65, 115);
    const cxR = fangCxR !== null ? fangCxR : (m.x + m.w / 2) / 1000 * SW;
    let cyR = (m.y + m.h / 2) / 1000 * SH;
    if (fangRefY !== null && fangHFrameR > 0) cyR = Math.min(cyR, fangRefY - fangHFrameR * 0.35);
    const mWR = m.w / 1000 * SW;
    const bandHalfR = fangBandR !== null ? fangBandR : mWR * 0.35;
    const lumAtR = (xxR, yyR) => { const iiR = (yyR * w + xxR) * 4; return 0.299 * data[iiR] + 0.587 * data[iiR + 1] + 0.114 * data[iiR + 2]; };
    let bestR = null;
    for (let yyR = 0; yyR < h; yyR++) {
      let rsR = -1, lastR = -99, gapR = 0;
      const flushR = (endR) => {
        if (rsR < 0) return;
        const L = x0 + rsR, Rr = x0 + endR;
        if (Rr < cxR - bandHalfR || L > cxR + bandHalfR) return;
        if (fangBandR !== null) {
          const ovInR = Math.min(Rr, fInR) - Math.max(L, fInL) + 1;
          if (ovInR < (Rr - L + 1) * 0.6) return;
        }
        const lenR = endR - rsR + 1;
        const scoreR = lenR - 2.2 * Math.abs((y0 + yyR) - cyR);
        if (!bestR || scoreR > bestR.score) bestR = { row: yyR, L, R: Rr, len: lenR, score: scoreR };
      };
      for (let xxR = 0; xxR < w; xxR++) {
        const iiR2 = (yyR * w + xxR) * 4;
        if (data[iiR2 + 3] >= 10 && lumAtR(xxR, yyR) < thrR) { if (rsR < 0) rsR = xxR; lastR = xxR; gapR = 0; }
        else if (rsR >= 0 && ++gapR > 2) { flushR(lastR); rsR = -1; lastR = -99; gapR = 0; }
      }
      if (rsR >= 0) flushR(lastR);
    }
    if (!bestR || bestR.len < 12) return null;
    const lineL = bestR.L, lineR = bestR.R, lineW = lineR - lineL + 1;
    const mW = m.w / 1000 * SW;
    let minLineW = mW * 0.3, maxLineW = mW * 2.4;
    if (fangBandR !== null) {
      const uEstR = fangBandR / 0.45;
      minLineW = Math.min(minLineW, Math.max(12, uEstR * 0.35));
      maxLineW = Math.max(maxLineW, uEstR * 1.6);
    }
    if (lineW < minLineW || lineW > maxLineW) return null;
    const rowDarkR = (rrR) => { let cntR = 0; for (let xrR = lineL - x0; xrR <= lineR - x0; xrR++) { const iiR3 = (rrR * w + xrR) * 4; if (data[iiR3 + 3] >= 10 && lumAtR(xrR, rrR) < thrR) cntR++; } return cntR; };
    let bandTop = bestR.row, bandBot = bestR.row;
    while (bandTop > 0 && rowDarkR(bandTop - 1) >= bestR.len * 0.4) bandTop--;
    while (bandBot < h - 1 && rowDarkR(bandBot + 1) >= bestR.len * 0.4) bandBot++;
    const lineTop1000 = (y0 + bandTop) / SH * 1000;
    const lineH1000 = Math.max(1, bandBot - bandTop + 1) / SH * 1000;
    return { innerL: (lineL + lineW * 0.22) / SW * 1000, innerR: (lineR - lineW * 0.22) / SW * 1000, top1000: lineTop1000 + lineH1000 * 0.5 };
  } catch (e) { return null; }
}
export function mouthAnchors1000(face) {
  const m = face.mouth;
  let innerL, innerR, top1000, hasFangBottom = false;
  const fangOkA = (fb) => fb && (fb.y + fb.h) >= m.y - m.h * 0.15 && fb.y <= m.y + m.h * 1.15 && (fb.y + fb.h) <= m.y + m.h * 2 && fb.x + fb.w >= m.x - m.w * 0.4 && fb.x <= m.x + m.w * 1.4;
  let lFangA = fangOkA(face.leftFang) ? face.leftFang : null;
  let rFangA = fangOkA(face.rightFang) ? face.rightFang : null;
  if (lFangA && (lFangA.x + lFangA.w) < m.x - m.w * 0.2) lFangA = null;
  if (rFangA && rFangA.x > m.x + m.w * 1.2) rFangA = null;
  if (lFangA && rFangA) {
    innerL = lFangA.x + lFangA.w; innerR = rFangA.x;
    top1000 = Math.max(lFangA.y + lFangA.h, rFangA.y + rFangA.h);
    hasFangBottom = true;
  } else if (face.mouthRefined) {
    innerL = face.mouthRefined.innerL; innerR = face.mouthRefined.innerR; top1000 = face.mouthRefined.top1000;
    const uMinA = Math.max(12, m.w * 0.56) + 0.001;
    if (!((innerR - innerL) > uMinA)) { const cA147 = (innerL + innerR) / 2; innerL = cA147 - uMinA / 2; innerR = cA147 + uMinA / 2; }
  } else {
    innerL = m.x + m.w * 0.24; innerR = m.x + m.w * 0.76; top1000 = m.y + m.h * 0.66;
    if (lFangA) { innerL = lFangA.x + lFangA.w; top1000 = lFangA.y + lFangA.h; hasFangBottom = true; }
    if (rFangA) { innerR = rFangA.x; if (!hasFangBottom) { top1000 = rFangA.y + rFangA.h; hasFangBottom = true; } }
  }
  let U = innerR - innerL;
  if (!(U > 12)) { innerL = m.x + m.w * 0.22; innerR = m.x + m.w * 0.78; U = innerR - innerL; }
  return { innerL, innerR, U, top1000, hasFangBottom };
}