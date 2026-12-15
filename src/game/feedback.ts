import * as Haptics from 'expo-haptics';

import { useSettingsStore } from '../store/settingsStore';
import type { GameEvents } from './engine';

/** Turns engine events into haptics (and, in the polish phase, sounds). */
export function playFeedback(ev: GameEvents) {
  if (!useSettingsStore.getState().haptics) return;
  if (ev.crashed) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  } else if (ev.bumped) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  } else if (ev.jumped || ev.slid || ev.laneChanged) {
    Haptics.selectionAsync().catch(() => {});
  }
}

export function tapFeedback() {
  if (!useSettingsStore.getState().haptics) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
