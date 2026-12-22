// ============================================================================
// 🆕 КЕЙИНГ ФОНА АТЛАСА В ТОЧНЫЙ COLORKEY ДВИЖКА #80A080.
//
// Атлас 128×112 движок отдаёт насквозь (PortraitPrefab.image: размер == 128×112
// → return), никакого ключения там НЕТ. Прозрачным становится только ТОЧНЫЙ
// COLORKEY = (128,160,128). Поэтому фон обязан быть выложен этим цветом ещё в
// сборщике — иначе в игре вокруг лица виден прямоугольник исходного фона.
//
// Алгоритм — порт серверного bake (optimize-portrait-png.ts), чтобы орочья
// зелёная кожа и оливковая одежда НЕ выедались:
//   1. фон = доминирующий цвет кромки (5-битные корзины), допуски от разброса;
//   2. затравка только с кромки в УЗКОМ допуске seedTol 6…16;
//   3. рост только через принятого соседа: шаг ≤5, глобально ≤45;
//   4. барьер: заметно темнее фона (контур, волосы) не кеится;
//   5. sanity: съели >92% или ink-bbox <18% → строгий повтор без роста;
//   6. matting каймы: a = d(px,bg)/d(F,body), F = (C − (1−a)·bg)/a,
//      жёсткий порог a ≥ 0.5 → непрозрачный F, иначе точный ключ;
//   7. protect: не-фоновые пиксели около ключа отодвигаются от него.
// ============================================================================
// @ts-nocheck
export const KEY_R = 128, KEY_G = 160, KEY_B = 128;
export const KEY_RGB: [number, number, number] = [KEY_R, KEY_G, KEY_B];
export const KEY_CSS = "rgb(128,160,128)";
export const KEY_HEX = "#80A080";

const SEED_TOL_MIN = 6, SEED_TOL_MAX = 16;
const BG_TOL_MIN = 10, BG_TOL_MAX = 48;
const GROW_GLOBAL = 45, GROW_STEP = 5;
const BARRIER_LUM = 0.62;
const PANIC_MASKED = 0.92, PANIC_INK_BOX = 0.18;
const BAND_MIN = 2, BAND_MAX = 8;
const SOLID_MIN_DIST = 24;
const ALPHA_CUT = 0.5;
const PROTECT_TOL = 20;
const BG_SNAP_DIST = 48;

export interface BgDetect {
  bg: [number, number, number] | null;
  seedTol: number;
  bgTol: number;
  spread: number;
}
export interface KeyResult {
  mask: Uint8Array;
  dist: Uint8Array;
  band: number;
  keyed: number;
  matte: number;
  strict: boolean;
  bg: [number, number, number] | null;
}

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const distMax = (r, g, b, bg) => Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]));
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

export function isKeyPx(d, i): boolean {
  return d[i] === KEY_R && d[i + 1] === KEY_G && d[i + 2] === KEY_B && d[i + 3] === 255;
}
export function distToKey(r, g, b): number {
  return Math.max(Math.abs(r - KEY_R), Math.abs(g - KEY_G), Math.abs(b - KEY_B));
}

/** Доминирующий цвет кромки + адаптивные допуски (фон бывает с виньеткой). */
export function detectBackground(cv: HTMLCanvasElement): BgDetect {
  const w = cv.width, h = cv.height;
  const d = cv.getContext("2d")!.getImageData(0, 0, w, h).data;
  const pts: Array<[number, number]> = [];
  const stepX = Math.max(1, Math.floor(w / 128));
  const stepY = Math.max(1, Math.floor(h / 128));
  for (let x = 0; x < w; x += stepX) { pts.push([x, 0]); pts.push([x, h - 1]); }
  for (let y = 0; y < h; y += stepY) { pts.push([0, y]); pts.push([w - 1, y]); }
  pts.push([0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]);

  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  const samples: Array<[number, number, number]> = [];
  let transparent = 0;
  for (const [x, y] of pts) {
    const i = (y * w + x) * 4;
    if (d[i + 3] < 128) { transparent++; continue; }
    const r = d[i], g = d[i + 1], b = d[i + 2];
    samples.push([r, g, b]);
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const cur = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    cur.n++; cur.r += r; cur.g += g; cur.b += b;
    buckets.set(key, cur);
  }
  if (transparent * 2 >= pts.length || !buckets.size) {
    return { bg: null, seedTol: 0, bgTol: 0, spread: 0 };
  }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const v of buckets.values()) if (!best || v.n > best.n) best = v;
  const bg: [number, number, number] = [
    Math.round(best!.r / best!.n), Math.round(best!.g / best!.n), Math.round(best!.b / best!.n),
  ];
  let spread = 0;
  for (const [r, g, b] of samples) {
    const dd = distMax(r, g, b, bg);
    if (dd <= 90 && dd > spread) spread = dd;
  }
  return {
    bg,
    seedTol: Math.max(SEED_TOL_MIN, Math.min(SEED_TOL_MAX, Math.round(spread * 0.35 + 4))),
    bgTol: Math.max(BG_TOL_MIN, Math.min(BG_TOL_MAX, Math.round(spread + 8))),
    spread,
  };
}

