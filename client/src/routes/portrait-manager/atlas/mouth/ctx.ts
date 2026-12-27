// Общий контекст живописцев рта: собирается в paint.ts, читается хелперами.
// Геометрические поля заполняются ПОСЛЕ расчёта овала (до этого undefined —
// хелперы закрытой улыбки проверяют их через typeof, как в оригинале).
// @ts-nocheck
export interface MouthCtx {
  canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; src: any; face: any;
  W: number; H: number; an: any; Ux: number; innerLx: number; innerRx: number; Ax: number;
  info: any; mb: any; amount: number; smile: boolean; pastFangO: boolean;
  teethLineO: number | null; alreadySmiling: boolean; animSmileO: boolean;
  gapO?: number; ocxO?: number; orxO?: number; ocyO?: number; oryO?: number; blkO?: number;
  bendSmileO?: string | null; extendedOvalO?: boolean;
  outerExtO?: number; tipExtO?: number; farTipO?: number;
  getLipThrC: () => number;
  findCenterRun: (data: any, y0: number, y1: number, winL: number, winR: number, cx: number, bandHalf: number, thr: number, refY: number) => any;
  getEffSmileSide: () => string | null;
  restoreBgSpill: () => void;
}