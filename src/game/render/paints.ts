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

/**
 * A neon stroke = a wide translucent halo plus a thin bright core.
 * Per-frame paints never use a blur mask filter: on phones every blurred draw
 * costs an extra offscreen pass, which is what made gameplay stutter. Pass
 * `blurred` only for things drawn once (the cached background).
 */
export type NeonStroke = { glow: SkPaint; core: SkPaint };

export function makeNeon(color: string, width: number, glowAlpha = 0.75, blurred = false): NeonStroke {
  return {
    glow: blurred
      ? makePaint(color, { stroke: width * 3, alpha: glowAlpha, blur: width * 1.6 })
      : makePaint(color, { stroke: width * 2.6, alpha: glowAlpha * 0.4 }),
    core: makePaint(color, { stroke: width }),
  };
}

const colorCache = new Map<string, Float32Array>();

/** Skia.Color with a cache, so the render loop doesn't re-parse colour strings every frame. */
export function col(color: string): Float32Array {
  let c = colorCache.get(color);
  if (!c) {
    c = Skia.Color(color) as Float32Array;
    colorCache.set(color, c);
  }
  return c;
}
