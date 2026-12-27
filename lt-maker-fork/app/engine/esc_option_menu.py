"""EscOptionMenuState — the in-game options menu with a permanent "Quit Game".

Registered in state_machine.py under the vanilla name 'option_menu', so both
the ESC menu and the regular menu (SELECT on an empty tile, START in free roam)
get the quit entry without modifying general_states.py. Save compatibility is
preserved because the state name is unchanged.

Lite mode: when driver.handle_escape() opens this menu during an event /
cutscene it sets game.memory['esc_pause_lite'] = True. The menu then offers
only Resume / Options / Quit Game, so End / Turnwheel / Suspend / Save cannot
interrupt the event script.
"""
from app.engine.game_state import game
from app.engine.general_states import OptionMenuState
from app.engine.sound import get_sound_thread


class EscOptionMenuState(OptionMenuState):
  name = 'option_menu'

  def start(self):
    self.lite = bool(game.memory.get('esc_pause_lite'))
    game.memory['esc_pause_lite'] = False
    super().start()

  def _populate_options(self):
    options, info_desc, ignore, events = super()._populate_options()
    if self.lite:
      # Cutscene-safe subset: no End / Turnwheel / Suspend / Save.
      options = ['Resume', 'Options', 'Quit Game']
      info_desc = [None, 'Options_desc', None]
      ignore = [False, False, False]
      events = [None, None, None]
    elif 'Quit Game' not in options:
      # Vanilla only shows Quit Game in fullscreen; always offer it.
      idx = options.index('Options') + 1
      options.insert(idx, 'Quit Game')
      info_desc.insert(idx, None)
      ignore.insert(idx, False)
      events.insert(idx, None)
    return options, info_desc, ignore, events

  def take_input(self, event):
    if self.lite and event == 'SELECT' and self.menu.get_current() == 'Resume':
      get_sound_thread().play_sfx('Select 4')
      game.state.back()
      return
    return super().take_input(event)