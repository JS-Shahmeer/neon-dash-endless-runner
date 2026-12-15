import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { useSettingsStore } from '../store/settingsStore';
import { colors, fonts } from '../theme';
import { SpinningCoin } from './CoinCounter';

type Props = {
  price: number | null;
  /** Label shown instead of a price (e.g. MAXED, OWNED, SELECT). */
  label?: string;
  affordable: boolean;
  onBuy: () => boolean | void;
};

/** Compact buy button: coin + price. Shakes when you can't afford it. */
export function PriceButton({ price, label, affordable, onBuy }: Props) {
  const scale = useSharedValue(1);
  const shake = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateX: shake.value }],
  }));
  const disabled = price === null && !label;

  return (
    <Animated.View style={style}>
      <Pressable
        disabled={disabled}
        onPressIn={() => (scale.value = withSpring(0.94, { damping: 15, stiffness: 400 }))}
        onPressOut={() => (scale.value = withSpring(1))}
        onPress={() => {
          const ok = onBuy() !== false;
          const haptics = useSettingsStore.getState().haptics;
          if (ok) {
            if (haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          } else {
            shake.value = withSequence(
              withTiming(-6, { duration: 40 }),
              withTiming(6, { duration: 40 }),
              withTiming(-4, { duration: 40 }),
              withTiming(0, { duration: 40 }),
            );
            if (haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
          }
        }}
        style={[styles.btn, label ? styles.labelBtn : null, !affordable && price !== null && styles.poor]}
      >
        {label ? (
          <Text style={styles.label}>{label}</Text>
        ) : (
          <>
            <SpinningCoin size={14} />
            <Text style={styles.price}>{price?.toLocaleString()}</Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 92,
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.gold,
    backgroundColor: 'rgba(255, 214, 10, 0.12)',
  },
  labelBtn: { borderColor: colors.cyan, backgroundColor: 'rgba(0, 240, 255, 0.1)' },
  poor: { opacity: 0.45 },
  price: { color: colors.gold, fontFamily: fonts.headingBold, fontSize: 14 },
  label: { color: colors.cyan, fontFamily: fonts.headingBold, fontSize: 13, letterSpacing: 1 },
});
