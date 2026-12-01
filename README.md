[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/lopeprof-design/best-survival-game-20261130-2200-bot/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/lopeprof-design/best-survival-game-20261130-2200-bot/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Emberwood — Survive the Night

You are Ash, a forager alone in the wild. Gather wood, stone, berries and
fiber, build a campfire before dark — its light is the only thing the wolves
fear — raise spike walls, roast berries at the fire, and live through three
nights.

## Play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open
http://localhost:8080). No build step, no network.

- **WASD / arrows** — move
- **Click / Space** — swing the axe (chop trees, mine stone, pick berries, cut grass, drive off wolves)
- **1** — campfire (3 wood, 2 stone): light that keeps wolves away
- **2** — spike wall (4 wood): blocks wolves; they chew through it
- **3** — torch (1 wood, 1 fiber): light that follows you for 90 seconds
- **4** — roast 2 berries into 1 roasted berry, standing by a campfire
- **Q** — eat a berry · **E** — eat a roasted berry · **F** — feed the fire with 2 wood
- **P** — pause

Health falls when you starve or a wolf bites you; hunger falls all the time.
Eat to stay fed, stay by the fire when night falls, and survive 3 nights to
win.

## Screenshots

The four shots in `screenshots/` are real renders of this game's own code,
staged deterministically with `?shot=dawn|dusk|night|day2&seed=7` (see
`shots.json`): morning of day 1, dusk with the fire lit, night with wolves
circling the firelight, and a rainy morning on day 2.

## Entry

An entry for make.fun's [best survival game](https://make.fun/bounty/best-survival-game-20261130-2200)
bounty. `main.ts` copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored `makefun-game` library.
