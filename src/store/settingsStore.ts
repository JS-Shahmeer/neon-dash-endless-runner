import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { deviceStorage } from './storage';

type SettingsState = {
  music: boolean;
  sfx: boolean;
  haptics: boolean;
  toggle: (key: 'music' | 'sfx' | 'haptics') => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      music: true,
      sfx: true,
      haptics: true,
      toggle: (key) => set((s) => ({ [key]: !s[key] }) as Pick<SettingsState, typeof key>),
    }),
    { name: 'neon-dash/settings', storage: deviceStorage, version: 1 },
  ),
);
