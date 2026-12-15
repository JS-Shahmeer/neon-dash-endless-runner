import { Canvas, Circle, LinearGradient, Rect, vec, BlurMask } from '@shopify/react-native-skia';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../theme';

/** Deep purple-to-navy gradient with soft neon orbs, for the menu screens. */
export function ScreenBackground({ children }: { children: ReactNode }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View style={styles.root} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 && (
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Rect x={0} y={0} width={size.w} height={size.h}>
            <LinearGradient start={vec(0, 0)} end={vec(0, size.h)} colors={[colors.bgTop, colors.bgDeep]} />
          </Rect>
          <Circle cx={size.w * 0.9} cy={size.h * 0.12} r={size.w * 0.45} color={colors.pink} opacity={0.12}>
            <BlurMask blur={60} style="normal" />
          </Circle>
          <Circle cx={size.w * 0.05} cy={size.h * 0.75} r={size.w * 0.5} color={colors.cyan} opacity={0.08}>
            <BlurMask blur={70} style="normal" />
          </Circle>
        </Canvas>
      )}
      <SafeAreaView style={styles.safe}>{children}</SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgDeep },
  safe: { flex: 1 },
});
