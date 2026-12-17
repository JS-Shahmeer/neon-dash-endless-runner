import { describe, expect, it } from '@jest/globals';
import type { RowSpec } from '../chunkGenerator';
import { LOW_BARRIER_HEIGHT } from '../constants';
import { createObstacle, resetObstacle } from '../entities/Obstacle';
import { createPlayer } from '../entities/Player';
import { applyAction, collides, createGame, step, type GameState } from '../engine';

const DT = 1 / 60;

describe('collisions', () => {
  it('low barrier: hits on the ground, clears when high enough', () => {
    const p = createPlayer();
    const o = resetObstacle(createObstacle(), 'low', 0, 10);
    expect(collides(p, o, 10)).toBe(true);
    p.y = LOW_BARRIER_HEIGHT + 0.1;
    expect(collides(p, o, 10)).toBe(false);
  });

  it('high gate: hits standing, clears sliding', () => {
    const p = createPlayer();
    const o = resetObstacle(createObstacle(), 'high', 0, 10);
    expect(collides(p, o, 10)).toBe(true);
    p.slideTimer = 0.3;
    expect(collides(p, o, 10)).toBe(false);
  });

  it('block: hits in lane, not in the next lane or far away', () => {
    const p = createPlayer();
    const o = resetObstacle(createObstacle(), 'block', 1, 10);
    expect(collides(p, o, 10)).toBe(false);
    p.x = 1;
    expect(collides(p, o, 10)).toBe(true);
    expect(collides(p, o, 4)).toBe(false);
  });
});

describe('player controls', () => {
  it('switches lanes in about 150ms and stops at the edges', () => {
    const g = createGame(1);
    applyAction(g, 'right');
    for (let i = 0; i < 10; i++) step(g, DT);
    expect(g.player.x).toBeCloseTo(1, 5);
    applyAction(g, 'right');
    expect(g.player.lane).toBe(1);
    expect(g.events.bumped).toBe(true);
  });

  it('jumps and lands', () => {
    const g = createGame(1);
    applyAction(g, 'jump');
    step(g, DT);
    expect(g.player.y).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) step(g, DT);
    expect(g.player.grounded).toBe(true);
  });
});

/**
 * Autopilot that only uses information the generator guarantees (the safe
 * lane). If the generator is fair, it must survive indefinitely.
 */
function runBot(seed: number, seconds: number) {
  const g = createGame(seed);
  const rows: RowSpec[] = [];
  const orig = g.generator.nextRow.bind(g.generator);
  g.generator.nextRow = (s, d) => {
    const r = orig(s, d);
    rows.push(r);
    return r;
  };

  for (let t = 0; t < seconds && g.phase === 'running'; t += DT) {
    // next row that is still ahead of (or on) the player
    const next = rows.find((r) => r.z - g.distance > -1.4);
    if (next) {
      const p = g.player;
      const rel = next.z - g.distance;
      if (p.lane < next.safeLane) applyAction(g, 'right');
      else if (p.lane > next.safeLane) applyAction(g, 'left');
      const cell = next.cells[next.safeLane + 1];
      if ((cell === 'low' || cell === 'laserLow') && rel < g.speed * 0.22 && p.grounded) applyAction(g, 'jump');
      if (cell === 'high' && rel < g.speed * 0.15 && p.slideTimer <= 0) applyAction(g, 'slide');
    }
    step(g, DT);
  }
  return g;
}

describe('fairness', () => {
  it.each([3, 11, 2024, 8080, 424242])('a safe-lane bot survives 4 minutes (seed %i)', (seed) => {
    const g: GameState = runBot(seed, 240);
    expect(g.phase).toBe('running');
    expect(g.distance).toBeGreaterThan(5000);
  });

  it('obstacles are recycled through the pool', () => {
    const g = runBot(5, 120);
    expect(g.obstacles.activeCount()).toBeLessThan(g.obstacles.items.length);
  });
});

describe('danger', () => {
  it('a runner that never reacts crashes quickly', () => {
    const g = createGame(9);
    for (let t = 0; t < 60 && g.phase === 'running'; t += DT) step(g, DT);
    expect(g.phase).not.toBe('running');
    expect(g.crashedInto).not.toBeNull();
  });
});

describe('sections', () => {
  it('a long run passes through tunnels and outlasts the boss for a reward', () => {
    const g = runBot(3, 150);
    expect(g.phase).toBe('running');
    expect(g.tunnelsCleared).toBeGreaterThanOrEqual(1);
    expect(g.bossesCleared).toBeGreaterThanOrEqual(1);
    expect(g.sections.some((s) => s.kind === 'boss' && s.cleared)).toBe(true);
  });

  it('boss lasers only appear inside boss sections', () => {
    const g = createGame(9);
    const rows: RowSpec[] = [];
    for (let i = 0; i < 400; i++) rows.push(g.generator.nextRow(30, 0.8));
    for (const r of rows) {
      const hasLaser = r.cells.some((c) => c === 'laser' || c === 'laserLow');
      if (hasLaser) expect(r.section).toBe('boss');
      if (r.section === 'tunnel') expect(r.cells).not.toContain('drone');
    }
    expect(rows.some((r) => r.section === 'tunnel')).toBe(true);
    expect(rows.some((r) => r.section === 'boss')).toBe(true);
  });
});

describe('first-run tutorial', () => {
  it('waits for each move, never crashes, then hands over to the normal run', () => {
    const g = createGame(5, { tutorial: true });
    const seen: string[] = [];
    let frozenFrames = 0;
    for (let t = 0; t < 60 && g.tutorial; t += DT) {
      const before = g.distance;
      step(g, DT);
      if (g.hint && !seen.includes(g.hint)) seen.push(g.hint);
      if (g.hint && g.distance - before < 0.05) {
        frozenFrames++;
        // after a few frozen frames, do what the hint asks
        if (frozenFrames > 20) {
          if (g.hint === 'left') applyAction(g, 'left');
          if (g.hint === 'right') applyAction(g, 'right');
          if (g.hint === 'jump') applyAction(g, 'jump');
          if (g.hint === 'slide') applyAction(g, 'slide');
          frozenFrames = 0;
        }
      }
      expect(g.phase).toBe('running');
    }
    expect(seen).toEqual(['left', 'right', 'jump', 'slide', 'coins']);
    expect(g.tutorial).toBeNull();
    expect(g.coins).toBeGreaterThan(0);
  });

  it('holds the run while the player ignores a hint', () => {
    const g = createGame(5, { tutorial: true });
    for (let i = 0; i < 60 * 20; i++) step(g, DT);
    expect(g.hint).toBe('left');
    const d = g.distance;
    for (let i = 0; i < 60 * 5; i++) step(g, DT);
    expect(g.distance - d).toBeLessThan(5);
    expect(g.phase).toBe('running');
  });
});
