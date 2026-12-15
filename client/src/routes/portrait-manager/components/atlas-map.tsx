import { useState } from "react";
import type { ImageDims, PortraitMeta } from "../types";

/**
 * Каноническая карта атласа 128×112 (GBA FE / Lex Talionis). Нумерация регионов
 * совпадает со схемой пользователя и с PORTRAIT_ATLAS_LAYOUT_SPEC в
 * server/ai/gen-appearance-dossier.ts:
 *   1 main (0,0,96,80) · 2 mini (96,0,32,32)
 *   3 eyes half-closed (96,32,32,16) · 4 eyes closed (96,48,32,16)
 *   5 default mouth (96,64,32,16)
 *   6 smile talk row (0,80)/(32,80)/(64,80) · 7 neutral talk row (0,96)/(32,96)/(64,96)
 *   unused (96,80,32,32)
 *
 * Цветные рамки внутри main — куда движок приклеивает eye/mouth патчи
 * (blinkingOffset / smilingOffset), как в auto-frame-portrait.ts.
 *
 * atlasSize: если превью — СЫРОЙ атлас 128×112 (режим edit/new), рисуем его
 * целиком в натуральную величину с якорем (0,0) — видны ВСЕ регионы. Иначе
 * (кропнутый рендер 96×80) картинка кладётся только в main-регион.
 *
 * 🆕 STATIC: если портрет статичный (размер ≠ 128×112), схема атласа не имеет
 * смысла — вместо неё показываем картинку целиком и пояснение.
 */
const S = 1.5;
const ATLAS_W = 128;
const ATLAS_H = 112;

const REGIONS = [
  { n: 1, x: 0,  y: 0,  w: 96, h: 80, border: "border-primary/60",     text: "text-primary",      name: "main 96×80" },
  { n: 2, x: 96, y: 0,  w: 32, h: 32, border: "border-violet-400/80",  text: "text-violet-400",   name: "mini 32×32" },
  { n: 3, x: 96, y: 32, w: 32, h: 16, border: "border-sky-400/80",     text: "text-sky-400",      name: "eyes half-closed" },
  { n: 4, x: 96, y: 48, w: 32, h: 16, border: "border-sky-400/80",     text: "text-sky-400",      name: "eyes closed" },
  { n: 5, x: 96, y: 64, w: 32, h: 16, border: "border-amber-400/80",   text: "text-amber-400",    name: "default mouth" },
  { n: 6, x: 0,  y: 80, w: 96, h: 16, border: "border-emerald-400/80", text: "text-emerald-400",  name: "talk + smile (open / half / closed)" },
  { n: 7, x: 0,  y: 96, w: 96, h: 16, border: "border-orange-400/80",  text: "text-orange-400",   name: "talk neutral (open / half / closed)" },
] as const;

