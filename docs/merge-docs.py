# -*- coding: utf-8 -*-
"""
docs/merge-docs.py — склеивает docs/parts/*.md (01..05) в PROJECT_STRUCTURE.md (корень репо)
и открывает результат. Части без служебных шапок, порядок = сортировка имён,
поэтому склейка точная копия исходной документации. Дублей полного документа НЕТ.

Запуск:
    python docs/merge-docs.py                  # склеить + открыть
    python docs/merge-docs.py --no-open        # склеить без открытия
    python docs/merge-docs.py --source <path>  # + сверка round-trip с исходником
"""
import argparse
import glob
import os
import re
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
PARTS_DIR = os.path.join(BASE, "parts")
OUT_PATH = os.path.normpath(os.path.join(BASE, os.pardir, "PROJECT_STRUCTURE.md"))


def read_text(path):
    with open(path, "r", encoding="utf-8-sig", newline="") as f:
        return f.read()


def unwrap_outer_fence(text):
    """Снимает внешнюю обёртку ```markdown ... ``` если документ был вставлен в fence."""
    lines = re.split(r"(?<=\n)", text)
    if lines and lines[-1] == "":
        lines.pop()
    first = last = None
    for i, ln in enumerate(lines):
        if ln.strip():
            if first is None:
                first = i
            last = i
    if first is None:
        return text
    if re.match(r"^`{3,}", lines[first].lstrip()) and re.fullmatch(r"`{3,}", lines[last].strip()):
        return "".join(lines[first + 1:last])
    return text


def count_h2(text):
    n = 0
    in_fence = False
    fence_len = 0
    for ln in re.split(r"(?<=\n)", text):
        t = ln.lstrip()
        if not in_fence:
            m = re.match(r"^(`{3,}|~{3,})", t)
            if m:
                in_fence = True
                fence_len = len(m.group(1))
                continue
            if re.match(r"^##\s+", t):
                n += 1
        else:
            m = re.match(r"^(`{3,}|~{3,})\s*$", t)
            if m and len(m.group(1)) >= fence_len:
                in_fence = False
    return n


def main():
    ap = argparse.ArgumentParser(description="Glue docs/parts/*.md into PROJECT_STRUCTURE.md (repo root).")
    ap.add_argument("--source", help="исходный документ для сверки round-trip")
    ap.add_argument("--no-open", action="store_true", help="не открывать результат")
    ap.add_argument("--out", default=OUT_PATH, help="куда записать склейку (по умолчанию корень репо)")
    args = ap.parse_args()

    parts = sorted(glob.glob(os.path.join(PARTS_DIR, "*.md")))
    if not parts:
        print("[merge-docs] Нет частей в %s — сначала запусти docs/split-docs.ps1" % PARTS_DIR, file=sys.stderr)
        return 1

    chunks = []
    print("[merge-docs] Частей: %d" % len(parts))
    for p in parts:
        txt = read_text(p)
        chunks.append(txt)
        print("  %-34s %8d bytes  H2=%d" % (os.path.basename(p), len(txt.encode("utf-8")), count_h2(txt)))
    content = "".join(chunks)

    with open(args.out, "w", encoding="utf-8", newline="") as f:
        f.write(content)
    print("[merge-docs] Записано: %s (%d bytes, H2=%d)" % (args.out, len(content.encode("utf-8")), count_h2(content)))

    ok = True
    if args.source:
        src = unwrap_outer_fence(read_text(args.source))
        if src == content:
            print("[merge-docs] ROUND-TRIP: IDENTICAL (склейка == исходник)")
        else:
            ok = False
            print("[merge-docs] ROUND-TRIP: MISMATCH (source=%d chars, merged=%d chars)" % (len(src), len(content)))
            for i, (a, b) in enumerate(zip(src, content)):
                if a != b:
                    print("  первое расхождение @ %d: %r vs %r" % (i, a, b))
                    print("  source: ..." + src[max(0, i - 60):i + 60].replace("\n", "\\n") + "...")
                    print("  merged: ..." + content[max(0, i - 60):i + 60].replace("\n", "\\n") + "...")
                    break

    if not args.no_open:
        try:
            os.startfile(args.out)  # Windows
        except AttributeError:
            import subprocess
            opener = "open" if sys.platform == "darwin" else "xdg-open"
            subprocess.Popen([opener, args.out])
        except Exception as e:
            print("[merge-docs] Не удалось открыть файл: %s" % e, file=sys.stderr)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())