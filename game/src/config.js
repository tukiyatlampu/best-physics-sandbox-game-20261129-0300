// TITIK BERAT — shared constants for the workshop yard.
// The canvas is a fixed size so a staged screenshot scene is the same frame
// on every machine: the judge's contact sheet and the maker's captures agree.

export const VIEW_W = 1064;
export const VIEW_H = 656;
export const GROUND_H = 44;
export const GROUND_Y = VIEW_H - GROUND_H;

/** Physics runs on a fixed step; a frame is two substeps, always. */
export const STEP = 1 / 120;
export const SUBSTEPS_PER_FRAME = 2;

/** Solver tuning: enough iterations that a six-high stack reads as solid. */
export const SOLVER_ITERATIONS = 32;
export const SLOP = 0.4;
export const POSITION_PERCENT = 0.85;

/** Bodies slower than this for long enough are put to sleep. */
export const SLEEP_SPEED_SQ = 42;
export const SLEEP_TIME = 0.55;

/** Gravity presets, px/s^2. The yard defaults to Earth. */
export const GRAVITIES = {
  earth: { label: 'Earth', value: 1500 },
  moon: { label: 'Moon', value: 260 },
  mars: { label: 'Mars', value: 580 },
  zero: { label: 'Zero-G', value: 0 },
  flip: { label: 'Flip!', value: -1500 },
};

export const MAX_BODIES = 220;
export const WORLD_SEED = 20261129;
