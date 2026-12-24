// Клин века по фактическому белку (большой тёмный зрачок без пары).
// Порт v241: R194 (зелёная кожа не белок; надёжные столбцы строго по белку;
// бровь выше белка не красится; краевые столбцы без белка — кожу не трогаем),
// R214 (компоненты целиком ниже бокса отбраковываются + финальный наклон).
// @ts-nocheck
import { clamp } from "../core/num";
import { putPixels137 } from "../core/canvas";
import { sampleMidColor, sampleAvgColor, parseColorToRgb, isSkinLikeWide } from "../core/color";

export function paintEyeWedge(ctx, src, nsEb, mode, lash, isLeftEye) {
  try {
    const W = src.canvas.width, H = src.canvas.height;
    if (!nsEb || nsEb.w < 6 || nsEb.h < 4) return false;
    const sdata = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
    const lumAt = (x, y) => { const i = (y * W + x) * 4; return 0.299 * sdata[i] + 0.587 * sdata[i + 1] + 0.114 * sdata[i + 2]; };
    const satAt = (x, y) => { const i = (y * W + x) * 4; return Math.max(sdata[i], sdata[i + 1], sdata[i + 2]) - Math.min(sdata[i], sdata[i + 1], sdata[i + 2]); };
    const skinRefW = parseColorToRgb(sampleMidColor(src.canvas, { x: nsEb.x, y: clamp(Math.round(nsEb.y + nsEb.h) + 2, 0, H - 1), w: Math.max(1, nsEb.w), h: Math.max(1, Math.round(nsEb.h * 0.9)) }, true)) || parseColorToRgb(sampleAvgColor(src.canvas, { x: nsEb.x, y: clamp(Math.round(nsEb.y + nsEb.h), 0, H - 1), w: Math.max(1, nsEb.w), h: Math.max(1, Math.round(nsEb.h * 0.6)) }));
    const isWhiteAt = (x, y) => {
      const i = (y * W + x) * 4;
      if (sdata[i + 3] < 10) return false;
      const l = lumAt(x, y);
      if (l <= 215 && satAt(x, y) >= 28 && sdata[i] > sdata[i + 1] + 8 && skinRefW && isSkinLikeWide(sdata[i], sdata[i + 1], sdata[i + 2], skinRefW)) return false;
      // R194: жёлто-зелёный блик кожи — не белок.
      if (l <= 215 && l >= 140 && sdata[i + 1] > sdata[i] + 12 && sdata[i + 1] > sdata[i + 2] + 4 && satAt(x, y) > 26 && skinRefW && isSkinLikeWide(sdata[i], sdata[i + 1], sdata[i + 2], skinRefW)) return false;
      return l >= 178 && satAt(x, y) <= 48 && !(sdata[i + 1] > sdata[i] + 22 && sdata[i + 1] > sdata[i + 2] + 12);
    };
    const isSkinAt = (x, y) => {
      const i = (y * W + x) * 4;
      if (sdata[i + 3] < 10) return false;
      const l = lumAt(x, y);
      return sdata[i + 1] > sdata[i] + 12 && l > 85 && l < 215 && satAt(x, y) > 28;
    };
    const wx0 = clamp(Math.round(nsEb.x - nsEb.w * 0.9), 0, W - 1), wx1 = clamp(Math.round(nsEb.x + nsEb.w * 1.9), wx0 + 1, W);
    const wy0 = clamp(Math.round(nsEb.y - nsEb.h * 1.8), 0, H - 1), wy1 = clamp(Math.round(nsEb.y + nsEb.h * 2.2), wy0 + 1, H);
    const ww = wx1 - wx0, wh = wy1 - wy0;
    if (ww < 8 || wh < 6) return false;
    const seen = new Uint8Array(ww * wh), comps = [];
    for (let syi = 0; syi < wh; syi++) for (let sxi = 0; sxi < ww; sxi++) {
      const sidx = syi * ww + sxi;
      if (seen[sidx] || !isWhiteAt(wx0 + sxi, wy0 + syi)) continue;
      const stack = [sidx]; seen[sidx] = 1;
      const pix = [];
      let mnx = sxi, mxx = sxi, mny = syi, mxy = syi, sumx = 0, sumy = 0;
      while (stack.length) {
        const cur = stack.pop(), cxx = cur % ww, cyy = Math.floor(cur / ww);
        pix.push(cur); sumx += wx0 + cxx; sumy += wy0 + cyy;
        if (cxx < mnx) mnx = cxx; if (cxx > mxx) mxx = cxx; if (cyy < mny) mny = cyy; if (cyy > mxy) mxy = cyy;
        for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++) {
          if (!ddx && !ddy) continue;
          const nnx = cxx + ddx, nny = cyy + ddy;
          if (nnx < 0 || nnx >= ww || nny < 0 || nny >= wh) continue;
          const ni = nny * ww + nnx;
          if (!seen[ni] && isWhiteAt(wx0 + nnx, wy0 + nny)) { seen[ni] = 1; stack.push(ni); }
        }
      }
      comps.push({ pix, n: pix.length, x0: wx0 + mnx, x1: wx0 + mxx, y0: wy0 + mny, y1: wy0 + mxy, cx: sumx / pix.length, cy: sumy / pix.length });
    }
    const keep = comps.filter((c) => {
      if (!(c.y1 >= nsEb.y + nsEb.h * 0.3)) return false;
      // R214: белок не начинается ниже нижнего края бокса +5% (блики щеки).
      if (!(c.y0 <= nsEb.y + nsEb.h * 1.05)) return false;
      if (!(c.n >= 6 && c.cx >= nsEb.x - nsEb.w * 0.4 && c.cx <= nsEb.x + nsEb.w * 1.4 && c.cy >= nsEb.y - nsEb.h * 0.6 && c.cy <= nsEb.y + nsEb.h * 1.6
        && c.x1 >= nsEb.x - nsEb.w * 0.35 && c.x0 <= nsEb.x + nsEb.w * 1.35 && c.y1 >= nsEb.y - nsEb.h * 0.6 && c.y0 <= nsEb.y + nsEb.h * 1.6)) return false;
      let inN = 0;
      for (let pi2 = 0; pi2 < c.pix.length; pi2++) {
        const pxp = wx0 + (c.pix[pi2] % ww), pyp = wy0 + Math.floor(c.pix[pi2] / ww);
        if (pxp >= nsEb.x - nsEb.w * (isLeftEye ? 1.55 : 0.15) && pxp <= nsEb.x + nsEb.w * (isLeftEye ? 1.15 : 1.55) && pyp >= nsEb.y - nsEb.h * 0.3 && pyp <= nsEb.y + nsEb.h * 1.3) inN++;
      }
      return inN >= c.n * 0.25;
    });
    const whiteTotal = keep.reduce((a, c) => a + c.n, 0);
    if (!keep.length || whiteTotal < 25) return false;
    const colWhite = {};
    keep.forEach((c) => {
      c.pix.forEach((p) => {
        const x = wx0 + (p % ww), y = wy0 + Math.floor(p / ww);
        if (!colWhite[x]) colWhite[x] = { top: y, bot: y };
        else { if (y < colWhite[x].top) colWhite[x].top = y; if (y > colWhite[x].bot) colWhite[x].bot = y; }
      });
    });
    const wxs = Object.keys(colWhite).map(Number).sort((a, b) => a - b);
    if (wxs.length < 6) return false;
    const wMinX = wxs[0], wMaxX = wxs[wxs.length - 1], wW = wMaxX - wMinX + 1;
    if (wW < 8 || wW > nsEb.w * 2.4 + 8) return false;
    const medOf = (arr) => { const a = arr.slice().sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; };
    const colTop = {}, colBot = {};
    wxs.forEach((x) => {
      const tops = [], bots = [];
      for (let d = -2; d <= 2; d++) if (colWhite[x + d]) { tops.push(colWhite[x + d].top); bots.push(colWhite[x + d].bot); }
      colTop[x] = medOf(tops); colBot[x] = medOf(bots);
    });
    const wedgeTopAt = (x) => colTop[x] - clamp((colBot[x] - colTop[x] + 1) * 0.85, 2.5, nsEb.h * 0.9);
    const topRawW = {};
    wxs.forEach((x) => { topRawW[x] = wedgeTopAt(x); });
    const topSmoothMapW = {};
    (function () {
      const arr = wxs.map((x) => {
        let m = Infinity;
        for (let d = -8; d <= 8; d++) if (topRawW[x + d] !== undefined && topRawW[x + d] < m) m = topRawW[x + d];
        return m === Infinity ? topRawW[x] : m;
      });
      for (let i = 1; i < arr.length; i++) { const lim = 1.5 * Math.max(1, wxs[i] - wxs[i - 1]); arr[i] = clamp(arr[i], arr[i - 1] - lim, arr[i - 1] + lim); }
      for (let j = arr.length - 2; j >= 0; j--) { const lim2 = 1.5 * Math.max(1, wxs[j + 1] - wxs[j]); arr[j] = clamp(arr[j], arr[j + 1] - lim2, arr[j + 1] + lim2); }
      (function () {
        const relW = wxs.map((x) => (colBot[x] - colTop[x] + 1) > 3);
        if (!relW.some(Boolean)) return;
        for (let i2 = 0; i2 < wxs.length; i2++) {
          if (relW[i2]) continue;
          let bestV = null, bestD = 1e9;
          for (let j2 = 0; j2 < wxs.length; j2++) {
            if (!relW[j2]) continue;
            const dd2 = Math.abs(wxs[j2] - wxs[i2]);
            if (dd2 < bestD) { bestD = dd2; bestV = arr[j2]; }
          }
          if (bestV !== null) arr[i2] = bestV;
        }
      })();
      (function () {
        let maxHW129 = 0;
        wxs.forEach((x) => { const hhW129 = colBot[x] - colTop[x] + 1; if (hhW129 > maxHW129) maxHW129 = hhW129; });
        let minTopW129 = Infinity;
        arr.forEach((v) => { if (v < minTopW129) minTopW129 = v; });
        if (!isFinite(minTopW129) || maxHW129 <= 0) return;
        for (let i3 = 0; i3 < wxs.length; i3++) {
          const hhW3 = colBot[wxs[i3]] - colTop[wxs[i3]] + 1;
          if (hhW3 < maxHW129 * 0.6) arr[i3] = Math.min(arr[i3], minTopW129 + 3);
        }
      })();
      // R214: финальный наклон ПОСЛЕ подтягивания R129 (иначе горб на стыке).
      for (let i4 = 1; i4 < arr.length; i4++) { const lim4 = 1.5 * Math.max(1, wxs[i4] - wxs[i4 - 1]); arr[i4] = clamp(arr[i4], arr[i4 - 1] - lim4, arr[i4 - 1] + lim4); }
      for (let j4 = arr.length - 2; j4 >= 0; j4--) { const lim4b = 1.5 * Math.max(1, wxs[j4 + 1] - wxs[j4]); arr[j4] = clamp(arr[j4], arr[j4 + 1] - lim4b, arr[j4 + 1] + lim4b); }
      wxs.forEach((x, i) => { topSmoothMapW[x] = arr[i]; });
    })();
    const wedgeTopSmooth = (x) => (topSmoothMapW[x] !== undefined ? topSmoothMapW[x] : wedgeTopAt(x));
    const botSmoothW = (x) => {
      const arr = [];
      for (let d = -4; d <= 4; d++) if (colBot[x + d] !== undefined) arr.push(colBot[x + d]);
      return arr.length ? medOf(arr) : colBot[x];
    };
    const edgeSlope = (map, xs, fromStart) => {
      const n = Math.min(5, xs.length), a = fromStart ? xs[0] : xs[xs.length - n], b = fromStart ? xs[n - 1] : xs[xs.length - 1];
      if (b - a < 1) return 0;
      return (map(b) - map(a)) / (b - a);
    };
    const slopeTopL = clamp(edgeSlope(wedgeTopSmooth, wxs, true), -0.35, 0.35), slopeTopR = clamp(edgeSlope(wedgeTopSmooth, wxs, false), -0.35, 0.35);
    const slopeBotL = clamp(edgeSlope(botSmoothW, wxs, true), -0.35, 0.35), slopeBotR = clamp(edgeSlope(botSmoothW, wxs, false), -0.35, 0.35);
    let clampTopMin = Math.min.apply(null, wxs.map(wedgeTopSmooth)) - 1;
    clampTopMin = Math.max(clampTopMin, nsEb.y - nsEb.h * 0.05);
    const medBotW = medOf(wxs.map(botSmoothW));
    // R194: верх настоящего белка и высота надёжного столбца.
    const wTopGlob194 = Math.min.apply(null, wxs.map((x) => colTop[x]));
    let maxWhiteH194 = 0;
    wxs.forEach((x) => { const hh = colWhite[x].bot - colWhite[x].top + 1; if (hh > maxWhiteH194) maxWhiteH194 = hh; });
    const clampBotMax = Math.min(Math.max.apply(null, wxs.map(botSmoothW)), medBotW + 6) + 1;
    if (medBotW < nsEb.y + nsEb.h * 0.55) return false;
    const extL = clamp(Math.round(wW * 1.4), 6, Math.round(nsEb.w * (isLeftEye ? 1.7 : 1.15)));
    const extR = clamp(Math.round(wW * 1.4), 6, Math.round(nsEb.w * (isLeftEye ? 1.15 : 1.7)));
    const cMinX = Math.max(wx0, Math.round(nsEb.x - nsEb.w * (isLeftEye ? 0.9 : 0.55)), wMinX - extL);
    const cMaxX = Math.min(wx1 - 1, Math.round(nsEb.x + nsEb.w * (isLeftEye ? 1.55 : 1.9)), wMaxX + extR);
    if (cMaxX - cMinX + 1 < 8) return false;
    let cols = [];
    for (let cxq = cMinX; cxq <= cMaxX; cxq++) {
      let top, bot;
      const hasW = !!colWhite[cxq];
      if (hasW) { top = wedgeTopSmooth(cxq); bot = Math.max(botSmoothW(cxq), colWhite[cxq].bot) + (mode === "closed" ? 2 : 0); }
      else {
        let lColW = null, rColW = null;
        for (let qw2 = 0; qw2 < wxs.length; qw2++) { if (wxs[qw2] < cxq) lColW = wxs[qw2]; else if (wxs[qw2] > cxq && rColW === null) rColW = wxs[qw2]; }
        if (lColW !== null && rColW !== null) {
          const tInt = (cxq - lColW) / Math.max(1, rColW - lColW);
          top = wedgeTopSmooth(lColW) + (wedgeTopSmooth(rColW) - wedgeTopSmooth(lColW)) * tInt;
          bot = botSmoothW(lColW) + (botSmoothW(rColW) - botSmoothW(lColW)) * tInt;
        } else if (cxq < wMinX) { top = wedgeTopSmooth(wMinX) + slopeTopL * (cxq - wMinX); bot = botSmoothW(wMinX) + slopeBotL * (cxq - wMinX); }
        else { top = wedgeTopSmooth(wMaxX) + slopeTopR * (cxq - wMaxX); bot = botSmoothW(wMaxX) + slopeBotR * (cxq - wMaxX); }
      }
      top = clamp(top, Math.max(wy0, clampTopMin), H - 1);
      bot = clamp(bot, top + 2, Math.min(wy1 - 1, clampBotMax + (hasW ? 0 : 3)));
      if (bot - top + 1 > nsEb.h * 2.0 + 4) continue;
      if (!hasW) {
        const anchCyQ = (top + bot) / 2, bandHQ = Math.max(1, bot - top);
        const isExtQ = cxq < wMinX || cxq > wMaxX;
        let segTopQ = -1, segBotQ = -1, bestDistQ = 1e9;
        const yy0Q = Math.max(wy0, Math.round(clampTopMin - 2)), yy1Q = Math.min(wy1 - 1, Math.round(clampBotMax + nsEb.h * 0.5));
        let yyQ = yy0Q;
        while (yyQ <= yy1Q) {
          if (lumAt(cxq, yyQ) < 95) {
            const saQ = yyQ;
            let sbQ = yyQ, gapQ = 0;
            yyQ++;
            while (yyQ <= yy1Q && gapQ <= 2) { if (lumAt(cxq, yyQ) < 95) { sbQ = yyQ; gapQ = 0; } else gapQ++; yyQ++; }
            const scyQ = (saQ + sbQ) / 2;
            if ((isExtQ ? sbQ >= top + bandHQ * 0.25 : sbQ >= anchCyQ + bandHQ * 0.25) && saQ <= bot - 1 && saQ <= top + bandHQ * (isExtQ ? 0.65 : 0.4)) {
              const distQ = Math.abs(scyQ - anchCyQ);
              if (distQ < bestDistQ) { bestDistQ = distQ; segTopQ = saQ; segBotQ = sbQ; }
            }
            yyQ = sbQ + 1;
          } else yyQ++;
        }
        if (segTopQ < 0) continue;
        if (segBotQ - segTopQ + 1 > bandHQ * 1.45) continue;
        if (!isExtQ) { top = segTopQ; bot = segBotQ; }
        if (bot - top < 1) continue;
      }
      cols.push({ x: cxq, top, bot, hasW });
    }
    const colSetW = {};
    cols.forEach((c) => { colSetW[c.x] = c; });
    let llW = wMinX, missLW = 0, lastLW = wMinX;
    const allowLW = isLeftEye ? 4 : 0;
    while (llW - 1 >= cMinX) { llW--; if (colSetW[llW]) { lastLW = llW; missLW = 0; } else if (++missLW > allowLW) break; }
    llW = lastLW;
    let rrW = wMaxX, missRW = 0, lastRW = wMaxX;
    const allowRW = isLeftEye ? 0 : 4;
    while (rrW + 1 <= cMaxX) { rrW++; if (colSetW[rrW]) { lastRW = rrW; missRW = 0; } else if (++missRW > allowRW) break; }
    rrW = lastRW;
    const innerCapR_W = isLeftEye ? Math.round(nsEb.x + nsEb.w * 1.02) : W;
    const innerCapL_W = !isLeftEye ? Math.round(nsEb.x - nsEb.w * 0.02) : -1;
    cols = cols.filter((c) => {
      if (c.x < llW || c.x > rrW) return false;
      if (!c.hasW && (c.x > innerCapR_W || c.x < innerCapL_W)) return false;
      return true;
    });
    if (cols.length >= 2) {
      const byXW = {};
      cols.forEach((c) => { byXW[c.x] = c; });
      const filledW = [];
      for (let fxW = cols[0].x; fxW <= cols[cols.length - 1].x; fxW++) {
        if (byXW[fxW]) { filledW.push(byXW[fxW]); continue; }
        let lxW = null, rxW = null;
        for (let qqW = fxW - 1; qqW >= cols[0].x; qqW--) if (byXW[qqW]) { lxW = qqW; break; }
        for (let qqW = fxW + 1; qqW <= cols[cols.length - 1].x; qqW++) if (byXW[qqW]) { rxW = qqW; break; }
        if (lxW === null || rxW === null) continue;
        const ttW = (fxW - lxW) / Math.max(1, rxW - lxW);
        filledW.push({ x: fxW, top: byXW[lxW].top + (byXW[rxW].top - byXW[lxW].top) * ttW, bot: byXW[lxW].bot + (byXW[rxW].bot - byXW[lxW].bot) * ttW, hasW: false });
      }
      cols = filledW;
    }
    if (cols.length < 8) return false;
    const medBotAll = medOf(cols.map((c) => c.bot));
    const refSpanW = Math.max(2, cMaxX - cMinX + 1), refX0 = cMinX + Math.round(refSpanW * 0.25);
    let refSkin = parseColorToRgb(sampleMidColor(src.canvas, { x: refX0, y: clamp(Math.round(medBotAll + 2), 0, H - 1), w: Math.max(2, Math.round(refSpanW * 0.5)), h: Math.max(2, Math.round(nsEb.h * 0.6)) }, true)) || parseColorToRgb(sampleAvgColor(src.canvas, { x: refX0, y: clamp(Math.round(medBotAll + 2), 0, H - 1), w: Math.max(2, Math.round(refSpanW * 0.5)), h: Math.max(2, Math.round(nsEb.h * 0.6)) }));
    if (!refSkin) refSkin = parseColorToRgb(sampleAvgColor(src.canvas, nsEb)) || { r: 130, g: 160, b: 95 };
    const distSkin = (x, y) => {
      const i = (y * W + x) * 4;
      const dr = sdata[i] - refSkin.r, dg = sdata[i + 1] - refSkin.g, db = sdata[i + 2] - refSkin.b;
      return Math.sqrt(dr * dr + dg * dg + db * db);
    };
    const orderOkSkin = (x, y) => {
      const i = (y * W + x) * 4, dA = refSkin.r - refSkin.g, dB = refSkin.g - refSkin.b;
      if (Math.abs(dA) >= 12 && (sdata[i] - sdata[i + 1]) * dA < 0) return false;
      if (Math.abs(dB) >= 12 && (sdata[i + 1] - sdata[i + 2]) * dB < 0) return false;
      return true;
    };
    const pickSkinBelow = (x, bot, y) => {
      const ideal = bot + 2 + (bot - y);
      if (ideal >= bot + 2 && ideal < H && sdata[(ideal * W + x) * 4 + 3] >= 10 && lumAt(x, ideal) >= 75 && distSkin(x, ideal) < 45 && orderOkSkin(x, ideal)) {
        const ii3 = (ideal * W + x) * 4;
        return [sdata[ii3], sdata[ii3 + 1], sdata[ii3 + 2]];
      }
      let best = null, bestScore = 1e9;
      for (let off = 0; off <= 48; off++) {
        const cands = off === 0 ? [ideal] : [ideal - off, ideal + off];
        for (let ci = 0; ci < cands.length; ci++) {
          const yy2 = cands[ci];
          if (yy2 < bot + 2 || yy2 >= H) continue;
          if (sdata[(yy2 * W + x) * 4 + 3] < 10) continue;
          if (lumAt(x, yy2) < 75 || distSkin(x, yy2) >= 70 || !orderOkSkin(x, yy2)) continue;
          const sc = distSkin(x, yy2) + off * 2;
          if (sc < bestScore) { bestScore = sc; best = yy2; }
          if (off > 10 && best !== null && bestScore < 55) return [sdata[(best * W + x) * 4], sdata[(best * W + x) * 4 + 1], sdata[(best * W + x) * 4 + 2]];
        }
        if (best !== null && off >= 6 && bestScore < 55) break;
      }
      if (best !== null) { const bi = (best * W + x) * 4; return [sdata[bi], sdata[bi + 1], sdata[bi + 2]]; }
      return [refSkin.r, refSkin.g, refSkin.b];
    };
    const lashRgb = parseColorToRgb(lash) || { r: 25, g: 25, b: 25 };
    const cdata = ctx.getImageData(0, 0, W, H).data;
    let painted = 0;
    const halfMode = mode !== "closed";
    cols.forEach((col) => {
      const x = col.x;
      let top = Math.round(col.top), bot = Math.round(col.bot);
      // R194: надёжный столбец белка — полоса ровно по белку (−3/+3), не lift.
      if (col.hasW && colWhite[x] && (colWhite[x].bot - colWhite[x].top + 1) >= Math.max(5, maxWhiteH194 * 0.45)) {
        top = Math.max(top, Math.round(colTop[x]) - 3);
        bot = Math.min(bot, Math.round(colBot[x]) + 3);
      }
      const extCol194 = !col.hasW && (x < wMinX || x > wMaxX);
      if (bot - top < 2) return;
      let lineY = halfMode ? Math.round(top + (bot - top) * 0.58) : bot;
      const outerEdgeCol130 = isLeftEye ? (x <= wMinX + 3) : (x >= wMaxX - 3);
      if (halfMode && outerEdgeCol130) lineY = bot;
      for (let y = top; y <= lineY; y++) {
        if (isSkinAt(x, y) && !isWhiteAt(x, y) && distSkin(x, y) < 55) continue; // R194: 35→55
        if (extCol194 && isSkinAt(x, y)) continue; // R194: краевой столбец — кожу не красим
        if (y < wTopGlob194 - 2 && lumAt(x, y) < 95 && satAt(x, y) < 48) continue; // R194: бровь выше белка
        const sk = pickSkinBelow(x, bot, y);
        const ii = (y * W + x) * 4;
        cdata[ii] = sk[0]; cdata[ii + 1] = sk[1]; cdata[ii + 2] = sk[2]; cdata[ii + 3] = 255;
        painted++;
      }
      if (halfMode && bot - top >= 5) {
        const yl = lineY + 1;
        if (yl <= bot) {
          const sack = yl + ((bot - top) >= 12 ? 1 : 0);
          for (let ly2 = yl; ly2 <= Math.min(sack, bot); ly2++) {
            const li2 = (ly2 * W + x) * 4;
            cdata[li2] = lashRgb.r; cdata[li2 + 1] = lashRgb.g; cdata[li2 + 2] = lashRgb.b; cdata[li2 + 3] = 255;
          }
        }
      }
    });
    if (!halfMode) {
      const botByX103 = {};
      cols.forEach((c103) => { botByX103[c103.x] = Math.round(c103.bot); });
      cols.forEach((col103) => {
        const x103 = col103.x, bot103 = botByX103[x103];
        const yMax103 = Math.min(H - 1, bot103 + Math.ceil(nsEb.h * 0.4));
        for (let y103 = bot103 + 1; y103 <= yMax103; y103++) {
          if (!(lumAt(x103, y103) >= 165 && satAt(x103, y103) <= 75)) continue;
          if (isSkinAt(x103, y103) && distSkin(x103, y103) < 55) continue; // R194: блик кожи — не капелька белка
          const sk103 = pickSkinBelow(x103, bot103, y103);
          const ii103 = (y103 * W + x103) * 4;
          cdata[ii103] = sk103[0]; cdata[ii103 + 1] = sk103[1]; cdata[ii103 + 2] = sk103[2]; cdata[ii103 + 3] = 255;
          painted++;
        }
      });
    }
    if (painted < 20) return false;
    putPixels137(ctx, cdata, W, H);
    return true;
  } catch (e) { return false; }
}