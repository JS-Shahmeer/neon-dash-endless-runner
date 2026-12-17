import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import { MenuIcon, type MenuIconName } from '../src/components/MenuIcon';
import { NeonButton } from '../src/components/NeonButton';
import { tapFeedback } from '../src/game/feedback';
import { isComplete } from '../src/game/missions';
import { GameView } from '../src/game/GameView';
import { useProgressStore } from '../src/store/progressStore';
import { colors, fonts, spacing } from '../src/theme';

type Route = '/shop' | '/characters' | '/missions' | '/settings';

function MenuTile({ icon, label, route, badge = false }: { icon: MenuIconName; label: string; route: Route; badge?: boolean }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
      onPress={() => {
        tapFeedback();
        router.push(route);
      }}
    >
      <MenuIcon name={icon} size={30} color={colors.cyan} />
      <Text style={styles.tileLabel}>{label}</Text>
      {badge && <View style={styles.badge} />}
    </Pressable>
  );
}

export default function Home() {
  const best = useProgressStore((s) => s.bestScore);
  const balance = useProgressStore((s) => s.coins);
  const claimable = useProgressStore(
    (s) =>
      [...(s.missions?.missions ?? []), ...(s.weekly?.missions ?? [])].some((m) => isComplete(m) && !m.claimed),
  );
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
          <Pressable
            hitSlop={10}
            style={styles.gear}
            onPress={() => {
              tapFeedback();
              router.push('/settings');
            }}
          >
            <MenuIcon name="settings" size={26} color={colors.cyan} />
          </Pressable>
          <CoinBalance value={balance} />
        </View>
        <Animated.View entering={FadeInDown.duration(600)} style={styles.titleWrap}>
          <Animated.Text style={[styles.title, styles.titleGlow, flickerStyle]}>NEON</Animated.Text>
          <Animated.Text style={[styles.title, styles.titlePink, flickerStyle]}>DASH</Animated.Text>
          {best > 0 && <Text style={styles.best}>BEST {best.toLocaleString()}</Text>}
        </Animated.View>

        <View style={styles.spacerTop} />
        <Animated.View entering={FadeInDown.delay(250).duration(600)}>
          <Animated.View style={pulseStyle}>
            <NeonButton label="TAP TO RUN" size="lg" onPress={() => router.push('/game')} />
          </Animated.View>
        </Animated.View>
        <View style={styles.spacerBottom} />
        <Animated.View entering={FadeInDown.delay(400).duration(600)} style={styles.menu}>
          <MenuTile icon="shop" label="SHOP" route="/shop" />
          <MenuTile icon="characters" label="RUNNERS" route="/characters" />
          <MenuTile icon="missions" label="MISSIONS" route="/missions" badge={claimable} />
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgDeep },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(11, 11, 31, 0.25)' },
  safe: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.md },
  topBar: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  gear: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menu: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.sm },
  tile: {
    width: 92,
    paddingVertical: spacing.md,
    borderRadius: 18,
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  tilePressed: { transform: [{ scale: 0.95 }], borderColor: colors.cyan },
  tileLabel: { color: colors.textPrimary, fontFamily: fonts.headingMedium, fontSize: 10, letterSpacing: 1.5 },
  badge: {
    position: 'absolute',
    top: 8,
    right: 10,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.green,
    shadowColor: colors.green,
    shadowOpacity: 1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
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
  spacerTop: { flex: 2 },
  spacerBottom: { flex: 3 },
});
