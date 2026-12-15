import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { colors, fonts } from '../theme';

/** Gold coin that spins around its vertical axis. */
export function SpinningCoin({ size = 22 }: { size?: number }) {
  const spin = useSharedValue(0);
  useEffect(() => {
    spin.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.linear }), -1);
  }, [spin]);
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.max(0.15, Math.abs(Math.cos(spin.value * Math.PI * 2))) }],
  }));
  return (
    <Animated.View
      style={[
        styles.coin,
        { width: size, height: size, borderRadius: size / 2, borderWidth: size * 0.12 },
        style,
      ]}
    >
      <View style={[styles.coinInner, { width: size * 0.45, height: size * 0.45, borderRadius: size }]} />
    </Animated.View>
  );
}

/** HUD coin counter (top-right). Pops briefly whenever the value increases. */
export function CoinCounter({ value }: { value: number }) {
  const pop = useSharedValue(1);
  useEffect(() => {
    if (value > 0) pop.value = withSequence(withTiming(1.18, { duration: 70 }), withTiming(1, { duration: 140 }));
  }, [value, pop]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  return (
    <View style={styles.pill}>
      <SpinningCoin />
      <Animated.Text style={[styles.text, popStyle]}>{value.toLocaleString()}</Animated.Text>
    </View>
  );
}

/** Coin balance pill for menus (static, no pop). */
export function CoinBalance({ value }: { value: number }) {
  return (
    <View style={styles.pill}>
      <SpinningCoin size={18} />
      <Text style={[styles.text, styles.textSmall]}>{value.toLocaleString()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#FFD60A44',
  },
  coin: {
    backgroundColor: colors.gold,
    borderColor: '#FFB300',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.gold,
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  coinInner: { backgroundColor: '#FFE97A' },
  text: {
    color: colors.gold,
    fontFamily: fonts.headingBold,
    fontSize: 18,
    minWidth: 28,
    textShadowColor: colors.gold,
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 0 },
  },
  textSmall: { fontSize: 15 },
});
