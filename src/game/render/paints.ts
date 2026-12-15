import {
  BlurStyle,
  PaintStyle,
  Skia,
  StrokeCap,
  StrokeJoin,
  type SkPaint,
} from '@shopify/react-native-skia';

type PaintOpts = {
  stroke?: number;
  alpha?: number;
  blur?: number;
};

/** Creates a paint once; the render loop only ever reuses these. */
export function makePaint(color: string, { stroke, alpha = 1, blur }: PaintOpts = {}): SkPaint {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  p.setAlphaf(alpha);
  if (stroke !== undefined) {
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeWidth(stroke);
    p.setStrokeCap(StrokeCap.Round);
    p.setStrokeJoin(StrokeJoin.Round);
  }
  if (blur) p.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, blur, true));
  return p;
}

/** A neon stroke = a wide blurred halo plus a thin bright core. */
export type NeonStroke = { glow: SkPaint; core: SkPaint };

export function makeNeon(color: string, width: number, glowAlpha = 0.75): NeonStroke {
  return {
    glow: makePaint(color, { stroke: width * 3, alpha: glowAlpha, blur: width * 1.6 }),
    core: makePaint(color, { stroke: width }),
  };
}
