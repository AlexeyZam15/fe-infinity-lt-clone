// ============================================================================
// OFFSETS ЗОН ГЛАЗ И РТА — ПРЯМОЙ ПОРТ computeAtlasOffsets (orc-animator,
// Раунд 222 / ENGINE_V 246). Считаются ПО КАДРАМ, а не по готовому атласу:
//
//   1. кадры уменьшаются до 96×80 (area-average, кэш smallFrame164;
//      Раунд 226 ускорил downscaleArea137 предрасчётом весов — бит-в-бит);
//   2. маска перекраски зоны = пиксели, где вариант отличается от базы
//      (сумма |dRGB| > 6): глаза — eyesHalf+eyesClosed,
//      рот — talkSmall+talkWide+smileClosed+smileSmall+smileWide;
//   3. окно 32×16 двигается по 96×80 (bestPatchWindow): максимум накрытых
//      пикселей маски, при равенстве — центр окна ближе к центроиду маски;
//   4. левый верхний угол окна = оффсет зоны. Нет перекраски → фолбэк
//      глаза (24,24), рот (24,40).
//
// ⚠️ Сборщик вызывает это ДО кейинга/снапа к палитре — по СЫРЫМ перекрашенным
// кадрам, как в референсе: снап к ≤256 цветам исходника схлопывает тонкую
// перекраску век обратно в базовую кожу (пустая маска → fallback). Покрасочная
// обработка одинакова во всех кадрах, поэтому обработанная перекраска ⊆ сырой
// и окно по сырой маске накрывает и финальные пиксели атласа — «вариант ==
// main + патч» остаётся попиксельным и второй линии рта не остаётся.
// ============================================================================
import { smallFrame164 } from "../core/canvas";
import { buildChangedMask, bestPatchWindow, PATCH_W, PATCH_H } from "./patch-window";
import type { WindowPick } from "./patch-window";

const MAIN_W = 96;
const MAIN_H = 80;

/** Фолбэки референса: нет перекраски → канонические окна, НЕ нули. */
export const FALLBACK_BLINK: [number, number] = [24, 24];
export const FALLBACK_SMILE: [number, number] = [24, 40];

export interface AtlasFrameSet {
  base: HTMLCanvasElement;
  eyesHalf?: HTMLCanvasElement | null;
  eyesClosed?: HTMLCanvasElement | null;
  talkSmall?: HTMLCanvasElement | null;
  talkWide?: HTMLCanvasElement | null;
  smileClosed?: HTMLCanvasElement | null;
  smileSmall?: HTMLCanvasElement | null;
  smileWide?: HTMLCanvasElement | null;
}

export interface ComputedAtlasOffsets {
  blinkingOffset: [number, number];
  smilingOffset: [number, number];
  talkingOffset: [number, number];
  eyeWindow: WindowPick;
  mouthWindow: WindowPick;
}

function data96(src?: HTMLCanvasElement | null): Uint8ClampedArray | null {
  if (!src) return null;
  const c96 = (src.width === MAIN_W && src.height === MAIN_H) ? src : smallFrame164(src);
  return c96 ? c96.getContext("2d")!.getImageData(0, 0, MAIN_W, MAIN_H).data : null;
}

function fallbackWindow(xy: [number, number]): WindowPick {
  return { x: xy[0], y: xy[1], w: PATCH_W, h: PATCH_H, covered: 0, total: 0, coverage: 1 };
}

/** Оффсеты зон глаз и рта по кадрам (порт computeAtlasOffsets, Раунд 222). */
export function computeAtlasOffsets(f?: AtlasFrameSet | null): ComputedAtlasOffsets {
  let eyeWin = fallbackWindow(FALLBACK_BLINK);
  let mouthWin = fallbackWindow(FALLBACK_SMILE);
  try {
    const baseData = data96(f?.base);
    if (f && baseData) {
      const datasOf = (canvases: Array<HTMLCanvasElement | null | undefined>) => {
        const arr: Uint8ClampedArray[] = [];
        for (const cv of canvases) {
          const d = data96(cv);
          if (d) arr.push(d);
        }
        return arr;
      };
      const eyeDatas = datasOf([f.eyesHalf, f.eyesClosed]);
      if (eyeDatas.length) {
        eyeWin = bestPatchWindow(
          buildChangedMask(baseData, eyeDatas, MAIN_W, MAIN_H),
          MAIN_W, MAIN_H, FALLBACK_BLINK,
        );
      }
      const mouthDatas = datasOf([f.talkSmall, f.talkWide, f.smileClosed, f.smileSmall, f.smileWide]);
      if (mouthDatas.length) {
        mouthWin = bestPatchWindow(
          buildChangedMask(baseData, mouthDatas, MAIN_W, MAIN_H),
          MAIN_W, MAIN_H, FALLBACK_SMILE,
        );
      }
    }
  } catch (e) {
    console.warn("atlas offsets failed, hardcoded fallback", e);
  }
  return {
    blinkingOffset: [eyeWin.x, eyeWin.y],
    smilingOffset: [mouthWin.x, mouthWin.y],
    talkingOffset: [mouthWin.x, mouthWin.y],
    eyeWindow: eyeWin,
    mouthWindow: mouthWin,
  };
}