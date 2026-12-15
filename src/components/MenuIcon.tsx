import { BlurMask, Canvas, Group, Path, Skia, type SkPath } from '@shopify/react-native-skia';
import { useMemo } from 'react';

export type MenuIconName = 'shop' | 'characters' | 'missions' | 'settings' | 'back';

function buildPath(name: MenuIconName, s: number): SkPath {
  const pb = Skia.PathBuilder.Make();
  const c = s / 2;
  switch (name) {
    case 'shop': // shopping bag
      pb.addRRect(Skia.RRectXY(Skia.XYWHRect(s * 0.2, s * 0.36, s * 0.6, s * 0.48), s * 0.06, s * 0.06));
      pb.moveTo(s * 0.36, s * 0.42);
      pb.lineTo(s * 0.36, s * 0.3);
      pb.arcToOval(Skia.XYWHRect(s * 0.36, s * 0.16, s * 0.28, s * 0.28), 180, 180, false);
      pb.lineTo(s * 0.64, s * 0.42);
      break;
    case 'characters': // head and shoulders
      pb.addCircle(c, s * 0.34, s * 0.14);
      pb.moveTo(s * 0.2, s * 0.82);
      pb.cubicTo(s * 0.2, s * 0.56, s * 0.8, s * 0.56, s * 0.8, s * 0.82);
      // visor
      pb.moveTo(s * 0.4, s * 0.34);
      pb.lineTo(s * 0.6, s * 0.34);
      break;
    case 'missions': // flag
      pb.moveTo(s * 0.28, s * 0.84);
      pb.lineTo(s * 0.28, s * 0.16);
      pb.lineTo(s * 0.76, s * 0.28);
      pb.lineTo(s * 0.28, s * 0.42);
      break;
    case 'settings': {
      // gear
      pb.addCircle(c, c, s * 0.13);
      pb.addCircle(c, c, s * 0.26);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        pb.moveTo(c + Math.cos(a) * s * 0.27, c + Math.sin(a) * s * 0.27);
        pb.lineTo(c + Math.cos(a) * s * 0.37, c + Math.sin(a) * s * 0.37);
      }
      break;
    }
    case 'back':
      pb.moveTo(s * 0.6, s * 0.25);
      pb.lineTo(s * 0.35, s * 0.5);
      pb.lineTo(s * 0.6, s * 0.75);
      break;
  }
  return pb.detach();
}

/** Neon line icon drawn in Skia. */
export function MenuIcon({ name, size = 28, color }: { name: MenuIconName; size?: number; color: string }) {
  const path = useMemo(() => buildPath(name, size), [name, size]);
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <Group>
        <Path path={path} color={color} style="stroke" strokeWidth={size * 0.09} strokeCap="round" strokeJoin="round" opacity={0.7}>
          <BlurMask blur={size * 0.08} style="normal" />
        </Path>
        <Path path={path} color={color} style="stroke" strokeWidth={size * 0.07} strokeCap="round" strokeJoin="round" />
      </Group>
    </Canvas>
  );
}
