import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { deviceStorage } from './storage';

type ProgressState = {
  bestScore: number;
  totalRuns: number;
  /** Records a finished run; returns true if it set a new best. */
  recordRun: (score: number) => boolean;
  reset: () => void;
};

export const useProgressStore = create<ProgressState>()(
  persist(
    (set, get) => ({
      bestScore: 0,
      totalRuns: 0,
      recordRun: (score) => {
        const isBest = score > get().bestScore;
        set((s) => ({ totalRuns: s.totalRuns + 1, bestScore: Math.max(s.bestScore, score) }));
        return isBest;
      },
      reset: () => set({ bestScore: 0, totalRuns: 0 }),
    }),
    { name: 'neon-dash/progress', storage: deviceStorage, version: 1 },
  ),
);
