import { ChunkGenerator, type TutorialStep } from './chunkGenerator';
import {
  BODY_HEIGHT,
  BOSS_REWARD,
  BODY_HEIGHT_SLIDING,
  COIN_PICKUP_X,
  COIN_PICKUP_Z,
  COIN_POOL_SIZE,
  DESPAWN_BEHIND,
  DRONE_MOVE_END,
  DRONE_MOVE_START,
  GRACE_TIME,
  HOVERBOARD_DURATION,
  JETPACK_CLIMB,
  JETPACK_HEIGHT,
  LANES,
  LOW_BARRIER_HEIGHT,
  MAGNET_PULL_SPEED,
  MAGNET_RANGE_Z,
  PLAYER_DEPTH,
  POOL_SIZE,
  POWERUP_BASE,
  POWERUP_LEVEL_BONUS,
  POWERUP_POOL_SIZE,
  REVIVE_CLEAR_AHEAD,
  REVIVE_GRACE_TIME,
  SPEED_MAX,
  SPEED_RAMP_SECONDS,
  SPEED_START,
  START_CLEARANCE,
  VIEW_DISTANCE,
} from './constants';
import { createCoin, resetCoin, type Coin } from './entities/Coin';
import { createObstacle, resetObstacle, type Obstacle } from './entities/Obstacle';
import {
  createPlayer,
  isSliding,
  jump,
  moveLane,
  slide,
  startFlying,
  stopFlying,
  updatePlayer,
  type Player,
} from './entities/Player';
import { createPowerUp, resetPowerUp, type PowerUp, type PowerUpKind } from './entities/PowerUp';
import { Pool } from './pool';
import { createRng } from './rng';

export type Phase = 'running' | 'crashing' | 'over';
export type Action = 'left' | 'right' | 'jump' | 'slide' | 'hoverboard';

/** Things that happened this step; the UI layer turns them into sound/haptics/effects. */
export type GameEvents = {
  crashed: boolean;
  jumped: boolean;
  slid: boolean;
  laneChanged: boolean;
  landed: boolean;
  bumped: boolean;
  /** Coins picked up this step (already multiplied). */
  coins: number;
  powerUp: PowerUpKind | null;
  /** A shield or hoverboard absorbed a crash. */
  saved: 'shield' | 'hoverboard' | null;
  revived: boolean;
  /** Dodged a wall/drone by a lane at the last moment. */
  nearMiss: boolean;
  /** A tunnel or boss section is coming up (fires once, a few seconds ahead). */
  sectionAhead: 'tunnel' | 'boss' | null;
  /** Coins awarded for outlasting the boss (0 = nothing this step). */
  bossCleared: number;
  tunnelCleared: boolean;
  tutorialDone: boolean;
};

/** A tunnel or boss stretch of track, as spawned by the generator. */
export type SectionSpan = {
  kind: 'tunnel' | 'boss';
  startZ: number;
  endZ: number;
  announced: boolean;
  cleared: boolean;
};

/** The boss drone's on-screen state (purely visual; its lasers are obstacles). */
export type BossState = {
  /** 0 = gone, 1 = fully arrived. */
  presence: number;
  /** Lane position it hovers over. */
  x: number;
  /** True once its section is over and it is flying off. */
  leaving: boolean;
};

/** Seconds left on each timed effect (0 = off). */
export type Effects = {
  magnet: number;
  jetpack: number;
  multiplier: number;
  hoverboard: number;
  shield: boolean;
};

export type UpgradeLevels = { magnet: number; jetpack: number; multiplier: number };

export type GameOptions = {
  demo?: boolean;
  upgrades?: UpgradeLevels;
  /** Hoverboards the player owns at the start of the run. */
  hoverboards?: number;
  /** First run: open with the scripted lesson. */
  tutorial?: boolean;
};

export type TutorialState = {
  /** Lesson rows not yet passed, nearest first. */
  rows: { z: number; step: TutorialStep; safeLane: number }[];
};

