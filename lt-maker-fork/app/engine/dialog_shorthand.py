# C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\app\engine\dialog_shorthand.py
# Part of the dialog.py split: text shorthand preprocessing.
import re

from app.utilities.str_utils import SHIFT_NEWLINE

MATCH_DIALOG_COMMAND_RE = re.compile("(\{[^\{]*?\})")


def process_dialog_shorthand(text: str) -> str:
  if not text:
    return text
  # special char: this is a unicode single-line break.
  # basically equivalent to {br}
  # the first char shouldn't be one of these
  if text[0] == SHIFT_NEWLINE:
    text = text[1:]
  text = text.replace(SHIFT_NEWLINE, "{sub_break}")  # sub break to distinguish it
  text = text.replace("\n", "{br}")
  text = text.replace("|", "{w}{br}")
  text = text.replace("{semicolon}", ";")
  text = text.replace("{lt}", "<").replace("{gt}", ">")
  text = text.replace("{lcb}", "{").replace("{rcb}", "}")
  return text