import logging
import math
import os
import collections
from datetime import datetime
import time

from app import lt_log
from app.utilities import file_utils
from app.constants import WINWIDTH, WINHEIGHT, VERSION, FPS
from app.engine import engine
import app.engine.config as cf

_profile = "LT_PROFILE" in os.environ
_default_profile_threshold = 0
_profile_threshold = _default_profile_threshold
if "LT_PROFILE_THRESHOLD" in os.environ:
  try:
    _profile_threshold = float(os.environ["LT_PROFILE_THRESHOLD"])
  except ValueError:
    _profile = False
    print(f'could not parse {os.environ["LT_PROFILE_THRESHOLD"]} as float')


def start(title, from_editor=False):
  if from_editor:
    engine.constants['standalone'] = False
  engine.init()
  icon = engine.image_load('favicon.ico')
  engine.set_icon(icon)
  from app.engine import sprites
  sprites.load_images()
  from app.engine import fonts
  fonts.load_fonts()
  from app.engine import game_counters
  # Reset the animation counters for a new engine start
  # otherwise, the animation counters would be at a large number instead of 0
  # if you already started the engine this session
  game_counters.ANIMATION_COUNTERS.reset()
  from app.engine import battle_animation
  # Clear out old battle animations that we might have tested with earlier,
  # because they could have changed.
  battle_animation.battle_anim_registry.clear()
  # Hack to get icon to show up in windows
  try:
    import ctypes
    myappid = u'rainlash.lextalionis.ltmaker.current'  # arbitrary string
    ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(myappid)
  except:
    print("Maybe not Windows? (but that's OK)")
  engine.DISPLAYSURF = engine.build_display(engine.get_screensize(True))
  engine.update_time()
  engine.set_title(title + ' - v' + VERSION)
  print("Version: %s" % VERSION)


screenshot = False


def save_screenshot(raw_events: list, surf):
  global screenshot
  for e in raw_events:
    if e.type == engine.KEYDOWN and e.key == engine.key_map['`']:
      screenshot = True
      if not os.path.isdir('screenshots'):
        os.mkdir('screenshots')
    elif e.type == engine.KEYUP and e.key == engine.key_map['`']:
      screenshot = False
    elif e.type == engine.KEYDOWN and e.key == engine.key_map['f12']:
      if not os.path.isdir('screenshots'):
        os.mkdir('screenshots')
      current_time = str(datetime.now()).replace(' ', '_').replace(':', '.')
      engine.save_surface(surf, 'screenshots/LT_%s.png' % current_time)
  if screenshot:
    current_time = str(datetime.now()).replace(' ', '_').replace(':', '.')
    engine.save_surface(surf, 'screenshots/LT_%s.bmp' % current_time)


def draw_fps(surf, fps_records):
  from app.engine.fonts import FONT
  total_time = sum(fps_records)
  if total_time > 0:
    num_frames = len(fps_records)
    fps = int(num_frames / (total_time / 1000))
    max_frame = max(fps_records)
    min_fps = 1000 // max_frame
  else:  # On the very first frame, can't figure out what the FPS is yet.
    fps, min_fps = "--", "--"
  FONT['small-white'].blit(str(fps), surf, (surf.get_width() - 20, 0))
  FONT['small-white'].blit(str(min_fps), surf, (surf.get_width() - 20, 12))


