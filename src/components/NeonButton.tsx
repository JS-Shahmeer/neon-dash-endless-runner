import { BlurMask, Canvas, LinearGradient, RoundedRect, vec } from '@shopify/react-native-skia';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { tapFeedback } from '../game/feedback';
import { colors, fonts, radii } from '../theme';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost';
  size?: 'md' | 'lg';
  style?: ViewStyle;
};

const GLOW = 14;

/** Gradient pill (#FF2E97 → #7B2FFF) with soft outer glow, press scale 0.95 and haptics. */
export function NeonButton({ label, onPress, variant = 'primary', size = 'md', style }: Props) {
  const scale = useSharedValue(1);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const primary = variant === 'primary';

  return (
    <Animated.View style={[animated, style]}>
      <Pressable
        onPressIn={() => {
          scale.value = withSpring(0.95, { damping: 15, stiffness: 400 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 12, stiffness: 300 });
        }}
        onPress={() => {
          tapFeedback();
          onPress();
        }}
        onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        style={[styles.button, size === 'lg' && styles.lg, !primary && styles.ghost]}
      >
        {box.w > 0 && (
          <Canvas
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: -GLOW,
              top: -GLOW,
              width: box.w + GLOW * 2,
              height: box.h + GLOW * 2,
            }}
          >
            {primary ? (
              <>
                <RoundedRect x={GLOW} y={GLOW} width={box.w} height={box.h} r={radii.md} opacity={0.65}>
                  <LinearGradient start={vec(GLOW, 0)} end={vec(GLOW + box.w, 0)} colors={[colors.pink, colors.violet]} />
                  <BlurMask blur={10} style="normal" />
                </RoundedRect>
                <RoundedRect x={GLOW} y={GLOW} width={box.w} height={box.h} r={radii.md}>
                  <LinearGradient start={vec(GLOW, 0)} end={vec(GLOW + box.w, 0)} colors={[colors.pink, colors.violet]} />
                </RoundedRect>
              </>
            ) : (
              <RoundedRect
                x={GLOW + 0.5}
                y={GLOW + 0.5}
                width={box.w - 1}
                height={box.h - 1}
                r={radii.md}
                color={colors.cyan}
                style="stroke"
                strokeWidth={1.5}
              >
                <BlurMask blur={3} style="solid" />
              </RoundedRect>
            )}
          </Canvas>
        )}
        <Text style={[styles.label, size === 'lg' && styles.labelLg, !primary && styles.labelGhost]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 180,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lg: { paddingVertical: 20, paddingHorizontal: 40, minWidth: 240 },
  ghost: { backgroundColor: 'rgba(28, 28, 58, 0.6)' },
  label: {
    color: colors.textPrimary,
    fontFamily: fonts.headingBold,
    fontSize: 16,
    letterSpacing: 2,
  },
  labelLg: { fontSize: 22, fontFamily: fonts.heading, letterSpacing: 3 },
  labelGhost: { color: colors.cyan },
});
