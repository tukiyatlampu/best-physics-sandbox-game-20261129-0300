// The screenshot director. Each ?shot= scene is built with the game's own
// build calls and stepped forward a fixed number of fixed steps, so the
// frame is one the real rules reach and the same frame on every run:
//   collapse  — the cover: a tower the moment a bomb takes its base out
//   bridge    — a rope-and-plank bridge with a cart crossing the gap
//   challenge — Star Delivery, solved, the ball rolling into the zone
//   pendulum  — the Star Pendulum mid-swing, balance inspector on

import { STEP } from './config.js';
import { stepWorld } from './physics.js';
import { addPin, addRope, bodyByLabel, createWorld, removeBody, spawnBall, spawnBox, spawnPlank, spawnStatic } from './world.js';
import { CHALLENGES, challengeById } from './challenges.js';
import { detonateBomb } from './tools.js';
import { spawnBomb } from './world.js';

function run(world, steps) {
  for (let i = 0; i < steps; i += 1) stepWorld(world, STEP, null);
}

function collapseScene() {
  const world = createWorld(7);
  // The doomed tower, six storeys, star crate on top.
  for (let level = 0; level < 6; level += 1) {
    const y = 612 - 24 - level * 48;
    if (level % 2 === 0) {
      spawnBox(world, 668, y, 46, 46, 'wood');
      spawnBox(world, 720, y, 46, 46, 'wood');
    } else {
      spawnBox(world, 694, y, 46, 46, 'stone');
    }
  }
  spawnPlank(world, 694, 612 - 6 * 48 - 8, 190, 'wood');
  spawnBox(world, 694, 612 - 6 * 48 - 38, 42, 42, 'wood', { star: true });
  // A survivor stack to the left, and the crane pendulum for depth.
  for (let level = 0; level < 4; level += 1) {
    spawnBox(world, 268, 612 - 24 - level * 48, 46, 46, level % 2 ? 'glass' : 'wood');
  }
  const bob = spawnBall(world, 120, 300, 20, 'metal');
  addRope(world, bob, null, { anchor: { x: 120, y: 96 }, length: 215 });
  bob.vx = 120;
  const bomb = spawnBomb(world, 622, 586);
  run(world, 260);
  detonateBomb(world, bomb);
  run(world, 52);
  return { world, banner: ['TITIK BERAT — the physics sandbox workshop', 'Build it tall. Balance it true. Then blow the base out and watch the titik berat fall.'] };
}

function bridgeScene() {
  const world = createWorld(11);
  spawnStatic(world, 150, 452, 300, 44, { label: 'cliff' });
  spawnStatic(world, 914, 452, 300, 44, { label: 'cliff' });
  // Four planks pinned seam-to-seam, ends pinned to the cliff lips.
  const planks = [];
  for (let i = 0; i < 4; i += 1) {
    planks.push(spawnPlank(world, 362 + i * 124, 452, 128, 'wood'));
  }
  addRope(world, planks[0], null, { kind: 'rod', anchor: { x: 300, y: 446 }, localA: { x: -62, y: 0 }, length: 0 });
  for (let i = 0; i < 3; i += 1) {
    addRope(world, planks[i], planks[i + 1], { kind: 'rod', localA: { x: 62, y: 0 }, localB: { x: -62, y: 0 }, length: 0 });
  }
  addRope(world, planks[3], null, { kind: 'rod', anchor: { x: 764, y: 446 }, localA: { x: 62, y: 0 }, length: 0 });
  // Stay ropes from the crane-side posts keep the sag honest.
  addRope(world, planks[1], null, { anchor: { x: 330, y: 300 }, localA: { x: 0, y: 0 }, length: 190 });
  addRope(world, planks[2], null, { anchor: { x: 734, y: 300 }, localA: { x: 0, y: 0 }, length: 190 });
  // The cart, mid-crossing, with its load.
  const deck = spawnPlank(world, 520, 408, 140, 'wood');
  const wheelA = spawnBall(world, 478, 434, 16, 'rubber');
  const wheelB = spawnBall(world, 562, 434, 16, 'rubber');
  addRope(world, deck, wheelA, { kind: 'rod', localA: { x: -44, y: 4 }, localB: { x: 0, y: 0 }, length: 22 });
  addRope(world, deck, wheelB, { kind: 'rod', localA: { x: 44, y: 4 }, localB: { x: 0, y: 0 }, length: 22 });
  spawnBox(world, 520, 378, 38, 38, 'stone');
  spawnBall(world, 130, 380, 22, 'rubber');
  run(world, 95); // caught early: the deck is working, not yet sagging
  return { world, banner: ['ROPE & PLANK BRIDGE', 'Four planks, six pins, two stay ropes — and a stone load testing every one of them.'] };
}

function challengeScene() {
  const world = createWorld(3);
  const challenge = challengeById('antar-bintang');
  challenge.build(world);
  // The reference solution, played with the player's own build calls:
  // two long planks shingled as a falling bridge and pinned where they
  // lie, then the glass stopper erased. (The headless proof solves it
  // exactly this way, robust to ±6px of placement slop.)
  for (const [x, y, len, angle] of [[438, 341, 260, 0.147], [655, 388, 220, 0.147]]) {
    const plank = spawnPlank(world, x, y, len, 'wood', { angle });
    addPin(world, plank, { x: plank.x, y: plank.y });
  }
  const stopper = bodyByLabel(world, 'stopper');
  run(world, 200);
  if (stopper) removeBody(world, stopper);
  run(world, 660);
  return {
    world,
    zone: challenge.zone,
    banner: [challenge.title, challenge.brief],
    mode: 'challenge',
  };
}

function pendulumScene() {
  const world = createWorld(5);
  const challenge = challengeById('bandul-bintang');
  challenge.build(world);
  const ball = bodyByLabel(world, 'star-ball');
  addRope(world, ball, null, { anchor: challenge.anchor, length: challenge.ropeLength });
  // A tidy stack and a spare bomb for the foreground.
  for (let level = 0; level < 4; level += 1) {
    spawnBox(world, 168, 612 - 24 - level * 48, 46, 46, level % 2 ? 'stone' : 'wood');
  }
  spawnBall(world, 880, 560, 26, 'rubber');
  spawnBox(world, 940, 580, 42, 42, 'glass');
  // Pulled wide to the left, as the hint teaches, and released.
  ball.x = 168;
  ball.y = 214;
  ball.vx = 0;
  ball.vy = 0;
  run(world, 96);
  return {
    world,
    zone: challenge.zone,
    banner: [challenge.title, 'Grab, pull wide, let go — the swing does the rest. The diamond marks the build\'s titik berat.'],
    balance: true,
    mode: 'challenge',
  };
}

export function buildShotScene(name, seed) {
  if (name === 'bridge') return bridgeScene();
  if (name === 'challenge') return challengeScene();
  if (name === 'pendulum') return pendulumScene();
  return collapseScene();
}
