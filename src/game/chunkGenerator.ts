import {
  BOSS_ROWS,
  COIN_HEIGHT,
  FIRST_SECTION_Z,
  COIN_SPACING,
  GRAVITY,
  JUMP_VELOCITY,
  LANES,
  POWERUP_INTERVAL,
  ROW_TIME_MIN,
  ROW_TIME_START,
  SECTION_GAP,
  TUNNEL_ROWS,
  type Lane,
} from './constants';
import { isPassableInLane, type ObstacleKind } from './entities/Obstacle';
import { PICKUP_KINDS, type PickupKind } from './entities/PowerUp';
import type { Rng } from './rng';

export type CoinSpec = { z: number; lane: number; y: number };

export type Cell = ObstacleKind | null;

/** Stretches of track with their own look and obstacle mix. */
export type Section = 'normal' | 'tunnel' | 'boss';

/** One row of obstacles across the three lanes at a single track position. */
export type RowSpec = {
  z: number;
  /** Indexed by lane + 1. */
  cells: [Cell, Cell, Cell];
  /** Drones only: lane each drone starts in before gliding into place. */
  droneFrom: [Lane, Lane, Lane];
  /** The lane that is guaranteed to be escapable in this row. */
  safeLane: Lane;
  /** Coins in the stretch leading up to (and over) this row. */
  coins: CoinSpec[];
  /** A power-up pickup sitting in the safe lane at this row, if any. */
  powerUp: PickupKind | null;
  section: Section;
  /** First row of a new tunnel/boss section. */
  sectionStart: boolean;
  /** First-run tutorial rows say which move they teach. */
  tutorial?: TutorialStep;
};

export type TutorialStep = 'left' | 'right' | 'jump' | 'slide' | 'coins';

/** Spacing between scripted tutorial rows, in units. */
const TUTORIAL_GAP = 34;

const AIRTIME = (2 * JUMP_VELOCITY) / GRAVITY;

