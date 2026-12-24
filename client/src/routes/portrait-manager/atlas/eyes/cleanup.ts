// Доборка/страховки века: остатки белка, тёмный зрачок, бровь, фон.
// Порт v241 R194: тёмная доборка и в half (выше линии 62%), эллипс closed шире,
// категория серого белка, порог соседей ≥4, верхние 20% бокса (бровь) не трогаем.
// @ts-nocheck
import { clamp } from "../core/num";
import { sampleAvgColor, parseColorToRgb } from "../core/color";

export function cleanupBoxOf(ebU, nsU) {
  const x0U = Math.min(ebU.x, nsU.x), y0U = Math.min(ebU.y, nsU.y);
  const x1U = Math.max(ebU.x + ebU.w, nsU.x + nsU.w), y1U = Math.max(ebU.y + ebU.h, nsU.y + nsU.h);
  let yTopU = Math.max(y0U, nsU.y - nsU.h * 0.30);
  let yBotU = Math.min(y1U, nsU.y + nsU.h * 1.30);
  if (yBotU - yTopU < nsU.h * 0.6) { yTopU = nsU.y - nsU.h * 0.2; yBotU = nsU.y + nsU.h * 1.2; }
  return { x: x0U, y: yTopU, w: Math.max(4, x1U - x0U), h: Math.max(4, yBotU - yTopU) };
}