export default function AtlasMap({ meta, imgSrc, imgOk, atlasSize, staticPortrait }: {
  meta: PortraitMeta;
  imgSrc: string;
  imgOk: boolean;
  atlasSize?: ImageDims | null;
  // Явный вердикт досье (по dims превью). undefined — решаем сами.
  staticPortrait?: boolean;
}) {
  const [natural, setNatural] = useState<ImageDims | null>(null);

  const inferredStatic = meta.staticPortrait === true ||
    (!!atlasSize && !(atlasSize.w === ATLAS_W && atlasSize.h === ATLAS_H));
  const isStatic = staticPortrait !== undefined ? staticPortrait : inferredStatic;

  // ---------------------------------------------------------------- STATIC --
  if (isStatic) {
    const dims = atlasSize ?? natural;
    const scale = dims ? Math.min(2, 288 / dims.w, 240 / dims.h) : 1.5;
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
          <span>Static portrait</span>
          {dims && (
            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-600 dark:text-sky-400">
              {dims.w}×{dims.h}
            </span>
          )}
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">no atlas</span>
        </div>
        <div className="flex min-h-[120px] items-center justify-center overflow-hidden rounded-md border border-border/60 bg-muted/30 p-2">
          {imgOk ? (
            <img
              src={imgSrc}
              alt=""
              className="max-w-full [image-rendering:pixelated]"
              style={dims ? { width: dims.w * scale, height: dims.h * scale } : undefined}
              onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            />
          ) : (
            <span className="text-[11px] text-muted-foreground">No preview</span>
          )}
        </div>
        <div className="text-[10px] leading-relaxed text-muted-foreground">
          Used as-is: one static face, no blinking and no talking frames. Blink/smile offsets are ignored
          (stored as 0,0). Anything that is not a 128×112 atlas is treated this way — in the library, on the
          site and in the game.
        </div>
      </div>
    );
  }

  // ----------------------------------------------------------------- ATLAS --
  const [bx, by] = meta.blinkingOffset;
  const [sx, sy] = meta.smilingOffset;

  const box = (x: number, y: number, w: number, h: number) => ({
    left: x * S,
    top: y * S,
    width: w * S,
    height: h * S,
  });

  const isRawAtlas = !!atlasSize && atlasSize.w === ATLAS_W && atlasSize.h === ATLAS_H;

  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-muted-foreground">Atlas layout · 128×112</div>
      <div
        className="relative overflow-hidden rounded-md border border-border/60 bg-muted/30"
        style={{ width: ATLAS_W * S, height: ATLAS_H * S }}
      >
        {/* Базовый слой: сырой атлас целиком (edit/new) либо кроп только в main */}
        {imgOk && (
          isRawAtlas ? (
            <img
              src={imgSrc}
              alt=""
              className="absolute left-0 top-0 max-w-none [image-rendering:pixelated]"
              style={{ width: ATLAS_W * S, height: ATLAS_H * S }}
            />
          ) : (
            <img
              src={imgSrc}
              alt=""
              className="absolute object-contain [image-rendering:pixelated]"
              style={box(0, 0, 96, 80)}
            />
          )
        )}

        {/* Регионы 1–7 с номерами */}
        {REGIONS.map((r) => (
          <div
            key={r.n}
            className={`absolute border ${r.border}`}
            style={box(r.x, r.y, r.w, r.h)}
            title={`${r.n}. ${r.name} · (${r.x},${r.y}) ${r.w}×${r.h}`}
          >
            <span className={`absolute left-0 top-0 bg-background/80 px-0.5 text-[8px] leading-none ${r.text}`}>
              {r.n}
            </span>
          </div>
        ))}

        {/* Разделители трёх кадров в рядах 6 и 7 (x=32, x=64) */}
        {[80, 96].map((y) =>
          [32, 64].map((x) => (
            <div
              key={`div-${x}-${y}`}
              className="absolute w-px bg-muted-foreground/40"
              style={{ left: x * S, top: y * S, height: 16 * S }}
            />
          ))
        )}

        {/* Неиспользуемый блок (96,80) 32×32 */}
        <div
          className="absolute border border-dashed border-muted-foreground/40"
          style={box(96, 80, 32, 32)}
          title="unused (96,80) 32×32"
        />

        {/* Куда движок клеит патчи на main-фрейме */}
        <div
          className="absolute border border-sky-400 bg-sky-400/25"
          style={box(bx, by, 32, 16)}
          title={`blink destination (${bx}, ${by})`}
        />
        <div
          className="absolute border border-amber-400 bg-amber-400/25"
          style={box(sx, sy, 32, 16)}
          title={`mouth destination (${sx}, ${sy})`}
        />
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
        <span>1 main · 2 mini · 3 eyes½ · 4 eyes closed · 5 mouth</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-[1px] bg-emerald-400" /> 6 talk+smile</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-[1px] bg-orange-400" /> 7 talk neutral</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-[1px] bg-sky-400" /> blink → ({bx}, {by})</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-[1px] bg-amber-400" /> mouth → ({sx}, {sy})</span>
      </div>
    </div>
  );
}