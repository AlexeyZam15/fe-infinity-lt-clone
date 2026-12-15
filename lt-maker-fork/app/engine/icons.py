import os

from app.utilities import utils

from app.constants import COLORKEY, PORTRAIT_WIDTH, PORTRAIT_HEIGHT
from app.data.resources.resources import RESOURCES
from app.data.database.database import DB

from app.engine.sprites import SPRITES
from app.engine.fonts import FONT
from app.engine import engine, skill_system, image_mods, unit_funcs

# ============================================================================
# PORTRAIT LOOKUP HARDENING
#
# 1) «Портрет подменился иконкой класса».
#    Каталог портретов строится по манифесту и требует валидный PNG; одна
#    отсутствующая/битая запись ломает загрузку, и get_portrait уходит в ветку
#    Generic class portrait. При отсутствии prefab мы ищем PNG прямо в
#    resources/portraits и РЕГИСТРИРУЕМ prefab на ходу.
#
#    🆕 Каталог может быть ПУСТЫМ — это и есть аварийный случай. Раньше путь к
#    resources/portraits выводился из первого prefab этого же каталога, поэтому
#    при пустом каталоге восстановление было невозможно (замкнутый круг).
#    Теперь путь выводится из ЛЮБОГО другого ресурсного каталога
#    (icons80/icons32/icons16/tilemaps/panoramas/music): у них full_path лежит в
#    .../resources/<kind>/..., значит sibling .../resources/portraits — наш.
#
# 2) «Мини-иконка вообще не показывается».
#    Чиби-слот (w-32, 16) у многих портретов пустой (однородный фон) — раньше
#    возвращался прозрачный квадрат. Пустой слот определяется через
#    get_bounding_rect и заменяется кропом головы из главного кадра.
#    Масштабирование — nearest (transform_scale): точные значения пикселей
#    сохраняются, COLORKEY остаётся точным, фон прозрачен.
# ============================================================================

_RECOVERED_PORTRAITS = {}
_PORTRAITS_DIR_CACHE = None

# Каталоги, из которых можно вывести .../resources/portraits, когда каталог
# портретов пуст. Порядок — от самых надёжных к экзотике.
_SIBLING_CATALOGS = ('icons80', 'icons32', 'icons16', 'tilemaps', 'panoramas', 'music')


def _dir_from_prefabs(catalog):
  try:
    for prefab in catalog:
      full_path = getattr(prefab, 'full_path', None)
      if full_path:
        return os.path.dirname(full_path)
  except Exception:
    pass
  return None


def _portraits_dir():
  """Каталог resources/portraits текущего проекта (кэшируется)."""
  global _PORTRAITS_DIR_CACHE
  if _PORTRAITS_DIR_CACHE and os.path.isdir(_PORTRAITS_DIR_CACHE):
    return _PORTRAITS_DIR_CACHE

  direct = _dir_from_prefabs(RESOURCES.portraits)
  if direct and os.path.isdir(direct):
    _PORTRAITS_DIR_CACHE = direct
    return direct

  for name in _SIBLING_CATALOGS:
    catalog = getattr(RESOURCES, name, None)
    if not catalog:
      continue
    kind_dir = _dir_from_prefabs(catalog)
    if not kind_dir:
      continue
    resources_dir = os.path.dirname(kind_dir)
    candidate = os.path.join(resources_dir, 'portraits')
    if os.path.isdir(candidate):
      _PORTRAITS_DIR_CACHE = candidate
      print("[icons] portraits dir recovered via %s: %s" % (name, candidate))
      return candidate
  return None


