// Сторона улыбки у повёрнутого лица (null = фронтальное, оба уголка).
// Порт движка v241: R184 (симметрия силуэта глушит ТОЛЬКО носовой сигнал,
// запасные сигналы считаются), R186 (знак по клыкам инвертирован),
// R184 (facing-фоллбэк), пороги глаз 0.80/0.88.
// @ts-nocheck
import { clamp } from "./core/num";
import { refineEyeBox } from "./eyes/refine";

export function smileSideForFace(src, face) {
  try {
    const le = face.leftEye, re = face.rightEye, m = face.mouth;
    if (!le || !re || !m) return null;
    const W = src.canvas.width, H = src.canvas.height;
    const x0 = Math.round(Math.min(le.x + le.w / 2, re.x + re.w / 2) / 1000 * W);
    const x1 = Math.round(Math.max(le.x + le.w / 2, re.x + re.w / 2) / 1000 * W);
    const y0 = Math.round(Math.max(le.y + le.h / 2, re.y + re.h / 2) / 1000 * H);
    const y1 = Math.round(m.y / 1000 * H);
    if (x1 - x0 < 10 || y1 - y0 < 10) return null;
    const w = x1 - x0, h = y1 - y0;
    const data = src.canvas.getContext("2d").getImageData(x0, y0, w, h).data;
    const seen = new Uint8Array(w * h);
    let best = null;
    for (let si = 0; si < w * h; si++) {
      if (seen[si]) continue; seen[si] = 1;
      const sidx = si * 4; if (data[sidx + 3] < 10) continue;
      if (0.299 * data[sidx] + 0.587 * data[sidx + 1] + 0.114 * data[sidx + 2] >= 110) continue;
      const stack = [si];
      let n = 0, minx = w, maxx = -1, miny = h, maxy = -1;
      while (stack.length) {
        const cur = stack.pop(), px = cur % w, py = Math.floor(cur / w);
        n++;
        if (px < minx) minx = px; if (px > maxx) maxx = px;
        if (py < miny) miny = py; if (py > maxy) maxy = py;
        for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++) {
          if (!ddx && !ddy) continue;
          const nx = px + ddx, ny = py + ddy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const ni = ny * w + nx;
          if (seen[ni]) continue; seen[ni] = 1;
          const nidx = ni * 4;
          if (data[nidx + 3] >= 10 && 0.299 * data[nidx] + 0.587 * data[nidx + 1] + 0.114 * data[nidx + 2] < 110) stack.push(ni);
        }
      }
      const bw2 = maxx - minx + 1, bh2 = maxy - miny + 1;
      if (n >= 20 && bh2 >= 10 && bh2 >= bw2 * 1.5 && maxy < h - 2 && (!best || bh2 > best.bh)) best = { bh: bh2, cx: x0 + (minx + maxx) / 2 };
    }
    let noseSide = null;
    let mouthC = m.x + m.w / 2, refW = m.w;
    if (face.mouthRefined) {
      mouthC = (face.mouthRefined.innerL + face.mouthRefined.innerR) / 2;
      refW = Math.max(refW, (face.mouthRefined.innerR - face.mouthRefined.innerL) / 0.56);
    } else if (face.leftFang && face.rightFang) {
      mouthC = (face.leftFang.x + face.rightFang.x + face.rightFang.w) / 2;
      refW = Math.max(refW, face.rightFang.x + face.rightFang.w - face.leftFang.x);
    }
    if (best) {
      const off = best.cx / W * 1000 - mouthC;
      noseSide = Math.abs(off) >= refW * 0.18 ? (off < 0 ? "right" : "left") : null;
    }
    // Сигнал по запасу до силуэта на строке рта. R184: симметрия силуэта
    // глушит только носовой сигнал (silSymmetric185), запасные сигналы ниже живут.
    let silSymmetric185 = false;
    try {
      const runLp = face.mouthRefined ? face.mouthRefined.innerL / 1000 * W : (m.x + m.w * 0.24) / 1000 * W;
      const runRp = face.mouthRefined ? face.mouthRefined.innerR / 1000 * W : (m.x + m.w * 0.76) / 1000 * W;
      let rowYp = Math.round((face.mouthRefined ? face.mouthRefined.top1000 : m.y + m.h * 0.66) / 1000 * H);
      rowYp = clamp(rowYp, 0, H - 1);
      const sctxP = src.canvas.getContext("2d");
      const sumBgP = [0, 0, 0];
      [[2, 2], [W - 3, 2]].forEach((cp) => { const pxP = sctxP.getImageData(clamp(cp[0], 0, W - 1), clamp(cp[1], 0, H - 1), 1, 1).data; sumBgP[0] += pxP[0]; sumBgP[1] += pxP[1]; sumBgP[2] += pxP[2]; });
      const bRP = sumBgP[0] / 2, bGP = sumBgP[1] / 2, bBP = sumBgP[2] / 2;
      const rowDataP = sctxP.getImageData(0, rowYp, W, 1).data;
      const isFaceP = (xx) => { const ii = xx * 4; if (rowDataP[ii + 3] < 10) return false; return Math.hypot(rowDataP[ii] - bRP, rowDataP[ii + 1] - bGP, rowDataP[ii + 2] - bBP) >= 24; };
      const mcxP = clamp(Math.round((runLp + runRp) / 2), 0, W - 1);
      let silLP = mcxP, silRP = mcxP, gapP = 0;
      for (let xxP = mcxP; xxP >= 0; xxP--) { if (isFaceP(xxP)) { silLP = xxP; gapP = 0; } else if (++gapP > 3) break; }
      gapP = 0;
      for (let xxP = mcxP; xxP < W; xxP++) { if (isFaceP(xxP)) { silRP = xxP; gapP = 0; } else if (++gapP > 3) break; }
      const roomLP = Math.max(0, runLp - silLP), roomRP = Math.max(0, silRP - runRp);
      const runLenP = Math.max(1, runRp - runLp);
      if (silRP - silLP > runLenP + 30 && silRP - silLP <= Math.max(runLenP * 6, W * 0.55)) {
        if (roomRP >= roomLP * 1.7 + runLenP * 0.35) return "right";
        if (roomLP >= roomRP * 1.7 + runLenP * 0.35) return "left";
        silSymmetric185 = true;
      }
    } catch (e) { /* next signal */ }
    // Запасной сигнал: дальний глаз меньше ближнего (уточнённые боксы).
    try {
      const ebL3 = refineEyeBox(src, le), ebR3 = refineEyeBox(src, re);
      if (ebL3 && ebR3 && ebL3 !== le && ebR3 !== re && ebL3.w > 3 && ebR3.w > 3) {
        const arL = ebL3.w * ebL3.h, arR = ebR3.w * ebR3.h;
        const ratioE = Math.min(arL, arR) / Math.max(arL, arR);
        const smallE = arL < arR ? "left" : "right";
        if (ratioE < 0.80) return smallE;
        if (!noseSide && ratioE < 0.88) return smallE;
      }
    } catch (e) { /* next signal */ }
    // Контурный запасной сигнал: центр силуэта лица против центра рта.
    if (!noseSide) {
      try {
        let rowY3 = Math.round((face.mouthRefined ? face.mouthRefined.top1000 : m.y + m.h * 0.55) / 1000 * H) + Math.round(m.h / 1000 * H * 0.3);
        rowY3 = clamp(rowY3, 0, H - 1);
        const sctx4 = src.canvas.getContext("2d");
        const sumBg4 = [0, 0, 0];
        [[2, 2], [W - 3, 2]].forEach((cp) => { const px4 = sctx4.getImageData(clamp(cp[0], 0, W - 1), clamp(cp[1], 0, H - 1), 1, 1).data; sumBg4[0] += px4[0]; sumBg4[1] += px4[1]; sumBg4[2] += px4[2]; });
        const bR4 = sumBg4[0] / 2, bG4 = sumBg4[1] / 2, bB4 = sumBg4[2] / 2;
        const rowData4 = sctx4.getImageData(0, rowY3, W, 1).data;
        const isFace4 = (xx) => { const ii = xx * 4; if (rowData4[ii + 3] < 10) return false; return Math.hypot(rowData4[ii] - bR4, rowData4[ii + 1] - bG4, rowData4[ii + 2] - bB4) >= 24; };
        let fL4 = -1, fR4 = -1, run4 = 0;
        for (let xx4 = 0; xx4 < W; xx4++) { if (isFace4(xx4)) { if (++run4 >= 4 && fL4 < 0) fL4 = xx4 - run4 + 1; } else run4 = 0; }
        run4 = 0;
        for (let xx4 = W - 1; xx4 >= 0; xx4--) { if (isFace4(xx4)) { if (++run4 >= 4 && fR4 < 0) fR4 = xx4 + run4 - 1; } else run4 = 0; }
        const mcx4 = clamp(Math.round(mouthC / 1000 * W), 0, W - 1);
        let runL4 = mcx4, runR4 = mcx4, gap4 = 0;
        for (let xx5 = mcx4; xx5 >= 0; xx5--) { if (isFace4(xx5)) { runL4 = xx5; gap4 = 0; } else if (++gap4 > 3) break; }
        gap4 = 0;
        for (let xx5 = mcx4; xx5 < W; xx5++) { if (isFace4(xx5)) { runR4 = xx5; gap4 = 0; } else if (++gap4 > 3) break; }
        if (runR4 - runL4 > 30) { fL4 = runL4; fR4 = runR4; }
        if (fL4 >= 0 && fR4 > fL4 + 30 && (fR4 - fL4) <= Math.max(refW / 1000 * W * 4.4, W * 0.55)) {
          const faceC4 = (fL4 + fR4) / 2 / W * 1000;
          const offC4 = mouthC - faceC4;
          if (Math.abs(offC4) >= refW * 0.22) {
            const farSide4 = offC4 < 0 ? "left" : "right";
            const cornerX4 = (farSide4 === "left" ? mouthC - refW / 2 : mouthC + refW / 2) / 1000 * W;
            const room4 = farSide4 === "left" ? cornerX4 - fL4 : fR4 - cornerX4;
            if (room4 < refW / 1000 * W * 0.85) return farSide4 === "left" ? "right" : "left";
            return farSide4;
          }
        }
      } catch (e) { /* next signal */ }
    }
    // Сдвиг середины глаз относительно центра рта.
    if (!noseSide) {
      try {
        const eyeMidF = (le.x + le.w / 2 + re.x + re.w / 2) / 2;
        const shiftF = eyeMidF - mouthC;
        if (Math.abs(shiftF) >= Math.max(26, refW * 0.20)) return shiftF > 0 ? "right" : "left";
      } catch (e) { /* frontal */ }
    }
    // R186: знак по клыкам инвертирован — дальний клык в профиль длиннее,
    // широкая ближняя щека на стороне МЕНЬШЕГО клыка.
    if (!noseSide) {
      try {
        if (face.leftFang && face.rightFang) {
          const faL = face.leftFang.w * face.leftFang.h, faR = face.rightFang.w * face.rightFang.h;
          if (faL > 0 && faR > 0 && Math.min(faL, faR) / Math.max(faL, faR) < 0.85) return faL < faR ? "left" : "right";
        }
      } catch (e) { /* frontal */ }
    }
    // R184: facing-фоллбэк детектора (масса волос сзади).
    if (!noseSide) {
      if (face.facing === "right") return "left";
      if (face.facing === "left") return "right";
    }
    return silSymmetric185 ? null : noseSide;
  } catch (e) { return null; }
}