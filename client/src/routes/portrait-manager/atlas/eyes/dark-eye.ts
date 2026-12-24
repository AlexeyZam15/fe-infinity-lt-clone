// Тёмный глаз без белка (R198–202, R210, R214): нахождение эрозией тёмного
// пятна + эллипс по семени; веко красит само пятно (lum<105) кожей лоб→щека
// с тенью складки, фактурой оригинала и тёмным швом ресниц. Запасной путь —
// глазница по перекрытию с ns-боксом (R199б/200), если семя не нашлось.
// @ts-nocheck
import { clamp } from "../core/num";
import { sampleAvgColor, parseColorToRgb } from "../core/color";

const lumOf = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

function statsOver(sd, SW, SH, box) {
  let n = 0, white = 0, dark165 = 0, dark85 = 0;
  for (let gy = Math.floor(box.y); gy < box.y + box.h; gy++) for (let gx = Math.floor(box.x); gx < box.x + box.w; gx++) {
    if (gx < 0 || gy < 0 || gx >= SW || gy >= SH) continue;
    const gp = (gy * SW + gx) * 4;
    if (sd[gp + 3] < 10) continue;
    n++;
    const r = sd[gp], g = sd[gp + 1], b = sd[gp + 2];
    const l = lumOf(r, g, b);
    const s = Math.max(r, g, b) - Math.min(r, g, b);
    if (l >= 178 && s <= 48 && !(g > r + 22 && g > b + 12)) white++;
    if (l < 165) dark165++;
    if (l < 85) dark85++;
  }
  return { n, white, dark165, dark85 };
}

