import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useProgressStore } from '../src/store/progressStore';
import { colors, fonts } from '../src/theme';

/** Animated splash: the logo flickers on like a failing neon sign, then settles. */
export default function Splash() {
  const neon = useSharedValue(0);
  const dash = useSharedValue(0);
  const line = useSharedValue(0);

  useEffect(() => {
    const flicker = (v: typeof neon, delay: number) => {
      v.value = withDelay(
        delay,
        withSequence(
          withTiming(1, { duration: 60 }),
          withTiming(0.1, { duration: 70 }),
          withTiming(0.9, { duration: 50 }),
          withTiming(0.2, { duration: 120 }),
          withTiming(1, { duration: 60 }),
          withTiming(0.6, { duration: 40 }),
          withTiming(1, { duration: 200 }),
        ),
      );
    };
    flicker(neon, 200);
    flicker(dash, 650);
    line.value = withDelay(1100, withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) }));
    useProgressStore.getState().refreshMissions();
    const t = setTimeout(() => router.replace('/home'), 2100);
    return () => clearTimeout(t);
  }, [neon, dash, line]);

  const neonStyle = useAnimatedStyle(() => ({ opacity: neon.value }));
  const dashStyle = useAnimatedStyle(() => ({ opacity: dash.value }));
  const lineStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: line.value }], opacity: line.value }));

  return (
    <Animated.View exiting={FadeOut.duration(300)} style={styles.root}>
      <View style={styles.logo}>
        <Animated.Text style={[styles.word, styles.cyan, neonStyle]}>NEON</Animated.Text>
        <Animated.Text style={[styles.word, styles.pink, dashStyle]}>DASH</Animated.Text>
        <Animated.View style={[styles.line, lineStyle]} />
      </View>
    </Animated.View>
  );
}

const glow = (c: string) => ({ color: c, textShadowColor: c, textShadowRadius: 22, textShadowOffset: { width: 0, height: 0 } });

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgDeep, alignItems: 'center', justifyContent: 'center' },
  logo: { alignItems: 'center' },
  word: { fontFamily: fonts.heading, fontSize: 64, letterSpacing: 8, lineHeight: 74 },
  cyan: glow(colors.cyan),
  pink: glow(colors.pink),
  line: {
    marginTop: 14,
    width: 220,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.gold,
    shadowColor: colors.gold,
    shadowOpacity: 1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
});
