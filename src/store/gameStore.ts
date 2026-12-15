import { create } from 'zustand';

import type { Phase } from '../game/engine';

/**
 * UI-facing snapshot of the current run. The engine owns the real state; this
 * store is updated a few times per second for the HUD and overlays so React
 * never re-renders at 60 FPS.
 */
type GameUiState = {
  phase: Phase;
  score: number;
  runId: number;
  isNewBest: boolean;
  setHud: (score: number) => void;
  setPhase: (phase: Phase) => void;
  finishRun: (score: number, isNewBest: boolean) => void;
  newRun: () => void;
};

export const useGameStore = create<GameUiState>()((set) => ({
  phase: 'running',
  score: 0,
  runId: 0,
  isNewBest: false,
  setHud: (score) => set({ score }),
  setPhase: (phase) => set({ phase }),
  finishRun: (score, isNewBest) => set({ phase: 'over', score, isNewBest }),
  newRun: () => set((s) => ({ phase: 'running', score: 0, isNewBest: false, runId: s.runId + 1 })),
}));
