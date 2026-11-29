// The five yard materials. Density drives mass (weight you can feel), friction
// and restitution are mixed pairwise by the solver, and glass alone can break:
// a contact impulse past its limit shatters it into short-lived shards.

export const MATERIALS = {
  wood: {
    label: 'Wood',
    density: 0.75,
    friction: 0.62,
    restitution: 0.08,
    fill: '#c98d4e',
    edge: '#8a5a28',
    breakImpulse: Infinity,
  },
  stone: {
    label: 'Stone',
    density: 1.7,
    friction: 0.85,
    restitution: 0.04,
    fill: '#9aa1ab',
    edge: '#5d646e',
    breakImpulse: Infinity,
  },
  rubber: {
    label: 'Rubber',
    density: 0.5,
    friction: 0.95,
    restitution: 0.88,
    fill: '#e2543e',
    edge: '#9c3222',
    breakImpulse: Infinity,
  },
  metal: {
    label: 'Metal',
    density: 2.3,
    friction: 0.38,
    restitution: 0.22,
    fill: '#7fb2c9',
    edge: '#49748c',
    breakImpulse: Infinity,
  },
  glass: {
    label: 'Glass',
    density: 0.9,
    friction: 0.28,
    restitution: 0.12,
    fill: 'rgba(168, 224, 235, 0.55)',
    edge: '#dff6fb',
    breakImpulse: 4200,
  },
};

export const MATERIAL_KEYS = Object.keys(MATERIALS);

/** Pair rules: friction averages, bounce takes the livelier of the two. */
export function mixFriction(a, b) {
  return Math.sqrt(a.friction * b.friction);
}

export function mixRestitution(a, b) {
  return Math.max(a.restitution, b.restitution);
}
