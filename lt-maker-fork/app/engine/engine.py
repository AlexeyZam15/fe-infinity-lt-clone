import sys
from typing import Tuple, TypeAlias
from enum import Enum

import pygame
import pygame.image
import pygame.time

from app.constants import WINWIDTH, WINHEIGHT, FPS
from app.engine import config as cf
from app.utilities import utils

import logging

constants = {'current_time': 0,
             'last_time': 0,
             'delta_t': 0,
             'standalone': True,
             'running': True}

fast_quit = False


# === engine functions ===
def init():
  pygame.mixer.pre_init(44100, -16, 2, 128 * 2 ** cf.SETTINGS['sound_buffer_size'])
  pygame.init()
  pygame.font.init()
  logging.info("Engine Init Completed")


def simple_init():
  pygame.init()


def set_icon(icon):
  pygame.display.set_icon(icon)


def set_title(text):
  pygame.display.set_caption(text)


def _desktop_size():
  """Native desktop resolution, or None if SDL cannot report it."""
  try:
    sizes = pygame.display.get_desktop_sizes()
    if sizes:
      return (int(sizes[0][0]), int(sizes[0][1]))
  except (AttributeError, pygame.error):
    pass
  try:
    info = pygame.display.Info()
    if info.current_w > 0 and info.current_h > 0:
      return (int(info.current_w), int(info.current_h))
  except pygame.error:
    pass
  return None


def build_display(size):
  """Create the OS window / fullscreen display.

  The engine renders a 240x160 (3:2) frame. A 16:9 monitor has no 3:2 video
  mode, so SDL2 falls back to "fullscreen desktop" and stretches the frame.
  Instead we open fullscreen at the NATIVE desktop resolution and letterbox
  the frame ourselves in push_display(): integer scale, centered, black bars.
  Windowed mode is untouched (window == screen_size * 240x160).
  """
  global _filled_key
  _filled_key = None

  if cf.SETTINGS['fullscreen']:
    target = _desktop_size() or tuple(size)
    try:
      surf = pygame.display.set_mode(target, pygame.FULLSCREEN)
      _compute_geometry(surf.get_size(), (WINWIDTH, WINHEIGHT))
      return surf
    except pygame.error as e:
      logging.exception(e)
      logging.error(
        "Fullscreen failed at %sx%s — falling back to a window.", target[0], target[1])

  try:
    surf = pygame.display.set_mode(size)
  except pygame.error as e:
    logging.exception(e)
    logging.error(
      "Your screen is probably too small to activate fullscreen with this resolution. Close the engine and editor. Go to your saves/config.ini file and change the screensize variable to 1. Then try again.")
    surf = pygame.display.set_mode((WINWIDTH, WINHEIGHT))
  _compute_geometry(surf.get_size(), (WINWIDTH, WINHEIGHT))
  return surf


def get_screen_size():
  return pygame.display.get_surface().get_size()


# === letterbox geometry ===
# (display_w, display_h, frame_w, frame_h, target_w, target_h, offset_x, offset_y)
_display_geom = None
_scale_buffer: pygame.Surface = None
_filled_key = None


