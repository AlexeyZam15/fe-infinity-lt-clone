// Три анимации (моргание / разговор / разговор с улыбкой) из кадров движка.
// Порт v241: R212 (ремонт зеркальной пары глаз у входа), R185 (окно поиска
// клыков по ширине бокса рта — высокие бивни при крошечном боксе).
// @ts-nocheck
import { clamp, sanitizeBox } from "./core/num";
import { cloneWorking, mapBox } from "./core/canvas";
import { refineFangBox, refineMouthLine1000 } from "./mouth/anchors";
import { paintRefMouth } from "./mouth/paint";
import { paintRefEyes } from "./eyes/paint";
import { smileSideForFace } from "./smile-side";

export function buildPixelAnimations(src, face, R?) {
  R = R || {};
  if (face.mouth && face.leftEye && !face.rightEye) {
    const mcR = face.mouth.x + face.mouth.w / 2;
    face = Object.assign({}, face, { rightEye: { x: clamp(Math.round(2 * mcR - (face.leftEye.x + face.leftEye.w)), 0, 900), y: face.leftEye.y, w: face.leftEye.w, h: face.leftEye.h } });
  } else if (face.mouth && face.rightEye && !face.leftEye) {
    const mcL = face.mouth.x + face.mouth.w / 2;
    face = Object.assign({}, face, { leftEye: { x: clamp(Math.round(2 * mcL - (face.rightEye.x + face.rightEye.w)), 0, 900), y: face.rightEye.y, w: face.rightEye.w, h: face.rightEye.h } });
  }
  // R212: частично флипнутое лицо — пара глаз зеркальна. Скоринг
  // «правдоподобность+контраст»: белок ≥2% или тёмное пятно ≥25% при avg≥55
  // → +sd бокса, иначе −50. Явный выигрыш зеркала (>15) — зеркалим пару.
  try {
    if (face.leftEye && face.rightEye) {
      const fxE212 = (b) => b ? { x: 1000 - b.x - b.w, y: b.y, w: b.w, h: b.h } : b;
      const faceFlipE212 = Object.assign({}, face, { leftEye: fxE212(face.rightEye), rightEye: fxE212(face.leftEye) });
      const eyePairScore212 = (pair212) => {
        let tot212 = 0;
        try {
          const sdPx212 = src.canvas.getContext("2d").getImageData(0, 0, src.canvas.width, src.canvas.height).data;
          const SW212 = src.canvas.width, SH212 = src.canvas.height;
          pair212.forEach((b212) => {
            if (!b212) { tot212 -= 50; return; }
            const mb212 = mapBox(b212, src); if (!mb212) { tot212 -= 50; return; }
            const x0 = clamp(Math.round(mb212.x), 0, SW212 - 1), x1 = clamp(Math.round(mb212.x + mb212.w), x0 + 1, SW212);
            const y0 = clamp(Math.round(mb212.y), 0, SH212 - 1), y1 = clamp(Math.round(mb212.y + mb212.h), y0 + 1, SH212);
            let n = 0, s = 0, s2 = 0, dk = 0, wh = 0;
            for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
              const ii = (yy * SW212 + xx) * 4;
              if (sdPx212[ii + 3] < 10) continue;
              const r = sdPx212[ii], g = sdPx212[ii + 1], b = sdPx212[ii + 2];
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              n++; s += lum; s2 += lum * lum;
              if (lum < 85) dk++;
              if (lum >= 178 && (Math.max(r, g, b) - Math.min(r, g, b)) <= 48) wh++;
            }
            if (!n) { tot212 -= 50; return; }
            const avg = s / n, sd = Math.sqrt(Math.max(0, s2 / n - avg * avg));
            const plausible = (wh / n >= 0.02) || (dk / n >= 0.25 && avg >= 55);
            tot212 += plausible ? sd : -50;
          });
        } catch (eS212) { return 0; }
        return tot212;
      };
      const scAsIs212 = eyePairScore212([face.leftEye, face.rightEye]);
      const scFlip212 = eyePairScore212([faceFlipE212.leftEye, faceFlipE212.rightEye]);
      if (scFlip212 > scAsIs212 + 15) face = faceFlipE212;
    }
  } catch (e212) { /* optional */ }
  if (face.mouth) {
    const lf0 = face.leftFang, rf0 = face.rightFang;
    let lf = lf0, rf = rf0;
    if (lf && !rf) rf = { x: clamp(1000 - (lf.x + lf.w), 0, 900), y: lf.y, w: lf.w, h: lf.h };
    if (rf && !lf) lf = { x: clamp(1000 - (rf.x + rf.w), 0, 900), y: rf.y, w: rf.w, h: rf.h };
    const lfR = refineFangBox(src, lf, face.mouth, true);
    const rfR = refineFangBox(src, rf, face.mouth, false);
    if (lfR || rfR) face = Object.assign({}, face, { leftFang: lfR, rightFang: rfR });
    const fangPosOk126 = (fb) => fb && (fb.y + fb.h) >= face.mouth.y - face.mouth.h * 0.15 && fb.y <= face.mouth.y + face.mouth.h * 1.15 && (fb.y + fb.h) <= face.mouth.y + face.mouth.h * 2 && fb.x + fb.w >= face.mouth.x - face.mouth.w * 0.4 && fb.x <= face.mouth.x + face.mouth.w * 1.4;
    if (face.leftFang && !fangPosOk126(face.leftFang)) face = Object.assign({}, face, { leftFang: null });
    if (face.rightFang && !fangPosOk126(face.rightFang)) face = Object.assign({}, face, { rightFang: null });
    if (face.leftFang && (face.leftFang.x + face.leftFang.w) < face.mouth.x - face.mouth.w * 0.2) face = Object.assign({}, face, { leftFang: null });
    if (face.rightFang && face.rightFang.x > face.mouth.x + face.mouth.w * 1.2) face = Object.assign({}, face, { rightFang: null });
    let mlrAll = refineMouthLine1000(src, face);
    const mlrOk123 = (mlr) => mlr && mlr.top1000 >= face.mouth.y - face.mouth.h * 0.6 && mlr.top1000 <= face.mouth.y + face.mouth.h * 1.35;
    if (!mlrOk123(mlrAll)) mlrAll = null;
    if (mlrAll) {
      const fangOkR = (fb) => fb && (fb.y + fb.h >= mlrAll.top1000 - 10);
      const fangPickR = (refinedFb, nsFb, isLeftR) => {
        const innerOkR = (fbR) => fbR && (isLeftR ? (fbR.x + fbR.w) >= face.mouth.x - face.mouth.w * 0.2 : fbR.x <= face.mouth.x + face.mouth.w * 1.2);
        const speckR = !!(nsFb && refinedFb && refinedFb.w * refinedFb.h < nsFb.w * nsFb.h * 0.2);
        if (!speckR && fangOkR(refinedFb) && innerOkR(refinedFb)) return refinedFb;
        if (nsFb && innerOkR(nsFb) && (nsFb.y + nsFb.h >= mlrAll.top1000 - face.mouth.h * 0.5)) return nsFb;
        return null;
      };
      face = Object.assign({}, face, {
        leftFang: fangPickR(face.leftFang, lf0, true),
        rightFang: fangPickR(face.rightFang, rf0, false),
        mouthRefined: mlrAll,
      });
    } else if (!face.leftFang && !face.rightFang) {
      const mlr = refineMouthLine1000(src, face);
      if (mlrOk123(mlr)) face = Object.assign({}, face, { mouthRefined: mlr });
    }
    if (!face.leftFang || !face.rightFang) {
      try {
        const mbA = mapBox(face.mouth, src);
        // R185: вертикаль окна — от ШИРИНЫ бокса рта (крошечный бокс не режет бивни).
        const mbExA = { x: clamp(Math.round(mbA.x - mbA.w * 0.35), 0, src.w - 1), y: clamp(Math.round(mbA.y - Math.max(mbA.h * 0.2, mbA.w * 0.45)), 0, src.h - 1), w: 0, h: 0 };
        mbExA.w = Math.max(2, clamp(Math.round(mbA.x + mbA.w * 1.35), mbExA.x + 1, src.w) - mbExA.x);
        mbExA.h = Math.max(2, clamp(Math.round(mbA.y + mbA.h + Math.max(mbA.h * 0.7, mbA.w * 0.45)), mbExA.y + 1, src.h) - mbExA.y);
        const sdA = src.canvas.getContext("2d").getImageData(0, 0, src.w, src.h).data;
        const brightA = (x, y) => {
          const iA = (y * src.w + x) * 4;
          if (sdA[iA + 3] < 10) return false;
          const lA = 0.299 * sdA[iA] + 0.587 * sdA[iA + 1] + 0.114 * sdA[iA + 2];
          const sA = Math.max(sdA[iA], sdA[iA + 1], sdA[iA + 2]) - Math.min(sdA[iA], sdA[iA + 1], sdA[iA + 2]);
          return lA > 165 && sA < 95;
        };
        const thrRunA = Math.max(6, Math.round(mbA.h * 0.45));
        const groupsA = [];
        for (let xA = Math.round(mbExA.x); xA < Math.round(mbExA.x + mbExA.w); xA++) {
          let runA = 0, bestA = 0, curTopA = -1, bestTopA = -1;
          for (let yA = Math.round(mbExA.y); yA < Math.round(mbExA.y + mbExA.h); yA++) {
            if (brightA(xA, yA)) { if (runA === 0) curTopA = yA; runA++; if (runA > bestA) { bestA = runA; bestTopA = curTopA; } }
            else runA = 0;
          }
          if (bestA < thrRunA) continue;
          const lastGA = groupsA[groupsA.length - 1];
          if (lastGA && xA - lastGA.r <= 3) { lastGA.r = xA; if (bestTopA < lastGA.top) lastGA.top = bestTopA; if (bestTopA + bestA - 1 > lastGA.bot) lastGA.bot = bestTopA + bestA - 1; }
          else groupsA.push({ l: xA, r: xA, top: bestTopA, bot: bestTopA + bestA - 1 });
        }
        const cxA = mbA.x + mbA.w / 2;
        let leftGA = null, rightGA = null;
        groupsA.forEach((gA) => {
          if ((gA.bot - gA.top + 1) < Math.max(20, mbA.h * 0.6)) return;
          let crmA = 0;
          for (let cxA2 = gA.l; cxA2 <= gA.r; cxA2++) for (let cyA2 = Math.round(gA.top + (gA.bot - gA.top) * 0.66); cyA2 <= gA.bot; cyA2++) {
            const ciA2 = (cyA2 * src.w + cxA2) * 4;
            if (sdA[ciA2 + 3] < 10) continue;
            const rA2 = sdA[ciA2], gA2 = sdA[ciA2 + 1], bA2 = sdA[ciA2 + 2];
            const lumA2 = 0.299 * rA2 + 0.587 * gA2 + 0.114 * bA2;
            if (lumA2 > 105 && Math.max(rA2, gA2, bA2) - Math.min(rA2, gA2, bA2) < 75 && (rA2 + bA2) / 2 >= gA2 - 20) crmA++;
          }
          if (crmA < 12) return;
          const cA = (gA.l + gA.r) / 2;
          if (cA < cxA - mbA.w * 0.12 && !leftGA) leftGA = gA;
          if (cA > cxA + mbA.w * 0.12) rightGA = gA;
        });
        if (leftGA && rightGA) {
          const gapA = rightGA.l - (leftGA.r + 1);
          const gapCxA = (leftGA.r + 1 + rightGA.l) / 2;
          if (gapA >= mbExA.w * 0.18 && gapA <= mbExA.w * 0.85 && Math.abs(gapCxA - cxA) <= mbExA.w * 0.22 && (leftGA.r - leftGA.l + 1) <= mbExA.w * 0.3 && (rightGA.r - rightGA.l + 1) <= mbExA.w * 0.3) {
            const boxFromGroupA = (gA, isLeftA) => {
              const outA = Math.round(gapA * 0.10), inA = Math.round(gapA * 0.04);
              const gx1 = isLeftA ? Math.max(Math.round(mbExA.x), gA.l - outA) : Math.max(Math.round(mbExA.x), gA.l - inA);
              const gx2 = isLeftA ? Math.min(Math.round(mbExA.x + mbExA.w) - 1, gA.r + inA) : Math.min(Math.round(mbExA.x + mbExA.w) - 1, gA.r + outA);
              const gBotA = Math.min(Math.round(mbExA.y + mbExA.h) - 1, gA.bot + Math.round(gapA * 0.3));
              return sanitizeBox({ x: Math.round(gx1 / src.w * 1000), y: Math.round(gA.top / src.h * 1000), w: Math.max(1, Math.round((gx2 - gx1 + 1) / src.w * 1000)), h: Math.max(1, Math.round((gBotA - gA.top + 1) / src.h * 1000)) });
            };
            const addA = {};
            if (!face.leftFang) addA.leftFang = boxFromGroupA(leftGA, true);
            if (!face.rightFang) addA.rightFang = boxFromGroupA(rightGA, false);
            if (addA.leftFang || addA.rightFang) face = Object.assign({}, face, addA);
          }
        }
      } catch (e) { /* fangs optional */ }
    }
    const ss = smileSideForFace(src, face);
    if (ss) face = Object.assign({}, face, { smileSide: ss });
  }
  const base = cloneWorking(src);
  const eyesClosedC = cloneWorking(src); paintRefEyes(eyesClosedC, src, face, "closed");
  const eyesHalfC = cloneWorking(src); paintRefEyes(eyesHalfC, src, face, "half");
  const mouthC = (amount, smile) => {
    const c = cloneWorking(src);
    paintRefMouth(c, src, face, amount, smile, R && R.mouthPastFang);
    return c;
  };
  const mouthSmallC = mouthC(0.35, false);
  const mouthWideC = mouthC(1, false);
  const smileClosedC = mouthC(0, true);
  const smileSmallC = mouthC(0.35, true);
  const smileWideC = mouthC(1, true);
  const seq = (entries) => entries.map((e) => ({ canvas: e[0], delay: e[1] }));
  const titles = (face.animations || []).map((a) => a.title || "");
  const descs = (face.animations || []).map((a) => a.description || "");
  const builtList = [
    {
      title: titles[0] || "Моргание", type: "blink",
      description: descs[0] || "Глаза закрываются и открываются: кадры перекрашены пикселями по строкам.",
      frames: seq([[base, 140], [base, 140], [eyesHalfC, 110], [eyesClosedC, 180], [eyesClosedC, 180], [eyesHalfC, 110], [base, 140], [base, 140]]),
    },
    {
      title: titles[1] || "Разговор", type: "talk",
      description: descs[1] || "Рот открывается и закрывается в ритме речи.",
      frames: seq([[base, 120], [mouthSmallC, 110], [mouthWideC, 140], [mouthSmallC, 110], [mouthWideC, 140], [mouthSmallC, 110]]),
    },
    {
      title: titles[2] || "Разговор с улыбкой", type: "talk",
      description: descs[2] || "Тот же разговор, но с приподнятыми уголками рта.",
      frames: seq([[smileClosedC, 130], [smileSmallC, 110], [smileWideC, 140], [smileSmallC, 110], [smileWideC, 140], [smileSmallC, 110]]),
    },
  ];
  builtList._face = face;
  return builtList;
}