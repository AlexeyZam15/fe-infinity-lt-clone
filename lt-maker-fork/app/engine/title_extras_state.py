"""TitleExtrasState — the Extras submenu (Options / Credits / Sound Room / ...)."""

from app.constants import WINWIDTH
from app.data.database.database import DB

from app.engine import (config as cf, menus, save)
from app.engine.achievements import ACHIEVEMENTS
from app.engine.fluid_scroll import FluidScroll
from app.engine.game_state import game
from app.engine.sound import get_sound_thread
from app.engine.state import State
from app.events.event import Event
from app.events import triggers

from app.engine.title_load_state import TitleLoadState


class TitleExtrasState(TitleLoadState):
  name = 'title_extras'
  in_level = False
  show_map = False

  def start(self):
    self.fluid = FluidScroll(128)
    self.position_x = int(WINWIDTH * 1.5)
    self.state = 'transition_in'

    self.bg = game.memory['title_bg']
    self.particles = game.memory['title_particles']

    options = ['Options', 'Credits']
    if DB.constants.value('title_sound'):
      options.append('Sound Room')
    if ACHIEVEMENTS:
      options.insert(1, 'Achievements')
    if (cf.SETTINGS['debug'] or cf.SETTINGS['all_saves']) and save.get_all_saves():
      options.insert(0, 'All Saves')
    self.menu = menus.Main(options, 'title_menu_dark')

  def begin(self):
    super().begin()
    # If we came back from the credits event, fade in
    if game.state.prev_state == 'event':
      game.state.change('transition_in')
      return 'repeat'

  def take_input(self, event):
    # Only take input in normal state
    if self.state != 'normal':
      return

    first_push = self.fluid.update()
    directions = self.fluid.get_directions()

    self.menu.handle_mouse()
    if 'DOWN' in directions:
      if self.menu.move_down(first_push):
        get_sound_thread().play_sfx('Select 6')
    elif 'UP' in directions:
      if self.menu.move_up(first_push):
        get_sound_thread().play_sfx('Select 6')

    if event == 'BACK':
      get_sound_thread().play_sfx('Select 4')
      self.state = 'transition_out'

    elif event == 'SELECT':
      get_sound_thread().play_sfx('Select 1')
      selection = self.menu.get_current()
      if selection == 'Credits':
        game.sweep()  # Set up event manager
        event_prefab = DB.events.get_from_nid('Global Credits')
        if event_prefab:
          event = Event(event_prefab, triggers.GenericTrigger())
          game.events.append(event)
          game.memory['next_state'] = 'event'
          game.state.change('transition_to')
        else:
          get_sound_thread().play_sfx('Error')
      elif selection == 'Options':
        game.memory['next_state'] = 'settings_menu'
        game.state.change('transition_to')
      elif selection == 'All Saves':
        game.memory['next_state'] = 'title_all_saves'
        game.state.change('transition_to')
      elif selection == 'Sound Room':
        game.memory['next_state'] = 'extras_sound_room'
        game.memory['base_bg'] = self.bg
        game.state.change('transition_to')
      elif selection == 'Achievements':
        game.memory['next_state'] = 'base_achievement'
        game.memory['base_bg'] = self.bg
        game.state.change('transition_to')