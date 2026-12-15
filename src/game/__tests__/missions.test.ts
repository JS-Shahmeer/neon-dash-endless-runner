import { describe, expect, it } from '@jest/globals';

import { upgradeCost } from '../catalog';
import { applyRun, boardForToday, describeMission, generateBoard, isComplete } from '../missions';

const run = (over: Partial<Parameters<typeof applyRun>[1]> = {}) => ({
  coins: 0,
  jumps: 0,
  slides: 0,
  distance: 0,
  runs: 1,
  score: 0,
  ...over,
});

describe('missions', () => {
  it('picks three different goals per day, stable for that day', () => {
    const a = generateBoard('2026-12-15');
    expect(a.missions).toHaveLength(3);
    expect(new Set(a.missions.map((m) => m.kind)).size).toBe(3);
    expect(generateBoard('2026-12-15')).toEqual(a);
    expect(a.missions.every((m) => m.reward >= 50)).toBe(true);
    expect(describeMission(a.missions[0]).length).toBeGreaterThan(5);
  });

  it('accumulates totals and keeps the best single-run score', () => {
    let b = generateBoard('2026-12-15');
    b = { ...b, missions: b.missions.map((m, i) => ({ ...m, kind: (['coins', 'score', 'runs'] as const)[i], target: 100 })) };
    b = applyRun(b, run({ coins: 60, score: 80 }));
    b = applyRun(b, run({ coins: 60, score: 40 }));
    const [coins, score, runs] = b.missions;
    expect(coins.progress).toBe(100); // capped at target
    expect(isComplete(coins)).toBe(true);
    expect(score.progress).toBe(80);
    expect(runs.progress).toBe(2);
  });

  it('starts a fresh board on a new day but keeps today’s', () => {
    const today = applyRun(generateBoard('2026-12-15'), run({ coins: 10, jumps: 10, slides: 10, distance: 10 }));
    expect(boardForToday(today, new Date(2026, 11, 15, 22))).toBe(today);
    const tomorrow = boardForToday(today, new Date(2026, 11, 16, 1));
    expect(tomorrow.day).toBe('2026-12-16');
    expect(tomorrow.missions.every((m) => m.progress === 0)).toBe(true);
  });
});

describe('shop pricing', () => {
  it('gets more expensive and stops at level 5', () => {
    const costs = [0, 1, 2, 3, 4].map((l) => upgradeCost(l)!);
    for (let i = 1; i < costs.length; i++) expect(costs[i]).toBeGreaterThan(costs[i - 1]);
    expect(upgradeCost(5)).toBeNull();
  });
});