/** R202: эрозия ×5 маски lum<80 → семя у якоря → эллипс; px пятна lum<105. */
export function findDarkEye202(src, nsEb, eb) {
  try {
    const SW = src.canvas.width, SH = src.canvas.height;
    const sd = src.canvas.getContext("2d").getImageData(0, 0, SW, SH).data;
    const st = statsOver(sd, SW, SH, eb);
    if (!(st.n >= 80 && st.white < 10 && st.dark165 > st.n * 0.5 && st.dark85 < st.n * 0.12)) return null;
    const lum = (x, y) => { const p = (y * SW + x) * 4; return sd[p + 3] < 10 ? 999 : lumOf(sd[p], sd[p + 1], sd[p + 2]); };
    const wx0 = clamp(Math.round(nsEb.x - nsEb.w * 2.6 - 12), 0, SW - 1), wx1 = clamp(Math.round(nsEb.x + nsEb.w * 2.6 + 12), wx0 + 1, SW);
    const wy0 = clamp(Math.round(nsEb.y - nsEb.h * 1.7 - 10), 0, SH - 1), wy1 = clamp(Math.round(nsEb.y + nsEb.h * 1.7 + 10), wy0 + 1, SH);
    const ww = wx1 - wx0, wh = wy1 - wy0;
    const mask0 = new Uint8Array(ww * wh);
    for (let fy = 0; fy < wh; fy++) for (let fx = 0; fx < ww; fx++) mask0[fy * ww + fx] = lum(wx0 + fx, wy0 + fy) < 80 ? 1 : 0;
    const anchorX = nsEb.x + nsEb.w / 2 - nsEb.w * 0.8, anchorY = nsEb.y + nsEb.h / 2 - nsEb.h * 0.6;
    let seed = null;
    for (let iter = 5; iter >= 3 && !seed; iter--) {
      let er = mask0;
      for (let it = 0; it < iter; it++) {
        const nx = new Uint8Array(ww * wh);
        for (let ey = 0; ey < wh; ey++) for (let ex = 0; ex < ww; ex++) {
          let ok = true;
          for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) {
            const X = ex + dx, Y = ey + dy;
            if (X < 0 || Y < 0 || X >= ww || Y >= wh || !er[Y * ww + X]) { ok = false; break; }
          }
          nx[ey * ww + ex] = ok ? 1 : 0;
        }
        er = nx;
      }
      const seen = new Uint8Array(ww * wh);
      let bestD = 1e18;
      for (let fy = 0; fy < wh; fy++) for (let fx = 0; fx < ww; fx++) {
        const fi = fy * ww + fx;
        if (seen[fi] || !er[fi]) continue;
        const stk = [fi]; seen[fi] = 1;
        let fn = 0, mnx = fx, mxx = fx, mny = fy, mxy = fy, sx = 0, sy = 0;
        while (stk.length) {
          const cur = stk.pop(), cx = cur % ww, cy = Math.floor(cur / ww);
          fn++; sx += wx0 + cx; sy += wy0 + cy;
          if (cx < mnx) mnx = cx; if (cx > mxx) mxx = cx;
          if (cy < mny) mny = cy; if (cy > mxy) mxy = cy;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const X = cx + dx, Y = cy + dy;
            if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue;
            const ni = Y * ww + X;
            if (seen[ni] || !er[ni]) continue;
            seen[ni] = 1; stk.push(ni);
          }
        }
        if (fn < 25) continue;
        const d = Math.abs(sx / fn - anchorX) + Math.abs(sy / fn - anchorY) * 1.5;
        if (d < bestD) { bestD = d; seed = { x0: wx0 + mnx, y0: wy0 + mny, x1: wx0 + mxx, y1: wy0 + mxy }; }
      }
    }
    if (!seed) return null;
    const sW = seed.x1 - seed.x0 + 1, sH = seed.y1 - seed.y0 + 1;
    if (sW < 8 || sH < 6) return null;
    const ecx = (seed.x0 + seed.x1 + 1) / 2, ecy = (seed.y0 + seed.y1 + 1) / 2;
    const erx = Math.min(nsEb.w * 2.4 + 18, sW * 0.54 + 8), ery = Math.min(nsEb.h * 2.2 + 14, sH * 0.54 + 7);
    const pix = [];
    const bx0 = Math.floor(ecx - erx), bx1 = Math.ceil(ecx + erx), by0 = Math.floor(ecy - ery), by1 = Math.ceil(ecy + ery);
    for (let py = by0; py <= by1; py++) for (let px = bx0; px <= bx1; px++) {
      if (px < 0 || py < 0 || px >= SW || py >= SH) continue;
      const ex = (px + 0.5 - ecx) / erx, ey = (py + 0.5 - ecy) / ery;
      if (ex * ex + ey * ey > 1) continue;
      if (lum(px, py) >= 105) continue; // R202б: серый низ пятна тоже краска
      pix.push([px, py]);
    }
    if (pix.length < 80) return null;
    return {
      eb: { x: Math.max(0, ecx - erx), y: Math.max(0, ecy - ery), w: erx * 2, h: ery * 2 },
      ns: { x: Math.max(0, ecx - nsEb.w / 2), y: Math.max(0, ecy - nsEb.h / 2), w: nsEb.w, h: nsEb.h },
      dark: {
        cx: ecx, cy: ecy, rx: erx, ry: ery, pix,
        box: { x0: Math.max(0, ecx - erx), y0: Math.max(0, ecy - ery), x1: Math.min(SW - 1, ecx + erx), y1: Math.min(SH - 1, ecy + ery) },
      },
    };
  } catch (e) { return null; }
}

/**
 * Веко тёмного глаза. gated=true — гейт сработал (глаз обработан этим путём,
 * даже если краска не легла); ok=true — краска легла; extra193 — зона клипа.
 */
