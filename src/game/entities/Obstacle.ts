import { OBSTACLE_DEPTH, type Lane } from '../constants';

/**
 * low   - knee-high barrier: jump over it
 * high  - overhead gate: slide under it
 * block - full-height wall filling a lane: switch lanes
 * drone - hovering drone that changes lane while still far away: switch lanes
 * laser - the boss drone's vertical beam filling a lane: switch lanes
 * laserLow - the boss drone's knee-high sweep across a lane: jump over it
 */
export type ObstacleKind = 'low' | 'high' | 'block' | 'drone' | 'laser' | 'laserLow';

export type Obstacle = {
  active: boolean;
  kind: ObstacleKind;
  /** Absolute track position (centre). */
  z: number;
  /** Current (possibly fractional, for drones) lane position. */
  x: number;
  lane: Lane;
  /** Drones only: lane they start in before gliding to `lane`. */
  fromLane: Lane;
  depth: number;
  /** Set once the player has passed it without a crash. */
  passed: boolean;
};

export function createObstacle(): Obstacle {
  return {
    active: false,
    kind: 'low',
    z: 0,
    x: 0,
    lane: 0,
    fromLane: 0,
    depth: OBSTACLE_DEPTH.low,
    passed: false,
  };
}

export function resetObstacle(
  o: Obstacle,
  kind: ObstacleKind,
  lane: Lane,
  z: number,
  fromLane: Lane = lane,
): Obstacle {
  o.active = true;
  o.kind = kind;
  o.lane = lane;
  o.fromLane = fromLane;
  o.x = fromLane;
  o.z = z;
  o.depth = OBSTACLE_DEPTH[kind];
  o.passed = false;
  return o;
}

/** Can a runner in this lane get past the obstacle without changing lane? */
export function isPassableInLane(kind: ObstacleKind): boolean {
  return kind === 'low' || kind === 'high' || kind === 'laserLow';
}
