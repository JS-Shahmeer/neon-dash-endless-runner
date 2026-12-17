import { create } from 'zustand';

import type { Phase } from '../game/engine';

export type HudEffects = {
  magnet: boolean;
  jetpack: boolean;
  multiplier: boolean;
  hoverboard: boolean;
  shield: boolean;
};

export type RunStats = { distance: number; bosses: number; tunnels: number };
const noStats: RunStats = { distance: 0, bosses: 0, tunnels: 0 };

const noEffects: HudEffects = {
  magnet: false,
  jetpack: false,
  multiplier: false,
  hoverboard: false,
  shield: false,
};

/**
 * UI-facing snapshot of the current run. The engine owns the real state; this
 * store is updated ~10 times per second for the HUD and overlays so React
 * never re-renders at 60 FPS.
 */
type GameUiState = {
  phase: Phase;
  score: number;
  coins: number;
  hoverboards: number;
  /** Which power-ups are currently on (for mounting HUD rings). */
  effects: HudEffects;
  canRevive: boolean;
  runId: number;
  isNewBest: boolean;
  /** Extra numbers for the Game Over card. */
  runStats: RunStats;
  setHud: (hud: { score: number; coins: number; hoverboards: number; effects: HudEffects }) => void;
  finishRun: (score: number, coins: number, isNewBest: boolean, canRevive: boolean, stats: RunStats) => void;
  resumeRun: () => void;
  newRun: () => void;
};

export const useGameStore = create<GameUiState>()((set) => ({
  phase: 'running',
  score: 0,
  coins: 0,
  hoverboards: 0,
  effects: noEffects,
  canRevive: false,
  runId: 0,
  isNewBest: false,
  runStats: noStats,
  setHud: (hud) =>
    set((s) => {
      const e = s.effects;
      const n = hud.effects;
      const sameFx =
        e.magnet === n.magnet &&
        e.jetpack === n.jetpack &&
        e.multiplier === n.multiplier &&
        e.hoverboard === n.hoverboard &&
        e.shield === n.shield;
      if (sameFx && s.score === hud.score && s.coins === hud.coins && s.hoverboards === hud.hoverboards) return s;
      return sameFx ? { score: hud.score, coins: hud.coins, hoverboards: hud.hoverboards } : hud;
    }),
  finishRun: (score, coins, isNewBest, canRevive, runStats) =>
    set({
      runStats,
      phase: 'over',
      score,
      coins,
      isNewBest,
      canRevive,
      effects: noEffects,
    }),
  resumeRun: () => set({ phase: 'running', canRevive: false }),
  newRun: () =>
    set((s) => ({
      phase: 'running',
      score: 0,
      coins: 0,
      effects: noEffects,
      isNewBest: false,
      canRevive: false,
      runId: s.runId + 1,
    })),
}));