export function cleanupEyeBright(canvas, ctx, src, eb2, mode2) {
  try {
    const SW2 = src.canvas.width, SH2 = src.canvas.height;
    const sd2 = src.canvas.getContext("2d").getImageData(0, 0, SW2, SH2).data;
    const cId2 = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const cd2 = cId2.data;
    const limW2 = Math.min(SW2, canvas.width), limH2 = Math.min(SH2, canvas.height);
    const mx2 = clamp(Math.round(eb2.w * 0.12), 2, 6), my2 = clamp(Math.round(eb2.h * 0.08), 1, 4);
    const x0 = clamp(Math.floor(eb2.x) - mx2, 0, limW2 - 1), x1 = clamp(Math.ceil(eb2.x + eb2.w) + mx2, x0 + 1, limW2);
    const y0 = clamp(Math.floor(eb2.y) - my2, 0, limH2 - 1), y1 = clamp(Math.ceil(eb2.y + eb2.h) + my2, y0 + 1, limH2);
    const bot2 = y1 - 1;
    const yLim2 = mode2 === "closed" ? y1 : clamp(Math.round(eb2.y + eb2.h * 0.62), y0, y1);
    let fb2 = { r: 200, g: 180, b: 150 };
    try {
      const fbId2 = src.canvas.getContext("2d").getImageData(clamp(x0, 0, SW2 - 1), clamp(bot2 + 2, 0, SH2 - 1), Math.max(1, x1 - x0), Math.max(1, Math.min(6, SH2 - bot2 - 2)));
      const fbRs = [], fbGs = [], fbBs = [], fbDd2 = fbId2.data;
      for (let fbi2 = 0; fbi2 < fbDd2.length; fbi2 += 4) { if (fbDd2[fbi2 + 3] >= 10) { fbRs.push(fbDd2[fbi2]); fbGs.push(fbDd2[fbi2 + 1]); fbBs.push(fbDd2[fbi2 + 2]); } }
      if (fbRs.length >= 8) {
        const fbMed2 = (arr2) => { arr2.sort((p2, q2) => p2 - q2); return arr2[Math.floor(arr2.length / 2)]; };
        fb2 = { r: fbMed2(fbRs), g: fbMed2(fbGs), b: fbMed2(fbBs) };
      } else {
        fb2 = parseColorToRgb(sampleAvgColor(src.canvas, { x: x0, y: clamp(bot2 + 2, 0, SH2 - 1), w: Math.max(1, x1 - x0), h: Math.max(1, Math.min(6, SH2 - bot2 - 2)) })) || fb2;
      }
    } catch (e) { /* fallback tone */ }
    const distFb2 = (r2, g2, b2) => Math.sqrt((r2 - fb2.r) ** 2 + (g2 - fb2.g) ** 2 + (b2 - fb2.b) ** 2);
    const orderOk2 = (r2, g2, b2) => {
      const dA2 = fb2.r - fb2.g, dB2 = fb2.g - fb2.b;
      if (Math.abs(dA2) >= 12 && (r2 - g2) * dA2 < 0) return false;
      if (Math.abs(dB2) >= 12 && (g2 - b2) * dB2 < 0) return false;
      return true;
    };
    let touched2 = false;
    for (let yy2 = y0; yy2 < yLim2; yy2++) {
      for (let xx2 = x0; xx2 < x1; xx2++) {
        const si2 = (yy2 * SW2 + xx2) * 4;
        if (sd2[si2 + 3] < 10) continue;
        const sLum2 = 0.299 * sd2[si2] + 0.587 * sd2[si2 + 1] + 0.114 * sd2[si2 + 2];
        if (sLum2 <= 165) continue;
        if (Math.max(sd2[si2], sd2[si2 + 1], sd2[si2 + 2]) - Math.min(sd2[si2], sd2[si2 + 1], sd2[si2 + 2]) > 110) continue;
        if (distFb2(sd2[si2], sd2[si2 + 1], sd2[si2 + 2]) < 30 && orderOk2(sd2[si2], sd2[si2 + 1], sd2[si2 + 2])) continue;
        const ci2 = (yy2 * canvas.width + xx2) * 4;
        if (Math.abs(cd2[ci2] - sd2[si2]) + Math.abs(cd2[ci2 + 1] - sd2[si2 + 1]) + Math.abs(cd2[ci2 + 2] - sd2[si2 + 2]) >= 24) continue;
        let pk2 = null;
        const ideal2 = bot2 + 2 + (bot2 - yy2);
        if (ideal2 >= bot2 + 2 && ideal2 < SH2) {
          const ii2 = (ideal2 * SW2 + xx2) * 4;
          if (sd2[ii2 + 3] >= 10) {
            const iLum2 = 0.299 * sd2[ii2] + 0.587 * sd2[ii2 + 1] + 0.114 * sd2[ii2 + 2];
            if (iLum2 > 75 && iLum2 < 215 && distFb2(sd2[ii2], sd2[ii2 + 1], sd2[ii2 + 2]) < 45 && orderOk2(sd2[ii2], sd2[ii2 + 1], sd2[ii2 + 2])) pk2 = [sd2[ii2], sd2[ii2 + 1], sd2[ii2 + 2]];
          }
        }
        if (!pk2) {
          let best2 = null, bestScore2 = 1e18;
          for (let off2 = 0; off2 <= 24; off2++) {
            const cands2 = off2 === 0 ? [ideal2] : [ideal2 - off2, ideal2 + off2];
            for (let cIdx2 = 0; cIdx2 < cands2.length; cIdx2++) {
              const yy3 = cands2[cIdx2];
              if (yy3 < bot2 + 2 || yy3 >= SH2 || yy3 < 0) continue;
              const ji2 = (yy3 * SW2 + xx2) * 4;
              if (sd2[ji2 + 3] < 10) continue;
              const jLum2 = 0.299 * sd2[ji2] + 0.587 * sd2[ji2 + 1] + 0.114 * sd2[ji2 + 2];
              if (jLum2 < 75 || jLum2 >= 215) continue;
              const jDist2 = distFb2(sd2[ji2], sd2[ji2 + 1], sd2[ji2 + 2]);
              if (jDist2 >= 70 || !orderOk2(sd2[ji2], sd2[ji2 + 1], sd2[ji2 + 2])) continue;
              const jScore2 = jDist2 + off2 * 3;
              if (jScore2 < bestScore2) { bestScore2 = jScore2; best2 = [sd2[ji2], sd2[ji2 + 1], sd2[ji2 + 2]]; }
            }
          }
          pk2 = best2;
        }
        if (!pk2) pk2 = [fb2.r, fb2.g, fb2.b];
        cd2[ci2] = pk2[0]; cd2[ci2 + 1] = pk2[1]; cd2[ci2 + 2] = pk2[2]; cd2[ci2 + 3] = 255;
        touched2 = true;
      }
    }
    // R194: тёмная доборка в closed И half; серый белок тоже внутренность глаза.
    if (mode2 === "closed" || mode2 === "half") {
      const ecx2 = eb2.x + eb2.w / 2, ecy2 = eb2.y + eb2.h * 0.52;
      let erx2 = eb2.w * 0.40, ery2 = eb2.h * 0.34;
      if (mode2 === "closed") { erx2 = eb2.w * 0.55; ery2 = eb2.h * 0.42; }
      const darkAt2 = (xx3, yy3) => {
        if (xx3 < 0 || yy3 < 0 || xx3 >= SW2 || yy3 >= SH2 || xx3 >= canvas.width || yy3 >= canvas.height) return false;
        const si3 = (yy3 * SW2 + xx3) * 4;
        if (sd2[si3 + 3] < 10) return false;
        if (0.299 * sd2[si3] + 0.587 * sd2[si3 + 1] + 0.114 * sd2[si3 + 2] >= 85) return false;
        const ci3 = (yy3 * canvas.width + xx3) * 4;
        return Math.abs(cd2[ci3] - sd2[si3]) + Math.abs(cd2[ci3 + 1] - sd2[si3 + 1]) + Math.abs(cd2[ci3 + 2] - sd2[si3 + 2]) < 24;
      };
      const yDarkMax2 = mode2 === "closed" ? y1 : clamp(Math.round(eb2.y + eb2.h * 0.62), y0, y1);
      for (let yy4 = Math.max(y0, Math.round(eb2.y + eb2.h * 0.20)); yy4 < yDarkMax2; yy4++) {
        const ey4 = (yy4 - ecy2) / ery2;
        if (ey4 <= -1 || ey4 >= 1) continue;
        for (let xx4 = x0; xx4 < x1; xx4++) {
          const ex4 = (xx4 - ecx2) / erx2;
          if (ex4 * ex4 + ey4 * ey4 > 1) continue;
          if (!darkAt2(xx4, yy4)) {
            const si4g = (yy4 * SW2 + xx4) * 4;
            const sr4g = sd2[si4g], sg4g = sd2[si4g + 1], sb4g = sd2[si4g + 2];
            const sl4g = 0.299 * sr4g + 0.587 * sg4g + 0.114 * sb4g;
            const ss4g = Math.max(sr4g, sg4g, sb4g) - Math.min(sr4g, sg4g, sb4g);
            if (!(sl4g < 165 && ss4g < 70 && !(sg4g > sr4g + 10 && sg4g > sb4g + 4))) continue;
          }
          let nd4 = 0;
          for (let dy4 = -2; dy4 <= 2; dy4 += 2) for (let dx4 = -2; dx4 <= 2; dx4 += 2) { if (!dx4 && !dy4) continue; if (darkAt2(xx4 + dx4, yy4 + dy4)) nd4++; }
          if (nd4 < 4) continue;
          let pk4 = null;
          const ideal4 = bot2 + 2 + (bot2 - yy4);
          if (ideal4 >= bot2 + 2 && ideal4 < SH2) {
            const ii4 = (ideal4 * SW2 + xx4) * 4;
            if (sd2[ii4 + 3] >= 10) {
              const iLum4 = 0.299 * sd2[ii4] + 0.587 * sd2[ii4 + 1] + 0.114 * sd2[ii4 + 2];
              if (iLum4 > 75 && iLum4 < 215 && distFb2(sd2[ii4], sd2[ii4 + 1], sd2[ii4 + 2]) < 45 && orderOk2(sd2[ii4], sd2[ii4 + 1], sd2[ii4 + 2])) pk4 = [sd2[ii4], sd2[ii4 + 1], sd2[ii4 + 2]];
            }
          }
          if (!pk4) pk4 = [fb2.r, fb2.g, fb2.b];
          const ci4 = (yy4 * canvas.width + xx4) * 4;
          cd2[ci4] = pk4[0]; cd2[ci4 + 1] = pk4[1]; cd2[ci4 + 2] = pk4[2]; cd2[ci4 + 3] = 255;
          touched2 = true;
        }
      }
    }
    if (touched2) ctx.putImageData(cId2, 0, 0);
  } catch (e) { /* optional */ }
}

