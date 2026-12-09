"""Title load states — slot selection for Load / Restart / All Saves."""

import logging

from app.constants import WINHEIGHT, WINWIDTH

from app.engine import (save)
from app.engine.fluid_scroll import FluidScroll
from app.engine.game_state import game
from app.engine.menus import ChapterSelect
from app.engine.sound import get_sound_thread
from app.engine.state import State


class TitleLoadState(State):
  name = 'title_load'
  in_level = False
  show_map = False

  menu = None
  bg = None

  def get_slots(self):
    return save.SAVE_SLOTS

  def start(self):
    self.fluid = FluidScroll(128)
    self.state = 'transition_in'
    self.position_x = int(WINWIDTH * 1.5)

    self.bg = game.memory['title_bg']
    self.particles = game.memory['title_particles']

    save.check_save_slots()
    self.save_slots = self.get_slots()
    options, colors = save.get_save_title(self.save_slots)
    self.menu = ChapterSelect(options, colors)
    most_recent = self.save_slots.index(max(self.save_slots, key=lambda x: x.realtime))
    self.menu.move_to(most_recent)

  def begin(self):
    self.fluid.reset_on_change_state()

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
      selection = self.menu.current_index
      save_slot = self.save_slots[selection]
      if save_slot.kind:
        get_sound_thread().play_sfx('Save')
        logging.info("Loading save of kind %s...", save_slot.kind)
        game.state.clear()
        game.state.process_temp_state()
        game.build_new()
        save.load_game(game, save_slot)
        if save_slot.kind == 'start':  # Restart
          # Restart level
          next_level_nid = game.game_vars['_next_level_nid']
          game.load_states(['start_level_asset_loading'])
          game.start_level(next_level_nid)
        elif save_slot.kind == 'overworld':  # load overworld
          game.load_states(['overworld'])
        game.memory['transition_from'] = 'Load Game'
        game.memory['title_menu'] = self.menu
        game.state.change('title_wait')
        game.state.process_temp_state()
        save.remove_suspend()
      else:
        get_sound_thread().play_sfx('Error')

  def back(self):
    game.state.back()

  def update(self):
    if self.menu:
      self.menu.update()

    if self.state == 'transition_in':
      self.position_x -= 20
      if self.position_x <= WINWIDTH // 2:
        self.position_x = WINWIDTH // 2
        self.state = 'normal'

    elif self.state == 'transition_out':
      self.position_x += 20
      if self.position_x >= int(WINWIDTH * 1.5):
        self.position_x = int(WINWIDTH * 1.5)
        self.back()
        self.state = 'transition_in'
        return 'repeat'

  def draw(self, surf):
    if self.bg:
      self.bg.draw(surf)
    if self.particles:
      self.particles.update()
      self.particles.draw(surf)
    if self.menu:
      self.menu.draw(surf, center=(self.position_x, WINHEIGHT // 2))
    return surf


class TitleRestartState(TitleLoadState):
  name = 'title_restart'

  def get_slots(self):
    return save.RESTART_SLOTS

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
      selection = self.menu.current_index
      save_slot = save.RESTART_SLOTS[selection]
      save_slot_main = save.SAVE_SLOTS[selection]
      if save_slot.kind:
        get_sound_thread().play_sfx('Save')
        logging.info("Loading game...")
        game.build_new()
        # Restart level
        if save_slot_main.kind == 'overworld':
          save.load_game(game, save_slot_main)
          game.load_states(['overworld'])
        else:
          save.load_game(game, save_slot)
          next_level_nid = game.game_vars['_next_level_nid']
          game.start_level(next_level_nid)
        game.memory['transition_from'] = 'Restart Level'
        game.memory['title_menu'] = self.menu
        game.state.change('title_wait')
        game.state.process_temp_state()
        save.remove_suspend()
      else:
        get_sound_thread().play_sfx('Error')


class TitleAllSavesState(TitleLoadState):
  name = 'title_all_saves'
  in_level = False
  show_map = False

  def start(self):
    self.fluid = FluidScroll(128)
    self.state = 'transition_in'
    self.position_x = int(WINWIDTH * 1.5)

    self.bg = game.memory['title_bg']
    self.particles = game.memory['title_particles']

    self.save_slots = save.get_all_saves()
    options, colors = save.get_save_title(self.save_slots)
    self.menu = ChapterSelect(options, colors)