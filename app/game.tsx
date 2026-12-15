import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GlassCard } from '../src/components/GlassCard';
import { NeonButton } from '../src/components/NeonButton';
import { GameView } from '../src/game/GameView';
import { useGameStore } from '../src/store/gameStore';
import { useProgressStore } from '../src/store/progressStore';
import { colors, fonts, spacing } from '../src/theme';

export default function GameScreen() {
  const { phase, score, runId, isNewBest, newRun } = useGameStore();
  const best = useProgressStore((s) => s.bestScore);
  const [paused, setPaused] = useState(false);

  // fresh run whenever the screen opens
  useEffect(() => {
    newRun();
  }, [newRun]);

  const restart = () => {
    setPaused(false);
    newRun();
  };

  return (
    <View style={styles.root}>
      <GameView runId={runId} paused={paused} />

      <SafeAreaView style={styles.hud} pointerEvents="box-none">
        <View style={styles.hudRow} pointerEvents="box-none">
          <Pressable hitSlop={12} onPress={() => setPaused(true)} style={styles.pauseBtn}>
            <View style={styles.pauseBar} />
            <View style={styles.pauseBar} />
          </Pressable>
          <Text style={styles.score}>{score.toLocaleString()}</Text>
          <View style={styles.pauseBtnSpacer} />
        </View>
      </SafeAreaView>

      {paused && phase === 'running' && (
        <Animated.View entering={FadeIn.duration(150)} style={styles.overlay}>
          <GlassCard style={styles.panel}>
            <Text style={styles.panelTitle}>PAUSED</Text>
            <NeonButton label="RESUME" onPress={() => setPaused(false)} style={styles.btn} />
            <NeonButton label="RESTART" variant="ghost" onPress={restart} style={styles.btn} />
            <NeonButton label="HOME" variant="ghost" onPress={() => router.back()} style={styles.btn} />
          </GlassCard>
        </Animated.View>
      )}

      {phase === 'over' && (
        <Animated.View entering={FadeIn.duration(250)} style={styles.overlay}>
          <Animated.View entering={FadeInDown.duration(400)}>
            <GlassCard style={styles.panel}>
              <Text style={styles.panelTitle}>GAME OVER</Text>
              {isNewBest && (
                <Animated.Text entering={ZoomIn.springify()} style={styles.newBest}>
                  NEW BEST!
                </Animated.Text>
              )}
              <Text style={styles.finalScore}>{score.toLocaleString()}</Text>
              <Text style={styles.bestLine}>BEST {best.toLocaleString()}</Text>
              <NeonButton label="PLAY AGAIN" onPress={restart} style={styles.btn} />
              <NeonButton label="HOME" variant="ghost" onPress={() => router.back()} style={styles.btn} />
            </GlassCard>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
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
    textShadowColor: colors.cyan,
    textShadowRadius: 14,
    textShadowOffset: { width: 0, height: 0 },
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
  pauseBtnSpacer: { width: 44 },
  pauseBar: { width: 5, height: 16, borderRadius: 2, backgroundColor: colors.cyan },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(11, 11, 31, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: { alignItems: 'center', minWidth: 290, paddingVertical: spacing.xl },
  panelTitle: {
    color: colors.pink,
    fontFamily: fonts.heading,
    fontSize: 30,
    letterSpacing: 4,
    marginBottom: spacing.md,
    textShadowColor: colors.pink,
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
  newBest: {
    color: colors.gold,
    fontFamily: fonts.heading,
    fontSize: 22,
    letterSpacing: 3,
    textShadowColor: colors.gold,
    textShadowRadius: 14,
    textShadowOffset: { width: 0, height: 0 },
  },
  finalScore: {
    color: colors.textPrimary,
    fontFamily: fonts.heading,
    fontSize: 52,
    marginVertical: spacing.sm,
  },
  bestLine: {
    color: colors.textSecondary,
    fontFamily: fonts.headingMedium,
    fontSize: 14,
    letterSpacing: 2,
    marginBottom: spacing.lg,
  },
  btn: { marginTop: spacing.md },
});
