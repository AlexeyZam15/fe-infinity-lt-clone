from __future__ import annotations

from typing import Tuple

from app.constants import WINWIDTH, WINHEIGHT
from app.engine import engine
from app.engine import config as cf

# 🆕 Mouse wheel.
# pygame 2 reports ONE physical notch TWICE: as MOUSEWHEEL (signed .y) AND as
# MOUSEBUTTONDOWN with button 4/5 (kept for SDL1 compatibility). Counting both
# made every notch move the menu by 2 items, so buttons 4/5 are ignored here
# and MOUSEWHEEL is the single source of truth.
# One notch = one menu step: FluidScroll reacts to just_pressed(), i.e. to
# key_down_events, so a single-frame pulse is enough (no key repeat).
WHEEL_HOVER_BLOCK_MS = 200  # don't let hover yank the selection back
WHEEL_MAX_QUEUE = 3  # never buffer a whole spin of the wheel
WHEEL_MIN_STEP_MS = 40  # debounce: a burst of events can't double-step


class InputManager():
  def __init__(self):
    self.init_joystick()

    self.buttons = ('UP', 'DOWN', 'LEFT', 'RIGHT', 'SELECT', 'BACK', 'INFO', 'AUX', 'START')
    self.toggle_buttons = self.buttons[4:]  # These buttons cause state to change

    self.update_key_map()

    # Build and down button checker
    self.keys_pressed = {}
    self.joys_pressed = {}
    self.reset_keys_pressed()

    self.update_joystick_control()

    self.key_up_events = []
    self.key_down_events = []
    self.change_keymap_mode = False
    self.current_mouse_position = None

    self.unavailable_button = None

    # 🆕 Wheel state: pending notches + hover suppression + step pacing.
    self.wheel_queue = []
    self.hover_block_until = 0
    self.last_wheel_step_time = 0

  # The joystick needs be plugged in before this method is called
  def init_joystick(self):
    if engine.joystick_avail():
      joystick = engine.get_joystick()
      joystick.init()
      self.joystick = joystick
      self.joystick_name = joystick.get_name()
      print("Joystick Controller: %s" % self.joystick_name)
    else:
      self.joystick = None
      self.joystick_name = None

  def get_joystick_init(self) -> bool:
    return self.joystick and self.joystick.get_init()

  def set_change_keymap(self, val):
    self.change_keymap_mode = val
    if val:
      self.wheel_queue.clear()

  def reset_keys_pressed(self):
    for button in self.buttons:
      self.keys_pressed[button] = False
      self.joys_pressed[button] = False

  def is_pressed(self, button):
    return self.keys_pressed[button] or self.joys_pressed[button]

  def just_pressed(self, button):
    return button in self.key_down_events

  def directional_input_pressed(self):
    directional_inputs = ('UP', 'DOWN', 'LEFT', 'RIGHT')
    return any([input_pressed for input_pressed in directional_inputs if self.is_pressed(input_pressed)])

  # === 🆕 wheel helpers ===
  def _enqueue_wheel(self, direction: str):
    """One notch -> at most one pending step (never abs(delta) steps)."""
    # Reversing the wheel cancels the stale pending direction.
    if self.wheel_queue and self.wheel_queue[-1] != direction:
      self.wheel_queue.clear()
    if len(self.wheel_queue) < WHEEL_MAX_QUEUE:
      self.wheel_queue.append(direction)
    self.hover_block_until = engine.get_time() + WHEEL_HOVER_BLOCK_MS

  def hover_blocked(self) -> bool:
    """True while the wheel is scrolling: menus must not re-select by hover."""
    return bool(self.wheel_queue) or engine.get_time() < self.hover_block_until

  def screen_denominator(self) -> Tuple[float, float]:
    # Letterboxed display: ONE uniform factor for both axes (never
    # per-axis, which is what stretched the picture / mis-aimed the mouse).
    scale = engine.get_display_scale()
    return (scale, scale)

  def get_mouse_position(self):
    # Returning None while the wheel scrolls suppresses hover in EVERY
    # menu (menus.Simple, settings, base, prep, turnwheel, info_menu...),
    # because they all resolve hover through this method.
    if self.hover_blocked():
      return None
    if self.current_mouse_position:
      return engine.window_to_game(self.current_mouse_position)
    return None

  def get_real_mouse_position(self):
    """
    # Works whether or not mouse has been moved recently
    """
    if not cf.SETTINGS['mouse']:
      return None
    if not engine.get_mouse_focus():
      return None  # Mouse is not in the window
    # None when the pointer is over the letterbox bars.
    return engine.window_to_game(engine.get_mouse_pos())

  def update(self):
    self.update_key_map()
    self.update_joystick_control()

  def update_key_map(self):
    self.key_map = {}
    self.key_map['UP'] = cf.SETTINGS['key_UP']
    self.key_map['LEFT'] = cf.SETTINGS['key_LEFT']
    self.key_map['RIGHT'] = cf.SETTINGS['key_RIGHT']
    self.key_map['DOWN'] = cf.SETTINGS['key_DOWN']
    self.key_map['SELECT'] = cf.SETTINGS['key_SELECT']
    self.key_map['START'] = cf.SETTINGS['key_START']
    self.key_map['BACK'] = cf.SETTINGS['key_BACK']
    self.key_map['AUX'] = cf.SETTINGS['key_AUX']
    self.key_map['INFO'] = cf.SETTINGS['key_INFO']

    self.map_keys = {v: k for k, v in self.key_map.items()}

  def update_joystick_control(self):
    self.joystick_control = {}

    self.joystick_control['SELECT'] = [('is_button', 0)]  # A
    self.joystick_control['BACK'] = [('is_button', 1)]  # B
    self.joystick_control['START'] = [('is_button', 3), ('is_button', 6), ('is_button', 7)]  # Y, Select, Start
    self.joystick_control['INFO'] = [('is_button', 2), ('is_button', 5), ('is_axis', 2, -0.5, 4)]  # X, RB, R2
    self.joystick_control['AUX'] = [('is_button', 4), ('is_axis', 2, 0.5, 5)]  # LB, L2
    # hat
    self.joystick_control['LEFT'] = [('is_hat', 0, 'x', -1, 0), ('is_axis', 0, -0.5, 0)]
    self.joystick_control['RIGHT'] = [('is_hat', 0, 'x', 1, 1), ('is_axis', 0, 0.5, 1)]
    self.joystick_control['UP'] = [('is_hat', 0, 'y', 1, 2), ('is_axis', 1, -0.5, 2)]
    self.joystick_control['DOWN'] = [('is_hat', 0, 'y', -1, 3), ('is_axis', 1, 0.5, 3)]

    # handle buttons that need to know when they were last pressed
    self.button_state = {k: False for k in range(10)}
    self.hat_state = {k: False for k in range(4)}
    self.axis_state = {k: False for k in range(6)}

  def process_input(self, events):
    self.key_up_events.clear()
    self.key_down_events.clear()

    # Check keyboard
    for event in events:
      if event.type == engine.KEYUP or event.type == engine.KEYDOWN:
        button = self.map_keys.get(event.key)
        key_up = event.type == engine.KEYUP

        if button:
          # Update keys pressed
          self.keys_pressed[button] = not key_up
          if key_up:
            self.key_up_events.append(button)
          else:
            self.key_down_events.append(button)
        elif self.change_keymap_mode and event.type == engine.KEYDOWN:
          self.unavailable_button = event.key
          return 'NEW'

    # Check mouse
    if not self.change_keymap_mode and cf.SETTINGS['mouse']:
      self.current_mouse_position = None
      wheel_y = 0
      wheel_x = 0
      for event in events:
        if event.type == engine.MOUSEBUTTONDOWN:
          if event.button == 1:
            self.key_down_events.append('SELECT')
          elif event.button == 3:
            self.key_down_events.append('BACK')
          elif event.button == 2:
            self.key_down_events.append('INFO')
          # 🆕 buttons 4/5 are pygame's duplicate report of the very
          # same notch that also arrives as MOUSEWHEEL — ignore them,
          # otherwise every notch scrolls twice.
          self.current_mouse_position = event.pos
        elif event.type == engine.MOUSEWHEEL:
          # 🆕 Signed notches; natural-scrolling setups report flipped.
          sign = -1 if getattr(event, 'flipped', 0) else 1
          wheel_y += int(getattr(event, 'y', 0)) * sign
          wheel_x += int(getattr(event, 'x', 0)) * sign
        elif event.type == engine.MOUSEMOTION:
          self.current_mouse_position = event.pos

      # 🆕 Collapse the whole frame into ONE step: a high-resolution
      # wheel can deliver several events for a single detent.
      if wheel_y > 0:
        self._enqueue_wheel('UP')
      elif wheel_y < 0:
        self._enqueue_wheel('DOWN')
      elif wheel_x > 0:
        self._enqueue_wheel('RIGHT')
      elif wheel_x < 0:
        self._enqueue_wheel('LEFT')

    # Check game pad
    if not self.joystick:
      self.init_joystick()
    # Need to re-init joystick if we closed and then
    # re-opened the engine from the editor
    if self.joystick and not self.get_joystick_init():
      self.init_joystick()

    if self.joystick and not self.change_keymap_mode:
      self.handle_joystick()

    # 🆕 Consume ONE wheel notch per frame, paced by WHEEL_MIN_STEP_MS.
    # A state-changing button cancels the pending spin; real directional
    # input (keyboard / gamepad) always wins over the wheel.
    now = engine.get_time()
    if any(button in self.toggle_buttons for button in self.key_down_events):
      self.wheel_queue.clear()
    elif self.wheel_queue and now - self.last_wheel_step_time >= WHEEL_MIN_STEP_MS and not any(
            button in ('UP', 'DOWN', 'LEFT', 'RIGHT') for button in self.key_down_events):
      direction = self.wheel_queue.pop(0)
      self.key_down_events.append(direction)
      self.last_wheel_step_time = now
      self.hover_block_until = now + WHEEL_HOVER_BLOCK_MS

    # Return the correct event for this frame
    # Gives priority to later inputs
    # Remove reversed to give priority to earlier inputs
    for button in reversed(self.key_down_events):
      if button in self.toggle_buttons:
        return button
    # If only arrow keys pressed, return last one pressed
    if self.key_down_events:
      return self.key_down_events[-1]

  def handle_joystick(self):
    def update_state(pushed, state, button_id, button):
      # If state change
      if pushed != state[button_id]:
        self.joys_pressed[button] = pushed
        state[button_id] = pushed
        if pushed:
          self.key_down_events.append(button)
        else:
          self.key_up_events.append(button)
        return True
      return False

    for button in self.buttons:
      controls = self.joystick_control.get(button)
      for control in reversed(controls):
        # If the button behaves like a normal button
        if control[0] == 'is_button' and self.joystick.get_numbuttons() > control[1]:
          pushed = self.joystick.get_button(control[1])
          update_state(pushed, self.button_state, control[1], button)

        # If the button is controlured to a hat direction
        elif control[0] == 'is_hat' and self.joystick.get_numhats() > control[1]:
          status = self.joystick.get_hat(control[1])
          if control[2] == 'x':  # Which axis
            amount = status[0]
          else:  # 'y'
            amount = status[1]
          pushed = amount == control[3]  # Binary amounts
          update_state(pushed, self.hat_state, control[4], button)

        # If the button is controlured to a joystick
        elif control[0] == 'is_axis' and self.joystick.get_numaxes() > control[1]:
          amount = self.joystick.get_axis(control[1])
          if control[2] < 0:
            pushed = amount < control[2]
          elif control[2] > 0:
            pushed = amount > control[2]
          update_state(pushed, self.axis_state, control[3], button)


INPUT: InputManager = None


def get_input_manager() -> InputManager:
  global INPUT
  if not INPUT:
    INPUT = InputManager()
  return INPUT