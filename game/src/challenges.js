// Three yard challenges. Each builds its scene with the same spawn calls the
// player's tools use, states its goal as a plain rectangle the render draws
// as a glowing zone, and checks the win on world state alone — so the proof
// test can run the identical scene headless and solve it with build actions.

import { GROUND_Y } from './config.js';
import { spawnBall, spawnBox, spawnStatic } from './world.js';

function inZone(body, zone, steps) {
  return body.x > zone.x && body.x < zone.x + zone.w && body.y > zone.y && body.y < zone.y + zone.h;
}

export const CHALLENGES = [
  {
    id: 'antar-bintang',
    title: '1 · ANTAR BINTANG — Star Delivery',
    brief: 'The star ball waits on the high ledge, held by a pane of glass. Bridge the gap with planks, clear the glass, and let the ball roll home into the glowing zone.',
    hint: 'Pin each plank as you lay it — a line of pinned planks makes a falling bridge: high at the ledge, low at the far shelf. Erase the glass last.',
    zone: { x: 816, y: 336, w: 168, h: 84 },
    build(world) {
      // High left ledge, gently sloped so the ball wants to roll right.
      spawnStatic(world, 168, 322, 272, 44, { angle: 0.055, label: 'ledge' });
      // Low right shelf holding the goal zone. Its top (y=402) sits below
      // where any descending plank bridge arrives, so the hand-off from
      // bridge to shelf is always a small drop, never a step up.
      spawnStatic(world, 898, 424, 252, 44, { label: 'shelf' });
      // Stone, not rubber: it rolls true over plank joints instead of
      // bouncing off them — the star is a marker, not a material.
      const ball = spawnBall(world, 108, 262, 18, 'stone', { label: 'star-ball', star: true });
      // A glass pane is the only thing keeping the ball from rolling away.
      spawnBox(world, 268, 268, 12, 36, 'glass', { label: 'stopper' });
      // One crate at the far end of the zone: a backstop the ball can
      // settle against once it rolls home.
      spawnBox(world, 952, 382, 40, 40, 'wood', { label: 'crate' });
      return ball;
    },
    check(world, state) {
      const ball = world.bodies.find((b) => b.label === 'star-ball');
      if (!ball) return false;
      state.inside = inZone(ball, this.zone) ? (state.inside ?? 0) + 1 : 0;
      return state.inside >= 30;
    },
  },
  {
    id: 'roboh-menara',
    title: '2 · ROBOH MENARA — Topple the Tower',
    brief: 'A star crate crowns a five-storey tower. Bring the star down to the ground — a bomb at the base is the honest way, but any collapse counts.',
    hint: 'Drop a bomb snug against the tower base, step back, and press the red button (or the B key).',
    zone: { x: 596, y: GROUND_Y - 64, w: 380, h: 60 },
    build(world) {
      const baseX = 720;
      for (let level = 0; level < 5; level += 1) {
        const y = GROUND_Y - 24 - level * 48;
        if (level % 2 === 0) {
          spawnBox(world, baseX - 26, y, 46, 46, 'wood', { label: 'tower' });
          spawnBox(world, baseX + 26, y, 46, 46, 'wood', { label: 'tower' });
        } else {
          spawnBox(world, baseX, y, 46, 46, 'stone', { label: 'tower' });
        }
      }
      const star = spawnBox(world, baseX, GROUND_Y - 24 - 5 * 48, 42, 42, 'wood', { label: 'star-crate', star: true });
      return star;
    },
    check(world, state) {
      const star = world.bodies.find((b) => b.label === 'star-crate');
      if (!star) return false;
      const down = star.y > GROUND_Y - 70;
      state.inside = down ? (state.inside ?? 0) + 1 : 0;
      return state.inside >= 30;
    },
  },
  {
    id: 'bandul-bintang',
    title: '3 · BANDUL BINTANG — Star Pendulum',
    brief: 'The star ball hangs from the crane rope. Swing it wide and let it fly through the glowing basket zone — the rope does the rest.',
    hint: 'Grab the ball, pull it far to the left and up, then let go. The swing carries it through the basket.',
    zone: { x: 606, y: 246, w: 118, h: 112 },
    build(world) {
      // Crane beam the rope hangs from.
      spawnStatic(world, 430, 44, 420, 20, { label: 'beam' });
      // The basket pillar under the zone.
      spawnStatic(world, 664, 470, 26, 230, { label: 'pillar' });
      const ball = spawnBall(world, 430, 360, 18, 'rubber', { label: 'star-ball', star: true });
      return ball;
    },
    // The rope itself is added by the mode setup, which knows the anchor.
    anchor: { x: 430, y: 54 },
    ropeLength: 306,
    check(world, state) {
      const ball = world.bodies.find((b) => b.label === 'star-ball');
      if (!ball) return false;
      state.inside = inZone(ball, this.zone) ? (state.inside ?? 0) + 1 : 0;
      return state.inside >= 12;
    },
  },
];

export function challengeById(id) {
  return CHALLENGES.find((c) => c.id === id);
}
