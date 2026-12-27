import { useState } from "react";
import type { ImageDims, PortraitMeta } from "../types";

/**
 * 🆕 УПРОЩЕНО: персонажу нужны ТОЛЬКО глаза и рот — движок клеит ровно два
 * патча на main-фрейм. Остальные регионы атласа (mini, talk-ряды, unused) —
 * исходный арт, они больше не размечаются цифрами и не забивают легенду.
 *
 * Показываем: картинку, контур main 96×80 и ДВЕ рамки-назначения
 * (blinkingOffset / smilingOffset).
 * 🆕 БЕЗ надписей внутри рамок — текст перекрывал лицо; названия и координаты
 * живут в легенде под схемой и в hover-title каждой рамки.
 * Прочие слоты — тонкая нейтральная сетка без подписей (для ориентира).
 *
 * Раскладка (Раунд 222): mini 32×32 в (96,16); углы (96,0)/(96,96) 32×16 — фон;
 * глаза (96,48)/(96,64); рот (96,80); улыбка (0/32/64,80); talk (0/32/64,96).
 *
 * atlasSize: сырой атлас 128×112 (edit/new) рисуем целиком с якорем (0,0);
 * иначе кропнутый рендер кладём только в main-регион.
 * STATIC: не-атлас показываем целиком с бейджем W×H.
 */
const S = 1.5;
const ATLAS_W = 128;
const ATLAS_H = 112;
const PW = 32;
const PH = 16;

// Прочие слоты вне main — только визуальный ориентир, без номеров/подписей.
const OTHER_SLOTS: Array<[number, number, number, number]> = [
  [96, 0, PW, PH],     // фон-угол
  [96, 16, 32, 32],    // mini
  [96, 48, PW, PH],    // eyes half
  [96, 64, PW, PH],    // eyes closed
  [96, 80, PW, PH],    // mouth default
  [96, 96, PW, PH],    // фон-угол
  [0, 80, 96, PH],     // smile row
  [0, 96, 96, PH],     // talk row
];

export default function AtlasMap({ meta, imgSrc, imgOk, atlasSize, staticPortrait }: {
  meta: PortraitMeta;
  imgSrc: string;
  imgOk: boolean;
  atlasSize?: ImageDims | null;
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
          Used as-is: one static face, no blinking and no talking frames. Offsets are ignored (stored as 0,0).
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
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
        <span>Eyes &amp; mouth placement</span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">atlas 128×112</span>
      </div>
      <div
        className="relative overflow-hidden rounded-md border border-border/60 bg-muted/30"
        style={{ width: ATLAS_W * S, height: ATLAS_H * S }}
      >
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

        {/* Прочие слоты — еле заметная сетка, без подписей */}
        {isRawAtlas && OTHER_SLOTS.map(([x, y, w, h], i) => (
          <div
            key={`slot-${i}`}
            className="absolute border border-muted-foreground/15"
            style={box(x, y, w, h)}
          />
        ))}

        {/* Контур игрового кадра */}
        <div
          className="absolute border border-primary/50"
          style={box(0, 0, 96, 80)}
          title="main frame 96×80 — what the game renders"
        />

        {/* ТОЛЬКО два назначения: глаза и рот. Без текста поверх арта. */}
        <div
          className="absolute border-2 border-sky-400 bg-sky-400/10"
          style={box(bx, by, PW, PH)}
          title={`eyes destination (${bx}, ${by})`}
        />
        <div
          className="absolute border-2 border-amber-400 bg-amber-400/10"
          style={box(sx, sy, PW, PH)}
          title={`mouth destination (${sx}, ${sy})`}
        />
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-[1px] bg-sky-400" /> eyes → ({bx}, {by})
        </span>
        <span className="flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-[1px] bg-amber-400" /> mouth → ({sx}, {sy})
        </span>
      </div>
      <div className="text-[10px] leading-relaxed text-muted-foreground">
        The engine pastes only these two 32×16 patches onto the main frame. Mini icon, talk rows and the
        unused block are source art — they are not placed anywhere and need no offsets.
      </div>
    </div>
  );
}