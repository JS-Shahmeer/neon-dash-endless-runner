import { BackdropBlur, Canvas, Fill, Picture, Skia, useFont, type SkPicture } from '@shopify/react-native-skia';
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

import { useGameStore } from '../store/gameStore';
import { useProgressStore } from '../store/progressStore';
import {
  applyAction,
  canRevive,
  clearEvents,
  createGame,
  revive,
  step,
  type Action,
  type GameState,
} from './engine';
import { getCharacter } from './catalog';
import { playFeedback } from './feedback';
import { GameRenderer } from './render/GameRenderer';

const SWIPE_THRESHOLD = 24;
const HUD_INTERVAL = 0.1;

/** Remaining fraction (0..1) of each timed power-up, read by the HUD rings. */
export type FxProgress = { magnet: number; jetpack: number; multiplier: number; hoverboard: number };

export type GameController = {
  /** Spends nothing itself; the caller pays the coins first. */
  revive: () => boolean;
};

function emptyPicture(): SkPicture {
  const rec = Skia.PictureRecorder();
  rec.beginRecording(Skia.XYWHRect(0, 0, 1, 1));
  return rec.finishRecordingAsPicture();
}

type Props = {
  runId: number;
  paused?: boolean;
  /** Attract mode (Home screen background): no obstacles, no input. */
  demo?: boolean;
  /** Blur the frozen frame (pause menu). */
  blurred?: boolean;
  fxProgress?: SharedValue<FxProgress>;
  ref?: Ref<GameController>;
};

/**
 * Hosts one run: owns the engine state, the frame loop and swipe input.
 *
 * The simulation and picture recording run on the JS thread each animation
 * frame; the recorded SkPicture is handed to the UI thread through a Reanimated
 * shared value, so React never re-renders during play.
 */
