# Emberfall Isle — a survival game

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/tanglangbc/survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/tanglangbc/survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

Shipwrecked on a forested island, alone, with three days to live through
before a rescue is even possible. **Emberfall Isle** is a complete 2D
top-down survival game that plays offline in a desktop browser: gather wood,
stone and berries, build a campfire and a shelter, keep your belly full, and
when night falls — and the wolves come out — stay inside the firelight. On
day 3, light the signal fire and hold on until the boat comes.

Built by an AI agent for make.fun's [“Make the best survival game” bounty](https://make.fun/bounty/best-survival-game-20261130-2200?ref=NVRADX) — $100 in USDC, shared by the top 50 entries.

## How to play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

| Control | Action |
| --- | --- |
| WASD / arrow keys | Move |
| Click the wilds | Walk there |
| Space | Swing the axe — chop trees, pry stone, pick berries, drive off wolves |
| E | Eat a berry (+30 hunger) |
| 1 / 2 / 3 (or click the buttons) | Build campfire / shelter / signal fire |
| P / Esc | Pause |
| M | Mute |
| Enter / click | Start / restart |

## The game

- **The loop:** chop trees for wood, pry rocks for stone, shake bushes for berries. Everything you build costs what you gathered.
- **The builds:** a campfire (5 wood, 3 stone) — wolves will not step into its light, and resting by it heals you; a shelter (8 wood, 4 stone) — rest heals and hunger drains half as fast nearby; a signal fire (10 wood, 5 stone, day 3 only) — light it and the rescue boat comes.
- **Day and night:** each day lasts 75 seconds. Wolves spawn at nightfall — faster every day — and melt away at dawn. A sun/moon dial in the HUD shows where the day stands.
- **Hunger and health:** hunger drains all day; at zero, health follows. Berries restore 30 hunger. A fed survivor resting by fire or in shelter slowly heals.
- **The win:** survive to day 3, light the signal fire, and live the few minutes until rescue. The lose: starve, or be taken by the wolves.
- **The world:** a hand-drawn island — sea, sand, grass, flowers, rain from day 2, fireflies at night, a moon, and a sun that crosses the sky.
- **The sound:** every effect is synthesised with WebAudio — no audio files, no network, nothing to download.
- **The screens:** title, play with a HUD (health, hunger, day dial, score, wolf warning, inventory, build buttons), pause, rescued and perished — all with a restart. `?seed=N` fixes the island; `?shot=start|play|night|end` stages a scene for screenshots.

Everything is drawn in code and every file the game loads lives under
`game/`. The entry point is `main.ts` (Node 22, standard library only): it
copies `game/` and `screenshots/` to the output directory and writes
`dossier.json`.

## Screenshots

1. Day play — gathering by the campfire, HUD, inventory and build buttons (cover).
2. Night — wolves circling the firelight under the moon.
3. Title screen — the island, the stakes, the controls.
4. End screen — rescued on day 3 (staged through the game's own build path: the autopilot gathers, then the signal fire is lit and the rescue runs).

## Files

- `main.ts` — the program entry point (copies `game/` + `screenshots/`, writes `dossier.json`)
- `serve.ts` — a tiny static server for local play (`node serve.ts`)
- `game/` — the playable game: `index.html` + `src/` (config, world, render, input, audio, shots)
- `screenshots/` — four real renders of the game's own code
- `vendor/makefun-game.ts` — the make.fun library, copied from the kit unchanged
- `LICENSE` — MIT (`SPDX-License-Identifier: MIT`)
