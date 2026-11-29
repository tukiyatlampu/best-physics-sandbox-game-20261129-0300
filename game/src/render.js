// Canvas rendering for the yard: a dusk workshop backdrop, materials drawn
// with grain and weight, ropes and springs as honest lines under load, and
// effects — impact sparks, blast rings, glass shards — that show force.
// Everything is drawn from world state; a screenshot is a frame of the game.

import { GROUND_Y, VIEW_H, VIEW_W } from './config.js';
import { MATERIALS } from './materials.js';
import { constraintPoint, worldVerts } from './physics.js';
import { makeRng, textureSeed } from './random.js';

export function drawBackdrop(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#2b2350');
  sky.addColorStop(0.55, '#6e3a5e');
  sky.addColorStop(0.8, '#c96f4a');
  sky.addColorStop(1, '#e8a35c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Low sun and a string of yard lamps.
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(880, 470, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 138, 0.25)';
  ctx.beginPath();
  ctx.arc(880, 470, 84, 0, Math.PI * 2);
  ctx.fill();

  // Distant rooftops and the yard crane silhouette.
  ctx.fillStyle = '#3a2b4d';
  ctx.fillRect(0, 520, 190, 92);
  ctx.fillRect(230, 545, 150, 67);
  ctx.fillRect(940, 530, 124, 82);
  ctx.fillRect(60, 470, 16, 142);
  ctx.fillRect(60, 470, 420, 12);
  ctx.fillRect(468, 470, 8, 60);
  ctx.strokeStyle = '#3a2b4d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(472, 530);
  ctx.lineTo(472, 560);
  ctx.stroke();
  ctx.fillRect(458, 556, 28, 18);

  for (let i = 0; i < 7; i += 1) {
    const x = 90 + i * 140;
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(x, 128 + (i % 2) * 10, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 22, 48, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 60);
    ctx.quadraticCurveTo(x + 20, 110, x, 124 + (i % 2) * 10);
    ctx.stroke();
  }

  // The yard floor: planks over packed earth.
  ctx.fillStyle = '#5d4030';
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  ctx.fillStyle = '#77543a';
  ctx.fillRect(0, GROUND_Y, VIEW_W, 7);
  ctx.strokeStyle = 'rgba(40, 24, 14, 0.5)';
  ctx.lineWidth = 2;
  for (let x = 40; x < VIEW_W; x += 88) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 4);
    ctx.lineTo(x - 8, VIEW_H);
    ctx.stroke();
  }
}

