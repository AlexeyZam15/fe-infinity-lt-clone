import logging
import time, random
import traceback

from PyQt5.QtWidgets import QMessageBox, QWidget, QHBoxLayout, QSpinBox, \
  QVBoxLayout, QGridLayout, QPushButton, QSizePolicy, QFrame, QSplitter, QLabel
from PyQt5.QtCore import Qt, QSize
from PyQt5.QtGui import QPixmap, QPainter, QIcon, QPen

from app.extensions.spinbox_xy import SpinBoxXY
from app.extensions.custom_gui import PropertyBox
from app.editor import timer
from app.editor.icon_editor.icon_view import IconView
from app.editor.portrait_editor import portrait_model
import app.editor.utilities as editor_utilities


class PortraitProperties(QWidget):
  width, height = 128, 112

  halfblink = (96, 48, 32, 16)
  fullblink = (96, 64, 32, 16)

  openmouth = (0, 96, 32, 16)
  halfmouth = (32, 96, 32, 16)
  closemouth = (64, 96, 32, 16)

  opensmile = (0, 80, 32, 16)
  halfsmile = (32, 80, 32, 16)
  closesmile = (64, 80, 32, 16)

  def __init__(self, parent, current=None):
    QWidget.__init__(self, parent)
    self.window = parent
    self._data = self.window._data

    # Populate resources
    for resource in self._data:
      resource.pixmap = QPixmap(resource.full_path)

    self.current = current

    # 🆕 Статичный портрет (размер ≠ 128x112): без анимаций и offsets
    self._static = False
    self._static_cache = None

    self.smile_on = False
    self.talk_on = False
    # For talking
    self.talk_state = 0
    self.last_talk_update = 0
    self.next_talk_update = 0
    # For blinking
    self.blink_on = False
    self.blink_update = 0

    left_section = QGridLayout()

    self.portrait_view = IconView(self)
    self.portrait_view.setMinimumHeight(80 + 2)
    left_section.addWidget(self.portrait_view, 0, 0, 1, 3)

    self.smile_button = QPushButton(self)
    self.smile_button.setText("Smile")
    self.smile_button.setCheckable(True)
    self.smile_button.clicked.connect(self.smile_button_clicked)
    self.talk_button = QPushButton(self)
    self.talk_button.setText("Talk")
    self.talk_button.setCheckable(True)
    self.talk_button.clicked.connect(self.talk_button_clicked)
    self.blink_button = QPushButton(self)
    self.blink_button.setText("Blink")
    self.blink_button.setCheckable(True)
    self.blink_button.clicked.connect(self.blink_button_clicked)
    left_section.addWidget(self.smile_button)
    left_section.addWidget(self.talk_button)
    left_section.addWidget(self.blink_button)

    right_section = QVBoxLayout()

    # 🆕 Плашка режима статичного портрета (видна только для не-атласов)
    self.static_label = QLabel(self)
    self.static_label.setWordWrap(True)
    self.static_label.setStyleSheet(
      "color: #2b6cb0; background: rgba(43,108,176,0.12);"
      "border: 1px solid rgba(43,108,176,0.4); border-radius: 4px; padding: 6px;")
    self.static_label.hide()
    right_section.addWidget(self.static_label)

    self.blinking_offset = PropertyBox("Blinking Offset", SpinBoxXY, self)
    self.blinking_offset.edit.setSingleStep(8)
    self.blinking_offset.edit.coordsChanged.connect(self.blinking_changed)
    self.smiling_offset = PropertyBox("Smiling Offset", SpinBoxXY, self)
    self.smiling_offset.edit.setSingleStep(8)
    self.smiling_offset.edit.coordsChanged.connect(self.smiling_changed)
    self.info_offset = PropertyBox("Info Menu Offset", QSpinBox, self)
    self.info_offset.edit.setRange(0, 8)
    self.info_offset.edit.valueChanged.connect(self.info_offset_changed)
    right_section.addWidget(self.blinking_offset)
    right_section.addWidget(self.smiling_offset)
    right_section.addWidget(self.info_offset)
    self.auto_frame_button = QPushButton("Auto-guess Offsets")
    self.auto_frame_button.clicked.connect(self.auto_guess_offset)
    self.auto_colorkey_button = QPushButton("Automatically colorkey")
    self.auto_colorkey_button.clicked.connect(self.auto_colorkey)
    right_section.addWidget(self.auto_frame_button)
    right_section.addWidget(self.auto_colorkey_button)
    right_section.setAlignment(Qt.AlignLeft | Qt.AlignVCenter)

    left_frame = QFrame(self)
    left_frame.setLayout(left_section)
    right_frame = QFrame(self)
    right_frame.setLayout(right_section)

    top_splitter = QSplitter(self)
    top_splitter.setChildrenCollapsible(False)
    top_splitter.addWidget(left_frame)
    top_splitter.addWidget(right_frame)

    self.raw_view = PropertyBox("Raw Sprite", IconView, self)
    self.raw_view.edit.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Expanding)

    final_splitter = QSplitter(self)
    final_splitter.setOrientation(Qt.Vertical)
    final_splitter.setChildrenCollapsible(False)
    final_splitter.addWidget(top_splitter)
    final_splitter.addWidget(self.raw_view)

    final_section = QHBoxLayout()
    self.setLayout(final_section)
    final_section.addWidget(final_splitter)

    timer.get_timer().tick_elapsed.connect(self.tick)

  def set_current(self, current):
    self.current = current
    self.raw_view.edit.set_image(self.current.pixmap)
    self.raw_view.edit.show_image()

    # 🆕 Режим определяем ДО установки значений спинбоксов,
    # чтобы их сигналы не перезаписали offsets статичного портрета.
    self._static = portrait_model.is_static_pixmap(self.current.pixmap)
    self._static_cache = None
    if self._static:
      self.talk_on = False
      self.smile_on = False
      self.blink_on = False
      self.talk_state = 0
      self.talk_button.setChecked(False)
      self.smile_button.setChecked(False)
      self.blink_button.setChecked(False)
    self._apply_static_mode()

    bo = self.current.blinking_offset
    so = self.current.smiling_offset
    self.blinking_offset.edit.set_current(bo[0], bo[1])
    self.smiling_offset.edit.set_current(so[0], so[1])
    self.info_offset.edit.setValue(self.current.info_offset)

    self.draw_portrait()

  def _apply_static_mode(self):
    """Статик: анимаций и offsets нет — гасим соответствующие контролы."""
    anim_enabled = not self._static
    for w in (self.smile_button, self.talk_button, self.blink_button,
              self.blinking_offset, self.smiling_offset, self.auto_frame_button):
      w.setEnabled(anim_enabled)
    if self._static:
      pix = self.current.pixmap
      self.static_label.setText(
        "<b>Static portrait — %d×%d</b><br>"
        "Not a 128×112 atlas, so it is used as-is: one face, no blinking "
        "and no talking frames. Blink/smile offsets are ignored."
        % (pix.width(), pix.height()))
      self.static_label.show()
    else:
      self.static_label.hide()

  def tick(self):
    self.draw_portrait()

  def update_talk(self):
    current_time = time.time() * 1000
    # update mouth
    if self.talk_on and current_time - self.last_talk_update > self.next_talk_update:
      self.last_talk_update = current_time
      chance = random.randint(1, 10)
      if self.talk_state == 0:
        # 10% chance to skip to state 2
        if chance == 1:
          self.talk_state = 2
          self.next_talk_update = random.randint(70, 160)
        else:
          self.talk_state = 1
          self.next_talk_update = random.randint(30, 50)
      elif self.talk_state == 1:
        # 10% chance to go back to state 0
        if chance == 1:
          self.talk_state = 0
          self.next_talk_update = random.randint(50, 100)
        else:
          self.talk_state = 2
          self.next_talk_update = random.randint(70, 160)
      elif self.talk_state == 2:
        # 10% chance to skip back to state 0
        # 10% chance to go back to state 1
        chance = random.randint(1, 10)
        if chance == 1:
          self.talk_state = 0
          self.next_talk_update = random.randint(50, 100)
        elif chance == 2:
          self.talk_state = 1
          self.next_talk_update = random.randint(30, 50)
        else:
          self.talk_state = 3
          self.next_talk_update = random.randint(30, 50)
      elif self.talk_state == 3:
        self.talk_state = 0
        self.next_talk_update = random.randint(50, 100)
    if not self.talk_on:
      self.talk_state = 0

  def draw_portrait(self):
    self.update_talk()
    if not self.current:
      return

    # 🆕 Статичный портрет рисуем целиком, без глаз/рта поверх лица.
    if portrait_model.is_static_pixmap(self.current.pixmap):
      self.draw_static_portrait()
      return

    main_portrait = self.current.pixmap.copy(0, 0, 96, 80)
    main_portrait = main_portrait.toImage()
    # For smile image
    if self.smile_on:
      if self.talk_state == 0:
        mouth_image = self.current.pixmap.copy(*self.closesmile)
      elif self.talk_state == 1 or self.talk_state == 3:
        mouth_image = self.current.pixmap.copy(*self.halfsmile)
      elif self.talk_state == 2:
        mouth_image = self.current.pixmap.copy(*self.opensmile)
    else:
      if self.talk_state == 0:
        mouth_image = self.current.pixmap.copy(*self.closemouth)
      elif self.talk_state == 1 or self.talk_state == 3:
        mouth_image = self.current.pixmap.copy(*self.halfmouth)
      elif self.talk_state == 2:
        mouth_image = self.current.pixmap.copy(*self.openmouth)
    mouth_image = mouth_image.toImage()
    # For blink image
    if self.blink_on:
      time_passed = time.time() * 1000 - self.blink_update
      if time_passed < 60:
        blink_image = self.current.pixmap.copy(*self.halfblink)
      else:
        blink_image = self.current.pixmap.copy(*self.fullblink)
    else:
      blink_image = None
    # Draw image
    painter = QPainter()
    main_portrait = editor_utilities.convert_colorkey(main_portrait)
    painter.begin(main_portrait)
    if blink_image:
      blink_image = blink_image.toImage()
      blink_image = editor_utilities.convert_colorkey(blink_image)
      painter.drawImage(self.current.blinking_offset[0], self.current.blinking_offset[1], blink_image)
    mouth_image = editor_utilities.convert_colorkey(mouth_image)
    painter.drawImage(self.current.smiling_offset[0], self.current.smiling_offset[1], mouth_image)
    painter.setPen(QPen(Qt.black, 1, Qt.DashLine))
    painter.setOpacity(0.75)
    painter.drawRect(0, self.current.info_offset, 96, 72)
    painter.end()

    final_pix = QPixmap.fromImage(main_portrait)
    self.portrait_view.set_image(final_pix)

    self.portrait_view.show_image()

  def draw_static_portrait(self):
    """
    🆕 Превью статичного портрета — ровно то, что покажет игра:
    вся картинка, вписанная в 96x80 (только даунскейл, якорь низ-центр),
    без blink/talk патчей. Кэш по (cacheKey картинки, info_offset),
    чтобы тик таймера не пересчитывал масштаб каждый кадр.
    """
    pix = self.current.pixmap
    key = (pix.cacheKey(), self.current.info_offset)
    if self._static_cache and self._static_cache[0] == key:
      final_pix = self._static_cache[1]
    else:
      main = portrait_model.static_main_pixmap(pix)
      main_image = editor_utilities.convert_colorkey(main.toImage())
      painter = QPainter(main_image)
      painter.setPen(QPen(Qt.black, 1, Qt.DashLine))
      painter.setOpacity(0.75)
      painter.drawRect(0, self.current.info_offset, 96, 72)
      painter.end()
      final_pix = QPixmap.fromImage(main_image)
      self._static_cache = (key, final_pix)

    self.portrait_view.set_image(final_pix)
    self.portrait_view.show_image()

  def blinking_changed(self, x, y):
    if self._static:
      return
    self.current.blinking_offset = [x, y]

  def smiling_changed(self, x, y):
    if self._static:
      return
    self.current.smiling_offset = [x, y]

  def info_offset_changed(self, val):
    self.current.info_offset = val

  def auto_guess_offset(self):
    if portrait_model.is_static_pixmap(self.current.pixmap):
      QMessageBox.information(
        self, "Static portrait",
        "This is a static portrait (not a 128x112 atlas).\n"
        "It is used as-is, without blinking or talking frames — offsets are not used.")
      return
    portrait_model.auto_frame_portrait(self.current)
    self.set_current(self.current)

  def auto_colorkey(self):
    try:
      portrait_model.auto_colorkey(self.current)
    except Exception as e:
      logging.error("colorkeying failed")
      logging.exception(e)
      QMessageBox.warning(self, 'Colorkey Failed',
                          'Automatic Colorkeying failed with error: \n' + traceback.format_exc())
    self.set_current(self.current)

  def talk_button_clicked(self, checked):
    self.talk_on = checked

  def smile_button_clicked(self, checked):
    self.smile_on = checked

  def blink_button_clicked(self, checked):
    self.blink_update = time.time() * 1000
    self.blink_on = checked