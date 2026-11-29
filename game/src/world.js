// The yard itself: world state plus the build API every tool, challenge and
// screenshot scene shares. Nothing here touches the DOM, so the exact same
// world the player builds in also runs headless in the proof tests.

import { GRAVITIES, GROUND_Y, VIEW_H, VIEW_W } from './config.js';
import { boxVerts, makeBody, makeConstraint, resetIds, wedgeVerts } from './physics.js';
import { makeRng } from './random.js';

export function createWorld(seed) {
  resetIds();
  const world = {
    bodies: [],
    constraints: [],
    effects: [], // render-only: sparks, rings, shards (never affect the sim)
    gravity: GRAVITIES.earth.value,
    airDrag: 0.9995,
    stepCount: 0,
    rng: makeRng(seed),
    brokenGlass: 0,
  };
  addGround(world);
  return world;
}

export function addGround(world) {
  const ground = makeBody({
    kind: 'poly',
    verts: boxVerts(VIEW_W + 400, 200),
    x: VIEW_W / 2,
    y: GROUND_Y + 100 - (200 / 2 - (VIEW_H - GROUND_Y)) + (VIEW_H - GROUND_Y),
    material: 'stone',
    isStatic: true,
    label: 'ground',
  });
  // Place the slab so its top face sits exactly on GROUND_Y.
  ground.y = GROUND_Y + 100;
  world.bodies.push(ground);
  return ground;
}

function push(world, body) {
  body.bornStep = world.stepCount;
  world.bodies.push(body);
  return body;
}

export function spawnBox(world, x, y, w, h, material, options = {}) {
  return push(world, makeBody({ kind: 'poly', verts: boxVerts(w, h), x, y, material, angle: options.angle ?? 0, label: options.label ?? 'box', star: options.star ?? false }));
}

export function spawnBall(world, x, y, r, material, options = {}) {
  return push(world, makeBody({ kind: 'circle', r, x, y, material, label: options.label ?? 'ball', star: options.star ?? false }));
}

export function spawnPlank(world, x, y, length, material, options = {}) {
  return push(world, makeBody({ kind: 'poly', verts: boxVerts(length, 16), x, y, material, angle: options.angle ?? 0, label: options.label ?? 'plank' }));
}

export function spawnWedge(world, x, y, w, h, material, options = {}) {
  return push(world, makeBody({ kind: 'poly', verts: wedgeVerts(w, h), x, y, material, angle: options.angle ?? 0, label: options.label ?? 'wedge' }));
}

export function spawnStatic(world, x, y, w, h, options = {}) {
  return push(world, makeBody({ kind: 'poly', verts: boxVerts(w, h), x, y, material: options.material ?? 'stone', isStatic: true, angle: options.angle ?? 0, label: options.label ?? 'static' }));
}

export function spawnBomb(world, x, y) {
  const bomb = spawnBall(world, x, y, 17, 'metal', { label: 'bomb' });
  bomb.isBomb = true;
  return bomb;
}

export function addRope(world, a, b, options = {}) {
  const pa = options.pointA ?? { x: a.x, y: a.y };
  const pb = options.pointB ?? (b ? { x: b.x, y: b.y } : options.anchor);
  const length = options.length ?? Math.hypot(pb.x - pa.x, pb.y - pa.y);
  const c = makeConstraint({
    kind: options.kind ?? 'rope',
    a,
    b,
    anchorA: b ? null : options.anchor,
    localA: options.localA ?? { x: 0, y: 0 },
    localB: options.localB ?? { x: 0, y: 0 },
    length,
    stiffness: options.stiffness ?? 0.35,
  });
  world.constraints.push(c);
  return c;
}

export function addPin(world, body, anchor) {
  const c = makeConstraint({ kind: 'pin', a: body, b: null, anchorA: anchor, localA: { x: 0, y: 0 }, length: 0, angle0: body.angle });
  world.constraints.push(c);
  return c;
}

export function addSpring(world, a, b, options = {}) {
  const c = makeConstraint({
    kind: 'spring',
    a,
    b,
    localA: options.localA ?? { x: 0, y: 0 },
    localB: options.localB ?? { x: 0, y: 0 },
    length: options.length ?? Math.hypot(b.x - a.x, b.y - a.y),
    stiffness: options.stiffness ?? 0.25,
    damping: options.damping ?? 0.1,
  });
  world.constraints.push(c);
  return c;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.constraints = world.constraints.filter((c) => c.a !== body && c.b !== body);
}

export function clearDynamic(world) {
  const ground = world.bodies.filter((b) => b.isStatic);
  world.bodies = ground;
  world.constraints = [];
  world.effects = [];
}

export function bodyByLabel(world, label) {
  return world.bodies.find((b) => b.label === label);
}

/** Wake a sleeping body and anything resting on it gets woken by contact. */
export function nudge(world, body, vx, vy) {
  body.sleeping = false;
  body.sleepTimer = 0;
  body.vx += vx;
  body.vy += vy;
}