export function GameView({ runId, paused = false, demo = false, blurred = false, fxProgress, ref }: Props) {
  const picture = useSharedValue<SkPicture>(emptyPicture());
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const game = useRef<GameState | null>(null);
  const renderer = useRef<GameRenderer | null>(null);
  const swipeFired = useRef(false);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  /** What has already been written to the progress store for this run. */
  const recorded = useRef({ coins: 0, jumps: 0, slides: 0, score: 0, bosses: 0, tunnels: 0, ended: false });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || size.w !== width || size.h !== height) setSize({ w: width, h: height });
  };

  const characterId = useProgressStore((s) => s.selectedCharacter);
  const popFont = useFont(require('@expo-google-fonts/orbitron/700Bold/Orbitron_700Bold.ttf'), 20);
  useEffect(() => {
    if (!size) return;
    renderer.current = new GameRenderer(size.w, size.h, getCharacter(characterId));
  }, [size, characterId]);
  useEffect(() => {
    renderer.current?.setFont(popFont);
  }, [popFont, size, characterId]);

  // new run
  useEffect(() => {
    const progress = useProgressStore.getState();
    game.current = createGame(Date.now(), {
      demo,
      upgrades: progress.upgrades,
      hoverboards: progress.hoverboards,
      tutorial: !progress.tutorialDone,
    });
    recorded.current = { coins: 0, jumps: 0, slides: 0, score: 0, bosses: 0, tunnels: 0, ended: false };
    // dev-only handle for poking the engine from a debugger / browser preview
    if (__DEV__ && !demo) (globalThis as { __neonDash?: GameState }).__neonDash = game.current;
  }, [runId, demo]);

  useImperativeHandle(ref, () => ({
    revive: () => {
      const g = game.current;
      if (!g || !revive(g)) return false;
      useGameStore.getState().resumeRun();
      return true;
    },
  }));

  useEffect(() => {
    if (!size) return;
    let raf = 0;
    let last = 0;
    let hudTimer = 0;
    let reported = false;
    let fxWasActive = true;
    const { setHud, finishRun } = useGameStore.getState();

    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      const g = game.current;
      const r = renderer.current;
      if (!g || !r) return;
      const now = ts / 1000;
      const dt = last ? now - last : 1 / 60;
      last = now;
      if (pausedRef.current) return;

      step(g, dt);
      if (!g.demo) playFeedback(g.events);
      if (g.events.powerUp === 'hoverboard') useProgressStore.getState().consumeHoverboard();
      if (g.events.tutorialDone) useProgressStore.getState().setTutorialDone(true);
      r.handleEvents(g);
      clearEvents(g);
      picture.value = r.draw(g, now);
      if (g.demo) return;

      const fxNow = g.effects;
      const anyFx = fxNow.magnet > 0 || fxNow.jetpack > 0 || fxNow.multiplier > 0 || fxNow.hoverboard > 0;
      // only push timer updates to the UI thread while a power-up is running (plus one final zero)
      if (fxProgress && (anyFx || fxWasActive)) {
        fxWasActive = anyFx;
        const fx = g.effects;
        const d = g.durations;
        fxProgress.value = {
          magnet: fx.magnet / d.magnet,
          jetpack: fx.jetpack / d.jetpack,
          multiplier: fx.multiplier / d.multiplier,
          hoverboard: fx.hoverboard / d.hoverboard,
        };
      }

      hudTimer += dt;
      if (hudTimer > HUD_INTERVAL && g.phase === 'running') {
        hudTimer = 0;
        const fx = g.effects;
        setHud({
          score: g.score,
          coins: g.coins,
          hoverboards: g.hoverboards,
          effects: {
            magnet: fx.magnet > 0,
            jetpack: fx.jetpack > 0,
            multiplier: fx.multiplier > 0,
            hoverboard: fx.hoverboard > 0,
            shield: fx.shield,
          },
        });
      }
      if (g.phase === 'over' && !reported) {
        reported = true;
        const rec = recorded.current;
        const p = g.player;
        const isBest = useProgressStore.getState().recordRun({
          score: g.score,
          coins: g.coins - rec.coins,
          jumps: p.jumps - rec.jumps,
          slides: p.slides - rec.slides,
          distance: g.score - rec.score,
          bosses: g.bossesCleared - rec.bosses,
          tunnels: g.tunnelsCleared - rec.tunnels,
          firstEnd: !rec.ended,
        });
        recorded.current = {
          coins: g.coins,
          jumps: p.jumps,
          slides: p.slides,
          score: g.score,
          bosses: g.bossesCleared,
          tunnels: g.tunnelsCleared,
          ended: true,
        };
        finishRun(g.score, g.coins, isBest, canRevive(g), {
          distance: Math.floor(g.distance),
          bosses: g.bossesCleared,
          tunnels: g.tunnelsCleared,
        });
      }
      if (g.phase === 'running') reported = false;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size, picture, runId, fxProgress]);

  const act = useCallback((a: Action) => {
    if (game.current && !pausedRef.current) applyAction(game.current, a);
  }, []);

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 8,
    onUpdate: (e) => {
      if (swipeFired.current) return;
      const { translationX: tx, translationY: ty } = e;
      if (Math.max(Math.abs(tx), Math.abs(ty)) < SWIPE_THRESHOLD) return;
      swipeFired.current = true;
      if (Math.abs(tx) > Math.abs(ty)) act(tx > 0 ? 'right' : 'left');
      else act(ty < 0 ? 'jump' : 'slide');
    },
    onFinalize: () => {
      swipeFired.current = false;
    },
  });
  const doubleTap = useTapGesture({
    runOnJS: true,
    numberOfTaps: 2,
    maxDelay: 280,
    onActivate: () => act('hoverboard'),
  });
  const gestures = useSimultaneousGestures(pan, doubleTap);

  const view = (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {size && (
        <Canvas style={StyleSheet.absoluteFill}>
          <Picture picture={picture} />
          {blurred && (
            <BackdropBlur blur={10} clip={{ x: 0, y: 0, width: size.w, height: size.h }}>
              <Fill color="rgba(11, 11, 31, 0.35)" />
            </BackdropBlur>
          )}
        </Canvas>
      )}
    </View>
  );
  if (demo) return view;
  return <GestureDetector gesture={gestures}>{view}</GestureDetector>;
}
