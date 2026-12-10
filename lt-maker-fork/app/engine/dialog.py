# C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\app\engine\dialog.py
# Facade after the dialog split (same pattern as title_screen.py).
# All implementation lives in dialog_shorthand / dialog_box / dialog_overlays /
# dialog_endings; this module re-exports the public API so existing imports
# (`from app.engine import dialog`, `from app.engine.dialog import Dialog, ...`)
# keep working unchanged.
from app.engine.dialog_shorthand import (
  MATCH_DIALOG_COMMAND_RE,
  process_dialog_shorthand,
)
from app.engine.dialog_box import (
  DialogState,
  Dialog,
  DynamicDialogWrapper,
)
from app.engine.dialog_overlays import (
  LocationCard,
  Credits,
)
from app.engine.dialog_endings import (
  Ending,
  PairedEnding,
)

__all__ = [
  'MATCH_DIALOG_COMMAND_RE',
  'process_dialog_shorthand',
  'DialogState',
  'Dialog',
  'DynamicDialogWrapper',
  'LocationCard',
  'Credits',
  'Ending',
  'PairedEnding',
]