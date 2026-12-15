/**
 * Tunable numbers for the runner. World units: 1 unit ~ 1 metre.
 * z grows forward along the track; the player always sits at relative z = 0.
 */
export const LANES = [-1, 0, 1] as const;
export type Lane = (typeof LANES)[number];

export const LANE_SWITCH_TIME = 0.15; // seconds, per brief (150ms tween)

export const SPEED_START = 16; // units / second
export const SPEED_MAX = 38;
export const SPEED_RAMP_SECONDS = 110; // time constant of the speed curve

export const JUMP_VELOCITY = 9.5;
export const GRAVITY = 30; // airtime = 2 * v / g ~ 0.63s
export const SLIDE_TIME = 0.62;
/** Swiping down mid-air slams the runner to the ground at this speed. */
export const FAST_FALL_VELOCITY = -22;

/** How far ahead (in units) obstacles are spawned / visible. */
export const VIEW_DISTANCE = 120;
/** Obstacles further than this behind the player are recycled. */
export const DESPAWN_BEHIND = 6;

/** Time between obstacle rows, in seconds of travel. Scales with difficulty. */
export const ROW_TIME_START = 0.95;
export const ROW_TIME_MIN = 0.62;
/** Empty run-up before the first obstacle row. */
export const START_CLEARANCE = 45;

/** Collision depth (z) of each obstacle kind, and player body depth. */
export const PLAYER_DEPTH = 0.6;
export const OBSTACLE_DEPTH = {
  low: 0.8,
  high: 0.8,
  block: 2.4,
  drone: 1.2,
} as const;

/** Height the runner must clear to pass over a low barrier. */
export const LOW_BARRIER_HEIGHT = 0.9;
/** A drone telegraphs its lane change while it is this far away. */
export const DRONE_MOVE_START = 70;
export const DRONE_MOVE_END = 40;

export const POOL_SIZE = 96;
