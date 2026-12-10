# C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\app\engine\dialog_overlays.py
# Part of the dialog.py split: non-speaking overlays (location card, credits).
from app.constants import WINHEIGHT, WINWIDTH
from app.engine import engine, image_mods, text_funcs
from app.engine.base_surf import create_base_surf
from app.engine.fonts import FONT
from app.engine.graphics.text.text_renderer import text_width
from app.utilities import utils


class LocationCard:
  exist_time = 2000
  transition_speed = 166  # 10 frames

  def __init__(self, text, background="menu_bg_brown"):
    self.plain_text = text
    self.font = FONT["text"]
    self.font_name = "text"
    self.text_lines = self.format_text(text)
    self.determine_size()
    self.position = (10, 1)
    if background:
      self.background = self.make_background(background)
    else:
      self.background = engine.create_surface((self.width, self.height),
                                              transparent=True)
    # For transition
    self.transition = "start"
    self.transition_progress = 0
    self.transition_update = engine.get_time()
    self.start_time = engine.get_time()

  def format_text(self, text):
    return [text]

  def determine_size(self):
    self.width = text_funcs.get_max_width(self.font_name, self.text_lines) + 16
    self.height = len(self.text_lines) * self.font.height + 8

  def make_background(self, background):
    surf = create_base_surf(self.width, self.height, background)
    return surf

  def update(self):
    current_time = engine.get_time()
    if self.transition:
      perc = (current_time - self.transition_update) / self.transition_speed
      self.transition_progress = utils.clamp(perc, 0, 1)
      if self.transition_progress == 1:
        if self.transition == "end":
          return False
        self.transition = False
    if not self.transition and current_time - self.start_time > self.exist_time:
      self.transition_update = current_time
      self.transition = "end"
      self.transition_progress = 0
    return True

  def draw(self, surf):
    bg = self.background.copy()
    # Draw text
    for idx, line in enumerate(self.text_lines):
      self.font.blit_center(line, bg,
                            (bg.get_width() // 2, idx * self.font.height + 4))
    if self.transition == "start":
      # when the location would enter, it's transparency changes from
      # 1.0 (100% transprenct) to .1 (Which is 90% opaque).
      transparency = 1.0 - (0.9 * self.transition_progress)
      bg = image_mods.make_translucent(bg, transparency)
    elif self.transition == "end":
      # when the location card would leave, it's transparency changes from
      # .1 (90% opaque) to 1.0 (100% transparent)
      transparency = 0.1 + (self.transition_progress * 0.9)
      bg = image_mods.make_translucent(bg, transparency)
    else:
      bg = image_mods.make_translucent(bg, 0.1)
    surf.blit(bg, self.position)
    return surf


class Credits:
  speed = 0.02

  def __init__(self, title, text, wait_flag=False, center_flag=True):
    self.title = title
    self.text = text
    self.title_font = FONT["credit_title"]
    self.title_font_name = "credit_title"
    self.font = FONT["credit"]
    self.font_name = "credit"
    self.center_flag = center_flag
    self.wait_flag = wait_flag
    self.waiting = False
    self.make_surf()
    self.position = [0, WINHEIGHT]
    self.pause_update = engine.get_time()
    self.has_paused = False
    self.start_update = engine.get_time()

  def make_surf(self):
    index = 0
    self.parsed_text = []
    for line in self.text:
      x_bound = WINWIDTH - 12 if self.center_flag else WINWIDTH - 88
      lines = text_funcs.line_wrap(self.font_name, line, x_bound)
      for li in lines:
        if self.center_flag:
          x_pos = WINWIDTH // 2 - text_width(self.font_name, li) // 2
        else:
          x_pos = 88
        y_pos = self.font.height * index + self.title_font.height
        index += 1
        self.parsed_text.append((li, index, (x_pos, y_pos)))
    self.num_lines = index
    size = (WINWIDTH, self.title_font.height + self.font.height * self.num_lines)
    self.surf = engine.create_surface(size, transparent=True)
    title_pos_x = 32
    self.title_font.blit(self.title, self.surf, (title_pos_x, 0))
    for text, index, pos in self.parsed_text:
      self.font.blit(text, self.surf, pos)

  def wait_time(self) -> int:
    time = int((self.num_lines + 2) * self.font.height * 50)
    if self.wait_flag:
      time += int(self.pause_time() * 2.1)
    return time

  def pause_time(self) -> int:
    return int((self.num_lines + 1) * 1000)

  def update(self):
    current_time = engine.get_time()
    if not self.waiting or current_time - self.pause_update > self.pause_time():
      self.waiting = False
      ms_passed = current_time - self.start_update
      if self.has_paused:
        ms_passed -= self.pause_time()
      self.position[1] = WINHEIGHT - (ms_passed * self.speed)
      # Should we pause?
      if (self.wait_flag and WINHEIGHT // 2 - self.surf.get_height() // 2
              >= self.position[1]):
        self.waiting = True
        self.wait_flag = False
        self.pause_update = current_time
        self.has_paused = True
    return True

  def draw(self, surf):
    surf.blit(self.surf, self.position)
    return surf