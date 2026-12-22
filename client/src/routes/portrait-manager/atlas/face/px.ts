// @ts-nocheck — общие пиксельные примитивы офлайн-детектора.
export function medianOf(arr) { if (!arr.length) return 0; const a = arr.slice().sort((x, y) => x - y); return a[a.length >> 1]; }
export function toHex(r, g, b) {
  const h2 = (c) => { const s = Math.max(0, Math.min(255, Math.round(c))).toString(16); return s.length < 2 ? "0" + s : s; };
  return "#" + h2(r) + h2(g) + h2(b);
}
export function medianColor(pixels) {
  if (!pixels.length) return null;
  const rs = [], gs = [], bs = [];
  for (let i = 0; i < pixels.length; i++) { rs.push(pixels[i][0]); gs.push(pixels[i][1]); bs.push(pixels[i][2]); }
  const mr = medianOf(rs), mg = medianOf(gs), mb = medianOf(bs);
  let R = 0, G = 0, B = 0, n = 0;
  for (let j = 0; j < pixels.length; j++) {
    const p = pixels[j];
    if (Math.abs(p[0] - mr) + Math.abs(p[1] - mg) + Math.abs(p[2] - mb) < 70) { R += p[0]; G += p[1]; B += p[2]; n++; }
  }
  if (!n) { n = 1; R = mr; G = mg; B = mb; }
  return [R / n, G / n, B / n];
}
export function buildIntegral(lum, W, H) {
  const IW = W + 1, integ = new Float64Array(IW * (H + 1));
  for (let y = 0; y < H; y++) { let rowSum = 0; for (let x = 0; x < W; x++) { rowSum += lum[y * W + x]; integ[(y + 1) * IW + x + 1] = integ[y * IW + x + 1] + rowSum; } }
  return { integ, IW };
}
export function makeLocalMean(integ, IW, W, H, rad) {
  return function (x, y) {
    let x0 = x - rad, x1 = x + rad, y0 = y - rad, y1 = y + rad;
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0;
    if (x1 > W - 1) x1 = W - 1; if (y1 > H - 1) y1 = H - 1;
    const a = integ[y0 * IW + x0], b = integ[y0 * IW + x1 + 1];
    const c = integ[(y1 + 1) * IW + x0], d = integ[(y1 + 1) * IW + x1 + 1];
    return (d - b - c + a) / ((x1 - x0 + 1) * (y1 - y0 + 1));
  };
}
/** Связные компоненты маски (4-связность), с центроидом и контрастом. */
export function components(mask, type, minArea, maxArea, W, H, conD, conB) {
  const N = W * H;
  const visited = new Uint8Array(N), stack = new Int32Array(N), out = [];
  for (let s = 0; s < N; s++) {
    if (!mask[s] || visited[s]) continue;
    let sp = 0; stack[sp++] = s; visited[s] = 1;
    let minX = W, maxX = -1, minY = H, maxY = -1, area = 0, sumC = 0; const pix = [];
    while (sp) {
      const p = stack[--sp], px = p % W, py = (p - px) / W;
      area++; pix.push(p);
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
      sumC += type === "dark" ? conD[p] : conB[p];
      if (px > 0) { const q = p - 1; if (mask[q] && !visited[q]) { visited[q] = 1; stack[sp++] = q; } }
      if (px < W - 1) { const q2 = p + 1; if (mask[q2] && !visited[q2]) { visited[q2] = 1; stack[sp++] = q2; } }
      if (py > 0) { const q3 = p - W; if (mask[q3] && !visited[q3]) { visited[q3] = 1; stack[sp++] = q3; } }
      if (py < H - 1) { const q4 = p + W; if (mask[q4] && !visited[q4]) { visited[q4] = 1; stack[sp++] = q4; } }
    }
    if (area < minArea || area > maxArea) continue;
    out.push({ type, x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, area, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, contrast: sumC / area, pix });
  }
  return out;
}