export function restoreBrowAbove(canvas, ctx, src, compBox) {
  if (!compBox) return;
  const stepR = Math.max(1, canvas.width / Math.max(1, src.canvas.width));
  const rx0 = clamp(Math.round(compBox.x - stepR * 2), 0, canvas.width - 1);
  const rx1 = clamp(Math.round(compBox.x + compBox.w + stepR * 2), rx0 + 1, canvas.width);
  const ry1 = clamp(Math.round(compBox.y), 1, canvas.height);
  const ry0 = clamp(Math.round(compBox.y - Math.max(compBox.h, stepR * 2)), 0, ry1 - 1);
  const rw3 = rx1 - rx0, rh3 = ry1 - ry0;
  if (rw3 < 1 || rh3 < 1) return;
  const cId = ctx.getImageData(rx0, ry0, rw3, rh3), cd3 = cId.data;
  const sId3 = src.canvas.getContext("2d").getImageData(rx0, ry0, rw3, rh3).data;
  for (let bi3 = 0; bi3 < cd3.length; bi3 += 4) {
    if (sId3[bi3 + 3] < 10) continue;
    const bl3 = 0.299 * sId3[bi3] + 0.587 * sId3[bi3 + 1] + 0.114 * sId3[bi3 + 2];
    if (bl3 < 120) { cd3[bi3] = sId3[bi3]; cd3[bi3 + 1] = sId3[bi3 + 1]; cd3[bi3 + 2] = sId3[bi3 + 2]; cd3[bi3 + 3] = sId3[bi3 + 3]; }
  }
  ctx.putImageData(cId, rx0, ry0);
}

