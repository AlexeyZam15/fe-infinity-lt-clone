// Курируемый список игровых UI-строк движка Lex Talionis.
// Ключ = точная английская строка, которую движок ищет через text_funcs.translate()
// (DB.translations / game_data/translations.json). Редакторские строки из base.pot
// сюда НЕ входят — они живут в gettext .po/.mo и в игре не используются.
export const ENGINE_UI_STRINGS: string[] = [
  // Титульный экран / главное меню
  "New Game", "Load Game", "Restart Level", "Continue", "Extras", "Options",
  "Credits", "Sound Room", "Achievements", "All Saves", "Overwrite", "Back", "Update",
  "press START", "Press START", "Press Start",
  "Starting a new game will remove suspend!",
  "Loading a game will remove suspend!",
  "Restarting a game will remove suspend!",
  "Press START to confirm targets.",
  // Сложность / режим
  "Normal", "Hard", "Lunatic", "Easy", "Classic", "Casual", "Fixed", "Random",
  "Difficulty", "Mode", "Permadeath", "Growths",
  // Внутриигровое меню опций
  "Unit", "Objective", "Suspend", "Save", "End", "Quit Game", "Quit_Game",
  "Turnwheel", "Rescue", "Take", "Drop", "Give", "Trade", "Talk", "Config",
  "Controls", "Get Input", "Get_Input",
  // Меню действий юнита
  "Item", "Wait", "Visit", "Armory", "Vendor", "Spells", "Attack", "Steal",
  "Shove", "Pair Up", "Swap", "Separate", "Transfer", "Seize", "Unlock", "Lockpick",
  // Магазин / конвой
  "Buy", "Sell", "Repair", "Convoy", "Supply", "Manage Items", "Optimize",
  "Use", "Equip", "Discard",
  // База / подготовка
  "Prep", "Base", "Supports", "Lore", "Records", "Record Book",
  "Save Game", "End Turn",
  // Общие кнопки
  "Yes", "No", "Confirm", "Cancel", "OK", "Resume", "Restart", "Quit", "Exit",
  "Return", "Close", "Delete", "Copy", "New", "Load",
  // Фазы / команды
  "Player Phase", "Enemy Phase", "Other Phase", "Ally Phase",
  "Player", "Enemy", "Other", "Ally", "Turn",
  // Исходы
  "Game Over", "Victory", "Defeat", "Chapter Complete", "Level Up",
  "Promotion", "Promote", "Class Change", "Feat Choice",
  // Цели
  "Defeat boss", "Party dies", "Defeat all enemies", "Survive", "Win", "Loss",
  // Статы / бой
  "HP", "Str", "Mag", "Skl", "Spd", "Lck", "Def", "Res", "Con", "Mov",
  "Atk", "Hit", "Crit", "Rng", "Avoid", "AS", "Rating", "Aid", "Trv", "Affin",
  "Ftg", "Lead", "Exp", "Level", "MANA", "GAUGE",
  "Turns", "MVP", "Total Turns", "Overall MVP", "Uses", "Stock", "Price",
  "K", "D", "H", "ON", "OFF", "Away", "Fatigued", "Ready!", "Varies", "Unlocked: ",
  // Типы оружия
  "Sword", "Lance", "Axe", "Bow", "Staff", "Light", "Anima", "Dark", "Weapon", "Rank",
  // nid'ы настроек (settings_menu переводит сырой nid, потом prettify)
  "unit_speed", "animation", "text_speed", "cursor_speed", "show_terrain",
  "show_objective", "display_hints", "confirm_end", "autoend_turn", "sound_volume",
  "music_volume", "hp_map_cull", "hp_map_team", "autocursor", "screen_size",
  "mouse", "talk_boop", "show_bounds", "grid_opacity", "keymap", "get_input",
  // Прочие подсказки
  "Are you sure?", "Loading...", "Saving...", "Saved.", "No save data.",
  "No suspend data.", "Do you want to save?", "Do you want to quit?",
  "Advantage", "Disadvantage", "Effective", "Immune", "Resist", "Weak",
  "Critical", "Miss", "Double", "Physical", "Magical", "Range", "Might",
  "Weight", "Durability", "Value", "Cost", "Equipped", "Inventory",
  "Support", "Bond", "Status", "Skills", "Items", "Equipment", "Shop",
  "Secret Shop", "Music Room", "Chapter", "Prologue", "Recruit", "Import",
  "Export", "Undo", "Goal",
];

// Жёсткие переводы коротких меток, которые рисуются поверх спрайтов фиксированной
// ширины (титульное меню, оверлей подтверждения). Машинный перевод тут даёт
// слишком длинные слова и текст вылезает за рамку — поэтому фиксируем вручную.
export const UI_TRANSLATION_OVERRIDES: Record<string, Record<string, string>> = {
  ru: {
    "New Game": "Новая игра",
    "Load Game": "Загрузить",
    "Restart Level": "Заново",
    "Continue": "Продолжить",
    "Extras": "Ещё",
    "Options": "Настройки",
    "Credits": "Авторы",
    "Sound Room": "Музыка",
    "Achievements": "Награды",
    "All Saves": "Сейвы",
    "Overwrite": "Заменить",
    "Back": "Назад",
    "Update": "Обновить",
    "press START": "НАЖМИТЕ СТАРТ",
    "Press START": "НАЖМИТЕ СТАРТ",
    "Press Start": "НАЖМИТЕ СТАРТ",
    "Yes": "Да",
    "No": "Нет",
    "OK": "ОК",
    "Cancel": "Отмена",
    "Confirm": "ОК",
    "Save": "Запись",
    "Load": "Загрузка",
    "Suspend": "Пауза",
    "End": "Конец",
    "Quit Game": "Выход",
    "Quit_Game": "Выход",
    "Unit": "Юнит",
    "Objective": "Цель",
    "Turnwheel": "Откат",
    "Item": "Вещи",
    "Wait": "Ждать",
    "Attack": "Атака",
    "Talk": "Говор",
    "Trade": "Обмен",
    "Buy": "Купить",
    "Sell": "Продать",
    "Repair": "Починка",
    "Convoy": "Склад",
    "Supply": "Склад",
    "ON": "ВКЛ",
    "OFF": "ВЫКЛ",
    "Away": "Вне",
    "Fatigued": "Устал",
    "Ready!": "Готов!",
  },
};