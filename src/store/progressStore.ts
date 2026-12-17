import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { getCharacter, HOVERBOARD_PRICE, upgradeCost, type CharacterId, type UpgradeKind } from '../game/catalog';
import type { UpgradeLevels } from '../game/engine';
import { applyRun, boardForToday, boardForWeek, isComplete, type MissionBoard } from '../game/missions';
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
  bosses: number;
  tunnels: number;
  firstEnd: boolean;
};

type ProgressState = {
  bestScore: number;
  totalRuns: number;
  coins: number;
  hoverboards: number;
  upgrades: UpgradeLevels;
  ownedCharacters: CharacterId[];
  selectedCharacter: CharacterId;
  missions: MissionBoard | null;
  weekly: MissionBoard | null;
  /** The first-run lesson has been completed (Settings can replay it). */
  tutorialDone: boolean;
  /** Lifetime stats. */
  stats: { coins: number; jumps: number; slides: number; distance: number; bosses: number; tunnels: number };
  /** Records a finished run; returns true if it set a new best. */
  recordRun: (run: RunSummary) => boolean;
  addCoins: (n: number) => void;
  /** Spends coins if affordable; returns whether it succeeded. */
  spendCoins: (n: number) => boolean;
  consumeHoverboard: () => void;
  buyUpgrade: (kind: UpgradeKind) => boolean;
  buyHoverboard: () => boolean;
  buyCharacter: (id: CharacterId) => boolean;
  selectCharacter: (id: CharacterId) => void;
  /** Rolls the daily/weekly boards over if the day or week changed. */
  refreshMissions: () => void;
  claimMission: (id: string) => number;
  setTutorialDone: (done: boolean) => void;
  reset: () => void;
};

const initial = {
  bestScore: 0,
  totalRuns: 0,
  coins: 0,
  hoverboards: 1, // one on the house so the mechanic is discoverable
  upgrades: { magnet: 0, jetpack: 0, multiplier: 0 },
  ownedCharacters: ['volt'] as CharacterId[],
  selectedCharacter: 'volt' as CharacterId,
  missions: null as MissionBoard | null,
  weekly: null as MissionBoard | null,
  tutorialDone: false,
  stats: { coins: 0, jumps: 0, slides: 0, distance: 0, bosses: 0, tunnels: 0 },
};

export const useProgressStore = create<ProgressState>()(
  persist(
    (set, get) => ({
      ...initial,
      recordRun: ({ score, coins, jumps, slides, distance, bosses, tunnels, firstEnd }) => {
        const isBest = score > get().bestScore;
        const now = new Date();
        const delta = { coins, jumps, slides, distance, runs: firstEnd ? 1 : 0, score, bosses, tunnels };
        set((s) => ({
          totalRuns: s.totalRuns + (firstEnd ? 1 : 0),
          coins: s.coins + coins,
          bestScore: Math.max(s.bestScore, score),
          stats: {
            coins: s.stats.coins + coins,
            jumps: s.stats.jumps + jumps,
            slides: s.stats.slides + slides,
            distance: s.stats.distance + distance,
            bosses: (s.stats.bosses ?? 0) + bosses,
            tunnels: (s.stats.tunnels ?? 0) + tunnels,
          },
          missions: applyRun(boardForToday(s.missions, now), delta),
          weekly: applyRun(boardForWeek(s.weekly, now), delta),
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
      buyUpgrade: (kind) => {
        const cost = upgradeCost(get().upgrades[kind]);
        if (cost === null || !get().spendCoins(cost)) return false;
        set((s) => ({ upgrades: { ...s.upgrades, [kind]: s.upgrades[kind] + 1 } }));
        return true;
      },
      buyHoverboard: () => {
        if (!get().spendCoins(HOVERBOARD_PRICE)) return false;
        set((s) => ({ hoverboards: s.hoverboards + 1 }));
        return true;
      },
      buyCharacter: (id) => {
        if (get().ownedCharacters.includes(id)) return true;
        if (!get().spendCoins(getCharacter(id).price)) return false;
        set((s) => ({ ownedCharacters: [...s.ownedCharacters, id], selectedCharacter: id }));
        return true;
      },
      selectCharacter: (id) => {
        if (get().ownedCharacters.includes(id)) set({ selectedCharacter: id });
      },
      refreshMissions: () => {
        const now = new Date();
        const daily = boardForToday(get().missions, now);
        const weekly = boardForWeek(get().weekly, now);
        if (daily !== get().missions || weekly !== get().weekly) set({ missions: daily, weekly });
      },
      claimMission: (id) => {
        for (const key of ['missions', 'weekly'] as const) {
          const board = get()[key];
          const m = board?.missions.find((x) => x.id === id);
          if (!board || !m) continue;
          if (m.claimed || !isComplete(m)) return 0;
          set((s) => ({
            coins: s.coins + m.reward,
            [key]: { ...board, missions: board.missions.map((x) => (x.id === id ? { ...x, claimed: true } : x)) },
          }));
          return m.reward;
        }
        return 0;
      },
      setTutorialDone: (done) => set({ tutorialDone: done }),
      reset: () => set({ ...initial }),
    }),
    {
      name: 'neon-dash/progress',
      storage: deviceStorage,
      version: 4,
      migrate: (old) => {
        const prev = old as Partial<typeof initial>;
        return { ...initial, ...prev, stats: { ...initial.stats, ...prev.stats } };
      },
    },
  ),
);
