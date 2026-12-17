import * as Haptics from 'expo-haptics';

import { useSettingsStore } from '../store/settingsStore';
import { playSfx } from './audio';
import type { GameEvents } from './engine';

/** Turns engine events into sounds and haptics. */
export function playFeedback(ev: GameEvents) {
  if (ev.crashed) playSfx('crash');
  else if (ev.saved) playSfx('shield');
  if (ev.powerUp) playSfx('powerup');
  if (ev.coins) playSfx('coin');
  if (ev.jumped) playSfx('jump');
  if (ev.slid) playSfx('slide');
  if (ev.nearMiss) playSfx('nearmiss');
  if (ev.sectionAhead === 'boss') playSfx('alarm');
  if (ev.bossCleared) playSfx('bossdown');

  if (!useSettingsStore.getState().haptics) return;
  if (ev.crashed) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  } else if (ev.saved) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  } else if (ev.bossCleared) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  } else if (ev.powerUp || ev.nearMiss) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
  } else if (ev.bumped) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  } else if (ev.jumped || ev.slid || ev.laneChanged) {
    Haptics.selectionAsync().catch(() => {});
  }
}

export function tapFeedback() {
  playSfx('tap');
  if (!useSettingsStore.getState().haptics) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
