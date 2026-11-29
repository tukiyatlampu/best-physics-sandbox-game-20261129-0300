// TITIK BERAT's engine: a small impulse rigid-body solver written for this
// yard. Bodies are circles or convex polygons (boxes, planks and wedges are
// all polygons), contacts come from SAT, and one sequential-impulse loop with
// warm friction, restitution and sleeping keeps stacks calm and hits honest.
// Constraints (rope, rod, spring, pin) ride in the same loop, so a rope
// bridge and a pendulum are solved with the contacts, not after them.

import { MATERIALS, mixFriction, mixRestitution } from './materials.js';
import { POSITION_PERCENT, SLEEP_SPEED_SQ, SLEEP_TIME, SLOP, SOLVER_ITERATIONS } from './config.js';

let nextBodyId = 1;
let nextConstraintId = 1;

export function resetIds() {
  nextBodyId = 1;
  nextConstraintId = 1;
}

function polygonInertia(mass, verts) {
  // Standard convex-polygon inertia about its centroid.
  let num = 0;
  let den = 0;
  for (let i = 0; i < verts.length; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const cross = a.x * b.y - b.x * a.y;
    num += cross * (a.x * b.x + a.x * a.x + a.y * b.y + a.y * a.y + b.x * b.x + b.y * b.y);
    den += cross;
  }
  // I = (mass / 6) * (Σ cross·(a·a + a·b + b·b)) / (Σ cross) — checked
  // against a square: it returns mass·(w² + h²)/12 exactly.
  return (mass / 6) * (num / (den || 1));
}

export function makeBody(options) {
  const material = MATERIALS[options.material ?? 'wood'];
  const body = {
    id: nextBodyId,
    kind: options.kind, // 'circle' | 'poly'
    x: options.x,
    y: options.y,
    angle: options.angle ?? 0,
    vx: 0,
    vy: 0,
    va: 0,
    r: options.r ?? 0,
    verts: options.verts ?? null, // local, centroid-centred for polys
    material: options.material ?? 'wood',
    isStatic: options.isStatic ?? false,
    isSensor: options.isSensor ?? false,
    label: options.label ?? '',
    star: options.star ?? false,
    sleeping: false,
    sleepTimer: 0,
    grabbed: false,
    bornStep: 0,
  };
  nextBodyId += 1;
  let area;
  if (body.kind === 'circle') area = Math.PI * body.r * body.r;
  else {
    area = 0;
    for (let i = 0; i < body.verts.length; i += 1) {
      const a = body.verts[i];
      const b = body.verts[(i + 1) % body.verts.length];
      area += a.x * b.y - b.x * a.y;
    }
    area = Math.abs(area) / 2;
  }
  const mass = body.isStatic ? 0 : Math.max(0.05, material.density * area * 0.01);
  body.mass = mass;
  body.invMass = body.isStatic ? 0 : 1 / mass;
  const inertia = body.kind === 'circle' ? 0.5 * mass * body.r * body.r : Math.max(1, polygonInertia(mass, body.verts));
  body.inertia = inertia;
  body.invInertia = body.isStatic ? 0 : 1 / inertia;
  return body;
}

export function boxVerts(w, h) {
  const hw = w / 2;
  const hh = h / 2;
  return [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ];
}

export function wedgeVerts(w, h) {
  // Right triangle: flat base, flat back, long slope — a ramp you can roll up.
  const hw = w / 2;
  const hh = h / 2;
  return [
    { x: -hw, y: hh },
    { x: hw, y: hh },
    { x: hw, y: -hh },
  ];
}

export function worldVerts(body) {
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  return body.verts.map((v) => ({
    x: body.x + v.x * cos - v.y * sin,
    y: body.y + v.x * sin + v.y * cos,
  }));
}

export function bodyAabb(body) {
  if (body.kind === 'circle') {
    return { minX: body.x - body.r, minY: body.y - body.r, maxX: body.x + body.r, maxY: body.y + body.r };
  }
  const verts = worldVerts(body);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const v of verts) {
    if (v.x < minX) minX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.x > maxX) maxX = v.x;
    if (v.y > maxY) maxY = v.y;
  }
  return { minX, minY, maxX, maxY };
}

function aabbOverlap(a, b) {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

// ---- narrow phase -------------------------------------------------------

function circleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return null;
  const d = Math.sqrt(d2) || 0.0001;
  return { nx: dx / d, ny: dy / d, depth: rr - d, px: a.x + (dx / d) * a.r, py: a.y + (dy / d) * a.r };
}

