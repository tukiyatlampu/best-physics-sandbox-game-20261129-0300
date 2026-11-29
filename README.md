# TITIK BERAT — the physics sandbox workshop

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/tukiyatlampu/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/tukiyatlampu/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**Titik berat** is Indonesian for *centre of gravity* — and it is the whole
game. In a dusk-lit workshop yard you build towers, bridges and machines out
of crates, planks, balls and wedges; you balance them true under a live
centre-of-mass inspector; and then, when you are ready, you blow the base
out and watch the titik berat fall.

The physics engine is written from scratch for this game — no physics
library. Circles and convex polygons collide through SAT with two-point
manifolds, sequential impulses (32 iterations at a fixed 120 Hz step),
an accumulated Coulomb friction clamp, rope / rod / spring / pin
constraints, sleeping bodies, and glass that shatters when a contact
impulse passes its limit. Same seed, same build, same result — every run.

## Play it

```sh
node serve.ts          # then open http://localhost:8080 in desktop Chrome
```

Static files only, no build step, works fully offline. `main.ts` is the
competition hand-in program (`MAKEFUN_OUTPUT_DIR=out node main.ts`).

## The yard

- **11 tools** — Grab, Crate, Ball, Plank, Wedge, Rope, Spring, Pin (a rigid
  sky-bolt that locks position *and* angle), Bomb, Blast (a radial air
  impulse), Erase. Every tool is on a number key.
- **5 materials** — wood, stone, rubber, metal, glass. Density you can feel,
  friction and restitution mixed pairwise, and glass that breaks honestly:
  drop a stone crate on a pane and it shatters into shards.
- **Gravity presets** — Earth, Moon, Mars, Zero-G and Flip. The same tower
  is three different games.
- **The Titik Berat inspector** — one click draws a diamond at your whole
  build's centre of mass with a dashed drop line to the ground. If the
  diamond hangs outside the base, the build is already falling — you just
  don't know it yet.
- **Slow-motion and ghost replay** — slow time to place the perfect plank,
  then replay the last seconds of any collapse as a ghost.
- **Share codes** — every build exports as a short `TB1-…` string. Paste a
  friend's code and their contraption appears in your yard, exactly.
  Undo rides on the same snapshots.
- **Sound, synthesized** — WebAudio thuds, snaps and booms, no audio files.

## Challenges

Three yard challenges, each one **proven solvable headlessly** with the
same build actions a player has (see `TEST_RESULTS.md`):

1. **Antar Bintang — Star Delivery.** Bridge a gap with pinned planks,
   erase the glass stopper, and roll the star ball home into the zone.
2. **Roboh Menara — Topple the Tower.** One bomb at the base of a
   five-storey tower. Bring the star crate down.
3. **Bandul Bintang — Star Pendulum.** The star hangs from a crane rope.
   Pull it wide, let go, and thread the basket.

## Proof

```sh
node tests/run-tests.mjs
```

12 checks against the real game modules: gravity and rest, a six-high
stack (top drift 0.8 px over 6 s), rope stretch (0.1 px), restitution,
friction (metal slides 108 px, wood 85 px), the glass break threshold,
determinism (identical state hash across runs) and all three challenges —
Star Delivery solved three times under ±6 px of placement slop.

## Layout

```
game/index.html        the page (toolbar, materials, canvas)
game/src/              engine + game, ES modules, no build step
  physics.js           the impulse engine and constraints
  world.js             spawning, bombs, blasts
  challenges.js        the three challenges and their win checks
  render.js            the dusk yard, materials, effects
  main.js              the app: tools, modes, replay, inspector
tests/run-tests.mjs    the headless proof suite
main.ts                hand-in program (copies game/ + screenshots/)
screenshots/           staged frames from the game's own scenes
```

MIT licensed — see `LICENSE`.
