// Публичная точка входа модуля атласа (досье импортирует ./atlas/auto-atlas).
export { AUTO_ATLAS_W, AUTO_ATLAS_H, AUTO_ATLAS_BLINK, AUTO_ATLAS_SMILE, buildAutoAtlas } from "./auto-atlas";
export type { AutoAtlasSource, AutoAtlasResult } from "./auto-atlas";
export { buildPixelAnimations } from "./frames";
export { atlasFramesFromList, buildAtlas128, computeMiniCrop, atlasDiffBbox } from "./atlas/assemble";
export { computeAtlasOffsets } from "./atlas/offsets";
export type { AtlasFrameSet, ComputedAtlasOffsets } from "./atlas/offsets";
export { buildSharedPalette, snapFrameToPalette, toFrame, frameCrop } from "./atlas/crisp";
export { detect as detectFaceOffline, detectFromRGBA } from "./face/offline-face";
export { analyzeFaceAndPalette, detectMirrorForImage } from "./face/analyze";