def _recover_portrait(nid):
  """
  PNG есть, а prefab нет (потерян из portraits.json / каталог не загрузился).
  Создаём prefab, прогоняем картинку через обычную нормализацию и кладём в
  каталог, чтобы дальше его видели и диалоги, и info-меню, и чиби.
  """
  if not nid:
    return None
  if nid in _RECOVERED_PORTRAITS:
    return _RECOVERED_PORTRAITS[nid]
  directory = _portraits_dir()
  if not directory:
    return None
  path = os.path.join(directory, nid + '.png')
  if not os.path.isfile(path):
    return None
  try:
    from app.data.resources.portraits import PortraitPrefab
    prefab = PortraitPrefab(nid, path)
    prefab.image = engine.image_load(path)
    if prefab.image is None:
      return None
    try:
      RESOURCES.portraits.append(prefab)
    except Exception:
      pass
    _RECOVERED_PORTRAITS[nid] = prefab
    print("[icons] recovered portrait '%s' from PNG (missing catalog entry)" % nid)
    return prefab
  except Exception as e:
    print("[icons] cannot recover portrait '%s': %s" % (nid, e))
    return None


def _resolve_portrait(nid):
  """prefab из каталога, либо восстановленный из PNG, либо None."""
  prefab = RESOURCES.portraits.get(nid) if nid else None
  if prefab:
    return prefab
  return _recover_portrait(nid)


def _ensure_image(prefab) -> bool:
  if prefab is None:
    return False
  try:
    if not prefab.image:
      prefab.image = engine.image_load(prefab.full_path)
    return prefab.image is not None
  except Exception as e:
    print("[icons] image load failed for '%s': %s" % (getattr(prefab, 'nid', '?'), e))
    return False


