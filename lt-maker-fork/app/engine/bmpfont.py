# C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\app\engine\bmpfont.py
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple
from functools import lru_cache
import os
from app.data.resources.fonts import Font
from app.engine import engine
import pygame
from app.utilities.typing import Color4

OUTLINE_WIDTH = 1
# Насколько меньше латинского cap-height рисовать кириллицу (в px).
# Отрицательное = мельше/легче. 0 = вровень с латиницей.
CYR_SIZE_DELTA = -2
# Потолок cap-height кириллицы (в px). Pixelify Sans чисто растеризуется
# только на "родных" точках пиксельной сетки; size 13 (cap 9) даёт правую
# палку 'н' в 2px против 1px слева. size 10 (cap 7) — чистый, как в меню.
# Поэтому кириллицу во ВСЕХ шрифтах (convo/nconvo/iconvo/bconvo/text) держим
# не выше cap 7 -> size 10, чтобы не попадать в грязный кегль.
CYR_CAP_HEIGHT = 7

# ---------------------------------------------------------------------------
# Cyrillic rendering.
#
# Cyrillic is rendered from the bundled TTF (CyrillicFont.ttf next to the
# atlas — now Pixelify Sans, a proportional game pixel face), matching the
# Latin glyphs' weight but slightly smaller (CYR_SIZE_DELTA):
#   * size is calibrated so the TTF cap height matches the atlas reference
#     cap height (outline stripped) plus CYR_SIZE_DELTA, capped at CYR_CAP_HEIGHT;
#   * EVERY glyph is aligned by the font's true baseline (face.get_ascent()),
#     NOT by its own ink bbox bottom (that raised descenders -> "dancing");
#   * outline fonts: 1 px ring in secondary colour (4-offset blit);
#   * stacked fonts: highlight = primary only, shadow = secondary at (+1,+1);
#   * the 5x7 matrix is kept ONLY as a no-TTF fallback, and it never applies
#     an outline at scale 1 (the old "bold blob" case).
# ---------------------------------------------------------------------------

