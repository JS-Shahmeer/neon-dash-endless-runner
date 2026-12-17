import { describe, expect, it } from '@jest/globals';

import { upgradeCost } from '../catalog';
import {
  applyRun,
  boardForToday,
  boardForWeek,
  describeMission,
  generateBoard,
  isComplete,
  msUntilWeeklyReset,
  weekKey,
} from '../missions';

const run = (over: Partial<Parameters<typeof applyRun>[1]> = {}) => ({
  coins: 0,
  jumps: 0,
  slides: 0,
  distance: 0,
  runs: 1,
  score: 0,
  bosses: 0,
  tunnels: 0,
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

describe('weekly challenges', () => {
  it('uses ISO week keys', () => {
    expect(weekKey(new Date(2026, 11, 17))).toBe('2026-W51'); // Thursday
    expect(weekKey(new Date(2026, 11, 14))).toBe('2026-W51'); // Monday
    expect(weekKey(new Date(2026, 11, 20))).toBe('2026-W51'); // Sunday
    expect(weekKey(new Date(2026, 11, 21))).toBe('2026-W52');
    expect(weekKey(new Date(2027, 0, 1))).toBe('2026-W53'); // belongs to the previous ISO year
  });

  it('keeps the board for the whole week and pays more than dailies', () => {
    const w = boardForWeek(null, new Date(2026, 11, 14, 9));
    expect(w.missions).toHaveLength(3);
    expect(w.missions.every((m) => m.reward >= 300)).toBe(true);
    const progressed = applyRun(w, run({ coins: 500, bosses: 1, tunnels: 2, distance: 1000 }));
    expect(boardForWeek(progressed, new Date(2026, 11, 20, 23))).toBe(progressed);
    expect(boardForWeek(progressed, new Date(2026, 11, 21, 0, 1)).day).toBe('2026-W52');
  });

  it('counts boss and tunnel clears', () => {
    let b = generateBoard('2026-W51', 'weekly');
    b = { ...b, missions: b.missions.map((m, i) => ({ ...m, kind: (['bosses', 'tunnels', 'coins'] as const)[i], target: 3 })) };
    b = applyRun(b, run({ bosses: 2, tunnels: 1 }));
    b = applyRun(b, run({ bosses: 2, tunnels: 1 }));
    expect(b.missions[0].progress).toBe(3);
    expect(b.missions[1].progress).toBe(2);
  });

  it('resets at the start of Monday', () => {
    const thu = new Date(2026, 11, 17, 12);
    expect(msUntilWeeklyReset(thu)).toBe(new Date(2026, 11, 21).getTime() - thu.getTime());
    const sun = new Date(2026, 11, 20, 23, 0);
    expect(msUntilWeeklyReset(sun)).toBe(60 * 60 * 1000);
    const mon = new Date(2026, 11, 21, 0, 0, 1);
    expect(msUntilWeeklyReset(mon)).toBe(new Date(2026, 11, 28).getTime() - mon.getTime());
  });
});
