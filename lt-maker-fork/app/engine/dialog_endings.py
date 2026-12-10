# C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\app\engine\dialog_endings.py
# Part of the dialog.py split: ending / paired-ending presentation.
from app.constants import WINHEIGHT, WINWIDTH
from app.engine import engine, text_funcs
from app.engine.fonts import FONT
from app.engine.game_state import game
from app.engine.graphics.text.text_renderer import render_text, text_width
from app.engine.sprites import SPRITES
from app.engine.dialog_box import Dialog, DialogState
from app.utilities.enums import HAlignment


class Ending:
  """
  Contains a dialog
  """
  solo_flag = True
  wait_time = 5000
  background = SPRITES.get("endings_display")

  def __init__(self, portrait, title, text, unit):
    self.portrait = portrait
    self.title = title
    self.plain_text = text
    self.speaker = None  # Unused attribute to match Dialog
    self.unit = unit
    self.font = FONT["text"]
    self.font_name = "text"
    self.build_dialog()
    self.make_background()
    self.x_position = WINWIDTH
    self.wait_update = 0

  def build_dialog(self):
    self.dialog = Dialog(self.plain_text, num_lines=5, draw_cursor=False)
    self.dialog.position = (8, 40)
    self.dialog.text_width = WINWIDTH - 32
    self.dialog.width = self.dialog.text_width + 16
    self.dialog.font = FONT["text"]
    self.dialog.font_type = "text"
    self.dialog.font_color = "white"
    self.dialog.reformat()

  def make_background(self):
    size = WINWIDTH, WINHEIGHT
    self.bg = engine.create_surface(size, transparent=True)
    self.bg.blit(self.background, (0, 0))
    self.bg.blit(self.portrait, (136, 57))
    title_pos_x = 68 - text_width(self.font_name, self.title) // 2
    self.font.blit(self.title, self.bg, (title_pos_x, 24))
    # Stats
    if self.unit:
      kills = game.records.get_kills(self.unit.nid)
      damage = game.records.get_damage(self.unit.nid)
      healing = game.records.get_heal(self.unit.nid)
      FONT["text-yellow"].blit(text_funcs.translate("K"), self.bg, (136, 8))
      FONT["text-yellow"].blit(text_funcs.translate("D"), self.bg, (168, 8))
      FONT["text-yellow"].blit(text_funcs.translate("H"), self.bg, (200, 8))
      FONT["text-blue"].blit(str(kills), self.bg, (144, 8))
      dam = str(damage)
      if damage >= 1000:
        dam = dam[:-3] + "." + dam[-3] + "k"
      heal = str(healing)
      if healing >= 1000:
        heal = heal[:-3] + "." + heal[-3] + "k"
      FONT["text-blue"].blit(dam, self.bg, (176, 8))
      FONT["text-blue"].blit(heal, self.bg, (208, 8))
    return self.bg

  def is_complete(self) -> bool:
    """
    Should stop being drawn
    """
    return False

  def is_done(self) -> bool:
    return self.dialog.is_done()

  def is_done_or_wait(self) -> bool:
    return self.dialog.is_done_or_wait()

  def is_paused(self) -> bool:
    return self.dialog.is_paused()

  def hurry_up(self):
    self.dialog.hurry_up()

  def update(self):
    current_time = engine.get_time()
    # Move in
    if self.x_position > 0:
      self.x_position -= 8
      self.x_position = max(0, self.x_position)
    else:
      self.dialog.update()
    # Only wait for so long
    if self.wait_update:
      if current_time - self.wait_update > self.wait_time:
        self.dialog.state = DialogState.DONE
    elif self.is_done_or_wait():
      self.wait_update = current_time
    return False

  def draw(self, surf):
    bg = self.bg.copy()
    self.dialog.draw(bg)
    surf.blit(bg, (self.x_position, 0))
    return surf


class PairedEnding(Ending):
  """
  Contains a dialog
  """
  background = SPRITES.get("paired_endings_display")

  def __init__(self, left_portrait, right_portrait, left_title, right_title, text,
               left_unit, right_unit):
    self.left_portrait = left_portrait
    self.right_portrait = right_portrait
    self.left_title = left_title
    self.right_title = right_title
    self.plain_text = text
    self.speaker = None  # Unused attribute to match Dialog
    self.left_unit = left_unit  # Used in stats
    self.right_unit = right_unit  # Used in stats
    self.font_name = "text"
    self.build_dialog()
    self.make_background()
    self.x_position = WINWIDTH
    self.wait_update = 0

  def make_background(self):
    size = WINWIDTH, WINHEIGHT
    self.bg = engine.create_surface(size, transparent=True)
    self.bg.blit(self.background, (0, 0))
    self.bg.blit(self.left_portrait, (8, 49))
    self.bg.blit(self.right_portrait, (136, 49))
    render_text(self.bg, [self.font_name], [self.left_title], [None], (68, 24),
                align=HAlignment.CENTER)
    render_text(self.bg, [self.font_name], [self.right_title], [None],
                (WINWIDTH - 68, WINHEIGHT - 24),
                align=HAlignment.CENTER)
    # Stats
    if self.left_unit:
      kills = game.records.get_kills(self.left_unit.nid)
      damage = game.records.get_damage(self.left_unit.nid)
      healing = game.records.get_heal(self.left_unit.nid)
      FONT["text-yellow"].blit(text_funcs.translate("K"), self.bg, (136, 8))
      FONT["text-yellow"].blit(text_funcs.translate("D"), self.bg, (168, 8))
      FONT["text-yellow"].blit(text_funcs.translate("H"), self.bg, (200, 8))
      FONT["text-blue"].blit(str(kills), self.bg, (144, 8))
      dam = str(damage)
      if damage >= 1000:
        dam = dam[:-3] + "." + dam[-3] + "k"
      heal = str(healing)
      if healing >= 1000:
        heal = heal[:-3] + "." + heal[-3] + "k"
      FONT["text-blue"].blit(dam, self.bg, (176, 8))
      FONT["text-blue"].blit(heal, self.bg, (208, 8))
    if self.right_unit:
      kills = game.records.get_kills(self.right_unit.nid)
      damage = game.records.get_damage(self.right_unit.nid)
      healing = game.records.get_heal(self.right_unit.nid)
      FONT["text-yellow"].blit(text_funcs.translate("K"), self.bg,
                               (8, WINHEIGHT - 23))
      FONT["text-yellow"].blit(text_funcs.translate("D"), self.bg,
                               (40, WINHEIGHT - 23))
      FONT["text-yellow"].blit(text_funcs.translate("H"), self.bg,
                               (72, WINHEIGHT - 23))
      FONT["text-blue"].blit(str(kills), self.bg, (16, WINHEIGHT - 23))
      dam = str(damage)
      if damage >= 1000:
        dam = dam[:-3] + "." + dam[-3] + "k"
      heal = str(healing)
      if healing >= 1000:
        heal = heal[:-3] + "." + heal[-3] + "k"
      FONT["text-blue"].blit(dam, self.bg, (48, WINHEIGHT - 23))
      FONT["text-blue"].blit(heal, self.bg, (80, WINHEIGHT - 23))
    return self.bg