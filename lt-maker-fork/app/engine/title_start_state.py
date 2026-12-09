"""TitleStartState — the very first screen ("press START" / logo)."""

from app.constants import TILEX, TILEY, WINHEIGHT, WINWIDTH
from app.data.database.database import DB
from app.data.resources.resources import RESOURCES

from app.engine import engine, gui, particles, save, text_funcs
from app.engine.background import PanoramaBackground
from app.engine.fonts import FONT
from app.engine.game_state import game
from app.engine.persistent_records import RECORDS
from app.engine.sound import get_sound_thread
from app.engine.sprites import SPRITES
from app.engine.state import State
from app.events import triggers
from app.utilities import utils


class TitleStartState(State):
  name = "title_start"
  in_level = False
  show_map = False

  def _make_press_start(self):
    """Localized 'press START' is drawn as real text at the font's own metrics.

    The stock asset is a sprite; when a translation exists we typeset it
    instead, sized from FONT['text'].size() so nothing is clipped.
    """
    label = text_funcs.translate('press START')
    sprite = SPRITES.get('press_start')
    anchor = (WINWIDTH // 2, 4 * WINHEIGHT // 5)

    if label and label != 'press START':
      font = FONT['text']
      text_w, text_h = font.size(label)
      surf = engine.create_surface((max(text_w, 1) + 8, max(text_h, 1)), True)
      font.blit(label, surf, (4, 0))
      return gui.Logo(surf, anchor, num_frames=1)
    if sprite:
      return gui.Logo(sprite, anchor)
    return None

  def start(self):
    logo = SPRITES.get('logo')
    imgs = RESOURCES.panoramas.get('title_background')
    self.bg = PanoramaBackground(imgs) if imgs else None
    game.memory['title_bg'] = self.bg
    self.press_start = self._make_press_start()

    if logo:
      num_frames = 1
      speed = 64
      height = utils.clamp(WINHEIGHT // 2 - 40, logo.get_height() // 2, WINHEIGHT // 2)
      self.logo = gui.Logo(logo, (WINWIDTH // 2, height), num_frames, speed)
    else:
      self.logo = None

    self.particles = None
    if DB.constants.value('title_particles'):
      bounds = (-WINHEIGHT, WINWIDTH, WINHEIGHT, WINHEIGHT + 16)
      self.particles = particles.MapParticleSystem('title', particles.Smoke, .075, bounds, (TILEX, TILEY))
      self.particles.prefill()
    game.memory['title_particles'] = self.particles
    game.memory['transition_speed'] = 0.5

    # Wait until saving thread has finished
    if save.SAVE_THREAD:
      save.SAVE_THREAD.join()

    game.state.refresh()

    # Title Screen Intro Cinematic
    if game.memory.get('title_intro_already_played'):
      game.state.change('transition_in')
    else:
      game.sweep()
      game.events.trigger(triggers.OnTitleScreen())
      # On startup occurs before on title_screen
      game.events.trigger(triggers.OnStartup())
      game.memory['title_intro_already_played'] = True

    get_sound_thread().clear()
    if RECORDS.get('_music_title_screen'):
      get_sound_thread().fade_in(RECORDS.get('_music_title_screen'), fade_in=50)
    elif DB.constants.value('music_main'):
      get_sound_thread().fade_in(DB.constants.value('music_main'), fade_in=50)

    return 'repeat'

  def begin(self):
    if game.state.from_transition():
      game.state.change('transition_in')
      return 'repeat'

  def take_input(self, event):
    if event:
      get_sound_thread().play_sfx('Start')
      game.memory['next_state'] = 'title_main'
      game.memory['transition_speed'] = 4
      game.state.change('transition_to')

  def draw(self, surf):
    if self.bg:
      self.bg.draw(surf)
    if self.particles:
      self.particles.update()
      self.particles.draw(surf)
    if self.logo:
      self.logo.update()
      self.logo.draw(surf)
    if self.press_start:
      self.press_start.update()
      self.press_start.draw(surf)
    FONT['text'].blit(text_funcs.translate('_attribution'), surf, (4, WINHEIGHT - 16))
    return surf