function drawWoodGrain(ctx, body, w, h) {
  const rng = makeRng(textureSeed(body.id));
  ctx.strokeStyle = 'rgba(120, 74, 32, 0.45)';
  ctx.lineWidth = 1.4;
  const lines = Math.max(2, Math.floor(h / 11));
  for (let i = 1; i <= lines; i += 1) {
    const y = -h / 2 + (h * i) / (lines + 1);
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 3, y);
    ctx.bezierCurveTo(-w / 6, y + rng() * 3 - 1.5, w / 6, y - rng() * 3 + 1.5, w / 2 - 3, y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(90, 54, 20, 0.55)';
  ctx.beginPath();
  ctx.arc(-w / 4 + rng() * w * 0.2, rng() * 4 - 2, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawStoneSpeckle(ctx, body, w, h) {
  const rng = makeRng(textureSeed(body.id));
  ctx.fillStyle = 'rgba(70, 76, 84, 0.5)';
  for (let i = 0; i < Math.floor((w * h) / 500); i += 1) {
    ctx.fillRect(-w / 2 + rng() * w, -h / 2 + rng() * h, 3, 2);
  }
}

function drawBody(ctx, body) {
  const mat = MATERIALS[body.material];
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  if (body.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    ctx.fillStyle = mat.fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = mat.edge;
    ctx.stroke();
    if (body.material === 'rubber') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, body.r * 0.62, 0.4, 2.2);
      ctx.stroke();
    }
    if (body.material === 'metal' && !body.isBomb) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(-body.r * 0.3, -body.r * 0.35, body.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    if (body.isBomb) {
      ctx.fillStyle = '#2e2a33';
      ctx.beginPath();
      ctx.arc(0, 0, body.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#17141c';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#e8e4da';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✸', 0, 1);
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(4, -body.r + 2);
      ctx.quadraticCurveTo(10, -body.r - 8, 16, -body.r - 6);
      ctx.stroke();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(17, -body.r - 6, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const verts = body.verts;
    ctx.beginPath();
    ctx.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < verts.length; i += 1) ctx.lineTo(verts[i].x, verts[i].y);
    ctx.closePath();
    ctx.fillStyle = mat.fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = mat.edge;
    ctx.stroke();
    const xs = verts.map((v) => v.x);
    const ys = verts.map((v) => v.y);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    if (body.material === 'wood') drawWoodGrain(ctx, body, w, h);
    if (body.material === 'stone') drawStoneSpeckle(ctx, body, w, h);
    if (body.material === 'metal') {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, 4);
      ctx.fillStyle = mat.edge;
      for (const [cx, cy] of [[-w / 2 + 7, -h / 2 + 7], [w / 2 - 7, -h / 2 + 7], [-w / 2 + 7, h / 2 - 7], [w / 2 - 7, h / 2 - 7]]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (body.material === 'glass') {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-w * 0.28, h * 0.3);
      ctx.lineTo(w * 0.1, -h * 0.3);
      ctx.stroke();
    }
  }
  if (body.star) {
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = '#a86e00';
    ctx.lineWidth = 1.6;
    drawStar(ctx, 0, 0, Math.min(13, (body.r ?? 15) * 0.72));
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  if (body.sleeping) {
    ctx.fillStyle = 'rgba(230, 240, 255, 0.75)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('z', body.x + 14, body.y - 16);
  }
}

function drawStar(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawConstraint(ctx, c, world) {
  const pa = c.a ? constraintPoint(c.a, c.localA) : c.anchorA;
  const pb = c.b ? constraintPoint(c.b, c.localB) : c.anchorA;
  if (!pa || !pb) return;
  if (c.kind === 'rope' || c.kind === 'rod') {
    const dist = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    const sag = c.kind === 'rope' ? Math.max(0, (c.length - dist) * 0.35) : 0;
    ctx.strokeStyle = c.kind === 'rope' ? '#d8b98a' : '#c8ccd4';
    ctx.lineWidth = c.kind === 'rope' ? 3 : 4;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.quadraticCurveTo((pa.x + pb.x) / 2, (pa.y + pb.y) / 2 + sag, pb.x, pb.y);
    ctx.stroke();
  } else if (c.kind === 'spring') {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2.5;
    const coils = 7;
    const dx = pb.x - pa.x;
    const dy = pb.y - pa.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    for (let i = 1; i < coils * 2; i += 1) {
      const t = i / (coils * 2);
      const off = (i % 2 === 0 ? -1 : 1) * 6;
      ctx.lineTo(pa.x + dx * t + nx * off, pa.y + dy * t + ny * off);
    }
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  } else if (c.kind === 'pin') {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(pa.x, pa.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a5200';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Anchor bolts.
  if (!c.a && c.anchorA) {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(c.anchorA.x, c.anchorA.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawZone(ctx, zone, won, time) {
  if (!zone) return;
  const pulse = 0.55 + Math.sin(time * 4) * 0.15;
  ctx.save();
  ctx.fillStyle = won ? 'rgba(90, 230, 130, 0.4)' : `rgba(255, 210, 62, ${0.16 + pulse * 0.1})`;
  ctx.strokeStyle = won ? '#5ae682' : '#ffd23e';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 7]);
  ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
  ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd23e';
  drawStar(ctx, zone.x + zone.w / 2, zone.y + zone.h / 2, 16);
  ctx.fill();
  ctx.restore();
}

export function drawEffects(ctx, world) {
  for (const fx of world.effects) {
    if (fx.kind === 'ring') {
      ctx.strokeStyle = `rgba(255, 190, 90, ${fx.life})`;
      ctx.lineWidth = 5 * fx.life + 1;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.kind === 'spark') {
      ctx.fillStyle = `rgba(255, 214, 110, ${fx.life})`;
      ctx.fillRect(fx.x - 2, fx.y - 2, 4, 4);
    } else if (fx.kind === 'shard') {
      ctx.save();
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.angle);
      ctx.fillStyle = `rgba(168, 224, 235, ${0.3 + fx.life * 0.5})`;
      ctx.beginPath();
      ctx.moveTo(-fx.size, fx.size * 0.6);
      ctx.lineTo(fx.size, fx.size * 0.4);
      ctx.lineTo(0, -fx.size);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (fx.kind === 'puff') {
      ctx.fillStyle = `rgba(230, 220, 205, ${fx.life * 0.35})`;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Translucent ghosts: the replay of the last seconds, drawn over the yard. */
export function drawGhosts(ctx, snapshots, frameIndex) {
  const snap = snapshots[frameIndex];
  if (!snap) return;
  ctx.save();
  ctx.globalAlpha = 0.4;
  for (const s of snap) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = '#9fd8ff';
    if (s.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, s.r, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.verts) {
      ctx.beginPath();
      ctx.moveTo(s.verts[0].x, s.verts[0].y);
      for (let i = 1; i < s.verts.length; i += 1) ctx.lineTo(s.verts[i].x, s.verts[i].y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawScene(ctx, world, ui) {
  drawBackdrop(ctx);
  if (ui.zone) drawZone(ctx, ui.zone, ui.won, ui.time);
  for (const body of world.bodies) {
    if (body.label === 'ground') continue;
    if (body.isStatic) drawBody(ctx, body);
  }
  for (const c of world.constraints) drawConstraint(ctx, c, world);
  for (const body of world.bodies) {
    if (body.label === 'ground' || body.isStatic) continue;
    drawBody(ctx, body);
  }
  drawEffects(ctx, world);
  if (ui.ghostFrame) drawGhosts(ctx, ui.ghostFrame.snapshots, ui.ghostFrame.index);
  if (ui.drag) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(ui.drag.x1, ui.drag.y1);
    ctx.lineTo(ui.drag.x2, ui.drag.y2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
