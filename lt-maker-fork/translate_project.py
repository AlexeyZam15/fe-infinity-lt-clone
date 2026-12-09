import json
import os
import shutil
import sys
import urllib.request
import urllib.error
from pathlib import Path

# --- КОНФИГУРАЦИЯ ---
API_URL = "http://localhost:8000/translate-json"
TARGET_LANG = "ru"
MAX_BATCH_CHARS = 12000
TRANSLATABLE_FIELDS = {"name", "desc", "text", "summary", "info", "message", "description", "title", "flavor",
                       "flavour"}


def get_project_dir():
    if len(sys.argv) < 2:
        print("Использование: python translate_project.py <имя_папки_проекта>")
        sys.exit(1)
    proj_name = sys.argv[1]
    base_dir = Path(__file__).parent
    proj_dir = base_dir / proj_name
    if not proj_dir.exists():
        print(f"❌ Проект не найден: {proj_dir}")
        sys.exit(1)
    return proj_dir


def get_source_file(f: Path) -> Path:
    bak_file = f.with_suffix('.json.bak')
    return bak_file if bak_file.exists() else f


def setup_fonts(project_dir: Path):
    fonts_dir = project_dir / 'resources' / 'fonts'
    fonts_json = fonts_dir / 'fonts.json'
    if not fonts_dir.exists(): return
    src_font = Path(r'C:\Windows\Fonts\arial.ttf')
    if src_font.exists(): shutil.copy2(src_font, fonts_dir / 'CyrillicFont.ttf')
    if fonts_json.exists():
        with open(fonts_json, 'r', encoding='utf-8') as f:
            fonts = json.load(f)
        changed = False
        for font in fonts:
            if not font.get('fallback_ttf'):
                font['fallback_ttf'] = 'CyrillicFont.ttf'
                changed = True
        if changed:
            with open(fonts_json, 'w', encoding='utf-8') as f: json.dump(fonts, f, ensure_ascii=False, indent=2)


def load_cache(cache_file):
    if cache_file.exists():
        with open(cache_file, 'r', encoding='utf-8') as f: return json.load(f)
    return {}


def save_cache(cache_file, cache):
    with open(cache_file, 'w', encoding='utf-8') as f: json.dump(cache, f, ensure_ascii=False, indent=2)


def collect_strings_from_events(events_obj, strings):
    if not isinstance(events_obj, list): return
    for event in events_obj:
        if not isinstance(event, dict): continue
        src = event.get('_source', [])
        if not isinstance(src, list): continue
        for cmd in src:
            if not isinstance(cmd, str): continue
            if cmd.startswith('speak;'):
                parts = cmd.split(';', 2)
                if len(parts) >= 3 and parts[2].strip(): strings.add(parts[2].strip())
            elif any(cmd.startswith(p) for p in ['message;', 'popup;', 'prompt;', 'set_flag_text;', 'add_choice;']):
                parts = cmd.split(';', 1)
                if len(parts) >= 2 and parts[1].strip(): strings.add(parts[1].strip())


def rebuild_cmd(cmd, translation_map):
    if cmd.startswith('speak;'):
        parts = cmd.split(';', 2)
        if len(parts) >= 3:
            stripped = parts[2].strip()
            if stripped in translation_map: return parts[0] + ';' + parts[1] + ';' + translation_map[stripped]
    elif any(cmd.startswith(p) for p in ['message;', 'popup;', 'prompt;', 'set_flag_text;', 'add_choice;']):
        parts = cmd.split(';', 1)
        if len(parts) >= 2:
            stripped = parts[1].strip()
            if stripped in translation_map: return parts[0] + ';' + translation_map[stripped]
    return cmd


def collect_strings_from_obj(obj, strings):
    if isinstance(obj, dict):
        for key, value in obj.items():
            if key in TRANSLATABLE_FIELDS and isinstance(value, str) and value.strip():
                strings.add(value.strip())
            elif isinstance(value, (dict, list)):
                collect_strings_from_obj(value, strings)
    elif isinstance(obj, list):
        for item in obj: collect_strings_from_obj(item, strings)


def apply_translation_to_obj(obj, translation_map):
    changed = False
    if isinstance(obj, dict):
        for key in list(obj.keys()):
            value = obj[key]
            if key in TRANSLATABLE_FIELDS and isinstance(value, str):
                stripped = value.strip()
                if stripped in translation_map and translation_map[stripped] != value:
                    obj[key] = translation_map[stripped]
                    changed = True
            elif isinstance(value, (dict, list)):
                if apply_translation_to_obj(value, translation_map): changed = True
    elif isinstance(obj, list):
        for item in obj:
            if apply_translation_to_obj(item, translation_map): changed = True
    return changed


def apply_translation_to_events(events_obj, translation_map):
    if not isinstance(events_obj, list): return False
    changed = False
    for event in events_obj:
        if not isinstance(event, dict): continue
        src = event.get('_source')
        if not isinstance(src, list): continue
        for idx, cmd in enumerate(src):
            if not isinstance(cmd, str): continue
            new_cmd = rebuild_cmd(cmd, translation_map)
            if new_cmd != cmd:
                src[idx] = new_cmd
                changed = True
    return changed