export function restoreEyeBgSpill(canvas, ctx, src, eb) {
  try {
    const W2 = canvas.width, H2 = canvas.height;
    const bx0 = clamp(Math.round(eb.x - eb.w * 1.6), 0, W2 - 1), bx1 = clamp(Math.round(eb.x + eb.w * 2.6), bx0 + 1, W2);
    const by0 = clamp(Math.round(eb.y - eb.h * 1.4), 0, H2 - 1), by1 = clamp(Math.round(eb.y + eb.h * 2.2), by0 + 1, H2);
    const bw2 = bx1 - bx0, bh2 = by1 - by0;
    if (bw2 < 4 || bh2 < 4) return;
    const sctxE2 = src.canvas.getContext("2d");
    const sdE2 = sctxE2.getImageData(bx0, by0, bw2, bh2).data;
    const cornersE2 = [];
    [[2, 2], [W2 - 3, 2], [2, H2 - 3], [W2 - 3, H2 - 3]].forEach((cp) => { const pp = sctxE2.getImageData(clamp(cp[0], 0, W2 - 1), clamp(cp[1], 0, H2 - 1), 1, 1).data; if (pp[3] >= 10) cornersE2.push([pp[0], pp[1], pp[2]]); });
    const isBgE2 = (idx) => {
      const iB = idx * 4;
      if (sdE2[iB + 3] < 10) return true;
      for (let ci = 0; ci < cornersE2.length; ci++) { const cB = cornersE2[ci]; if ((sdE2[iB] - cB[0]) ** 2 + (sdE2[iB + 1] - cB[1]) ** 2 + (sdE2[iB + 2] - cB[2]) ** 2 < 900) return true; }
      return false;
    };
    const visE2 = new Uint8Array(bw2 * bh2), stackE2 = [];
    const seedE2 = (xB, yB) => { const idB = yB * bw2 + xB; if (!visE2[idB] && isBgE2(idB)) { visE2[idB] = 1; stackE2.push(idB); } };
    for (let sxE2 = 0; sxE2 < bw2; sxE2++) { seedE2(sxE2, 0); seedE2(sxE2, bh2 - 1); }
    for (let syE2 = 0; syE2 < bh2; syE2++) { seedE2(0, syE2); seedE2(bw2 - 1, syE2); }
    while (stackE2.length) {
      const curE2 = stackE2.pop(), cxE2 = curE2 % bw2, cyE2 = Math.floor(curE2 / bw2);
      if (cxE2 > 0 && !visE2[curE2 - 1] && isBgE2(curE2 - 1)) { visE2[curE2 - 1] = 1; stackE2.push(curE2 - 1); }
      if (cxE2 < bw2 - 1 && !visE2[curE2 + 1] && isBgE2(curE2 + 1)) { visE2[curE2 + 1] = 1; stackE2.push(curE2 + 1); }
      if (cyE2 > 0 && !visE2[curE2 - bw2] && isBgE2(curE2 - bw2)) { visE2[curE2 - bw2] = 1; stackE2.push(curE2 - bw2); }
      if (cyE2 < bh2 - 1 && !visE2[curE2 + bw2] && isBgE2(curE2 + bw2)) { visE2[curE2 + bw2] = 1; stackE2.push(curE2 + bw2); }
    }
    const cIdE2 = ctx.getImageData(bx0, by0, bw2, bh2), cdE2 = cIdE2.data;
    let touchedE2 = false;
    for (let viE2 = 0; viE2 < visE2.length; viE2++) {
      if (!visE2[viE2]) continue;
      const siE2 = viE2 * 4;
      cdE2[siE2] = sdE2[siE2]; cdE2[siE2 + 1] = sdE2[siE2 + 1]; cdE2[siE2 + 2] = sdE2[siE2 + 2]; cdE2[siE2 + 3] = sdE2[siE2 + 3]; touchedE2 = true;
    }
    if (touchedE2) ctx.putImageData(cIdE2, bx0, by0);
  } catch (e) { /* optional */ }
}

