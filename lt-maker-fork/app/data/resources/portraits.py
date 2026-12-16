# C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\app\data\resources\portraits.py
from collections import deque
from pathlib import Path
from typing import List, Optional, Tuple
from typing_extensions import override

from app.constants import COLORKEY, PORTRAIT_WIDTH, PORTRAIT_HEIGHT
from app.data.resources.base_catalog import ManifestCatalog
from app.data.resources.resource_prefab import WithResources
from app.utilities.data import Prefab

# ============================================================================
# STATIC PORTRAITS
#
# Картинка размером НЕ 128x112 — статичный портрет: один кадр лица, без
# моргания и анимации рта. Нормализация живёт в сеттере image.
#
# PRE-BAKED FRAME. Сервер хранит в библиотеке УЖЕ готовый игровой кадр 96x80
# (фон = точный COLORKEY, кайма деконтаминирована, бюст прижат к НИЖНЕЙ
# границе). Такой кадр проходит без повторного resize/keying → игра показывает
# ровно те же пиксели, что и сайт.
#
# 🆕 Признак pre-baked больше НЕ «все 4 угла = COLORKEY»: прижатый к низу бюст
# занимает нижние углы, и прежняя проверка ошибочно гнала готовый кадр через
# повторную нормализацию. Теперь это доля точного COLORKEY по периметру (≥20%):
# у готового кадра верхняя строка и боковые поля — фон, у сырой картинки ключа
# нет вовсе.
#
# LEGACY (в проектах ещё лежат фуллрез-статики): фон не «удаляется по допуску»,
# кайма разбирается на долю фона a и чистый цвет F = (C - (1-a)*bg)/a; градиентный
# рост flood'а доедает виньетку, останавливаясь на контуре персонажа.
#
# Безопасность прежняя: атлас 128x112 проходит насквозь; любая ошибка →
# простейший fallback (nearest + blit + глобальный snap); попытка один раз.
# ============================================================================

MAIN_W, MAIN_H = 96, 80
MINI_SIZE = 32
PATCH_W, PATCH_H = 32, 16
CHIBI_POS = (96, 16)
MINI_POS = (96, 0)
BLINK_SLOTS = ((96, 48), (96, 64))
MOUTH_SLOTS = ((0, 80), (32, 80), (64, 80), (0, 96), (32, 96), (64, 96), (96, 80))

BG_TOL_MIN = 8
BG_TOL_MAX = 28
GROW_GLOBAL = 80
GROW_STEP = 8
BAND = 2
REF_R = 5
SOLID_MIN_DIST = 24
ALPHA_CUT = 0.5
PROTECT_TOL = 18
HEAD_CROP_SIDE = 48
ALPHA_CUTOFF = 128
FALLBACK_TOL = 26
PANIC_MASKED = 0.97
# 🆕 доля точного COLORKEY по периметру кадра для признака pre-baked
PREBAKED_BORDER_SHARE = 0.20


def _read_png_size(full_path) -> Optional[Tuple[int, int]]:
  try:
    with open(full_path, 'rb') as f:
      head = f.read(24)
    if len(head) < 24 or head[:8] != b'\x89PNG\r\n\x1a\n':
      return None
    w = int.from_bytes(head[16:20], 'big')
    h = int.from_bytes(head[20:24], 'big')
    if w > 0 and h > 0:
      return w, h
  except Exception:
    pass
  return None


def _near(c, bg, tol: int) -> bool:
  return abs(c[0] - bg[0]) <= tol and abs(c[1] - bg[1]) <= tol and abs(c[2] - bg[2]) <= tol


def _dist(c, bg) -> int:
  return max(abs(c[0] - bg[0]), abs(c[1] - bg[1]), abs(c[2] - bg[2]))