function flood(d, w, h, bg, seedTol, bgTol, grow): Uint8Array {
  const total = w * h;
  const mask = new Uint8Array(total);
  const stack = new Int32Array(total);
  let top = 0;
  const barrier = lum(bg[0], bg[1], bg[2]) * BARRIER_LUM;
  const growCap = Math.min(bgTol, GROW_GLOBAL);
  const push = (n: number, ref: number) => {
    if (mask[n]) return;
    const i = n * 4;
    if (d[i + 3] < 128) { mask[n] = 1; stack[top++] = n; return; }
    if (lum(d[i], d[i + 1], d[i + 2]) < barrier) return;
    const dd = distMax(d[i], d[i + 1], d[i + 2], bg);
    let ok = dd <= seedTol;
    if (!ok && grow && ref >= 0 && dd <= growCap) {
      const j = ref * 4;
      ok = Math.max(
        Math.abs(d[i] - d[j]), Math.abs(d[i + 1] - d[j + 1]), Math.abs(d[i + 2] - d[j + 2]),
      ) <= GROW_STEP;
    }
    if (ok) { mask[n] = 1; stack[top++] = n; }
  };
  for (let x = 0; x < w; x++) { push(x, -1); push((h - 1) * w + x, -1); }
  for (let y = 0; y < h; y++) { push(y * w, -1); push(y * w + w - 1, -1); }
  while (top > 0) {
    const p = stack[--top];
    const x = p % w, y = (p - x) / w;
    if (x > 0) push(p - 1, p);
    if (x < w - 1) push(p + 1, p);
    if (y > 0) push(p - w, p);
    if (y < h - 1) push(p + w, p);
  }
  return mask;
}

function maskStats(mask, w, h) {
  let count = 0, minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[row + x]) { count++; continue; }
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const bw = maxX < minX ? 0 : maxX - minX + 1;
  const bh = maxY < minY ? 0 : maxY - minY + 1;
  return { count, boxShare: (bw * bh) / (w * h) };
}

function distanceFromMask(mask, w, h, band): Uint8Array {
  const total = w * h;
  const dist = new Uint8Array(total).fill(255);
  const queue = new Int32Array(total);
  let qh = 0, qt = 0;
  for (let p = 0; p < total; p++) if (mask[p]) { dist[p] = 0; queue[qt++] = p; }
  while (qh < qt) {
    const p = queue[qh++];
    const dd = dist[p];
    if (dd >= band) continue;
    const x = p % w, y = (p - x) / w;
    if (x > 0 && !mask[p - 1] && dist[p - 1] > dd + 1) { dist[p - 1] = dd + 1; queue[qt++] = p - 1; }
    if (x < w - 1 && !mask[p + 1] && dist[p + 1] > dd + 1) { dist[p + 1] = dd + 1; queue[qt++] = p + 1; }
    if (y > 0 && !mask[p - w] && dist[p - w] > dd + 1) { dist[p - w] = dd + 1; queue[qt++] = p - w; }
    if (y < h - 1 && !mask[p + w] && dist[p + w] > dd + 1) { dist[p + w] = dd + 1; queue[qt++] = p + w; }
  }
  return dist;
}

/**
 * Кеит канвас в точный #80A080 + деконтаминирует кайму.
 * Возвращает маску/дистанцию — по ним фон КОПИРУЕТСЯ в остальные кадры,
 * чтобы он был попиксельно одинаковым во всех патчах (без мерцания).
 */