export function eraseGlow(canvas, ctx, src, rx, ry, rw, rh, ell, fillRgb) {
  const fc = fillRgb;
  rx = clamp(Math.round(rx), 0, canvas.width - 1); ry = clamp(Math.round(ry), 0, canvas.height - 1);
  rw = clamp(Math.round(rw), 1, canvas.width - rx); rh = clamp(Math.round(rh), 1, canvas.height - ry);
  const id = ctx.getImageData(rx, ry, rw, rh), dd = id.data;
  let sAll = null;
  try { sAll = src.canvas.getContext("2d").getImageData(0, 0, src.canvas.width, src.canvas.height).data; } catch (e) { /* flat fill */ }
  const shY = Math.round(rh * 0.85);
  const isSkinLikeWide = (r, g, b, ref) => {
    if (!ref) return false;
    const nl = Math.sqrt(r * r + g * g + b * b), nr = Math.sqrt(ref.r * ref.r + ref.g * ref.g + ref.b * ref.b);
    if (!nl || !nr) return false;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b, lumRef = 0.299 * ref.r + 0.587 * ref.g + 0.114 * ref.b;
    const satP = Math.max(r, g, b) - Math.min(r, g, b), satR = Math.max(ref.r, ref.g, ref.b) - Math.min(ref.r, ref.g, ref.b);
    return (r * ref.r + g * ref.g + b * ref.b) / (nl * nr) > 0.985 && lum > lumRef * 0.45 && lum < lumRef * 2.3 && satP <= satR * 1.25 + 12;
  };
  for (let i2 = 0; i2 < dd.length; i2 += 4) {
    if (dd[i2 + 3] < 10) continue;
    if (ell) {
      const pn = i2 / 4, px = rx + (pn % rw), py = ry + Math.floor(pn / rw);
      const ex = (px - ell.cx) / ell.rx, ey = (py - ell.cy) / ell.ry;
      if (ex * ex + ey * ey > 1) continue;
    }
    const r = dd[i2], g = dd[i2 + 1], b = dd[i2 + 2];
    const lum2 = 0.299 * r + 0.587 * g + 0.114 * b;
    const mx2 = Math.max(r, g, b), mn2 = Math.min(r, g, b);
    if (((lum2 > 120 && (r > g + 30 || mx2 - mn2 > 40)) || lum2 > 205) && !isSkinLikeWide(r, g, b, fc)) {
      let er = fc.r, eg = fc.g, eb2 = fc.b;
      if (sAll) {
        const pn2 = i2 / 4, px2 = rx + (pn2 % rw), py2 = ry + Math.floor(pn2 / rw) + shY;
        if (py2 >= 0 && py2 < src.canvas.height && px2 >= 0 && px2 < src.canvas.width) {
          const si3 = (py2 * src.canvas.width + px2) * 4;
          if (sAll[si3 + 3] >= 10) {
            const sr3 = sAll[si3], sg3 = sAll[si3 + 1], sb3 = sAll[si3 + 2];
            const sl3 = 0.299 * sr3 + 0.587 * sg3 + 0.114 * sb3;
            const sm3 = Math.max(sr3, sg3, sb3) - Math.min(sr3, sg3, sb3);
            if (!((sl3 > 120 && (sr3 > sg3 + 30 || sm3 > 40)) || sl3 > 175)) {
              er = Math.round(fc.r + clamp((sr3 - fc.r) * 0.55, -18, 18));
              eg = Math.round(fc.g + clamp((sg3 - fc.g) * 0.55, -18, 18));
              eb2 = Math.round(fc.b + clamp((sb3 - fc.b) * 0.55, -18, 18));
            }
          }
        }
      }
      dd[i2] = er; dd[i2 + 1] = eg; dd[i2 + 2] = eb2;
    }
  }
  ctx.putImageData(id, rx, ry);
}