export type GameState = {
  phase: Phase;
  time: number;
  /** Distance travelled = player's absolute z. */
  distance: number;
  speed: number;
  difficulty: number;
  score: number;
  scoreExact: number;
  /** Coins collected this run (after multiplier). */
  coins: number;
  player: Player;
  obstacles: Pool<Obstacle>;
  coinPool: Pool<Coin>;
  powerUps: Pool<PowerUp>;
  generator: ChunkGenerator;
  effects: Effects;
  /** Full duration of each timed effect, for HUD rings. */
  durations: Record<'magnet' | 'jetpack' | 'multiplier' | 'hoverboard', number>;
  hoverboards: number;
  /** Seconds of invulnerability left (after a save, revive or jetpack landing). */
  grace: number;
  revived: boolean;
  /** Seconds since the crash, drives shake/glitch. */
  crashTime: number;
  /** Obstacle the player hit, for the crash effect. */
  crashedInto: Obstacle | null;
  events: GameEvents;
  /** Attract mode for the Home screen: no obstacles, never crashes. */
  demo: boolean;
  skyCoinZ: number;
  skyLane: number;
  /** Game time of the last lane change, for near-miss detection. */
  lastLaneChange: number;
  /** Real seconds of slow motion left. */
  slowMo: number;
  /** Recent and upcoming tunnel/boss sections (oldest dropped). */
  sections: SectionSpan[];
  boss: BossState;
  bossesCleared: number;
  tunnelsCleared: number;
  /** Non-null while the first-run lesson is playing. */
  tutorial: TutorialState | null;
  /** Which move the on-screen hint is asking for right now. */
  hint: TutorialStep | null;
};

export const NEAR_MISS_WINDOW = 0.45;
export const SLOWMO_DURATION = 0.3;
export const SLOWMO_SCALE = 0.35;

export const CRASH_DURATION = 1.0;

const emptyEvents = (): GameEvents => ({
  crashed: false,
  jumped: false,
  slid: false,
  laneChanged: false,
  landed: false,
  bumped: false,
  coins: 0,
  powerUp: null,
  saved: null,
  revived: false,
  nearMiss: false,
  sectionAhead: null,
  bossCleared: 0,
  tunnelCleared: false,
  tutorialDone: false,
});

export function powerUpDuration(kind: keyof typeof POWERUP_BASE, level: number) {
  return POWERUP_BASE[kind] * (1 + POWERUP_LEVEL_BONUS * level);
}

export function createGame(seed = Date.now(), opts: GameOptions = {}): GameState {
  const rng = createRng(seed);
  const up = opts.upgrades ?? { magnet: 0, jetpack: 0, multiplier: 0 };
  const generator = new ChunkGenerator(rng, START_CLEARANCE);
  const tutorial: TutorialState | null =
    opts.tutorial && !opts.demo
      ? { rows: generator.queueTutorial().map((r) => ({ z: r.z, step: r.tutorial!, safeLane: r.safeLane })) }
      : null;
  return {
    phase: 'running',
    time: 0,
    distance: 0,
    speed: SPEED_START,
    difficulty: 0,
    score: 0,
    scoreExact: 0,
    coins: 0,
    player: createPlayer(),
    obstacles: new Pool(POOL_SIZE, createObstacle),
    coinPool: new Pool(COIN_POOL_SIZE, createCoin),
    powerUps: new Pool(POWERUP_POOL_SIZE, createPowerUp),
    generator,
    effects: { magnet: 0, jetpack: 0, multiplier: 0, hoverboard: 0, shield: false },
    durations: {
      magnet: powerUpDuration('magnet', up.magnet),
      jetpack: powerUpDuration('jetpack', up.jetpack),
      multiplier: powerUpDuration('multiplier', up.multiplier),
      hoverboard: HOVERBOARD_DURATION,
    },
    hoverboards: opts.hoverboards ?? 0,
    grace: 0,
    revived: false,
    crashTime: 0,
    crashedInto: null,
    events: emptyEvents(),
    demo: opts.demo ?? false,
    skyCoinZ: 0,
    skyLane: 0,
    lastLaneChange: -10,
    slowMo: 0,
    sections: [],
    boss: { presence: 0, x: 0, leaving: false },
    bossesCleared: 0,
    tunnelsCleared: 0,
    tutorial,
    hint: null,
  };
}

