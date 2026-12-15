import { BlurMask, Canvas, Circle, Path, Picture, Skia } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';

import type { FxProgress } from '../game/GameView';
import type { PowerUpKind } from '../game/entities/PowerUp';
import { makeIconPicture } from '../game/render/icons';
import { powerUpColors } from '../theme';

const SIZE = 52;
const STROKE = 4;

type Props = {
  kind: PowerUpKind;
  /** Timed power-ups read their fraction from here; the shield has no timer. */
  progress?: SharedValue<FxProgress>;
};

/** Circular countdown ring with the power-up's glyph, shown on the HUD's left side. */
export function PowerUpRing({ kind, progress }: Props) {
  const color = powerUpColors[kind];
  const icon = useMemo(() => makeIconPicture(kind, SIZE), [kind]);
  const ring = useMemo(() => {
    const pb = Skia.PathBuilder.Make();
    // start at 12 o'clock, clockwise
    pb.addArc(Skia.XYWHRect(STROKE, STROKE, SIZE - STROKE * 2, SIZE - STROKE * 2), -90, 359.9);
    return pb.detach();
  }, []);
  const end = useDerivedValue(() => {
    if (!progress || kind === 'shield') return 1;
    const v = progress.value[kind as keyof FxProgress];
    return Math.max(0, Math.min(1, v));
  });

  return (
    <Animated.View entering={ZoomIn.springify()} exiting={ZoomOut.duration(150)} style={{ width: SIZE, height: SIZE }}>
      <Canvas style={{ width: SIZE, height: SIZE }}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={SIZE / 2 - STROKE} color="rgba(28, 28, 58, 0.85)" />
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={SIZE / 2 - STROKE}
          color={color}
          style="stroke"
          strokeWidth={STROKE}
          opacity={0.2}
        />
        <Path path={ring} start={0} end={end} color={color} style="stroke" strokeWidth={STROKE} strokeCap="round">
          <BlurMask blur={3} style="solid" />
        </Path>
        <Picture picture={icon} />
      </Canvas>
    </Animated.View>
  );
}
