import { ChunkGenerator } from './chunkGenerator';
import {
  DESPAWN_BEHIND,
  DRONE_MOVE_END,
  DRONE_MOVE_START,
  LANES,
  LOW_BARRIER_HEIGHT,
  PLAYER_DEPTH,
  POOL_SIZE,
  SPEED_MAX,
  SPEED_RAMP_SECONDS,
  SPEED_START,
  START_CLEARANCE,
  VIEW_DISTANCE,
} from './constants';
import { createObstacle, resetObstacle, type Obstacle } from './entities/Obstacle';
import {
  createPlayer,
  isSliding,
  jump,
  moveLane,
  slide,
  updatePlayer,
  type Player,
} from './entities/Player';
import { Pool } from './pool';
import { createRng } from './rng';

export type Phase = 'running' | 'crashing' | 'over';
export type Action = 'left' | 'right' | 'jump' | 'slide';

/** Things that happened this step; the UI layer turns them into sound/haptics. */
export type GameEvents = {
  crashed: boolean;
  jumped: boolean;
  slid: boolean;
  laneChanged: boolean;
  landed: boolean;
  bumped: boolean;
};

export type GameState = {
  phase: Phase;
  time: number;
  /** Distance travelled = player's absolute z. */
  distance: number;
  speed: number;
  difficulty: number;
  score: number;
  player: Player;
  obstacles: Pool<Obstacle>;
  generator: ChunkGenerator;
  /** Seconds since the crash, drives shake/glitch. */
  crashTime: number;
  /** Obstacle the player hit, for the crash effect. */
  crashedInto: Obstacle | null;
  events: GameEvents;
  /** Attract mode for the Home screen: no obstacles, never crashes. */
  demo: boolean;
};

export const CRASH_DURATION = 1.0;

const emptyEvents = (): GameEvents => ({
  crashed: false,
  jumped: false,
  slid: false,
  laneChanged: false,
  landed: false,
  bumped: false,
});

export function createGame(seed = Date.now(), opts: { demo?: boolean } = {}): GameState {
  const rng = createRng(seed);
  return {
    phase: 'running',
    time: 0,
    distance: 0,
    speed: SPEED_START,
    difficulty: 0,
    score: 0,
    player: createPlayer(),
    obstacles: new Pool(POOL_SIZE, createObstacle),
    generator: new ChunkGenerator(rng, START_CLEARANCE),
    crashTime: 0,
    crashedInto: null,
    events: emptyEvents(),
    demo: opts.demo ?? false,
  };
}

export function speedAt(time: number) {
  return SPEED_START + (SPEED_MAX - SPEED_START) * (1 - Math.exp(-time / SPEED_RAMP_SECONDS));
}

export function difficultyAt(time: number) {
  return Math.min(1, time / 150);
}

export function applyAction(state: GameState, action: Action) {
  if (state.phase !== 'running') return;
  const p = state.player;
  const ev = state.events;
  switch (action) {
    case 'left':
      if (moveLane(p, -1)) ev.laneChanged = true;
      else ev.bumped = true;
      break;
    case 'right':
      if (moveLane(p, 1)) ev.laneChanged = true;
      else ev.bumped = true;
      break;
    case 'jump':
      if (jump(p)) ev.jumped = true;
      break;
    case 'slide':
      if (slide(p)) ev.slid = true;
      break;
  }
}

function spawnRows(state: GameState) {
  const gen = state.generator;
  while (gen.nextZ < state.distance + VIEW_DISTANCE) {
    const row = gen.nextRow(state.speed, state.difficulty);
    for (const lane of LANES) {
      const kind = row.cells[lane + 1];
      if (!kind) continue;
      const o = state.obstacles.acquire();
      if (!o) return; // pool exhausted: skip, never allocate
      resetObstacle(o, kind, lane, row.z, kind === 'drone' ? row.droneFrom[lane + 1] : lane);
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
      return !isSliding(p);
    case 'block':
    case 'drone':
      return true;
  }
}

/** Advances the simulation by `dt` seconds. Pure logic, no rendering. */
export function step(state: GameState, dt: number) {
  // Clamp huge frame gaps (app resume, debugger) so nothing tunnels.
  dt = Math.min(dt, 1 / 20);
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

  state.time += dt;
  if (state.demo) {
    state.speed = SPEED_START * 0.8;
    state.distance += state.speed * dt;
    updatePlayer(p, dt, state.speed);
    return;
  }
  state.speed = speedAt(state.time);
  state.difficulty = difficultyAt(state.time);
  state.distance += state.speed * dt;
  state.score = Math.floor(state.distance);

  const wasGrounded = p.grounded;
  updatePlayer(p, dt, state.speed);
  if (!wasGrounded && p.grounded) ev.landed = true;

  spawnRows(state);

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
    if (!o.passed && collides(p, o, state.distance)) {
      state.phase = 'crashing';
      state.crashTime = 0;
      state.crashedInto = o;
      ev.crashed = true;
      return;
    }
    if (rel < -(o.depth + PLAYER_DEPTH) / 2) o.passed = true;
  }
}

/** Clears this frame's events once the UI layer has reacted to them. */
export function clearEvents(state: GameState) {
  const ev = state.events;
  ev.crashed = ev.jumped = ev.slid = ev.laneChanged = ev.landed = ev.bumped = false;
}
