import { Canvas, Picture, Skia, type SkPicture } from '@shopify/react-native-skia';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import { useGameStore } from '../store/gameStore';
import { useProgressStore } from '../store/progressStore';
import { applyAction, clearEvents, createGame, step, type Action, type GameState } from './engine';
import { playFeedback } from './feedback';
import { GameRenderer } from './render/GameRenderer';

const SWIPE_THRESHOLD = 24;
const HUD_INTERVAL = 0.1;

function emptyPicture(): SkPicture {
  const rec = Skia.PictureRecorder();
  rec.beginRecording(Skia.XYWHRect(0, 0, 1, 1));
  return rec.finishRecordingAsPicture();
}

/**
 * Hosts one run: owns the engine state, the frame loop and swipe input.
 *
 * The simulation and picture recording run on the JS thread each animation
 * frame; the recorded SkPicture is handed to the UI thread through a Reanimated
 * shared value, so React never re-renders during play.
 */
type Props = {
  runId: number;
  paused?: boolean;
  /** Attract mode (Home screen background): no obstacles, no input. */
  demo?: boolean;
};

export function GameView({ runId, paused = false, demo = false }: Props) {
  const picture = useSharedValue<SkPicture>(emptyPicture());
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const game = useRef<GameState | null>(null);
  const renderer = useRef<GameRenderer | null>(null);
  const swipeFired = useRef(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || size.w !== width || size.h !== height) setSize({ w: width, h: height });
  };

  useEffect(() => {
    if (!size) return;
    renderer.current = new GameRenderer(size.w, size.h);
  }, [size]);

  // new run
  useEffect(() => {
    game.current = createGame(Date.now(), { demo });
  }, [runId, demo]);

  useEffect(() => {
    if (!size) return;
    let raf = 0;
    let last = 0;
    let hudTimer = 0;
    let reported = false;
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
      playFeedback(g.events);
      clearEvents(g);
      picture.value = r.draw(g, now);

      if (g.demo) return;
      hudTimer += dt;
      if (hudTimer > HUD_INTERVAL && g.phase === 'running') {
        hudTimer = 0;
        setHud(g.score);
      }
      if (g.phase === 'over' && !reported) {
        reported = true;
        const isBest = useProgressStore.getState().recordRun(g.score);
        finishRun(g.score, isBest);
      }
      if (g.phase === 'running') reported = false;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size, picture, runId]);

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

  const view = (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {size && (
        <Canvas style={StyleSheet.absoluteFill}>
          <Picture picture={picture} />
        </Canvas>
      )}
    </View>
  );
  if (demo) return view;
  return <GestureDetector gesture={pan}>{view}</GestureDetector>;
}
