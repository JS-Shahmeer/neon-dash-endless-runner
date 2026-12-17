import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { useSettingsStore } from '../store/settingsStore';

/**
 * Every sound in the game. To swap in your own audio, replace the file in
 * src/assets/sounds/ (keep the name) or point an entry at a new file.
 * The defaults are synthesized by scripts/generate-audio.py (royalty-free).
 */
const SFX = {
  coin: require('../assets/sounds/coin.wav'),
  jump: require('../assets/sounds/jump.wav'),
  slide: require('../assets/sounds/slide.wav'),
  powerup: require('../assets/sounds/powerup.wav'),
  crash: require('../assets/sounds/crash.wav'),
  shield: require('../assets/sounds/shield.wav'),
  tap: require('../assets/sounds/tap.wav'),
  nearmiss: require('../assets/sounds/nearmiss.wav'),
  alarm: require('../assets/sounds/alarm.wav'),
  bossdown: require('../assets/sounds/bossdown.wav'),
} as const;
const MUSIC = require('../assets/sounds/music.wav');

export type SfxName = keyof typeof SFX;

/** Rapid-fire sounds get a few voices so overlapping pickups don't cut each other off. */
const VOICES: Partial<Record<SfxName, number>> = { coin: 4, tap: 2 };
const VOLUME: Partial<Record<SfxName, number>> = { coin: 0.5, tap: 0.6, slide: 0.7 };

let players: Partial<Record<SfxName, AudioPlayer[]>> = {};
const nextVoice: Partial<Record<SfxName, number>> = {};
let music: AudioPlayer | null = null;
let ready = false;
let musicWanted = false;

export function initAudio() {
  if (ready) return;
  ready = true;
  setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  try {
    players = {};
    for (const name of Object.keys(SFX) as SfxName[]) {
      const voices = VOICES[name] ?? 1;
      players[name] = Array.from({ length: voices }, () => {
        const p = createAudioPlayer(SFX[name]);
        p.volume = VOLUME[name] ?? 0.8;
        return p;
      });
    }
    music = createAudioPlayer(MUSIC);
    music.loop = true;
    music.volume = 0.4;
  } catch {
    // audio is optional: never let it take the game down
  }

  // react to the Settings toggles
  useSettingsStore.subscribe((s, prev) => {
    if (s.music !== prev.music) syncMusic();
  });
}

export function playSfx(name: SfxName) {
  if (!useSettingsStore.getState().sfx) return;
  const voices = players[name];
  if (!voices?.length) return;
  const i = nextVoice[name] ?? 0;
  nextVoice[name] = (i + 1) % voices.length;
  const p = voices[i];
  try {
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    /* ignore */
  }
}

function syncMusic() {
  if (!music) return;
  try {
    if (musicWanted && useSettingsStore.getState().music) music.play();
    else music.pause();
  } catch {
    /* ignore */
  }
}

/** The menu/game soundtrack. Respects the Music setting. */
export function setMusicPlaying(on: boolean) {
  musicWanted = on;
  syncMusic();
}
