import { BlurMask, Canvas, Group, Path, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import {
  Easing,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '../theme';

const RAYS = 14;

/** Rotating gold sunburst drawn behind the "NEW BEST!" label. */
export function NewBestBurst({ size = 260 }: { size?: number }) {
  const turn = useSharedValue(0);
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.back(2)) });
    turn.value = withRepeat(withTiming(1, { duration: 9000, easing: Easing.linear }), -1);
  }, [turn, grow]);

  const rays = useMemo(() => {
    const pb = Skia.PathBuilder.Make();
    const c = size / 2;
    const r = size / 2;
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * Math.PI * 2;
      const w = (Math.PI / RAYS) * 0.45;
      pb.moveTo(c, c);
      pb.lineTo(c + Math.cos(a - w) * r, c + Math.sin(a - w) * r);
      pb.lineTo(c + Math.cos(a + w) * r, c + Math.sin(a + w) * r);
      pb.close();
    }
    return pb.detach();
  }, [size]);

  const transform = useDerivedValue(() => [
    { rotate: turn.value * Math.PI * 2 },
    { scale: grow.value },
  ]);

  return (
    <Canvas
      style={StyleSheet.flatten([styles.canvas, { width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }])}
      pointerEvents="none"
    >
      <Group origin={{ x: size / 2, y: size / 2 }} transform={transform}>
        <Path path={rays} color={colors.gold} opacity={0.28}>
          <BlurMask blur={6} style="normal" />
        </Path>
      </Group>
    </Canvas>
  );
}

const styles = StyleSheet.create({
  canvas: { position: 'absolute', left: '50%', top: '50%' },
});
