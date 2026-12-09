"""In-chapter save screen (TitleSaveState) and the shared TitleWaitState
(used as a short pause before popping back to the title menu)."""

from app.constants import TILEX, TILEY, WINHEIGHT, WINWIDTH
from app.data.database.database import DB

from app.engine import engine, particles, save
from app.engine.background import PanoramaBackground
from app.engine.fluid_scroll import FluidScroll
from app.engine.game_state import game
from app.engine.menus import ChapterSelect
from app.engine.sound import get_sound_thread
from app.engine.state import State

from app.data.resources.resources import RESOURCES


class TitleWaitState(State):
  name = 'title_wait'
  in_level = False
  show_map = False
  # NOT TRANSPARENT!!!
  bg = None
  particles = []
  menu = None

  def start(self):
    self.bg = game.memory['title_bg']
    self.particles = game.memory['title_particles']

    self.wait_flag = False
    self.wait_time = engine.get_time()
    self.menu = game.memory.get('title_menu')

  def update(self):
    if self.menu:
      self.menu.update()
    if not self.wait_flag and engine.get_time() - self.wait_time > 750:
      self.wait_flag = True
      game.state.change('transition_pop')

  def draw(self, surf):
    if self.bg:
      self.bg.draw(surf)
    if self.particles:
      self.particles.update()
      self.particles.draw(surf)
    if self.menu:
      if 100 < engine.get_time() - self.wait_time > 200:
        self.menu.draw(surf, flicker=True)
      else:
        self.menu.draw(surf)
    return surf


class TitleSaveState(State):
  name = 'title_save'
  in_level = False
  show_map = False

  bg = None
  particles = None
  menu = None

  wait_time = 0
  fluid = None

  def start(self):
    if game.memory.get('_skip_save', False):
      game.memory['_skip_save'] = False
      if game.game_vars['_should_go_to_overworld']:
        self.go_to_overworld(make_save=False)
      else:
        self.go_to_next_level(make_save=False)
      return 'repeat'
    self.fluid = FluidScroll(128)
    imgs = RESOURCES.panoramas.get('title_background')
    self.bg = PanoramaBackground(imgs) if imgs else None
    game.memory['title_bg'] = self.bg

    self.particles = None
    if DB.constants.value('title_particles'):
      bounds = (-WINHEIGHT, WINWIDTH, WINHEIGHT, WINHEIGHT + 16)
      self.particles = particles.MapParticleSystem('title', particles.Smoke, .075, bounds, (TILEX, TILEY))
      self.particles.prefill()
    game.memory['title_particles'] = self.particles

    game.memory['transition_speed'] = 0.5

    self.leave_flag = False
    self.wait_time = 0

    save.check_save_slots()
    options, colors = save.get_save_title(save.SAVE_SLOTS)
    self.menu = ChapterSelect(options, colors)
    most_recent = save.SAVE_SLOTS.index(max(save.SAVE_SLOTS, key=lambda x: x.realtime))
    self.menu.move_to(most_recent)

    game.state.change('transition_in')
    return 'repeat'

  def begin(self):
    if self.fluid:
      self.fluid.reset_on_change_state()

  def go_to_next_level(self, make_save=True):
    current_state = game.state.state[-1]
    next_level_nid = game.game_vars['_next_level_nid']

    game.load_states(['start_level_asset_loading'])
    if make_save:
      save.suspend_game(game, game.memory['save_kind'], slot=self.menu.current_index)

    game.start_level(next_level_nid)

    game.state.state.append(current_state)
    game.state.change('transition_pop')

  def go_to_overworld(self, make_save=True):
    current_state = game.state.state[-1]

    game.load_states(['overworld'])
    if make_save:
      save.suspend_game(game, game.memory['save_kind'], slot=self.menu.current_index)

    game.state.state.append(current_state)
    game.state.change('transition_pop')

  def take_input(self, event):
    if self.wait_time > 0:
      return

    if not self.fluid:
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
      # Proceed to next level anyway
      get_sound_thread().play_sfx('Select 4')
      if self.name == 'in_chapter_save':
        game.state.change('transition_pop')
      elif game.game_vars['_should_go_to_overworld']:
        self.go_to_overworld(make_save=False)
      else:
        self.go_to_next_level(make_save=False)

    elif event == 'SELECT':
      get_sound_thread().play_sfx('Save')
      # Rename selection
      self.wait_time = engine.get_time()
      if self.name == 'in_chapter_save':
        name = game.level.name
        self.menu.set_text(self.menu.current_index, name)
      else:
        next_level_nid = game.game_vars['_next_level_nid']
        level = DB.levels.get(next_level_nid)
        if level:
          name = level.name
          self.menu.set_text(self.menu.current_index, name)
      self.menu.set_color(self.menu.current_index, game.mode.color)

  def update(self):
    if self.menu:
      self.menu.update()

    if self.wait_time and engine.get_time() - self.wait_time > 1250 and not self.leave_flag:
      self.leave_flag = True

      if self.name == 'in_chapter_save':
        saved_state = game.state.state[:]
        game.state.state = game.state.state[:-1]  # All except this one
        save.suspend_game(game, game.memory['save_kind'], slot=self.menu.current_index)
        # Put states back
        game.state.state = saved_state
        game.state.change('transition_pop')
      elif game.game_vars['_should_go_to_overworld']:
        self.go_to_overworld(make_save=True)
      else:
        self.go_to_next_level(make_save=True)

  def draw(self, surf):
    if self.bg:
      self.bg.draw(surf)
    if self.particles:
      self.particles.update()
      self.particles.draw(surf)
    if self.menu:
      if 100 < engine.get_time() - self.wait_time < 200:
        self.menu.draw(surf, flicker=True)
      else:
        self.menu.draw(surf)
    return surf