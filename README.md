[![make.fun · best-escape-room-game-20261221-1600](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/jarvis-yim/escape-room-game-20261221/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/jarvis-yim/escape-room-game-20261221/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)

# The Clockmaker's Vault

A one-room escape game. You wake locked in a clockmaker's vault at night:
one frame, three locks, and every clue hidden in plain sight. The frozen
wall clock and the circled calendar day spell the desk drawer's keypad code;
the screwdriver inside opens the vent, where a brass key glints; the three
symbols worked into the painting's sky turn the cabinet dials, yielding a
fuse and a torn note; power the door keypad, remember what the note said,
turn the brass key — and walk out into the dawn before the candle dies.

Every run is seeded: the clock time, the circled day, the drawer and door
codes, and the painted symbol sequence all change with `?seed=`, so the
room can be replayed and raced.

## Features

- One richly drawn room in a single frame: moonlit barred window, swinging
  pendulum clock, calendar, painting, bookshelf with a flickering candle,
  desk, vent, cabinet, fuse box and the triple-locked door
- Three chained locks — a 4-digit keypad, a 3-symbol dial lock, and a door
  with both a brass padlock and a powered keypad — plus an inventory you
  select and apply (screwdriver, brass key, fuse, readable torn note)
- Close-up panels for keypads, dials, the fuse box and examined clues
- Countdown timer, live score, lock pips, mistakes and hint costs; three
  difficulties (Easy 12:00 / Normal 9:00 / Hard 6:00, double score)
- Hints that point at the next step and pulse the right object
- Fully synthesized WebAudio: keypad beeps, dial turns, screws, unlock
  clunks, power hum, clock ticks, win/lose stingers — no audio files
- Seeded runs via `?seed=` and screenshot scenes via
  `?shot=cover|play|keypad|dials|end`

## Controls

- **Mouse / touch** — click objects to examine or use them; click an
  inventory item to hold it, then click where it belongs
- **Tab / arrow keys + Enter** — cycle and activate room hotspots
- **0–9, Backspace, Enter** — type on keypads
- **1–9** — select an inventory item · **H** — hint (costs score)
- **P / Esc** — pause / close panel · **M** — mute · **R** — restart
- **1 / 2 / 3** on the title screen — pick Easy / Normal / Hard

## Run it

```sh
node serve.ts            # then open http://localhost:8080
```

Or just open `game/index.html` in a desktop browser — the game is fully
static, makes no network requests, and needs no build step.

To produce the make.fun submission output locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell; `game/src/` holds `main.js` (room,
  puzzles, panels, HUD) and `audio.js` (synthesized sound)
- `main.ts` — copies `game/` + `screenshots/` to the output dir and writes
  `dossier.json` via the vendored library in `vendor/`
- `serve.ts` — tiny local static server for `game/`
- `shots.json` — the screenshot scenes used for `screenshots/`

MIT licensed; see `LICENSE`.
