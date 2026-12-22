// ============================================================================
// 🆕 Стирание ОСТАТКОВ старой линии губ под улыбкой (user: «при улыбке 2 линии
// рта»). Новая улыбка (поднятая кривая / изогнутый овал / уголки) рисуется
// поверх исходника, а нетронутые тёмные пиксели родной линии остаются рядом
// второй линией.
//
// Правила (узко, чтобы не съесть рот целиком):
//   • стираем ТОЛЬКО тёмные пиксели исходной линии (lum < порога губ) и только
//     те, что канвас НЕ тронул (|Δ| < 24) — новая краска не затирается;
//   • столбец обрабатывается, только если в нём ЕСТЬ новая краска рядом
//     (иначе это нетронутая часть рта — её оставляем, иначе рта не станет);
//   • замена — ближайший светлый пиксель ИСХОДНИКА сверху того же столбца
//     (текстура кожи), запасной — та же строка в сторону от рта;
//   • кремовые пиксели клыков/зубов не трогаем; ниже Ax+0.60Ux не спускаемся
//     (там нижняя тень губы — она остаётся, как в исходнике).
// ============================================================================
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox } from "../core/canvas";
import { sampleAvgColor, parseColorToRgb } from "../core/color";
import type { MouthCtx } from "./ctx";

export function eraseOldMouthLine(C: MouthCtx): void {
  try {
    const { ctx, src, face, W, H, Ux, innerLx, innerRx, Ax, getLipThrC, findCenterRun } = C;
    const sd = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
    const cid = ctx.getImageData(0, 0, W, H);
    const cd = cid.data;
    const thr = getLipThrC();
    const lumS = (x, y) => { const i = (y * W + x) * 4; return 0.299 * sd[i] + 0.587 * sd[i + 1] + 0.114 * sd[i + 2]; };
    const isCream = (x, y) => {
      const i = (y * W + x) * 4;
      if (sd[i + 3] < 10) return false;
      const r = sd[i], g = sd[i + 1], b = sd[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      const s = Math.max(r, g, b) - Math.min(r, g, b);
      return l > 165 && s < 85 && (r + b) / 2 >= g - 20;
    };
    const cx = clamp(Math.round((innerLx + innerRx) / 2), 0, W - 1);
    const y0 = clamp(Math.round(Ax - Ux * 0.45), 0, H - 1);
    const y1 = clamp(Math.round(Ax + Ux * 0.60), y0, H - 1);
    const winL = clamp(Math.round(cx - Ux * 1.8), 0, W - 1);
    const winR = clamp(Math.round(cx + Ux * 1.8), winL, W - 1);
    const gap = Math.max(1, innerRx - innerLx);
    const run = findCenterRun(sd, y0, y1, winL, winR, cx, Math.max(gap * 0.5, Ux * 0.4), thr, Ax);
    if (!run || run.len < 6) return;

    // столбцы линии: тёмный сегмент, ближайший к ходу предыдущего столбца
    const cols = {};
    let prevCy = run.y;
    const xFrom = clamp(Math.round(run.L - Ux * 0.55), 0, W - 1);
    const xTo = clamp(Math.round(run.R + Ux * 0.55), xFrom, W - 1);
    for (let x = xFrom; x <= xTo; x++) {
      let best = null, bestD = 1e9;
      let y = y0;
      while (y <= y1) {
        if (sd[(y * W + x) * 4 + 3] >= 10 && lumS(x, y) < thr && !isCream(x, y)) {
          const a = y;
          while (y <= y1 && sd[(y * W + x) * 4 + 3] >= 10 && lumS(x, y) < thr && !isCream(x, y)) y++;
          const cy = (a + y - 1) / 2;
          const d = Math.abs(cy - prevCy);
          if (d < bestD) { bestD = d; best = { top: a, bot: y - 1, cy }; }
        } else y++;
      }
      if (!best || bestD > Math.max(3, Ux * 0.4)) continue;
      cols[x] = best;
      prevCy = best.cy;
    }

    const skinFb = parseColorToRgb(sampleAvgColor(src.canvas, {
      x: Math.round(innerLx), y: clamp(Math.round(Ax - Ux * 0.7), 0, H - 1),
      w: Math.max(2, Math.round(innerRx - innerLx)), h: Math.max(2, Math.round(Ux * 0.35)),
    })) || { r: 190, g: 165, b: 135 };

    const pickSkin = (x, seg) => {
      const up = Math.max(0, Math.round(seg.top - Ux * 0.9));
      for (let y = seg.top - 1; y >= up; y--) {
        if (sd[(y * W + x) * 4 + 3] < 10) continue;
        if (lumS(x, y) >= thr + 12 && !isCream(x, y)) {
          const i = (y * W + x) * 4;
          return [sd[i], sd[i + 1], sd[i + 2]];
        }
      }
      const away = x < cx ? -1 : 1;
      const maxD = Math.max(4, Math.round(Ux * 0.8));
      for (let d = 1; d <= maxD; d++) {
        for (const xx of [x + away * d, x - away * d]) {
          if (xx < 0 || xx >= W) continue;
          const y = Math.round(seg.cy);
          if (y < 0 || y >= H) continue;
          if (sd[(y * W + xx) * 4 + 3] < 10) continue;
          if (lumS(xx, y) >= thr + 12 && !isCream(xx, y)) {
            const i = (y * W + xx) * 4;
            return [sd[i], sd[i + 1], sd[i + 2]];
          }
        }
      }
      return [skinFb.r, skinFb.g, skinFb.b];
    };

    const paintNear = (x, seg) => {
      const a = clamp(Math.round(seg.top - Ux * 0.55), 0, H - 1);
      const b = clamp(Math.round(seg.bot + Ux * 0.40), a, H - 1);
      for (let y = a; y <= b; y++) {
        const i = (y * W + x) * 4;
        if (sd[i + 3] < 10) continue;
        if (Math.abs(cd[i] - sd[i]) + Math.abs(cd[i + 1] - sd[i + 1]) + Math.abs(cd[i + 2] - sd[i + 2]) >= 24) return true;
      }
      return false;
    };

    // клыки: их столбцы не трогаем вовсе
    const fangBoxes = [];
    for (const fb of [face.leftFang, face.rightFang]) {
      if (!fb) continue;
      const b = mapBox(fb, src);
      if (b) fangBoxes.push(b);
    }
    const inFang = (x, y) => fangBoxes.some((b) => x >= b.x - 1 && x < b.x + b.w + 1 && y >= b.y - 1 && y < b.y + b.h + 1);

    let touched = false;
    const yCap = clamp(Math.round(Ax + Ux * 0.60), 0, H - 1);
    for (const xs of Object.keys(cols)) {
      const x = +xs;
      const seg = cols[x];
      if (!paintNear(x, seg)) continue;
      const skin = pickSkin(x, seg);
      for (let y = seg.top; y <= Math.min(seg.bot, yCap); y++) {
        if (inFang(x, y) || isCream(x, y)) continue;
        const i = (y * W + x) * 4;
        if (sd[i + 3] < 10 || lumS(x, y) >= thr) continue;
        if (Math.abs(cd[i] - sd[i]) + Math.abs(cd[i + 1] - sd[i + 1]) + Math.abs(cd[i + 2] - sd[i + 2]) >= 24) continue;
        cd[i] = skin[0]; cd[i + 1] = skin[1]; cd[i + 2] = skin[2]; cd[i + 3] = 255;
        touched = true;
      }
    }
    if (touched) ctx.putImageData(cid, 0, 0);
  } catch (e) { /* стирание — страховка, не роняем кадр */ }
}