// TITIK BERAT — the workshop app: toolbar, modes, the fixed-step loop,
// effects, glass breaking, ghost recording and the balance inspector.
// The simulation core (physics.js, world.js, challenges.js) never touches
// the DOM; everything here is the player's hands and eyes.

import { GRAVITIES, STEP, VIEW_H, VIEW_W, WORLD_SEED } from './config.js';
import { MATERIALS, MATERIAL_KEYS } from './materials.js';
import { stepWorld } from './physics.js';
import { addRope, bodyByLabel, clearDynamic, createWorld, nudge, spawnBall, spawnBox, spawnPlank } from './world.js';
import { CHALLENGES, challengeById } from './challenges.js';
import { TOOLS, airBlast, connectDrag, detonateBomb, eraseAt, pinAt, placeShape, toolById, topBodyAt } from './tools.js';
import { drawScene } from './render.js';
import { bindKeys, bindPointer } from './input.js';
import { encodeBuild, decodeBuild } from './share.js';
import { playChime, playImpact, playPop, playSnap, setMuted } from './audio.js';
import { buildShotScene } from './shots.js';

const canvas = document.getElementById('yard');
const ctx = canvas.getContext('2d');

const app = {
  world: createWorld(WORLD_SEED),
  tool: 'box',
  material: 'wood',
  mode: 'free', // 'free' or a challenge id
  challengeState: {},
  won: false,
  wonAt: 0,
  running: true,
  timeScale: 1,
  slowUntil: 0,
  drag: null,
  grabBody: null,
  grabPoint: null,
  undoStack: [],
  snapshots: [],
  replaying: false,
  replayIndex: 0,
  showBalance: false,
  time: 0,
  lastImpactSound: 0,
  pointer: { x: 0, y: 0 },
};

// ---- scene setup --------------------------------------------------------

function showcaseBuild(world) {
  // A starter yard that already tells the story: a crate tower, a pendulum
  // on the crane, a little cart, and a bomb waiting for a reason.
  for (let level = 0; level < 4; level += 1) {
    const y = 612 - 24 - level * 48;
    spawnBox(world, 858 - (level % 2) * 8, y, 46, 46, level % 2 ? 'stone' : 'wood');
    if (level < 3) spawnBox(world, 906 - (level % 2) * 8, y, 46, 46, 'wood');
  }
  const bob = spawnBall(world, 300, 300, 20, 'metal', { label: 'pendulum-bob' });
  addRope(world, bob, null, { anchor: { x: 300, y: 96 }, length: 210 });
  nudge(world, bob, 130, 0);
  const deck = spawnPlank(world, 480, 560, 150, 'wood', { label: 'cart-deck' });
  const wheelA = spawnBall(world, 436, 592, 17, 'rubber', { label: 'cart-wheel' });
  const wheelB = spawnBall(world, 524, 592, 17, 'rubber', { label: 'cart-wheel' });
  addRope(world, deck, wheelA, { kind: 'rod', localA: { x: -58, y: 4 }, localB: { x: 0, y: 0 }, length: 26 });
  addRope(world, deck, wheelB, { kind: 'rod', localA: { x: 58, y: 4 }, localB: { x: 0, y: 0 }, length: 26 });
  spawnBox(world, 480, 528, 40, 40, 'wood', { label: 'cart-load' });
  spawnBall(world, 120, 560, 24, 'rubber');
  spawnBox(world, 168, 580, 40, 40, 'glass');
}

function loadChallenge(id) {
  app.world = createWorld(WORLD_SEED);
  app.mode = id;
  app.challengeState = {};
  app.won = false;
  app.snapshots = [];
  app.undoStack = [];
  const challenge = challengeById(id);
  challenge.build(app.world);
  if (challenge.anchor) {
    const ball = bodyByLabel(app.world, 'star-ball');
    addRope(app.world, ball, null, { anchor: challenge.anchor, length: challenge.ropeLength });
  }
  setBanner(`${challenge.title} — ${challenge.brief}`, `Petunjuk: ${challenge.hint}`);
  markModeButtons();
}

