# C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\app\data\resources\portraits.py
from collections import deque
from pathlib import Path
from typing import List, Optional, Set, Tuple
from typing_extensions import override

from app.constants import COLORKEY, PORTRAIT_WIDTH, PORTRAIT_HEIGHT
from app.data.resources.base_catalog import ManifestCatalog
from app.data.resources.resource_prefab import WithResources
from app.utilities.data import Prefab

# ============================================================================
# STATIC PORTRAITS
#
# Картинка размером НЕ 128x112 — статичный портрет: используется целиком, без
# моргания и анимации рта. Нормализация живёт в сеттере image, поэтому все
# потребители (event_portrait, icons, info_menu_portrait, simple_menu_wrapper,
# string_options, dialog_log) работают без правок.
#
# БЕЗОПАСНОСТЬ (главное в этой версии):
#   • атлас 128x112 проходит НАСКВОЗЬ — ни одной операции над ним;
#   • любая ошибка нормализации НЕ оставляет портрет пустым: срабатывает
#     предельно простой fallback (nearest scale + обычные blit + глобальный
#     snap фона), который не использует smoothscale/SRCALPHA/get_at-обходы;
#   • попытка делается один раз: при неудаче флаг не даёт повторять работу
#     на каждом кадре и на каждом .convert().
#
# Качество основного пути:
#   • даунскейл smoothscale (усреднение площадей), не nearest;
#   • пустые поля обрезаются по ink-bbox;
#   • фон → ТОЧНЫЙ COLORKEY flood-fill'ом ОТ КРАЕВ (внутренняя зелёная кожа
#     не задевается) + 1 проход по кайме;
#   • мини/чиби — через alpha и ЖЁСТКИЙ ПОРОГ, чтобы повторное масштабирование
#     не давало дрейф ±1 и не ломало colorkey.
#
# 🆕 COLOR-KEY SAFETY (фикс «дыр в теле»): допуски flood/каймы снижены
# (BG_TOL 30→14, HALO_TOL 62→26, HALO_PASSES 2→1), а после заливки не-ключевые
# пиксели, лежащие близко к COLORKEY (в т.ч. артефакты усреднения smoothscale,
# случайно попавшие в точный KEY), сдвигаются ОТ него — прозрачных дыр в
# персонаже не остаётся.
#
# Файл на диске и формат portraits.json не меняются.
# ============================================================================

MAIN_W, MAIN_H = 96, 80
MINI_SIZE = 32
PATCH_W, PATCH_H = 32, 16
CHIBI_POS = (96, 16)  # engine: EventPortrait.chibi_coords / icons.get_chibi
MINI_POS = (96, 0)
BLINK_SLOTS = ((96, 48), (96, 64))
MOUTH_SLOTS = ((0, 80), (32, 80), (64, 80), (0, 96), (32, 96), (64, 96), (96, 80))

BG_TOL = 14
HALO_TOL = 26
HALO_PASSES = 1
PROTECT_TOL = 18
HEAD_CROP_SIDE = 48
ALPHA_CUTOFF = 128
FALLBACK_TOL = 26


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


