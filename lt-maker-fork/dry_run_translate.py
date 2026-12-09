import json
import os
from pathlib import Path

PROJECT_DIR = r"C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\default.ltproj\game_data"
STRINGS = []

def extract_event_strings(cmd):
    results = []
    if cmd.startswith('speak;'):
        parts = cmd.split(';', 2)
        if len(parts) >= 3:
            for line in parts[2].split('|'):
                if line.strip():
                    results.append(('event_speak', line.strip()))
    elif any(cmd.startswith(p) for p in ['message;', 'popup;', 'prompt;', 'set_flag_text;']):
        parts = cmd.split(';', 1)
        if len(parts) >= 2 and parts[1].strip():
            results.append(('event_cmd', parts[1].strip()))
    return results

for subdir in ['units', 'items', 'skills', 'classes', 'events']:
    folder = Path(PROJECT_DIR) / subdir
    if not folder.exists(): continue
    for f in folder.glob('*.json'):
        with open(f, 'r', encoding='utf-8') as fh:
            data = json.load(fh)
        if not isinstance(data, list) or not data: continue
        obj = data[0]
        if subdir in ['units', 'items', 'skills', 'classes']:
            for field in ['name', 'desc']:
                if field in obj and obj[field] and isinstance(obj[field], str):
                    STRINGS.append((f'{subdir}_{field}', obj[field]))
        elif subdir == 'events':
            src = obj.get('_source', [])
            if isinstance(src, list):
                for cmd in src:
                    if isinstance(cmd, str):
                        STRINGS.extend(extract_event_strings(cmd))

print(f'Total strings to translate: {len(STRINGS)}')
print('\n=== FIRST 50 STRINGS ===')
for i, (typ, txt) in enumerate(STRINGS[:50]):
    print(f'{i+1:3d}. [{typ}] {txt[:80]}')