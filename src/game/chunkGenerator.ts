import { LANES, ROW_TIME_MIN, ROW_TIME_START, type Lane } from './constants';
import { isPassableInLane, type ObstacleKind } from './entities/Obstacle';
import type { Rng } from './rng';

export type Cell = ObstacleKind | null;

/** One row of obstacles across the three lanes at a single track position. */
export type RowSpec = {
  z: number;
  /** Indexed by lane + 1. */
  cells: [Cell, Cell, Cell];
  /** Drones only: lane each drone starts in before gliding into place. */
  droneFrom: [Lane, Lane, Lane];
  /** The lane that is guaranteed to be escapable in this row. */
  safeLane: Lane;
};

type Pattern = 'scatter' | 'wall' | 'hurdles' | 'drones' | 'slalom' | 'breather';

const idx = (lane: Lane) => lane + 1;

/**
 * Procedural chunk-based generator.
 *
 * Guarantee: there is always a "safe lane" path through every row. The safe
 * lane moves by at most one lane between consecutive rows, a newly entered safe
 * cell is always empty (you can't be asked to jump mid lane-change), and a
 * jump/slide in the safe lane is never immediately followed by another one, so
 * there is always time to land. Rows are spaced in *time* (not distance) so the
 * reaction window stays fair as speed rises.
 */
export class ChunkGenerator {
  private safeLane: Lane = 0;
  private prevSafeCell: Cell = null;
  private queue: Pattern[] = [];
  private patternRowsLeft = 0;
  private pattern: Pattern = 'breather';
  nextZ: number;

  constructor(
    private rng: Rng,
    startZ: number,
  ) {
    this.nextZ = startZ;
  }

  /** Difficulty 0..1 → seconds between rows. */
  static rowTime(difficulty: number) {
    return ROW_TIME_START + (ROW_TIME_MIN - ROW_TIME_START) * difficulty;
  }

  private choosePattern(difficulty: number): Pattern {
    const r = this.rng.next();
    if (difficulty < 0.08) return r < 0.6 ? 'scatter' : 'hurdles';
    if (r < 0.1) return 'breather';
    if (r < 0.32) return 'scatter';
    if (r < 0.5) return 'wall';
    if (r < 0.66) return 'hurdles';
    if (r < 0.82) return 'slalom';
    return difficulty > 0.15 ? 'drones' : 'scatter';
  }

  private moveSafeLane(allowMove: boolean, bias = 0.5) {
    if (!allowMove || !this.rng.chance(bias)) return false;
    const options = LANES.filter((l) => Math.abs(l - this.safeLane) === 1);
    this.safeLane = this.rng.pick(options);
    return true;
  }

  /** Produces the next obstacle row. `speed` is the current run speed. */
  nextRow(speed: number, difficulty: number): RowSpec {
    if (this.patternRowsLeft <= 0) {
      this.pattern = this.choosePattern(difficulty);
      this.patternRowsLeft = this.pattern === 'breather' ? 1 : this.rng.int(3, 5);
    }
    this.patternRowsLeft--;

    const rng = this.rng;
    const cells: [Cell, Cell, Cell] = [null, null, null];
    const droneFrom: [Lane, Lane, Lane] = [-1, 0, 1];
    const density = 0.35 + 0.45 * difficulty;
    let spacing = 1;

    const moved = this.moveSafeLane(
      this.pattern !== 'hurdles',
      this.pattern === 'slalom' ? 1 : 0.45,
    );
    const safe = this.safeLane;
    // The safe cell may hold a jump/slide only if we didn't just move into it
    // and the previous safe cell was empty.
    const safeMayHaveObstacle = !moved && this.prevSafeCell === null;

    switch (this.pattern) {
      case 'breather':
        spacing = 1.6;
        break;
      case 'scatter':
        for (const lane of LANES) {
          if (lane === safe) continue;
          if (rng.chance(density)) {
            cells[idx(lane)] = rng.pick<ObstacleKind>(
              difficulty < 0.1 ? ['low', 'high', 'block'] : ['low', 'high', 'block', 'block'],
            );
          }
        }
        if (safeMayHaveObstacle && rng.chance(0.3 + 0.3 * difficulty)) {
          cells[idx(safe)] = rng.chance(0.5) ? 'low' : 'high';
        }
        break;
      case 'wall':
        for (const lane of LANES) if (lane !== safe) cells[idx(lane)] = 'block';
        spacing = 1.1;
        break;
      case 'hurdles': {
        // A full row of the same hurdle: everyone must jump (or slide).
        if (safeMayHaveObstacle) {
          const kind: ObstacleKind = rng.chance(0.5) ? 'low' : 'high';
          for (const lane of LANES) cells[idx(lane)] = kind;
        } else {
          for (const lane of LANES) if (lane !== safe && rng.chance(density)) cells[idx(lane)] = 'block';
        }
        break;
      }
      case 'slalom':
        for (const lane of LANES) {
          if (lane !== safe && (Math.abs(lane - safe) === 1 || rng.chance(density))) {
            cells[idx(lane)] = 'block';
          }
        }
        spacing = 0.9;
        break;
      case 'drones':
        for (const lane of LANES) {
          if (lane === safe) continue;
          if (rng.chance(0.55 + 0.3 * difficulty)) {
            cells[idx(lane)] = 'drone';
            // Drones may start anywhere (even the safe lane) because they finish
            // moving long before they reach the runner.
            droneFrom[idx(lane)] = rng.pick(LANES);
          } else if (rng.chance(density * 0.5)) {
            cells[idx(lane)] = 'block';
          }
        }
        break;
    }

    // Belt and braces: the safe cell can only ever be empty, low or high.
    const safeCell = cells[idx(safe)];
    if (safeCell && !isPassableInLane(safeCell)) cells[idx(safe)] = null;
    this.prevSafeCell = cells[idx(safe)];

    const z = this.nextZ;
    // Spacing is in seconds of travel; pad 8% because speed keeps rising
    // between spawn time and arrival.
    this.nextZ += speed * 1.08 * ChunkGenerator.rowTime(difficulty) * spacing;
    return { z, cells, droneFrom, safeLane: safe };
  }
}
