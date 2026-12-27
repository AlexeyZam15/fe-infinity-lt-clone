// Якоря рта/клыков: уточнение линии губ, боксов клыков, перенос пикселей клыка.
// Порт движка v241: R205 (lipEst), R188 (якорь выше бокса), R211в (просвет клыков),
// R196/203/204/205/208/214 (замеры полосы зубов и тел клыков).
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox } from "../core/canvas";
import { sampleDarkColor } from "../core/color";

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
        // R205/121: оценка линии губ = основания клыков − 0.35 высоты клыка.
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
    // R188: без клыков окно достаёт ВЫШЕ бокса (линия может лежать над боксом).
    if (fangRefY === null && !face.leftFang && !face.rightFang) {
      y0 = clamp(Math.round((m.y - m.h * 1.2) / 1000 * SH), 0, SH - 1);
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
    // R188: страж-подъём — тёмный прогон НАД верхней кромкой бокса через центр,
    // сравнимый по длине и отделённый светлой кожей = настоящая линия губ.
    if (fangRefY === null && !face.leftFang && !face.rightFang && face.mouthSmiling === false) {
      const boxTopRowR188 = Math.round(m.y / 1000 * SH) - y0;
      const cxColR188 = clamp(Math.round(cxR) - x0, 0, w - 1);
      let bestAboveR188 = null;
      for (let yyA188 = 0; yyA188 <= boxTopRowR188 - 3; yyA188++) {
        let rsA188 = -1, lastA188 = -99, gapA188 = 0;
        const flushA188 = (endA188) => {
          if (rsA188 < 0) return;
          const LA188 = x0 + rsA188, RA188 = x0 + endA188;
          if (LA188 > cxR || RA188 < cxR) return;
          const lenA188 = endA188 - rsA188 + 1;
          if (lenA188 < Math.max(12, bestR.len * 0.85)) return;
          const scoreA188 = lenA188 - 0.8 * (boxTopRowR188 - yyA188);
          if (!bestAboveR188 || scoreA188 > bestAboveR188.score) bestAboveR188 = { row: yyA188, L: LA188, R: RA188, len: lenA188, score: scoreA188 };
        };
        for (let xxA188 = 0; xxA188 < w; xxA188++) {
          const iiA188 = (yyA188 * w + xxA188) * 4;
          if (data[iiA188 + 3] >= 10 && lumAtR(xxA188, yyA188) < thrR) { if (rsA188 < 0) rsA188 = xxA188; lastA188 = xxA188; gapA188 = 0; }
          else if (rsA188 >= 0 && ++gapA188 > 2) { flushA188(lastA188); rsA188 = -1; lastA188 = -99; gapA188 = 0; }
        }
        if (rsA188 >= 0) flushA188(lastA188);
      }
      if (bestAboveR188 && bestAboveR188.row < bestR.row - 2) {
        let sepTotR188 = 0, sepDarkR188 = 0;
        for (let yyS188 = bestAboveR188.row + 3; yyS188 <= bestR.row - 1; yyS188++) { sepTotR188++; const iiS188 = (yyS188 * w + cxColR188) * 4; if (data[iiS188 + 3] >= 10 && lumAtR(cxColR188, yyS188) < thrR) sepDarkR188++; }
        if (sepTotR188 === 0 || sepDarkR188 / sepTotR188 < 0.4) bestR = bestAboveR188;
      }
    }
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
  // R211в: просвет между клыками < 0.6×refinedU → боксы недостоверны, якоря от refined.
  if (lFangA && rFangA && face.mouthRefined && typeof face.mouthRefined.innerL === "number" &&
    (rFangA.x - (lFangA.x + lFangA.w)) < (face.mouthRefined.innerR - face.mouthRefined.innerL) * 0.6) { lFangA = null; rFangA = null; }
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

// ---------------------------------------------------------------------------
// 🆕 Замеры полосы зубов и тел клыков (порт R196/203/204/205/208/214).
// ---------------------------------------------------------------------------

/** Строгая слоновая кость (R194): тёплая кожа носа/щёк не проходит. */
export function strictIvoryAt(sd, W, H, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  const ii = (y * W + x) * 4;
  if (sd[ii + 3] < 10) return false;
  const r = sd[ii], g = sd[ii + 1], b = sd[ii + 2];
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  const s = Math.max(r, g, b) - Math.min(r, g, b);
  return l > 175 && s < 85 && r >= g - 10 && !(g > r + 16 && g > b + 8);
}

/** Полоса зубов+клыков по столбцам (≥6 костных px в строках линии), разрыв ≤3. */
export function measureSpan204(sd, W, H, ivory, baseY, center, limL, limR) {
  const y0 = clamp(Math.round(baseY - 8), 0, H - 1), y1 = clamp(Math.round(baseY + 14), y0, H - 1);
  const colCnt = (xx) => { let c = 0; for (let yy = y0; yy <= y1; yy++) if (ivory(xx, yy)) c++; return c; };
  let cSpan = clamp(Math.round(center), limL, limR);
  if (colCnt(cSpan) < 6) {
    let bd = 1e18, bc = -1;
    for (let nx = limL; nx <= limR; nx++) if (colCnt(nx) >= 6 && Math.abs(nx - cSpan) < bd) { bd = Math.abs(nx - cSpan); bc = nx; }
    if (bc < 0) return null;
    cSpan = bc;
  }
  let spanL = cSpan, gap = 0;
  for (let lx = cSpan - 1; lx >= limL; lx--) { if (colCnt(lx) >= 6) { spanL = lx; gap = 0; } else if (++gap > 3) break; }
  let spanR = cSpan; gap = 0;
  for (let rx = cSpan + 1; rx <= limR; rx++) { if (colCnt(rx) >= 6) { spanR = rx; gap = 0; } else if (++gap > 3) break; }
  return spanR - spanL >= 20 ? [spanL, spanR] : null;
}

/** Тела клыков = компоненты строгой кости от сидов ВЫШЕ/НИЖЕ полосы зубов. */
export function measureFangBodies204(sd, W, H, ivory, spanL, spanR, baseY, center) {
  const spanW = spanR - spanL;
  if (spanW < 20) return null;
  let topC = -1, gapC = 0;
  for (let yy = Math.floor(baseY) - 1; yy >= Math.max(0, Math.round(baseY - spanW * 0.45)); yy--) { if (ivory(center, yy)) { topC = yy; gapC = 0; } else if (topC >= 0 && ++gapC > 2) break; }
  let botC = -1; gapC = 0;
  for (let yy = Math.ceil(baseY) + 1; yy <= Math.min(H - 1, Math.round(baseY + spanW * 0.45)); yy++) { if (ivory(center, yy)) { botC = yy; gapC = 0; } else if (botC >= 0 && ++gapC > 2) break; }
  // R214: пустая центральная колонка → кромка по соседним (медиана ±max(3,0.06span)).
  if (topC < 0 || botC < 0) {
    const scanEdge = (dir, cx) => {
      if (cx < 0 || cx >= W) return -1;
      let edge = -1, gapE = 0;
      if (dir < 0) { for (let yy = Math.floor(baseY) - 1; yy >= Math.max(0, Math.round(baseY - spanW * 0.45)); yy--) { if (ivory(cx, yy)) { edge = yy; gapE = 0; } else if (edge >= 0 && ++gapE > 2) break; } }
      else { for (let yy = Math.ceil(baseY) + 1; yy <= Math.min(H - 1, Math.round(baseY + spanW * 0.45)); yy++) { if (ivory(cx, yy)) { edge = yy; gapE = 0; } else if (edge >= 0 && ++gapE > 2) break; } }
      return edge;
    };
    const medEdge = (dir) => {
      const found = [], rad = Math.max(3, Math.round(spanW * 0.06));
      for (let off = -rad; off <= rad; off++) { const e = scanEdge(dir, center + off); if (e >= 0) found.push(e); }
      if (!found.length) return -1;
      found.sort((a, b) => a - b);
      return found[Math.floor(found.length / 2)];
    };
    if (topC < 0) topC = medEdge(-1);
    if (botC < 0) botC = medEdge(1);
  }
  if (topC < 0 || botC < 0) return null;
  const bandTop = topC, bandBot = botC;
  const wx0 = clamp(spanL - 4, 0, W - 1), wx1 = clamp(spanR + 4, wx0 + 1, W);
  const wy0 = clamp(Math.round(baseY - spanW * 0.45), 0, H - 1), wy1 = clamp(Math.round(baseY + spanW * 0.45), wy0 + 1, H);
  const zoneL1 = Math.round(spanL + spanW * 0.35), zoneR0 = Math.round(spanR - spanW * 0.35);
  const outerL1 = Math.round(spanL + spanW * 0.40), outerR0 = Math.round(spanR - spanW * 0.40);
  const side = (z0, z1, seedMode) => {
    const seen = new Uint8Array(W * H), kept = [];
    for (let sy = wy0; sy <= wy1; sy++) for (let sx = z0; sx <= z1; sx++) {
      if (sx < wx0 || sx >= wx1 || seen[sy * W + sx]) continue;
      const isSeed = ivory(sx, sy) && (seedMode === "above" ? sy <= bandTop - 5 : sy >= bandBot + 5);
      if (!isSeed) continue;
      const stack = [[sx, sy]]; seen[sy * W + sx] = 1;
      const pts = []; let bandN = 0, bandOuter = 0;
      while (stack.length) {
        const pp = stack.pop(); pts.push(pp);
        if (pp[1] >= bandTop - 2 && pp[1] <= bandBot + 2) { bandN++; if (pp[0] <= outerL1 || pp[0] >= outerR0) bandOuter++; }
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nnx = pp[0] + dx, nny = pp[1] + dy;
          if (nnx < wx0 || nnx >= wx1 || nny < wy0 || nny > wy1) continue;
          const nidx = nny * W + nnx; if (seen[nidx]) continue; seen[nidx] = 1;
          if (ivory(nnx, nny)) stack.push([nnx, nny]);
        }
      }
      if (pts.length >= 40 && bandN >= 10 && bandOuter / Math.max(1, bandN) >= 0.8) kept.push(...pts);
    }
    return kept.length ? kept : null;
  };
  const compL = side(spanL, zoneL1, "above") || side(spanL, zoneL1, "below");
  const compR = side(zoneR0, spanR, "above") || side(zoneR0, spanR, "below");
  return (compL || compR) ? { L: compL, R: compR } : null;
}

