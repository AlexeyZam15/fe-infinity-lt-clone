# FE Infinity LT — fork (Russian localization + engine tweaks)

A fork of [i-am-neon/fe-infinity-lt](https://github.com/i-am-neon/fe-infinity-lt) — an AI-powered
generator of Fire Emblem-style tactical RPGs built on the Lex Talionis engine.
Based on upstream v1.0.4 (August 2025), with 32 commits on top (December 2026).

- 🌐 **Original project:** <https://github.com/i-am-neon/fe-infinity-lt>
- 💬 **Discord:** <https://discord.gg/tAjZmzrPU7>

## ⚠️ Testing status: barely tested

This is an experimental fork — almost nothing has been tested at scale:

- **Localization** was tested only in **Russian**, and only on the **opening of a single
  prologue**. Other languages, later chapters, and long playthroughs are completely unverified.
- **Everything else listed below** was only checked on a small scale (a couple of generated
  games). No extensive testing was done — expect bugs, edge cases, and rough spots everywhere.

Use at your own risk. Bug reports and feedback are welcome on Discord.

## What's changed vs. upstream

- **Localization** — generation in any target language (`targetLanguage`); event translations are
  written directly into `_source` in events.json so the engine actually displays them (English
  canon kept in `_source_original`); engine UI translation (translations.json + curated menu
  strings); a Translate button for already-created games; content-aware EN/RU detection that
  self-heals inverted translation fields. *Tested only in Russian, only on the start of one
  prologue — see the warning above.*
- **Cyrillic in the engine** — automatic TTF fallback in `bmpfont.py` (Pixelify Sans) for glyphs
  missing from the bitmap atlas; size/baseline calibration (no more "dancing" letters); the title
  menu renders Cyrillic without merged "blobs".
- **Dialogs** — auto-pagination based on the real box width (waits only when the box is full,
  never mid-line); portrait boxes stretch almost full-width; left-side portraits are pinned to
  the screen edge from creation (no jump when a dialog opens); new built-in speak styles
  (hint, cinematic, narration, narration_top, clear).
- **New generation flow** — world creation is decoupled from the prologue (generated on demand);
  chapter concept flow: your own text → editable AI draft → re-draft with feedback → full
  generation; linear/non-linear chapter toggle (linear chapters no longer force an end-of-chapter
  choice).
- **Generation resilience** — game-creation checkpoints + Resume Creation; a disk cache for every
  individual LLM call plus a pending-chapter cache: "Try Again" resumes from where it failed
  instead of starting over from scratch.
- **Local LLM instead of Gemini** — an OpenAI-compatible proxy for both LLM and embeddings
  (configured via env); batched LLM calls (units, narrative, map+music, villager dialogs) —
  fewer tokens, faster.
- **Portraits match the game** — resolved via `units.json` + server-side 96×80 crop, so the site
  shows exactly what the engine shows; deterministic scoring before LLM portrait selection;
  orc/goblin portraits; generic units get class-icon faces (80×72).
- **Full unit roster** — Generic Forces (×N, class/faction/levels) and Other Units sections;
  expanded character cards (race, stats, weapon ranks E–S, death quote); hydration from the live
  `units.json` so Appearance no longer lags behind reassigned portraits.
- **Reliability fixes** — class validation against the project's `classes.json`; project
  auto-repair (`/repair-game`); the editor opens projects with zero chapters; embedded Python /
  PyQt5 fixes; the UI no longer freezes while the game or editor is running.
- **Monorepo & refactors** — `lt-maker-fork` is vendored into the repo (submodule removed);
  `dialog.py` and `title_screen.py` split into modules behind re-export facades (old imports keep
  working); architecture documented in [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) (in Russian).

## Running

Same as the [original](https://github.com/i-am-neon/fe-infinity-lt), with two differences:
`git submodule update` is not needed (the engine fork is already in the repo), and LLM/embeddings
go through a local OpenAI-compatible proxy (`EMBEDDING_BASE_URL`, default `http://127.0.0.1:5000/v1`).