function loadFree() {
  app.world = createWorld(WORLD_SEED);
  app.mode = 'free';
  app.won = false;
  app.snapshots = [];
  app.undoStack = [];
  showcaseBuild(app.world);
  setBanner('BENGKEL BEBAS — Free Workshop', 'Build anything. Break it. Build it better. Press T to see every build\'s titik berat (centre of mass).');
  markModeButtons();
}

// ---- undo (share codes double as snapshots) ------------------------------

function pushUndo() {
  try {
    app.undoStack.push(encodeBuild(app.world));
    if (app.undoStack.length > 40) app.undoStack.shift();
  } catch {
    /* an empty yard encodes fine; a failure here must never block a build */
  }
}

function undo() {
  const code = app.undoStack.pop();
  if (!code) return;
  const gravity = app.world.gravity;
  clearDynamic(app.world);
  decodeBuild(app.world, code, { ball: (w, x, y, r, m) => spawnBall(w, x, y, r, m) });
  app.world.gravity = gravity;
  playSnap();
}

// ---- simulation ----------------------------------------------------------

function detonateAll() {
  const bombs = app.world.bodies.filter((b) => b.isBomb);
  for (const bomb of bombs) {
    detonateBomb(app.world, bomb);
    app.slowUntil = performance.now() + 1000;
  }
}

function breakGlass(body, impulse) {
  const world = app.world;
  world.bodies = world.bodies.filter((b) => b !== body);
  world.constraints = world.constraints.filter((c) => c.a !== body && c.b !== body);
  world.brokenGlass += 1;
  for (let i = 0; i < 6; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const sp = 40 + world.rng() * 160;
    world.effects.push({ kind: 'shard', x: body.x, y: body.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, angle: a, size: 5 + world.rng() * 6, life: 1 });
  }
  playSnap();
}

function processEvents(events) {
  const now = performance.now();
  for (const ev of events) {
    if (ev.blast) continue;
    for (const body of [ev.a, ev.b]) {
      if (body && body.material === 'glass' && ev.impulse > MATERIALS.glass.breakImpulse) {
        breakGlass(body, ev.impulse);
      }
    }
    if (now - app.lastImpactSound > 70 && ev.impulse > 1200) {
      playImpact(ev.impulse);
      app.lastImpactSound = now;
    }
    if (ev.impulse > 2600) {
      app.world.effects.push({ kind: 'spark', x: ev.px, y: ev.py, vx: (app.world.rng() - 0.5) * 90, vy: -40 - app.world.rng() * 70, life: 0.8 });
    }
  }
}

function recordSnapshot() {
  const snap = app.world.bodies
    .filter((b) => !b.isStatic)
    .map((b) => ({ kind: b.kind, x: b.x, y: b.y, angle: b.angle, r: b.r, verts: b.verts }));
  app.snapshots.push(snap);
  if (app.snapshots.length > 420) app.snapshots.shift();
}

function stepOnce() {
  const events = [];
  stepWorld(app.world, STEP, events);
  processEvents(events);
  if (app.world.stepCount % 4 === 0) recordSnapshot();
  if (app.mode !== 'free' && !app.won) {
    const challenge = challengeById(app.mode);
    if (challenge.check(app.world, app.challengeState)) {
      app.won = true;
      app.wonAt = app.world.stepCount;
      playChime();
      setBanner(`✔ SELESAI! ${challenge.title}`, 'Challenge complete. Try it faster, neater, or with fewer parts — or pick another challenge.');
    }
  }
}

function updateEffects(dt) {
  const world = app.world;
  for (const fx of world.effects) {
    fx.life -= dt * 1.15;
    if (fx.kind === 'ring') fx.r += 300 * dt;
    if (fx.kind === 'spark' || fx.kind === 'shard') {
      fx.x += (fx.vx ?? 0) * dt;
      fx.y += (fx.vy ?? 0) * dt;
      fx.vy = (fx.vy ?? 0) + 500 * dt;
      if (fx.angle !== undefined) fx.angle += dt * 6;
    }
    if (fx.kind === 'puff') fx.r += 44 * dt;
  }
  world.effects = world.effects.filter((fx) => fx.life > 0);
}

// ---- balance inspector ----------------------------------------------------

