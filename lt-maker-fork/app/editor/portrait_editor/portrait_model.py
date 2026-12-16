# C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\app\editor\portrait_editor\portrait_model.py
import os
import shutil
from collections import deque

from PyQt5.QtWidgets import QFileDialog, QMessageBox
from PyQt5.QtCore import Qt
from PyQt5.QtGui import QPixmap, QIcon, QImage, QColor, QPainter, qAlpha, qRgb, qRgba

from app.constants import PORTRAIT_WIDTH, PORTRAIT_HEIGHT, COLORKEY

from app.data.resources.portraits import PortraitPrefab
from app.data.resources.resources import RESOURCES

from app.utilities.data import Data
from app.data.database.database import DB

from app.extensions.custom_gui import DeletionTab, DeletionDialog
from app.editor.base_database_gui import ResourceCollectionModel
from app.editor.settings import MainSettingsController
from app.utilities import str_utils
import app.editor.utilities as editor_utilities

# ============================================================================
# STATIC PORTRAITS (превью редактора = то, что рисует игра)
#
# 🆕 PRE-BAKED: сервер кладёт в библиотеку готовый кадр 96x80 (фон = точный
# COLORKEY, кайма деконтаминирована). Такой кадр показываем КАК ЕСТЬ — без
# повторного ink-crop/keying, иначе превью расходилось бы с игрой.
#
# 🆕 LEGACY-статики: тот же алгоритм, что в движке — flood от краёв с
# градиентным ростом (доедает виньетку, стоп на контуре) + РАЗБОР каймы:
# a = d(px,bg)/d(F,body), цвет = (C-(1-a)bg)/a. Шалфейный контур вычитается,
# тело не выедается (прежние BG_TOL 30 / HALO 62 x2 удалены).
#
# Чиби — alpha + жёсткий порог (как в движке), фон ровно COLORKEY.
# ============================================================================

MAIN_W, MAIN_H = 96, 80
CHIBI_SIZE = 32
HEAD_CROP_SIDE = 48
BG_TOL_MIN = 8
BG_TOL_MAX = 28
GROW_GLOBAL = 80
GROW_STEP = 8
BAND = 2
REF_R = 5
SOLID_MIN_DIST = 24
ALPHA_CUT = 0.5
PROTECT_TOL = 18
ALPHA_CUTOFF = 128
PANIC_MASKED = 0.97


def is_static_pixmap(pixmap: QPixmap) -> bool:
  """Не атлас 128x112 → статичный портрет."""
  if not pixmap or pixmap.isNull():
    return False
  return pixmap.width() != PORTRAIT_WIDTH or pixmap.height() != PORTRAIT_HEIGHT


def _near(c, bg, tol: int) -> bool:
  return abs(c[0] - bg[0]) <= tol and abs(c[1] - bg[1]) <= tol and abs(c[2] - bg[2]) <= tol


def _dist(c, bg) -> int:
  return max(abs(c[0] - bg[0]), abs(c[1] - bg[1]), abs(c[2] - bg[2]))


def _rgb(img: QImage, x: int, y: int):
  c = img.pixel(x, y)
  return ((c >> 16) & 255, (c >> 8) & 255, c & 255, (c >> 24) & 255)


def _detect_bg(img: QImage):
  w, h = img.width(), img.height()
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
  for x, y in pts:
    r, g, b, a = _rgb(img, x, y)
    if a < 128:
      transparent += 1
      continue
    samples.append((r, g, b))
    key = (r >> 3, g >> 3, b >> 3)
    acc = buckets.get(key)
    if acc is None:
      buckets[key] = [1, r, g, b]
    else:
      acc[0] += 1
      acc[1] += r
      acc[2] += g
      acc[3] += b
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


def _is_prebaked_image(img: QImage) -> bool:
  if img.width() != MAIN_W or img.height() != MAIN_H:
    return False
  for x, y in ((0, 0), (MAIN_W - 1, 0), (0, MAIN_H - 1), (MAIN_W - 1, MAIN_H - 1)):
    r, g, b, a = _rgb(img, x, y)
    if a >= 128 and (r, g, b) != (COLORKEY[0], COLORKEY[1], COLORKEY[2]):
      return False
  return True


def _ink_rect(img: QImage, bg, tol, stride: int):
  w, h = img.width(), img.height()
  min_x, min_y, max_x, max_y = w, h, -1, -1
  for y in range(0, h, stride):
    for x in range(0, w, stride):
      r, g, b, a = _rgb(img, x, y)
      if a < 128:
        continue
      if bg is not None and _near((r, g, b), bg, tol):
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
    return 0, 0, w, h
  pad = stride
  x0 = max(0, min_x - pad)
  y0 = max(0, min_y - pad)
  x1 = min(w, max_x + 1 + pad)
  y1 = min(h, max_y + 1 + pad)
  return x0, y0, x1 - x0, y1 - y0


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