function circlePoly(circle, poly, flip) {
  const verts = worldVerts(poly);
  // Closest point on each edge; track the deepest axis through the centre.
  let best = null;
  let maxSep = -Infinity;
  let bestAxis = null;
  for (let i = 0; i < verts.length; i += 1) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    let nx = -ey;
    let ny = ex;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    // Outward normal for CCW winding in screen space (y down): pick the side away from centroid.
    const mx = (p.x + q.x) / 2 - poly.x;
    const my = (p.y + q.y) / 2 - poly.y;
    if (nx * mx + ny * my < 0) {
      nx = -nx;
      ny = -ny;
    }
    const sep = (circle.x - p.x) * nx + (circle.y - p.y) * ny;
    if (sep > maxSep) {
      maxSep = sep;
      bestAxis = { nx, ny, sep };
    }
    if (sep > circle.r) return null;
  }
  // Axis from the closest vertex to the centre can separate when centre is outside a corner.
  let closest = null;
  let closestD2 = Infinity;
  for (const v of verts) {
    const dx = circle.x - v.x;
    const dy = circle.y - v.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < closestD2) {
      closestD2 = d2;
      closest = v;
    }
  }
  const cd = Math.sqrt(closestD2) || 0.0001;
  const vnx = (circle.x - closest.x) / cd;
  const vny = (circle.y - closest.y) / cd;
  const vSep = cd;
  let useAxis;
  if (bestAxis.sep > 0 && vSep < bestAxis.sep + circle.r && cd < circle.r) {
    // Centre outside near a corner: the vertex axis is the true separator.
    if (vnx * bestAxis.nx + vny * bestAxis.ny > 0 && cd <= circle.r) {
      useAxis = { nx: vnx, ny: vny, depth: circle.r - cd, px: closest.x, py: closest.y };
      best = useAxis;
    }
  }
  if (!best) {
    const depth = circle.r - bestAxis.sep;
    if (depth <= 0) return null;
    best = {
      nx: bestAxis.nx,
      ny: bestAxis.ny,
      depth,
      px: circle.x - bestAxis.nx * circle.r,
      py: circle.y - bestAxis.ny * circle.r,
    };
  }
  if (flip) {
    best.nx = -best.nx;
    best.ny = -best.ny;
  }
  return best;
}

function polyPoly(a, b) {
  const va = worldVerts(a);
  const vb = worldVerts(b);
  let minDepth = Infinity;
  let bestAxis = null;
  let bestPoint = null;
  for (const [verts, other] of [[va, vb], [vb, va]]) {
    for (let i = 0; i < verts.length; i += 1) {
      const p = verts[i];
      const q = verts[(i + 1) % verts.length];
      let nx = -(q.y - p.y);
      let ny = q.x - p.x;
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      let minA = Infinity;
      let maxA = -Infinity;
      let minB = Infinity;
      let maxB = -Infinity;
      for (const v of verts) {
        const d = v.x * nx + v.y * ny;
        if (d < minA) minA = d;
        if (d > maxA) maxA = d;
      }
      let deepest = null;
      for (const v of other) {
        const d = v.x * nx + v.y * ny;
        if (d < minB) minB = d;
        if (d > maxB) maxB = d;
        if (deepest === null || d < deepest.d) deepest = { v, d };
      }
      const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (overlap <= 0) return null;
      if (overlap < minDepth) {
        minDepth = overlap;
        bestAxis = { nx, ny };
        bestPoint = deepest.v;
      }
    }
  }
  // Orient the axis from a toward b.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (bestAxis.nx * dx + bestAxis.ny * dy < 0) {
    bestAxis.nx = -bestAxis.nx;
    bestAxis.ny = -bestAxis.ny;
  }
  return { nx: bestAxis.nx, ny: bestAxis.ny, depth: minDepth, px: bestPoint.x, py: bestPoint.y };
}

export function collide(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') return circleCircle(a, b);
  if (a.kind === 'circle' && b.kind === 'poly') return circlePoly(a, b, true);
  if (a.kind === 'poly' && b.kind === 'circle') return circlePoly(b, a, false);
  return polyPoly(a, b);
}

/**
 * A two-point manifold for a polygon pair: a face resting on a face needs
 * two contacts or the pair rocks on one corner and walks away. Every vertex
 * of either polygon found inside the other becomes a candidate; the two
 * most separated win. Falls back to the single deepest point.
 */
