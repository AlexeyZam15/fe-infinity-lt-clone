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
# STATIC PORTRAITS
#
# Правило (совпадает с сервером и движком): картинка размером НЕ 128x112 —
# статичный портрет. Используется целиком, без моргания и анимации рта.
#
# Превью строится ровно так же, как нормализация в движке и на сервере:
#   • обрезка пустых полей по ink-bbox;
#   • даунскейл SmoothTransformation (усреднение площадей);
#   • фон заливается ТОЧНЫМ COLORKEY flood-fill'ом ОТ КРАЕВ + кайма;
#   • якорь низ-центр, апскейла нет.
#
# 🆕 ЧИБИ — ЧЕРЕЗ ALPHA + ЖЁСТКИЙ ПОРОГ (как в движке):
#   SmoothTransformation интерполирует цвета и даёт дрейф ±1, поэтому фон,
#   уже покрашенный в точный COLORKEY, после повторного масштабирования
#   переставал совпадать с ключом → в иконке списка оставался шалфейный
#   прямоугольник. Теперь кроп переводится в alpha (COLORKEY → прозрачность),
#   масштабируется по alpha и накладывается порогом alpha >= 128 на канву
#   цвета COLORKEY: пиксель либо арт, либо ровно ключ. Ореола не бывает.
# ============================================================================

MAIN_W, MAIN_H = 96, 80
CHIBI_SIZE = 32
HEAD_CROP_SIDE = 48
BG_TOL = 30
HALO_TOL = 62
HALO_PASSES = 2
ALPHA_CUTOFF = 128


def is_static_pixmap(pixmap: QPixmap) -> bool:
  """Не атлас 128x112 → статичный портрет."""
  if not pixmap or pixmap.isNull():
    return False
  return pixmap.width() != PORTRAIT_WIDTH or pixmap.height() != PORTRAIT_HEIGHT


def _near(c, bg, tol: int) -> bool:
  return abs(c[0] - bg[0]) <= tol and abs(c[1] - bg[1]) <= tol and abs(c[2] - bg[2]) <= tol


def _rgb(img: QImage, x: int, y: int):
  c = img.pixel(x, y)
  return ((c >> 16) & 255, (c >> 8) & 255, c & 255, (c >> 24) & 255)


def _detect_background(img: QImage):
  w, h = img.width(), img.height()
  pts = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1),
         (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]
  buckets = {}
  transparent = 0
  for x, y in pts:
    r, g, b, a = _rgb(img, x, y)
    if a < 128:
      transparent += 1
      continue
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
    return None
  best = max(buckets.values(), key=lambda a: a[0])
  return (best[1] // best[0], best[2] // best[0], best[3] // best[0])


def _ink_rect(img: QImage, bg, stride: int):
  w, h = img.width(), img.height()
  min_x, min_y, max_x, max_y = w, h, -1, -1
  for y in range(0, h, stride):
    for x in range(0, w, stride):
      r, g, b, a = _rgb(img, x, y)
      if a < 128:
        continue
      if bg is not None and _near((r, g, b), bg, BG_TOL):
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


def _key_background(img: QImage, bg):
  """Фон → точный COLORKEY, flood-fill от краёв + кайма."""
  w, h = img.width(), img.height()
  key_rgb = qRgb(COLORKEY[0], COLORKEY[1], COLORKEY[2])
  keyed = [[False] * w for _ in range(h)]
  q = deque()

  def push(x, y):
    if keyed[y][x]:
      return
    r, g, b, a = _rgb(img, x, y)
    if a >= 128 and not _near((r, g, b), bg, BG_TOL):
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
        r, g, b, a = _rgb(img, x, y)
        if a < 128 or _near((r, g, b), bg, HALO_TOL):
          extra.append((x, y))
    if not extra:
      break
    for x, y in extra:
      keyed[y][x] = True

  for y in range(h):
    row = keyed[y]
    for x in range(w):
      if row[x]:
        img.setPixel(x, y, key_rgb)
  return img


def _key_to_alpha(img: QImage) -> QImage:
  """
  🆕 Точный COLORKEY → прозрачность. RGB прозрачных пикселей = COLORKEY,
  чтобы интерполяция не тянула цвет края в чёрный.
  """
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
  """
  🆕 Чиби 32x32: alpha-масштабирование + ЖЁСТКИЙ ПОРОГ на канву COLORKEY.
  Полутонов не возникает → фон ровно ключ, ореола нет.
  """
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
  """Главный кадр 96x80 из статичной картинки — как его собирают движок и сервер."""
  sw, sh = pixmap.width(), pixmap.height()
  canvas = QPixmap(MAIN_W, MAIN_H)
  canvas.fill(QColor(*COLORKEY))
  if sw <= 0 or sh <= 0:
    return canvas

  src = pixmap.toImage().convertToFormat(QImage.Format_ARGB32)
  bg = _detect_background(src)
  stride = max(1, max(sw, sh) // 128)
  ix, iy, iw, ih = _ink_rect(src, bg, stride)
  if (iw, ih) != (sw, sh):
    src = src.copy(ix, iy, iw, ih)

  factor = min(MAIN_W / iw, MAIN_H / ih, 1.0)
  tw = min(MAIN_W, max(1, int(round(iw * factor))))
  th = min(MAIN_H, max(1, int(round(ih * factor))))
  if (tw, th) != (iw, ih):
    # SmoothTransformation = усреднение площадей, без рванины nearest
    src = src.scaled(tw, th, Qt.IgnoreAspectRatio, Qt.SmoothTransformation)

  face = QPixmap.fromImage(src)
  painter = QPainter(canvas)
  painter.drawPixmap((MAIN_W - tw) // 2, MAIN_H - th, face)
  painter.end()

  out = canvas.toImage().convertToFormat(QImage.Format_ARGB32)
  _key_background(out, bg if bg is not None else COLORKEY)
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
  alpha + жёсткий порог (как в движке), фон ровно COLORKEY.
  Кэшируется на префабе по cacheKey() исходного QPixmap.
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
        color1 = im1.pixel(x, y)  # Returns QRgb
        color2 = im2.pixel(x, y)
        diff += color1 ^ color2
    return diff

  if not portrait.pixmap:
    portrait.pixmap = QPixmap(portrait.full_path)
  pixmap = portrait.pixmap

  # 🆕 Статичный портрет: атласных патчей нет, offsets не используются.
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

  # 🆕 Прозрачный фон (обычный случай для статичных PNG) — сплющиваем на COLORKEY.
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
      # 🆕 единый чиби: атлас — как раньше, статик — кроп головы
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
          # 🆕 СТАТИЧНЫЙ ПОРТРЕТ: используется как есть.
          # Файл НЕ перезаписываем (auto-colorkey — только по кнопке),
          # offsets не нужны: моргания и разговора нет.
          new_portrait.blinking_offset = [0, 0]
          new_portrait.smiling_offset = [0, 0]
          static_added.append("%s  (%dx%d)" % (nid, pix.width(), pix.height()))
        else:
          # Атлас 128x112 — прежнее поведение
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
          "Blink/smile offsets are not used. The preview fits the art into the 96x80 game frame\n"
          "and keys the background to #80A080, exactly like the game does.")
    return new_portrait

  def delete(self, idx):
    # Check to see what is using me?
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
    # What uses portraits
    # Units (Later Dialogues)
    for unit in DB.units:
      if unit.portrait_nid == old_nid:
        unit.portrait_nid = new_nid