// The toolbox: every build tool as data plus the action that applies it.
// The toolbar, the keyboard shortcuts and the screenshot director all go
// through this one table, so what the buttons promise is what the yard does.

import { applyBlast, pointInBody } from './physics.js';
import { addPin, addRope, addSpring, removeBody, spawnBall, spawnBomb, spawnBox, spawnPlank, spawnWedge } from './world.js';
import { playBoom } from './audio.js';

export const TOOLS = [
  { id: 'grab', label: '✋ Grab', key: '1', hint: 'Drag any part to move it. Drag empty yard to pan a selection blast.' },
  { id: 'box', label: '▦ Crate', key: '2', hint: 'Click to drop a crate. Drag sideways to stretch it first.' },
  { id: 'ball', label: '● Ball', key: '3', hint: 'Click to drop a ball of the chosen material.' },
  { id: 'plank', label: '▬ Plank', key: '4', hint: 'Click to lay a plank. Drag to set its length and slope.' },
  { id: 'wedge', label: '◢ Wedge', key: '5', hint: 'Click to place a ramp wedge.' },
  { id: 'rope', label: '🪢 Rope', key: '6', hint: 'Drag from a part (or bare sky) to another part: a rope that only pulls.' },
  { id: 'spring', label: '🌀 Spring', key: '7', hint: 'Drag between two parts: a spring that pushes and pulls.' },
  { id: 'pin', label: '📌 Pin', key: '8', hint: 'Click a part to bolt it to the world at its centre.' },
  { id: 'bomb', label: '✸ Bomb', key: '9', hint: 'Click the yard to place a bomb. Click a bomb to set it off.' },
  { id: 'blast', label: '💥 Blast', key: '0', hint: 'Click anywhere: a bare-handed blast of air shoves everything near it.' },
  { id: 'erase', label: '🧹 Erase', key: 'E', hint: 'Click a part or a rope to remove it.' },
];

export function toolById(id) {
  return TOOLS.find((t) => t.id === id);
}

export function topBodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
    const body = world.bodies[i];
    if (body.label === 'ground') continue;
    if (pointInBody(body, x, y)) return body;
  }
  return null;
}

/** Place the current shape tool at (x, y); drag vector stretches/aims it. */
export function placeShape(world, tool, material, x, y, drag) {
  const dx = drag ? drag.x2 - drag.x1 : 0;
  const dy = drag ? drag.y2 - drag.y1 : 0;
  const dragged = Math.hypot(dx, dy) > 14;
  if (tool === 'box') {
    const w = dragged ? Math.min(190, Math.max(26, Math.abs(dx))) : 46;
    return spawnBox(world, x, y, w, 46, material);
  }
  if (tool === 'ball') return spawnBall(world, x, y, dragged ? Math.min(44, Math.max(12, Math.abs(dx) / 2)) : 22, material);
  if (tool === 'plank') {
    const length = dragged ? Math.min(320, Math.max(70, Math.hypot(dx, dy))) : 170;
    const angle = dragged ? Math.atan2(dy, dx) : 0;
    return spawnPlank(world, x, y, length, material, { angle });
  }
  if (tool === 'wedge') return spawnWedge(world, x, y, 92, 52, material, { angle: dx < 0 ? Math.PI : 0 });
  if (tool === 'bomb') return spawnBomb(world, x, y);
  return null;
}

/** Finish a connector drag: rope/spring between two bodies or sky anchors. */
export function connectDrag(world, tool, start, end) {
  const aBody = start.body;
  const bBody = end.body;
  if (tool === 'pin') return null;
  const maker = tool === 'spring' ? addSpring : addRope;
  const kind = tool === 'spring' ? 'spring' : 'rope';
  if (aBody && bBody && aBody !== bBody) {
    return maker(world, aBody, bBody, {
      kind,
      localA: localPoint(aBody, start.x, start.y),
      localB: localPoint(bBody, end.x, end.y),
      length: Math.hypot(end.x - start.x, end.y - start.y),
    });
  }
  if (aBody && !bBody) {
    return addRope(world, aBody, null, {
      kind,
      anchor: { x: end.x, y: end.y },
      localA: localPoint(aBody, start.x, start.y),
      length: Math.hypot(end.x - start.x, end.y - start.y),
    });
  }
  if (!aBody && bBody) {
    return addRope(world, bBody, null, {
      kind,
      anchor: { x: start.x, y: start.y },
      localA: localPoint(bBody, end.x, end.y),
      length: Math.hypot(end.x - start.x, end.y - start.y),
    });
  }
  return null;
}

function localPoint(body, x, y) {
  const cos = Math.cos(-body.angle);
  const sin = Math.sin(-body.angle);
  return { x: (x - body.x) * cos - (y - body.y) * sin, y: (x - body.x) * sin + (y - body.y) * cos };
}

export function pinAt(world, x, y) {
  const body = topBodyAt(world, x, y);
  if (!body || body.isStatic) return null;
  return addPin(world, body, { x: body.x, y: body.y });
}

/** Set a bomb off: blast, ring, shards of light — and slow motion outside. */
export function detonateBomb(world, bomb) {
  removeBody(world, bomb);
  const events = [];
  applyBlast(world, bomb.x, bomb.y, 240, 26, events);
  world.effects.push({ kind: 'ring', x: bomb.x, y: bomb.y, r: 12, life: 1 });
  world.effects.push({ kind: 'puff', x: bomb.x, y: bomb.y, r: 26, life: 1 });
  for (let i = 0; i < 14; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const sp = 60 + world.rng() * 220;
    world.effects.push({ kind: 'spark', x: bomb.x, y: bomb.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 });
  }
  playBoom();
  return events;
}

/** The bare-handed blast tool: same shove, no bomb required. */
export function airBlast(world, x, y) {
  const events = [];
  applyBlast(world, x, y, 190, 17, events);
  world.effects.push({ kind: 'ring', x, y, r: 10, life: 0.9 });
  playBoom();
  return events;
}

export function eraseAt(world, x, y) {
  const body = topBodyAt(world, x, y);
  if (body && !body.isStatic) {
    removeBody(world, body);
    return body;
  }
  // Otherwise try to cut a rope/spring near the click.
  let best = null;
  let bestDist = 14;
  for (const c of world.constraints) {
    if (c.kind === 'pin') continue;
    const pa = c.a ? { x: c.a.x, y: c.a.y } : c.anchorA;
    const pb = c.b ? { x: c.b.x, y: c.b.y } : c.anchorA;
    if (!pa || !pb) continue;
    const mx = (pa.x + pb.x) / 2;
    const my = (pa.y + pb.y) / 2;
    const d = Math.hypot(mx - x, my - y);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  if (best) world.constraints = world.constraints.filter((c) => c !== best);
  return best;
}
