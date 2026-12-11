import type { ImageDims, PortraitMeta } from "../types";

/**
 * Схема атласа 128×112: main-фрейм 96×80 слева, справа strip с blink (96,48)
 * и mouth (96,80) патчами 32×16. Цветные рамки внутри main — куда эти патчи
 * приклеиваются (blinkingOffset / smilingOffset), как в auto-frame-portrait.ts.
 *
 * atlasSize: если превью — СЫРОЙ атлас 128×112 (режим edit/new), рисуем его
 * в натуральную величину с якорем в (0,0) — overflow-hidden обрезает до main-
 * фрейма, и рамки offsets ложатся точно на лицо. Иначе (кропнутый рендер) —
 * object-contain.
 */
export default function AtlasMap({ meta, imgSrc, imgOk, atlasSize }: {
  meta: PortraitMeta;
  imgSrc: string;
  imgOk: boolean;
  atlasSize?: ImageDims | null;
}) {
  const S = 1.5;
  const [bx, by] = meta.blinkingOffset;
  const [sx, sy] = meta.smilingOffset;
  const box = (x: number, y: number, w: number, h: number) => ({
    left: x * S,
    top: y * S,
    width: w * S,
    height: h * S,
  });
  const isRawAtlas = !!atlasSize && atlasSize.w === 128 && atlasSize.h === 112;
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-muted-foreground">Atlas layout · 128×112</div>
      <div
        className="relative overflow-hidden rounded-md border border-border/60 bg-muted/30"
        style={{ width: 128 * S, height: 112 * S }}
      >
        <div className="absolute overflow-hidden border border-primary/40 bg-background/60" style={box(0, 0, 96, 80)}>
          {imgOk && (
            isRawAtlas ? (
              <img
                src={imgSrc}
                alt=""
                className="absolute left-0 top-0 max-w-none [image-rendering:pixelated]"
                style={{ width: 128 * S, height: 112 * S }}
              />
            ) : (
              <img src={imgSrc} alt="" className="h-full w-full object-contain [image-rendering:pixelated]" />
            )
          )}
        </div>
        <div
          className="absolute border border-sky-400/90 bg-sky-400/20"
          style={box(bx, by, 32, 16)}
          title={`blink destination (${bx}, ${by})`}
        />
        <div
          className="absolute border border-amber-400/90 bg-amber-400/20"
          style={box(sx, sy, 32, 16)}
          title={`smile destination (${sx}, ${sy})`}
        />
        <div className="absolute border border-dashed border-sky-400/60" style={box(96, 48, 32, 16)} />
        <div className="absolute border border-dashed border-amber-400/60" style={box(96, 80, 32, 16)} />
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-[1px] bg-sky-400" /> blink → ({bx}, {by})
        </span>
        <span className="flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-[1px] bg-amber-400" /> smile → ({sx}, {sy})
        </span>
        <span>dashed = source patches in the atlas strip</span>
      </div>
    </div>
  );
}