def draw_soft_reset(surf, remaining_time: int):
  from app.engine.fonts import FONT
  FONT['chapter-yellow'].blit(str(remaining_time), surf, (surf.get_width() // 2 - 4, surf.get_height() // 2 - 4))


def check_soft_reset(game, inp) -> bool:
  return game.state.current() != 'title_start' and \
    inp.is_pressed('SELECT') and inp.is_pressed('BACK') and \
    inp.is_pressed('START')


# === ESC handling ===
# ESC never quits the game. During gameplay it opens the options menu
# (which contains the Settings entry); inside menus it acts as BACK.
_ESC_OPEN_OPTION_MENU = {'free', 'free_roam'}
_ESC_OPEN_SETTINGS = {'base_main', 'prep_main'}
# Cutscenes / intro dialogs: ESC opens the same menu in "lite" mode
# (Resume / Options / Quit Game only), so the event script can't be broken.
_ESC_PAUSE_LITE = {'event', 'player_choice', 'chapter_title'}
_ESC_AS_BACK = {
  # Core menus — ESC closes them (toggle with the opening press)
  'option_menu', 'option_child', 'settings_menu', 'objective_menu',
  'unit_menu', 'info_menu', 'dialog_log', 'minimap',
  # Unit action flow — ESC cancels the current action
  'move', 'canto_wait', 'menu', 'item', 'subitem_child', 'item_child',
  'weapon_choice', 'spell_choice', 'combat_art_choice',
  'targeting', 'combat_targeting', 'item_targeting',
  'trade', 'combat_trade',
  # Shops
  'shop', 'repair_shop',
  # Turnwheel
  'turnwheel',
  # Base / prep submenus
  'base_convos_child', 'base_codex_child', 'base_supports',
  'base_library', 'base_guide', 'base_records',
  'base_sound_room', 'base_achievement',
  'base_market_select', 'base_bexp_select', 'base_bexp_allocate',
  'prep_pick_units', 'prep_formation', 'prep_formation_select',
  'prep_formation_menu', 'prep_manage', 'prep_manage_select',
  'optimize_all_choice', 'base_manage', 'base_manage_select',
  'prep_trade_select', 'prep_trade', 'prep_items', 'base_items',
  'supply_items', 'prep_restock', 'prep_use', 'prep_market',
  # Title submenu (Extras)
  'title_extras',
}


def esc_pressed(raw_events) -> bool:
  for e in raw_events:
    if e.type == engine.KEYDOWN and e.key == engine.key_map['escape']:
      return True
  return False


def handle_escape(game, event):
  """Translate an ESC keypress into a safe action for the current state.
  Returns the input event to pass to the state machine this frame.
  """
  if game.state.temp_state:
    # A state transition is already queued this frame — ignore ESC.
    return event
  from app.engine.sound import get_sound_thread
  current = game.state.current()
  if current in _ESC_OPEN_OPTION_MENU:
    # Same as selecting an empty tile in FreeState / START in free roam
    get_sound_thread().play_sfx('Select 2')
    game.state.change('option_menu')
    return None
  elif current in _ESC_PAUSE_LITE:
    # Only pause real in-level cutscenes. Title credits and base convos
    # also run as 'event' but have no battle map underneath.
    names = game.state.state_names()
    in_battle = bool(game.level) and not any(
      n.startswith(('title', 'base', 'overworld')) for n in names)
    if in_battle:
      get_sound_thread().play_sfx('Select 2')
      game.memory['esc_pause_lite'] = True
      game.state.change('option_menu')
      return None
    return event
  elif current in _ESC_OPEN_SETTINGS:
    # Exact copy of the 'Options' selection in BaseMainState / PrepMainState
    get_sound_thread().play_sfx('Select 1')
    game.memory['next_state'] = 'settings_menu'
    game.state.change('transition_to')
    return None
  elif current in _ESC_AS_BACK:
    return 'BACK'
  # Everywhere else (combat animations, phase change, AI phase, title
  # screens, level-ups...) ESC is deliberately ignored.
  return event


def run(game):
  from app.engine.sound import get_sound_thread
  from app.engine.game_counters import ANIMATION_COUNTERS
  from app.engine.input_manager import get_input_manager
  ANIMATION_COUNTERS.reset()
  get_sound_thread().reset()
  get_sound_thread().set_music_volume(cf.SETTINGS['music_volume'])
  get_sound_thread().set_sfx_volume(cf.SETTINGS['sound_volume'])
  surf = engine.create_surface((WINWIDTH, WINHEIGHT))
  clock = engine.Clock()
  fps_records = collections.deque(maxlen=FPS)
  inp = get_input_manager()
  _error_mode = False
  _error_msg = ''
  _soft_reset_start_time: int = None  # UTC time.time()
  SOFT_RESET_TIME = 3  # seconds
  while True:
    start = time.perf_counter_ns()
    engine.update_time()
    fps_records.append(engine.get_delta())
    # print(engine.get_delta())
    raw_events = engine.get_events()
    if raw_events == engine.QUIT:
      break
    event = inp.process_input(raw_events)
    # ESC opens the options menu / acts as BACK instead of quitting
    if esc_pressed(raw_events):
      event = handle_escape(game, event)
    # Handle soft reset
    if check_soft_reset(game, inp):
      # Set the start time if not already set
      if not _soft_reset_start_time:
        _soft_reset_start_time = time.time()
      if time.time() - SOFT_RESET_TIME >= _soft_reset_start_time:
        _soft_reset_start_time = None
        _error_mode = False
        game.memory.clear()
        game.state.change('title_start')
        game.state.update([], surf)
        continue
    else:
      _soft_reset_start_time = None
    # game loop. catch and log any errors in this loop.
    if _error_mode:
      surf = engine.write_system_msg(surf, _error_msg)
      if inp.is_pressed('SELECT') or inp.is_pressed('BACK'):
        log_file = lt_log.get_log_fname()
        if log_file:
          file_utils.startfile(log_file)
    else:
      try:
        surf, repeat = game.state.update(event, surf)
        while repeat:  # Let's the game traverse through state chains
          # print("Repeating States:\t", game.state.state)
          surf, repeat = game.state.update([], surf)
          # print("States:\t\t\t", game.state.state)
        if cf.SETTINGS['display_fps']:
          draw_fps(surf, fps_records)
        if _soft_reset_start_time:
          draw_soft_reset(surf, math.ceil(SOFT_RESET_TIME - (time.time() - _soft_reset_start_time)))
      except Exception as e:
        logging.exception("Game crashed with exception.")
        log_file_loc = lt_log.get_log_dir() or ''
        _error_msg = "Game crashed with exception:\n%s\nPlease press either the **SELECT** or **BACK** keys to open the log file. Please send the contents of the log file to the game developer to resolve this issue.\nLogs can be found in **%s**" % (
          str(e).strip(), str(log_file_loc))
        _error_mode = True
        # If we're in editor/debug mode, just throw the error normally
        if cf.SETTINGS['debug']:
          raise e
    get_sound_thread().update(raw_events)
    engine.push_display(surf, engine.get_screensize(), engine.DISPLAYSURF)
    save_screenshot(raw_events, surf)
    engine.update_display()
    end = time.perf_counter_ns()
    ms_elapsed = (end - start) / 1e6
    if _profile and ms_elapsed > _profile_threshold:
      if _profile_threshold != _default_profile_threshold:
        print(f"Engine took longer than {_profile_threshold}ms: {ms_elapsed}", flush=True)
      else:
        print(f"Engine took: {ms_elapsed}", flush=True)
    game.playtime += clock.tick()


def run_in_isolation(obj):
  """
  Requires that the object has
  1) take_input function that takes in the event
  2) update function
  3) draw function that returns the surface to be drawn
  """
  from app.engine.sound import get_sound_thread
  from app.engine.input_manager import get_input_manager
  get_sound_thread().reset()
  get_sound_thread().set_music_volume(cf.SETTINGS['music_volume'])
  get_sound_thread().set_sfx_volume(cf.SETTINGS['sound_volume'])
  surf = engine.create_surface((WINWIDTH, WINHEIGHT))
  clock = engine.Clock()
  while True:
    engine.update_time()
    raw_events = engine.get_events()
    if raw_events == engine.QUIT:
      break
    event = get_input_manager().process_input(raw_events)
    obj.take_input(event)
    obj.update()
    surf = obj.draw(surf)
    get_sound_thread().update(raw_events)
    engine.push_display(surf, engine.get_screensize(), engine.DISPLAYSURF)
    save_screenshot(raw_events, surf)
    engine.update_display()
    clock.tick()


def run_combat(mock_combat):
  run_in_isolation(mock_combat)


def run_event(event):
  run_in_isolation(event)