export function collideAll(a, b) {
  const first = collide(a, b);
  if (!first) return [];
  if (a.kind !== 'poly' || b.kind !== 'poly') return [first];
  const candidates = [];
  for (const v of worldVerts(b)) {
    if (pointInBody(a, v.x, v.y)) candidates.push({ px: v.x, py: v.y });
  }
  for (const v of worldVerts(a)) {
    if (pointInBody(b, v.x, v.y)) candidates.push({ px: v.x, py: v.y });
  }
  if (candidates.length === 0) return [first];
  candidates.sort((p, q) => (q.px - p.px) || (q.py - p.py));
  const picked = [candidates[0]];
  let farthest = -1;
  let farPoint = null;
  for (const c of candidates) {
    const d = Math.hypot(c.px - picked[0].px, c.py - picked[0].py);
    if (d > farthest) {
      farthest = d;
      farPoint = c;
    }
  }
  if (farPoint && farthest > 6) picked.push(farPoint);
  return picked.map((p) => ({ nx: first.nx, ny: first.ny, depth: first.depth, px: p.px, py: p.py }));
}

// ---- constraints --------------------------------------------------------

export function makeConstraint(options) {
  const c = {
    id: nextConstraintId,
    kind: options.kind, // 'rope' | 'rod' | 'spring' | 'pin'
    a: options.a ?? null,
    b: options.b ?? null,
    anchorA: options.anchorA ?? null, // world point when a is null (pin to world)
    localA: options.localA ?? { x: 0, y: 0 },
    localB: options.localB ?? { x: 0, y: 0 },
    length: options.length ?? 0,
    stiffness: options.stiffness ?? 0.35, // spring only, 0..1
    damping: options.damping ?? 0.08,
    angle0: options.angle0 ?? null, // pin only: the locked mounting angle
  };
  nextConstraintId += 1;
  return c;
}

export function constraintPoint(body, local) {
  if (!body) return local;
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  return { x: body.x + local.x * cos - local.y * sin, y: body.y + local.x * sin + local.y * cos };
}

function pointVelocity(body, px, py) {
  if (!body) return { x: 0, y: 0 };
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.va * ry, y: body.vy + body.va * rx };
}