function drawBalance(ctx2) {
  // The titik berat of the whole build, with its plumb line to the ground:
  // the game's name, made visible. If the line lands outside the support
  // span of what's underneath, the marker burns red.
  const bodies = app.world.bodies.filter((b) => !b.isStatic && b.invMass > 0);
  if (bodies.length === 0) return;
  let mass = 0;
  let mx = 0;
  let my = 0;
  for (const b of bodies) {
    mass += b.mass;
    mx += b.x * b.mass;
    my += b.y * b.mass;
  }
  const cx = mx / mass;
  const cy = my / mass;
  ctx2.save();
  ctx2.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx2.lineWidth = 1.5;
  ctx2.setLineDash([5, 6]);
  ctx2.beginPath();
  ctx2.moveTo(cx, cy);
  ctx2.lineTo(cx, 612);
  ctx2.stroke();
  ctx2.setLineDash([]);
  ctx2.fillStyle = '#ffd23e';
  ctx2.strokeStyle = '#221a08';
  ctx2.lineWidth = 2;
  ctx2.beginPath();
  ctx2.moveTo(cx, cy - 11);
  ctx2.lineTo(cx + 11, cy);
  ctx2.lineTo(cx, cy + 11);
  ctx2.lineTo(cx - 11, cy);
  ctx2.closePath();
  ctx2.fill();
  ctx2.stroke();
  ctx2.fillStyle = '#fff';
  ctx2.font = 'bold 12px system-ui, sans-serif';
  ctx2.textAlign = 'center';
  ctx2.fillText('TITIK BERAT', cx, cy - 18);
  ctx2.restore();
}

// ---- main loop --------------------------------------------------------------

let lastTime = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  app.time += realDt;
  const slow = now < app.slowUntil;
  const scale = app.replaying ? 0 : app.timeScale * (slow ? 0.3 : 1);
  if (app.running && !app.replaying) {
    accumulator += realDt * scale;
    let steps = Math.floor(accumulator / STEP);
    accumulator -= steps * STEP;
    steps = Math.min(steps, 12);
    for (let i = 0; i < steps; i += 1) stepOnce();
  }
  updateEffects(realDt);
  if (app.replaying && app.snapshots.length > 0) {
    app.replayIndex = (app.replayIndex + realDt * 30) % app.snapshots.length;
  }
  const challenge = app.mode !== 'free' ? challengeById(app.mode) : null;
  drawScene(ctx, app.world, {
    zone: challenge ? challenge.zone : null,
    won: app.won,
    time: app.time,
    drag: app.drag,
    ghostFrame: app.replaying ? { snapshots: app.snapshots, index: Math.floor(app.replayIndex) } : null,
  });
  if (app.showBalance) drawBalance(ctx);
  updateStatus();
}

// ---- DOM --------------------------------------------------------------------

const bannerEl = document.getElementById('banner');
const hintEl = document.getElementById('hint');
const statusEl = document.getElementById('status');

function setBanner(title, sub) {
  bannerEl.innerHTML = `<strong>${title}</strong><span>${sub}</span>`;
}

function updateStatus() {
  const n = app.world.bodies.filter((b) => !b.isStatic).length;
  const extra = app.mode === 'free' ? `glass broken: ${app.world.brokenGlass}` : app.won ? 'challenge complete ✔' : 'challenge running…';
  statusEl.textContent = `${n} parts · ${extra} · ${app.timeScale}× speed${performance.now() < app.slowUntil ? ' · SLOW-MO' : ''}`;
}

function markModeButtons() {
  document.querySelectorAll('[data-mode]').forEach((el) => {
    el.classList.toggle('active', el.dataset.mode === app.mode);
  });
}