/** Has the player made the move this lesson row asks for? */
function lessonDone(state: GameState, row: TutorialState['rows'][number]) {
  const p = state.player;
  switch (row.step) {
    case 'left':
    case 'right':
      return p.lane === row.safeLane;
    case 'jump':
      return !p.grounded;
    case 'slide':
      return isSliding(p);
    case 'coins':
      return true;
  }
}

/**
 * Drives the first-run lesson: shows the hint as a row approaches and slows
 * time almost to a stop until the player makes the right move. Returns the
 * time scale for this step.
 */
function updateTutorial(state: GameState): number {
  const t = state.tutorial;
  state.hint = null;
  if (!t) return 1;
  while (t.rows.length && t.rows[0].z - state.distance < -2.5) t.rows.shift();
  const row = t.rows[0];
  if (!row) {
    state.tutorial = null;
    state.events.tutorialDone = true;
    return 1;
  }
  const rel = row.z - state.distance;
  if (rel > 32) return 1;
  state.hint = row.step;
  if (lessonDone(state, row)) return 1;
  // ease time down to a full stop just before the move has to happen
  // (the jump stop is late enough that the jump clears the barrier)
  const stopAt = row.step === 'jump' ? state.speed * 0.22 : row.step === 'slide' ? 3.5 : 6;
  const slowFrom = stopAt + 6;
  if (rel >= slowFrom) return 1;
  return Math.max(0, (rel - stopAt) / (slowFrom - stopAt)) ** 2;
}

export function speedAt(time: number) {
  return SPEED_START + (SPEED_MAX - SPEED_START) * (1 - Math.exp(-time / SPEED_RAMP_SECONDS));
}

export function difficultyAt(time: number) {
  return Math.min(1, time / 130);
}

export function multiplier(state: GameState) {
  return state.effects.multiplier > 0 ? 2 : 1;
}

export function applyAction(state: GameState, action: Action) {
  if (state.phase !== 'running') return;
  const p = state.player;
  const ev = state.events;
  switch (action) {
    case 'left':
    case 'right':
      if (moveLane(p, action === 'left' ? -1 : 1)) {
        ev.laneChanged = true;
        state.lastLaneChange = state.time;
      } else ev.bumped = true;
      break;
    case 'jump':
      if (jump(p)) ev.jumped = true;
      break;
    case 'slide':
      if (slide(p)) ev.slid = true;
      break;
    case 'hoverboard':
      if (state.hoverboards > 0 && state.effects.hoverboard <= 0) {
        state.hoverboards--;
        state.effects.hoverboard = state.durations.hoverboard;
        ev.powerUp = 'hoverboard';
      }
      break;
  }
}

function activatePowerUp(state: GameState, kind: PowerUp['kind']) {
  const fx = state.effects;
  switch (kind) {
    case 'magnet':
      fx.magnet = state.durations.magnet;
      break;
    case 'multiplier':
      fx.multiplier = state.durations.multiplier;
      break;
    case 'shield':
      fx.shield = true;
      break;
    case 'jetpack':
      fx.jetpack = state.durations.jetpack;
      startFlying(state.player, JETPACK_HEIGHT);
      state.skyCoinZ = state.distance + 12;
      state.skyLane = state.player.lane;
      break;
  }
  state.events.powerUp = kind;
}

