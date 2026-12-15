import { Skia, type SkCanvas, type SkPaint, type SkPicture } from '@shopify/react-native-skia';

import { powerUpColors } from '../../theme/colors';
import type { PowerUpKind } from '../entities/PowerUp';
import { makePaint } from './paints';

/**
 * Draws a power-up glyph centred on (cx, cy) within radius r, as white strokes.
 * Used both on the track pickups and in the HUD rings.
 */
export function drawPowerIcon(c: SkCanvas, kind: PowerUpKind, cx: number, cy: number, r: number, stroke: SkPaint) {
  const pb = Skia.PathBuilder.Make();
  stroke.setStrokeWidth(Math.max(1.2, r * 0.22));
  switch (kind) {
    case 'magnet': {
      // horseshoe magnet
      pb.moveTo(cx - r * 0.5, cy - r * 0.55);
      pb.lineTo(cx - r * 0.5, cy);
      pb.arcToOval(Skia.XYWHRect(cx - r * 0.5, cy - r * 0.5, r, r), 180, -180, false);
      pb.lineTo(cx + r * 0.5, cy - r * 0.55);
      c.drawPath(pb.detach(), stroke);
      // pole tips
      c.drawLine(cx - r * 0.75, cy - r * 0.42, cx - r * 0.25, cy - r * 0.42, stroke);
      c.drawLine(cx + r * 0.25, cy - r * 0.42, cx + r * 0.75, cy - r * 0.42, stroke);
      break;
    }
    case 'jetpack': {
      c.drawRRect(Skia.RRectXY(Skia.XYWHRect(cx - r * 0.55, cy - r * 0.6, r * 0.45, r * 0.8), r * 0.2, r * 0.2), stroke);
      c.drawRRect(Skia.RRectXY(Skia.XYWHRect(cx + r * 0.1, cy - r * 0.6, r * 0.45, r * 0.8), r * 0.2, r * 0.2), stroke);
      pb.moveTo(cx - r * 0.45, cy + r * 0.3);
      pb.lineTo(cx - r * 0.32, cy + r * 0.7);
      pb.lineTo(cx - r * 0.2, cy + r * 0.3);
      pb.moveTo(cx + r * 0.2, cy + r * 0.3);
      pb.lineTo(cx + r * 0.32, cy + r * 0.7);
      pb.lineTo(cx + r * 0.45, cy + r * 0.3);
      c.drawPath(pb.detach(), stroke);
      break;
    }
    case 'multiplier': {
      // "2"
      pb.moveTo(cx - r * 0.65, cy - r * 0.3);
      pb.cubicTo(cx - r * 0.6, cy - r * 0.75, cx + r * 0.05, cy - r * 0.7, cx - r * 0.05, cy - r * 0.2);
      pb.lineTo(cx - r * 0.65, cy + r * 0.5);
      pb.lineTo(cx, cy + r * 0.5);
      // "x"
      pb.moveTo(cx + r * 0.2, cy - r * 0.05);
      pb.lineTo(cx + r * 0.7, cy + r * 0.5);
      pb.moveTo(cx + r * 0.7, cy - r * 0.05);
      pb.lineTo(cx + r * 0.2, cy + r * 0.5);
      c.drawPath(pb.detach(), stroke);
      break;
    }
    case 'shield': {
      pb.moveTo(cx, cy - r * 0.7);
      pb.lineTo(cx + r * 0.6, cy - r * 0.45);
      pb.cubicTo(cx + r * 0.6, cy + r * 0.2, cx + r * 0.3, cy + r * 0.55, cx, cy + r * 0.75);
      pb.cubicTo(cx - r * 0.3, cy + r * 0.55, cx - r * 0.6, cy + r * 0.2, cx - r * 0.6, cy - r * 0.45);
      pb.close();
      c.drawPath(pb.detach(), stroke);
      break;
    }
    case 'hoverboard': {
      c.drawRRect(Skia.RRectXY(Skia.XYWHRect(cx - r * 0.75, cy - r * 0.15, r * 1.5, r * 0.3), r * 0.15, r * 0.15), stroke);
      c.drawLine(cx - r * 0.45, cy + r * 0.35, cx - r * 0.25, cy + r * 0.6, stroke);
      c.drawLine(cx + r * 0.45, cy + r * 0.35, cx + r * 0.25, cy + r * 0.6, stroke);
      break;
    }
  }
}

/** Pre-rendered HUD icon (white glyph with a coloured glow) for a power-up. */
export function makeIconPicture(kind: PowerUpKind, size: number): SkPicture {
  const rec = Skia.PictureRecorder();
  const c = rec.beginRecording(Skia.XYWHRect(0, 0, size, size));
  const glow = makePaint(powerUpColors[kind], { stroke: size * 0.12, alpha: 0.8, blur: size * 0.06 });
  drawPowerIcon(c, kind, size / 2, size / 2, size * 0.34, glow);
  const stroke = makePaint('#FFFFFF', { stroke: 2 });
  drawPowerIcon(c, kind, size / 2, size / 2, size * 0.34, stroke);
  return rec.finishRecordingAsPicture();
}
