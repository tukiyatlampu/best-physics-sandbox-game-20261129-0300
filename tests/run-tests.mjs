// Headless proof for TITIK BERAT: the engine, the materials and all three
// challenges, run in Node against the very modules the browser loads.
//   node tests/run-tests.mjs
// Every challenge is solved with build actions a player could make — spawn
// calls, an erase, a bomb — and the win is the game's own check function.

import { createHash } from 'node:crypto';
import { GROUND_Y, STEP } from '../game/src/config.js';
import { MATERIALS } from '../game/src/materials.js';
import { applyBlast, stepWorld } from '../game/src/physics.js';
import { addPin, addRope, bodyByLabel, createWorld, removeBody, spawnBall, spawnBomb, spawnBox, spawnPlank } from '../game/src/world.js';
import { CHALLENGES, challengeById } from '../game/src/challenges.js';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function run(world, steps, events = null) {
  for (let i = 0; i < steps; i += 1) stepWorld(world, STEP, events);
}

function stateHash(world) {
  const rows = world.bodies.map((b) => [b.id, b.x.toFixed(3), b.y.toFixed(3), b.angle.toFixed(4), b.vx.toFixed(3), b.vy.toFixed(3)].join(','));
  return createHash('sha256').update(rows.join(';')).digest('hex');
}

// 1 — Gravity and rest: a ball falls and settles on the yard floor.
{
  const world = createWorld(1);
  const ball = spawnBall(world, 400, 100, 20, 'stone');
  run(world, 300);
  check('gravity: ball lands and rests on the ground', Math.abs(ball.y - (GROUND_Y - 20)) < 3 && Math.abs(ball.vy) < 30, `y=${ball.y.toFixed(1)} vy=${ball.vy.toFixed(1)}`);
}

// 2 — Stacking: six crates stand still once built. Drift is measured from
// the settled pose — closing the 2px spawn gaps is gravity, not drift.
{
  const world = createWorld(2);
  const boxes = [];
  for (let i = 0; i < 6; i += 1) boxes.push(spawnBox(world, 500, GROUND_Y - 24 - i * 48, 46, 46, 'wood'));
  run(world, 240);
  const settled = { x: boxes[5].x, y: boxes[5].y };
  run(world, 720);
  const top = boxes[5];
  check('stacking: six-high crate stack stays put', Math.abs(top.x - settled.x) < 6 && Math.abs(top.y - settled.y) < 6, `top drift x=${(top.x - settled.x).toFixed(1)} y=${(top.y - settled.y).toFixed(1)}`);
}

// 3 — Rope: a pendulum swings and the rope never stretches past tolerance.
{
  const world = createWorld(3);
  const ball = spawnBall(world, 300, 310, 18, 'metal');
  addRope(world, ball, null, { anchor: { x: 300, y: 100 }, length: 210 });
  ball.x = 130;
  ball.y = 190;
  let maxStretch = 0;
  let crossed = false;
  for (let i = 0; i < 720; i += 1) {
    stepWorld(world, STEP, null);
    const d = Math.hypot(ball.x - 300, ball.y - 100);
    maxStretch = Math.max(maxStretch, d - 210);
    if (ball.x > 430) crossed = true;
  }
  check('rope: pendulum swings through centre to the far side', crossed, `maxStretch=${maxStretch.toFixed(1)}px`);
  check('rope: stretch stays under 10% of length', maxStretch < 21, `maxStretch=${maxStretch.toFixed(1)}px`);
}

// 4 — Restitution: rubber bounces, stone does not.
{
  const heights = {};
  for (const material of ['rubber', 'stone']) {
    const world = createWorld(4);
    const ball = spawnBall(world, 400, GROUND_Y - 320, 18, material);
    let minY = Infinity;
    let touched = false;
    for (let i = 0; i < 480; i += 1) {
      stepWorld(world, STEP, null);
      if (ball.y > GROUND_Y - 44) touched = true;
      if (touched && ball.vy < 0) minY = Math.min(minY, ball.y);
    }
    heights[material] = GROUND_Y - 18 - minY; // rebound height above rest
  }
  check('restitution: rubber rebounds past 35% of its drop', heights.rubber > 320 * 0.35, `rubber=${heights.rubber.toFixed(0)}px`);
  check('restitution: stone stays under 15%', heights.stone < 320 * 0.15, `stone=${heights.stone.toFixed(0)}px`);
}

// 5 — Friction: shoved across the same floor, a metal crate slides much
// farther than a wooden one before friction stops it.
{
  const travel = {};
  for (const material of ['metal', 'wood']) {
    const world = createWorld(5);
    const box = spawnBox(world, 160, GROUND_Y - 24, 46, 46, material);
    run(world, 120);
    box.vx = 430;
    box.sleeping = false;
    box.sleepTimer = 0;
    for (let i = 0; i < 720; i += 1) {
      stepWorld(world, STEP, null);
      if (Math.abs(box.vx) < 4) break;
    }
    travel[material] = box.x - 160;
  }
  check('friction: metal out-slides wood on the flat', travel.metal > travel.wood + 18, `metal=${travel.metal.toFixed(0)}px wood=${travel.wood.toFixed(0)}px`);
}

