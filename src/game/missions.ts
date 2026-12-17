import { createRng } from './rng';

/**
 * Daily missions and weekly challenges. Three goals are picked per calendar
 * day (and three bigger ones per ISO week), deterministically from the date so
 * they don't reshuffle on restart. Progress is fed from each finished run.
 * Pure logic, no storage.
 */
export type MissionKind = 'coins' | 'jumps' | 'slides' | 'distance' | 'runs' | 'score' | 'bosses' | 'tunnels';

export type Mission = {
  id: string;
  kind: MissionKind;
  target: number;
  reward: number;
  progress: number;
  claimed: boolean;
};

/** `day` is a date key (2026-12-17) for daily boards and a week key (2026-W51) for weekly ones. */
export type MissionBoard = { day: string; missions: Mission[] };

/** What one finished run contributes. `score` is the run's final score. */
export type RunDelta = {
  coins: number;
  jumps: number;
  slides: number;
  distance: number;
  runs: number;
  score: number;
  bosses: number;
  tunnels: number;
};

type Template = { kind: MissionKind; targets: number[]; rewardPer: number };

const DAILY: Template[] = [
  { kind: 'coins', targets: [150, 300, 500], rewardPer: 0.5 },
  { kind: 'jumps', targets: [20, 30, 50], rewardPer: 4 },
  { kind: 'slides', targets: [15, 25, 40], rewardPer: 5 },
  { kind: 'distance', targets: [3000, 6000, 10000], rewardPer: 0.03 },
  { kind: 'runs', targets: [3, 5, 8], rewardPer: 25 },
  { kind: 'score', targets: [1000, 2000, 3500], rewardPer: 0.08 },
  { kind: 'bosses', targets: [1, 2, 3], rewardPer: 60 },
  { kind: 'tunnels', targets: [2, 3, 5], rewardPer: 30 },
];

/** Weekly challenges: bigger goals, bigger payouts. */
const WEEKLY: Template[] = [
  { kind: 'coins', targets: [2000, 3500, 5000], rewardPer: 0.3 },
  { kind: 'distance', targets: [40000, 60000, 90000], rewardPer: 0.015 },
  { kind: 'bosses', targets: [5, 8, 12], rewardPer: 100 },
  { kind: 'tunnels', targets: [8, 12, 20], rewardPer: 50 },
  { kind: 'runs', targets: [20, 30, 40], rewardPer: 25 },
  { kind: 'score', targets: [5000, 8000, 12000], rewardPer: 0.12 },
  { kind: 'jumps', targets: [200, 350, 500], rewardPer: 2.5 },
];
const MIN_REWARD = { daily: 50, weekly: 300 } as const;

export function describeMission(m: Pick<Mission, 'kind' | 'target'>): string {
  const n = m.target.toLocaleString();
  switch (m.kind) {
    case 'coins':
      return `Collect ${n} coins`;
    case 'jumps':
      return `Jump ${n} times`;
    case 'slides':
      return `Slide ${n} times`;
    case 'distance':
      return `Run ${n}m in total`;
    case 'runs':
      return `Play ${n} runs`;
    case 'score':
      return `Score ${n} in one run`;
    case 'bosses':
      return m.target === 1 ? 'Outlast the boss drone' : `Outlast the boss drone ${n} times`;
    case 'tunnels':
      return `Get through ${n} tunnels`;
  }
}

export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function seedFromDay(day: string) {
  let h = 2166136261;
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** ISO-8601 week key for a local date, e.g. 2026-W51 (weeks start on Monday). */
export function weekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7; // Monday = 1 ... Sunday = 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // Thursday of this week decides the year
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function generateBoard(day: string, kind: 'daily' | 'weekly' = 'daily'): MissionBoard {
  const rng = createRng(seedFromDay(day));
  const pool = [...(kind === 'weekly' ? WEEKLY : DAILY)];
  const missions: Mission[] = [];
  for (let i = 0; i < 3; i++) {
    const t = pool.splice(Math.floor(rng.next() * pool.length), 1)[0];
    const target = rng.pick(t.targets);
    const reward = Math.max(MIN_REWARD[kind], Math.round((target * t.rewardPer) / 10) * 10);
    missions.push({ id: `${day}-${t.kind}`, kind: t.kind, target, reward, progress: 0, claimed: false });
  }
  return { day, missions };
}

/** Returns today's board, keeping progress if it's still the same day. */
export function boardForToday(board: MissionBoard | null, now: Date): MissionBoard {
  const day = dayKey(now);
  return board && board.day === day ? board : generateBoard(day);
}

/** Returns this week's challenge board, keeping progress within the same week. */
export function boardForWeek(board: MissionBoard | null, now: Date): MissionBoard {
  const week = weekKey(now);
  return board && board.day === week ? board : generateBoard(week, 'weekly');
}

export function applyRun(board: MissionBoard, run: RunDelta): MissionBoard {
  return {
    ...board,
    missions: board.missions.map((m) => {
      if (m.claimed) return m;
      const progress =
        m.kind === 'score' ? Math.max(m.progress, run.score) : m.progress + Math.max(0, run[m.kind]);
      return { ...m, progress: Math.min(m.target, progress) };
    }),
  };
}

export const isComplete = (m: Mission) => m.progress >= m.target;

/** Time until the board resets (local midnight), in ms. */
export function msUntilReset(now: Date): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

/** Time until the weekly board resets (local midnight going into Monday), in ms. */
export function msUntilWeeklyReset(now: Date): number {
  const next = new Date(now);
  const daysToMonday = (8 - next.getDay()) % 7 || 7;
  next.setDate(next.getDate() + daysToMonday);
  next.setHours(0, 0, 0, 0);
  return next.getTime() - now.getTime();
}
