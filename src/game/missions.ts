import { createRng } from './rng';

/**
 * Daily missions. Three goals are picked per calendar day (deterministically
 * from the date, so they don't reshuffle on restart) and progress is fed from
 * each finished run. Pure logic, no storage.
 */
export type MissionKind = 'coins' | 'jumps' | 'slides' | 'distance' | 'runs' | 'score';

export type Mission = {
  id: string;
  kind: MissionKind;
  target: number;
  reward: number;
  progress: number;
  claimed: boolean;
};

export type MissionBoard = { day: string; missions: Mission[] };

/** What one finished run contributes. `score` is the run's final score. */
export type RunDelta = {
  coins: number;
  jumps: number;
  slides: number;
  distance: number;
  runs: number;
  score: number;
};

type Template = { kind: MissionKind; targets: number[]; rewardPer: number };

const TEMPLATES: Template[] = [
  { kind: 'coins', targets: [150, 300, 500], rewardPer: 0.5 },
  { kind: 'jumps', targets: [20, 30, 50], rewardPer: 4 },
  { kind: 'slides', targets: [15, 25, 40], rewardPer: 5 },
  { kind: 'distance', targets: [3000, 6000, 10000], rewardPer: 0.03 },
  { kind: 'runs', targets: [3, 5, 8], rewardPer: 25 },
  { kind: 'score', targets: [1000, 2000, 3500], rewardPer: 0.08 },
];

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

export function generateBoard(day: string): MissionBoard {
  const rng = createRng(seedFromDay(day));
  const pool = [...TEMPLATES];
  const missions: Mission[] = [];
  for (let i = 0; i < 3; i++) {
    const t = pool.splice(Math.floor(rng.next() * pool.length), 1)[0];
    const target = rng.pick(t.targets);
    const reward = Math.max(50, Math.round((target * t.rewardPer) / 10) * 10);
    missions.push({ id: `${day}-${t.kind}`, kind: t.kind, target, reward, progress: 0, claimed: false });
  }
  return { day, missions };
}

/** Returns today's board, keeping progress if it's still the same day. */
export function boardForToday(board: MissionBoard | null, now: Date): MissionBoard {
  const day = dayKey(now);
  return board && board.day === day ? board : generateBoard(day);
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