function applyImpulse(body, ix, iy, px, py) {
  if (!body || body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.va += (rx * iy - ry * ix) * body.invInertia;
}

function solveConstraint(c) {
  // A pin is a rigid sky-bolt: it also locks the mounting angle, so a
  // pinned plank is a shelf, not a propeller.
  if (c.kind === 'pin' && c.a && c.angle0 !== null && c.a.invMass > 0) {
    c.a.va *= 0.55;
  }
  const pa = c.a ? constraintPoint(c.a, c.localA) : c.anchorA;
  const pb = c.b ? constraintPoint(c.b, c.localB) : c.anchorA;
  if (!pa || !pb) return;
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;
  const diff = dist - c.length;
  if (c.kind === 'rope' && diff <= 0) return; // a rope only pulls
  const va = pointVelocity(c.a, pa.x, pa.y);
  const vb = pointVelocity(c.b, pb.x, pb.y);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const relAlong = rvx * nx + rvy * ny;
  const invMassA = c.a ? c.a.invMass : 0;
  const invMassB = c.b ? c.b.invMass : 0;
  const invSum = invMassA + invMassB;
  if (invSum === 0) return;
  let lambda;
  if (c.kind === 'spring') {
    lambda = (-diff * c.stiffness - relAlong * c.damping) / invSum;
    lambda *= 0.02; // springs integrate gently across iterations
  } else {
    const bias = diff * 0.2; // positional pull per iteration
    lambda = (-(relAlong) - bias) / invSum;
    if (c.kind === 'rope' && lambda < 0) lambda = Math.min(lambda, 0); // never push
  }
  applyImpulse(c.a, -lambda * nx, -lambda * ny, pa.x, pa.y);
  applyImpulse(c.b, lambda * nx, lambda * ny, pb.x, pb.y);
}

/** Positional half of a constraint: pull the ends to the target length. */
function correctConstraint(c) {
  if (c.kind === 'spring') return; // springs are allowed their stretch
  if (c.kind === 'pin' && c.a && c.angle0 !== null && c.a.invMass > 0) {
    let diff = (c.angle0 - c.a.angle) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    c.a.angle += diff * 0.6;
  }
  const pa = c.a ? constraintPoint(c.a, c.localA) : c.anchorA;
  const pb = c.b ? constraintPoint(c.b, c.localB) : c.anchorA;
  if (!pa || !pb) return;
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const diff = dist - c.length;
  if (c.kind === 'rope' && diff <= 0) return;
  const invA = c.a ? c.a.invMass : 0;
  const invB = c.b ? c.b.invMass : 0;
  const invSum = invA + invB;
  if (invSum === 0) return;
  const corr = (diff * 0.7) / invSum;
  const nx = dx / dist;
  const ny = dy / dist;
  if (c.a && invA > 0) {
    c.a.x += nx * corr * invA;
    c.a.y += ny * corr * invA;
    wake(c.a);
  }
  if (c.b && invB > 0) {
    c.b.x -= nx * corr * invB;
    c.b.y -= ny * corr * invB;
    wake(c.b);
  }
}

// ---- the step -----------------------------------------------------------

/**
 * Advance the world one fixed step. `events` collects impacts
 * ({a, b, impulse, px, py}) for sound, sparks and glass breaking.
 */
export function stepWorld(world, dt, events) {
  const bodies = world.bodies;
  const gravity = world.gravity;

  for (const body of bodies) {
    if (body.invMass === 0 || body.sleeping) continue;
    body.vy += gravity * dt;
    body.vx *= world.airDrag;
    body.vy *= world.airDrag;
    body.va *= 0.999;
  }
  for (const body of bodies) {
    if (body.invMass === 0 || body.sleeping) continue;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.va * dt;
  }

  // Gather contacts once per step, solve them with the constraints.
  const contacts = [];
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const a = bodies[i];
      const b = bodies[j];
      if (a.invMass === 0 && b.invMass === 0) continue;
      if (a.sleeping && b.sleeping) continue;
      if (!aabbOverlap(bodyAabb(a), bodyAabb(b))) continue;
      for (const hit of collideAll(a, b)) contacts.push({ a, b, accN: 0, accT: 0, ...hit });
    }
  }

  for (let iter = 0; iter < SOLVER_ITERATIONS; iter += 1) {
    for (const c of world.constraints) solveConstraint(c);
    for (const contact of contacts) solveContact(contact, dt, iter === 0, events);
  }

  // Positional correction keeps stacks from sinking into each other. A pair
  // with a two-point manifold is corrected once, at its deepest contact —
  // correcting per point would double the push and pop the stack apart.
  // Two passes: the second settles what the first one's chain reactions left.
  for (let pass = 0; pass < 2; pass += 1) {
    const correctedPairs = new Set();
    const sorted = [...contacts].sort((p, q) => q.depth - p.depth);
    for (const contact of sorted) {
      const key = contact.a.id < contact.b.id ? `${contact.a.id}:${contact.b.id}` : `${contact.b.id}:${contact.a.id}`;
      if (correctedPairs.has(key)) continue;
      correctedPairs.add(key);
      const invSum = contact.a.invMass + contact.b.invMass;
      if (invSum === 0) continue;
      const fresh = collide(contact.a, contact.b);
      const depth = fresh ? fresh.depth : contact.depth;
      const corr = (Math.max(depth - SLOP, 0) * POSITION_PERCENT) / invSum;
      contact.a.x -= contact.nx * corr * contact.a.invMass;
      contact.a.y -= contact.ny * corr * contact.a.invMass;
      contact.b.x += contact.nx * corr * contact.b.invMass;
      contact.b.y += contact.ny * corr * contact.b.invMass;
    }
  }

  // Constraints get a positional pass too: a rope may not end the step
  // stretched, and a pin may not drift from its bolt.
  for (const c of world.constraints) correctConstraint(c);

  // Sleep bookkeeping.
  for (const body of bodies) {
    if (body.invMass === 0 || body.grabbed) continue;
    const speedSq = body.vx * body.vx + body.vy * body.vy + body.va * body.va * 900;
    if (speedSq < SLEEP_SPEED_SQ) {
      body.sleepTimer += dt;
      if (body.sleepTimer > SLEEP_TIME) {
        body.sleeping = true;
        body.vx = 0;
        body.vy = 0;
        body.va = 0;
      }
    } else {
      body.sleepTimer = 0;
      body.sleeping = false;
    }
  }
  world.stepCount += 1;
}

function wake(body) {
  if (body && body.sleeping) {
    body.sleeping = false;
    body.sleepTimer = 0;
  }
}