function spawnRows(state: GameState) {
  const gen = state.generator;
  while (gen.nextZ < state.distance + VIEW_DISTANCE) {
    const row = gen.nextRow(state.speed, state.difficulty);
    for (const lane of LANES) {
      const kind = row.cells[lane + 1];
      if (!kind) continue;
      const o = state.obstacles.acquire();
      if (!o) break; // pool exhausted: skip, never allocate
      resetObstacle(o, kind, lane, row.z, kind === 'drone' ? row.droneFrom[lane + 1] : lane);
    }
    for (const c of row.coins) {
      const coin = state.coinPool.acquire();
      if (!coin) break;
      resetCoin(coin, c.lane, c.z, c.y);
    }
    if (row.powerUp) {
      const pu = state.powerUps.acquire();
      if (pu) resetPowerUp(pu, row.powerUp, row.safeLane, row.z);
    }
    if (row.section !== 'normal') {
      const last = state.sections[state.sections.length - 1];
      if (row.sectionStart || !last) {
        state.sections.push({ kind: row.section, startZ: row.z, endZ: row.z, announced: false, cleared: false });
        if (state.sections.length > 4) state.sections.shift();
      } else {
        last.endZ = row.z;
      }
    }
  }
}

/** Lane the boss should hover over: the middle of its next volley of lasers. */
function bossTargetX(state: GameState): number | null {
  const items = state.obstacles.items;
  let bestZ = Infinity;
  for (let i = 0; i < items.length; i++) {
    const o = items[i];
    if (!o.active || (o.kind !== 'laser' && o.kind !== 'laserLow')) continue;
    if (o.z - state.distance > 3 && o.z < bestZ) bestZ = o.z;
  }
  if (bestZ === Infinity) return null;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < items.length; i++) {
    const o = items[i];
    if (o.active && o.z === bestZ && (o.kind === 'laser' || o.kind === 'laserLow')) {
      sum += o.x;
      n++;
    }
  }
  return n ? sum / n : null;
}

function updateSections(state: GameState, dt: number) {
  const ev = state.events;
  const d = state.distance;
  let bossActive = false;
  for (const s of state.sections) {
    if (!s.announced && d > s.startZ - 110) {
      s.announced = true;
      ev.sectionAhead = s.kind;
    }
    if (!s.cleared && d > s.endZ + 3) {
      s.cleared = true;
      if (s.kind === 'boss') {
        const reward = BOSS_REWARD * multiplier(state);
        state.coins += reward;
        ev.bossCleared = reward;
        state.bossesCleared++;
      } else {
        ev.tunnelCleared = true;
        state.tunnelsCleared++;
      }
    }
    if (s.kind === 'boss' && d > s.startZ - 95 && d < s.endZ + 30) {
      bossActive = true;
      state.boss.leaving = d > s.endZ + 1;
    }
  }
  const boss = state.boss;
  const target = bossActive && !boss.leaving ? 1 : 0;
  boss.presence += (target - boss.presence) * Math.min(1, dt * (target ? 1.2 : 1.8));
  if (boss.presence < 0.01 && !bossActive) {
    boss.presence = 0;
    boss.leaving = false;
  }
  const tx = bossTargetX(state);
  if (tx !== null) boss.x += (tx - boss.x) * Math.min(1, dt * 4);
}

