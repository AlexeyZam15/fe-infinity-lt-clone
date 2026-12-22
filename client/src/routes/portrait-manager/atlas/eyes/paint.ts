// Веко: диафрагма → клин → маска свечения; затем доборка и страховки.
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox } from "../core/canvas";
import { sampleMidColor, sampleAvgColor, sampleBrightColor, sampleDarkColor, parseColorToRgb, rgbStr, domChannel, chValOf } from "../core/color";
import { refineEyeBox } from "./refine";
import { findEyeAperture, paintEyeAperture } from "./aperture";
import { paintEyeWedge } from "./wedge";
import { glowMaskFill } from "./glow";
import { cleanupBoxOf, cleanupEyeBright, restoreBrowAbove, restoreEyeBgSpill, eraseGlow } from "./cleanup";
export function paintRefEyes(canvas, src, face, mode) {
  const ctx = canvas.getContext("2d");
  [face.leftEye, face.rightEye].forEach((b1000, eyeIdx) => {
    if (!b1000) return;
    const isLeftEye = eyeIdx === 0;
    const nsEb = mapBox(b1000, src);
    const eb = refineEyeBox(src, nsEb);
    const stripBox = { x: eb.x, y: Math.max(0, eb.y - Math.round(eb.h * 1.5)), w: eb.w, h: Math.max(1, Math.round(eb.h * 0.9)) };
    let skin = sampleMidColor(src.canvas, stripBox, true) || sampleAvgColor(src.canvas, stripBox);
    const skinRgb = parseColorToRgb(skin);
    const skinLum = skinRgb ? (0.299 * skinRgb.r + 0.587 * skinRgb.g + 0.114 * skinRgb.b) : 0;
    if (skinLum < 55) {
      const palSkin = (face.palette && face.palette.skin) ? parseColorToRgb(face.palette.skin) : null;
      const palLum = palSkin ? (0.299 * palSkin.r + 0.587 * palSkin.g + 0.114 * palSkin.b) : 0;
      skin = palLum >= 55 ? face.palette.skin : rgbStr(sampleBrightColor(src.canvas, stripBox));
    }
    const lashObj = (face.palette && face.palette.lash) ? parseColorToRgb(face.palette.lash) : null;
    const lashLum = lashObj ? (0.299 * lashObj.r + 0.587 * lashObj.g + 0.114 * lashObj.b) : 999;
    const lash = lashLum < 110 ? face.palette.lash : rgbStr(sampleDarkColor(src.canvas, eb, 0.3), 0.7);
    const aperture = findEyeAperture(src, nsEb, (face.palette && face.palette.skin) ? parseColorToRgb(face.palette.skin) : null);
    if (aperture && paintEyeAperture(ctx, src, aperture, mode, lash)) { cleanupEyeBright(canvas, ctx, src, cleanupBoxOf(eb, nsEb), mode); return; }
    if (paintEyeWedge(ctx, src, nsEb, mode, lash, isLeftEye)) { cleanupEyeBright(canvas, ctx, src, cleanupBoxOf(eb, nsEb), mode); return; }
    let skinTopRgb = parseColorToRgb(skin) || { r: 110, g: 150, b: 80 };
    const belowSkin = parseColorToRgb(sampleAvgColor(src.canvas, { x: eb.x, y: clamp(Math.round(eb.y + eb.h), 0, src.canvas.height - 1), w: eb.w, h: Math.max(1, Math.round(eb.h * 0.5)) })) || skinTopRgb;
    if (domChannel(skinTopRgb) !== domChannel(belowSkin)) {
      const bsLum = 0.299 * belowSkin.r + 0.587 * belowSkin.g + 0.114 * belowSkin.b;
      const stDom = domChannel(skinTopRgb);
      if (bsLum >= 55 && chValOf(skinTopRgb, stDom) - chValOf(skinTopRgb, domChannel(belowSkin)) > 10) skinTopRgb = belowSkin;
    }
    const stSat = Math.max(skinTopRgb.r, skinTopRgb.g, skinTopRgb.b) - Math.min(skinTopRgb.r, skinTopRgb.g, skinTopRgb.b);
    const bsSat = Math.max(belowSkin.r, belowSkin.g, belowSkin.b) - Math.min(belowSkin.r, belowSkin.g, belowSkin.b);
    const bsLum2 = 0.299 * belowSkin.r + 0.587 * belowSkin.g + 0.114 * belowSkin.b;
    if (bsLum2 >= 55 && stSat < bsSat * 0.75) skinTopRgb = belowSkin;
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
}