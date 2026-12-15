import {
  FAST_FALL_VELOCITY,
  GRAVITY,
  JUMP_VELOCITY,
  LANE_SWITCH_TIME,
  SLIDE_TIME,
  type Lane,
} from '../constants';

export type Player = {
  /** Lane the runner is heading to. */
  lane: Lane;
  /** Rendered lane position, tweens toward `lane`. */
  x: number;
  fromX: number;
  switchT: number; // 0..1 progress of the lane tween
  /** Height above the track. */
  y: number;
  vy: number;
  grounded: boolean;
  /** Jetpack flight: hovers at a target height, gravity off. */
  flying: boolean;
  flyHeight: number;
  slideTimer: number; // > 0 while sliding
  /** Accumulates while running; drives the leg animation. */
  runPhase: number;
  jumps: number;
  slides: number;
};

export function createPlayer(): Player {
  return {
    lane: 0,
    x: 0,
    fromX: 0,
    switchT: 1,
    y: 0,
    vy: 0,
    grounded: true,
    flying: false,
    flyHeight: 0,
    slideTimer: 0,
    runPhase: 0,
    jumps: 0,
    slides: 0,
  };
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

export function moveLane(p: Player, dir: -1 | 1): boolean {
  const target = p.lane + dir;
  if (target < -1 || target > 1) return false;
  p.fromX = p.x;
  p.lane = target as Lane;
  p.switchT = 0;
  return true;
}

export function jump(p: Player): boolean {
  if (!p.grounded || p.flying) return false;
  p.slideTimer = 0;
  p.vy = JUMP_VELOCITY;
  p.grounded = false;
  p.jumps++;
  return true;
}

export function slide(p: Player): boolean {
  if (p.flying) return false;
  if (!p.grounded) {
    // Swipe down in the air: slam down and slide on landing.
    p.vy = Math.min(p.vy, FAST_FALL_VELOCITY);
    p.slideTimer = SLIDE_TIME;
    p.slides++;
    return true;
  }
  p.slideTimer = SLIDE_TIME;
  p.slides++;
  return true;
}

export function isSliding(p: Player): boolean {
  return p.slideTimer > 0 && p.grounded;
}

export function startFlying(p: Player, height: number) {
  p.flying = true;
  p.flyHeight = height;
  p.grounded = false;
  p.slideTimer = 0;
  p.vy = 0;
}

export function stopFlying(p: Player) {
  p.flying = false;
  p.vy = 0;
}

export function updatePlayer(p: Player, dt: number, speed: number, climbRate = 9) {
  if (p.switchT < 1) {
    p.switchT = Math.min(1, p.switchT + dt / LANE_SWITCH_TIME);
    p.x = p.fromX + (p.lane - p.fromX) * easeOutCubic(p.switchT);
  } else {
    p.x = p.lane;
  }

  if (p.flying) {
    const diff = p.flyHeight - p.y;
    p.y += Math.sign(diff) * Math.min(Math.abs(diff), climbRate * dt);
  } else if (!p.grounded) {
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
    }
  } else if (p.slideTimer > 0) {
    p.slideTimer = Math.max(0, p.slideTimer - dt);
  }

  p.runPhase += dt * (6 + speed * 0.25);
}
