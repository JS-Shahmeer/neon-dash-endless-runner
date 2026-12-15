import { describe, expect, it } from '@jest/globals';

import { ChunkGenerator, type RowSpec } from '../chunkGenerator';
import { JETPACK_HEIGHT, LOW_BARRIER_HEIGHT } from '../constants';
import { resetCoin } from '../entities/Coin';
import { resetObstacle, type ObstacleKind } from '../entities/Obstacle';
import { applyAction, canRevive, createGame, revive, step, type GameState } from '../engine';
import { createRng } from '../rng';

const DT = 1 / 60;
const run = (g: GameState, seconds: number) => {
  for (let t = 0; t < seconds; t += DT) step(g, DT);
};
const placeObstacle = (g: GameState, kind: ObstacleKind, lane: -1 | 0 | 1, rel: number) =>
  resetObstacle(g.obstacles.acquire()!, kind, lane, g.distance + rel);
const placeCoin = (g: GameState, lane: number, rel: number, y = 0.55) =>
  resetCoin(g.coinPool.acquire()!, lane, g.distance + rel, y);

describe('coin placement', () => {
  const rowsFor = (seed: number) => {
    const gen = new ChunkGenerator(createRng(seed), 40);
    const rows: RowSpec[] = [];
    for (let i = 0; i < 1500; i++) {
      const d = Math.min(1, i / 300);
      rows.push(gen.nextRow(16 + 20 * d, d));
    }
    return rows;
  };

  it.each([1, 2, 3, 4])('never puts a coin inside a wall or drone (seed %i)', (seed) => {
    const rows = rowsFor(seed);
    const solids: { z: number; lane: number }[] = [];
    for (const r of rows)
      r.cells.forEach((c, i) => {
        if (c === 'block' || c === 'drone') solids.push({ z: r.z, lane: i - 1 });
      });
    let coins = 0;
    const bad: unknown[] = [];
    for (const r of rows)
      for (const c of r.coins) {
        coins++;
        for (const s of solids) {
          if (Math.abs(s.lane - c.lane) < 0.5 && Math.abs(s.z - c.z) < 1.8) bad.push({ c, s });
        }
      }
    expect(bad).toEqual([]);
    expect(coins).toBeGreaterThan(500);
  });

  it('arcs coins over low barriers', () => {
    const rows = rowsFor(9);
    const arcs = rows.filter((r) => r.cells[r.safeLane + 1] === 'low' && r.coins.length > 0);
    expect(arcs.length).toBeGreaterThan(5);
    for (const r of arcs) {
      const over = r.coins.find((c) => Math.abs(c.z - r.z) < 1.5);
      if (over) expect(over.y).toBeGreaterThan(LOW_BARRIER_HEIGHT);
    }
  });

  it('places every kind of power-up eventually', () => {
    const kinds = new Set(rowsFor(5).map((r) => r.powerUp).filter(Boolean));
    expect(kinds.size).toBe(4);
  });
});

describe('coins', () => {
  it('collects a coin in your lane but not in another', () => {
    const g = createGame(1);
    placeCoin(g, 0, 5);
    placeCoin(g, 1, 5);
    run(g, 0.6);
    expect(g.coins).toBe(1);
  });

  it('2x multiplier doubles coins and score rate', () => {
    const g = createGame(1);
    g.effects.multiplier = 5;
    placeCoin(g, 0, 5);
    run(g, 0.6);
    expect(g.coins).toBe(2);
    const plain = createGame(1);
    run(plain, 0.6);
    expect(g.score).toBeGreaterThan(plain.score * 1.8);
  });

  it('magnet pulls coins from other lanes', () => {
    const g = createGame(1);
    g.effects.magnet = 5;
    placeCoin(g, 1, 12);
    placeCoin(g, -1, 15);
    run(g, 1.2);
    expect(g.coins).toBe(2);
  });
});

describe('protection', () => {
  it('shield absorbs exactly one crash', () => {
    const g = createGame(1);
    g.effects.shield = true;
    placeObstacle(g, 'block', 0, 6);
    run(g, 0.6);
    expect(g.phase).toBe('running');
    expect(g.effects.shield).toBe(false);
    run(g, 2); // grace wears off
    placeObstacle(g, 'block', 0, 6);
    run(g, 0.6);
    expect(g.phase).not.toBe('running');
  });

  it('hoverboard is activated from inventory and saves one crash', () => {
    const g = createGame(1, { hoverboards: 1 });
    applyAction(g, 'hoverboard');
    expect(g.hoverboards).toBe(0);
    expect(g.effects.hoverboard).toBeGreaterThan(0);
    applyAction(g, 'hoverboard'); // none left
    placeObstacle(g, 'block', 0, 6);
    run(g, 0.6);
    expect(g.phase).toBe('running');
    expect(g.effects.hoverboard).toBe(0);
  });

  it('jetpack flies over walls and lands safely', () => {
    const g = createGame(1, { upgrades: { magnet: 0, jetpack: 0, multiplier: 0 } });
    resetObstacle(g.obstacles.acquire()!, 'block', 0, 0); // dummy to use pool
    g.obstacles.releaseAll();
    // fly
    const pu = g.powerUps.acquire()!;
    pu.active = true;
    pu.kind = 'jetpack';
    pu.x = 0;
    pu.z = g.distance + 2;
    run(g, 0.8);
    expect(g.player.flying).toBe(true);
    expect(g.player.y).toBeCloseTo(JETPACK_HEIGHT, 1);
    placeObstacle(g, 'block', 0, 8);
    run(g, 1);
    expect(g.phase).toBe('running');
    run(g, 6);
    expect(g.player.flying).toBe(false);
    expect(g.player.grounded).toBe(true);
    expect(g.coins).toBeGreaterThan(5); // sky coin trail
  });

  it('upgrades lengthen power-ups', () => {
    const base = createGame(1);
    const maxed = createGame(1, { upgrades: { magnet: 5, jetpack: 5, multiplier: 5 } });
    expect(maxed.durations.magnet).toBeGreaterThan(base.durations.magnet * 1.5);
  });
});

describe('revive', () => {
  it('clears the way and resumes once per run', () => {
    const g = createGame(1);
    placeObstacle(g, 'block', 0, 5);
    run(g, 0.5);
    expect(g.phase).toBe('crashing');
    placeObstacle(g, 'block', 0, 12);
    expect(revive(g)).toBe(true);
    expect(g.phase).toBe('running');
    run(g, 1.5);
    expect(g.phase).toBe('running');
    run(g, 2);
    placeObstacle(g, 'block', 0, 5);
    run(g, 0.5);
    expect(g.phase).not.toBe('running');
    expect(canRevive(g)).toBe(false);
    expect(revive(g)).toBe(false);
  });
});

describe('near miss', () => {
  it('dodging a wall at the last moment triggers a short slow-mo', () => {
    const g = createGame(1);
    placeObstacle(g, 'block', 0, 3);
    run(g, 0.05);
    applyAction(g, 'right');
    let seen = false;
    for (let t = 0; t < 0.6; t += DT) {
      step(g, DT);
      if (g.events.nearMiss) seen = true;
      g.events.nearMiss = false;
    }
    expect(g.phase).toBe('running');
    expect(seen).toBe(true);
  });

  it('a wall passed in a far lane is not a near miss', () => {
    const g = createGame(1);
    placeObstacle(g, 'block', 1, 3);
    applyAction(g, 'left');
    let seen = false;
    for (let t = 0; t < 0.6; t += DT) {
      step(g, DT);
      if (g.events.nearMiss) seen = true;
    }
    expect(seen).toBe(false);
  });
});