/** While flying, lay a snaking trail of sky coins ahead of the runner. */
function spawnSkyCoins(state: GameState) {
  const ahead = state.distance + 55;
  // stop early enough that the trail ends when the jetpack does
  const endZ = state.distance + state.effects.jetpack * state.speed;
  let i = 0;
  while (state.skyCoinZ < ahead && state.skyCoinZ < endZ) {
    const coin = state.coinPool.acquire();
    if (!coin) return;
    resetCoin(coin, state.skyLane, state.skyCoinZ, JETPACK_HEIGHT + 0.4);
    state.skyCoinZ += 2.4;
    if (++i % 7 === 0 || Math.floor(state.skyCoinZ / 2.4) % 9 === 0) {
      const next = state.skyLane + (Math.random() < 0.5 ? -1 : 1);
      state.skyLane = Math.max(-1, Math.min(1, next));
    }
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Does the obstacle hit the player in their current pose? */
export function collides(p: Player, o: Obstacle, distance: number): boolean {
  const rel = o.z - distance;
  if (Math.abs(rel) > (o.depth + PLAYER_DEPTH) / 2) return false;
  if (Math.abs(o.x - p.x) > 0.55) return false;
  switch (o.kind) {
    case 'low':
      return p.y < LOW_BARRIER_HEIGHT;
    case 'high':
      return !isSliding(p) && p.y < 2.2;
    case 'block':
      return p.y < 2.5;
    case 'drone':
      return p.y < 2.2;
    case 'laser':
      return p.y < 2.6;
    case 'laserLow':
      return p.y < LOW_BARRIER_HEIGHT * 0.85;
  }
}

function updateEffects(state: GameState, dt: number) {
  const fx = state.effects;
  const p = state.player;
  fx.magnet = Math.max(0, fx.magnet - dt);
  fx.multiplier = Math.max(0, fx.multiplier - dt);
  fx.hoverboard = Math.max(0, fx.hoverboard - dt);
  if (fx.jetpack > 0) {
    fx.jetpack = Math.max(0, fx.jetpack - dt);
    if (fx.jetpack === 0) {
      stopFlying(p);
      // grace covers the fall plus a moment to pick a lane
      state.grace = Math.max(state.grace, GRACE_TIME + 0.6);
    }
  }
  state.grace = Math.max(0, state.grace - dt);
}

function updateCoins(state: GameState, dt: number) {
  const p = state.player;
  const items = state.coinPool.items;
  const magnet = state.effects.magnet > 0;
  const bodyTop = p.y + (isSliding(p) ? BODY_HEIGHT_SLIDING : BODY_HEIGHT);
  const mult = multiplier(state);
  for (let i = 0; i < items.length; i++) {
    const c = items[i];
    if (!c.active) continue;
    let rel = c.z - state.distance;
    if (rel < -DESPAWN_BEHIND) {
      state.coinPool.release(c);
      continue;
    }
    if (magnet && rel > -1 && rel < MAGNET_RANGE_Z) c.pulled = true;
    if (c.pulled) {
      const k = Math.min(1, dt * 10);
      c.x += (p.x - c.x) * k;
      c.y += (p.y + 0.9 - c.y) * k;
      c.z -= MAGNET_PULL_SPEED * dt;
      rel = c.z - state.distance;
    }
    const reachX = c.pulled ? 0.9 : COIN_PICKUP_X;
    if (
      Math.abs(rel) < COIN_PICKUP_Z + (c.pulled ? 0.6 : 0) &&
      Math.abs(c.x - p.x) < reachX &&
      c.y > p.y - 0.5 &&
      c.y < bodyTop + 0.2
    ) {
      state.coinPool.release(c);
      state.coins += mult;
      state.events.coins += mult;
    }
  }
}

function updatePowerUps(state: GameState) {
  const p = state.player;
  const items = state.powerUps.items;
  for (let i = 0; i < items.length; i++) {
    const pu = items[i];
    if (!pu.active) continue;
    const rel = pu.z - state.distance;
    if (rel < -DESPAWN_BEHIND) {
      state.powerUps.release(pu);
      continue;
    }
    if (Math.abs(rel) < 1.1 && Math.abs(pu.x - p.x) < 0.6 && p.y < 2.4) {
      state.powerUps.release(pu);
      activatePowerUp(state, pu.kind);
    }
  }
}

/** Tries to absorb a crash with the shield, then the hoverboard. */
function absorbCrash(state: GameState): boolean {
  const fx = state.effects;
  if (fx.shield) {
    fx.shield = false;
    state.events.saved = 'shield';
  } else if (fx.hoverboard > 0) {
    fx.hoverboard = 0;
    state.events.saved = 'hoverboard';
  } else {
    return false;
  }
  state.grace = GRACE_TIME;
  return true;
}

/** Advances the simulation by `dt` seconds. Pure logic, no rendering. */
export function step(state: GameState, realDt: number) {
  // Clamp huge frame gaps (app resume, debugger) so nothing tunnels.
  let dt = Math.min(realDt, 1 / 20);
  if (state.slowMo > 0) {
    state.slowMo = Math.max(0, state.slowMo - dt);
    dt *= SLOWMO_SCALE;
  }
  const ev = state.events;
  const p = state.player;

  if (state.phase === 'crashing') {
    state.crashTime += dt;
    state.speed = Math.max(0, state.speed - state.speed * 6 * dt);
    state.distance += state.speed * dt;
    if (state.crashTime >= CRASH_DURATION) state.phase = 'over';
    return;
  }
  if (state.phase !== 'running') return;

  if (state.demo) {
    state.time += dt;
    state.speed = SPEED_START * 0.8;
    state.distance += state.speed * dt;
    updatePlayer(p, dt, state.speed);
    return;
  }
  dt *= updateTutorial(state);
  state.time += dt;
  state.speed = speedAt(state.time);
  state.difficulty = difficultyAt(state.time);
  state.distance += state.speed * dt;
  state.scoreExact += state.speed * dt * multiplier(state);
  state.score = Math.floor(state.scoreExact);

  updateEffects(state, dt);
  const wasGrounded = p.grounded;
  updatePlayer(p, dt, state.speed, JETPACK_CLIMB);
  if (!wasGrounded && p.grounded) ev.landed = true;

  spawnRows(state);
  if (state.effects.jetpack > 0.5) spawnSkyCoins(state);
  updateCoins(state, dt);
  updatePowerUps(state);
  updateSections(state, dt);

  const items = state.obstacles.items;
  for (let i = 0; i < items.length; i++) {
    const o = items[i];
    if (!o.active) continue;
    const rel = o.z - state.distance;
    if (rel < -DESPAWN_BEHIND) {
      state.obstacles.release(o);
      continue;
    }
    if (o.kind === 'drone' && o.fromLane !== o.lane) {
      const t = Math.min(1, Math.max(0, (DRONE_MOVE_START - rel) / (DRONE_MOVE_START - DRONE_MOVE_END)));
      o.x = o.fromLane + (o.lane - o.fromLane) * smooth(t);
    }
    // the lesson is forgiving: no crashes until it's over
    if (!o.passed && state.grace <= 0 && !state.tutorial && collides(p, o, state.distance)) {
      o.passed = true;
      if (absorbCrash(state)) continue;
      state.phase = 'crashing';
      state.crashTime = 0;
      state.crashedInto = o;
      ev.crashed = true;
      return;
    }
    if (!o.passed && rel < -(o.depth + PLAYER_DEPTH) / 2) {
      o.passed = true;
      if (
        (o.kind === 'block' || o.kind === 'drone' || o.kind === 'laser') &&
        Math.abs(o.x - p.x) < 1.15 &&
        state.time - state.lastLaneChange < NEAR_MISS_WINDOW
      ) {
        ev.nearMiss = true;
        state.slowMo = SLOWMO_DURATION;
      }
    }
  }
}

export function canRevive(state: GameState) {
  return state.phase !== 'running' && !state.revived && !state.demo;
}

/** Second chance: clears the obstacles around the runner and resumes. */
export function revive(state: GameState): boolean {
  if (!canRevive(state)) return false;
  const items = state.obstacles.items;
  for (let i = 0; i < items.length; i++) {
    const o = items[i];
    if (!o.active) continue;
    const rel = o.z - state.distance;
    if (rel > -DESPAWN_BEHIND && rel < REVIVE_CLEAR_AHEAD) state.obstacles.release(o);
  }
  const p = state.player;
  p.y = 0;
  p.vy = 0;
  p.grounded = true;
  p.flying = false;
  p.slideTimer = 0;
  p.x = p.lane;
  p.switchT = 1;
  state.effects.jetpack = 0;
  state.phase = 'running';
  state.crashTime = 0;
  state.crashedInto = null;
  state.speed = speedAt(state.time);
  state.grace = REVIVE_GRACE_TIME;
  state.revived = true;
  state.events.revived = true;
  return true;
}

/** Clears this frame's events once the UI layer has reacted to them. */
export function clearEvents(state: GameState) {
  const ev = state.events;
  ev.crashed = ev.jumped = ev.slid = ev.laneChanged = ev.landed = ev.bumped = ev.revived = ev.nearMiss = false;
  ev.coins = 0;
  ev.powerUp = null;
  ev.saved = null;
  ev.sectionAhead = null;
  ev.bossCleared = 0;
  ev.tunnelCleared = false;
  ev.tutorialDone = false;
}