export function keyFrame(cv: HTMLCanvasElement, det: BgDetect): KeyResult {
  const w = cv.width, h = cv.height, total = w * h;
  const ctx = cv.getContext("2d")!;
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  const band = Math.max(BAND_MIN, Math.min(BAND_MAX, Math.round(Math.max(w, h) / 256)));

  let mask: Uint8Array;
  let strict = false;
  if (!det.bg) {
    mask = new Uint8Array(total);
    for (let p = 0; p < total; p++) if (d[p * 4 + 3] < 128) mask[p] = 1;
  } else {
    mask = flood(d, w, h, det.bg, det.seedTol, det.bgTol, true);
    let st = maskStats(mask, w, h);
    if (st.count / total > PANIC_MASKED || st.boxShare < PANIC_INK_BOX) {
      strict = true;
      mask = flood(d, w, h, det.bg, det.seedTol, det.bgTol, false);
      st = maskStats(mask, w, h);
      if (st.count / total > PANIC_MASKED) {
        mask = new Uint8Array(total);
        for (let p = 0; p < total; p++) if (d[p * 4 + 3] < 128) mask[p] = 1;
      }
    }
  }

  const dist = distanceFromMask(mask, w, h, band);
  const solid = (p: number) => !mask[p] && dist[p] > band;
  const refR = band + 3;
  let keyed = 0, matte = 0;

  const setKey = (i: number) => {
    d[i] = KEY_R; d[i + 1] = KEY_G; d[i + 2] = KEY_B; d[i + 3] = 255; keyed++;
  };

  for (let p = 0; p < total; p++) if (mask[p]) setKey(p * 4);

  if (det.bg) {
    const bg = det.bg;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (mask[p] || dist[p] === 0 || dist[p] > band) continue;
        const i = p * 4;
        if (d[i + 3] < 128) { setKey(i); continue; }
        let ref = -1;
        for (let r = 1; r <= refR && ref < 0; r++) {
          const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
          const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
          for (let sx = x0; sx <= x1; sx++) {
            const t = y0 * w + sx, b2 = y1 * w + sx;
            if (solid(t)) { ref = t; break; }
            if (solid(b2)) { ref = b2; break; }
          }
          if (ref < 0) {
            for (let sy = y0 + 1; sy < y1; sy++) {
              const l = sy * w + x0, rr = sy * w + x1;
              if (solid(l)) { ref = l; break; }
              if (solid(rr)) { ref = rr; break; }
            }
          }
        }
        if (ref < 0) { setKey(i); matte++; continue; }
        const j = ref * 4;
        const dF = distMax(d[j], d[j + 1], d[j + 2], bg);
        if (dF < SOLID_MIN_DIST) { setKey(i); matte++; continue; }
        const dd = distMax(d[i], d[i + 1], d[i + 2], bg);
        const a = Math.max(0, Math.min(1, dd / dF));
        if (a < ALPHA_CUT) { setKey(i); matte++; continue; }
        d[i] = clamp255(Math.round((d[i] - (1 - a) * bg[0]) / a));
        d[i + 1] = clamp255(Math.round((d[i + 1] - (1 - a) * bg[1]) / a));
        d[i + 2] = clamp255(Math.round((d[i + 2] - (1 - a) * bg[2]) / a));
        d[i + 3] = 255;
        matte++;
      }
    }
  }

  ctx.putImageData(id, 0, 0);
  return { mask, dist, band, keyed, matte, strict, bg: det.bg };
}

/** Фон+кайма из уже закеенного main → в другой кадр (попиксельно одинаково). */
export function copyBackground(
  from: HTMLCanvasElement,
  to: HTMLCanvasElement,
  kr: KeyResult,
): void {
  if (from.width !== to.width || from.height !== to.height) return;
  const w = to.width, h = to.height;
  const fctx = from.getContext("2d")!, tctx = to.getContext("2d")!;
  const fd = fctx.getImageData(0, 0, w, h).data;
  const tid = tctx.getImageData(0, 0, w, h);
  const td = tid.data;
  for (let p = 0; p < kr.mask.length; p++) {
    if (!kr.mask[p] && kr.dist[p] > kr.band) continue;
    const i = p * 4;
    td[i] = fd[i]; td[i + 1] = fd[i + 1]; td[i + 2] = fd[i + 2]; td[i + 3] = 255;
  }
  tctx.putImageData(tid, 0, 0);
}

/** Не-фоновые пиксели около ключа отодвигаются — иначе в игре «дырки» в теле. */
export function protectKeyEdges(cv: HTMLCanvasElement): number {
  const ctx = cv.getContext("2d")!;
  const id = ctx.getImageData(0, 0, cv.width, cv.height);
  const d = id.data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (isKeyPx(d, i)) continue;
    const dr = d[i] - KEY_R, dg = d[i + 1] - KEY_G, db = d[i + 2] - KEY_B;
    const dd = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db));
    if (dd > PROTECT_TOL) continue;
    const need = PROTECT_TOL + 8 - dd;
    d[i] = clamp255(d[i] + (dr > 0 ? need : -need));
    d[i + 1] = clamp255(d[i + 1] + (dg > 0 ? need : -need));
    d[i + 2] = clamp255(d[i + 2] + (db > 0 ? need : -need));
    d[i + 3] = 255;
    n++;
  }
  if (n) ctx.putImageData(id, 0, 0);
  return n;
}

/**
 * Палитра не должна содержать цвет, неотличимый от ключа: снап в него
 * пробивал бы «дырки» в коже/одежде. Ближайший к ключу вход (≤48) снимается —
 * как bgIndex в серверном bake.
 */
export function reserveKeyInPalette(colors: Array<[number, number, number]>): Array<[number, number, number]> {
  if (!colors.length) return colors;
  let idx = -1, bestD = Infinity;
  colors.forEach((c, i) => {
    const dd = distToKey(c[0], c[1], c[2]);
    if (dd < bestD) { bestD = dd; idx = i; }
  });
  if (idx >= 0 && bestD <= BG_SNAP_DIST) return colors.filter((_, i) => i !== idx);
  return colors;
}