def _detect_bg(surf):
  """Доминирующий цвет кромки + адаптивный допуск (фон бывает с виньеткой)."""
  w, h = surf.get_size()
  if w < 2 or h < 2:
    return None, BG_TOL_MIN
  step_x = max(1, w // 64)
  step_y = max(1, h // 64)
  pts = []
  for x in range(0, w, step_x):
    pts.append((x, 0))
    pts.append((x, h - 1))
  for y in range(0, h, step_y):
    pts.append((0, y))
    pts.append((w - 1, y))
  pts += [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]

  buckets = {}
  samples = []
  transparent = 0
  for p in pts:
    try:
      c = surf.get_at(p)
    except Exception:
      continue
    if c[3] < 128:
      transparent += 1
      continue
    samples.append(c)
    key = (c[0] >> 3, c[1] >> 3, c[2] >> 3)
    acc = buckets.get(key)
    if acc is None:
      buckets[key] = [1, c[0], c[1], c[2]]
    else:
      acc[0] += 1
      acc[1] += c[0]
      acc[2] += c[1]
      acc[3] += c[2]
  if transparent * 2 >= len(pts) or not buckets:
    return None, BG_TOL_MIN
  best = max(buckets.values(), key=lambda a: a[0])
  bg = (best[1] // best[0], best[2] // best[0], best[3] // best[0])
  spread = 0
  for c in samples:
    d = _dist(c, bg)
    if d <= 90 and d > spread:
      spread = d
  tol = max(BG_TOL_MIN, min(BG_TOL_MAX, int(round(spread + 4))))
  return bg, tol


def _is_prebaked(surf) -> bool:
  """
  🆕 Готовый кадр с сервера: 96x80 + точный COLORKEY по периметру (≥20%).
  Нижние углы может занимать бюст (арт прижат к нижней границе), поэтому
  проверка «все 4 угла» больше не используется.
  """
  try:
    if surf.get_size() != (MAIN_W, MAIN_H):
      return False
    key = (COLORKEY[0], COLORKEY[1], COLORKEY[2])
    total = 0
    hits = 0
    for x in range(MAIN_W):
      for y in (0, MAIN_H - 1):
        c = surf.get_at((x, y))
        total += 1
        if c[3] >= 128 and (c[0], c[1], c[2]) == key:
          hits += 1
    for y in range(1, MAIN_H - 1):
      for x in (0, MAIN_W - 1):
        c = surf.get_at((x, y))
        total += 1
        if c[3] >= 128 and (c[0], c[1], c[2]) == key:
          hits += 1
    return total > 0 and hits >= total * PREBAKED_BORDER_SHARE
  except Exception:
    return False


def _ink_rect(surf, bg, tol, stride: int):
  w, h = surf.get_size()
  min_x, min_y, max_x, max_y = w, h, -1, -1
  for y in range(0, h, stride):
    for x in range(0, w, stride):
      try:
        c = surf.get_at((x, y))
      except Exception:
        continue
      if c[3] < 128:
        continue
      if bg is not None and _near(c, bg, tol):
        continue
      if x < min_x:
        min_x = x
      if x > max_x:
        max_x = x
      if y < min_y:
        min_y = y
      if y > max_y:
        max_y = y
  if max_x < min_x or max_y < min_y:
    return (0, 0, w, h)
  pad = stride
  x0 = max(0, min_x - pad)
  y0 = max(0, min_y - pad)
  x1 = min(w, max_x + 1 + pad)
  y1 = min(h, max_y + 1 + pad)
  return (x0, y0, x1 - x0, y1 - y0)


def _flood(px, w, h, bg, tol, grow):
  mask = [[False] * w for _ in range(h)]
  q = deque()

  def push(x, y, ref):
    if mask[y][x]:
      return
    c = px[y][x]
    if c[3] < 128:
      ok = True
    else:
      d = _dist(c, bg)
      ok = d <= tol
      if not ok and grow and ref is not None and d <= GROW_GLOBAL:
        r = px[ref[1]][ref[0]]
        ok = max(abs(c[0] - r[0]), abs(c[1] - r[1]), abs(c[2] - r[2])) <= GROW_STEP
    if ok:
      mask[y][x] = True
      q.append((x, y))

  for x in range(w):
    push(x, 0, None)
    push(x, h - 1, None)
  for y in range(h):
    push(0, y, None)
    push(w - 1, y, None)

  while q:
    x, y = q.popleft()
    if x > 0:
      push(x - 1, y, (x, y))
    if x < w - 1:
      push(x + 1, y, (x, y))
    if y > 0:
      push(x, y - 1, (x, y))
    if y < h - 1:
      push(x, y + 1, (x, y))
  return mask


def _key_background(surf, bg, tol):
  """
  Фон → точный COLORKEY + ДЕКОНТАМИНАЦИЯ каймы.
  Смесь «персонаж+фон» разбирается: a = d(px,bg)/d(F,body), цвет = (C-(1-a)bg)/a.
  a < 0.5 → ключ, иначе чистый цвет персонажа.
  """
  w, h = surf.get_size()
  px = [[surf.get_at((x, y)) for x in range(w)] for y in range(h)]
  mask = _flood(px, w, h, bg, tol, True)
  eaten = sum(1 for y in range(h) for x in range(w) if mask[y][x])
  if eaten > PANIC_MASKED * w * h:
    mask = _flood(px, w, h, bg, min(tol, 12), False)

  dist = [[255] * w for _ in range(h)]
  q = deque()
  for y in range(h):
    for x in range(w):
      if mask[y][x]:
        dist[y][x] = 0
        q.append((x, y))
  while q:
    x, y = q.popleft()
    d = dist[y][x]
    if d >= BAND:
      continue
    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
      if 0 <= nx < w and 0 <= ny < h and not mask[ny][nx] and dist[ny][nx] > d + 1:
        dist[ny][nx] = d + 1
        q.append((nx, ny))

  def solid(x, y):
    return (not mask[y][x]) and dist[y][x] > BAND

  for y in range(h):
    for x in range(w):
      if mask[y][x]:
        surf.set_at((x, y), COLORKEY)

  for y in range(h):
    for x in range(w):
      if mask[y][x] or dist[y][x] == 0 or dist[y][x] > BAND:
        continue
      c = px[y][x]
      if c[3] < 128:
        surf.set_at((x, y), COLORKEY)
        continue
      ref = None
      for r in range(1, REF_R + 1):
        x0, x1 = max(0, x - r), min(w - 1, x + r)
        y0, y1 = max(0, y - r), min(h - 1, y + r)
        for sx in range(x0, x1 + 1):
          if solid(sx, y0):
            ref = (sx, y0)
            break
          if solid(sx, y1):
            ref = (sx, y1)
            break
        if ref:
          break
        for sy in range(y0 + 1, y1):
          if solid(x0, sy):
            ref = (x0, sy)
            break
          if solid(x1, sy):
            ref = (x1, sy)
            break
        if ref:
          break
      if ref is None:
        surf.set_at((x, y), COLORKEY)
        continue
      f = px[ref[1]][ref[0]]
      df = _dist(f, bg)
      if df < SOLID_MIN_DIST:
        surf.set_at((x, y), COLORKEY)
        continue
      a = min(1.0, max(0.0, _dist(c, bg) / float(df)))
      if a < ALPHA_CUT:
        surf.set_at((x, y), COLORKEY)
        continue
      nr = min(255, max(0, int(round((c[0] - (1 - a) * bg[0]) / a))))
      ng = min(255, max(0, int(round((c[1] - (1 - a) * bg[1]) / a))))
      nb = min(255, max(0, int(round((c[2] - (1 - a) * bg[2]) / a))))
      surf.set_at((x, y), (nr, ng, nb, 255))

  for y in range(h):
    for x in range(w):
      if mask[y][x]:
        continue
      c = surf.get_at((x, y))
      if c[3] < 128:
        continue
      if (c[0], c[1], c[2]) == (COLORKEY[0], COLORKEY[1], COLORKEY[2]):
        continue
      dr = c[0] - COLORKEY[0]
      dg = c[1] - COLORKEY[1]
      db = c[2] - COLORKEY[2]
      d = max(abs(dr), abs(dg), abs(db))
      if d > PROTECT_TOL:
        continue
      need = PROTECT_TOL + 8 - d
      nr = min(255, max(0, c[0] + (need if dr > 0 else -need)))
      ng = min(255, max(0, c[1] + (need if dg > 0 else -need)))
      nb = min(255, max(0, c[2] + (need if db > 0 else -need)))
      surf.set_at((x, y), (nr, ng, nb, 255))


def _snap_background(surf, bg, tol: int):
  """Простейший глобальный snap — только для fallback."""
  w, h = surf.get_size()
  for y in range(h):
    for x in range(w):
      try:
        c = surf.get_at((x, y))
      except Exception:
        continue
      if c[3] < 128 or _near(c, bg, tol):
        surf.set_at((x, y), COLORKEY)


def _smooth_scale(surf, size):
  import pygame
  try:
    return pygame.transform.smoothscale(surf, size)
  except Exception:
    from app.engine import engine
    return engine.transform_scale(surf, size)


def _to_alpha(surf):
  import pygame
  out = pygame.Surface(surf.get_size(), pygame.SRCALPHA, 32)
  out.fill((COLORKEY[0], COLORKEY[1], COLORKEY[2], 0))
  out.blit(surf, (0, 0))
  return out


def _hard_blit(dst, src, pos, cutoff: int = ALPHA_CUTOFF):
  sw, sh = src.get_size()
  dw, dh = dst.get_size()
  dx, dy = pos
  for y in range(sh):
    ty = dy + y
    if ty < 0 or ty >= dh:
      continue
    for x in range(sw):
      tx = dx + x
      if tx < 0 or tx >= dw:
        continue
      r, g, b, a = src.get_at((x, y))
      if a >= cutoff:
        dst.set_at((tx, ty), (r, g, b, 255))


def _build_mini(main):
  from app.engine import engine
  bb = main.get_bounding_rect()
  side = min(HEAD_CROP_SIDE, MAIN_W, MAIN_H)
  cx, top = (bb.centerx, bb.top) if bb.width > 0 and bb.height > 0 else (MAIN_W // 2, 0)
  mx = max(0, min(cx - side // 2, MAIN_W - side))
  my = max(0, min(top, MAIN_H - side))
  crop = engine.subsurface(main, (mx, my, side, side))
  scaled = _smooth_scale(_to_alpha(crop), (MINI_SIZE, MINI_SIZE))
  mini = engine.create_simple_surface((MINI_SIZE, MINI_SIZE))
  mini.fill(COLORKEY)
  _hard_blit(mini, scaled, (0, 0))
  return mini


def _copy_patch(engine, main, dest):
  dx, dy = int(dest[0]), int(dest[1])
  patch = engine.create_simple_surface((PATCH_W, PATCH_H))
  patch.fill(COLORKEY)
  x0, y0 = max(0, dx), max(0, dy)
  x1, y1 = min(MAIN_W, dx + PATCH_W), min(MAIN_H, dy + PATCH_H)
  if x1 > x0 and y1 > y0:
    piece = engine.subsurface(main, (x0, y0, x1 - x0, y1 - y0))
    patch.blit(piece, (x0 - dx, y0 - dy))
  return patch


def _assemble_atlas(engine, main, blinking_offset, smiling_offset, mini):
  atlas = engine.create_simple_surface((PORTRAIT_WIDTH, PORTRAIT_HEIGHT))
  atlas.fill(COLORKEY)
  atlas.blit(main, (0, 0))
  atlas.blit(mini, MINI_POS)
  atlas.blit(mini, CHIBI_POS)
  blink_patch = _copy_patch(engine, main, blinking_offset)
  for slot in BLINK_SLOTS:
    atlas.blit(blink_patch, slot)
  mouth_patch = _copy_patch(engine, main, smiling_offset)
  for slot in MOUTH_SLOTS:
    atlas.blit(mouth_patch, slot)
  return atlas


def _build_prebaked_atlas(src, blinking_offset, smiling_offset, nid=''):
  """Кадр уже запечён сервером: ни resize, ни keying — пиксель в пиксель."""
  from app.engine import engine
  main = engine.create_simple_surface((MAIN_W, MAIN_H))
  main.fill(COLORKEY)
  main.blit(src, (0, 0))
  engine.set_colorkey(main, COLORKEY)
  mini = _build_mini(main)
  print("[portraits] static '%s' pre-baked %dx%d frame -> atlas (as-is)" % (nid, MAIN_W, MAIN_H))
  return _assemble_atlas(engine, main, blinking_offset, smiling_offset, mini)


def _build_fallback_atlas(src, blinking_offset, smiling_offset, nid=''):
  """Аварийный путь: nearest + blit + глобальный snap. Портрет всегда виден."""
  from app.engine import engine
  sw, sh = src.get_width(), src.get_height()
  bg = None
  try:
    bg, _tol = _detect_bg(src)
  except Exception:
    pass

  factor = min(float(MAIN_W) / max(1, sw), float(MAIN_H) / max(1, sh), 1.0)
  tw = max(1, min(MAIN_W, int(sw * factor) or 1))
  th = max(1, min(MAIN_H, int(sh * factor) or 1))
  face = engine.transform_scale(src, (tw, th)) if (tw, th) != (sw, sh) else src

  main = engine.create_simple_surface((MAIN_W, MAIN_H))
  main.fill(COLORKEY)
  main.blit(face, ((MAIN_W - tw) // 2, MAIN_H - th))
  try:
    _snap_background(main, bg if bg is not None else COLORKEY, FALLBACK_TOL)
  except Exception:
    pass
  engine.set_colorkey(main, COLORKEY)

  side = min(HEAD_CROP_SIDE, MAIN_W, MAIN_H)
  crop = engine.subsurface(main, ((MAIN_W - side) // 2, 0, side, side))
  mini = engine.transform_scale(crop, (MINI_SIZE, MINI_SIZE))

  print("[portraits] static '%s' %dx%d -> FALLBACK atlas (nearest)" % (nid, sw, sh))
  return _assemble_atlas(engine, main, blinking_offset, smiling_offset, mini)


def _build_static_atlas(src, blinking_offset, smiling_offset, nid=''):
  from app.engine import engine
  sw, sh = src.get_width(), src.get_height()
  bg, tol = _detect_bg(src)

  stride = max(1, max(sw, sh) // 128)
  ix, iy, iw, ih = _ink_rect(src, bg, tol, stride)
  face_src = engine.subsurface(src, (ix, iy, iw, ih)) if (iw, ih) != (sw, sh) else src

  factor = min(float(MAIN_W) / iw, float(MAIN_H) / ih, 1.0)
  tw = min(MAIN_W, max(1, int(round(iw * factor))))
  th = min(MAIN_H, max(1, int(round(ih * factor))))
  face = _smooth_scale(face_src, (tw, th)) if (tw, th) != (iw, ih) else face_src

  main = engine.create_simple_surface((MAIN_W, MAIN_H))
  main.fill(COLORKEY)
  main.blit(face, ((MAIN_W - tw) // 2, MAIN_H - th))
  _key_background(main, bg if bg is not None else COLORKEY, tol)
  engine.set_colorkey(main, COLORKEY)

  mini = _build_mini(main)
  atlas = _assemble_atlas(engine, main, blinking_offset, smiling_offset, mini)

  print("[portraits] static '%s' %dx%d -> frame %dx%d (smooth fit, bg keyed%s, edge decontaminated)"
        % (nid, sw, sh, tw, th, "" if bg is None else " rgb%s" % (bg,)))
  return atlas


class PortraitPrefab(WithResources, Prefab):
  def __init__(self, nid, full_path=None, pix=None):
    self.nid = nid
    self.full_path = full_path
    self._source_size = None
    self._normalize_done = False
    self._image = None
    self.pixmap = pix

    self.blinking_offset = [0, 0]
    self.smiling_offset = [0, 0]
    self.info_offset = 0

  @property
  def image(self):
    return self._image

  @image.setter
  def image(self, surf):
    if surf is None:
      self._image = None
      self._normalize_done = False
      return
    try:
      size = (surf.get_width(), surf.get_height())
    except Exception:
      self._image = surf
      return

    # Атлас (или уже нормализованный статик) — сквозной путь, ноль работы.
    if size == (PORTRAIT_WIDTH, PORTRAIT_HEIGHT):
      self._image = surf
      return

    if self._normalize_done:
      self._image = surf
      return

    self._source_size = size
    self._normalize_done = True

    # 🆕 Готовый кадр 96x80 с сервера — берём как есть.
    if _is_prebaked(surf):
      try:
        self._image = _build_prebaked_atlas(surf, self.blinking_offset,
                                            self.smiling_offset, self.nid)
        return
      except Exception as e:
        print("[portraits] pre-baked assemble failed for '%s': %s" % (self.nid, e))

    try:
      self._image = _build_static_atlas(surf, self.blinking_offset,
                                        self.smiling_offset, self.nid)
    except Exception as e:
      print("[portraits] static normalize failed for '%s': %s" % (self.nid, e))
      try:
        self._image = _build_fallback_atlas(surf, self.blinking_offset,
                                            self.smiling_offset, self.nid)
      except Exception as e2:
        print("[portraits] static fallback failed for '%s': %s" % (self.nid, e2))
        self._image = surf

  @property
  def source_size(self) -> Optional[Tuple[int, int]]:
    if not self._source_size and self.full_path:
      self._source_size = _read_png_size(self.full_path)
    return self._source_size

  @property
  def is_static(self) -> bool:
    size = self.source_size
    return bool(size) and size != (PORTRAIT_WIDTH, PORTRAIT_HEIGHT)

  @override
  def set_full_path(self, full_path):
    self.full_path = full_path
    self._source_size = None
    self._normalize_done = False

  @override
  def used_resources(self) -> List[Optional[Path]]:
    return [Path(self.full_path)]

  def save(self):
    s_dict = {}
    s_dict['nid'] = self.nid
    s_dict['blinking_offset'] = self.blinking_offset
    s_dict['smiling_offset'] = self.smiling_offset
    s_dict['info_offset'] = self.info_offset
    return s_dict

  @classmethod
  def restore(cls, s_dict):
    self = cls(s_dict['nid'])
    self.blinking_offset = [int(_) for _ in s_dict['blinking_offset']]
    self.smiling_offset = [int(_) for _ in s_dict['smiling_offset']]
    self.info_offset = int(s_dict.get('info_offset', 0))
    return self


class PortraitCatalog(ManifestCatalog[PortraitPrefab]):
  manifest = 'portraits.json'
  title = 'portraits'
  datatype = PortraitPrefab