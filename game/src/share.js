// Share-a-build codes: the whole dynamic scene — shapes, materials and the
// ropes and springs between them — packed into one short string a player can
// copy, send to a friend, and paste back to rebuild the yard exactly.

import { boxVerts, makeBody, makeConstraint, wedgeVerts } from './physics.js';

const KIND_CODE = { circle: 'c', poly: 'p' };

function shapeCode(body) {
  if (body.kind === 'circle') return ['c', Math.round(body.r)];
  // Recover a friendly shape from the polygon: box by extents, wedge by 3 verts.
  if (body.verts.length === 3) {
    const xs = body.verts.map((v) => v.x);
    const ys = body.verts.map((v) => v.y);
    return ['w', Math.round(Math.max(...xs) - Math.min(...xs)), Math.round(Math.max(...ys) - Math.min(...ys))];
  }
  const xs = body.verts.map((v) => v.x);
  const ys = body.verts.map((v) => v.y);
  return ['b', Math.round(Math.max(...xs) - Math.min(...xs)), Math.round(Math.max(...ys) - Math.min(...ys))];
}

export function encodeBuild(world) {
  const dynamic = world.bodies.filter((b) => !b.isStatic);
  const index = new Map(dynamic.map((b, i) => [b, i]));
  const data = {
    v: 1,
    g: Math.round(world.gravity),
    bodies: dynamic.map((b) => [
      ...shapeCode(b),
      b.material,
      Math.round(b.x),
      Math.round(b.y),
      Math.round(b.angle * 1000),
      b.isBomb ? 1 : 0,
    ]),
    links: world.constraints
      .filter((c) => c.a && c.b && index.has(c.a) && index.has(c.b))
      .map((c) => [c.kind, index.get(c.a), index.get(c.b), Math.round(c.length)]),
  };
  const json = JSON.stringify(data);
  return 'TB1-' + btoa(unescape(encodeURIComponent(json))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export function decodeBuild(world, code, spawns) {
  const clean = code.trim().replace(/^TB1-/, '');
  const b64 = clean.replaceAll('-', '+').replaceAll('_', '/');
  const json = decodeURIComponent(escape(atob(b64)));
  const data = JSON.parse(json);
  if (data.v !== 1 || !Array.isArray(data.bodies)) throw new Error('not a TITIK BERAT build code');
  const made = [];
  for (const row of data.bodies) {
    const [shape, ...rest] = row;
    let body;
    if (shape === 'c') {
      const [r, material, x, y, angle, bomb] = rest;
      body = spawns.ball(world, x, y, r, material, {});
      if (bomb) body.isBomb = true;
    } else if (shape === 'w') {
      const [w, h, material, x, y, angle] = rest;
      body = makeBody({ kind: 'poly', verts: wedgeVerts(w, h), x, y, material, angle: (angle ?? 0) / 1000, label: 'wedge' });
      world.bodies.push(body);
    } else {
      const [w, h, material, x, y, angle] = rest;
      body = makeBody({ kind: 'poly', verts: boxVerts(w, h), x, y, material, angle: (angle ?? 0) / 1000, label: 'box' });
      world.bodies.push(body);
    }
    body.angle = (rest[rest.length - 2] ?? 0) / 1000 || body.angle;
    made.push(body);
  }
  for (const [kind, ia, ib, length] of data.links ?? []) {
    const a = made[ia];
    const b = made[ib];
    if (!a || !b) continue;
    world.constraints.push(makeConstraint({ kind, a, b, length, localA: { x: 0, y: 0 }, localB: { x: 0, y: 0 } }));
  }
  if (typeof data.g === 'number') world.gravity = data.g;
  return made.length;
}
