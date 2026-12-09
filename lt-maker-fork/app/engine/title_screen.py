"""Title screen package.

This module re-exports every title-screen state class so that existing
callers (`state_machine.py`, event scripts, etc.) that do
    from app.engine import title_screen
    title_screen.TitleExtrasState
continue to work unchanged after the file was split into smaller modules.
"""

from app.engine.title_start_state import TitleStartState
from app.engine.title_main_state import TitleMainState
from app.engine.title_mode_state import TitleModeState
from app.engine.title_load_state import (
  TitleLoadState,
  TitleRestartState,
  TitleAllSavesState,
)
from app.engine.title_new_state import (
  build_new_game,
  TitleNewState,
  TitleNewChildState,
)
from app.engine.title_extras_state import TitleExtrasState
from app.engine.title_save_state import TitleSaveState, TitleWaitState

__all__ = [
  "TitleStartState",
  "TitleMainState",
  "TitleModeState",
  "TitleLoadState",
  "TitleRestartState",
  "TitleAllSavesState",
  "TitleNewState",
  "TitleNewChildState",
  "TitleExtrasState",
  "TitleSaveState",
  "TitleWaitState",
  "build_new_game",
]