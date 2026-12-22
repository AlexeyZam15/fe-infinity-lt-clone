export interface Box1000 { x: number; y: number; w: number; h: number }
export function clamp(v: number, lo: number, hi: number): number { return Math.max(lo, Math.min(hi, v)); }
export function validHex(s: unknown): string | null { return (typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s)) ? s : null; }
export function unionBox(a: Box1000, b: Box1000): Box1000 {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  const r = Math.max(a.x + a.w, b.x + b.w), bo = Math.max(a.y + a.h, b.y + b.h);
  return { x, y, w: r - x, h: bo - y };
}
export function sanitizeBox(b: any): Box1000 | null {
  if (!b || typeof b !== "object") return null;
  let x = +b.x, y = +b.y, w = +b.w, h = +b.h;
  if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h)) return null;
  x = clamp(Math.round(x), 0, 990); y = clamp(Math.round(y), 0, 990);
  w = clamp(Math.round(w), 4, 1000 - x); h = clamp(Math.round(h), 4, 1000 - y);
  return { x, y, w, h };
}