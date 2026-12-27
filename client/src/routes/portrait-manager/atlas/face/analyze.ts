// Обёртки анализа: кэш детекта на картинку + санитайз боксов/палитры.
// 🆕 detectMirrorForImage пробрасывает rulesV (штамп версии правил facing).
// @ts-nocheck
import { detect as offlineDetect, MIRROR_RULES_V } from "./offline-face";
import { sanitizeBox, validHex } from "../core/num";

let cache = { img: null, face: null };

export function offlineDetectClean(img) {
  if (!img) return null;
  if (cache.img !== img) {
    let f = null;
    try { f = offlineDetect(img); } catch (e) { console.warn("offline face detect failed", e); }
    let clean = null;
    if (f) { try { clean = JSON.parse(JSON.stringify(f, (k, v) => (k.indexOf("debug") === 0 ? undefined : v))); } catch (e) { clean = null; } }
    cache = { img, face: clean };
  }
  return cache.face ? JSON.parse(JSON.stringify(cache.face)) : null;
}

export async function detectMirrorForImage(img) {
  if (!img) return null;
  await new Promise((r) => setTimeout(r, 30));
  const f = offlineDetectClean(img);
  if (!f || !f.facing || f.facing === "none") return null;
  return {
    facing: f.facing,
    shouldMirror: f.facing === "right",
    confidence: f.facingConfidence || 0.5,
    method: "offline",
    rulesV: f.mirrorRulesV != null ? f.mirrorRulesV : MIRROR_RULES_V,
  };
}

const EMPTY_FACE = () => ({
  description: "Офлайн-детектор не смог проанализировать картинку.",
  hasFace: false, leftEye: null, rightEye: null, mouth: null, mouthSmiling: false,
  leftFang: null, rightFang: null,
  palette: { skin: null, lash: null, mouthDark: null, lip: null, tooth: null }, animations: [],
});

export async function analyzeFaceAndPalette(img) {
  if (!img) return EMPTY_FACE();
  await new Promise((r) => setTimeout(r, 30));
  const face = offlineDetectClean(img);
  if (!face) return EMPTY_FACE();
  face.leftEye = sanitizeBox(face.leftEye); face.rightEye = sanitizeBox(face.rightEye); face.mouth = sanitizeBox(face.mouth);
  face.leftFang = sanitizeBox(face.leftFang); face.rightFang = sanitizeBox(face.rightFang);
  const p = face.palette || {};
  face.palette = { skin: validHex(p.skin), lash: validHex(p.lash), mouthDark: validHex(p.mouthDark), lip: validHex(p.lip), tooth: validHex(p.tooth) };
  face.mouthSmiling = face.mouthSmiling === true;
  face.hasFace = !!face.hasFace;
  return face;
}