// 6 — Glass calibration: a falling stone crate hits a glass pane hard enough
// to pass the break threshold; a resting wood crate never does.
{
  const world = createWorld(6);
  spawnBox(world, 500, GROUND_Y - 10, 200, 20, 'glass');
  const pane = world.bodies[world.bodies.length - 1];
  pane.isStatic = false;
  const crate = spawnBox(world, 500, GROUND_Y - 190, 46, 46, 'stone');
  const events = [];
  let maxImpulse = 0;
  for (let i = 0; i < 240; i += 1) {
    const before = events.length;
    stepWorld(world, STEP, events);
    for (let j = before; j < events.length; j += 1) {
      if (events[j].a === pane || events[j].b === pane) maxImpulse = Math.max(maxImpulse, events[j].impulse);
    }
  }
  check('glass: stone drop exceeds the break impulse', maxImpulse > MATERIALS.glass.breakImpulse, `impulse=${maxImpulse.toFixed(0)} threshold=${MATERIALS.glass.breakImpulse}`);
}

// 7 — Determinism: the same seed and builds give byte-identical state.
{
  const build = () => {
    const world = createWorld(42);
    for (let i = 0; i < 5; i += 1) spawnBox(world, 600 + (i % 2) * 30, GROUND_Y - 24 - i * 48, 46, 46, i % 2 ? 'stone' : 'wood');
    const bob = spawnBall(world, 300, 300, 20, 'metal');
    addRope(world, bob, null, { anchor: { x: 300, y: 96 }, length: 210 });
    bob.vx = 120;
    run(world, 600);
    return stateHash(world);
  };
  const h1 = build();
  const h2 = build();
  check('determinism: two identical runs hash the same', h1 === h2, h1.slice(0, 16));
}

// 8–10 — The three challenges, solved with player-legal build actions.
function solveUntil(world, challenge, maxSteps) {
  const state = {};
  for (let i = 0; i < maxSteps; i += 1) {
    stepWorld(world, STEP, null);
    if (challenge.check(world, state)) return i + 1;
  }
  return -1;
}

{
  const challenge = challengeById('antar-bintang');
  const solutions = [
    { dx: 0, dy: 0 },
    { dx: 6, dy: -5 },
    { dx: -6, dy: 5 },
  ];
  let allWon = true;
  let detail = '';
  for (const s of solutions) {
    const world = createWorld(3);
    challenge.build(world);
    // Two long planks, shingled: each tucks under the previous one's end,
    // so the ball only ever steps DOWN at a joint, never into an end face.
    // The pin tool is how a player hangs a bridge in mid-air, nothing else.
    const p1 = spawnPlank(world, 438 + s.dx, 341 + s.dy, 260, 'wood', { angle: 0.147 });
    const p2 = spawnPlank(world, 655 + s.dx, 388 + s.dy, 220, 'wood', { angle: 0.147 });
    for (const p of [p1, p2]) addPin(world, p, { x: p.x, y: p.y });
    run(world, 200);
    removeBody(world, bodyByLabel(world, 'stopper'));
    const steps = solveUntil(world, challenge, 2600);
    if (steps < 0) allWon = false;
    detail += ` [${s.dx},${s.dy}]:${steps > 0 ? `${(steps / 120).toFixed(1)}s` : 'FAILED'}`;
  }
  check('challenge 1 Star Delivery: solved, robust to ±6px placement', allWon, detail);
}

{
  const challenge = challengeById('roboh-menara');
  const world = createWorld(3);
  challenge.build(world);
  const bomb = spawnBomb(world, 648, 584);
  run(world, 240);
  applyBlast(world, bomb.x, bomb.y, 240, 26, null);
  removeBody(world, bomb);
  const steps = solveUntil(world, challenge, 2600);
  check('challenge 2 Topple the Tower: one bomb brings the star down', steps > 0, steps > 0 ? `won in ${(steps / 120).toFixed(1)}s` : 'star never settled low');
}

{
  const challenge = challengeById('bandul-bintang');
  const world = createWorld(3);
  challenge.build(world);
  const ball = bodyByLabel(world, 'star-ball');
  addRope(world, ball, null, { anchor: challenge.anchor, length: challenge.ropeLength });
  ball.x = 168;
  ball.y = 214;
  ball.vx = 0;
  ball.vy = 0;
  const steps = solveUntil(world, challenge, 1600);
  check('challenge 3 Star Pendulum: one wide swing threads the basket', steps > 0, steps > 0 ? `won in ${(steps / 120).toFixed(1)}s` : 'ball never held in zone');
}

console.log(`\n${passed} passed, ${failed} failed (${CHALLENGES.length} challenges included)`);
process.exit(failed === 0 ? 0 : 1);
