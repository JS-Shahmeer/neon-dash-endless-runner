import { router } from 'expo-router';
import { memo, useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useSharedValue,
  ZoomIn,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoinCounter, SpinningCoin } from '../src/components/CoinCounter';
import { GlassCard } from '../src/components/GlassCard';
import { NeonButton } from '../src/components/NeonButton';
import { NewBestBurst } from '../src/components/NewBestBurst';
import { PowerUpRing } from '../src/components/PowerUpRing';
import { useCountUp } from '../src/components/useCountUp';
import { GameView, type FxProgress, type GameController } from '../src/game/GameView';
import type { PowerUpKind } from '../src/game/entities/PowerUp';
import { useGameStore } from '../src/store/gameStore';
import { REVIVE_COST, useProgressStore } from '../src/store/progressStore';
import { colors, fonts, spacing } from '../src/theme';

const RING_ORDER: PowerUpKind[] = ['shield', 'hoverboard', 'jetpack', 'magnet', 'multiplier'];

export default function GameScreen() {
  // Only what the screen layout needs: the live HUD numbers live in <Hud /> so the
  // game view isn't re-rendered every time the score ticks.
  const { phase, runId, newRun } = useGameStore(
    useShallow((s) => ({ phase: s.phase, runId: s.runId, newRun: s.newRun })),
  );
  const [paused, setPaused] = useState(false);
  const fxProgress = useSharedValue<FxProgress>({
    magnet: 0,
    jetpack: 0,
    multiplier: 0,
    hoverboard: 0,
  });
  const controller = useRef<GameController>(null);

  // fresh run whenever the screen opens
  useEffect(() => {
    newRun();
  }, [newRun]);

  // auto-pause when the app is sent to the background (call, notification, home button)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') setPaused(true);
    });
    return () => sub.remove();
  }, []);

  const restart = () => {
    setPaused(false);
    newRun();
  };

  const isPaused = paused && phase === 'running';

  return (
    <View style={styles.root}>
      <GameView ref={controller} runId={runId} paused={isPaused} blurred={isPaused} fxProgress={fxProgress} />

      {phase === 'running' && !isPaused && <Hud fxProgress={fxProgress} onPause={() => setPaused(true)} />}

      {isPaused && (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(120)} style={styles.overlay}>
          <Animated.View entering={FadeInDown.duration(250)}>
            <GlassCard style={styles.panel}>
              <Text style={styles.panelTitle}>PAUSED</Text>
              <NeonButton label="RESUME" onPress={() => setPaused(false)} style={styles.btn} />
              <NeonButton label="RESTART" variant="ghost" onPress={restart} style={styles.btn} />
              <NeonButton label="HOME" variant="ghost" onPress={() => router.back()} style={styles.btn} />
            </GlassCard>
          </Animated.View>
        </Animated.View>
      )}

      {phase === 'over' && (
        <GameOver
          onRevive={() => {
            if (useProgressStore.getState().spendCoins(REVIVE_COST)) controller.current?.revive();
          }}
          onAgain={restart}
        />
      )}
    </View>
  );
}

const Hud = memo(function Hud({ fxProgress, onPause }: { fxProgress: SharedValue<FxProgress>; onPause: () => void }) {
  const { score, coins, effects, hoverboards } = useGameStore(
    useShallow((s) => ({
      score: s.score,
      coins: s.coins,
      effects: s.effects,
      hoverboards: s.hoverboards,
    })),
  );
  return (
    <SafeAreaView style={styles.hud} pointerEvents="box-none">
      <View style={styles.hudRow} pointerEvents="box-none">
        <Pressable hitSlop={12} onPress={onPause} style={styles.pauseBtn}>
          <View style={styles.pauseBar} />
          <View style={styles.pauseBar} />
        </Pressable>
        <Text style={styles.score}>{score.toLocaleString()}</Text>
        <CoinCounter value={coins} />
      </View>

      <View style={styles.rings} pointerEvents="none">
        {RING_ORDER.filter((k) => effects[k]).map((k) => (
          <PowerUpRing key={k} kind={k} progress={fxProgress} />
        ))}
      </View>

      {hoverboards > 0 && !effects.hoverboard && (
        <View style={styles.board} pointerEvents="none">
          <PowerUpRing kind="hoverboard" />
          <Text style={styles.boardText}>×{hoverboards}</Text>
          <Text style={styles.boardHint}>double-tap</Text>
        </View>
      )}
    </SafeAreaView>
  );
});