def _key_background(img: QImage, bg, tol):
  """🆕 Фон → точный COLORKEY + деконтаминация каймы (как в движке)."""
  w, h = img.width(), img.height()
  key_rgb = qRgb(COLORKEY[0], COLORKEY[1], COLORKEY[2])
  px = [[_rgb(img, x, y) for x in range(w)] for y in range(h)]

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
        img.setPixel(x, y, key_rgb)

  for y in range(h):
    for x in range(w):
      if mask[y][x] or dist[y][x] == 0 or dist[y][x] > BAND:
        continue
      c = px[y][x]
      if c[3] < 128:
        img.setPixel(x, y, key_rgb)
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
        img.setPixel(x, y, key_rgb)
        continue
      f = px[ref[1]][ref[0]]
      df = _dist(f, bg)
      if df < SOLID_MIN_DIST:
        img.setPixel(x, y, key_rgb)
        continue
      a = min(1.0, max(0.0, _dist(c, bg) / float(df)))
      if a < ALPHA_CUT:
        img.setPixel(x, y, key_rgb)
        continue
      nr = min(255, max(0, int(round((c[0] - (1 - a) * bg[0]) / a))))
      ng = min(255, max(0, int(round((c[1] - (1 - a) * bg[1]) / a))))
      nb = min(255, max(0, int(round((c[2] - (1 - a) * bg[2]) / a))))
      img.setPixel(x, y, qRgb(nr, ng, nb))

  for y in range(h):
    for x in range(w):
      if mask[y][x]:
        continue
      c = _rgb(img, x, y)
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
      img.setPixel(x, y, qRgb(nr, ng, nb))
  return img


def _key_to_alpha(img: QImage) -> QImage:
  """Точный COLORKEY → прозрачность (RGB прозрачных = COLORKEY, без чёрного)."""
  src = img.convertToFormat(QImage.Format_ARGB32)
  w, h = src.width(), src.height()
  out = QImage(w, h, QImage.Format_ARGB32)
  out.fill(qRgba(COLORKEY[0], COLORKEY[1], COLORKEY[2], 0))
  key = qRgb(COLORKEY[0], COLORKEY[1], COLORKEY[2])
  for y in range(h):
    for x in range(w):
      c = src.pixel(x, y)
      if (c & 0xFFFFFF) != (key & 0xFFFFFF):
        out.setPixel(x, y, 0xFF000000 | (c & 0xFFFFFF))
  return out


def _scale_chibi_hard(crop: QPixmap) -> QImage:
  """Чиби 32x32: alpha-масштабирование + ЖЁСТКИЙ ПОРОГ на канву COLORKEY."""
  rgba = _key_to_alpha(crop.toImage())
  scaled = rgba.scaled(CHIBI_SIZE, CHIBI_SIZE, Qt.IgnoreAspectRatio, Qt.SmoothTransformation)
  canvas = QImage(CHIBI_SIZE, CHIBI_SIZE, QImage.Format_ARGB32)
  canvas.fill(qRgb(COLORKEY[0], COLORKEY[1], COLORKEY[2]))
  for y in range(CHIBI_SIZE):
    for x in range(CHIBI_SIZE):
      c = scaled.pixel(x, y)
      if ((c >> 24) & 255) >= ALPHA_CUTOFF:
        canvas.setPixel(x, y, 0xFF000000 | (c & 0xFFFFFF))
  return canvas


