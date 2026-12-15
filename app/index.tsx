import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CoinBalance } from '../src/components/CoinCounter';
import { NeonButton } from '../src/components/NeonButton';
import { GameView } from '../src/game/GameView';
import { useProgressStore } from '../src/store/progressStore';
import { colors, fonts, spacing } from '../src/theme';

export default function Home() {
  const best = useProgressStore((s) => s.bestScore);
  const balance = useProgressStore((s) => s.coins);
  // stop the attract-mode loop while the game screen is on top
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const pulse = useSharedValue(1);
  const flicker = useSharedValue(1);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1.06, { duration: 700, easing: Easing.inOut(Easing.quad) }), -1, true);
    flicker.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2200 }),
        withTiming(0.35, { duration: 50 }),
        withTiming(1, { duration: 60 }),
        withTiming(0.5, { duration: 40 }),
        withTiming(1, { duration: 80 }),
      ),
      -1,
    );
  }, [pulse, flicker]);

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const flickerStyle = useAnimatedStyle(() => ({ opacity: flicker.value }));

  return (
    <View style={styles.root}>
      <GameView runId={0} demo paused={!focused} />
      <View style={styles.scrim} pointerEvents="none" />
      <SafeAreaView style={styles.safe}>
        <View style={styles.topBar}>
          <CoinBalance value={balance} />
        </View>
        <Animated.View entering={FadeInDown.duration(600)} style={styles.titleWrap}>
          <Animated.Text style={[styles.title, styles.titleGlow, flickerStyle]}>NEON</Animated.Text>
          <Animated.Text style={[styles.title, styles.titlePink, flickerStyle]}>DASH</Animated.Text>
          {best > 0 && <Text style={styles.best}>BEST {best.toLocaleString()}</Text>}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(250).duration(600)} style={styles.cta}>
          <Animated.View style={pulseStyle}>
            <NeonButton label="TAP TO RUN" size="lg" onPress={() => router.push('/game')} />
          </Animated.View>
        </Animated.View>
        <Text style={styles.hint}>Swipe ← → to switch lanes · ↑ jump · ↓ slide</Text>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgDeep },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(11, 11, 31, 0.25)' },
  safe: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.xl },
  topBar: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: spacing.md },
  titleWrap: { alignItems: 'center' },
  title: { fontFamily: fonts.heading, fontSize: 64, letterSpacing: 8, lineHeight: 72 },
  titleGlow: {
    color: colors.cyan,
    textShadowColor: colors.cyan,
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  titlePink: {
    color: colors.pink,
    textShadowColor: colors.pink,
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  best: {
    marginTop: spacing.sm,
    color: colors.gold,
    fontFamily: fonts.headingBold,
    fontSize: 14,
    letterSpacing: 3,
  },
  cta: { marginBottom: spacing.sm },
  hint: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 13, marginBottom: spacing.md },
});