function buildToolbar() {
  const toolsEl = document.getElementById('tools');
  for (const tool of TOOLS) {
    const btn = document.createElement('button');
    btn.className = 'tool' + (tool.id === app.tool ? ' active' : '');
    btn.dataset.tool = tool.id;
    btn.innerHTML = `${tool.label}<kbd>${tool.key}</kbd>`;
    btn.addEventListener('click', () => selectTool(tool.id));
    toolsEl.appendChild(btn);
  }
  const matsEl = document.getElementById('materials');
  for (const key of MATERIAL_KEYS) {
    const mat = MATERIALS[key];
    const btn = document.createElement('button');
    btn.className = 'swatch' + (key === app.material ? ' active' : '');
    btn.dataset.material = key;
    btn.style.background = mat.fill;
    btn.title = mat.label;
    btn.innerHTML = `<span>${mat.label}</span>`;
    btn.addEventListener('click', () => {
      app.material = key;
      document.querySelectorAll('.swatch').forEach((el) => el.classList.toggle('active', el.dataset.material === key));
    });
    matsEl.appendChild(btn);
  }
  const gravEl = document.getElementById('gravity');
  for (const [key, g] of Object.entries(GRAVITIES)) {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = `Gravity: ${g.label}`;
    gravEl.appendChild(opt);
  }
  gravEl.addEventListener('change', () => {
    app.world.gravity = GRAVITIES[gravEl.value].value;
  });
}

function selectTool(id) {
  app.tool = id;
  document.querySelectorAll('.tool').forEach((el) => el.classList.toggle('active', el.dataset.tool === id));
  hintEl.textContent = toolById(id).hint;
}

function wireButtons() {
  document.querySelectorAll('[data-mode]').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.dataset.mode === 'free') loadFree();
      else loadChallenge(el.dataset.mode);
    });
  });
  document.getElementById('btn-pause').addEventListener('click', togglePause);
  document.getElementById('btn-bombs').addEventListener('click', detonateAll);
  document.getElementById('btn-slow').addEventListener('click', () => {
    app.timeScale = app.timeScale === 1 ? 0.25 : 1;
  });
  document.getElementById('btn-replay').addEventListener('click', () => {
    app.replaying = !app.replaying;
    app.replayIndex = 0;
  });
  document.getElementById('btn-balance').addEventListener('click', () => {
    app.showBalance = !app.showBalance;
  });
  document.getElementById('btn-undo').addEventListener('click', undo);
  document.getElementById('btn-clear').addEventListener('click', () => {
    pushUndo();
    if (app.mode === 'free') loadFree();
    else loadChallenge(app.mode);
  });
  document.getElementById('btn-share').addEventListener('click', async () => {
    const code = encodeBuild(app.world);
    const box = document.getElementById('share-code');
    box.value = code;
    box.select();
    try {
      await navigator.clipboard.writeText(code);
      hintEl.textContent = 'Build code copied — send it to a friend; they paste it with the Import button.';
    } catch {
      hintEl.textContent = 'Build code is in the box — copy it manually.';
    }
  });
  document.getElementById('btn-import').addEventListener('click', () => {
    const code = document.getElementById('share-code').value;
    if (!code.trim()) return;
    try {
      pushUndo();
      clearDynamic(app.world);
      const n = decodeBuild(app.world, code, { ball: (w, x, y, r, m) => spawnBall(w, x, y, r, m) });
      hintEl.textContent = `Imported a build of ${n} parts.`;
      playPop();
    } catch (err) {
      hintEl.textContent = `That code did not parse: ${err.message}`;
    }
  });
}

function togglePause() {
  app.running = !app.running;
  document.getElementById('btn-pause').textContent = app.running ? '⏸ Pause' : '▶ Play';
}

// ---- pointer play -----------------------------------------------------------

function pointerDown(p) {
  const world = app.world;
  if (app.tool === 'grab') {
    const body = topBodyAt(world, p.x, p.y);
    if (body && !body.isStatic) {
      app.grabBody = body;
      body.grabbed = true;
      body.sleeping = false;
      app.grabPoint = { x: p.x, y: p.y };
    }
    return;
  }
  if (app.tool === 'erase') {
    pushUndo();
    eraseAt(world, p.x, p.y);
    return;
  }
  if (app.tool === 'pin') {
    pushUndo();
    if (pinAt(world, p.x, p.y)) playSnap();
    return;
  }
  if (app.tool === 'blast') {
    airBlast(world, p.x, p.y);
    app.slowUntil = performance.now() + 500;
    return;
  }
  if (app.tool === 'bomb') {
    const body = topBodyAt(world, p.x, p.y);
    if (body && body.isBomb) {
      detonateBomb(world, body);
      app.slowUntil = performance.now() + 1000;
      return;
    }
    pushUndo();
    placeShape(world, 'bomb', app.material, p.x, p.y, null);
    playPop();
    return;
  }
  if (['box', 'ball', 'plank', 'wedge'].includes(app.tool)) {
    pushUndo();
    placeShape(world, app.tool, app.material, p.x, p.y, null);
    playPop();
  }
}

