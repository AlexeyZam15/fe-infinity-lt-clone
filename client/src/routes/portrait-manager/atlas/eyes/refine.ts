// Уточнение бокса глаза по ярким компонентам (+ тёмный зрачок-компаньон).
// @ts-nocheck
import { clamp } from "../core/num";
import { sampleMidColor, sampleAvgColor, parseColorToRgb, isSkinLike } from "../core/color";
export function refineEyeBox(src, eb, refMode?) {
  try {
    const x0 = clamp(Math.round(eb.x - eb.w * 0.55), 0, src.canvas.width - 1);
    const y0 = clamp(Math.round(eb.y - eb.h * 0.9), 0, src.canvas.height - 1);
    const x1 = clamp(Math.round(eb.x + eb.w * 1.55), x0 + 1, src.canvas.width);
    const y1 = clamp(Math.round(eb.y + eb.h * 1.7), y0 + 1, src.canvas.height);
    const w = x1 - x0, h = y1 - y0;
    const data = src.canvas.getContext("2d").getImageData(x0, y0, w, h).data;
    const grid = new Uint8Array(w * h);
    const refModeN = refMode || 0;
    const refBox = refModeN === 1 ? { x: eb.x, y: eb.y + eb.h * 1.5, w: eb.w, h: Math.max(1, eb.h * 0.8) }
      : refModeN === 2 ? { x: eb.x - eb.w * 0.55, y: eb.y - eb.h * 0.65, w: eb.w * 2.1, h: eb.h * 2.3 }
      : { x: eb.x, y: eb.y + eb.h * 0.95, w: eb.w, h: Math.max(1, eb.h * 0.55) };
    const refSkin = parseColorToRgb(refModeN === 0 ? sampleMidColor(src.canvas, refBox) : sampleMidColor(src.canvas, refBox, true));
    const ecxR = eb.x + eb.w / 2, ecyR = eb.y + eb.h / 2;
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const idx = (yy * w + xx) * 4;
      if (data[idx + 3] < 10) continue;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (((lum > 125 && mx - mn > 35 && !(g > r + 12 && g > b)) || lum > 205) && ((lum > 205 && mx - mn < 25) || !isSkinLike(r, g, b, refSkin))) grid[yy * w + xx] = 1;
    }
    const seen = new Uint8Array(w * h);
    const ex0 = eb.x - eb.w * 0.35, ex1 = eb.x + eb.w * 1.35, ey0 = eb.y - eb.h * 0.45, ey1 = eb.y + eb.h * 1.45;
    const ctrX0R = ecxR - eb.w * 0.35, ctrX1R = ecxR + eb.w * 0.35, ctrY0R = ecyR - eb.h * 0.35, ctrY1R = ecyR + eb.h * 0.35;
    const compsR = [];
    for (let si3 = 0; si3 < grid.length; si3++) {
      if (!grid[si3] || seen[si3]) continue;
      const stackR = [si3]; seen[si3] = 1;
      let cMinX = w, cMaxX = -1, cMinY = h, cMaxY = -1, cN = 0, cScore = 0;
      while (stackR.length) {
        const curR = stackR.pop(), pxR = curR % w, pyR = Math.floor(curR / w);
        cN++;
        const axR = x0 + pxR, ayR = y0 + pyR;
        if (axR >= ctrX0R && axR <= ctrX1R && ayR >= ctrY0R && ayR <= ctrY1R) cScore++;
        if (pxR < cMinX) cMinX = pxR; if (pxR > cMaxX) cMaxX = pxR;
        if (pyR < cMinY) cMinY = pyR; if (pyR > cMaxY) cMaxY = pyR;
        for (let ddy2 = -1; ddy2 <= 1; ddy2++) for (let ddx2 = -1; ddx2 <= 1; ddx2++) {
          if (!ddx2 && !ddy2) continue;
          const nnx = pxR + ddx2, nny = pyR + ddy2;
          if (nnx < 0 || nnx >= w || nny < 0 || nny >= h) continue;
          const nni = nny * w + nnx;
          if (grid[nni] && !seen[nni]) { seen[nni] = 1; stackR.push(nni); }
        }
      }
      if (cN >= 12) compsR.push({ minx: cMinX, maxx: cMaxX, miny: cMinY, maxy: cMaxY, n: cN, score: cScore });
    }
    let bestScoreR = 0;
    compsR.forEach((c9) => { if (c9.score > bestScoreR) bestScoreR = c9.score; });
    let minx = w, maxx = -1, miny = h, maxy = -1, n = 0;
    compsR.forEach((c9) => {
      const take = bestScoreR > 0 ? (c9.score >= Math.max(12, bestScoreR * 0.08)) : (x0 + c9.maxx >= ex0 && x0 + c9.minx <= ex1 && y0 + c9.maxy >= ey0 && y0 + c9.miny <= ey1);
      if (!take) return;
      n += c9.n;
      if (c9.minx < minx) minx = c9.minx; if (c9.maxx > maxx) maxx = c9.maxx;
      if (c9.miny < miny) miny = c9.miny; if (c9.maxy > maxy) maxy = c9.maxy;
    });
    if (n < 12 || maxx < 0) return refModeN < 2 ? refineEyeBox(src, eb, refModeN + 1) : eb;
    let bw = maxx - minx + 1, bh = maxy - miny + 1;
    if (bw < eb.w * 0.18 || bw > eb.w * 2.2 + 6 || bh < eb.h * 0.15 || bh > eb.h * 1.9 + 6) return refModeN < 2 ? refineEyeBox(src, eb, refModeN + 1) : eb;
    const ccxR = x0 + (minx + maxx) / 2, ccyR = y0 + (miny + maxy) / 2;
    if (Math.abs(ccxR - ecxR) > (eb.w + eb.h) * 1.6 + 8 || Math.abs(ccyR - ecyR) > (eb.w + eb.h) * 1.6 + 8) return refModeN < 2 ? refineEyeBox(src, eb, refModeN + 1) : eb;
    if (bw < eb.w * 0.85 && eb.w <= src.canvas.width * 0.09 && (Math.abs(ccxR - ecxR) > eb.w * 0.18 || bw < eb.w * 0.5)) {
      try {
        const clipX0 = eb.x - eb.w * 0.45, clipX1 = eb.x + eb.w * 1.45, clipY0 = eb.y - eb.h * 0.35, clipY1 = eb.y + eb.h * 1.5;
        const dSeen = new Uint8Array(w * h);
        let dBest = null, dBestIn = -1;
        for (let di = 0; di < w * h; di++) {
          const didx = di * 4;
          if (data[didx + 3] < 10) continue;
          const dlum = 0.299 * data[didx] + 0.587 * data[didx + 1] + 0.114 * data[didx + 2];
          if (dlum >= 85 || dSeen[di]) continue;
          const dStack = [di]; dSeen[di] = 1;
          let dMinX = w, dMaxX = -1, dMinY = h, dMaxY = -1, dN = 0, dIn = 0, dInClip = 0;
          while (dStack.length) {
            const dcur = dStack.pop(), dpx = dcur % w, dpy = Math.floor(dcur / w);
            dN++;
            dMinX = Math.min(dMinX, dpx); dMaxX = Math.max(dMaxX, dpx); dMinY = Math.min(dMinY, dpy); dMaxY = Math.max(dMaxY, dpy);
            const dax = x0 + dpx, day = y0 + dpy;
            if (dax >= eb.x && dax <= eb.x + eb.w && day >= eb.y && day <= eb.y + eb.h) dIn++;
            if (dax >= clipX0 && dax <= clipX1 && day >= clipY0 && day <= clipY1) dInClip++;
            for (let ddy3 = -1; ddy3 <= 1; ddy3++) for (let ddx3 = -1; ddx3 <= 1; ddx3++) {
              if (!ddx3 && !ddy3) continue;
              const nnx3 = dpx + ddx3, nny3 = dpy + ddy3;
              if (nnx3 < 0 || nnx3 >= w || nny3 < 0 || nny3 >= h) continue;
              const nni3 = nny3 * w + nnx3, ndidx = nni3 * 4;
              if (dSeen[nni3] || data[ndidx + 3] < 10) continue;
              const nlum3 = 0.299 * data[ndidx] + 0.587 * data[ndidx + 1] + 0.114 * data[ndidx + 2];
              if (nlum3 < 85) { dSeen[nni3] = 1; dStack.push(nni3); }
            }
          }
          if (dN >= 12 && dIn > dBestIn) { dBestIn = dIn; dBest = { minx: dMinX, maxx: dMaxX, miny: dMinY, maxy: dMaxY, n: dN, nClip: dInClip }; }
        }
        if (dBest && dBestIn >= 12) {
          const cMinX2 = Math.max(clipX0, x0 + dBest.minx), cMaxX2 = Math.min(clipX1, x0 + dBest.maxx);
          const cMinY2 = Math.max(clipY0, y0 + dBest.miny), cMaxY2 = Math.min(clipY1, y0 + dBest.maxy);
          const uMinX = Math.min(x0 + minx, cMinX2), uMaxX = Math.max(x0 + maxx, cMaxX2);
          const uMinY = Math.min(y0 + miny, cMinY2), uMaxY = Math.max(y0 + maxy, cMaxY2);
          const bw2 = uMaxX - uMinX + 1, bh2 = uMaxY - uMinY + 1;
          const ucx = (uMinX + uMaxX) / 2, ucy = (uMinY + uMaxY) / 2;
          if (((bw2 > bw + eb.w * 0.25) || (bh2 > bh + eb.h * 0.25)) && bw2 >= eb.w * 0.18 && bw2 <= eb.w * 2.2 + 6 && bh2 >= eb.h * 0.15 && bh2 <= eb.h * 1.9 + 6 && Math.abs(ucx - ecxR) <= (eb.w + eb.h) * 1.6 + 8 && Math.abs(ucy - ecyR) <= (eb.w + eb.h) * 1.6 + 8) {
            minx = Math.round(uMinX - x0); maxx = Math.round(uMaxX - x0); miny = Math.round(uMinY - y0); maxy = Math.round(uMaxY - y0);
            bw = bw2; bh = bh2;
          }
        }
      } catch (e2) { /* dark companion optional */ }
    }
    const padX = bw * 0.06, padY = bh * 0.10;
    return { x: x0 + minx - padX, y: y0 + miny - padY, w: bw + padX * 2, h: bh + padY * 2 };
  } catch (e) { return eb; }
}