function solveContact(contact, dt, firstPass, events) {
  const { a, b, nx, ny, px, py } = contact;
  const rax = px - a.x;
  const ray = py - a.y;
  const rbx = px - b.x;
  const rby = py - b.y;
  const vax = a.vx - a.va * ray;
  const vay = a.vy + a.va * rax;
  const vbx = b.vx - b.va * rby;
  const vby = b.vy + b.va * rbx;
  const rvx = vbx - vax;
  const rvy = vby - vay;
  const relNormal = rvx * nx + rvy * ny;
  const raCrossN = rax * ny - ray * nx;
  const rbCrossN = rbx * ny - rby * nx;
  const massNormal = a.invMass + b.invMass + raCrossN * raCrossN * a.invInertia + rbCrossN * rbCrossN * b.invInertia;
  if (massNormal === 0) return;

  if (relNormal < 0) {
    const restitution = mixRestitution(MATERIALS[a.material], MATERIALS[b.material]);
    const rest = relNormal < -60 ? restitution : 0; // no bounce jitter on soft touches
    const j = (-(1 + rest) * relNormal) / massNormal;
    contact.accN += j;
    applyImpulse(a, -j * nx, -j * ny, px, py);
    applyImpulse(b, j * nx, j * ny, px, py);
    if (j > 0) {
      wake(a);
      wake(b);
    }
    if (firstPass && events && j > 900) {
      events.push({ a, b, impulse: contact.accN, px, py });
    }
  }

  // Friction with an ACCUMULATED clamp (Box2D style): the total tangential
  // impulse this step may not exceed mu × the total normal impulse, so a
  // shove slides at Coulomb deceleration instead of being grabbed, spun and
  // stopped by a fresh full-strength impulse on every solver iteration.
  const vax2 = a.vx - a.va * ray;
  const vay2 = a.vy + a.va * rax;
  const vbx2 = b.vx - b.va * rby;
  const vby2 = b.vy + b.va * rbx;
  const tx = -ny;
  const ty = nx;
  const relTangent = (vbx2 - vax2) * tx + (vby2 - vay2) * ty;
  const raCrossT = rax * ty - ray * tx;
  const rbCrossT = rbx * ty - rby * tx;
  const massTangent = a.invMass + b.invMass + raCrossT * raCrossT * a.invInertia + rbCrossT * rbCrossT * b.invInertia;
  if (massTangent === 0) return;
  const mu = mixFriction(MATERIALS[a.material], MATERIALS[b.material]);
  const maxFriction = mu * Math.max(contact.accN, 0.4);
  const jtTarget = Math.max(-maxFriction, Math.min(maxFriction, contact.accT - relTangent / massTangent));
  const jt = jtTarget - contact.accT;
  contact.accT = jtTarget;
  applyImpulse(a, -jt * tx, -jt * ty, px, py);
  applyImpulse(b, jt * tx, jt * ty, px, py);
}

/** Radial blast: push everything away from (x, y), harder up close. */
export function applyBlast(world, x, y, radius, power, events) {
  for (const body of world.bodies) {
    if (body.invMass === 0) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) continue;
    const falloff = 1 - dist / radius;
    const strength = power * falloff * falloff;
    const nx = dist > 1 ? dx / dist : 0;
    const ny = dist > 1 ? dy / dist : -1;
    wake(body);
    body.vx += nx * strength * body.invMass * 60;
    body.vy += (ny * strength - strength * 0.35) * body.invMass * 60;
    body.va += (Math.sign(dx) || 1) * falloff * 2.2;
    if (events) events.push({ a: body, b: null, impulse: strength * 40, px: body.x, py: body.y, blast: true });
  }
}

export function pointInBody(body, x, y) {
  if (body.kind === 'circle') return Math.hypot(x - body.x, y - body.y) <= body.r;
  const cos = Math.cos(-body.angle);
  const sin = Math.sin(-body.angle);
  const lx = (x - body.x) * cos - (y - body.y) * sin;
  const ly = (x - body.x) * sin + (y - body.y) * cos;
  // Point-in-convex-polygon: same side of every edge.
  const verts = body.verts;
  let sign = 0;
  for (let i = 0; i < verts.length; i += 1) {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const cross = (q.x - p.x) * (ly - p.y) - (q.y - p.y) * (lx - p.x);
    if (cross !== 0) {
      if (sign === 0) sign = Math.sign(cross);
      else if (Math.sign(cross) !== sign) return false;
    }
  }
  return true;
}
