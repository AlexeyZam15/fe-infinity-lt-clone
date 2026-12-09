"""TitleModeState — difficulty / permadeath / growths choice before New Game."""

from app.constants import WINHEIGHT, WINWIDTH
from app.data.database.database import DB
from app.data.database.difficulty_modes import GrowthOption, PermadeathOption

from app.engine import (base_surf, dialog, image_mods, menus, text_funcs)
from app.engine.fluid_scroll import FluidScroll
from app.engine.fonts import FONT
from app.engine.game_state import game
from app.engine.objects.difficulty_mode import DifficultyModeObject
from app.engine.sound import get_sound_thread
from app.engine.sprites import SPRITES
from app.engine.state import State

from app.engine.persistent_records import RECORDS


class TitleModeState(State):
  name = 'title_mode'
  in_level = False
  show_map = False

  menu = None
  bg = None
  dialog = None
  label = None

  def difficulty_choice(self):
    return len(self.available_difficulties) > 1

  def start(self):
    self.fluid = FluidScroll(128)
    self.bg = game.memory['title_bg']
    self.particles = game.memory['title_particles']

    self.state = 'difficulty_setup'
    self.permadeath_choice: bool = True
    self.growths_choice: bool = True

    self.label = base_surf.create_base_surf(96, 88)
    shimmer = SPRITES.get('menu_shimmer2')
    self.label.blit(shimmer, (95 - shimmer.get_width(), 83 - shimmer.get_height()))
    self.label = image_mods.make_translucent(self.label, .1)

    self.available_difficulties = [difficulty for difficulty in DB.difficulty_modes if
                                   (not difficulty.start_locked or RECORDS.check_difficulty_unlocked(difficulty.nid))]

  def begin(self):
    if self.state == 'difficulty_setup':
      if self.difficulty_choice():
        options = [mode.name for mode in self.available_difficulties]
        self.menu = menus.ModeSelect(options)
        self.state = 'difficulty_wait'
        game.state.change('transition_in')
      else:
        if len(self.available_difficulties) == 0:
          mode = DB.difficulty_modes[0]
        else:
          mode = self.available_difficulties[0]
        game.current_mode = DifficultyModeObject.from_prefab(mode)
        self.permadeath_choice = mode.permadeath_choice == PermadeathOption.PLAYER_CHOICE
        self.growths_choice = mode.growths_choice == GrowthOption.PLAYER_CHOICE
        self.state = 'death_setup'
        return self.begin()  # Call again to continue setting it up

    elif self.state == 'death_setup':
      if self.permadeath_choice:
        options = [perma.value for perma in PermadeathOption if perma != PermadeathOption.PLAYER_CHOICE]
        self.menu = menus.ModeSelect(options)
        self.menu.current_index = 1
        self.state = 'death_wait'
        game.state.change('transition_in')
      else:
        self.state = 'growth_setup'
        return self.begin()

    elif self.state == 'growth_setup':
      if self.growths_choice:
        options = [growth.value for growth in GrowthOption if growth != GrowthOption.PLAYER_CHOICE]
        self.menu = menus.ModeSelect(options)
        self.state = 'growth_wait'
        game.state.change('transition_in')
      else:
        game.memory['next_state'] = 'title_new'
        game.state.change('transition_to')

    self.update_dialog()
    self.fluid.reset_on_change_state()

    return 'repeat'

  def update_dialog(self):
    if self.menu:
      option = self.menu.get_current()
      text = option + '_desc'
      text = text_funcs.translate_and_text_evaluate(text, self=option)
      self.dialog = dialog.Dialog(text, num_lines=4, draw_cursor=False)
      self.dialog.position = (140, 34)
      self.dialog.text_width = WINWIDTH - 142 - 12
      self.dialog.font = FONT['text']
      self.dialog.font_type = 'text'
      self.dialog.font_color = 'white'
      self.dialog.reformat()

  def take_input(self, event):
    first_push = self.fluid.update()
    directions = self.fluid.get_directions()

    old_current_index = self.menu.get_current_index()
    self.menu.handle_mouse()
    if 'DOWN' in directions:
      if self.menu.move_down(first_push):
        get_sound_thread().play_sfx('Select 6')
    elif 'UP' in directions:
      if self.menu.move_up(first_push):
        get_sound_thread().play_sfx('Select 6')

    if self.menu.get_current_index() != old_current_index:
      self.update_dialog()

    if event == 'BACK':
      get_sound_thread().play_sfx('Select 4')
      if self.state == 'difficulty_wait':
        game.state.change('transition_pop')
      elif self.state == 'death_wait':
        if self.difficulty_choice():
          self.state = 'difficulty_setup'
          game.state.change('transition_out')
        else:
          game.state.change('transition_pop')
      elif self.state == 'growth_wait':
        if self.permadeath_choice:
          self.state = 'death_setup'
          game.state.change('transition_out')
        elif self.difficulty_choice():
          self.state = 'difficulty_setup'
          game.state.change('transition_out')
        else:
          game.state.change('transition_pop')
      else:
        game.state.change('transition_pop')
      return 'repeat'

    elif event == 'SELECT':
      get_sound_thread().play_sfx('Select 1')
      if self.state == 'growth_wait':
        game.current_mode.growths = self.menu.get_current()
        game.memory['next_state'] = 'title_new'
        game.state.change('transition_to')
      elif self.state == 'death_wait':
        game.current_mode.permadeath = self.menu.get_current() == PermadeathOption.CLASSIC
        if self.growths_choice:
          self.state = 'growth_setup'
          game.state.change('transition_out')
        else:
          game.memory['next_state'] = 'title_new'
          game.state.change('transition_to')
      elif self.state == 'difficulty_wait':
        mode = self.available_difficulties[self.menu.get_current_index()]
        game.current_mode = DifficultyModeObject.from_prefab(mode)
        self.permadeath_choice = mode.permadeath_choice == PermadeathOption.PLAYER_CHOICE
        self.growths_choice = mode.growths_choice == GrowthOption.PLAYER_CHOICE
        if self.permadeath_choice:
          self.state = 'death_setup'
          game.state.change('transition_out')
        elif self.growths_choice:
          self.state = 'growth_setup'
          game.state.change('transition_out')
        else:
          game.memory['next_state'] = 'title_new'
          game.memory['transition_speed'] = 4
          game.state.change('transition_to')
      return 'repeat'

  def update(self):
    if self.menu:
      self.menu.update()
    if self.dialog:
      self.dialog.update()

  def draw(self, surf):
    if self.bg:
      self.bg.draw(surf)
    if self.particles:
      self.particles.update()
      self.particles.draw(surf)
    if self.label:
      surf.blit(self.label, (142, 36))
    if self.dialog:
      self.dialog.draw(surf)
    if self.menu:
      self.menu.draw(surf)
    return surf