type Pattern = 'scatter' | 'wall' | 'hurdles' | 'drones' | 'slalom' | 'breather' | 'laser';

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
  private prevZ: number;
  private nextPowerUpZ: number;
  section: Section = 'normal';
  private sectionRowsLeft = 0;
  private nextSectionZ: number;
  private nextSpecial: Exclude<Section, 'normal'> = 'tunnel';
  private scripted: RowSpec[] = [];
  private afterScriptZ = 0;

  constructor(
    private rng: Rng,
    startZ: number,
    /** Sections can be turned off (tests of the plain generator). */
    private sections = true,
  ) {
    this.nextZ = startZ;
    this.prevZ = 4;
    this.nextPowerUpZ = startZ + 140;
    this.nextSectionZ = FIRST_SECTION_Z;
  }

  /**
   * Replaces the opening of the run with a scripted lesson: dodge left, dodge
   * right, jump, slide, then a coin trail. Returns the scripted rows.
   */
  queueTutorial(): RowSpec[] {
    const z0 = this.nextZ;
    const row = (i: number, step: TutorialStep, cells: [Cell, Cell, Cell], safeLane: Lane, coins: CoinSpec[] = []): RowSpec => ({
      z: z0 + i * TUTORIAL_GAP,
      cells,
      droneFrom: [-1, 0, 1],
      safeLane,
      coins,
      powerUp: null,
      section: 'normal',
      sectionStart: false,
      tutorial: step,
    });
    const trail: CoinSpec[] = [];
    for (let k = 0; k < 10; k++) trail.push({ z: z0 + 3.4 * TUTORIAL_GAP + k * COIN_SPACING, lane: k < 5 ? 0 : 1, y: COIN_HEIGHT });
    this.scripted = [
      row(0, 'left', [null, 'block', 'block'], -1),
      row(1, 'right', ['block', null, 'block'], 0),
      row(2, 'jump', ['low', 'low', 'low'], 0),
      row(3, 'slide', ['high', 'high', 'high'], 0),
      row(4.2, 'coins', [null, null, null], 1, trail),
    ];
    this.afterScriptZ = this.scripted[this.scripted.length - 1].z + TUTORIAL_GAP;
    this.nextZ = this.scripted[0].z;
    this.safeLane = 1;
    this.prevSafeCell = null;
    this.nextSectionZ += this.afterScriptZ;
    this.nextPowerUpZ += this.afterScriptZ;
    return [...this.scripted];
  }

  /** Difficulty 0..1 → seconds between rows. */
  static rowTime(difficulty: number) {
    return ROW_TIME_START + (ROW_TIME_MIN - ROW_TIME_START) * difficulty;
  }

  private choosePattern(difficulty: number): Pattern {
    const r = this.rng.next();
    if (this.section === 'boss') return 'laser';
    if (this.section === 'tunnel') {
      // low ceiling: no drones, lots of jumping, sliding and weaving
      if (r < 0.38) return 'hurdles';
      if (r < 0.72) return 'slalom';
      return 'scatter';
    }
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
    const scripted = this.scripted.shift();
    if (scripted) {
      this.prevZ = scripted.z;
      this.nextZ = this.scripted[0]?.z ?? this.afterScriptZ;
      return scripted;
    }
    let sectionStart = false;
    if (this.sections && this.section === 'normal' && this.nextZ >= this.nextSectionZ) {
      this.section = this.nextSpecial;
      this.nextSpecial = this.section === 'tunnel' ? 'boss' : 'tunnel';
      this.sectionRowsLeft = this.section === 'boss' ? BOSS_ROWS : this.rng.int(TUNNEL_ROWS[0], TUNNEL_ROWS[1]);
      sectionStart = true;
      // every section opens with an empty row so the safe lane can settle
      this.pattern = 'breather';
      this.patternRowsLeft = 1;
    }
    if (this.section === 'tunnel') difficulty = Math.min(1, difficulty + 0.15);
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
      this.pattern === 'slalom' ? 1 : this.pattern === 'laser' ? 0.6 : 0.45,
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
      case 'laser':
        // the boss either sweeps a knee-high beam across every lane (jump it)
        // or fires vertical beams into every lane but the safe one
        if (safeMayHaveObstacle && rng.chance(0.3)) {
          for (const lane of LANES) cells[idx(lane)] = 'laserLow';
        } else {
          for (const lane of LANES) if (lane !== safe) cells[idx(lane)] = 'laser';
        }
        spacing = 1.15;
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
    const prevZ = this.prevZ;
    this.prevZ = z;
    // Spacing is in seconds of travel; pad 8% because speed keeps rising
    // between spawn time and arrival.
    this.nextZ += speed * 1.08 * ChunkGenerator.rowTime(difficulty) * spacing;

    const section = this.section;

    let powerUp: PickupKind | null = null;
    if (section === 'normal' && z >= this.nextPowerUpZ && cells[idx(safe)] === null) {
      powerUp = rng.pick(PICKUP_KINDS);
      const [lo, hi] = POWERUP_INTERVAL;
      this.nextPowerUpZ = z + speed * (lo + rng.next() * (hi - lo));
    }
    const coins = this.placeCoins(prevZ, z, safe, cells[idx(safe)], speed, powerUp !== null);
    if (section !== 'normal' && --this.sectionRowsLeft <= 0) {
      this.section = 'normal';
      const [lo, hi] = SECTION_GAP;
      this.nextSectionZ = this.nextZ + lo + rng.next() * (hi - lo);
      // breathe out after the section
      this.pattern = 'breather';
      this.patternRowsLeft = 1;
    }
    return { z, cells, droneFrom, safeLane: safe, coins, powerUp, section, sectionStart };
  }

  /**
   * Coins only ever go on the guaranteed-safe path (or in an obstacle-free
   * breather), so collecting them never forces an unavoidable crash.
   */
  private placeCoins(
    prevZ: number,
    z: number,
    safe: Lane,
    safeCell: Cell,
    speed: number,
    hasPowerUp: boolean,
  ): CoinSpec[] {
    const rng = this.rng;
    const coins: CoinSpec[] = [];
    // keep clear of the previous row's blocks (they are 2.4 deep)
    const start = prevZ + 2.6;

    if (this.pattern === 'breather' && rng.chance(0.8)) {
      // zigzag across all lanes through an empty stretch
      let lane = rng.pick(LANES) as number;
      let dir = lane === 1 ? -1 : 1;
      let i = 0;
      for (let cz = start; cz < z - 2.6; cz += COIN_SPACING, i++) {
        coins.push({ z: cz, lane, y: COIN_HEIGHT });
        if (i % 2 === 1) {
          lane += dir;
          if (lane === 1 || lane === -1) dir = -dir;
        }
      }
      return coins;
    }

    if (safeCell === 'low' || safeCell === 'laserLow') {
      // arc that traces the jump over the barrier
      const half = (speed * AIRTIME) / 2;
      for (let d = -half * 0.75; d <= half * 0.75 + 0.01; d += COIN_SPACING) {
        const t = (d + half) / speed;
        const y = JUMP_VELOCITY * t - (GRAVITY / 2) * t * t + COIN_HEIGHT * 0.6;
        coins.push({ z: z + d, lane: safe, y });
      }
      return coins;
    }

    if (safeCell === 'high') {
      // low line you collect while sliding under the gate
      for (let d = -3 * COIN_SPACING; d <= COIN_SPACING; d += COIN_SPACING) {
        coins.push({ z: z + d, lane: safe, y: 0.4 });
      }
      return coins;
    }

    if (!rng.chance(0.65)) return coins;
    const end = hasPowerUp ? z - 3 : z;
    for (let cz = Math.max(start, end - 8 * COIN_SPACING); cz <= end; cz += COIN_SPACING) {
      coins.push({ z: cz, lane: safe, y: COIN_HEIGHT });
    }
    return coins;
  }
}
