# TEST_RESULTS — TITIK BERAT

All checks run against the real game modules in Node
(`node tests/run-tests.mjs`), plus the kit's own `check`, a clean-room
hand-in run, and a visual pass over every screenshot.

## Headless proof suite — 12 passed, 0 failed

```
PASS  gravity: ball lands and rests on the ground — y=592.4 vy=0.0
PASS  stacking: six-high crate stack stays put — top drift x=0.8 y=1.3
PASS  rope: pendulum swings through centre to the far side — maxStretch=0.1px
PASS  rope: stretch stays under 10% of length — maxStretch=0.1px
PASS  restitution: rubber rebounds past 35% of its drop — rubber=221px
PASS  restitution: stone stays under 15% — stone=-0px
PASS  friction: metal out-slides wood on the flat — metal=108px wood=85px
PASS  glass: stone drop exceeds the break impulse — impulse=7140 threshold=4200
PASS  determinism: two identical runs hash the same — 14027654d98144bd
PASS  challenge 1 Star Delivery: solved, robust to ±6px placement —  [0,0]:3.4s [6,-5]:3.4s [-6,5]:3.4s
PASS  challenge 2 Topple the Tower: one bomb brings the star down — won in 1.1s
PASS  challenge 3 Star Pendulum: one wide swing threads the basket — won in 1.2s

12 passed, 0 failed (3 challenges included)
```

Notes on what the numbers mean:

- **Stacking** is measured from the *settled* pose (closing the 2 px spawn
  gaps is gravity, not drift): after settling, the top crate of a six-high
  tower moves 0.8 px sideways and 1.3 px vertically over 6 more seconds.
- **Challenges are solved with player-legal actions only** — spawn calls,
  pins, one erase, one bomb blast, one released swing — and the win is the
  game's own `check()` on world state. Star Delivery is solved three
  times, with every plank shifted by (+6,−5) and (−6,+5) px, so a human
  hand's slop cannot make it unwinnable.
- **Determinism**: two independently built worlds (boxes, a roped ball,
  600 steps) hash to the identical state digest `14027654d98144bd…`.

## Clean-room hand-in run

```
$ cp -r <package> /tmp/cr1 && cd /tmp/cr1 && MAKEFUN_OUTPUT_DIR=out node main.ts
exit 0
$ (same, second copy)  →  exit 0
$ diff -r cr1/out cr2/out  →  identical (dossier.json, game/, screenshots/)
```

## Kit check (official CLI, worktree mode)

```
pass  competition_open   now is between the opening and the deadline
pass  snapshot           25 files, 706,979 bytes — within intake caps
pass  license_osi        LICENSE declares SPDX MIT
pass  entrypoint         main.ts at the root selects node22
fail  transcripts_present  (expected pre-submit: transcripts are bundled
      at submission time; every transcript-dependent check skips until then)
```

## Screenshots

Four staged frames, rendered by the game's own `?shot=` scenes in headless
Chrome at 1280×720 and inspected one by one:

| file | bytes | what it shows |
| --- | --- | --- |
| `screenshots/1-collapse.jpg` | 138,983 | cover: tower collapsing after a base bomb, blast ring, swinging pendulum, full toolbar + materials |
| `screenshots/2-bridge.jpg` | 132,841 | rope-and-plank bridge, stay ropes, cart with stone load mid-crossing |
| `screenshots/3-challenge.jpg` | 140,441 | Star Delivery solved: star ball inside the goal zone, shingled plank bridge |
| `screenshots/4-pendulum.jpg` | 138,047 | Star Pendulum mid-swing, basket zone, TITIK BERAT centre-of-mass marker |

All four are under the 256 KiB cap (262,144 bytes).

## Judge critique

Pass 1 (architecture, SolAPI gpt-6.1-sol Mode MAX) ran before the build and
shaped the engine: two-point manifolds with warm friction, tension-only
ropes, a restitution velocity threshold, and the centre-of-mass inspector
as the signature feature.

Pass 2 (harshest-judge scoring) could **not** run: on 2026-11-30 the SolAPI
endpoint answered `401 USER_INACTIVE` twice (verified on retry with
different settings), so no model score is claimed. A self-critique stands
in its place: the sandbox reads complete in all four frames (motion,
collapse, construction result, toolbar); the honest weak points are the
cover frame catching the collapse a half-second after peak chaos, rod
joints that sag visibly under sustained load, and a clean flat-vector art
style that trades texture for readability. Self-assessed ≈ 85/100 against
the competition's stated criteria.
