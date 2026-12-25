"""TitleMainState — the main title menu (New Game / Load / Restart / Continue / Extras / Quit)."""

import os
import logging

from app import autoupdate

from app.constants import WINHEIGHT, WINWIDTH
from app.data.database.database import DB
from app.data.database.difficulty_modes import GrowthOption, PermadeathOption

from app.engine import (banner, engine, image_mods, menus, save)
from app.engine.fluid_scroll import FluidScroll
from app.engine.game_state import game
from app.engine.objects.difficulty_mode import DifficultyModeObject
from app.engine.sound import get_sound_thread
from app.engine.sprites import SPRITES
from app.engine.state import State

from app.engine.persistent_records import RECORDS


class TitleMainState(State):
  name = 'title_main'
  in_level = False
  show_map = False

  menu = None
  bg = None

  def start(self):
    save.check_save_slots()
    options = ['New Game', 'Extras']
    if any(ss.kind for ss in save.SAVE_SLOTS):
      options.insert(0, 'Restart Level')
      options.insert(0, 'Load Game')
    if os.path.exists(save.SUSPEND_LOC):
      options.insert(0, 'Continue')
    options.append('Quit Game')
    # Only check for updates in frozen version
    # if hasattr(sys, 'frozen') and autoupdate.check_for_update():
    #    options.append('Update')

    self.fluid = FluidScroll(128)
    self.bg = game.memory['title_bg']
    self.particles = game.memory['title_particles']

    self.state = 'transition_in'
    self.position_x = -WINWIDTH // 2

    # For fading out to load suspend
    self.background = SPRITES.get('bg_black')
    self.transition = 100

    self.banner_flag = False

    self.selection = None
    self.menu = menus.Main(options, "title_menu_dark")
    game.state.change('transition_in')
    return 'repeat'

  def begin(self):
    self.fluid.reset_on_change_state()

  def take_input(self, event):
    first_push = self.fluid.update()
    directions = self.fluid.get_directions()

    if self.state == 'alert':
      self.state = 'transition_out'
    if self.state == 'normal':
      self.menu.handle_mouse()
      if 'DOWN' in directions:
        if self.menu.move_down(first_push):
          get_sound_thread().play_sfx('Select 6')
      elif 'UP' in directions:
        if self.menu.move_up(first_push):
          get_sound_thread().play_sfx('Select 6')

      if event == 'BACK':
        get_sound_thread().play_sfx('Select 4')
        # game.memory['next_state'] = 'title_start'
        # game.state.change('transition_to')
        game.memory['transition_speed'] = 4
        game.state.change('transition_pop')

      elif event == 'SELECT':
        get_sound_thread().play_sfx('Select 1')
        self.selection = self.menu.get_current()
        if self.selection == 'Continue':
          self.state = 'wait'
        elif self.selection == 'Quit Game':
          # Reuse the in-game Yes/No confirmation. menus.Main has no
          # topleft attribute, so pass an explicit centered position
          # instead of the parent menu object.
          game.memory['option_owner'] = self.selection
          game.memory['option_menu'] = ('center', WINHEIGHT // 2 - 16)
          game.state.change('option_child')
        elif os.path.exists(save.SUSPEND_LOC) and not self.banner_flag and \
                self.selection in ('Load Game', 'Restart Level', 'New Game'):
          if self.selection == 'New Game':
            text = 'Starting a new game will remove suspend!'
          elif self.selection == 'Load Game':
            text = 'Loading a game will remove suspend!'
          else:
            text = 'Restarting a game will remove suspend!'
          game.alerts.append(banner.Custom(text))
          game.state.change('alert')
          self.state = 'alert'
          self.banner_flag = True
        elif self.selection == 'Update':
          updating = autoupdate.update()
          if updating:
            engine.terminate()
          else:
            print("Failed to update?")
        else:
          self.state = 'transition_out'

  def update(self):
    if self.menu:
      self.menu.update()

    if self.state == 'transition_in':
      self.position_x += 20
      if self.position_x >= WINWIDTH // 2:
        self.position_x = WINWIDTH // 2
        self.state = 'normal'

    elif self.state == 'transition_out':
      self.position_x -= 20
      if self.position_x <= -WINWIDTH // 2:
        self.position_x = -WINWIDTH // 2
        if self.selection == 'Load Game':
          game.state.change('title_load')
        elif self.selection == 'Restart Level':
          game.state.change('title_restart')
        elif self.selection == 'Extras':
          game.state.change('title_extras')
        elif self.selection == 'New Game':
          available_difficulties = [difficulty for difficulty in DB.difficulty_modes if
                                    (not difficulty.start_locked or RECORDS.check_difficulty_unlocked(difficulty.nid))]
          if not available_difficulties:
            logging.error("All difficulties are locked. Using default Difficulty Level.")
            available_difficulties = [DB.difficulty_modes[0]]
          # Check if more than one mode or the only mode requires a choice
          if len(available_difficulties) > 1 or \
                  (available_difficulties and
                   (available_difficulties[0].permadeath_choice == PermadeathOption.PLAYER_CHOICE or
                    available_difficulties[0].growths_choice == GrowthOption.PLAYER_CHOICE)):
            game.memory['next_state'] = 'title_mode'
            game.memory['transition_speed'] = 4
            game.state.change('transition_to')
          else:  # Wow, no need for choice
            mode = available_difficulties[0]
            game.current_mode = DifficultyModeObject.from_prefab(mode)
            game.state.change('title_new')
        self.state = 'transition_in'
        return 'repeat'

    elif self.state == 'wait':
      self.transition -= 5
      if self.transition <= 0:
        self.continue_suspend()
        return 'repeat'

  def continue_suspend(self):
    self.menu = None
    suspend = save.SaveSlot(save.SUSPEND_LOC, None)
    logging.info("Loading suspend...")
    save.load_game(game, suspend)
    save.remove_suspend()

  def draw(self, surf):
    if self.bg:
      self.bg.draw(surf)
    if self.particles:
      self.particles.update()
      self.particles.draw(surf)
    if self.menu:
      self.menu.draw(surf, center=(self.position_x, WINHEIGHT // 2), show_cursor=(self.state == 'normal'))

    bb = image_mods.make_translucent(self.background, self.transition / 100.)
    surf.blit(bb, (0, 0))

    return surf