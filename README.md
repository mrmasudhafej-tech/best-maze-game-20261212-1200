# Lantern Hollow — best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/mrmasudhafej-tech/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/mrmasudhafej-tech/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Lantern Hollow is an original browser maze game that plays offline from static files. You are a lantern-keeper crossing three hand-seeded hedge mazes in the dark: your lantern lights only the corridors near you, while the sidebar map fills in as you explore. Find 3 ember keys hidden in dead ends to open the golden EXIT gate in each maze, dodge thorn patches (+8s) and a patrolling wisp that sends you back to the start (+10s), break one cracked wall per maze for a shortcut (+5s), and spend a lantern flare to reveal the whole maze for 3 seconds (+5s). Every run is timed and counted — steps, time, ember keys and explored percentage are always on screen. Mazes get bigger, thornier and faster across 3 levels. Keyboard (WASD/arrows, L, SPACE, M, R) and mouse (click a corridor cell to walk, click the on-screen buttons).

## Run it

```sh
python3 -m http.server 8000
# Open http://localhost:8000/game/index.html in a desktop browser
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun dossier builder. Screenshots in `screenshots/` are real renders of this game's own code in a browser (staged with `?shot=cover|play|gate|win`, which set real solver-derived game states with a fixed clock).

## Layout

- `game/index.html`, `game/styles.css` — page shell and styling
- `game/src/main.js` — boot, game loop, pointer handling, screenshot staging
- `game/src/gameState.js` — levels, movement, keys, gate, thorns, wisp, flare, scoring
- `game/src/mazeGenerator.js` — seeded recursive-backtracker mazes, solver, dead ends
- `game/src/rng.js` — deterministic seeded randomness and hashing
- `game/src/render.js` — canvas maze, lantern fog, minimap, HUD, overlays, buttons
- `game/src/input.js` — keyboard and mouse input
- `game/src/audio.js` — generated WebAudio sounds, no audio files
- `main.ts` — hand-in program; `vendor/makefun-game.ts` — the kit's dossier builder, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?ref=7ngxsk91&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
