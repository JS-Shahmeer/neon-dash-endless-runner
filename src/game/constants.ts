/**
 * Tunable numbers for the runner. World units: 1 unit ~ 1 metre.
 * z grows forward along the track; the player always sits at relative z = 0.
 */
export const LANES = [-1, 0, 1] as const;
export type Lane = (typeof LANES)[number];

export const LANE_SWITCH_TIME = 0.15; // seconds, per brief (150ms tween)

export const SPEED_START = 17; // units / second
export const SPEED_MAX = 38;
export const SPEED_RAMP_SECONDS = 100; // time constant of the speed curve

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
  laser: 0.7,
  laserLow: 0.6,
} as const;

/** Height the runner must clear to pass over a low barrier. */
export const LOW_BARRIER_HEIGHT = 0.9;
/** A drone telegraphs its lane change while it is this far away. */
export const DRONE_MOVE_START = 70;
export const DRONE_MOVE_END = 40;

export const POOL_SIZE = 96;

// ---- coins ----
export const COIN_POOL_SIZE = 220;
export const COIN_SPACING = 2.6;
/** Height of a ground-level coin's centre. */
export const COIN_HEIGHT = 0.55;
/** Pickup radius in lane units (x) and depth units (z). */
export const COIN_PICKUP_X = 0.45;
export const COIN_PICKUP_Z = 0.9;
/** Runner body height for coin pickups, standing vs sliding. */
export const BODY_HEIGHT = 1.7;
export const BODY_HEIGHT_SLIDING = 0.8;

// ---- power-ups ----
export const POWERUP_POOL_SIZE = 6;
/** Base durations in seconds (before Shop upgrades). */
export const POWERUP_BASE = {
  magnet: 8,
  jetpack: 6,
  multiplier: 10,
} as const;
/** Each Shop level adds this fraction of the base duration (5 levels). */
export const POWERUP_LEVEL_BONUS = 0.15;
export const MAX_UPGRADE_LEVEL = 5;
export const MAGNET_RANGE_Z = 22;
export const MAGNET_PULL_SPEED = 38;
export const JETPACK_HEIGHT = 4.6;
export const JETPACK_CLIMB = 9; // units/s
/** Invulnerability after a shield/hoverboard save, a revive, or a jetpack landing. */
export const GRACE_TIME = 1.4;
export const REVIVE_GRACE_TIME = 2.2;
export const REVIVE_CLEAR_AHEAD = 35;
export const HOVERBOARD_DURATION = 30;
/** Seconds of travel between power-up pickups (randomised within range). */
export const POWERUP_INTERVAL = [18, 30] as const;

// ---- sections: tunnels and the boss drone ----
/** Plain running before the first special section. */
export const FIRST_SECTION_Z = 550;
/** Normal running between special sections (units, randomised within range). */
export const SECTION_GAP = [450, 700] as const;
export const TUNNEL_ROWS = [10, 14] as const;
export const BOSS_ROWS = 9;
/** Coins awarded (before multiplier) for outlasting the boss drone. */
export const BOSS_REWARD = 40;
/** The boss hovers this far ahead of the runner, this high up. */
export const BOSS_AHEAD = 24;
export const BOSS_HEIGHT = 6.8;
/** Laser beams flicker as a warning until they are this close. */
export const LASER_ARM_DISTANCE = 38;