def _main_view(image):
  """
  Главный кадр как surface 96x80 с точным COLORKEY.
  Атлас 128x112 — кроп (0,0,96,80). Любой другой размер — вся картинка,
  вписанная nearest'ом (без дрейфа цвета, ключ остаётся точным).
  """
  w, h = image.get_width(), image.get_height()
  if (w, h) == (PORTRAIT_WIDTH, PORTRAIT_HEIGHT):
    view = engine.subsurface(image, (0, 0, 96, 80))
  elif w <= 96 and h <= 80:
    canvas = engine.create_simple_surface((96, 80))
    canvas.fill(COLORKEY)
    canvas.blit(image, ((96 - w) // 2, 80 - h))
    view = canvas
  else:
    factor = min(96.0 / w, 80.0 / h)
    tw = max(1, min(96, int(round(w * factor))))
    th = max(1, min(80, int(round(h * factor))))
    scaled = engine.transform_scale(image, (tw, th))
    canvas = engine.create_simple_surface((96, 80))
    canvas.fill(COLORKEY)
    canvas.blit(scaled, ((96 - tw) // 2, 80 - th))
    view = canvas
  view = view.convert()
  engine.set_colorkey(view, COLORKEY, rleaccel=True)
  return view


def _chibi_from_main(image):
  """Кроп головы из главного кадра → 32x32 nearest (фон остаётся точным ключом)."""
  main = _main_view(image)
  mw, mh = main.get_width(), main.get_height()
  bb = main.get_bounding_rect()
  side = min(48, mw, mh)
  if bb.width > 0 and bb.height > 0:
    cx, top = bb.centerx, bb.top
  else:
    cx, top = mw // 2, 0
  x = utils.clamp(cx - side // 2, 0, mw - side)
  y = utils.clamp(top, 0, mh - side)
  crop = engine.subsurface(main, (x, y, side, side))
  chibi = engine.transform_scale(crop, (32, 32)).convert()
  engine.set_colorkey(chibi, COLORKEY, rleaccel=True)
  return chibi


def _is_blank(surface) -> bool:
  try:
    bb = surface.get_bounding_rect()
    return bb.width <= 0 or bb.height <= 0
  except Exception:
    return True


def get_icon_by_name(name) -> engine.Surface:
  image, index = None, None
  for icon_sheet in RESOURCES.icons16:
    if icon_sheet.get_index(name):
      image = icon_sheet
      index = icon_sheet.get_index(name)
  if not image or not index:
    return None
  if not image.image:
    image.image = engine.image_load(image.full_path)
  x, y = index
  image = engine.subsurface(image.image, (x * 16, y * 16, 16, 16))
  image = image.convert()
  engine.set_colorkey(image, COLORKEY, rleaccel=True)
  return image


def get_icon_by_nid(nid, x, y) -> engine.Surface:
  image = RESOURCES.icons16.get(nid)
  if not image:
    return None
  if not image.image:
    image.image = engine.image_load(image.full_path)
  image = engine.subsurface(image.image, (x * 16, y * 16, 16, 16))
  image = image.convert()
  engine.set_colorkey(image, COLORKEY, rleaccel=True)
  return image


def get_icon(item) -> engine.Surface:
  if not item:
    return None
  image = RESOURCES.icons16.get(item.icon_nid)
  if not image:
    return None

  if not image.image:
    image.image = engine.image_load(image.full_path)
  image = engine.subsurface(image.image, (item.icon_index[0] * 16, item.icon_index[1] * 16, 16, 16))
  image = image.convert()
  engine.set_colorkey(image, COLORKEY, rleaccel=True)
  return image


def draw_item(surf, item, topleft, cooldown=False):
  image = get_icon(item)
  if not image:
    return None

  surf.blit(image, topleft)

  return surf


def draw_skill(surf, skill, topleft, compact=True, simple=False, grey=False):
  image = get_icon(skill)
  if not image:
    return None

  if grey:
    image = image_mods.make_gray_colorkey(image)

  surf.blit(image, topleft)
  if simple:
    return surf
  frac = skill_system.get_cooldown(skill)
  if frac is not None and frac < 1:
    cooldown_surf = SPRITES.get('icon_cooldown')
    index = utils.clamp(int(8 * frac), 0, 7)
    c = engine.subsurface(cooldown_surf, (16 * index, 0, 16, 16))
    surf.blit(c, topleft, None, engine.BLEND_RGB_MULT)

  if compact:
    pass
  else:
    text = skill_system.get_text(skill)
    if text is not None:
      FONT['text-blue'].blit(text, surf, (topleft[0] + 16, topleft[1]))

  return surf


def draw_icon_by_alias(surf, icon_alias, topleft):
  image = get_icon_by_name(icon_alias)
  if not image:
    return None
  surf.blit(image, topleft)
  return surf


def draw_weapon(surf, weapon_type, topleft, gray=False):
  w_type_obj = DB.weapons.get(weapon_type)
  if not w_type_obj:
    return surf
  image = RESOURCES.icons16.get(w_type_obj.icon_nid)
  if not image:
    return surf

  if not image.image:
    image.image = engine.image_load(image.full_path)
  image = engine.subsurface(image.image, (w_type_obj.icon_index[0] * 16, w_type_obj.icon_index[1] * 16, 16, 16))
  image = image.convert()
  engine.set_colorkey(image, COLORKEY, rleaccel=True)

  if gray:
    image = image_mods.make_gray(image.convert_alpha())

  surf.blit(image, topleft)
  return surf


def draw_faction(surf, faction, topleft):
  image = RESOURCES.icons32.get(faction.icon_nid)
  if not image:
    return surf

  if not image.image:
    image.image = engine.image_load(image.full_path)
  image = engine.subsurface(image.image, (faction.icon_index[0] * 32, faction.icon_index[1] * 32, 32, 32))
  image = image.convert()
  engine.set_colorkey(image, COLORKEY, rleaccel=True)

  surf.blit(image, topleft)
  return surf


def _class_portrait(unit):
  """Ветка дженерика: иконка класса 80x72 из icons80."""
  klass = DB.classes.get(unit.klass)
  if not klass:
    return None, 0
  image = RESOURCES.icons80.get(klass.icon_nid)
  if not image:
    return None, 0
  if not image.image:
    image.image = engine.image_load(image.full_path)
  image = engine.subsurface(image.image, (klass.icon_index[0] * 80, klass.icon_index[1] * 72, 80, 72))
  image = image.convert()
  engine.set_colorkey(image, COLORKEY, rleaccel=True)
  return image, 0


def get_portrait(unit) -> tuple:
  prefab = _resolve_portrait(getattr(unit, 'portrait_nid', None))
  if _ensure_image(prefab):
    try:
      offset = prefab.info_offset
      image = _main_view(prefab.image)
      return image, offset
    except Exception as e:
      print("[icons] main view failed for '%s': %s" % (prefab.nid, e))
  return _class_portrait(unit)


def get_portrait_from_nid(portrait_nid) -> tuple:
  prefab = _resolve_portrait(portrait_nid)
  if _ensure_image(prefab):
    try:
      image = _main_view(prefab.image)
      return image, prefab.info_offset
    except Exception as e:
      print("[icons] main view failed for '%s': %s" % (portrait_nid, e))
  return None, 0


def draw_portrait(surf, unit, topleft=None, bottomright=None):
  image, _ = get_portrait(unit)
  if not image:
    return None

  if topleft:
    surf.blit(image, topleft)
  elif bottomright:
    surf.blit(image, (bottomright[0] - image.get_width(), bottomright[1] - image.get_height()))
  return surf


def get_chibi(portrait):
  """
  Чиби 32x32. Пустой слот атласа больше не возвращает прозрачный квадрат —
  берём кроп головы из главного кадра.
  """
  if isinstance(portrait, str):
    portrait = _resolve_portrait(portrait)
  if not _ensure_image(portrait):
    return None
  image = portrait.image
  w, h = image.get_width(), image.get_height()
  if (w, h) == (PORTRAIT_WIDTH, PORTRAIT_HEIGHT):
    try:
      chibi = engine.subsurface(image, (w - 32, 16, 32, 32)).convert()
      engine.set_colorkey(chibi, COLORKEY, rleaccel=True)
      if not _is_blank(chibi):
        return chibi
    except Exception:
      pass
  try:
    return _chibi_from_main(image)
  except Exception as e:
    print("[icons] chibi fallback failed for '%s': %s" % (getattr(portrait, 'nid', '?'), e))
    return None


def draw_chibi(surf, nid, topleft=None, bottomright=None):
  portrait = _resolve_portrait(nid)
  if not portrait:
    return surf
  image = get_chibi(portrait)
  if not image:
    return surf

  if topleft:
    surf.blit(image, topleft)
  elif bottomright:
    surf.blit(image, (bottomright[0] - 32, bottomright[1] - 32))
  return surf


def draw_stat(surf, stat_nid, unit, topright, compact=False):
  if stat_nid not in DB.stats:
    FONT['text-yellow'].blit_right('--', surf, topright)
    return
  value = unit.stats.get(stat_nid, 0)
  bonus = unit.stat_bonus(stat_nid)
  subtle_bonus = unit.subtle_stat_bonus(stat_nid)
  max_stat = unit.get_stat_cap(stat_nid)
  if compact:
    if bonus > 0:
      typeface = FONT['text-green']
    elif bonus < 0:
      typeface = FONT['text-red']
    elif value >= max_stat:
      typeface = FONT['text-yellow']
    else:
      typeface = FONT['text-blue']
    typeface.blit_right(str(value + bonus), surf, topright)
  else:
    # Recalc these values for full display
    value = value + subtle_bonus
    bonus = bonus - subtle_bonus
    if value >= max_stat:
      FONT['text-yellow'].blit_right(str(value), surf, topright)
    else:
      FONT['text-blue'].blit_right(str(value), surf, topright)
    if bonus > 0:
      FONT['small-green'].blit("+%d" % bonus, surf, topright)
    elif bonus < 0:
      FONT['small-red'].blit(str(bonus), surf, topright)


def draw_growth(surf, stat_nid, unit, topright, compact=False):
  if stat_nid not in DB.stats:
    FONT['text-yellow'].blit_right('--', surf, topright)
    return
  value = unit_funcs.base_growth_rate(unit, stat_nid)
  bonus = unit_funcs.growth_rate(unit, stat_nid)
  bonus = bonus - value
  if compact:
    pass
  else:
    if bonus > 0:
      FONT['small-green'].blit("+%d" % bonus, surf, topright)
    elif bonus < 0:
      FONT['small-red'].blit(str(bonus), surf, topright)