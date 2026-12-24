// Веко: диафрагма → клин → тёмный глаз → маска свечения; доборка и страховки.
// Порт v241 (R191/R193/R198–202/R210/R214). БЕЗ самодельного аудита века.
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox } from "../core/canvas";
import { sampleMidColor, sampleAvgColor, sampleBrightColor, sampleDarkColor, parseColorToRgb, rgbStr, domChannel, chValOf } from "../core/color";
import { refineEyeBox } from "./refine";
import { findEyeAperture, paintEyeAperture } from "./aperture";
import { paintEyeWedge } from "./wedge";
import { glowMaskFill } from "./glow";
import { findDarkEye202, paintDarkEye } from "./dark-eye";
import { cleanupBoxOf, cleanupEyeBright, restoreBrowAbove, restoreEyeBgSpill, eraseGlow } from "./cleanup";

const lumOf = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

export function paintRefEyes(canvas, src, face, mode) {
  const ctx = canvas.getContext("2d");
  const eyeClipRegs193 = [];
  [face.leftEye, face.rightEye].forEach((b1000, eyeIdx) => {
    if (!b1000) return;
    const isLeftEye = eyeIdx === 0;
    let nsEb = mapBox(b1000, src);
    let eb = refineEyeBox(src, nsEb);
    const reg: any = { ns: nsEb, eb };
    eyeClipRegs193.push(reg);
    try {
      const found = findDarkEye202(src, nsEb, eb);
      if (found) { eb = found.eb; nsEb = found.ns; reg.eb = eb; reg.ns = nsEb; reg.dark202 = found.dark; }
    } catch (e202) { /* optional */ }
    const stripBox = { x: eb.x, y: Math.max(0, eb.y - Math.round(eb.h * 1.5)), w: eb.w, h: Math.max(1, Math.round(eb.h * 0.9)) };
    let skin = sampleMidColor(src.canvas, stripBox, true) || sampleAvgColor(src.canvas, stripBox);
    const skinRgb = parseColorToRgb(skin);
    const skinLum = skinRgb ? lumOf(skinRgb.r, skinRgb.g, skinRgb.b) : 0;
    if (skinLum < 55) {
      const palSkin = (face.palette && face.palette.skin) ? parseColorToRgb(face.palette.skin) : null;
      const palLum = palSkin ? lumOf(palSkin.r, palSkin.g, palSkin.b) : 0;
      skin = palLum >= 55 ? face.palette.skin : rgbStr(sampleBrightColor(src.canvas, stripBox));
    }
    const lashObj = (face.palette && face.palette.lash) ? parseColorToRgb(face.palette.lash) : null;
    const lashLum = lashObj ? lumOf(lashObj.r, lashObj.g, lashObj.b) : 999;
    const lash = lashLum < 110 ? face.palette.lash : rgbStr(sampleDarkColor(src.canvas, eb, 0.3), 0.7);
    const aperture = findEyeAperture(src, nsEb, (face.palette && face.palette.skin) ? parseColorToRgb(face.palette.skin) : null);
    if (aperture && paintEyeAperture(ctx, src, aperture, mode, lash)) { cleanupEyeBright(canvas, ctx, src, cleanupBoxOf(eb, nsEb), mode); return; }
    if (paintEyeWedge(ctx, src, nsEb, mode, lash, isLeftEye)) { cleanupEyeBright(canvas, ctx, src, cleanupBoxOf(eb, nsEb), mode); return; }
    let skinTopRgb = parseColorToRgb(skin) || { r: 110, g: 150, b: 80 };
    const belowSkin = parseColorToRgb(sampleAvgColor(src.canvas, { x: eb.x, y: clamp(Math.round(eb.y + eb.h), 0, src.canvas.height - 1), w: eb.w, h: Math.max(1, Math.round(eb.h * 0.5)) })) || skinTopRgb;
    if (domChannel(skinTopRgb) !== domChannel(belowSkin)) {
      const bsLum = lumOf(belowSkin.r, belowSkin.g, belowSkin.b);
      const stDom = domChannel(skinTopRgb);
      if (bsLum >= 55 && chValOf(skinTopRgb, stDom) - chValOf(skinTopRgb, domChannel(belowSkin)) > 10) skinTopRgb = belowSkin;
    }
    const stSat = Math.max(skinTopRgb.r, skinTopRgb.g, skinTopRgb.b) - Math.min(skinTopRgb.r, skinTopRgb.g, skinTopRgb.b);
    const bsSat = Math.max(belowSkin.r, belowSkin.g, belowSkin.b) - Math.min(belowSkin.r, belowSkin.g, belowSkin.b);
    const bsLum2 = lumOf(belowSkin.r, belowSkin.g, belowSkin.b);
    if (bsLum2 >= 55 && stSat < bsSat * 0.75) skinTopRgb = belowSkin;
    const dr = paintDarkEye(canvas, ctx, src, eb, nsEb, mode, reg.dark202 || null, skinTopRgb, isLeftEye);
    if (dr.gated) {
      if (dr.extra193) reg.extra193 = dr.extra193;
      cleanupEyeBright(canvas, ctx, src, cleanupBoxOf(eb, nsEb), mode);
      return;
    }
    const C = { canvas, ctx, src, face, eb, nsEb, isLeftEye, skinTopRgb };
    const clampLbE2 = (lbObj) => {
      if (!lbObj) return lbObj;
      const lx0 = clamp(lbObj.x, eb.x, eb.x + eb.w), lx1 = clamp(lbObj.x + lbObj.w, eb.x, eb.x + eb.w);
      return { x: lx0, y: lbObj.y, w: Math.max(2, lx1 - lx0), h: lbObj.h, lidRgb: lbObj.lidRgb };
    };
    ctx.lineCap = "round";
    if (mode === "closed") {
      const compBox = glowMaskFill(C, false);
      const lb = clampLbE2(compBox || eb);
      const ecx = lb.x + lb.w / 2, ecy = lb.y + lb.h / 2;
      eraseGlow(canvas, ctx, src, ecx - lb.w * 0.55, ecy - lb.h * 0.55, lb.w * 1.10, lb.h * 1.10, { cx: ecx, cy: ecy, rx: lb.w * 0.55, ry: lb.h * 0.55 }, (compBox && compBox.lidRgb) || skinTopRgb);
      restoreBrowAbove(canvas, ctx, src, compBox);
      const stepE = Math.max(1, canvas.width / Math.max(1, src.canvas.width));
      ctx.strokeStyle = lash;
      ctx.lineWidth = clamp(lb.h * 0.16, stepE * 0.9, Math.max(stepE * 2.5, lb.h * 0.08));
      ctx.beginPath();
      ctx.moveTo(lb.x + lb.w * 0.08, lb.y + lb.h * 0.55);
      ctx.quadraticCurveTo(ecx, lb.y + lb.h * 0.66, lb.x + lb.w * 0.92, lb.y + lb.h * 0.55);
      ctx.stroke();
    } else {
      const compBoxH = glowMaskFill(C, true);
      restoreBrowAbove(canvas, ctx, src, compBoxH);
      const lbH = clampLbE2(compBoxH || eb);
      const covY = lbH.y + lbH.h * (compBoxH ? 0.62 : 0.60);
      const stepE2 = Math.max(1, canvas.width / Math.max(1, src.canvas.width));
      ctx.strokeStyle = lash;
      ctx.lineWidth = clamp(lbH.h * 0.14, stepE2 * 0.9, Math.max(stepE2 * 2.5, lbH.h * 0.07));
      ctx.beginPath();
      ctx.moveTo(lbH.x + lbH.w * 0.04, covY);
      ctx.quadraticCurveTo(lbH.x + lbH.w / 2, covY + lbH.h * 0.10, lbH.x + lbH.w * 0.96, covY);
      ctx.stroke();
    }
    restoreEyeBgSpill(canvas, ctx, src, eb);
    cleanupEyeBright(canvas, ctx, src, cleanupBoxOf(eb, nsEb), mode);
  });
  // R193: краска века только в зонах глаз
  try {
    if (eyeClipRegs193.length) {
      const clipRects193 = eyeClipRegs193.map((rg) => {
        const r1x0 = rg.ns.x - rg.ns.w * 0.30, r1y0 = rg.ns.y - rg.ns.h * 0.25;
        const r1x1 = rg.ns.x + rg.ns.w * 1.30, r1y1 = rg.ns.y + rg.ns.h * 1.25;
        const r2x0 = Math.max(rg.eb.x, rg.ns.x - rg.ns.w * 0.80), r2y0 = Math.max(rg.eb.y, rg.ns.y - rg.ns.h * 0.55);
        const r2x1 = Math.min(rg.eb.x + rg.eb.w, rg.ns.x + rg.ns.w * 1.80), r2y1 = Math.min(rg.eb.y + rg.eb.h, rg.ns.y + rg.ns.h * 1.55);
        const rects = [[r1x0, r1y0, r1x1, r1y1], [r2x0, r2y0, r2x1, r2y1]];
        if (rg.extra193) rects.push([rg.extra193.x0, rg.extra193.y0, rg.extra193.x1, rg.extra193.y1]);
        return rects;
      });
      const cb = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
      eyeClipRegs193.forEach((rg) => {
        cb.x0 = Math.min(cb.x0, rg.eb.x - rg.ns.w * 0.6, rg.ns.x - rg.ns.w * 0.6);
        cb.y0 = Math.min(cb.y0, rg.eb.y - rg.ns.h * 0.6, rg.ns.y - rg.ns.h * 0.6);
        cb.x1 = Math.max(cb.x1, rg.eb.x + rg.eb.w + rg.ns.w * 0.6, rg.ns.x + rg.ns.w * 1.6);
        cb.y1 = Math.max(cb.y1, rg.eb.y + rg.eb.h + rg.ns.h * 1.0, rg.ns.y + rg.ns.h * 2.2);
      });
      const bx = clamp(Math.floor(cb.x0), 0, canvas.width - 1), by = clamp(Math.floor(cb.y0), 0, canvas.height - 1);
      const bxe = clamp(Math.ceil(cb.x1), bx + 1, canvas.width), bye = clamp(Math.ceil(cb.y1), by + 1, canvas.height);
      const bw = bxe - bx, bh = bye - by;
      if (bw > 2 && bh > 2) {
        const sd193 = src.canvas.getContext("2d").getImageData(bx, by, bw, bh).data;
        const cd193 = ctx.getImageData(bx, by, bw, bh);
        const cdd193 = cd193.data; let touched193 = false;
        for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) {
          const px = bx + xx, py = by + yy;
          let inKeep = false;
          for (let ri = 0; ri < clipRects193.length && !inKeep; ri++) for (let rj = 0; rj < clipRects193[ri].length; rj++) {
            const rr = clipRects193[ri][rj];
            if (px >= rr[0] && px <= rr[2] && py >= rr[1] && py <= rr[3]) { inKeep = true; break; }
          }
          if (inKeep) continue;
          const ii = (yy * bw + xx) * 4;
          if (sd193[ii + 3] < 10) continue;
          if (cdd193[ii] === sd193[ii] && cdd193[ii + 1] === sd193[ii + 1] && cdd193[ii + 2] === sd193[ii + 2]) continue;
          cdd193[ii] = sd193[ii]; cdd193[ii + 1] = sd193[ii + 1]; cdd193[ii + 2] = sd193[ii + 2]; cdd193[ii + 3] = sd193[ii + 3];
          touched193 = true;
        }
        if (touched193) ctx.putImageData(cd193, bx, by);
      }
    }
  } catch (eClip193) { /* optional */ }
  // R191: сглаживание только перекрашенных светлых пикселей
  try {
    const sAllSm = src.canvas.getContext("2d").getImageData(0, 0, src.canvas.width, src.canvas.height).data;
    const cAllSm = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const cdSm = cAllSm.data, CWsm = canvas.width, CHsm = canvas.height;
    const SWsm = src.canvas.width, SHsm = src.canvas.height;
    const stepSm = Math.max(1, CWsm / Math.max(1, SWsm));
    for (let passSm = 0; passSm < 2; passSm++) {
      const snapSm = new Uint8ClampedArray(cdSm);
      for (let yySm = 0; yySm < CHsm; yySm++) {
        const sySm = clamp(Math.round(yySm / stepSm), 0, SHsm - 1);
        for (let xxSm = 0; xxSm < CWsm; xxSm++) {
          const ciSm = (yySm * CWsm + xxSm) * 4;
          const siSm = (sySm * SWsm + clamp(Math.round(xxSm / stepSm), 0, SWsm - 1)) * 4;
          if (Math.abs(snapSm[ciSm] - sAllSm[siSm]) + Math.abs(snapSm[ciSm + 1] - sAllSm[siSm + 1]) + Math.abs(snapSm[ciSm + 2] - sAllSm[siSm + 2]) <= 24) continue;
          const lumSm = lumOf(snapSm[ciSm], snapSm[ciSm + 1], snapSm[ciSm + 2]);
          if (lumSm < 80) continue;
          const x2lSm = xxSm > 1 ? ciSm - 8 : (xxSm > 0 ? ciSm - 4 : ciSm);
          const x1lSm = xxSm > 0 ? ciSm - 4 : ciSm;
          const x1rSm = xxSm < CWsm - 1 ? ciSm + 4 : ciSm;
          const x2rSm = xxSm < CWsm - 2 ? ciSm + 8 : (xxSm < CWsm - 1 ? ciSm + 4 : ciSm);
          const yuSm = yySm > 0 ? ciSm - CWsm * 4 : ciSm, ydSm = yySm < CHsm - 1 ? ciSm + CWsm * 4 : ciSm;
          for (let chSm = 0; chSm < 3; chSm++) {
            const hAvgSm = (snapSm[x2lSm + chSm] + snapSm[x1lSm + chSm] + snapSm[ciSm + chSm] + snapSm[x1rSm + chSm] + snapSm[x2rSm + chSm]) / 5;
            const vAvgSm = (snapSm[yuSm + chSm] + snapSm[ciSm + chSm] + snapSm[ydSm + chSm]) / 3;
            cdSm[ciSm + chSm] = snapSm[ciSm + chSm] * 0.25 + hAvgSm * 0.45 + vAvgSm * 0.30;
          }
        }
      }
    }
    ctx.putImageData(cAllSm, 0, 0);
  } catch (e) { /* optional */ }
}