function GameOver({ onRevive, onAgain }: { onRevive: () => void; onAgain: () => void }) {
  const { score, coins, isNewBest, canRevive, runStats } = useGameStore(
    useShallow((s) => ({
      score: s.score,
      coins: s.coins,
      isNewBest: s.isNewBest,
      canRevive: s.canRevive,
      runStats: s.runStats,
    })),
  );
  const best = useProgressStore((s) => s.bestScore);
  const balance = useProgressStore((s) => s.coins);
  const shownScore = useCountUp(score, 1100, 250);
  const shownCoins = useCountUp(coins, 700, 900);
  const affordable = balance >= REVIVE_COST;

  return (
    <Animated.View entering={FadeIn.duration(250)} style={styles.overlay}>
      <Animated.View entering={FadeInDown.duration(400)}>
        <GlassCard style={styles.panel}>
          <Text style={styles.panelTitle}>GAME OVER</Text>
          <View style={styles.scoreBlock}>
            {isNewBest && <NewBestBurst />}
            {isNewBest && (
              <Animated.Text entering={ZoomIn.delay(900).springify()} style={styles.newBest}>
                NEW BEST!
              </Animated.Text>
            )}
            <Text style={styles.finalScore}>{shownScore.toLocaleString()}</Text>
          </View>
          <View style={styles.earned}>
            <SpinningCoin size={18} />
            <Text style={styles.earnedText}>+{shownCoins.toLocaleString()}</Text>
          </View>
          <Text style={styles.bestLine}>BEST {best.toLocaleString()}</Text>
          <View style={styles.statRow}>
            <Stat label="METRES" value={runStats.distance} />
            <Stat label={runStats.bosses === 1 ? 'BOSS' : 'BOSSES'} value={runStats.bosses} />
            <Stat label={runStats.tunnels === 1 ? 'TUNNEL' : 'TUNNELS'} value={runStats.tunnels} />
          </View>

          {canRevive && (
            <NeonButton
              label={affordable ? `REVIVE · ${REVIVE_COST}` : `REVIVE · NEED ${REVIVE_COST}`}
              onPress={affordable ? onRevive : () => {}}
              style={{ ...styles.btn, opacity: affordable ? 1 : 0.45 }}
            />
          )}
          <NeonButton
            label="PLAY AGAIN"
            variant={canRevive ? 'ghost' : 'primary'}
            onPress={onAgain}
            style={styles.btn}
          />
          <NeonButton label="HOME" variant="ghost" onPress={() => router.back()} style={styles.btn} />
        </GlassCard>
      </Animated.View>
    </Animated.View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value.toLocaleString()}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const glow = (color: string, radius = 14) => ({
  textShadowColor: color,
  textShadowRadius: radius,
  textShadowOffset: { width: 0, height: 0 },
});

const styles = StyleSheet.create({
  statRow: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md, marginTop: spacing.sm },
  stat: { alignItems: 'center', minWidth: 70 },
  statValue: { color: colors.textPrimary, fontFamily: fonts.headingBold, fontSize: 16 },
  statLabel: { color: colors.textSecondary, fontFamily: fonts.headingMedium, fontSize: 9, letterSpacing: 1.5, marginTop: 2 },
  root: { flex: 1, backgroundColor: colors.bgDeep },
  hud: { ...StyleSheet.absoluteFill },
  hudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  score: {
    color: colors.textPrimary,
    fontFamily: fonts.heading,
    fontSize: 40,
    letterSpacing: 2,
    ...glow(colors.cyan),
  },
  pauseBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pauseBar: {
    width: 5,
    height: 16,
    borderRadius: 2,
    backgroundColor: colors.cyan,
  },
  rings: { position: 'absolute', left: spacing.md, top: 120, gap: spacing.sm },
  board: {
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    opacity: 0.85,
  },
  boardText: {
    color: colors.cyan,
    fontFamily: fonts.headingBold,
    fontSize: 16,
  },
  boardHint: {
    color: colors.textSecondary,
    fontFamily: fonts.body,
    fontSize: 12,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(11, 11, 31, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: { alignItems: 'center', minWidth: 300, paddingVertical: spacing.xl },
  panelTitle: {
    color: colors.pink,
    fontFamily: fonts.heading,
    fontSize: 30,
    letterSpacing: 4,
    marginBottom: spacing.sm,
    ...glow(colors.pink, 12),
  },
  scoreBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 110,
    minWidth: 260,
  },
  newBest: {
    color: colors.gold,
    fontFamily: fonts.heading,
    fontSize: 22,
    letterSpacing: 3,
    ...glow(colors.gold),
  },
  finalScore: {
    color: colors.textPrimary,
    fontFamily: fonts.heading,
    fontSize: 52,
    ...glow(colors.cyan, 10),
  },
  earned: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.xs,
  },
  earnedText: {
    color: colors.gold,
    fontFamily: fonts.headingBold,
    fontSize: 20,
    ...glow(colors.gold, 8),
  },
  bestLine: {
    color: colors.textSecondary,
    fontFamily: fonts.headingMedium,
    fontSize: 14,
    letterSpacing: 2,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  btn: { marginTop: spacing.md },
});