def static_main_pixmap(pixmap: QPixmap) -> QPixmap:
  """Главный кадр 96x80 — ровно как в игре (pre-baked отдаётся как есть)."""
  sw, sh = pixmap.width(), pixmap.height()
  canvas = QPixmap(MAIN_W, MAIN_H)
  canvas.fill(QColor(*COLORKEY))
  if sw <= 0 or sh <= 0:
    return canvas

  src = pixmap.toImage().convertToFormat(QImage.Format_ARGB32)

  # 🆕 Уже запечённый сервером кадр — не трогаем ни пикселя.
  if _is_prebaked_image(src):
    return QPixmap.fromImage(src)

  bg, tol = _detect_bg(src)
  stride = max(1, max(sw, sh) // 128)
  ix, iy, iw, ih = _ink_rect(src, bg, tol, stride)
  if (iw, ih) != (sw, sh):
    src = src.copy(ix, iy, iw, ih)

  factor = min(MAIN_W / iw, MAIN_H / ih, 1.0)
  tw = min(MAIN_W, max(1, int(round(iw * factor))))
  th = min(MAIN_H, max(1, int(round(ih * factor))))
  if (tw, th) != (iw, ih):
    src = src.scaled(tw, th, Qt.IgnoreAspectRatio, Qt.SmoothTransformation)

  face = QPixmap.fromImage(src)
  painter = QPainter(canvas)
  painter.drawPixmap((MAIN_W - tw) // 2, MAIN_H - th, face)
  painter.end()

  out = canvas.toImage().convertToFormat(QImage.Format_ARGB32)
  _key_background(out, bg if bg is not None else COLORKEY, tol)
  return QPixmap.fromImage(out)


def _head_crop_rect(main: QPixmap):
  """Квадрат вокруг головы по bounding box непустых пикселей."""
  img = main.toImage()
  w, h = img.width(), img.height()
  key = qRgb(COLORKEY[0], COLORKEY[1], COLORKEY[2])
  min_x, min_y, max_x, max_y = w, h, -1, -1
  for y in range(h):
    for x in range(w):
      if img.pixel(x, y) != key:
        if x < min_x:
          min_x = x
        if x > max_x:
          max_x = x
        if y < min_y:
          min_y = y
        if y > max_y:
          max_y = y

  side = min(HEAD_CROP_SIDE, w, h)
  if max_x >= min_x and max_y >= min_y:
    cx = (min_x + max_x + 1) // 2
    top = min_y
  else:
    cx, top = w // 2, 0
  x = max(0, min(cx - side // 2, w - side))
  y = max(0, min(top, h - side))
  return x, y, side


def get_chibi_pixmap(portrait: PortraitPrefab) -> QPixmap:
  """
  Иконка 32x32 для списка портретов и юнитов.
  Атлас — классический чиби (w-32, 16); статик — кроп головы через
  alpha + жёсткий порог. Кэшируется по cacheKey() исходного QPixmap.
  """
  if not portrait.pixmap:
    portrait.pixmap = QPixmap(portrait.full_path)
  pix = portrait.pixmap
  if not pix or pix.isNull():
    return QPixmap()

  key = pix.cacheKey()
  cached = getattr(portrait, '_chibi_cache', None)
  if cached and cached[0] == key:
    return cached[1]

  if is_static_pixmap(pix):
    main = static_main_pixmap(pix)
    x, y, side = _head_crop_rect(main)
    chibi = QPixmap.fromImage(_scale_chibi_hard(main.copy(x, y, side, side)))
  else:
    chibi = pix.copy(pix.width() - 32, 16, 32, 32)

  chibi = QPixmap.fromImage(editor_utilities.convert_colorkey(chibi.toImage()))
  portrait._chibi_cache = (key, chibi)
  return chibi


def _flatten_alpha_to_colorkey(im: QImage) -> QImage:
  """PNG с прозрачностью → opaque на COLORKEY (как композитинг в движке)."""
  out = QImage(im.size(), QImage.Format_RGB32)
  out.fill(editor_utilities.qCOLORKEY)
  painter = QPainter(out)
  painter.drawImage(0, 0, im)
  painter.end()
  return out


def auto_frame_portrait(portrait: PortraitPrefab):
  width, height = 32, 16

  def test_similarity(im1: QImage, im2: QImage) -> int:
    diff = 0
    for x in range(width):
      for y in range(height):
        color1 = im1.pixel(x, y)
        color2 = im2.pixel(x, y)
        diff += color1 ^ color2
    return diff

  if not portrait.pixmap:
    portrait.pixmap = QPixmap(portrait.full_path)
  pixmap = portrait.pixmap

  # Статичный портрет: атласных патчей нет, offsets не используются.
  if is_static_pixmap(pixmap):
    portrait.blinking_offset = [0, 0]
    portrait.smiling_offset = [0, 0]
    return

  blink_frame1 = QImage(pixmap.copy(pixmap.width() - 32, 48, 32, 16))
  mouth_frame1 = QImage(pixmap.copy(pixmap.width() - 32, pixmap.height() - 32, 32, 16))
  main_frame = QImage(pixmap.copy(0, 0, 96, 80))
  best_blink_similarity = width * height * 128 ** 3
  best_mouth_similarity = width * height * 128 ** 3
  best_blink_pos = [0, 0]
  best_mouth_pos = [0, 0]
  for x in range(0, main_frame.width() - width, 8):
    for y in range(0, main_frame.height() - height, 8):
      sub_frame = main_frame.copy(x, y, 32, 16)
      blink_similarity = test_similarity(blink_frame1, sub_frame)
      mouth_similarity = test_similarity(mouth_frame1, sub_frame)
      if blink_similarity < best_blink_similarity:
        best_blink_similarity = blink_similarity
        best_blink_pos = [x, y]
      if mouth_similarity < best_mouth_similarity:
        best_mouth_similarity = mouth_similarity
        best_mouth_pos = [x, y]
  portrait.blinking_offset = best_blink_pos
  portrait.smiling_offset = best_mouth_pos


def auto_colorkey(portrait: PortraitPrefab):
  if not portrait.pixmap:
    portrait.pixmap = QPixmap(portrait.full_path)
  im = portrait.pixmap.toImage()
  if im.isNull():
    return

  if im.hasAlphaChannel() and qAlpha(im.pixel(0, 0)) < 255:
    im = _flatten_alpha_to_colorkey(im)
  elif im.pixel(0, 0) != editor_utilities.qCOLORKEY:
    im = editor_utilities.color_convert(im, {im.pixel(0, 0): editor_utilities.qCOLORKEY})
  else:
    return

  # since we're messing with data, let's try to be atomic
  try:
    shutil.copyfile(portrait.full_path, portrait.full_path + '.bak')
  except:
    raise IOError("failed to create backup, aborting auto-colorkey")
  os.remove(portrait.full_path)
  try:
    im.save(portrait.full_path)
    portrait.pixmap = QPixmap(portrait.full_path)
    portrait.image = None  # reset this so the engine will know to reload
  except:
    shutil.move(portrait.full_path + '.bak', portrait.full_path)
    raise IOError("some file operation failed, aborting auto-colorkey")
  os.remove(portrait.full_path + '.bak')


class PortraitModel(ResourceCollectionModel):
  def data(self, index, role):
    if not index.isValid():
      return None
    if role == Qt.DisplayRole:
      portrait = self._data[index.row()]
      text = portrait.nid
      return text
    elif role == Qt.DecorationRole:
      portrait = self._data[index.row()]
      return QIcon(get_chibi_pixmap(portrait))
    elif role == Qt.EditRole:
      portrait = self._data[index.row()]
      text = portrait.nid
      return text
    return None

  def create_new(self):
    settings = MainSettingsController()
    starting_path = settings.get_last_open_path()
    fns, ok = QFileDialog.getOpenFileNames(self.window, "Select Portraits", starting_path,
                                           "PNG Files (*.png);;All Files(*)")
    new_portrait = None
    static_added = []
    if ok:
      for fn in fns:
        if not fn.endswith('.png'):
          QMessageBox.critical(self.window, "File Type Error!", "Portrait must be PNG format!")
          continue
        nid = os.path.split(fn)[-1][:-4]
        pix = QPixmap(fn)
        if pix.isNull():
          QMessageBox.critical(self.window, "Error", "Cannot read image: %s" % nid)
          continue
        nid = str_utils.get_next_name(nid, [d.nid for d in RESOURCES.portraits])
        new_portrait = PortraitPrefab(nid, fn, pix)

        if is_static_pixmap(pix):
          # СТАТИЧНЫЙ ПОРТРЕТ: файл НЕ перезаписываем, offsets не нужны.
          new_portrait.blinking_offset = [0, 0]
          new_portrait.smiling_offset = [0, 0]
          static_added.append("%s  (%dx%d)" % (nid, pix.width(), pix.height()))
        else:
          try:
            auto_colorkey(new_portrait)
          except Exception as e:
            QMessageBox.warning(self.window, "Colorkey Failed",
                                "Automatic colorkeying failed for %s:\n%s" % (nid, e))
          auto_frame_portrait(new_portrait)

        RESOURCES.portraits.append(new_portrait)

      if fns:
        parent_dir = os.path.split(fns[-1])[0]
        settings.set_last_open_path(parent_dir)

      if static_added:
        QMessageBox.information(
          self.window, "Static portraits",
          "These images are not 128x112 atlases, so they were added as STATIC portraits:\n\n" +
          "\n".join(static_added) +
          "\n\nThey are used as-is: a single face, no blinking and no talking frames.\n"
          "Blink/smile offsets are not used. The preview fits the art into the 96x80 game frame,\n"
          "keys the background to #80A080 and removes the background-colored fringe from the\n"
          "edges — exactly like the game does.")
    return new_portrait

  def delete(self, idx):
    res = self._data[idx]
    nid = res.nid
    affected_units = [unit for unit in DB.units if unit.portrait_nid == nid]
    if affected_units:
      from app.editor.unit_editor.unit_model import UnitModel
      model = UnitModel
      msg = "Deleting Portrait <b>%s</b> would affect these units." % nid
      deletion_tab = DeletionTab(affected_units, model, msg, "Units")
      ok = DeletionDialog.inform([deletion_tab], self.window)
      if ok:
        for unit in affected_units:
          unit.portrait_nid = None
      else:
        return
    super().delete(idx)

  def on_nid_changed(self, old_nid, new_nid):
    for unit in DB.units:
      if unit.portrait_nid == old_nid:
        unit.portrait_nid = new_nid