import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { tapFeedback } from '../game/feedback';
import { colors } from '../theme';

const W = 56;
const H = 30;
const KNOB = 22;

/** On/off toggle with a glowing green "on" state. */
export function NeonSwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const t = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    t.value = withSpring(value ? 1 : 0, { damping: 16, stiffness: 220 });
  }, [value, t]);

  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 1], ['rgba(28,28,58,0.9)', 'rgba(57,255,20,0.25)']),
    borderColor: interpolateColor(t.value, [0, 1], ['#00F0FF44', colors.green]),
  }));
  const knob = useAnimatedStyle(() => ({
    transform: [{ translateX: t.value * (W - KNOB - 8) }],
    backgroundColor: interpolateColor(t.value, [0, 1], [colors.textSecondary, colors.green]),
  }));

  return (
    <Pressable
      hitSlop={8}
      onPress={() => {
        tapFeedback();
        onChange(!value);
      }}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: W, height: H, borderRadius: H / 2, borderWidth: 1.5, padding: 2.5, justifyContent: 'center' },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    marginLeft: 1.5,
    shadowColor: colors.green,
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
});
