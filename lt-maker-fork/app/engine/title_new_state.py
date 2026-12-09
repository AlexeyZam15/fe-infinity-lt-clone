"""New-game flow: build_new_game(), TitleNewState, TitleNewChildState."""

from app.constants import WINHEIGHT
from app.data.database.database import DB

from app.engine import menus, save
from app.engine.game_state import game
from app.engine.sound import get_sound_thread
from app.engine.state import State
from app.engine.title_load_state import TitleLoadState


def build_new_game(slot: int):
  # Make sure to keep the current mode
  assert isinstance(slot, int)
  old_mode = game.current_mode
  game.build_new()
  game.current_mode = old_mode

  game.state.clear()
  game.current_save_slot = slot

  if DB.constants.value('overworld_start'):
    game.state.change('overworld')
    game.state.process_temp_state()

    first_overworld_nid = DB.overworlds[0].nid
    game.game_vars['_next_overworld_nid'] = first_overworld_nid
  else:
    game.state.change('start_level_asset_loading')
    game.state.process_temp_state()

    first_level_nid = DB.levels[0].nid
    # Skip DEBUG if it's the first level
    if first_level_nid == 'DEBUG' and len(DB.levels) > 1:
      first_level_nid = DB.levels[1].nid
    game.start_level(first_level_nid)
    # Just for displaying the correct information on the title menu
    game.game_vars['_next_level_nid'] = first_level_nid

  save.suspend_game(game, 'start', slot)
  save.remove_suspend()


class TitleNewState(TitleLoadState):
  name = 'title_new'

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
        get_sound_thread().play_sfx('Select 1')
        game.memory['option_owner'] = selection
        game.memory['option_menu'] = self.menu
        game.memory['transition_from'] = 'New Game'
        game.memory['title_menu'] = self.menu
        game.state.change('title_new_child')
      else:
        get_sound_thread().play_sfx('Save')
        build_new_game(selection)
        save.SAVE_THREAD.join()
        save.check_save_slots()
        options, color = save.get_save_title(save.SAVE_SLOTS)
        self.menu.set_colors(color)
        self.menu.update_options(options)
        game.memory['transition_from'] = 'New Game'
        game.memory['title_menu'] = self.menu
        game.state.change('title_wait')

  def back(self):
    if game.state.get_prev_state().name == 'title_mode':
      game.state.back()
    game.state.back()


class TitleNewChildState(State):
  name = 'title_new_child'
  transparent = True
  in_level = False
  show_map = False

  def start(self):
    selection = game.memory['option_owner']
    options = ['Overwrite', 'Back']
    self.menu = menus.Choice(selection, options, (8, WINHEIGHT - 24))
    self.menu.set_horizontal(True)

  def take_input(self, event):
    self.menu.handle_mouse()
    if event == 'RIGHT':
      if self.menu.move_down():
        get_sound_thread().play_sfx('Select 6')
    elif event == 'LEFT':
      if self.menu.move_up():
        get_sound_thread().play_sfx('Select 6')

    elif event == 'BACK':
      get_sound_thread().play_sfx('Select 4')
      game.state.back()

    elif event == 'SELECT':
      selection = self.menu.get_current()
      if selection == 'Overwrite':
        get_sound_thread().play_sfx('Save')
        build_new_game(self.menu.owner)  # game.memory['option_owner']
        save.SAVE_THREAD.join()
        save.check_save_slots()
        options, color = save.get_save_title(save.SAVE_SLOTS)
        game.memory['title_menu'].set_colors(color)
        game.memory['title_menu'].update_options(options)
        game.state.change('title_wait')
        game.state.process_temp_state()
      elif selection == 'Back':
        get_sound_thread().play_sfx('Select 4')
        game.state.back()

  def update(self):
    self.menu.update()

  def draw(self, surf):
    surf = self.menu.draw(surf)
    return surf