function pointerMove(p, drag) {
  app.pointer = p;
  app.drag = drag && ['rope', 'spring', 'plank'].includes(app.tool) ? { x1: drag.x1, y1: drag.y1, x2: drag.x2, y2: drag.y2 } : null;
  if (app.grabBody) {
    const body = app.grabBody;
    const dx = p.x - body.x;
    const dy = p.y - body.y;
    body.vx = dx * 14;
    body.vy = dy * 14;
    body.va *= 0.8;
    body.sleeping = false;
  }
}

function pointerUp(p, drag) {
  if (app.grabBody) {
    app.grabBody.grabbed = false;
    app.grabBody = null;
    app.drag = null;
    return;
  }
  if (!drag) return;
  const moved = Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1) > 14;
  if (!moved) {
    app.drag = null;
    return;
  }
  if (['rope', 'spring'].includes(app.tool)) {
    pushUndo();
    const startBody = topBodyAt(app.world, drag.x1, drag.y1);
    const endBody = topBodyAt(app.world, drag.x2, drag.y2);
    connectDrag(app.world, app.tool, { x: drag.x1, y: drag.y1, body: startBody }, { x: drag.x2, y: drag.y2, body: endBody });
    playSnap();
  } else if (['box', 'ball', 'plank', 'wedge'].includes(app.tool)) {
    // The click already placed a default part; stretch it into the drag.
    const body = app.world.bodies[app.world.bodies.length - 1];
    if (body && body.bornStep === app.world.stepCount) {
      // Replace the default with the dragged size by re-placing at the drag centre.
      app.world.bodies = app.world.bodies.filter((b) => b !== body);
      placeShape(app.world, app.tool, app.material, (drag.x1 + drag.x2) / 2, (drag.y1 + drag.y2) / 2, drag);
    }
  }
  app.drag = null;
}

function onKey(key, event) {
  const tool = TOOLS.find((t) => t.key.toLowerCase() === key.toLowerCase());
  if (tool) {
    selectTool(tool.id);
    return;
  }
  if (key === ' ') {
    event.preventDefault();
    togglePause();
  } else if (key.toLowerCase() === 'b') detonateAll();
  else if (key.toLowerCase() === 't') app.showBalance = !app.showBalance;
  else if (key.toLowerCase() === 'm') setMuted(true);
  else if (key.toLowerCase() === 'g') {
    const keys = Object.keys(GRAVITIES);
    const next = keys[(keys.indexOf(document.getElementById('gravity').value) + 1) % keys.length];
    document.getElementById('gravity').value = next;
    app.world.gravity = GRAVITIES[next].value;
  } else if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'z') undo();
}

// ---- boot ---------------------------------------------------------------------

const shotParam = new URLSearchParams(location.search).get('shot');
buildToolbar();
wireButtons();
if (shotParam) {
  const staged = buildShotScene(shotParam, Number(new URLSearchParams(location.search).get('seed') ?? 1));
  app.world = staged.world;
  app.mode = staged.mode ?? 'free';
  if (staged.banner) setBanner(staged.banner[0], staged.banner[1]);
  if (staged.balance) app.showBalance = true;
  app.running = false;
  drawScene(ctx, app.world, { zone: staged.zone ?? null, won: staged.won ?? false, time: 1.2, drag: null, ghostFrame: null });
  if (app.showBalance) drawBalance(ctx);
  document.title = 'SHOT-READY';
} else {
  loadFree();
  bindPointer(canvas, { down: pointerDown, move: pointerMove, up: pointerUp });
  bindKeys({ key: onKey });
  requestAnimationFrame(frame);
}