def prepare_for_llm(text: str) -> str:
    """Заменяет | на пробел. LLM получит сплошной текст, переведет его
    с идеальной грамматикой и не вставит \n, которые ломают парсер API."""
    return text.replace('|', ' ').replace('  ', ' ').strip()


def apply_breaks(original: str, translated: str) -> str:
    """Берет сплошной грамматически верный перевод и аккуратно расставляет
    в нем | для переносов в игре, ориентируясь на пропорции оригинала."""
    orig_breaks = original.count('|')

    # Очищаем перевод от возможных мусорных \n и \r
    clean_text = translated.replace('\n', ' ').replace('\r', ' ').replace('|', ' ').replace('  ', ' ').strip()

    if orig_breaks == 0:
        return clean_text

    target_count = orig_breaks + 1
    total_len = len(clean_text)

    if target_count <= 1 or total_len == 0:
        return clean_text

    parts = []
    avg_len = total_len // target_count
    current_pos = 0

    for i in range(target_count):
        if i == target_count - 1:
            parts.append(clean_text[current_pos:].strip())
        else:
            end_pos = current_pos + avg_len
            # Ищем ближайший пробел, чтобы не рвать слова пополам
            space_pos = clean_text.rfind(' ', current_pos, end_pos + 20)
            if space_pos > current_pos:
                end_pos = space_pos
            parts.append(clean_text[current_pos:end_pos].strip())
            current_pos = end_pos + 1

    return '|'.join(p for p in parts if p)


def main():
    project_dir = get_project_dir()
    game_data = project_dir / 'game_data'
    cache_file = project_dir.parent / f"translation_cache_{project_dir.name}.json"

    print(f"=== Проект: {project_dir.name} ===")
    print("Настройка шрифтов...")
    setup_fonts(project_dir)

    print("Сбор строк (из оригинальных .bak файлов)...")
    cache = load_cache(cache_file)
    strings = set()

    if not game_data.exists():
        print("❌ game_data не найдена!")
        return

    for f in game_data.glob('*.json'):
        if f.name.endswith('.bak'): continue
        source_file = get_source_file(f)
        try:
            with open(source_file, 'r', encoding='utf-8') as fh:
                data = json.load(fh)
        except Exception as e:
            continue

        if f.stem == 'events': collect_strings_from_events(data, strings)
        collect_strings_from_obj(data, strings)

    strings = list(strings)
    print(f"Найдено {len(strings)} уникальных строк.")

    to_translate = [s for s in strings if s not in cache]
    if not to_translate:
        print("✅ Все строки уже переведены.")
        t_map = cache
    else:
        print(f"Перевожу {len(to_translate)} новых строк (сплошным текстом для сохранения грамматики)...")
        t_map = cache.copy()

        llm_strings = [prepare_for_llm(s) for s in to_translate]

        batches, orig_batches = [], []
        curr, curr_orig = [], []
        curr_len, curr_len_orig = 0, 0

        for s, orig_s in zip(llm_strings, to_translate):
            if curr_len + len(s) > MAX_BATCH_CHARS and curr:
                batches.append(curr)
                orig_batches.append(curr_orig)
                curr, curr_orig = [], []
                curr_len, curr_len_orig = 0, 0
            curr.append(s)
            curr_orig.append(orig_s)
            curr_len += len(s) + 10
            curr_len_orig += len(orig_s) + 10

        if curr:
            batches.append(curr)
            orig_batches.append(curr_orig)

        for i, (batch, orig_batch) in enumerate(zip(batches, orig_batches)):
            print(f"Батч {i + 1}/{len(batches)}...")
            try:
                payload = json.dumps({"strings": batch, "targetLanguage": TARGET_LANG}).encode('utf-8')
                req = urllib.request.Request(API_URL, data=payload, headers={'Content-Type': 'application/json'})
                with urllib.request.urlopen(req, timeout=180) as resp:
                    data = json.loads(resp.read().decode('utf-8'))
                if data.get("success"):
                    for orig, trans in zip(orig_batch, data["translations"]):
                        final_trans = apply_breaks(orig, trans)
                        cache[orig] = final_trans
                        t_map[orig] = final_trans
                    save_cache(cache_file, cache)
            except Exception as e:
                print(f"Ошибка API: {e}")
                save_cache(cache_file, cache)
                break

    print("Применение переводов...")
    updated = 0
    for f in game_data.glob('*.json'):
        if f.name.endswith('.bak'): continue
        source_file = get_source_file(f)
        try:
            with open(source_file, 'r', encoding='utf-8') as fh:
                data = json.load(fh)
        except Exception as e:
            continue

        changed = False
        if f.stem == 'events':
            if apply_translation_to_events(data, t_map): changed = True
        if apply_translation_to_obj(data, t_map): changed = True

        if changed:
            bak = f.with_suffix('.json.bak')
            if not bak.exists(): shutil.copy2(f, bak)
            with open(f, 'w', encoding='utf-8') as fh:
                json.dump(data, fh, ensure_ascii=False, indent=4)
            print(f"Обновлен {f.name}")
            updated += 1

    print(f"✅ Готово. Обновлено файлов: {updated}")


if __name__ == "__main__":
    main()