def _compute_geometry(display_size, frame_size):
  """Integer-scale the frame into the display, centered (black bars)."""
  global _display_geom, _scale_buffer
  dw, dh = int(display_size[0]), int(display_size[1])
  sw, sh = int(frame_size[0]), int(frame_size[1])
  if dw <= 0 or dh <= 0 or sw <= 0 or sh <= 0:
    return None
  if dw >= sw and dh >= sh:
    k = max(1, min(dw // sw, dh // sh))
    tw, th = sw * k, sh * k
  else:
    # Display smaller than one frame (tiny window): fractional downscale.
    f = min(dw / sw, dh / sh)
    tw, th = max(1, int(sw * f)), max(1, int(sh * f))
  ox, oy = (dw - tw) // 2, (dh - th) // 2
  geom = (dw, dh, sw, sh, tw, th, ox, oy)
  if geom != _display_geom:
    _display_geom = geom
    _scale_buffer = None
  return geom


def get_display_scale() -> float:
  """Uniform real-pixels-per-frame-pixel factor (same for both axes)."""
  geom = _display_geom
  if geom is None:
    if DISPLAYSURF is None:
      return float(max(1, min(int(cf.SETTINGS['screen_size']), 5)))
    geom = _compute_geometry(DISPLAYSURF.get_size(), (WINWIDTH, WINHEIGHT))
    if geom is None:
      return 1.0
  return geom[4] / geom[2] if geom[2] else 1.0


def get_display_offset() -> Tuple[int, int]:
  geom = _display_geom
  if geom is None:
    return (0, 0)
  return (geom[6], geom[7])


def window_to_game(pos):
  """Real window pixel -> engine (240x160) pixel, or None if in the bars."""
  geom = _display_geom
  if geom is None:
    if DISPLAYSURF is None:
      return None
    geom = _compute_geometry(DISPLAYSURF.get_size(), (WINWIDTH, WINHEIGHT))
    if geom is None:
      return None
  dw, dh, sw, sh, tw, th, ox, oy = geom
  sx = tw / sw if sw else 1.0
  sy = th / sh if sh else 1.0
  gx = (pos[0] - ox) / sx
  gy = (pos[1] - oy) / sy
  if gx < 0 or gy < 0 or gx >= sw or gy >= sh:
    return None
  return (int(gx), int(gy))


def push_display(surf, size, new_surf):
  """Blit the frame into the display, preserving aspect ratio (letterbox).

  `size` is kept for API compatibility; the real target rect is derived from
  the two surfaces so it can never disagree with the actual display.
  """
  global _scale_buffer, _filled_key
  geom = _compute_geometry(new_surf.get_size(), surf.get_size())
  if not geom:
    return
  dw, dh, sw, sh, tw, th, ox, oy = geom

  # Bars are never drawn into, so one fill per (surface, geometry) is enough.
  key = (id(new_surf), geom)
  if key != _filled_key:
    new_surf.fill((0, 0, 0))
    _filled_key = key

  if (tw, th) == (sw, sh):
    new_surf.blit(surf, (ox, oy))
    return

  if _scale_buffer is None or _scale_buffer.get_size() != (tw, th):
    buf = pygame.Surface((tw, th))
    try:
      buf = buf.convert()
    except pygame.error:
      pass
    _scale_buffer = buf
  pygame.transform.scale(surf, (tw, th), _scale_buffer)
  new_surf.blit(_scale_buffer, (ox, oy))


def update_display():
  pygame.display.update()


def remove_display():
  pygame.display.quit()


def terminate(crash=False):
  on_end(crash)
  if pygame.mixer.get_init():
    pygame.mixer.music.stop()
    pygame.mixer.quit()
  pygame.quit()
  if constants['standalone']:
    sys.exit()


def on_end(crash=False):
  cf.save_settings()


# === timing functions ===
def update_time():
  # All measured in milliseconds
  constants['last_time'] = constants['current_time']
  constants['current_time'] = pygame.time.get_ticks()
  constants['delta_t'] = constants['current_time'] - constants['last_time']


def get_time() -> int:
  return constants['current_time']


def get_last_time():
  return constants['last_time']


def get_true_time():
  return pygame.time.get_ticks()


def get_delta():
  return constants['delta_t']


# === drawing functions ===
BLEND_RGB_ADD = pygame.BLEND_RGB_ADD
BLEND_RGB_SUB = pygame.BLEND_RGB_SUB
BLEND_RGB_MULT = pygame.BLEND_RGB_MULT
BLEND_RGBA_ADD = pygame.BLEND_RGBA_ADD
BLEND_RGBA_SUB = pygame.BLEND_RGBA_SUB
BLEND_RGBA_MULT = pygame.BLEND_RGBA_MULT


class BlendMode(Enum):
  NONE = 0
  BLEND_RGB_ADD = 1
  BLEND_RGB_SUB = 2
  BLEND_RGB_MULT = 3

  @staticmethod
  def convert(blendmode):
    if blendmode == BlendMode.BLEND_RGB_ADD:
      return pygame.BLEND_RGB_ADD
    elif blendmode == BlendMode.BLEND_RGB_SUB:
      return pygame.BLEND_RGB_SUB
    elif blendmode == BlendMode.BLEND_RGB_MULT:
      return pygame.BLEND_RGB_MULT
    return 0


Surface: TypeAlias = pygame.Surface


def blit(dest, source, pos=(0, 0), mask=None, blend=0):
  dest.blit(source, pos, mask, blend)


def blit_center(dest, source, pos=(WINWIDTH // 2, WINHEIGHT // 2), mask=None, blend=0):
  x = pos[0] - source.get_width() // 2
  y = pos[1] - source.get_height() // 2
  dest.blit(source, (x, y), mask, blend)


def create_surface(size, transparent=False) -> pygame.Surface:
  if transparent:
    surf = pygame.Surface(size, pygame.SRCALPHA, 32)
    surf = surf.convert_alpha()
  else:
    surf = pygame.Surface(size)
    surf = surf.convert()
  return surf


def create_simple_surface(size) -> pygame.Surface:
  return pygame.Surface(size)


def copy_surface(surf):
  return surf.copy()


def save_surface(surf, fn):
  pygame.image.save(surf, fn)


_empty_surf: Surface = None


def empty_surf() -> Surface:
  global _empty_surf
  if not _empty_surf:
    _empty_surf = create_surface((0, 0), True)
  return _empty_surf


def bound_subsurface(surf_size: Tuple[int, int], rect: Tuple[int, int, int, int]) -> Tuple[int, int, int, int]:
  surf_width, surf_height = surf_size
  lx, ly, width, height = rect
  rx = lx + width
  ry = ly + height
  # sanity clamp
  lx = utils.clamp(lx, 0, surf_width)
  ly = utils.clamp(ly, 0, surf_height)
  rx = utils.clamp(rx, 0, surf_width)
  ry = utils.clamp(ry, 0, surf_height)
  if rx < lx:
    rx, lx = lx, rx
  if ry < ly:
    ry, ly = ly, ry
  return lx, ly, rx - lx, ry - ly


def subsurface(surf: Surface, rect: Tuple[int, int, int, int]) -> Surface:
  rect = bound_subsurface(surf.get_size(), rect)
  _, _, twidth, theight = rect
  if twidth == 0 or theight == 0:
    return empty_surf()
  return surf.subsurface(rect)


def image_load(fn, convert=False, convert_alpha=False):
  image = pygame.image.load(fn)
  if convert:
    image = image.convert()
  elif convert_alpha:
    image = image.convert_alpha()
  return image


def surf_to_raw(surf: pygame.Surface, format: str) -> str:
  """Converts a given surface into a raw byte representation.

  Args:
      surf (pygame.Surface): surf to convert
      format (str): any valid format string (https://www.pygame.org/docs/ref/image.html#pygame.image.tostring)

  Returns:
      str: raw byte buffer version of surf
  """
  return pygame.image.tostring(surf, format)


def raw_to_surf(raw_bytes: str, size: Tuple[int, int], format: str) -> pygame.Surface:
  """converts a raw image string into a surface.

  Args:
      raw_bytes (str): raw data
      size (Tuple[int, int]): size of surface to be created
      format (str): the format string that was used to encode the surface
          (https://www.pygame.org/docs/ref/image.html#pygame.image.fromstring)

  Returns:
      pygame.Surface: the surface consisting of the raw image
  """
  return pygame.image.fromstring(raw_bytes, size, format)


def fill(surf, color, mask=None, blend=0):
  surf.fill(color, mask, blend)


def set_alpha(surf, alpha, rleaccel=False):
  if rleaccel:
    surf.set_alpha(alpha, pygame.RLEACCEL)
  else:
    surf.set_alpha(alpha)


def set_colorkey(surf, color, rleaccel=True):
  if rleaccel:
    surf.set_colorkey(color, pygame.RLEACCEL)
  else:
    surf.set_colorkey(color)


def make_pixel_array(surf):
  return pygame.PixelArray(surf)


def draw_line(surf, color, start, end, width=1):
  return pygame.draw.line(surf, color, start, end, width)


# === transform functions ===
def flip_horiz(surf):
  return pygame.transform.flip(surf, 1, 0)


def flip_vert(surf):
  return pygame.transform.flip(surf, 0, 1)


def transform_scale(surf, scale):
  return pygame.transform.scale(surf, scale)


def transform_rotate(surf, degrees):
  return pygame.transform.rotate(surf, degrees)


# === event functions ===
def get_key_name(key_code):
  return pygame.key.name(key_code)


key_map = {"enter": pygame.K_RETURN,
           "tab": pygame.K_TAB,
           "backspace": pygame.K_BACKSPACE,
           "escape": pygame.K_ESCAPE,
           "pageup": pygame.K_PAGEUP,
           "f12": pygame.K_F12,
           "`": pygame.K_BACKQUOTE,
           "1": pygame.K_1,
           "2": pygame.K_2,
           "3": pygame.K_3,
           "4": pygame.K_4,
           "5": pygame.K_5,
           }

events = []


def get_events():
  global events
  events.clear()
  if fast_quit:
    terminate()
    return pygame.QUIT
  for event in pygame.event.get():
    if event.type == pygame.QUIT:
      terminate()
      return pygame.QUIT
    # ESC never quits the game (not even in debug mode).
    # driver.run() translates ESC into "open options menu" / BACK,
    # so the keypress is forwarded to the state machine as usual.
    events.append(event)
  return events


# === controls functions ===
QUIT = pygame.QUIT
KEYUP = pygame.KEYUP
KEYDOWN = pygame.KEYDOWN
MOUSEBUTTONDOWN = pygame.MOUSEBUTTONDOWN
MOUSEBUTTONUP = pygame.MOUSEBUTTONUP
MOUSEMOTION = pygame.MOUSEMOTION
# 🆕 SDL2 delivers the wheel as its own event with a signed .y / .x,
# NOT as MOUSEBUTTONDOWN with button 4/5.
MOUSEWHEEL = pygame.MOUSEWHEEL


def get_pressed():
  return pygame.key.get_pressed()


def joystick_avail() -> bool:
  return pygame.joystick.get_init() and pygame.joystick.get_count()


def get_joystick():
  return pygame.joystick.Joystick(0)


def get_mouse_pos():
  return pygame.mouse.get_pos()


def get_mouse_focus():
  return pygame.mouse.get_focused()


# === loop functions ===
DISPLAYSURF: Surface = None


def get_screensize(init=False):
  global DISPLAYSURF
  if not DISPLAYSURF or init:
    return (WINWIDTH * min(cf.SETTINGS['screen_size'], 5), WINHEIGHT * min(cf.SETTINGS['screen_size'], 5))
  return (DISPLAYSURF.get_width(), DISPLAYSURF.get_height())


class Clock():
  def __init__(self) -> None:
    self.clock = pygame.time.Clock()

  def tick(self) -> int:
    return self.clock.tick(FPS)


# === System Messages
SYSTEM_FONT_SIZE = 14


def get_system_font():
  return pygame.font.Font(None, SYSTEM_FONT_SIZE)


def write_system_msg(surf, msg: str):
  """Writes a message to the screen.
  Use asterisks like **this** in order
  to emphasize a word.
  """
  fill(surf, (0, 0, 0))
  width = surf.get_width()
  font = get_system_font()
  x = 0
  y = 0
  lines = msg.splitlines()
  emphasis = False
  for line in lines:
    for word in line.split(' '):
      tmp = word
      if word.startswith('**'):
        emphasis = True
        tmp = word.strip('*')
      tmp += ' '
      wwidth = font.size(tmp)[0]
      if x + wwidth > width:
        x = 0
        y += SYSTEM_FONT_SIZE
      color = (0, 255, 0) if emphasis else (255, 255, 255)  # green for emphasis
      wsurf = font.render(tmp, True, color)
      surf.blit(wsurf, (x, y))
      x += wwidth
      if word.endswith('**'):
        emphasis = False
    y += SYSTEM_FONT_SIZE
    x = 0
  return surf