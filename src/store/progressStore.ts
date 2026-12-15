import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { UpgradeLevels } from '../game/engine';
import { deviceStorage } from './storage';

export const REVIVE_COST = 50;

/**
 * A run can end more than once if the player revives, so everything except the
 * score is passed as the delta since the last time this run was recorded.
 */
type RunSummary = {
  score: number;
  coins: number;
  jumps: number;
  slides: number;
  distance: number;
  firstEnd: boolean;
};

type ProgressState = {
  bestScore: number;
  totalRuns: number;
  coins: number;
  hoverboards: number;
  upgrades: UpgradeLevels;
  /** Lifetime stats (missions build on these in step 3). */
  stats: { coins: number; jumps: number; slides: number; distance: number };
  /** Records a finished run; returns true if it set a new best. */
  recordRun: (run: RunSummary) => boolean;
  addCoins: (n: number) => void;
  /** Spends coins if affordable; returns whether it succeeded. */
  spendCoins: (n: number) => boolean;
  consumeHoverboard: () => void;
  reset: () => void;
};

const initial = {
  bestScore: 0,
  totalRuns: 0,
  coins: 0,
  hoverboards: 1, // one on the house so the mechanic is discoverable
  upgrades: { magnet: 0, jetpack: 0, multiplier: 0 },
  stats: { coins: 0, jumps: 0, slides: 0, distance: 0 },
};

export const useProgressStore = create<ProgressState>()(
  persist(
    (set, get) => ({
      ...initial,
      recordRun: ({ score, coins, jumps, slides, distance, firstEnd }) => {
        const isBest = score > get().bestScore;
        set((s) => ({
          totalRuns: s.totalRuns + (firstEnd ? 1 : 0),
          coins: s.coins + coins,
          bestScore: Math.max(s.bestScore, score),
          stats: {
            coins: s.stats.coins + coins,
            jumps: s.stats.jumps + jumps,
            slides: s.stats.slides + slides,
            distance: s.stats.distance + distance,
          },
        }));
        return isBest;
      },
      addCoins: (n) => set((s) => ({ coins: s.coins + n })),
      spendCoins: (n) => {
        if (get().coins < n) return false;
        set((s) => ({ coins: s.coins - n }));
        return true;
      },
      consumeHoverboard: () => set((s) => ({ hoverboards: Math.max(0, s.hoverboards - 1) })),
      reset: () => set({ ...initial }),
    }),
    { name: 'neon-dash/progress', storage: deviceStorage, version: 2, migrate: (old) => ({ ...initial, ...(old as object) }) },
  ),
);