/** R205: тела клыков компонентами от ВАЛИДНЫХ боксов детектора (доля кости ≥0.25). */
export function measureFangBodiesByBox205(sd, W, H, ivory, face, src) {
  if (!face || !face.leftFang || !face.rightFang) return null;
  const bL = mapBox(face.leftFang, src), bR = mapBox(face.rightFang, src);
  if (!bL || !bR || bL.w < 2 || bR.w < 2) return null;
  const ivoryFrac = (bb) => {
    let tot = 0, iv = 0;
    for (let fy = Math.max(0, Math.round(bb.y)); fy < Math.min(H, bb.y + bb.h); fy += 3)
      for (let fx = Math.max(0, Math.round(bb.x)); fx < Math.min(W, bb.x + bb.w); fx += 3) {
        const ii = (fy * W + fx) * 4; if (sd[ii + 3] < 10) continue;
        tot++;
        const r = sd[ii], g = sd[ii + 1], b = sd[ii + 2];
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        if (l > 150 && Math.max(r, g, b) - Math.min(r, g, b) < 100 && (r + b) / 2 >= g - 30) iv++;
      }
    return tot ? iv / tot : 0;
  };
  if (ivoryFrac(bL) < 0.25 && ivoryFrac(bR) < 0.25) return null;
  const wx0 = clamp(Math.floor(Math.min(bL.x, bR.x)) - 24, 0, W - 1), wx1 = clamp(Math.ceil(Math.max(bL.x + bL.w, bR.x + bR.w)) + 24, wx0 + 1, W);
  const wy0 = clamp(Math.floor(Math.min(bL.y, bR.y)) - 24, 0, H - 1), wy1 = clamp(Math.ceil(Math.max(bL.y + bL.h, bR.y + bR.h)) + 24, wy0 + 1, H);
  const seen = new Uint8Array(W * H), out = { L: null, R: null };
  const sideBox = (bb, key) => {
    if (ivoryFrac(bb) < 0.25) return;
    const ex0 = bb.x - bb.w * 0.3, ex1 = bb.x + bb.w * 1.3, ey0 = bb.y - bb.h * 0.3, ey1 = bb.y + bb.h * 1.3;
    const stack = [], pts = [];
    for (let sy = Math.max(wy0, Math.floor(ey0)); sy <= Math.min(wy1 - 1, Math.ceil(ey1)); sy++)
      for (let sx = Math.max(wx0, Math.floor(ex0)); sx <= Math.min(wx1 - 1, Math.ceil(ex1)); sx++) {
        const sidx = sy * W + sx;
        if (!seen[sidx] && ivory(sx, sy)) { seen[sidx] = 1; stack.push([sx, sy]); }
      }
    while (stack.length) {
      const pp = stack.pop(); pts.push(pp);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nnx = pp[0] + dx, nny = pp[1] + dy;
        if (nnx < wx0 || nnx >= wx1 || nny < wy0 || nny > wy1) continue;
        const nidx = nny * W + nnx; if (seen[nidx]) continue; seen[nidx] = 1;
        if (ivory(nnx, nny)) stack.push([nnx, nny]);
      }
    }
    if (pts.length < 40) return;
    let sxS = 0, syS = 0, inB = 0;
    pts.forEach((pp) => { sxS += pp[0]; syS += pp[1]; if (pp[0] >= ex0 && pp[0] <= ex1 && pp[1] >= ey0 && pp[1] <= ey1) inB++; });
    const cenX = sxS / pts.length, cenY = syS / pts.length;
    if (inB >= Math.max(25, pts.length * 0.3) && cenX >= ex0 && cenX <= ex1 && cenY >= ey0 && cenY <= ey1) out[key] = pts;
  };
  sideBox(bL, "L"); sideBox(bR, "R");
  return (out.L || out.R) ? out : null;
}

/** Переклейка тел клыков поверх краски: компоненты + кремовая кромка. */
export function pasteFangComps204(pastePx, sd, W, H, comps) {
  if (!comps) return;
  const core = (ii) => {
    const r = sd[ii], g = sd[ii + 1], b = sd[ii + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const s = Math.max(r, g, b) - Math.min(r, g, b);
    return l > 105 && s < 75 && (r + b) / 2 >= g - 20;
  };
  [comps.L, comps.R].forEach((compPts) => {
    if (!compPts) return;
    const inComp = {};
    compPts.forEach((pp) => { inComp[pp[0] + "," + pp[1]] = 1; pastePx(pp[0], pp[1]); });
    compPts.forEach((pp) => {
      const nb = [[pp[0] + 1, pp[1]], [pp[0] - 1, pp[1]], [pp[0], pp[1] + 1], [pp[0], pp[1] - 1]];
      nb.forEach((qq) => {
        if (inComp[qq[0] + "," + qq[1]]) return;
        if (qq[0] < 0 || qq[1] < 0 || qq[0] >= W || qq[1] >= H) return;
        if (core((qq[1] * W + qq[0]) * 4)) pastePx(qq[0], qq[1]);
      });
    });
  });
}