_U: Dict[str, List[str]] = {
  'А': [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  'Б': ["####.", "#....", "#....", "####.", "#...#", "#...#", "####."],
  'В': ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  'Г': ["#####", "#....", "#....", "#....", "#....", "#....", "#...."],
  'Д': ["..###", "..#.#", "..#.#", ".#..#", ".#..#", "#####", "#...#"],
  'Е': ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  'Ё': [".#.#.", "#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  'Ж': ["#.#.#", "#.#.#", ".###.", "..#..", ".###.", "#.#.#", "#.#.#"],
  'З': ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  'И': ["#...#", "#...#", "#..##", "#.#.#", "##..#", "#...#", "#...#"],
  'Й': [".###.", "#...#", "#...#", "#..##", "#.#.#", "##..#", "#...#", "#...#"],
  'К': ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  'Л': ["..###", "..#.#", "..#.#", "..#.#", "..#.#", ".#..#", "#...#"],
  'М': ["#...#", "##.##", "#.#.#", "#...#", "#...#", "#...#", "#...#"],
  'Н': ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  'О': [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  'П': ["#####", "#...#", "#...#", "#...#", "#...#", "#...#", "#...#"],
  'Р': ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  'С': [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  'Т': ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  'У': ["#...#", "#...#", "#...#", ".####", "....#", "....#", "####."],
  'Ф': ["..#..", ".###.", "#.#.#", "#.#.#", "#.#.#", ".###.", "..#.."],
  'Х': ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  'Ц': ["#..#.", "#..#.", "#..#.", "#..#.", "#..#.", "#####", "....#"],
  'Ч': ["#...#", "#...#", "#...#", ".####", "....#", "....#", "....#"],
  'Ш': ["#.#.#", "#.#.#", "#.#.#", "#.#.#", "#.#.#", "#.#.#", "#####"],
  'Щ': ["#.#.#", "#.#.#", "#.#.#", "#.#.#", "#.#.#", "#####", "....#"],
  'Ъ': ["##...", ".#...", ".#...", ".###.", ".#..#", ".#..#", ".###."],
  'Ы': ["#...#", "#...#", "#...#", "##..#", "#.#.#", "#.#.#", "##..#"],
  'Ь': ["#....", "#....", "#....", "####.", "#...#", "#...#", "####."],
  'Э': ["####.", "....#", "....#", ".####", "....#", "....#", "####."],
  'Ю': ["#..#.", "#.#.#", "#.#.#", "###.#", "#.#.#", "#.#.#", "#..#."],
  'Я': [".####", "#...#", "#...#", ".####", "..#.#", ".#..#", "#...#"],
}

_L: Dict[str, List[str]] = {
  'а': [".....", ".....", ".###.", "....#", ".####", "#...#", ".####"],
  'б': ["..###", ".#...", "####.", "#...#", "#...#", "#...#", ".###."],
  'в': [".....", ".....", "####.", "#...#", "####.", "#...#", "####."],
  'г': [".....", ".....", ".####", ".#...", ".#...", ".#...", ".#..."],
  'д': [".....", ".....", "..##.", "..#.#", ".#..#", "#####", "#...#"],
  'е': [".....", ".....", ".###.", "#...#", "#####", "#....", ".###."],
  'ё': [".....", ".#.#.", ".###.", "#...#", "#####", "#....", ".###."],
  'ж': [".....", ".....", "#.#.#", "#.#.#", ".###.", "#.#.#", "#.#.#"],
  'з': [".....", ".....", "####.", "....#", ".###.", "....#", "####."],
  'и': [".....", ".....", "#...#", "#..##", "#.#.#", "##..#", "#...#"],
  'й': [".....", ".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#"],
  'к': [".....", ".....", "#...#", "#..#.", "###..", "#..#.", "#...#"],
  'л': [".....", ".....", "..###", "..#.#", "..#.#", ".#..#", "#...#"],
  'м': [".....", ".....", "#...#", "##.##", "#.#.#", "#...#", "#...#"],
  'н': [".....", ".....", "#...#", "#...#", "#####", "#...#", "#...#"],
  'о': [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  'п': [".....", ".....", "#####", "#...#", "#...#", "#...#", "#...#"],
  'р': [".....", ".....", "####.", "#...#", "#...#", "####.", "#...."],
  'с': [".....", ".....", ".###.", "#....", "#....", "#....", ".###."],
  'т': [".....", ".....", "#####", "..#..", "..#..", "..#..", "..#.."],
  'у': [".....", ".....", "#...#", "#...#", ".####", "....#", "####."],
  'ф': [".....", "..#..", ".###.", "#.#.#", "#.#.#", ".###.", "..#.."],
  'х': [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  'ц': [".....", ".....", "#..#.", "#..#.", "#..#.", "#####", "....#"],
  'ч': [".....", ".....", "#...#", "#...#", ".####", "....#", "....#"],
  'ш': [".....", ".....", "#.#.#", "#.#.#", "#.#.#", "#.#.#", "#####"],
  'щ': [".....", ".....", "#.#.#", "#.#.#", "#.#.#", "#####", "....#"],
  'ъ': [".....", ".....", "##...", ".#...", ".##..", ".#.#.", ".##.."],
  'ы': [".....", ".....", "#...#", "#...#", "##..#", "#.#.#", "##..#"],
  'ь': [".....", ".....", "#....", "#....", "####.", "#...#", "####."],
  'э': [".....", ".....", "####.", "....#", ".###.", "....#", "####."],
  'ю': [".....", ".....", "#..#.", "#.#.#", "###.#", "#.#.#", "#..#."],
  'я': [".....", ".....", ".####", "#...#", ".####", "..#.#", ".#..#"],
}

CYRILLIC_GLYPHS: Dict[str, List[str]] = {}
CYRILLIC_GLYPHS.update(_U)
CYRILLIC_GLYPHS.update(_L)

_DESCENDERS = set("руфдцщДЦЩ")
_MATRIX_ROWS = 7

_TTF_CACHE: Dict[Tuple[str, int], pygame.font.Font] = {}
_GLYPH_CACHE: Dict[tuple, Tuple[engine.Surface, int]] = {}
_INK_CACHE: Dict[tuple, Tuple[tuple, Optional[tuple]]] = {}

_DEBUG = bool(os.environ.get('LT_FONT_DEBUG'))
_DEBUG_DIR = 'font_debug'


def _debug_dump(tag: str, surf) -> None:
  if not _DEBUG:
    return
  try:
    os.makedirs(_DEBUG_DIR, exist_ok=True)
    pygame.image.save(surf, os.path.join(_DEBUG_DIR, tag + '.png'))
  except Exception as e:
    print('font debug dump failed:', e)


def _load_ttf(path: str, size: int) -> Optional[pygame.font.Font]:
  if not path or size <= 0:
    return None
  key = (os.path.abspath(path), size)
  if key in _TTF_CACHE:
    return _TTF_CACHE[key]
  try:
    face = pygame.font.Font(path, size)
  except Exception:
    return None
  _TTF_CACHE[key] = face
  return face


def _discover_fallback_ttf(directory: str) -> Optional[str]:
  try:
    names = [f for f in os.listdir(directory) if f.lower().endswith('.ttf')]
  except Exception:
    return None
  if not names:
    return None
  names.sort(key=lambda f: (0 if 'cyrillic' in f.lower() else 1, f.lower()))
  return os.path.join(directory, names[0])


def _transparent(surf, px) -> bool:
  if px[3] == 0:
    return True
  ck = surf.get_colorkey()
  if ck is not None and (px[0], px[1], px[2]) == (ck[0], ck[1], ck[2]):
    return True
  return False


def _luma(c) -> float:
  return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def _scan_cell(surf, x: int, y: int, w: int, h: int):
  counts: Dict[tuple, int] = {}
  top, bottom = None, None
  sw, sh = surf.get_size()
  for yy in range(max(0, y), min(y + h, sh)):
    for xx in range(max(0, x), min(x + w, sw)):
      px = surf.get_at((xx, yy))
      if _transparent(surf, px):
        continue
      key = (px[0], px[1], px[2], px[3])
      counts[key] = counts.get(key, 0) + 1
      if top is None:
        top = yy - y
      bottom = yy - y + 1
  return counts, top, bottom


def _glyph_shape(ch: str) -> Tuple[List[str], int]:
  rows = CYRILLIC_GLYPHS[ch]
  baseline_row = len(rows) - 1 - (1 if ch in _DESCENDERS else 0)
  return rows, baseline_row


def _glyph_columns(ch: str) -> int:
  width = 0
  for row in CYRILLIC_GLYPHS[ch]:
    for i, c in enumerate(row):
      if c == '#':
        width = max(width, i + 1)
  return max(1, width)


def _render_matrix(rows: List[str], baseline_row: int, scale: int,
                   cell_h: int, baseline: int, advance: int,
                   primary: tuple, outline: Optional[tuple],
                   shift: Tuple[int, int] = (0, 0)) -> engine.Surface:
  """Last-resort fallback (no TTF). Outline only at scale >= 2."""
  if scale < 2:
    outline = None
  ink = set()
  for ry, row in enumerate(rows):
    for rx, c in enumerate(row):
      if c == '#':
        for sy in range(scale):
          for sx in range(scale):
            ink.add((rx * scale + sx, ry * scale + sy))
  margin = OUTLINE_WIDTH if outline is not None else 0
  edge = set()
  if outline is not None:
    for (x, y) in ink:
      for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
          if dx == 0 and dy == 0:
            continue
          n = (x + dx, y + dy)
          if n not in ink:
            edge.add(n)
  surf = engine.create_surface((max(advance, 1), max(cell_h, 1)), True)
  glyph_h = len(rows) * scale
  origin_y = baseline - (baseline_row + 1) * scale
  lo = margin
  hi = cell_h - glyph_h - margin
  if hi < lo:
    hi = lo
  origin_y = max(lo, min(origin_y, hi))
  ox = margin + shift[0]
  oy = origin_y + shift[1]

  def paint(cells, colour):
    for (x, y) in cells:
      X, Y = x + ox, y + oy
      if 0 <= X < advance and 0 <= Y < cell_h:
        surf.set_at((X, Y), colour)

  if outline is not None:
    paint(edge, outline)
  paint(ink, primary)
  return surf


@lru_cache()
def default_render_with_outline(font: pygame.font.Font, char: str, height: int, internal_color: Color4,
                                outline_color: Color4) -> Tuple[engine.Surface, int]:
  text_width, _ = font.size(char)
  surf = engine.create_surface((text_width + 2 * OUTLINE_WIDTH, height), True)
  internal = font.render(char, False, internal_color)
  outline = font.render(char, False, outline_color)
  for i in -OUTLINE_WIDTH, OUTLINE_WIDTH:
    surf.blit(outline, (i + OUTLINE_WIDTH, OUTLINE_WIDTH))
  surf.blit(outline, (OUTLINE_WIDTH, i + OUTLINE_WIDTH))
  surf.blit(internal, (OUTLINE_WIDTH, OUTLINE_WIDTH))
  return surf, text_width


@lru_cache()
def default_render(font: pygame.font.Font, char: str, height: int, color: Color4) -> Tuple[engine.Surface, int]:
  text_width, _ = font.size(char)
  surf = engine.create_surface((text_width, height), True)
  black = font.render(char, False, color)
  surf.blit(black, (0, 0))
  return surf, text_width


@dataclass
class CharGlyph():
  """Class representing a char position and dimension on the sheet"""
  x: int
  y: int
  char_width: int


class BmpFont():
  def __init__(self, font_info: Font, png_path: str, idx_path: str):
    self.all_uppercase = False
    self.all_lowercase = False
    self.stacked = False
    self.chartable: Dict[str, CharGlyph] = {}
    self.idx_path = idx_path
    self.png_path = png_path
    self.space_offset = 0
    self._width = 8
    self.height = 16
    self.memory: Dict[str, Dict[str, Tuple[engine.Surface, int]]] = {}
    self.font_info = font_info
    self.fallback_font = None
    self._ttf_path: Optional[str] = None
    self._ttf_size = 0

    with open(self.idx_path, 'r', encoding='utf-8') as fp:
      for x in fp.readlines():
        words = x.strip().split()
        if not words:
          continue
        if words[0] == 'alluppercase':
          self.all_uppercase = True
        elif words[0] == 'alllowercase':
          self.all_lowercase = True
        elif words[0] == 'stacked':
          self.stacked = True
        elif words[0] == 'space_offset':
          self.space_offset = int(words[1])
        elif words[0] == "width":
          self._width = int(words[1])
        elif words[0] == "height":
          self.height = int(words[1])
        else:  # Default to index entry.
          if words[0] == "space":
            words[0] = ' '
          if self.all_uppercase:
            words[0] = words[0].upper()
          if self.all_lowercase:
            words[0] = words[0].lower()
          self.chartable[words[0]] = CharGlyph(int(words[1]) * self._width,
                                               int(words[2]) * self.height,
                                               int(words[3]))

    self.default_color = font_info.default_color or 'default'
    self.surfaces: Dict[str, engine.Surface] = {}
    self.surfaces[self.default_color] = engine.image_load(self.png_path)

    # --- Calibrate against this font's own Latin glyphs ------------------
    self._cyr_scale = 1
    self._ref_cap: Optional[int] = None
    self._ref_base = max(5, int(round(self.height * 0.78)))
    self._reference: Optional[CharGlyph] = None
    for ref in ('H', 'A', 'E', 'M', 'N', 'O', 'X', 'h', 'a', 'e'):
      if ref in self.chartable:
        self._reference = self.chartable[ref]
        break
    if self._reference is not None:
      try:
        _, top, bottom = _scan_cell(
          self.surfaces[self.default_color],
          self._reference.x, self._reference.y, self._width, self.height)
        if top is not None and bottom is not None:
          cap = bottom - top
          base = bottom
          if self._outline_enabled() and cap >= 6:
            cap -= 2
            base -= 1
          if 3 <= cap <= self.height:
            self._ref_cap = cap
            self._ref_base = base
            scale = max(1, int(round(cap / float(_MATRIX_ROWS))))
            margin = OUTLINE_WIDTH if self._outline_enabled() else 0
            max_scale = max(1, (self.height - 2 * margin) // _MATRIX_ROWS)
            self._cyr_scale = min(scale, max_scale)
      except Exception:
        pass

    # --- TTF for everything the atlas lacks (Cyrillic first) -------------
    ttf_path = None
    try:
      ttf_path = self.font_info.ttf_path()
    except Exception:
      ttf_path = None
    if not ttf_path:
      directory = os.path.dirname(self.idx_path) or os.path.dirname(self.png_path)
      ttf_path = _discover_fallback_ttf(directory)
    if ttf_path:
      self._ttf_path = ttf_path
      self._ttf_size = self._calibrate_ttf_size(ttf_path)
      self.fallback_font = _load_ttf(ttf_path, self._ttf_size)

    if _DEBUG:
      print('FONT %s: cell=%dx%d ref_cap=%s ref_base=%d ttf=%s@%d matrix_scale=%d stacked=%s outline=%s' % (
        os.path.basename(self.png_path), self._width, self.height, self._ref_cap,
        self._ref_base, os.path.basename(ttf_path) if ttf_path else None,
        self._ttf_size, self._cyr_scale, self.stacked, self._outline_enabled()))

  # ---------------------------------------------------------------- helpers
  def _calibrate_ttf_size(self, path: str) -> int:
    """Pick the TTF size whose cap height matches the atlas reference cap,
    adjusted by CYR_SIZE_DELTA (negative = smaller / lighter Cyrillic),
    but never above CYR_CAP_HEIGHT (keeps Pixelify on a clean pixel grid)."""
    base_target = self._ref_cap if self._ref_cap else max(6, self.height - 6)
    target = max(5, min(CYR_CAP_HEIGHT, base_target + CYR_SIZE_DELTA))
    best_size, best_diff = max(5, self.height - 4), 999
    for size in range(5, self.height + 7):
      face = _load_ttf(path, size)
      if face is None:
        break
      h = 0
      for probe in ('Н', 'H', 'О'):
        try:
          r = face.render(probe, False, (255, 255, 255, 255)).get_bounding_rect()
        except Exception:
          r = None
        if r is not None and r.height > 0:
          h = r.height
          break
      if h <= 0:
        continue
      diff = abs(h - target)
      if diff < best_diff:
        best_size, best_diff = size, diff
      if h > target + 1:
        break
    return best_size

  def get_base_surf(self) -> engine.Surface:
    return self.surfaces[self.default_color]

  def modify_string(self, string: str) -> str:
    if self.all_uppercase:
      string = string.upper()
    if self.all_lowercase:
      string = string.lower()
    return string

  def _outline_enabled(self) -> bool:
    return bool(getattr(self.font_info, 'outline_font', False))

  def _surface_for(self, color: str) -> engine.Surface:
    return self.surfaces.get(color, self.surfaces[self.default_color])

  def _palette_ink(self, color: str) -> Optional[Tuple[tuple, Optional[tuple]]]:
    try:
      primary = tuple(self.font_info.primary_color(color))
    except Exception:
      return None
    secondary = None
    if self._outline_enabled() or self.stacked:
      try:
        secondary = tuple(self.font_info.secondary_color(color))
      except Exception:
        secondary = None
    if secondary is not None and secondary[:3] == primary[:3]:
      secondary = None
    return primary, secondary

  def _sampled_ink(self, color: str, layer: int) -> Tuple[tuple, Optional[tuple]]:
    primary, outline = (255, 255, 255, 255), None
    if self._reference is None:
      return primary, outline
    try:
      surf = self._surface_for(color)
      counts, _, _ = _scan_cell(
        surf, self._reference.x, self._reference.y + layer * self.height,
        self._width, self.height)
      if counts:
        ordered = sorted(counts.keys(), key=_luma, reverse=True)
        primary = ordered[0]
        if len(ordered) > 1 and (self._outline_enabled() or self.stacked):
          outline = ordered[-1]
          if outline[:3] == primary[:3]:
            outline = None
    except Exception:
      pass
    return primary, outline

  def _inks(self, color: str, layer: int = 0) -> Tuple[tuple, Optional[tuple]]:
    key = (self.png_path, color, layer, self._width, self.height)
    cached = _INK_CACHE.get(key)
    if cached is not None:
      return cached
    resolved = self._palette_ink(color)
    if resolved is None:
      resolved = self._sampled_ink(color, layer)
    primary, outline = resolved
    if self.stacked:
      shadow = outline if outline is not None else (0, 0, 0, 255)
      result = (primary, None) if layer == 0 else (shadow, None)
    else:
      result = (primary, outline if self._outline_enabled() else None)
    _INK_CACHE[key] = result
    return result

  # ---------------------------------------------------------------- glyphs
  def _ttf_has(self, c: str) -> bool:
    if not self.fallback_font:
      return False
    try:
      m = self.fallback_font.metrics(c)
      return bool(m) and m[0] is not None
    except Exception:
      return False

  def _ttf_pad(self) -> int:
    return OUTLINE_WIDTH if (self._outline_enabled() and not self.stacked) else 0

  def _ttf_advance(self, c: str) -> int:
    r = self.fallback_font.render(c, False, (255, 255, 255, 255)).get_bounding_rect()
    return max(1, r.width) + 2 * self._ttf_pad() + 1

  def _ttf_glyph(self, c: str, color: str, layer: int = 0) -> Optional[Tuple[engine.Surface, int]]:
    if not self._ttf_has(c):
      return None
    key = (self.png_path, color, c, layer, self._ttf_size, self._ref_base, self.height)
    cached = _GLYPH_CACHE.get(key)
    if cached is not None:
      return cached
    try:
      primary, outline = self._inks(color, layer)
      face = self.fallback_font
      ink = face.render(c, False, primary)
      bbox = ink.get_bounding_rect()
      gw = max(1, bbox.width)
      pad = self._ttf_pad()
      advance = gw + 2 * pad + 1
      surf = engine.create_surface((advance, self.height), True)
      shift = (1, 1) if (self.stacked and layer == 1) else (0, 0)
      # Align EVERY glyph by the font's true baseline (ascent), not by its
      # own ink bbox bottom (that raised descenders -> "dancing" letters).
      dx = pad - bbox.left + shift[0]
      dy = self._ref_base - face.get_ascent() + shift[1]
      if outline is not None and not self.stacked:
        ring = face.render(c, False, outline)
        for ddx, ddy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
          surf.blit(ring, (dx + ddx, dy + ddy))
      surf.blit(ink, (dx, dy))
      if _DEBUG:
        base = os.path.splitext(os.path.basename(self.png_path))[0]
        _debug_dump('%s_%s_l%d_ttf%d' % (base, c, layer, self._ttf_size), surf)
      result = (surf, advance)
      _GLYPH_CACHE[key] = result
      return result
    except Exception:
      return None

  def _matrix_glyph(self, ch: str, color: str, layer: int = 0) -> Tuple[engine.Surface, int]:
    rows, baseline_row = _glyph_shape(ch)
    margin = OUTLINE_WIDTH if (self._outline_enabled() and self._cyr_scale >= 2) else 0
    advance = (_glyph_columns(ch) + 1) * self._cyr_scale + 2 * margin
    primary, outline = self._inks(color, layer)
    shift = (1, 1) if (self.stacked and layer == 1) else (0, 0)
    surf = _render_matrix(rows, baseline_row, self._cyr_scale, self.height,
                          self._ref_base, advance, primary, outline, shift)
    return surf, advance

  def _extra_glyph(self, c: str, color: str, layer: int = 0) -> Optional[Tuple[engine.Surface, int]]:
    """TTF first (normal weight), matrix only if the TTF is missing."""
    ttf = self._ttf_glyph(c, color, layer)
    if ttf is not None:
      return ttf
    if c in CYRILLIC_GLYPHS:
      return self._matrix_glyph(c, color, layer)
    return None

  def _extra_advance(self, c: str) -> int:
    if self._ttf_has(c):
      return self._ttf_advance(c)
    if c in CYRILLIC_GLYPHS:
      margin = OUTLINE_WIDTH if (self._outline_enabled() and self._cyr_scale >= 2) else 0
      return (_glyph_columns(c) + 1) * self._cyr_scale + 2 * margin
    return 8

  # ---------------------------------------------------------------- metrics
  @lru_cache()
  def _get_char_width(self, c: str) -> int:
    if c in self.chartable:
      return self.chartable[c].char_width
    return self._extra_advance(c)

  @lru_cache()
  def _get_char_from_surf(self, c: str, color: str = None) -> Tuple[engine.Surface, int]:
    if not color:
      color = self.default_color
    if c in self.chartable:
      info = self.chartable[c]
      base = self._surface_for(color)
      return engine.subsurface(base, (info.x, info.y, self._width, self.height)), info.char_width
    extra = self._extra_glyph(c, color)
    if extra is not None:
      return extra
    print("unknown char: %s" % c)
    base = self._surface_for(color)
    return engine.subsurface(base, (0, 0, self._width, self.height)), 8

  @lru_cache()
  def _get_stacked_char_from_surf(self, c: str, color: str = None) -> Tuple[engine.Surface, engine.Surface, int]:
    if not color:
      color = self.default_color
    if c in self.chartable:
      info = self.chartable[c]
      base = self._surface_for(color)
      high = engine.subsurface(base, (info.x, info.y, self._width, self.height))
      low = engine.subsurface(base, (info.x, info.y + self.height, self._width, self.height))
      return high, low, info.char_width
    high = self._extra_glyph(c, color, 0)
    low = self._extra_glyph(c, color, 1)
    if high is not None and low is not None:
      return high[0], low[0], high[1]
    print("unknown char: %s" % c)
    base = self._surface_for(color)
    high = engine.subsurface(base, (0, 0, self._width, self.height))
    low = engine.subsurface(base, (0, self.height, self._width, self.height))
    return high, low, 8

  # ---------------------------------------------------------------- drawing
  def blit(self, string, surf, pos=(0, 0), color: Optional[str] = None, no_process=False):
    if not color:
      color = self.default_color

    def normal_render(left, top, string: str, bcolor):
      for c in string:
        c_surf, char_width = self._get_char_from_surf(c, bcolor)
        engine.blit(surf, c_surf, (left, top))
        left += char_width + self.space_offset

    def stacked_render(left, top, string: str, bcolor):
      for c in string:
        highsurf, lowsurf, char_width = self._get_stacked_char_from_surf(c, bcolor)
        engine.blit(surf, lowsurf, (left, top))
        engine.blit(surf, highsurf, (left, top))
        left += char_width + self.space_offset

    x, y = pos
    string = self.modify_string(string)
    if self.stacked:
      stacked_render(x, y, string, color)
    else:
      normal_render(x, y, string, color)

  def blit_right(self, string, surf, pos, color=None):
    width = self.width(string)
    self.blit(string, surf, (pos[0] - width, pos[1]), color)

  def blit_center(self, string, surf, pos, color=None):
    width = self.width(string)
    self.blit(string, surf, (pos[0] - width // 2, pos[1]), color)

  def size(self, string):
    return (self.width(string), self.height)

  def width(self, string):
    length = 0
    string = self.modify_string(string)
    for c in string:
      length += self._get_char_width(c)
    length += self.space_offset * max(0, len(string) - 1)
    return length