export function paintDarkEye(canvas, ctx, src, eb, nsEb, mode, dark202, skinTopRgb, isLeftEye) {
  try {
    const SW = src.canvas.width, SH = src.canvas.height;
    const sd = src.canvas.getContext("2d").getImageData(0, 0, SW, SH).data;
    const st = statsOver(sd, SW, SH, eb);
    if (!(st.n >= 80 && st.white < 10 && st.dark165 > st.n * 0.5 && (st.dark85 < st.n * 0.12 || st.dark85 > st.n * 0.28))) return { gated: false, ok: false };
    const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const dd = id.data;
    let ecx = nsEb.x + nsEb.w / 2, ecy = nsEb.y + nsEb.h * 0.56;
    let erx = nsEb.w * 0.95, ery = nsEb.h * 0.60;
    const ink = { r: 26, g: 24, b: 20 };
    let bestG = null, extra193 = null;
    let sockX0 = 0, sockX1 = 0, sockY0 = 0, sockY1 = 0;
    let wx0 = 0, wy0 = 0, ww = 1;
    const lumAt = (x, y) => { const p = (y * SW + x) * 4; return sd[p + 3] < 10 ? 999 : lumOf(sd[p], sd[p + 1], sd[p + 2]); };
    if (dark202 && dark202.pix && dark202.pix.length >= 80) {
      bestG = { x0: dark202.box.x0, x1: dark202.box.x1, y0: dark202.box.y0, y1: dark202.box.y1, pix: dark202.pix, abs202: true };
      ecx = dark202.cx; ecy = dark202.cy; erx = dark202.rx; ery = dark202.ry;
      sockX0 = Math.floor(dark202.box.x0); sockX1 = Math.ceil(dark202.box.x1);
      sockY0 = Math.floor(dark202.box.y0); sockY1 = Math.ceil(dark202.box.y1);
      extra193 = { x0: dark202.box.x0 - dark202.rx * 0.18, y0: dark202.box.y0 - dark202.ry * 0.22, x1: dark202.box.x1 + dark202.rx * 0.18, y1: dark202.box.y1 + dark202.ry * 0.30 };
    } else {
      // R199б/200: глазница = тёмная компонента с перекрытием ns по обеим осям.
      wx0 = clamp(Math.floor(nsEb.x - nsEb.w * 0.9), 0, canvas.width - 1);
      const wx1 = clamp(Math.ceil(nsEb.x + nsEb.w * 1.9), wx0 + 1, canvas.width);
      wy0 = clamp(Math.floor(nsEb.y - nsEb.h * 0.9), 0, canvas.height - 1);
      const wy1 = clamp(Math.ceil(nsEb.y + nsEb.h * 1.9), wy0 + 1, canvas.height);
      ww = wx1 - wx0; const wh = wy1 - wy0;
      const seen = new Uint8Array(ww * wh);
      const nscx = nsEb.x + nsEb.w / 2, nscy = nsEb.y + nsEb.h / 2;
      let sock = null, sockD = 1e18;
      for (let gy = 0; gy < wh; gy++) for (let gx = 0; gx < ww; gx++) {
        const gidx = gy * ww + gx;
        if (seen[gidx]) continue;
        if (lumAt(wx0 + gx, wy0 + gy) >= 75) { seen[gidx] = 1; continue; }
        const stack = [gidx]; seen[gidx] = 1;
        let gn = 0, mnx = gx, mxx = gx, mny = gy, mxy = gy, sx = 0, sy = 0;
        while (stack.length) {
          const cur = stack.pop(), cx = cur % ww, cy = Math.floor(cur / ww);
          gn++; sx += wx0 + cx; sy += wy0 + cy;
          if (cx < mnx) mnx = cx; if (cx > mxx) mxx = cx;
          if (cy < mny) mny = cy; if (cy > mxy) mxy = cy;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const X = cx + dx, Y = cy + dy;
            if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue;
            const ni = Y * ww + X;
            if (seen[ni]) continue;
            if (lumAt(wx0 + X, wy0 + Y) < 75) { seen[ni] = 1; stack.push(ni); }
          }
        }
        if (gn < 60) continue;
        const x0g = wx0 + mnx, x1g = wx0 + mxx, y0g = wy0 + mny, y1g = wy0 + mxy;
        const vOv = Math.max(0, Math.min(y1g, nsEb.y + nsEb.h) - Math.max(y0g, nsEb.y));
        if (vOv < nsEb.h * 0.45) continue;
        const hOv = Math.max(0, Math.min(x1g, nsEb.x + nsEb.w) - Math.max(x0g, nsEb.x));
        if (hOv < nsEb.w * 0.30) continue; // R199е
        if (x1g - x0g > nsEb.w * 4 + 24 || y1g - y0g > nsEb.h * 4 + 24) continue;
        const d = Math.abs(sx / gn - nscx) + Math.abs(sy / gn - nscy) * 1.5;
        if (d < sockD) { sockD = d; sock = { x0: x0g, x1: x1g, y0: y0g, y1: y1g }; }
      }
      if (sock) {
        const sw = sock.x1 - sock.x0 + 1, sh = sock.y1 - sock.y0 + 1;
        extra193 = { x0: sock.x0 - sw * 0.15, y0: sock.y0 - sh * 0.10, x1: sock.x1 + sw * 0.15, y1: sock.y1 + sh * 0.25 };
        sockX0 = isLeftEye ? Math.round(sock.x0 + sw * 0.08) : Math.round(sock.x0 + sw * 0.06);
        sockX1 = isLeftEye ? Math.round(sock.x0 + sw * 0.84) : Math.round(sock.x0 + sw * 0.85); // R210
        sockY0 = Math.round(sock.y0 + sh * 0.34);
        sockY1 = Math.round(sock.y1 + sh * 0.22); // R200
        let eMinX = 1e9, eMaxX = -1, eMinY = 1e9, eMaxY = -1;
        for (let py = sockY0; py <= sockY1; py++) for (let px = sockX0; px <= sockX1; px++) {
          if (px < wx0 || px >= wx1 || py < wy0 || py >= wy1) continue;
          if (lumAt(px, py) <= 95) continue;
          if (px < eMinX) eMinX = px; if (px > eMaxX) eMaxX = px;
          if (py < eMinY) eMinY = py; if (py > eMaxY) eMaxY = py;
        }
        if (eMaxX >= eMinX) {
          const fW = eMaxX - eMinX + 1, fH = eMaxY - eMinY + 1;
          const fX0 = Math.max(sockX0, eMinX - Math.round(fW * 0.06)), fX1 = Math.min(sockX1, eMaxX + Math.round(fW * 0.06));
          const fY0 = Math.max(sockY0, eMinY - Math.round(fH * 0.08)), fY1 = Math.min(sockY1, eMaxY + Math.round(fH * 0.22)); // R200
          const pix = [];
          for (let py = fY0; py <= fY1; py++) for (let px = fX0; px <= fX1; px++) {
            if (px < wx0 || px >= wx1 || py < wy0 || py >= wy1) continue;
            if (lumAt(px, py) <= 45) continue;
            pix.push((py - wy0) * ww + (px - wx0));
          }
          if (pix.length >= 40) bestG = { x0: eMinX, x1: eMaxX, y0: eMinY, y1: eMaxY, pix, abs202: false };
        }
      }
      if (bestG) {
        ecx = (bestG.x0 + bestG.x1) / 2; ecy = (bestG.y0 + bestG.y1) / 2;
        erx = Math.max(4, (bestG.x1 - bestG.x0 + 1) / 2 + 2); ery = Math.max(4, (bestG.y1 - bestG.y0 + 1) / 2 + 2);
      }
    }
    if (!bestG || !bestG.pix || bestG.pix.length < 40) { ctx.putImageData(id, 0, 0); return { gated: true, ok: false, extra193 }; }
    // Тон века: лоб над бровью → щека (R199); у dark202 — кожа вплотную к эллипсу (R214).
    const lumC = (c) => c ? lumOf(c.r, c.g, c.b) : -1;
    let lidTop = parseColorToRgb(sampleAvgColor(src.canvas, { x: Math.max(0, Math.round(eb.x - eb.w * 0.4)), y: Math.max(0, Math.round(eb.y - eb.h * 1.8)), w: Math.max(2, Math.round(eb.w * 1.8)), h: Math.max(2, Math.round(eb.h * 1.3)) }));
    let lidBot = parseColorToRgb(sampleAvgColor(src.canvas, { x: Math.max(0, Math.round(eb.x - eb.w * 0.2)), y: clamp(Math.round(eb.y + eb.h + eb.h * 0.5), 0, SH - 1), w: Math.max(2, Math.round(eb.w * 1.4)), h: Math.max(2, Math.round(eb.h * 1.0)) }));
    if (!(lumC(lidTop) >= 60 && lumC(lidTop) <= 205)) lidTop = (lumC(lidBot) >= 60 && lumC(lidBot) <= 205) ? lidBot : skinTopRgb;
    if (!(lumC(lidBot) >= 60 && lumC(lidBot) <= 205)) lidBot = lidTop;
    if (dark202) {
      const lt = parseColorToRgb(sampleAvgColor(src.canvas, { x: Math.max(0, Math.round(dark202.cx - dark202.rx * 0.7)), y: Math.max(0, Math.round(dark202.cy - dark202.ry - 16)), w: Math.max(2, Math.round(dark202.rx * 1.4)), h: 10 }));
      const lb = parseColorToRgb(sampleAvgColor(src.canvas, { x: Math.max(0, Math.round(dark202.cx - dark202.rx * 0.7)), y: clamp(Math.round(dark202.cy + dark202.ry + 4), 0, SH - 1), w: Math.max(2, Math.round(dark202.rx * 1.4)), h: 10 }));
      if (lumC(lt) >= 60 && lumC(lt) <= 215) lidTop = lt;
      if (lumC(lb) >= 60 && lumC(lb) <= 215) lidBot = lb;
    }
    let socketLum = 25, sockSum = 0, sockN = 0;
    for (let sy = Math.floor(eb.y); sy < eb.y + eb.h; sy++) for (let sx = Math.floor(eb.x); sx < eb.x + eb.w; sx++) {
      if (sx < 0 || sy < 0 || sx >= SW || sy >= SH) continue;
      const si = (sy * SW + sx) * 4;
      if (sd[si + 3] < 10) continue;
      const sl = lumOf(sd[si], sd[si + 1], sd[si + 2]);
      if (sl < 70) { sockSum += sl; sockN++; }
    }
    if (sockN >= 10) socketLum = sockSum / sockN;
    for (let pi = 0; pi < bestG.pix.length; pi++) {
      const p = bestG.pix[pi];
      const px = bestG.abs202 ? p[0] : wx0 + (p % ww);
      const py = bestG.abs202 ? p[1] : wy0 + Math.floor(p / ww);
      if (px < sockX0 || px > sockX1 || py < sockY0 || py > sockY1) continue;
      if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) continue;
      const u = (px + 0.5 - ecx) / Math.max(1, erx);
      const t = clamp((py - (ecy - ery)) / Math.max(1, ery * 2), 0, 1);
      const line = (ecy - ery) + ery * 2 * (mode === "closed" ? (0.62 + 0.12 * (1 - u * u)) : (0.58 + 0.10 * (1 - u * u)));
      if (mode !== "closed" && py > line + 1) continue;
      const cf = t < 0.25 ? (0.82 + 0.18 * (t / 0.25)) : 1;
      const gr = {
        r: Math.round((lidTop.r + (lidBot.r - lidTop.r) * t) * 0.95 * cf),
        g: Math.round((lidTop.g + (lidBot.g - lidTop.g) * t) * 0.95 * cf),
        b: Math.round((lidTop.b + (lidBot.b - lidTop.b) * t) * 0.95 * cf),
      };
      const mir = bestG.y1 + 2 + (bestG.y1 - py);
      if (mir > bestG.y1 + 1 && mir < SH && px < SW) {
        const im = (mir * SW + px) * 4;
        if (sd[im + 3] >= 10) {
          const lm = lumOf(sd[im], sd[im + 1], sd[im + 2]);
          if (lm > 70 && lm < 215) {
            gr.r = Math.round(gr.r * 0.7 + sd[im] * 0.3);
            gr.g = Math.round(gr.g * 0.7 + sd[im + 1] * 0.3);
            gr.b = Math.round(gr.b * 0.7 + sd[im + 2] * 0.3);
          }
        }
      }
      const oi = (py * SW + px) * 4;
      if (sd[oi + 3] >= 10) {
        gr.r = Math.round(gr.r * 0.82 + sd[oi] * 0.162);
        gr.g = Math.round(gr.g * 0.82 + sd[oi + 1] * 0.162);
        gr.b = Math.round(gr.b * 0.82 + sd[oi + 2] * 0.162);
      }
      if (mode === "closed" && py > line) { gr.r = Math.round(gr.r * 0.72); gr.g = Math.round(gr.g * 0.72); gr.b = Math.round(gr.b * 0.72); }
      const lumFin = lumOf(gr.r, gr.g, gr.b);
      const need = socketLum + 42;
      if (lumFin > 0 && lumFin < need) {
        const sc = Math.min(1.8, need / lumFin);
        gr.r = Math.min(255, Math.round(gr.r * sc)); gr.g = Math.min(255, Math.round(gr.g * sc)); gr.b = Math.min(255, Math.round(gr.b * sc));
      }
      const lashMix = clamp(1 - Math.abs(py - line) / Math.max(1.5, ery * 0.30), 0, 1) * 0.92 * (1 - clamp((Math.abs(u) - 0.78) / 0.22, 0, 1) * 0.85); // R210
      const ci = (py * canvas.width + px) * 4;
      dd[ci] = Math.round(gr.r * (1 - lashMix) + ink.r * lashMix);
      dd[ci + 1] = Math.round(gr.g * (1 - lashMix) + ink.g * lashMix);
      dd[ci + 2] = Math.round(gr.b * (1 - lashMix) + ink.b * lashMix);
      dd[ci + 3] = 255;
    }
    ctx.putImageData(id, 0, 0);
    return { gated: true, ok: true, extra193 };
  } catch (e) { return { gated: false, ok: false }; }
}