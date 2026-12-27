// Линза улыбки (клыкастое повёрнутое лицо, овал продлён за клык).
// Порт v241: R195 (ОДИН чистый эллипсоид, без дорисовок/реставраций),
// R189/193 (кап подъёма/кончика по фактической складке), R206 (зеркало клина
// закрытой улыбки без линии зубов), R194 (капы/полоса при невалидных боксах),
// R209/214 (кламп концов к полосе зубов + подрезка по впадине, улыбка подъёмом),
// R204/205 (тела клыков поверх эллипсоида).
// @ts-nocheck
import { clamp } from "../core/num";
import { mapBox } from "../core/canvas";
import { rgbStr } from "../core/color";
import { strictIvoryAt, measureSpan204, measureFangBodies204, measureFangBodiesByBox205, pasteFangComps204 } from "./anchors";
import type { MouthCtx } from "./ctx";

export function paintSmileLens(C: MouthCtx) {
  const { ctx, src, face, W, H, Ux, innerLx, innerRx, info, amount, animSmileO, teethLineO,
    pastFangO, bendSmileO, outerExtO, tipExtO, farTipO, ocxO, orxO, ocyO, getLipThrC } = C as any;
  const dirL100 = bendSmileO === "left" ? -1 : 1;
  const tipSmile100 = (typeof tipExtO === "number") ? tipExtO : (dirL100 > 0 ? ocxO + orxO : ocxO - orxO);
  const tipFar100 = (typeof farTipO === "number") ? farTipO : (dirL100 > 0 ? ocxO - orxO : ocxO + orxO);
  let L100 = Math.min(tipFar100, tipSmile100), R100 = Math.max(tipFar100, tipSmile100);
  const cC100 = (innerLx + innerRx) / 2;
  const baseY100 = (teethLineO !== null ? teethLineO : ocyO);
  let lift100 = Ux * 0.38;
  let anchSmile100 = dirL100 > 0 ? innerRx : innerLx;
  if (teethLineO === null) anchSmile100 = cC100;
  let tipSmileX100 = dirL100 > 0 ? R100 : L100;
  const sst100 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  // R189: подъём кончика не выше фактической складки у кончика.
  try {
    const sdLift189 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
    const thrLift189 = getLipThrC();
    const xLift189 = clamp(Math.round(tipSmileX100), 0, W - 1);
    const yLiftTop189 = clamp(Math.round(baseY100 - Ux * 0.55), 0, H - 1);
    let segTopLift189 = null;
    for (let yyLift189 = clamp(Math.round(baseY100), yLiftTop189, H - 1); yyLift189 >= yLiftTop189; yyLift189--) {
      const iiLift189 = (yyLift189 * W + xLift189) * 4;
      if (sdLift189[iiLift189 + 3] >= 10 && 0.299 * sdLift189[iiLift189] + 0.587 * sdLift189[iiLift189 + 1] + 0.114 * sdLift189[iiLift189 + 2] < thrLift189) {
        const saLift189 = yyLift189;
        while (yyLift189 >= yLiftTop189) { const iiB = (yyLift189 * W + xLift189) * 4; if (!(sdLift189[iiB + 3] >= 10 && 0.299 * sdLift189[iiB] + 0.587 * sdLift189[iiB + 1] + 0.114 * sdLift189[iiB + 2] < thrLift189)) break; yyLift189--; }
        segTopLift189 = yyLift189 + 1;
        if (saLift189 - segTopLift189 > Ux * 0.6) segTopLift189 = null;
        break;
      }
    }
    if (segTopLift189 !== null) lift100 = Math.min(lift100, Math.max(0, baseY100 - segTopLift189) + 6);
    else lift100 = Math.min(lift100, Ux * 0.18);
  } catch (e) { /* optional */ }
  const centerY100 = (x) => {
    const d100 = (x - anchSmile100) * dirL100;
    if (d100 <= 0) return baseY100;
    const span100 = Math.max(4, Math.abs(tipSmileX100 - anchSmile100));
    let t100 = d100 / span100;
    if (teethLineO === null) t100 = Math.pow(Math.min(1, t100), 1.6);
    return baseY100 - lift100 * sst100(t100);
  };
  // R193: кончик капится измеренным концом складки за клыком (ход от наружного края).
  try {
    const sdTip193 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
    const thrTip193 = getLipThrC();
    const tolTip193 = Math.max(4, Ux * 0.15), thTip193 = Math.max(5, Ux * 0.22);
    const xLimTip193 = Math.round(dirL100 > 0 ? R100 : L100);
    let xxTip193 = Math.round(outerExtO), lastTip193 = xxTip193, missTip193 = 0, prevTip193 = centerY100(xxTip193);
    while (true) {
      xxTip193 += dirL100;
      if (dirL100 > 0 ? xxTip193 > xLimTip193 : xxTip193 < xLimTip193) break;
      if (xxTip193 < 0 || xxTip193 >= W) break;
      const yT193 = clamp(Math.round(prevTip193 - Ux * 0.35), 0, H - 1), yB193 = clamp(Math.round(prevTip193 + Ux * 0.35), 0, H - 1);
      let segTip193 = null, distTip193 = 1e18, yyTip193 = yT193;
      while (yyTip193 <= yB193) {
        const iiTip193 = (yyTip193 * W + xxTip193) * 4;
        if (sdTip193[iiTip193 + 3] >= 10 && 0.299 * sdTip193[iiTip193] + 0.587 * sdTip193[iiTip193 + 1] + 0.114 * sdTip193[iiTip193 + 2] < thrTip193) {
          const saTip193 = yyTip193;
          while (yyTip193 <= yB193 && sdTip193[(yyTip193 * W + xxTip193) * 4 + 3] >= 10 && (0.299 * sdTip193[(yyTip193 * W + xxTip193) * 4] + 0.587 * sdTip193[(yyTip193 * W + xxTip193) * 4 + 1] + 0.114 * sdTip193[(yyTip193 * W + xxTip193) * 4 + 2]) < thrTip193) yyTip193++;
          const cyTip193 = (saTip193 + yyTip193 - 1) / 2, thSegTip193 = yyTip193 - saTip193;
          if (thSegTip193 <= thTip193 && Math.abs(cyTip193 - prevTip193) < distTip193) { distTip193 = Math.abs(cyTip193 - prevTip193); segTip193 = cyTip193; }
        } else yyTip193++;
      }
      if (segTip193 !== null && distTip193 <= tolTip193) { lastTip193 = xxTip193; prevTip193 = segTip193; missTip193 = 0; }
      else if (++missTip193 > 4) break;
    }
    const pastFangWalk193 = dirL100 > 0 ? lastTip193 > outerExtO : lastTip193 < outerExtO;
    if (pastFangWalk193) {
      const capTip193 = dirL100 > 0 ? Math.max(lastTip193, outerExtO + 2) : Math.min(lastTip193, outerExtO - 2);
      if (dirL100 > 0 ? capTip193 < tipSmileX100 : capTip193 > tipSmileX100) {
        tipSmileX100 = capTip193;
        if (dirL100 > 0) R100 = Math.max(capTip193, tipFar100 + 4); else L100 = Math.min(capTip193, tipFar100 - 4);
      }
    }
  } catch (e) { /* optional */ }
  // R206: без линии зубов при pastFang и валидном боксе клыка линза натягивается
  // по той же линии, что клин закрытой улыбки (кончик = край клыка + 0.30Ux).
  let centerY195M206 = null;
  if (teethLineO === null && pastFangO && typeof outerExtO === "number") {
    try {
      const sdM206 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const thrM206 = getLipThrC();
      const lumM206 = (xx, yy) => { const ii = (yy * W + xx) * 4; return sdM206[ii + 3] >= 10 ? 0.299 * sdM206[ii] + 0.587 * sdM206[ii + 1] + 0.114 * sdM206[ii + 2] : 1e9; };
      const segNearM206 = (xx) => {
        const y0M = clamp(Math.round(baseY100 - Ux * 0.35), 0, H - 1), y1M = clamp(Math.round(baseY100 + Ux * 0.60), y0M, H - 1);
        let yyM = y0M, bestM = null, bestDM = 1e18;
        while (yyM <= y1M) {
          if (lumM206(xx, yyM) < thrM206) {
            const yaM = yyM;
            while (yyM <= y1M && lumM206(xx, yyM) < thrM206) yyM++;
            const cyM = (yaM + yyM - 1) / 2, dM = Math.abs(cyM - baseY100);
            if (dM < bestDM) { bestDM = dM; bestM = cyM; }
          } else yyM++;
        }
        return (bestM !== null && bestDM <= Math.max(3, Ux * 0.35)) ? bestM : null;
      };
      const smCyM206 = (xx) => { let s = 0, n = 0; for (let d = -2; d <= 2; d++) { const v = segNearM206(xx + d); if (v !== null) { s += v; n++; } } return n ? s / n : null; };
      const nearEndM206 = dirL100 > 0 ? innerRx : innerLx;
      const farEndM206 = dirL100 > 0 ? innerLx : innerRx;
      const smNearM206 = smCyM206(Math.round(nearEndM206));
      const smFarM206 = smCyM206(Math.round(farEndM206));
      const fangBoxM206 = dirL100 > 0 ? face.rightFang : face.leftFang;
      let ivoryFracM206 = 0;
      if (fangBoxM206) {
        const fbM206 = mapBox(fangBoxM206, src);
        if (fbM206 && fbM206.w >= 2 && fbM206.h >= 2) {
          let totM = 0, ivM = 0;
          for (let fyv = Math.max(0, Math.round(fbM206.y)); fyv < Math.min(H, fbM206.y + fbM206.h); fyv += 3)
            for (let fxv = Math.max(0, Math.round(fbM206.x)); fxv < Math.min(W, fbM206.x + fbM206.w); fxv += 3) {
              const iiv = (fyv * W + fxv) * 4;
              if (sdM206[iiv + 3] < 10) continue;
              totM++;
              const frv = sdM206[iiv], fgv = sdM206[iiv + 1], fbv = sdM206[iiv + 2];
              if (0.299 * frv + 0.587 * fgv + 0.114 * fbv > 150 && Math.max(frv, fgv, fbv) - Math.min(frv, fgv, fbv) < 100 && (frv + fbv) / 2 >= fgv - 30) ivM++;
            }
          ivoryFracM206 = totM ? ivM / totM : 0;
        }
      }
      if (ivoryFracM206 >= 0.25) {
        const dropM206 = (smNearM206 !== null && smFarM206 !== null) ? (smNearM206 - smFarM206) : 0;
        const liftMaxM206 = clamp(dropM206 + Ux * 0.11, Ux * 0.16, Ux * 0.38);
        const cyNearM206 = (smNearM206 !== null ? smNearM206 : baseY100) - liftMaxM206;
        const fangWM206 = Math.abs(outerExtO - nearEndM206);
        const extM206 = Math.max(2, fangWM206 + Ux * 0.30);
        const tipXM206 = clamp(nearEndM206 + dirL100 * extM206, 0, W - 1);
        tipSmileX100 = tipXM206;
        if (dirL100 > 0) R100 = Math.max(tipXM206, tipFar100 + 4); else L100 = Math.min(tipXM206, tipFar100 - 4);
        const anchM206 = anchSmile100, baseM206 = baseY100, nearM206 = nearEndM206, cyNM206 = cyNearM206, extFM206 = extM206, fangWM206b = fangWM206, dirM206 = dirL100, sstM206 = sst100, UxM206 = Ux;
        centerY195M206 = (x) => {
          const dM206 = (x - anchM206) * dirM206;
          if (dM206 <= 0) return baseM206;
          const dNearM206 = (x - nearM206) * dirM206;
          if (dNearM206 <= 0) {
            const spanNM206 = Math.max(4, Math.abs(nearM206 - anchM206));
            const tNM206 = Math.pow(clamp(dM206 / spanNM206, 0, 1), 1.6);
            return baseM206 - (baseM206 - cyNM206) * sstM206(tNM206);
          }
          const riseM206 = UxM206 * 0.04 * sstM206(dNearM206 / Math.max(1, extFM206)) + Math.max(0, dNearM206 - fangWM206b) * 0.5;
          return cyNM206 - riseM206;
        };
      }
    } catch (e) { /* optional */ }
  }
  // R194: капы высоты по кромкам зубов; при невалидных боксах клыков — span-режим.
  let capTop100 = {}, capBot100 = {}, fangZone194 = null, lensSpan194 = false;
  let capX0194 = 0, capX1194 = 0;
  if (teethLineO !== null) {
    try {
      const sdCap194 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const ivory194 = (xx, yy) => strictIvoryAt(sdCap194, W, H, xx, yy);
      capX0194 = clamp(Math.floor(Math.min(L100, R100)), 0, W - 1);
      capX1194 = clamp(Math.ceil(Math.max(L100, R100)), capX0194, W - 1);
      const capBand194 = Math.max(8, Ux * 0.35);
      const fangBoxIvory194 = (fb194) => {
        if (!fb194) return 0;
        const fm194 = mapBox(fb194, src);
        if (!fm194 || fm194.w < 2 || fm194.h < 2) return 0;
        let tot194 = 0, iv194 = 0;
        for (let fyv194 = Math.max(0, Math.round(fm194.y)); fyv194 < Math.min(H, fm194.y + fm194.h); fyv194 += 3)
          for (let fxv194 = Math.max(0, Math.round(fm194.x)); fxv194 < Math.min(W, fm194.x + fm194.w); fxv194 += 3) {
            const iiv194 = (fyv194 * W + fxv194) * 4;
            if (sdCap194[iiv194 + 3] < 10) continue;
            tot194++;
            const frv194 = sdCap194[iiv194], fgv194 = sdCap194[iiv194 + 1], fbv194 = sdCap194[iiv194 + 2];
            const flv194 = 0.299 * frv194 + 0.587 * fgv194 + 0.114 * fbv194;
            if (flv194 > 150 && Math.max(frv194, fgv194, fbv194) - Math.min(frv194, fgv194, fbv194) < 100 && (frv194 + fbv194) / 2 >= fgv194 - 30) iv194++;
          }
        return tot194 ? iv194 / tot194 : 0;
      };
      if (fangBoxIvory194(face.leftFang) < 0.25 || fangBoxIvory194(face.rightFang) < 0.25) {
        const hasIv194 = {};
        for (let hx194 = capX0194; hx194 <= capX1194; hx194++) {
          for (let hy194 = Math.max(0, Math.round(baseY100 - 8)); hy194 <= Math.min(H - 1, Math.round(baseY100 + 14)); hy194++) if (ivory194(hx194, hy194)) { hasIv194[hx194] = 1; break; }
        }
        let cSpan194 = clamp(Math.round(cC100), capX0194, capX1194);
        if (!hasIv194[cSpan194]) {
          let bdSpan194 = 1e18, bcSpan194 = -1;
          for (let nx194 = capX0194; nx194 <= capX1194; nx194++) if (hasIv194[nx194] && Math.abs(nx194 - cSpan194) < bdSpan194) { bdSpan194 = Math.abs(nx194 - cSpan194); bcSpan194 = nx194; }
          cSpan194 = bcSpan194;
        }
        if (cSpan194 >= 0) {
          let spanL194 = cSpan194, gapSL194 = 0;
          for (let lx194 = cSpan194 - 1; lx194 >= capX0194; lx194--) { if (hasIv194[lx194]) { spanL194 = lx194; gapSL194 = 0; } else if (++gapSL194 > 3) break; }
          let spanR194 = cSpan194; gapSL194 = 0;
          for (let rx194b = cSpan194 + 1; rx194b <= capX1194; rx194b++) { if (hasIv194[rx194b]) { spanR194 = rx194b; gapSL194 = 0; } else if (++gapSL194 > 3) break; }
          if (spanR194 - spanL194 >= 20) {
            lensSpan194 = true;
            L100 = Math.max(L100, spanL194 - 2);
            R100 = Math.min(R100, spanR194 + 8);
            const spanW194 = spanR194 - spanL194;
            fangZone194 = { l0: spanL194, l1: Math.round(spanL194 + spanW194 * 0.35), r0: Math.round(spanR194 - spanW194 * 0.35), r1: spanR194 };
          }
        }
      }
      for (let cx194 = capX0194; cx194 <= capX1194; cx194++) {
        let topY194 = -1, gap194 = 0;
        for (let cy194 = Math.floor(baseY100) - 1; cy194 >= Math.max(0, Math.round(baseY100 - capBand194)); cy194--) {
          if (ivory194(cx194, cy194)) { topY194 = cy194; gap194 = 0; } else if (topY194 >= 0 && ++gap194 > 2) break;
        }
        let botY194 = -1; gap194 = 0;
        for (let cy194b = Math.ceil(baseY100) + 1; cy194b <= Math.min(H - 1, Math.round(baseY100 + capBand194)); cy194b++) {
          if (ivory194(cx194, cy194b)) { botY194 = cy194b; gap194 = 0; } else if (botY194 >= 0 && ++gap194 > 2) break;
        }
        if (topY194 >= 0 && baseY100 - topY194 <= capBand194) capTop100[cx194] = baseY100 - topY194;
        if (botY194 >= 0 && botY194 - baseY100 <= capBand194) capBot100[cx194] = botY194 - baseY100;
      }
      const fillCaps194 = (caps194) => {
        const out194 = {};
        for (let fx194b = capX0194; fx194b <= capX1194; fx194b++) {
          if (caps194[fx194b] === undefined) {
            let found194 = null;
            for (let dd194 = 1; dd194 <= 8 && found194 === null; dd194++) {
              if (caps194[fx194b - dd194] !== undefined) found194 = caps194[fx194b - dd194];
              else if (caps194[fx194b + dd194] !== undefined) found194 = caps194[fx194b + dd194];
            }
            if (found194 !== null) out194[fx194b] = found194;
          } else out194[fx194b] = caps194[fx194b];
        }
        const sm194 = {};
        for (let sx194 = capX0194; sx194 <= capX1194; sx194++) {
          if (out194[sx194] === undefined) continue;
          const vals194 = [];
          for (let mx194 = sx194 - 3; mx194 <= sx194 + 3; mx194++) if (out194[mx194] !== undefined) vals194.push(out194[mx194]);
          vals194.sort((a194, b194) => a194 - b194);
          sm194[sx194] = vals194[Math.floor(vals194.length / 2)];
        }
        return sm194;
      };
      capTop100 = fillCaps194(capTop100);
      capBot100 = fillCaps194(capBot100);
    } catch (eCap194) { capTop100 = {}; capBot100 = {}; fangZone194 = null; lensSpan194 = false; }
  }
  // R209/214: концы линзы с зубами клампятся к измеренной полосе зубов+клыков;
  // кромка подрезается по впадине (>=4 пустых столбцов у кромки).
  const teethLens209 = (teethLineO !== null);
  if (teethLens209) {
    try {
      const sd209 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const ivory209 = (xx, yy) => strictIvoryAt(sd209, W, H, xx, yy);
      const lo209 = clamp(Math.floor(Math.min(L100, R100)) - 10, 0, W - 1), hi209 = clamp(Math.ceil(Math.max(L100, R100)) + 10, lo209, W - 1);
      const cnt209 = (xx) => { let c209 = 0; for (let yy209 = clamp(Math.round(baseY100 - 8), 0, H - 1); yy209 <= clamp(Math.round(baseY100 + 14), 0, H - 1); yy209++) if (ivory209(xx, yy209)) c209++; return c209; };
      let cen209 = clamp(Math.round(cC100), lo209, hi209);
      if (cnt209(cen209) < 5) { let bd209 = 1e18, bc209 = -1; for (let nx209 = lo209; nx209 <= hi209; nx209++) if (cnt209(nx209) >= 5 && Math.abs(nx209 - cen209) < bd209) { bd209 = Math.abs(nx209 - cen209); bc209 = nx209; } if (bc209 >= 0) cen209 = bc209; }
      if (cnt209(cen209) >= 5) {
        const maxGap209 = clamp(Math.round(Ux * 0.18), 8, 16);
        let spanL209 = cen209, gapL209 = 0;
        for (let lx209 = cen209 - 1; lx209 >= lo209; lx209--) { if (cnt209(lx209) >= 5) { spanL209 = lx209; gapL209 = 0; } else if (++gapL209 > maxGap209) break; }
        let spanR209 = cen209, gapR209 = 0;
        for (let rx209 = cen209 + 1; rx209 <= hi209; rx209++) { if (cnt209(rx209) >= 5) { spanR209 = rx209; gapR209 = 0; } else if (++gapR209 > maxGap209) break; }
        if (spanR209 - spanL209 >= 20) {
          const trimEnd209 = (endX209, dirT209) => {
            let gapRun209 = 0;
            for (let k209 = 0; k209 <= 12; k209++) {
              const tx209 = endX209 + dirT209 * k209;
              if (tx209 < lo209 || tx209 > hi209) break;
              if (cnt209(tx209) < 5) {
                if (++gapRun209 >= 4) {
                  let nx209 = tx209 + dirT209;
                  while (nx209 >= lo209 && nx209 <= hi209 && cnt209(nx209) < 5) nx209 += dirT209;
                  if (nx209 < lo209 || nx209 > hi209 || Math.abs(nx209 - endX209) > 16) return endX209;
                  if (cnt209(nx209 + dirT209) < 5 || cnt209(nx209 + dirT209 * 2) < 5) return endX209;
                  return nx209;
                }
              } else gapRun209 = 0;
            }
            return endX209;
          };
          spanL209 = trimEnd209(spanL209, 1);
          spanR209 = trimEnd209(spanR209, -1);
        }
        if (spanR209 - spanL209 >= 20) { L100 = Math.max(L100, spanL209 + 2); R100 = Math.min(R100, spanR209 - 2); }
      }
    } catch (e209) { /* optional */ }
  }
  // R195: один чистый эллипсоид на весь рот, попиксельно, поверх исходника.
  const cxE195 = (L100 + R100) / 2;
  const rxE195 = Math.max(4, (R100 - L100) / 2 - (R100 - L100) * 0.05);
  const ryE195 = Math.max(1.2, rxE195 * (0.17 + 0.30 * amount * amount) * 0.70);
  const topKE195 = 0.70, botKE195 = 1.30;
  const x0E195 = clamp(Math.floor(cxE195 - rxE195), 0, W - 1);
  const x1E195 = clamp(Math.ceil(cxE195 + rxE195) - 1, x0E195, W - 1);
  for (let xE195 = x0E195; xE195 <= x1E195; xE195++) {
    const uE195 = (xE195 + 0.5 - cxE195) / rxE195;
    if (Math.abs(uE195) >= 1) continue;
    const profE195 = Math.sqrt(1 - uE195 * uE195);
    const hTE195 = ryE195 * profE195 * topKE195;
    const hBE195 = ryE195 * profE195 * botKE195;
    let cyE195 = centerY195M206 ? centerY195M206(xE195) : baseY100;
    if (teethLens209 && animSmileO) {
      const dir209 = (bendSmileO === "left") ? -1 : 1;
      const end209 = dir209 > 0 ? cxE195 + rxE195 : cxE195 - rxE195;
      const t209 = clamp(((xE195 - cxE195) * dir209) / Math.max(4, Math.abs(end209 - cxE195)), 0, 1);
      const lift209 = Math.min(Ux * 0.26, rxE195 * 0.30);
      cyE195 = baseY100 - lift209 * (t209 * t209 * (3 - 2 * t209));
    }
    let yTE195 = cyE195 - hTE195, yBE195 = cyE195 + hBE195;
    if (teethLens209) {
      const ct209 = capTop100[xE195], cb209 = capBot100[xE195];
      if (ct209 !== undefined) yTE195 = Math.max(yTE195, cyE195 - ct209);
      if (cb209 !== undefined) yBE195 = Math.min(yBE195, cyE195 + cb209 + amount * clamp(Ux * 0.10, 3, 9));
    }
    if (yBE195 - yTE195 < 1) continue;
    const yy0E195 = clamp(Math.ceil(yTE195 - 0.5), 0, H - 1);
    const yy1E195 = clamp(Math.floor(yBE195 - 0.5), yy0E195, H - 1);
    for (let yyE195 = yy0E195; yyE195 <= yy1E195; yyE195++) {
      const tpE195 = clamp((yyE195 + 0.5 - yTE195) / Math.max(1, yBE195 - yTE195), 0, 1);
      const lumE195 = 0.299 * (info.top.r + (info.bottom.r - info.top.r) * tpE195) + 0.587 * (info.top.g + (info.bottom.g - info.top.g) * tpE195) + 0.114 * (info.top.b + (info.bottom.b - info.top.b) * tpE195);
      const gryE195 = clamp(lumE195 * 0.5, 6, 26);
      ctx.fillStyle = rgbStr({ r: gryE195, g: gryE195, b: gryE195 });
      ctx.fillRect(xE195, yyE195, 1, 1);
    }
  }
  // R204/205: тела клыков поверх эллипсоида (span-режим или по боксам).
  const pasteComps = (comps, sd) => {
    if (!comps) return;
    const cd = ctx.getImageData(0, 0, W, H), cdd = cd.data; let ch = false;
    const pastePx = (x, y) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const ii = (y * W + x) * 4;
      if (sd[ii + 3] < 10) return;
      if (cdd[ii] !== sd[ii] || cdd[ii + 1] !== sd[ii + 1] || cdd[ii + 2] !== sd[ii + 2]) {
        cdd[ii] = sd[ii]; cdd[ii + 1] = sd[ii + 1]; cdd[ii + 2] = sd[ii + 2]; cdd[ii + 3] = 255; ch = true;
      }
    };
    pasteFangComps204(pastePx, sd, W, H, comps);
    if (ch) ctx.putImageData(cd, 0, 0);
  };
  if (lensSpan194 && fangZone194) {
    try {
      const sdLens204 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const ivoryLens204 = (xx, yy) => strictIvoryAt(sdLens204, W, H, xx, yy);
      const spanLens204 = measureSpan204(sdLens204, W, H, ivoryLens204, baseY100, Math.round(cxE195), capX0194, capX1194) || [fangZone194.l0, fangZone194.r1];
      const compsLens204 = measureFangBodies204(sdLens204, W, H, ivoryLens204, spanLens204[0], spanLens204[1], baseY100, Math.round(cxE195));
      pasteComps(compsLens204, sdLens204);
    } catch (eLens204) { /* optional */ }
  } else {
    try {
      const sdLens205 = src.canvas.getContext("2d").getImageData(0, 0, W, H).data;
      const ivoryLens205 = (xx, yy) => strictIvoryAt(sdLens205, W, H, xx, yy);
      const compsLens205 = measureFangBodiesByBox205(sdLens205, W, H, ivoryLens205, face, src);
      pasteComps(compsLens205, sdLens205);
    } catch (eLens205) { /* optional */ }
  }
}