def _detect_background(surf):
  w, h = surf.get_size()
  pts = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1),
         (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]
  buckets = {}
  transparent = 0
  for p in pts:
    try:
      c = surf.get_at(p)
    except Exception:
      continue
    if c[3] < 128:
      transparent += 1
      continue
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
    return None
  best = max(buckets.values(), key=lambda a: a[0])
  return (best[1] // best[0], best[2] // best[0], best[3] // best[0])


def _ink_rect(surf, bg, stride: int):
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
      if bg is not None and _near(c, bg, BG_TOL):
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


def _key_background(surf, bg):
  w, h = surf.get_size()
  keyed = [[False] * w for _ in range(h)]
  q = deque()

  def push(x, y):
    if keyed[y][x]:
      return
    try:
      c = surf.get_at((x, y))
    except Exception:
      return
    if c[3] >= 128 and not _near(c, bg, BG_TOL):
      return
    keyed[y][x] = True
    q.append((x, y))

  for x in range(w):
    push(x, 0)
    push(x, h - 1)
  for y in range(h):
    push(0, y)
    push(w - 1, y)

  while q:
    x, y = q.popleft()
    if x > 0:
      push(x - 1, y)
    if x < w - 1:
      push(x + 1, y)
    if y > 0:
      push(x, y - 1)
    if y < h - 1:
      push(x, y + 1)

  for _ in range(HALO_PASSES):
    extra = []
    for y in range(h):
      for x in range(w):
        if keyed[y][x]:
          continue
        touching = ((x > 0 and keyed[y][x - 1]) or (x < w - 1 and keyed[y][x + 1]) or
                    (y > 0 and keyed[y - 1][x]) or (y < h - 1 and keyed[y + 1][x]))
        if not touching:
          continue
        try:
          c = surf.get_at((x, y))
        except Exception:
          continue
        if c[3] < 128 or _near(c, bg, HALO_TOL):
          extra.append((x, y))
    if not extra:
      break
    for x, y in extra:
      keyed[y][x] = True

  for y in range(h):
    row = keyed[y]
    for x in range(w):
      if row[x]:
        surf.set_at((x, y), COLORKEY)

  # 🆕 Защита персонажа: не-ключевые пиксели около COLORKEY (включая точные
  # попадания от усреднения smoothscale) сдвигаются ОТ него, чтобы colorkey не
  # сделал в персонаже прозрачную дыру.
  for y in range(h):
    row = keyed[y]
    for x in range(w):
      if row[x]:
        continue
      try:
        c = surf.get_at((x, y))
      except Exception:
        continue
      if c[3] < 128:
        continue
      dr = c[0] - COLORKEY[0]
      dg = c[1] - COLORKEY[1]
      db = c[2] - COLORKEY[2]
      dist = max(abs(dr), abs(dg), abs(db))
      if dist > PROTECT_TOL:
        continue
      need = PROTECT_TOL + 8 - dist
      nr = min(255, max(0, c[0] + (need if dr > 0 else -need)))
      ng = min(255, max(0, c[1] + (need if dg > 0 else -need)))
      nb = min(255, max(0, c[2] + (need if db > 0 else -need)))
      surf.set_at((x, y), (nr, ng, nb, 255))


def _snap_background(surf, bg, tol: int):
  """Простейший глобальный snap — используется только в fallback."""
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


def _build_fallback_atlas(src, blinking_offset, smiling_offset, nid=''):
  """
  Аварийный путь: только nearest scale, обычные blit и глобальный snap фона.
  Никаких smoothscale / SRCALPHA / flood-fill — работает всегда, лишь бы
  портрет был виден, а не пустой квадрат.
  """
  from app.engine import engine
  sw, sh = src.get_width(), src.get_height()
  bg = None
  try:
    bg = _detect_background(src)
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
  bg = _detect_background(src)

  stride = max(1, max(sw, sh) // 128)
  ix, iy, iw, ih = _ink_rect(src, bg, stride)
  face_src = engine.subsurface(src, (ix, iy, iw, ih)) if (iw, ih) != (sw, sh) else src

  factor = min(float(MAIN_W) / iw, float(MAIN_H) / ih, 1.0)
  tw = min(MAIN_W, max(1, int(round(iw * factor))))
  th = min(MAIN_H, max(1, int(round(ih * factor))))
  face = _smooth_scale(face_src, (tw, th)) if (tw, th) != (iw, ih) else face_src

  main = engine.create_simple_surface((MAIN_W, MAIN_H))
  main.fill(COLORKEY)
  main.blit(face, ((MAIN_W - tw) // 2, MAIN_H - th))
  _key_background(main, bg if bg is not None else COLORKEY)
  engine.set_colorkey(main, COLORKEY)

  mini = _build_mini(main)
  atlas = _assemble_atlas(engine, main, blinking_offset, smiling_offset, mini)

  print("[portraits] static '%s' %dx%d -> frame %dx%d (smooth fit, bg keyed%s, mini alpha-cut)"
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