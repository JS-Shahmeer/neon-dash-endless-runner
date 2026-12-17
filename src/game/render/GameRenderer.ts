import {
  BlendMode,
  ClipOp,
  Skia,
  TileMode,
  type SkCanvas,
  type SkFont,
  type SkPaint,
  type SkImage,
  type SkPicture,
  type SkRect,
} from '@shopify/react-native-skia';
import { PixelRatio } from 'react-native';

import { colors, powerUpColors } from '../../theme/colors';
import { BOSS_AHEAD, BOSS_HEIGHT, LASER_ARM_DISTANCE, VIEW_DISTANCE } from '../constants';
import { CRASH_DURATION, type GameState, type SectionSpan } from '../engine';
import type { Coin } from '../entities/Coin';
import type { Obstacle } from '../entities/Obstacle';
import { isSliding } from '../entities/Player';
import type { PowerUp } from '../entities/PowerUp';
import { drawPowerIcon } from './icons';
import { col, makeNeon, makePaint, type NeonStroke } from './paints';
import { makeViewport, project, scaleAt as scaleOf, type Projected, type Viewport } from './projection';

const GRID_SPACING = 4;
const TRAIL_LENGTH = 16;
const NEAR_Z = -3;
const MAX_PARTICLES = 128;
const MAX_POPS = 10;
const BUILDING_SPACING = 11;
const LIGHT_SPACING = 14;
const LASER = '#FF3B5C';
const TUNNEL_ARCH_SPACING = 7;
const TUNNEL_HALF_W = 2.05;
const TUNNEL_H = 5.6;
/** Open plaza (no buildings or lamps) in front of and inside a tunnel. */
const TUNNEL_CLEAR_BEFORE = 40;

/** Cheap deterministic hash → [0, 1) for procedural scenery. */
/**
 * Renders a picture once into a CPU bitmap at device resolution. Returns null
 * if offscreen surfaces aren't available, in which case the picture is replayed.
 */
function rasterize(pic: SkPicture, rect: SkRect): SkImage | null {
  try {
    const scale = Math.min(3, PixelRatio.get());
    const w = Math.ceil(rect.width * scale);
    const h = Math.ceil(rect.height * scale);
    const surface = Skia.Surface.MakeOffscreen(w, h) ?? Skia.Surface.Make(w, h);
    if (!surface) return null;
    const c = surface.getCanvas();
    c.scale(scale, scale);
    c.translate(-rect.x, -rect.y);
    c.drawPicture(pic);
    surface.flush();
    const img = surface.makeImageSnapshot();
    return img.makeNonTextureImage() ?? img;
  } catch {
    return null;
  }
}

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

type Pop = { x: number; y: number; life: number; max: number; text: string; color: string; big: boolean };

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  /** shards are drawn as short streaks */
  shard: boolean;
};

export type RunnerLook = {
  /** Visor + suit trim + trail colour. */
  primary: string;
  /** Backpack thruster accent. */
  accent: string;
};

export const DEFAULT_LOOK: RunnerLook = { primary: colors.cyan, accent: colors.pink };

/**
 * Draws a GameState into an SkPicture using Skia's imperative API. Everything
 * here is placeholder art built from shapes and gradients; no sprites needed.
 * All paints are allocated once in the constructor.
 */
export class GameRenderer {
  readonly vp: Viewport;
  private recorder = Skia.PictureRecorder();
  private bounds;
  /** Sky, sun and skyline, drawn once and kept as a bitmap (replaying its blur every frame is slow). */
  private background: SkImage | null = null;
  private backgroundPic: SkPicture;
  private bgRect;
  private pb = Skia.PathBuilder.Make();
  private a: Projected = { x: 0, y: 0, s: 0 };
  private b: Projected = { x: 0, y: 0, s: 0 };
  private c: Projected = { x: 0, y: 0, s: 0 };
  private d: Projected = { x: 0, y: 0, s: 0 };
  private bgSrc: SkRect | null = null;
  private bgPaint = makePaint('#000');
  private sorted: Obstacle[] = [];
  private sortedCoins: Coin[] = [];
  private sortedPowerUps: PowerUp[] = [];
  private particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    size: 2,
    color: '#fff',
    shard: false,
  }));
  private lastNow = 0;
  private font: SkFont | null = null;
  private pops: Pop[] = Array.from({ length: MAX_POPS }, () => ({
    x: 0,
    y: 0,
    life: 0,
    max: 1,
    text: '',
    color: '#fff',
    big: false,
  }));
  private nearMissFlash = 0;
  private vignette: SkPaint;
  private speedLine = makePaint('#FFFFFF', { stroke: 1.5 });
  private building = makePaint('#000');
  private buildingSide = makePaint('#000');
  private windowCyan = makePaint(colors.cyan, { alpha: 0.75 });
  private windowPink = makePaint(colors.pink, { alpha: 0.7 });
  private windowGold = makePaint(colors.gold, { alpha: 0.6 });
  private pole = makePaint('#2A2450', { stroke: 2 });
    private textPaint = makePaint('#FFFFFF');
  private textGlow = makePaint('#FFFFFF', { stroke: 4 });
  private iconStroke = makePaint('#FFFFFF', { stroke: 2 });
  private coinFill = makePaint(colors.gold);
  private coinInner = makePaint('#B8860B', { stroke: 1.5 });
  private trailX = new Float32Array(TRAIL_LENGTH);
  private trailY = new Float32Array(TRAIL_LENGTH);
  private trailHead = 0;
  private trailCount = 0;
  private look: RunnerLook;

  // paints
  private floor: SkPaint;
  private trackFill: SkPaint;
  private fog: SkPaint;
  private gridFar: SkPaint;
  private gridTrack: SkPaint;
  private laneNeon: NeonStroke;
  private edgeNeon: NeonStroke;
  private pinkNeon: NeonStroke;
  private cyanNeon: NeonStroke;
  private violetNeon: NeonStroke;
  private redNeon: NeonStroke;
  /** Suit outline in the selected runner's colour. */
  private lookNeon: NeonStroke;
  private fill = makePaint('#000');
  private stroke = makePaint('#000', { stroke: 2 });
  private glow = makePaint('#000', { stroke: 6 });
  private glowFill = makePaint('#000');
  /** Radial-gradient "soft dot" paints per colour: a cheap stand-in for blurred circles. */
  private softPaints = new Map<string, SkPaint>();
  private glitch = makePaint(colors.pink, { alpha: 0.18 });

  constructor(width: number, height: number, look: RunnerLook = DEFAULT_LOOK) {
    this.vp = makeViewport(width, height);
    this.look = look;
    this.bounds = Skia.XYWHRect(0, 0, width, height);
    const vp = this.vp;

    this.floor = makePaint(colors.bgDeep);
    this.trackFill = makePaint('#000');
    this.trackFill.setShader(
      Skia.Shader.MakeLinearGradient(
        Skia.Point(0, vp.horizonY),
        Skia.Point(0, height),
        [col('#2A0F55'), col('#120A2C'), col('#0D0D24')],
        [0, 0.35, 1],
        TileMode.Clamp,
      ),
    );
    this.fog = makePaint('#000');
    this.fog.setShader(
      Skia.Shader.MakeLinearGradient(
        Skia.Point(0, vp.horizonY - 2),
        Skia.Point(0, vp.horizonY + (vp.groundY - vp.horizonY) * 0.22),
        [col('#3A1466'), col('rgba(26, 11, 61, 0)')],
        null,
        TileMode.Clamp,
      ),
    );
    this.gridFar = makePaint(colors.violet, { stroke: 1, alpha: 0.35 });
    this.gridTrack = makePaint(colors.cyan, { stroke: 1.5, alpha: 0.3 });
    this.laneNeon = makeNeon(colors.cyan, 2, 0.6);
    this.edgeNeon = makeNeon(colors.pink, 3, 0.8);
    this.pinkNeon = makeNeon(colors.pink, 2.5);
    this.cyanNeon = makeNeon(colors.cyan, 2);
    this.violetNeon = makeNeon(colors.violet, 2);
    this.redNeon = makeNeon(LASER, 2, 0.9);
    this.lookNeon = makeNeon(look.primary, 2);

    this.backgroundPic = this.buildBackground();
    this.bgRect = Skia.XYWHRect(-width * 0.25, 0, width * 1.5, height);
    this.background = rasterize(this.backgroundPic, this.bgRect);
    if (this.background) this.bgSrc = Skia.XYWHRect(0, 0, this.background.width(), this.background.height());

    this.vignette = makePaint('#000');
    this.vignette.setShader(
      Skia.Shader.MakeRadialGradient(
        Skia.Point(width / 2, height / 2),
        Math.max(width, height) * 0.7,
        [col('rgba(0,240,255,0)'), col('rgba(0,240,255,0)'), col('rgba(0,240,255,0.45)')],
        [0, 0.55, 1],
        TileMode.Clamp,
      ),
    );
    this.building.setColor(col('#160B30'));
    this.buildingSide.setColor(col('#0F0824'));
  }

  private softPaint(color: string): SkPaint {
    let p = this.softPaints.get(color);
    if (!p) {
      const c = col(color);
      p = makePaint('#000');
      p.setShader(
        Skia.Shader.MakeRadialGradient(
          Skia.Point(0, 0),
          1,
          [c, Float32Array.of(c[0], c[1], c[2], 0.45), Float32Array.of(c[0], c[1], c[2], 0)],
          [0, 0.45, 1],
          TileMode.Clamp,
        ),
      );
      this.softPaints.set(color, p);
    }
    return p;
  }

  /** Soft glowing ellipse centred on (x, y) with radii rx, ry. No blur filter needed. */
  private softDot(c: SkCanvas, x: number, y: number, rx: number, ry: number, color: string, alpha: number) {
    if (rx <= 0.2 || ry <= 0.2 || alpha <= 0.01) return;
    const p = this.softPaint(color);
    p.setAlphaf(Math.min(1, alpha));
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    c.drawCircle(0, 0, 1, p);
    c.restore();
  }

  /** Font for floating "+1" and "NEAR MISS" pops (loaded asynchronously). */
  setFont(font: SkFont | null) {
    this.font = font;
  }

  private pop(x: number, y: number, text: string, color: string, big = false) {
    let slot = this.pops[0];
    for (const p of this.pops) {
      if (p.life <= 0) {
        slot = p;
        break;
      }
      if (p.life < slot.life) slot = p;
    }
    slot.x = x;
    slot.y = y;
    slot.text = text;
    slot.color = color;
    slot.big = big;
    // banners (long text) linger so they can be read
    slot.life = slot.max = big ? (text.length > 10 ? 1.7 : 0.9) : 0.7;
  }

  private drawPops(c: SkCanvas, dt: number) {
    const font = this.font;
    if (!font) return;
    for (const p of this.pops) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const t = 1 - Math.max(0, p.life) / p.max;
      const alpha = Math.min(1, (1 - t) * 2.5);
      const rise = (p.big ? 30 : 70) * (1 - (1 - t) ** 2);
      const w = font.measureText(p.text).width;
      let scale = p.big ? 1.6 + 0.4 * Math.min(1, t * 6) : 0.8 + 0.4 * Math.min(1, t * 8);
      scale = Math.min(scale, (this.vp.width * 0.9) / Math.max(1, w));
      c.save();
      c.translate(p.x, p.y - rise);
      c.scale(scale, scale);
      this.textGlow.setColor(col(p.color));
      this.textGlow.setAlphaf(alpha * 0.35);
      c.drawText(p.text, -w / 2, 0, this.textGlow, font);
      this.textPaint.setColor(col(p.big ? '#FFFFFF' : p.color));
      this.textPaint.setAlphaf(alpha);
      c.drawText(p.text, -w / 2, 0, this.textPaint, font);
      c.restore();
    }
  }

  setLook(look: RunnerLook) {
    this.look = look;
    this.lookNeon = makeNeon(look.primary, 2);
  }

  /** Sky, synthwave sun and city skyline: static, so recorded once. */
  private buildBackground(): SkPicture {
    const vp = this.vp;
    const { width: w, horizonY: hy } = vp;
    const rec = Skia.PictureRecorder();
    // draw wider than the screen so lateral camera parallax never shows an edge
    const c = rec.beginRecording(Skia.XYWHRect(-w * 0.25, 0, w * 1.5, vp.height));

    const sky = makePaint('#000');
    sky.setShader(
      Skia.Shader.MakeLinearGradient(
        Skia.Point(0, 0),
        Skia.Point(0, hy),
        [col(colors.bgDeep), col(colors.bgTop), col('#3D1166')],
        [0, 0.6, 1],
        TileMode.Clamp,
      ),
    );
    c.drawRect(Skia.XYWHRect(-w * 0.25, 0, w * 1.5, hy + 1), sky);

    // stars
    const star = makePaint('#FFFFFF', { alpha: 0.7 });
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60; i++) {
      star.setAlphaf(0.2 + rnd() * 0.6);
      c.drawCircle(-w * 0.25 + rnd() * w * 1.5, rnd() * hy * 0.7, 0.6 + rnd() * 1.2, star);
    }

    // synthwave sun with horizontal cut bands
    const sunR = w * 0.27;
    const sunCy = hy - sunR * 0.18;
    const halo = makePaint(colors.pink, { alpha: 0.45, blur: 40 });
    c.drawCircle(w / 2, sunCy, sunR * 1.05, halo);
    const sun = makePaint('#000');
    sun.setShader(
      Skia.Shader.MakeLinearGradient(
        Skia.Point(0, sunCy - sunR),
        Skia.Point(0, sunCy + sunR * 0.4),
        [col(colors.gold), col('#FF7A3D'), col(colors.pink)],
        [0, 0.45, 1],
        TileMode.Clamp,
      ),
    );
    c.save();
    c.clipRect(Skia.XYWHRect(0, 0, w, hy), ClipOp.Intersect, true);
    c.drawCircle(w / 2, sunCy, sunR, sun);
    const band = makePaint('#2E0F58');
    for (let i = 0; i < 6; i++) {
      const y = sunCy - sunR * 0.05 + i * sunR * 0.13;
      c.drawRect(Skia.XYWHRect(0, y, w, 2 + i * 1.6), band);
    }
    c.restore();

    // far skyline silhouette with sparse lit windows
    const city = makePaint('#140A2E');
    const cityEdge = makePaint(colors.violet, { stroke: 1, alpha: 0.6 });
    const win = makePaint(colors.cyan, { alpha: 0.5 });
    const winPink = makePaint(colors.pink, { alpha: 0.45 });
    let x = -w * 0.25;
    while (x < w * 1.25) {
      const bw = w * (0.04 + rnd() * 0.07);
      const bh = hy * (0.035 + rnd() * rnd() * 0.2);
      const r = Skia.XYWHRect(x, hy - bh, bw, bh + 1);
      c.drawRect(r, city);
      c.drawLine(x, hy - bh, x + bw, hy - bh, cityEdge);
      for (let wy = hy - bh + 4; wy < hy - 3; wy += 6) {
        for (let wx = x + 3; wx < x + bw - 3; wx += 5) {
          if (rnd() < 0.12) c.drawRect(Skia.XYWHRect(wx, wy, 1.6, 2.2), rnd() < 0.7 ? win : winPink);
        }
      }
      x += bw + rnd() * w * 0.012;
    }
    // horizon glow line
    const hglow = makeNeon(colors.pink, 1.5, 0.9, true);
    c.drawLine(-w * 0.25, hy, w * 1.25, hy, hglow.glow);
    c.drawLine(-w * 0.25, hy, w * 1.25, hy, hglow.core);

    return rec.finishRecordingAsPicture();
  }

  /** Screen position of the runner's hips, for effects. */
  private playerAnchor(state: GameState) {
    const p = state.player;
    project(this.vp, 0, p.x, p.y + 0.9, state.player.x * 0.35, this.a);
    return this.a;
  }

  private emit(x: number, y: number, count: number, color: string, speed: number, shard = false) {
    let n = 0;
    for (const pt of this.particles) {
      if (pt.life > 0) continue;
      const ang = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(ang) * v;
      pt.vy = Math.sin(ang) * v - speed * 0.3;
      pt.maxLife = pt.life = 0.35 + Math.random() * 0.35;
      pt.size = shard ? 6 + Math.random() * 8 : 1.5 + Math.random() * 2.5;
      pt.color = color;
      pt.shard = shard;
      if (++n >= count) return;
    }
  }

  /** Low puff of dust kicked sideways on landing. */
  private emitDust(x: number, y: number, W: number) {
    let n = 0;
    for (const pt of this.particles) {
      if (pt.life > 0) continue;
      const side = n % 2 ? 1 : -1;
      pt.x = x + side * W * 0.1;
      pt.y = y;
      pt.vx = side * W * (0.8 + Math.random() * 1.4);
      pt.vy = -W * (0.3 + Math.random() * 0.6);
      pt.maxLife = pt.life = 0.3 + Math.random() * 0.25;
      pt.size = 2.5 + Math.random() * 3;
      pt.color = n % 3 ? '#8C7BD6' : colors.cyan;
      pt.shard = false;
      if (++n >= 12) return;
    }
  }

  /** Reacts to this frame's engine events with particles. Call before clearEvents. */
  handleEvents(state: GameState) {
    const ev = state.events;
    if (!ev.coins && !ev.powerUp && !ev.saved && !ev.landed && !ev.nearMiss && !ev.sectionAhead && !ev.bossCleared)
      return;
    const at = this.playerAnchor(state);
    const W = this.vp.laneWidth;
    if (ev.coins) {
      this.emit(at.x, at.y - W * 0.2, 7, colors.gold, W * 2.2);
      this.pop(at.x + W * 0.25, at.y - W * 0.55, `+${ev.coins}`, colors.gold);
    }
    if (ev.landed) {
      project(this.vp, 0, state.player.x, 0, state.player.x * 0.35, this.b);
      this.emitDust(this.b.x, this.b.y, W);
    }
    if (ev.nearMiss) {
      this.nearMissFlash = 1;
      this.pop(this.vp.width / 2, this.vp.height * 0.3, 'NEAR MISS!', colors.cyan, true);
      this.emit(at.x, at.y, 14, colors.cyan, W * 3);
    }
    if (ev.powerUp) this.emit(at.x, at.y, 26, powerUpColors[ev.powerUp], W * 3.5);
    if (ev.sectionAhead === 'boss') this.pop(this.vp.width / 2, this.vp.height * 0.22, 'BOSS INCOMING!', LASER, true);
    if (ev.sectionAhead === 'tunnel') this.pop(this.vp.width / 2, this.vp.height * 0.22, 'TUNNEL AHEAD', colors.violet, true);
    if (ev.bossCleared) {
      this.pop(this.vp.width / 2, this.vp.height * 0.26, `BOSS DOWN +${ev.bossCleared}`, colors.gold, true);
      this.emit(this.vp.width / 2, this.vp.height * 0.2, 40, colors.gold, W * 5);
    }
    if (ev.saved) {
      const color = ev.saved === 'shield' ? powerUpColors.shield : powerUpColors.hoverboard;
      this.emit(at.x, at.y, 22, color, W * 4.5, true);
      this.emit(at.x, at.y, 20, '#FFFFFF', W * 3);
    }
  }

  private drawParticles(c: SkCanvas, dt: number) {
    for (const pt of this.particles) {
      if (pt.life <= 0) continue;
      pt.life -= dt;
      pt.vy += 900 * dt * (pt.shard ? 1 : 0.4);
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const k = Math.max(0, pt.life / pt.maxLife);
      if (pt.shard) {
        this.stroke.setColor(col(pt.color));
        this.stroke.setAlphaf(k);
        this.stroke.setStrokeWidth(2.5);
        c.drawLine(pt.x, pt.y, pt.x - pt.vx * 0.03, pt.y - pt.vy * 0.03, this.stroke);
      } else {
        const pr = pt.size * (0.5 + k) * 2.2;
        this.softDot(c, pt.x, pt.y, pr, pr, pt.color, k);
      }
    }
  }

  /** Records one frame. */
  draw(state: GameState, now: number): SkPicture {
    const c = this.recorder.beginRecording(this.bounds);
    const crashing = state.phase !== 'running';

    let shakeX = 0;
    let shakeY = 0;
    if (crashing) {
      const k = Math.max(0, 1 - state.crashTime / (CRASH_DURATION * 0.7));
      const amp = 16 * k * k;
      shakeX = (Math.random() * 2 - 1) * amp;
      shakeY = (Math.random() * 2 - 1) * amp;
    }

    const dt = this.lastNow ? Math.min(0.05, Math.max(0, now - this.lastNow)) : 1 / 60;
    this.lastNow = now;

    c.save();
    c.translate(shakeX, shakeY);
    this.drawWorld(c, state, now);
    this.drawParticles(c, dt);
    this.drawPops(c, dt);
    c.restore();

    if (state.speed > 24 && state.phase === 'running' && !state.demo) this.drawSpeedLines(c, state);
    if (state.slowMo > 0 || this.nearMissFlash > 0) {
      this.nearMissFlash = Math.max(0, this.nearMissFlash - dt * 2.5);
      const k = Math.max(state.slowMo / 0.3, this.nearMissFlash);
      this.vignette.setAlphaf(Math.min(1, k));
      c.drawRect(this.bounds, this.vignette);
    }

    if (crashing && state.crashTime < CRASH_DURATION * 0.6) this.drawGlitch(c, state);
    if (state.hint) this.drawHint(c, state, now);
    return this.recorder.finishRecordingAsPicture();
  }

  /** First-run lesson: a caption plus animated chevrons showing which way to swipe. */
  private drawHint(c: SkCanvas, state: GameState, now: number) {
    const font = this.font;
    const hint = state.hint;
    if (!font || !hint) return;
    const vp = this.vp;
    const text =
      hint === 'left'
        ? 'SWIPE LEFT'
        : hint === 'right'
          ? 'SWIPE RIGHT'
          : hint === 'jump'
            ? 'SWIPE UP TO JUMP'
            : hint === 'slide'
              ? 'SWIPE DOWN TO SLIDE'
              : 'GRAB THE COINS!';
    const color = hint === 'coins' ? colors.gold : colors.cyan;
    const w = font.measureText(text).width;
    const scale = Math.min(1.25, (vp.width * 0.82) / Math.max(1, w));
    const cy = vp.height * 0.24;
    // caption pill
    const pw = w * scale + 36;
    const ph = 46;
    this.fill.setColor(col('#0B0B1F'));
    this.fill.setAlphaf(0.72);
    const pill = Skia.RRectXY(Skia.XYWHRect(vp.width / 2 - pw / 2, cy - ph / 2, pw, ph), ph / 2, ph / 2);
    c.drawRRect(pill, this.fill);
    this.cyanNeon.core.setStrokeWidth(1.5);
    this.cyanNeon.core.setAlphaf(0.8);
    this.cyanNeon.core.setColor(col(color));
    c.drawRRect(pill, this.cyanNeon.core);
    this.cyanNeon.core.setColor(col(colors.cyan));
    c.save();
    c.translate(vp.width / 2, cy + 8 * scale);
    c.scale(scale, scale);
    this.textPaint.setColor(col(color));
    this.textPaint.setAlphaf(1);
    c.drawText(text, -w / 2, 0, this.textPaint, font);
    c.restore();
    if (hint === 'coins') return;

    // three chevrons sweeping in the swipe direction, over the runner
    const dirX = hint === 'left' ? -1 : hint === 'right' ? 1 : 0;
    const dirY = hint === 'jump' ? -1 : hint === 'slide' ? 1 : 0;
    // beside the runner for lane changes, above their head for jump/slide
    const ox = vp.centerX + (state.player.x - state.player.x * 0.35) * vp.laneWidth + dirX * vp.laneWidth * 0.75;
    const oy = vp.groundY - vp.unitHeight * (dirY ? 2.6 : 1.1);
    const size = vp.laneWidth * 0.16;
    const t = (now * 1.6) % 1;
    this.stroke.setColor(col(colors.cyan));
    this.stroke.setStrokeWidth(Math.max(3, size * 0.32));
    for (let i = 0; i < 3; i++) {
      const k = (t + i / 3) % 1;
      const d = (k - 0.5) * vp.laneWidth * 0.9;
      const x = ox + dirX * d;
      const y = oy + dirY * d;
      this.stroke.setAlphaf(Math.sin(k * Math.PI) * 0.95);
      // chevron pointing along (dirX, dirY)
      const px = -dirY;
      const py = dirX;
      c.drawLine(x - dirX * size + px * size, y - dirY * size + py * size, x, y, this.stroke);
      c.drawLine(x - dirX * size - px * size, y - dirY * size - py * size, x, y, this.stroke);
    }
  }

  /** Streaks radiating from the vanishing point; denser the faster you go. */
  private drawSpeedLines(c: SkCanvas, state: GameState) {
    const vp = this.vp;
    const k = Math.min(1, (state.speed - 24) / 14);
    const count = Math.floor(6 + 14 * k);
    const cx = vp.centerX;
    const cy = vp.horizonY;
    const maxR = Math.hypot(vp.width, vp.height);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      // keep them out of the centre where the action is
      const r0 = maxR * (0.32 + Math.random() * 0.25);
      const len = maxR * (0.08 + Math.random() * 0.15) * (0.6 + k);
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      this.speedLine.setAlphaf((0.12 + Math.random() * 0.2) * k);
      this.speedLine.setStrokeWidth(1 + Math.random() * 1.5);
      c.drawLine(cx + dx * r0, cy + dy * r0, cx + dx * (r0 + len), cy + dy * (r0 + len), this.speedLine);
    }
  }

  /** Mid parallax layer: buildings lining both sides of the street, with blinking windows. */
  private drawBuildings(c: SkCanvas, state: GameState, cam: number, now: number) {
    const { vp, a, b, pb } = this;
    const first = Math.floor((state.distance + NEAR_Z) / BUILDING_SPACING);
    const last = Math.floor((state.distance + VIEW_DISTANCE * 0.85) / BUILDING_SPACING);
    for (let k = last; k >= first; k--) {
      for (const side of [-1, 1]) {
        const id = k * 2 + (side > 0 ? 1 : 0);
        if (hash(id * 3.1) < 0.12) continue; // occasional gap
        const zf = k * BUILDING_SPACING - state.distance;
        if (zf < NEAR_Z + 0.5) continue;
        if (this.inTunnelZone(state, k * BUILDING_SPACING, BUILDING_SPACING)) continue;
        const depth = BUILDING_SPACING * 0.75;
        const inner = side * (2.7 + hash(id) * 0.8);
        const outer = inner + side * (1.4 + hash(id + 9) * 1.4);
        const h = 3 + hash(id + 4) * 7;
        const fade = Math.min(1, (VIEW_DISTANCE * 0.85 - zf) / 25);

        // inner side wall (faces the street)
        const fi = project(vp, zf, inner, 0, cam, a);
        const fiY0 = fi.y;
        const fiX = fi.x;
        const fiTop = project(vp, zf, inner, h, cam, a).y;
        const bi = project(vp, zf + depth, inner, 0, cam, b);
        const biX = bi.x;
        const biY0 = bi.y;
        const biTop = project(vp, zf + depth, inner, h, cam, b).y;
        pb.reset();
        pb.moveTo(fiX, fiY0);
        pb.lineTo(fiX, fiTop);
        pb.lineTo(biX, biTop);
        pb.lineTo(biX, biY0);
        pb.close();
        this.buildingSide.setAlphaf(fade);
        c.drawPath(pb.detach(), this.buildingSide);

        // front face
        const fo = project(vp, zf, outer, 0, cam, a).x;
        const left = Math.min(fiX, fo);
        const right = Math.max(fiX, fo);
        this.building.setAlphaf(fade);
        c.drawRect(Skia.XYWHRect(left, fiTop, right - left, fiY0 - fiTop), this.building);
        // neon roof edge
        this.stroke.setColor(col(hash(id + 2) < 0.5 ? colors.pink : colors.violet));
        this.stroke.setAlphaf(0.7 * fade);
        this.stroke.setStrokeWidth(Math.max(1, 2 * fi.s));
        c.drawLine(left, fiTop, right, fiTop, this.stroke);

        // windows (only when big enough to read)
        const s = project(vp, zf, inner, 0, cam, a).s;
        if (s < 0.12) continue;
        const cols = 3;
        const rows = Math.min(9, Math.floor(h * 1.2));
        const ww = (right - left) / (cols * 2 + 1);
        const wh = (fiY0 - fiTop) / (rows * 2 + 1);
        for (let r = 0; r < rows; r++) {
          for (let col = 0; col < cols; col++) {
            const wid = id * 97 + r * 7 + col;
            const blink = Math.floor(now * 0.7 + hash(wid) * 10);
            const lit = hash(wid * 1.7 + blink * 0.37);
            if (lit < 0.55) continue;
            const paint = lit > 0.93 ? this.windowPink : lit > 0.86 ? this.windowGold : this.windowCyan;
            paint.setAlphaf((lit > 0.86 ? 0.75 : 0.45) * fade);
            c.drawRect(
              Skia.XYWHRect(left + ww * (col * 2 + 1), fiTop + wh * (r * 2 + 1), ww, wh),
              paint,
            );
          }
        }
      }
    }
  }

  /** Near parallax layer: street lights along both track edges. */
  private drawStreetLights(c: SkCanvas, state: GameState, cam: number, now: number) {
    const { vp, a, b } = this;
    const first = Math.floor((state.distance + NEAR_Z) / LIGHT_SPACING);
    const last = Math.floor((state.distance + VIEW_DISTANCE * 0.7) / LIGHT_SPACING);
    const beat = 0.75 + 0.25 * Math.pow(Math.max(0, Math.cos(now * Math.PI * 4)), 4);
    for (let k = last; k >= first; k--) {
      const rel = k * LIGHT_SPACING - state.distance + LIGHT_SPACING / 2;
      if (rel < NEAR_Z + 0.5) continue;
      if (this.inTunnelZone(state, rel + state.distance, 0)) continue;
      const fade = Math.min(1, (VIEW_DISTANCE * 0.7 - rel) / 20);
      for (const side of [-1, 1]) {
        const color = (k + (side > 0 ? 1 : 0)) % 2 ? colors.pink : colors.cyan;
        const base = project(vp, rel, side * 1.85, 0, cam, a);
        const bx = base.x;
        const by = base.y;
        const top = project(vp, rel, side * 1.85, 3.4, cam, a);
        const lamp = project(vp, rel, side * 1.45, 3.3, cam, b);
        this.pole.setAlphaf(fade);
        this.pole.setStrokeWidth(Math.max(1, 3.5 * top.s));
        c.drawLine(bx, by, top.x, top.y, this.pole);
        c.drawLine(top.x, top.y, lamp.x, lamp.y, this.pole);
        // glowing lamp and its pool of light on the track
        const lr = Math.max(2.5, 16 * lamp.s);
        this.softDot(c, lamp.x, lamp.y, lr, lr, color, 0.95 * fade * beat);
        this.fill.setColor(col('#FFFFFF'));
        this.fill.setAlphaf(0.8 * fade);
        c.drawCircle(lamp.x, lamp.y, Math.max(0.8, 3 * lamp.s), this.fill);
        const pool = project(vp, rel, side * 1.2, 0, cam, a);
        const pw = vp.laneWidth * 0.9 * pool.s;
        this.softDot(c, pool.x, pool.y, pw * 1.2, pw * 0.2, color, 0.3 * fade * beat);
      }
    }
  }

  private drawWorld(c: SkCanvas, state: GameState, now: number) {
    const vp = this.vp;
    const cam = state.player.x * 0.35;

    c.drawRect(this.bounds, this.floor);
    c.save();
    c.translate(-cam * vp.width * 0.04, 0);
    if (this.background) c.drawImageRect(this.background, this.bgSrc!, this.bgRect, this.bgPaint);
    else c.drawPicture(this.backgroundPic);
    c.restore();

    this.drawFloor(c, state, cam, now);
    this.drawBuildings(c, state, cam, now);
    this.drawStreetLights(c, state, cam, now);
    this.drawTunnels(c, state, cam, now);
    this.bossVisible = this.prepareBoss(state, cam);
    this.drawObstacles(c, state, cam, now);
    this.drawPlayer(c, state, cam, now);
  }

  private drawFloor(c: SkCanvas, state: GameState, cam: number, now: number) {
    const vp = this.vp;
    const { a, b, pb } = this;
    const far = VIEW_DISTANCE;

    // wide synthwave grid outside the track
    const phase = state.distance % GRID_SPACING;
    for (let lane = -9.5; lane <= 9.5; lane += 1) {
      if (Math.abs(lane) < 1.6) continue;
      project(vp, far, lane, 0, cam, a);
      project(vp, NEAR_Z, lane, 0, cam, b);
      c.drawLine(a.x, a.y, b.x, b.y, this.gridFar);
    }
    for (let z = GRID_SPACING - phase + NEAR_Z; z < far; z += GRID_SPACING) {
      project(vp, z, -10, 0, cam, a);
      project(vp, z, 10, 0, cam, b);
      this.gridFar.setAlphaf(0.35 * Math.min(1, a.s * 3));
      c.drawLine(a.x, a.y, b.x, b.y, this.gridFar);
    }

    // track surface
    pb.reset();
    project(vp, far, -1.5, 0, cam, a);
    pb.moveTo(a.x, a.y);
    project(vp, far, 1.5, 0, cam, a);
    pb.lineTo(a.x, a.y);
    project(vp, NEAR_Z, 1.5, 0, cam, a);
    pb.lineTo(a.x, a.y);
    project(vp, NEAR_Z, -1.5, 0, cam, a);
    pb.lineTo(a.x, a.y);
    pb.close();
    c.drawPath(pb.detach(), this.trackFill);

    // moving cross lines on the track
    for (let z = GRID_SPACING - phase + NEAR_Z; z < far; z += GRID_SPACING) {
      project(vp, z, -1.5, 0, cam, a);
      project(vp, z, 1.5, 0, cam, b);
      this.gridTrack.setAlphaf(0.32 * Math.min(1, a.s * 2.5));
      c.drawLine(a.x, a.y, b.x, b.y, this.gridTrack);
    }

    // lane dividers pulse gently to a 120bpm beat
    const beat = 0.5 + 0.5 * Math.pow(Math.max(0, Math.cos(now * Math.PI * 2 * 2)), 6);
    this.laneNeon.glow.setAlphaf(0.35 + 0.35 * beat);
    for (const lane of [-0.5, 0.5]) {
      project(vp, far, lane, 0, cam, a);
      project(vp, NEAR_Z, lane, 0, cam, b);
      c.drawLine(a.x, a.y, b.x, b.y, this.laneNeon.glow);
      c.drawLine(a.x, a.y, b.x, b.y, this.laneNeon.core);
    }
    this.edgeNeon.glow.setAlphaf(0.55 + 0.35 * beat);
    for (const lane of [-1.5, 1.5]) {
      project(vp, far, lane, 0, cam, a);
      project(vp, NEAR_Z, lane, 0, cam, b);
      c.drawLine(a.x, a.y, b.x, b.y, this.edgeNeon.glow);
      c.drawLine(a.x, a.y, b.x, b.y, this.edgeNeon.core);
    }

    // haze where the track meets the horizon
    c.drawRect(
      Skia.XYWHRect(0, vp.horizonY, vp.width, (vp.groundY - vp.horizonY) * 0.22),
      this.fog,
    );
  }

  /** Sorts far-to-near in place (insertion sort: lists are nearly sorted already). */
  private static sortByZ<T extends { z: number }>(list: T[]) {
    for (let i = 1; i < list.length; i++) {
      const o = list[i];
      let j = i - 1;
      while (j >= 0 && list[j].z < o.z) {
        list[j + 1] = list[j];
        j--;
      }
      list[j + 1] = o;
    }
  }

  private static collect<T extends { active: boolean; z: number }>(items: T[], out: T[]) {
    out.length = 0;
    for (let i = 0; i < items.length; i++) if (items[i].active) out.push(items[i]);
    GameRenderer.sortByZ(out);
  }

  /** Obstacles, coins and pickups merged far-to-near (painter's algorithm). */
  private drawObstacles(c: SkCanvas, state: GameState, cam: number, now: number) {
    const obs = this.sorted;
    const coins = this.sortedCoins;
    const pus = this.sortedPowerUps;
    GameRenderer.collect(state.obstacles.items, obs);
    GameRenderer.collect(state.coinPool.items, coins);
    GameRenderer.collect(state.powerUps.items, pus);

    let i = 0;
    let j = 0;
    let k = 0;
    const NONE = -Infinity;
    let bossPending = this.bossVisible;
    const bossZ = state.distance + this.bossRel;
    while (i < obs.length || j < coins.length || k < pus.length) {
      const zo = i < obs.length ? obs[i].z : NONE;
      const zc = j < coins.length ? coins[j].z : NONE;
      const zp = k < pus.length ? pus[k].z : NONE;
      if (bossPending && Math.max(zo, zc, zp) < bossZ) {
        bossPending = false;
        this.drawBoss(c, state, now);
      }
      if (zo >= zc && zo >= zp) this.drawObstacle(c, obs[i++], state, cam, now);
      else if (zc >= zp) this.drawCoin(c, coins[j++], state, cam, now);
      else this.drawPickup(c, pus[k++], state, cam, now);
    }
    if (bossPending) this.drawBoss(c, state, now);
  }

  private drawObstacle(c: SkCanvas, o: Obstacle, state: GameState, cam: number, now: number) {
    const rel = o.z - state.distance;
    if (rel > VIEW_DISTANCE || rel < NEAR_Z + 0.5) return;
    // fade in from the horizon
    const fade = Math.min(1, (VIEW_DISTANCE - rel) / 25);
    switch (o.kind) {
      case 'low':
        this.drawLowBarrier(c, o, rel, cam, fade);
        break;
      case 'high':
        this.drawHighGate(c, o, rel, cam, fade);
        break;
      case 'block':
        this.drawBlock(c, o, rel, cam, fade);
        break;
      case 'drone':
        this.drawDrone(c, o, rel, cam, fade, now);
        break;
      case 'laser':
        this.drawLaser(c, o, rel, cam, fade, now);
        break;
      case 'laserLow':
        this.drawLaserLow(c, o, rel, cam, fade, now);
        break;
    }
  }

  // ---------------------------------------------------------------- tunnels

  private inTunnelZone(state: GameState, z: number, depth: number) {
    for (const s of state.sections) {
      if (s.kind !== 'tunnel') continue;
      if (z + depth > s.startZ - TUNNEL_CLEAR_BEFORE && z < s.endZ + 10) return true;
    }
    return false;
  }

  /** Quad between two depths along a wall or the ceiling, in world coordinates. */
  private worldQuad(
    c: SkCanvas,
    z0: number,
    z1: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    cam: number,
    paint: SkPaint,
  ) {
    const { vp, pb, a } = this;
    pb.reset();
    project(vp, z0, x0, y0, cam, a);
    pb.moveTo(a.x, a.y);
    project(vp, z0, x1, y1, cam, a);
    pb.lineTo(a.x, a.y);
    project(vp, z1, x1, y1, cam, a);
    pb.lineTo(a.x, a.y);
    project(vp, z1, x0, y0, cam, a);
    pb.lineTo(a.x, a.y);
    pb.close();
    c.drawPath(pb.detach(), paint);
  }

  private drawTunnels(c: SkCanvas, state: GameState, cam: number, now: number) {
    for (const s of state.sections) if (s.kind === 'tunnel') this.drawTunnel(c, s, state, cam, now);
  }

  /** Neon-ribbed tunnel: dark walls and ceiling between glowing arches, with a portal facade. */
  private drawTunnel(c: SkCanvas, s: SectionSpan, state: GameState, cam: number, now: number) {
    const { vp, a, b } = this;
    const start = s.startZ - 4 - state.distance;
    const end = s.endZ + 8 - state.distance;
    if (start > VIEW_DISTANCE || end < NEAR_Z) return;
    const W = TUNNEL_HALF_W;
    const H = TUNNEL_H;
    const far = Math.min(end, VIEW_DISTANCE);
    const fadeAt = (z: number) => Math.min(1, (VIEW_DISTANCE - z) / 25);

    // inside: walls + ceiling segments, far to near
    const firstK = Math.ceil((Math.max(start, NEAR_Z) - start) / TUNNEL_ARCH_SPACING);
    const lastK = Math.floor((far - start) / TUNNEL_ARCH_SPACING);
    for (let k = lastK; k >= firstK - 1; k--) {
      const z1 = Math.min(far, start + (k + 1) * TUNNEL_ARCH_SPACING);
      const z0 = Math.max(NEAR_Z, start, start + k * TUNNEL_ARCH_SPACING);
      if (z1 <= z0) continue;
      const fade = fadeAt(z1);
      this.fill.setColor(col('#120828'));
      this.fill.setAlphaf(fade);
      this.worldQuad(c, z0, z1, -W, 0, -W, H, cam, this.fill);
      this.worldQuad(c, z0, z1, W, 0, W, H, cam, this.fill);
      this.fill.setColor(col('#0B0418'));
      this.worldQuad(c, z0, z1, -W, H, W, H, cam, this.fill);
      // ceiling light strip
      this.stroke.setColor(col(colors.cyan));
      this.stroke.setAlphaf(0.35 * fade);
      project(vp, z0, 0, H, cam, a);
      project(vp, z1, 0, H, cam, b);
      this.stroke.setStrokeWidth(Math.max(1, 3 * a.s));
      c.drawLine(a.x, a.y, b.x, b.y, this.stroke);
      // wall light strips at waist height
      this.stroke.setColor(col(colors.violet));
      this.stroke.setAlphaf(0.45 * fade);
      for (const side of [-1, 1]) {
        project(vp, z0, side * W, 1.2, cam, a);
        project(vp, z1, side * W, 1.2, cam, b);
        c.drawLine(a.x, a.y, b.x, b.y, this.stroke);
      }
      // arch rib at the far end of this segment
      if (z1 < far || far === end) this.tunnelArch(c, z1, cam, k, fade, now);
    }

    // portal facade around the entrance
    if (start > NEAR_Z + 0.5 && start < VIEW_DISTANCE) {
      const fade = fadeAt(start);
      this.fill.setColor(col('#170B33'));
      this.fill.setAlphaf(fade);
      const BIG = 9;
      const TOP = 9.5;
      this.facade(c, start, -BIG, 0, -W, TOP, cam);
      this.facade(c, start, W, 0, BIG, TOP, cam);
      this.facade(c, start, -W, H, W, TOP, cam);
      // neon portal outline
      const lw = Math.max(1.5, 5 * scaleOf(start));
      this.portalPath(start, cam);
      this.pinkNeon.glow.setStrokeWidth(lw * 3);
      this.pinkNeon.glow.setAlphaf(0.8 * fade);
      this.pinkNeon.core.setStrokeWidth(lw);
      this.pinkNeon.core.setAlphaf(fade);
      const portal = this.pb.detach();
      c.drawPath(portal, this.pinkNeon.glow);
      c.drawPath(portal, this.pinkNeon.core);
      // chevrons over the door
      this.stroke.setColor(col(colors.gold));
      this.stroke.setAlphaf(fade * (0.6 + 0.4 * Math.sin(now * 6)));
      this.stroke.setStrokeWidth(lw * 0.8);
      for (let i = -2; i <= 2; i++) {
        project(vp, start, i * 0.9 - 0.25, H + 1.6, cam, a);
        project(vp, start, i * 0.9 + 0.05, H + 1.1, cam, b);
        c.drawLine(a.x, a.y, b.x, b.y, this.stroke);
        project(vp, start, i * 0.9 + 0.35, H + 1.6, cam, a);
        c.drawLine(b.x, b.y, a.x, a.y, this.stroke);
      }
    }
  }

  private facade(c: SkCanvas, z: number, x0: number, y0: number, x1: number, y1: number, cam: number) {
    const { vp, a, b } = this;
    project(vp, z, x0, y1, cam, a);
    project(vp, z, x1, y0, cam, b);
    c.drawRect(Skia.XYWHRect(a.x, a.y, b.x - a.x, b.y - a.y), this.fill);
  }

  private portalPath(z: number, cam: number) {
    const { vp, a, pb } = this;
    pb.reset();
    project(vp, z, -TUNNEL_HALF_W, 0, cam, a);
    pb.moveTo(a.x, a.y);
    project(vp, z, -TUNNEL_HALF_W, TUNNEL_H, cam, a);
    pb.lineTo(a.x, a.y);
    project(vp, z, TUNNEL_HALF_W, TUNNEL_H, cam, a);
    pb.lineTo(a.x, a.y);
    project(vp, z, TUNNEL_HALF_W, 0, cam, a);
    pb.lineTo(a.x, a.y);
  }

  private tunnelArch(c: SkCanvas, z: number, cam: number, k: number, fade: number, now: number) {
    if (z < NEAR_Z + 0.3) return;
    const neon = k % 2 ? this.cyanNeon : this.violetNeon;
    const pulse = 0.65 + 0.35 * Math.max(0, Math.sin(now * 8 - k * 0.9));
    const lw = Math.max(1, 3.2 * scaleOf(z));
    this.portalPath(z, cam);
    const arch = this.pb.detach();
    neon.glow.setStrokeWidth(lw * 3);
    neon.glow.setAlphaf(0.7 * fade * pulse);
    neon.core.setStrokeWidth(lw);
    neon.core.setAlphaf(fade * pulse);
    c.drawPath(arch, neon.glow);
    c.drawPath(arch, neon.core);
  }

  // ---------------------------------------------------------------- boss + lasers

  private bossVisible = false;
  private bossRel = BOSS_AHEAD;
  private bossEye: Projected = { x: 0, y: 0, s: 0 };
  private bossBox: Projected = { x: 0, y: 0, s: 0 };

  /** Works out where the boss is this frame (and its eye, which the lasers fire from). */
  private prepareBoss(state: GameState, cam: number) {
    const boss = state.boss;
    if (boss.presence <= 0.01) return false;
    const p = boss.presence;
    this.bossRel = boss.leaving ? BOSS_AHEAD + (1 - p) * 10 : BOSS_AHEAD + (1 - p) * 70;
    const h = BOSS_HEIGHT + (boss.leaving ? (1 - p) * 9 : 0);
    project(this.vp, this.bossRel, boss.x, h, cam, this.bossEye);
    project(this.vp, this.bossRel, boss.x, h, cam, this.bossBox);
    return true;
  }

  private drawBoss(c: SkCanvas, state: GameState, now: number) {
    const boss = state.boss;
    const alpha = Math.min(1, boss.presence * 1.4);
    const { x: cx, y: cy, s } = this.bossBox;
    const W = this.vp.laneWidth * 2.4 * s;
    const H = W * 0.42;
    const bob = Math.sin(now * 2.2) * H * 0.12;
    const y = cy + bob;
    this.bossEye.y = y;

    // underside glow
    this.softDot(c, cx, y + H * 0.6, W * 1.1, H * 0.9, LASER, 0.35 * alpha);

    // rotor arms + spinning blades
    this.stroke.setColor(col('#3A2A6A'));
    this.stroke.setAlphaf(alpha);
    this.stroke.setStrokeWidth(Math.max(2, H * 0.12));
    c.drawLine(cx - W * 1.15, y - H * 0.35, cx + W * 1.15, y - H * 0.35, this.stroke);
    const spin = Math.abs(Math.sin(now * 30)) * W * 0.32;
    this.stroke.setColor(col(colors.cyan));
    this.stroke.setAlphaf(0.75 * alpha);
    this.stroke.setStrokeWidth(Math.max(1.5, H * 0.07));
    for (const side of [-1, 1]) {
      const rx = cx + side * W * 1.15;
      c.drawLine(rx - spin, y - H * 0.55, rx + spin, y - H * 0.55, this.stroke);
      this.softDot(c, rx, y - H * 0.35, H * 0.35, H * 0.35, colors.cyan, 0.6 * alpha);
    }

    // hull: a wide hexagon
    const { pb } = this;
    pb.reset();
    pb.moveTo(cx - W, y);
    pb.lineTo(cx - W * 0.6, y - H * 0.6);
    pb.lineTo(cx + W * 0.6, y - H * 0.6);
    pb.lineTo(cx + W, y);
    pb.lineTo(cx + W * 0.55, y + H * 0.65);
    pb.lineTo(cx - W * 0.55, y + H * 0.65);
    pb.close();
    const hull = pb.detach();
    this.fill.setColor(col('#1A0D33'));
    this.fill.setAlphaf(alpha);
    c.drawPath(hull, this.fill);
    const lw = Math.max(1.5, H * 0.08);
    this.redNeon.glow.setStrokeWidth(lw * 3);
    this.redNeon.glow.setAlphaf(0.8 * alpha);
    this.redNeon.core.setStrokeWidth(lw);
    this.redNeon.core.setAlphaf(alpha);
    c.drawPath(hull, this.redNeon.glow);
    c.drawPath(hull, this.redNeon.core);
    // armour seams
    this.stroke.setColor(col(colors.violet));
    this.stroke.setAlphaf(0.6 * alpha);
    this.stroke.setStrokeWidth(Math.max(1, lw * 0.5));
    c.drawLine(cx - W * 0.6, y - H * 0.6, cx - W * 0.35, y + H * 0.65, this.stroke);
    c.drawLine(cx + W * 0.6, y - H * 0.6, cx + W * 0.35, y + H * 0.65, this.stroke);

    // the eye charges up before each volley
    const charge = 0.55 + 0.45 * Math.max(0, Math.sin(now * 7));
    this.softDot(c, cx, y + H * 0.05, H * 1.1, H * 1.1, LASER, 0.9 * alpha * charge);
    this.fill.setColor(col('#FFFFFF'));
    this.fill.setAlphaf(alpha);
    c.drawCircle(cx, y + H * 0.05, H * 0.2 * (0.8 + 0.4 * charge), this.fill);
  }

  /** Boss beam filling a lane. Flickers as a warning until it arms. */
  private drawLaser(c: SkCanvas, o: Obstacle, rel: number, cam: number, alpha: number, now: number) {
    const { a, b, vp } = this;
    const armed = rel < LASER_ARM_DISTANCE;
    project(vp, rel, o.x, 0, cam, a);
    project(vp, rel, o.x, 2.6, cam, b);
    const w = vp.laneWidth * 0.36 * a.s;
    // scorch marker on the ground
    this.softDot(c, a.x, a.y, w * 1.6, w * 0.35, LASER, (armed ? 0.8 : 0.45) * alpha);
    if (!armed) {
      const blink = Math.sin(now * 22 + o.z) > 0 ? 1 : 0.25;
      this.stroke.setColor(col(LASER));
      this.stroke.setAlphaf(0.55 * alpha * blink);
      this.stroke.setStrokeWidth(Math.max(1, 2 * a.s));
      c.drawLine(a.x, a.y, b.x, b.y, this.stroke);
      return;
    }
    const flicker = 0.85 + 0.15 * Math.sin(now * 60 + o.z * 3);
    // beam column from the ground up to the boss
    const topX = this.bossVisible ? this.bossEye.x : b.x;
    const topY = this.bossVisible ? this.bossEye.y : b.y - (a.y - b.y) * 2;
    this.redNeon.glow.setStrokeWidth(w * 2.2);
    this.redNeon.glow.setAlphaf(0.55 * alpha * flicker);
    c.drawLine(a.x, a.y, b.x, b.y, this.redNeon.glow);
    this.stroke.setColor(col(LASER));
    this.stroke.setAlphaf(0.9 * alpha * flicker);
    this.stroke.setStrokeWidth(w * 0.9);
    c.drawLine(a.x, a.y, b.x, b.y, this.stroke);
    this.stroke.setColor(col('#FFFFFF'));
    this.stroke.setStrokeWidth(Math.max(1, w * 0.3));
    c.drawLine(a.x, a.y, b.x, b.y, this.stroke);
    // thinner tail up to the emitter
    this.stroke.setColor(col(LASER));
    this.stroke.setAlphaf(0.35 * alpha * flicker);
    this.stroke.setStrokeWidth(Math.max(1, w * 0.35));
    c.drawLine(b.x, b.y, topX, topY, this.stroke);
    this.softDot(c, a.x, a.y, w * 2.2, w * 0.6, '#FFFFFF', 0.5 * alpha);
  }

  /** Boss sweep beam across a lane at knee height, between two emitter posts. Jump it. */
  private drawLaserLow(c: SkCanvas, o: Obstacle, rel: number, cam: number, alpha: number, now: number) {
    const { a, b, vp } = this;
    const armed = rel < LASER_ARM_DISTANCE;
    project(vp, rel, o.x - 0.5, 0.55, cam, a);
    project(vp, rel, o.x + 0.5, 0.55, cam, b);
    const lw = Math.max(1, 4 * a.s);
    // emitter posts
    project(vp, rel, o.x - 0.5, 0, cam, this.c);
    project(vp, rel, o.x + 0.5, 0, cam, this.d);
    this.stroke.setColor(col('#3A2A6A'));
    this.stroke.setAlphaf(alpha);
    this.stroke.setStrokeWidth(lw * 1.2);
    c.drawLine(this.c.x, this.c.y, a.x, a.y - lw, this.stroke);
    c.drawLine(this.d.x, this.d.y, b.x, b.y - lw, this.stroke);
    if (!armed) {
      const blink = Math.sin(now * 22 + o.z) > 0 ? 1 : 0.25;
      this.stroke.setColor(col(LASER));
      this.stroke.setAlphaf(0.5 * alpha * blink);
      this.stroke.setStrokeWidth(Math.max(1, lw * 0.4));
      c.drawLine(a.x, a.y, b.x, b.y, this.stroke);
      return;
    }
    const flicker = 0.85 + 0.15 * Math.sin(now * 60 + o.z * 3);
    this.redNeon.glow.setStrokeWidth(lw * 3.5);
    this.redNeon.glow.setAlphaf(0.6 * alpha * flicker);
    c.drawLine(a.x, a.y, b.x, b.y, this.redNeon.glow);
    this.stroke.setColor(col(LASER));
    this.stroke.setAlphaf(alpha * flicker);
    this.stroke.setStrokeWidth(lw * 1.2);
    c.drawLine(a.x, a.y, b.x, b.y, this.stroke);
    this.stroke.setColor(col('#FFFFFF'));
    this.stroke.setStrokeWidth(Math.max(1, lw * 0.4));
    c.drawLine(a.x, a.y, b.x, b.y, this.stroke);
  }

  /** Spinning gold coin with a soft glow. */
  private drawCoin(c: SkCanvas, coin: Coin, state: GameState, cam: number, now: number) {
    const rel = coin.z - state.distance;
    if (rel > VIEW_DISTANCE * 0.8 || rel < NEAR_Z + 1) return;
    const { a, vp } = this;
    const alpha = Math.min(1, (VIEW_DISTANCE * 0.8 - rel) / 20);
    project(vp, rel, coin.x, coin.y, cam, a);
    const r = vp.laneWidth * 0.12 * a.s;
    if (r < 0.8) return;
    const spin = Math.cos(now * 5 + coin.z * 0.35);
    const w = r * Math.max(0.18, Math.abs(spin));
    this.softDot(c, a.x, a.y, r * 2.1, r * 2.1, colors.gold, 0.6 * alpha);
    const oval = Skia.XYWHRect(a.x - w, a.y - r, w * 2, r * 2);
    this.coinFill.setAlphaf(alpha);
    c.drawOval(oval, this.coinFill);
    this.coinInner.setAlphaf(alpha);
    this.coinInner.setStrokeWidth(Math.max(0.8, r * 0.18));
    c.drawOval(Skia.XYWHRect(a.x - w * 0.6, a.y - r * 0.6, w * 1.2, r * 1.2), this.coinInner);
    if (spin > 0.3) {
      this.fill.setColor(col('#FFFFFF'));
      this.fill.setAlphaf(0.7 * alpha);
      c.drawCircle(a.x - w * 0.35, a.y - r * 0.4, r * 0.18, this.fill);
    }
  }

  /** Floating power-up orb: coloured halo, rotating frame and white glyph. */
  private drawPickup(c: SkCanvas, pu: PowerUp, state: GameState, cam: number, now: number) {
    const rel = pu.z - state.distance;
    if (rel > VIEW_DISTANCE || rel < NEAR_Z + 1) return;
    const { a, vp } = this;
    const color = powerUpColors[pu.kind];
    const alpha = Math.min(1, (VIEW_DISTANCE - rel) / 25);
    this.groundShadow(c, rel, pu.x, 0.3, cam, alpha);
    const bob = Math.sin(now * 3 + pu.z) * 0.12;
    project(vp, rel, pu.x, 1.0 + bob, cam, a);
    const r = vp.laneWidth * 0.26 * a.s;
    if (r < 1) return;
    this.softDot(c, a.x, a.y, r * 1.9, r * 1.9, color, 0.75 * alpha);
    this.fill.setColor(col('#120A2A'));
    this.fill.setAlphaf(0.85 * alpha);
    c.drawCircle(a.x, a.y, r, this.fill);
    // rotating diamond frame
    c.save();
    c.rotate((now * 90) % 360, a.x, a.y);
    this.stroke.setColor(col(color));
    this.stroke.setAlphaf(alpha);
    this.stroke.setStrokeWidth(Math.max(1, r * 0.1));
    c.drawRect(Skia.XYWHRect(a.x - r * 0.78, a.y - r * 0.78, r * 1.56, r * 1.56), this.stroke);
    c.restore();
    this.iconStroke.setAlphaf(alpha);
    drawPowerIcon(c, pu.kind, a.x, a.y, r * 0.62, this.iconStroke);
  }

  private groundShadow(c: SkCanvas, rel: number, x: number, halfW: number, cam: number, alpha: number) {
    const { a, b, vp } = this;
    project(vp, rel, x - halfW, 0, cam, a);
    project(vp, rel, x + halfW, 0, cam, b);
    const h = (b.x - a.x) * 0.16;
    this.softDot(c, (a.x + b.x) / 2, a.y, (b.x - a.x) * 0.6, h * 0.75, '#000000', 0.7 * alpha);
  }

  private neonRect(
    c: SkCanvas,
    l: number,
    t: number,
    r: number,
    btm: number,
    fillColor: string,
    fillAlpha: number,
    neon: NeonStroke,
    width: number,
    alpha: number,
    radius = 0,
  ) {
    const rect = Skia.XYWHRect(l, t, r - l, btm - t);
    const rr = Skia.RRectXY(rect, radius, radius);
    this.fill.setColor(col(fillColor));
    this.fill.setAlphaf(fillAlpha * alpha);
    c.drawRRect(rr, this.fill);
    neon.glow.setStrokeWidth(width * 3);
    neon.glow.setAlphaf(0.7 * alpha);
    neon.core.setStrokeWidth(width);
    neon.core.setAlphaf(alpha);
    c.drawRRect(rr, neon.glow);
    c.drawRRect(rr, neon.core);
  }

  /** Knee-high barrier: two feet and a glowing striped panel. Jump it. */
  private drawLowBarrier(c: SkCanvas, o: Obstacle, rel: number, cam: number, alpha: number) {
    const { a, b, vp } = this;
    this.groundShadow(c, rel, o.x, 0.45, cam, alpha);
    project(vp, rel, o.x - 0.42, 0.75, cam, a);
    project(vp, rel, o.x + 0.42, 0.3, cam, b);
    const lw = Math.max(1, 2.4 * a.s);
    // legs
    project(vp, rel, o.x, 0, cam, this.c);
    this.stroke.setColor(col(colors.pink));
    this.stroke.setAlphaf(0.8 * alpha);
    this.stroke.setStrokeWidth(lw * 1.4);
    const legInset = (b.x - a.x) * 0.15;
    c.drawLine(a.x + legInset, b.y, a.x + legInset, this.c.y, this.stroke);
    c.drawLine(b.x - legInset, b.y, b.x - legInset, this.c.y, this.stroke);
    this.neonRect(c, a.x, a.y, b.x, b.y, colors.pink, 0.28, this.pinkNeon, lw, alpha, 3 * a.s);
    this.hazardStripes(c, a.x, a.y, b.x, b.y, alpha);
  }

  private hazardStripes(c: SkCanvas, l: number, t: number, r: number, btm: number, alpha: number) {
    const h = btm - t;
    if (h < 3) return;
    c.save();
    c.clipRect(Skia.XYWHRect(l, t, r - l, h), ClipOp.Intersect, true);
    this.stroke.setColor(col(colors.pink));
    this.stroke.setAlphaf(0.55 * alpha);
    this.stroke.setStrokeWidth(Math.max(1, h * 0.22));
    for (let x = l - h; x < r + h; x += h * 0.9) c.drawLine(x, btm, x + h, t, this.stroke);
    c.restore();
  }

  /** Overhead gate: two posts and a high bar. Slide under it. */
  private drawHighGate(c: SkCanvas, o: Obstacle, rel: number, cam: number, alpha: number) {
    const { a, b, vp } = this;
    project(vp, rel, o.x - 0.46, 2.15, cam, a);
    project(vp, rel, o.x + 0.46, 1.4, cam, b);
    project(vp, rel, o.x, 0, cam, this.c);
    const lw = Math.max(1, 2.4 * a.s);
    // posts
    this.neonRect(c, a.x - lw * 2, a.y, a.x + lw, this.c.y, '#1B0B33', 1, this.pinkNeon, lw * 0.8, alpha);
    this.neonRect(c, b.x - lw, a.y, b.x + lw * 2, this.c.y, '#1B0B33', 1, this.pinkNeon, lw * 0.8, alpha);
    // bar
    this.neonRect(c, a.x, a.y, b.x, b.y, colors.pink, 0.3, this.pinkNeon, lw, alpha, 3 * a.s);
    this.hazardStripes(c, a.x, a.y, b.x, b.y, alpha);
    // laser curtain hint underneath
    this.stroke.setColor(col(colors.pink));
    this.stroke.setAlphaf(0.18 * alpha);
    this.stroke.setStrokeWidth(Math.max(1, lw * 0.6));
    const midY = b.y + (this.c.y - b.y) * 0.35;
    c.drawLine(a.x, midY, b.x, midY, this.stroke);
  }

  /** Full-height wall block, drawn as a 3D box. Change lanes. */
  private drawBlock(c: SkCanvas, o: Obstacle, rel: number, cam: number, alpha: number) {
    const { a, b, vp, pb } = this;
    const hw = 0.46;
    const h = 2.5;
    const zf = rel - o.depth / 2;
    const zb = rel + o.depth / 2;
    if (zf < NEAR_Z) return;
    this.groundShadow(c, zf, o.x, 0.5, cam, alpha);

    const fl = project(vp, zf, o.x - hw, 0, cam, this.c);
    const ftr = project(vp, zf, o.x + hw, h, cam, this.d);
    const bl = project(vp, zb, o.x - hw, 0, cam, a);
    const btr = project(vp, zb, o.x + hw, h, cam, b);
    const lw = Math.max(1, 2.2 * fl.s);

    // side face (the one facing the camera's centre line)
    const leftVisible = o.x - hw > cam;
    const rightVisible = o.x + hw < cam;
    if (leftVisible || rightVisible) {
      const fx = leftVisible ? fl.x : ftr.x;
      const bx = leftVisible ? bl.x : btr.x;
      pb.reset();
      pb.moveTo(fx, fl.y);
      pb.lineTo(fx, ftr.y);
      pb.lineTo(bx, btr.y);
      pb.lineTo(bx, bl.y);
      pb.close();
      const side = pb.detach();
      this.fill.setColor(col('#1A0B36'));
      this.fill.setAlphaf(alpha);
      c.drawPath(side, this.fill);
      this.pinkNeon.core.setStrokeWidth(lw * 0.6);
      this.pinkNeon.core.setAlphaf(0.6 * alpha);
      c.drawPath(side, this.pinkNeon.core);
    }

    // top face, visible while the top is below eye level
    if (btr.y < ftr.y) {
      pb.reset();
      pb.moveTo(fl.x, ftr.y);
      pb.lineTo(ftr.x, ftr.y);
      pb.lineTo(btr.x, btr.y);
      pb.lineTo(bl.x, btr.y);
      pb.close();
      this.fill.setColor(col('#3A1766'));
      this.fill.setAlphaf(alpha);
      c.drawPath(pb.detach(), this.fill);
    }

    // front face
    this.neonRect(c, fl.x, ftr.y, ftr.x, fl.y, '#24103F', 1, this.pinkNeon, lw, alpha, 2 * fl.s);
    const fw = ftr.x - fl.x;
    const fh = fl.y - ftr.y;
    // glowing cyan visor band + vents
    this.neonRect(
      c,
      fl.x + fw * 0.15,
      ftr.y + fh * 0.12,
      ftr.x - fw * 0.15,
      ftr.y + fh * 0.2,
      colors.cyan,
      0.5,
      this.cyanNeon,
      lw * 0.6,
      alpha,
      fh * 0.04,
    );
    this.stroke.setColor(col(colors.pink));
    this.stroke.setAlphaf(0.4 * alpha);
    this.stroke.setStrokeWidth(Math.max(1, lw * 0.8));
    for (let i = 0; i < 4; i++) {
      const y = ftr.y + fh * (0.45 + i * 0.1);
      c.drawLine(fl.x + fw * 0.25, y, ftr.x - fw * 0.25, y, this.stroke);
    }
    // big X warning
    this.stroke.setAlphaf(0.25 * alpha);
    c.drawLine(fl.x + fw * 0.2, ftr.y + fh * 0.3, ftr.x - fw * 0.2, fl.y - fh * 0.08, this.stroke);
    c.drawLine(ftr.x - fw * 0.2, ftr.y + fh * 0.3, fl.x + fw * 0.2, fl.y - fh * 0.08, this.stroke);
  }

  /** Hovering drone; shows a ground marker where it's heading while it moves. */
  private drawDrone(c: SkCanvas, o: Obstacle, rel: number, cam: number, alpha: number, now: number) {
    const { a, b, vp } = this;
    const moving = Math.abs(o.x - o.lane) > 0.01;
    if (moving) {
      // telegraph the destination lane
      project(vp, rel, o.lane - 0.4, 0, cam, a);
      project(vp, rel, o.lane + 0.4, 0, cam, b);
      this.stroke.setColor(col(colors.pink));
      this.stroke.setAlphaf(0.5 * alpha * (0.6 + 0.4 * Math.sin(now * 20)));
      this.stroke.setStrokeWidth(Math.max(1, 3 * a.s));
      const h = (b.x - a.x) * 0.15;
      c.drawOval(Skia.XYWHRect(a.x, a.y - h / 2, b.x - a.x, h), this.stroke);
    }
    this.groundShadow(c, rel, o.x, 0.35, cam, alpha * 0.8);

    const bob = Math.sin(now * 5 + o.z) * 0.06;
    project(vp, rel, o.x - 0.38, 1.25 + bob, cam, a);
    project(vp, rel, o.x + 0.38, 0.95 + bob, cam, b);
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const w = b.x - a.x;
    const h = b.y - a.y;
    const lw = Math.max(1, 2 * a.s);

    // rotor arms
    this.stroke.setColor(col(colors.textSecondary));
    this.stroke.setAlphaf(0.8 * alpha);
    this.stroke.setStrokeWidth(lw);
    c.drawLine(a.x - w * 0.15, a.y - h * 0.2, b.x + w * 0.15, a.y - h * 0.2, this.stroke);
    const spin = Math.abs(Math.sin(now * 40)) * w * 0.22;
    this.stroke.setColor(col(colors.cyan));
    this.stroke.setAlphaf(0.7 * alpha);
    c.drawLine(a.x - w * 0.15 - spin, a.y - h * 0.35, a.x - w * 0.15 + spin, a.y - h * 0.35, this.stroke);
    c.drawLine(b.x + w * 0.15 - spin, a.y - h * 0.35, b.x + w * 0.15 + spin, a.y - h * 0.35, this.stroke);

    // body
    const body = Skia.XYWHRect(a.x, a.y, w, h);
    this.fill.setColor(col('#1C1236'));
    this.fill.setAlphaf(alpha);
    c.drawOval(body, this.fill);
    this.pinkNeon.glow.setStrokeWidth(lw * 3);
    this.pinkNeon.glow.setAlphaf(0.8 * alpha);
    this.pinkNeon.core.setStrokeWidth(lw);
    this.pinkNeon.core.setAlphaf(alpha);
    c.drawOval(body, this.pinkNeon.glow);
    c.drawOval(body, this.pinkNeon.core);

    // eye
    this.softDot(c, cx, cy, h * 0.7, h * 0.7, colors.pink, alpha);
    this.fill.setColor(col('#FFFFFF'));
    c.drawCircle(cx, cy, h * 0.16, this.fill);
  }

  private drawPlayer(c: SkCanvas, state: GameState, cam: number, now: number) {
    const { vp, a } = this;
    const p = state.player;
    const look = this.look;
    project(vp, 0, p.x, 0, cam, a);
    const groundX = a.x;
    const groundY = a.y;
    const fx = state.effects;
    const hovering = fx.hoverboard > 0;
    project(vp, 0, p.x, p.y + (hovering ? 0.22 : 0), cam, a);
    const baseX = a.x;
    const baseY = a.y;
    const W = vp.laneWidth;
    const H = vp.unitHeight * 1.75;
    const sliding = isSliding(p);
    const airborne = !p.grounded;
    const crashed = state.phase !== 'running';

    // shadow
    const shrink = 1 / (1 + p.y * 0.35);
    this.softDot(c, groundX, groundY, W * 0.27 * shrink, W * 0.065, '#000000', 0.75 * shrink);

    // light trail: remembers recent hip positions, streams toward the camera
    const hipY = baseY - H * (sliding ? 0.25 : 0.45);
    this.trailHead = (this.trailHead + 1) % TRAIL_LENGTH;
    this.trailX[this.trailHead] = baseX;
    this.trailY[this.trailHead] = hipY;
    this.trailCount = Math.min(TRAIL_LENGTH, this.trailCount + 1);
    if (!crashed) {
      const trailColor = fx.multiplier > 0 ? colors.gold : look.primary;
      this.glow.setColor(col(trailColor));
      this.stroke.setColor(col(trailColor));
      for (let i = 1; i < this.trailCount; i++) {
        const i0 = (this.trailHead - i + 1 + TRAIL_LENGTH) % TRAIL_LENGTH;
        const i1 = (this.trailHead - i + TRAIL_LENGTH) % TRAIL_LENGTH;
        const k = 1 - i / this.trailCount;
        const spread = H * 0.06;
        const y0 = this.trailY[i0] + (i - 1) * spread;
        const y1 = this.trailY[i1] + i * spread;
        this.glow.setStrokeWidth(W * 0.16 * k);
        this.glow.setAlphaf(0.35 * k);
        c.drawLine(this.trailX[i0], y0, this.trailX[i1], y1, this.glow);
        this.stroke.setStrokeWidth(W * 0.035 * k);
        this.stroke.setAlphaf(0.8 * k);
        c.drawLine(this.trailX[i0], y0, this.trailX[i1], y1, this.stroke);
      }
    }

    // magnet field: pulsing ring around the feet
    if (fx.magnet > 0 && !crashed) {
      const pulse = (now * 1.6) % 1;
      this.stroke.setColor(col(powerUpColors.magnet));
      this.stroke.setStrokeWidth(2.5);
      for (const off of [0, 0.5]) {
        const t = (pulse + off) % 1;
        this.stroke.setAlphaf(0.8 * (1 - t));
        const rw = W * (0.3 + t * 0.9);
        c.drawOval(Skia.XYWHRect(groundX - rw, groundY - rw * 0.18, rw * 2, rw * 0.36), this.stroke);
      }
    }
    // hoverboard deck under the feet
    if (hovering && !crashed) {
      const deck = Skia.RRectXY(Skia.XYWHRect(baseX - W * 0.3, baseY - W * 0.02, W * 0.6, W * 0.09), W * 0.045, W * 0.045);
      this.softDot(c, baseX, baseY + W * 0.1, W * 0.42, W * 0.08, powerUpColors.hoverboard, 0.7 + 0.3 * Math.sin(now * 10));
      this.fill.setColor(col('#1F1F45'));
      this.fill.setAlphaf(1);
      c.drawRRect(deck, this.fill);
      this.cyanNeon.core.setStrokeWidth(2);
      this.cyanNeon.core.setAlphaf(1);
      c.drawRRect(deck, this.cyanNeon.core);
    }

    c.save();
    if (crashed) {
      const t = Math.min(1, state.crashTime / 0.35);
      c.translate(baseX, baseY);
      c.rotate((p.x >= 0 ? -1 : 1) * 28 * t, 0, 0);
      c.translate(-baseX, -baseY);
    }
    if (sliding) {
      c.translate(baseX, baseY);
      c.scale(1.12, 0.52);
      c.translate(-baseX, -baseY);
    }
    const blinking = crashed || (state.grace > 0 && fx.jetpack <= 0);
    if (blinking && Math.floor(now * 30) % 3 === 0) {
      // flicker
      c.restore();
      return;
    }

    const phase = p.runPhase;
    const legL = airborne ? 0.6 : Math.sin(phase);
    const legR = airborne ? 0.6 : Math.sin(phase + Math.PI);
    const hip = baseY - H * 0.46;
    const shoulder = baseY - H * 0.8;
    const bodyW = W * 0.36;
    const limb = W * 0.11;

    const dark = '#14142E';
    // legs (from behind the lifted foot rises and shortens)
    for (const [side, lift] of [
      [-1, legL],
      [1, legR],
    ] as const) {
      const fx = baseX + side * bodyW * 0.28;
      const fy = baseY - Math.max(0, lift) * H * 0.16 - (airborne ? H * 0.1 : 0);
      const hx = baseX + side * bodyW * 0.22;
      const kx = (hx + fx) / 2 + side * limb * 0.35;
      const ky = (hip + fy) / 2 - Math.max(0, lift) * H * 0.04;
      this.stroke.setColor(col(dark));
      this.stroke.setAlphaf(1);
      this.stroke.setStrokeWidth(limb);
      c.drawLine(hx, hip, kx, ky, this.stroke);
      c.drawLine(kx, ky, fx, fy, this.stroke);
      this.stroke.setColor(col(look.primary));
      this.stroke.setStrokeWidth(limb * 0.25);
      c.drawLine(hx, hip, kx, ky, this.stroke);
      c.drawLine(kx, ky, fx, fy, this.stroke);
      // shoe glow
      this.softDot(c, fx, fy, limb * 0.9, limb * 0.9, look.primary, 1);
    }

    // arms swing opposite to legs
    for (const [side, swing] of [
      [-1, legR],
      [1, legL],
    ] as const) {
      const sx = baseX + side * bodyW * 0.48;
      const hx = sx + side * bodyW * 0.18;
      const hy = airborne ? shoulder - H * 0.12 : shoulder + H * 0.28 - swing * H * 0.1;
      this.stroke.setColor(col(dark));
      this.stroke.setAlphaf(1);
      this.stroke.setStrokeWidth(limb * 0.85);
      c.drawLine(sx, shoulder + H * 0.03, hx, hy, this.stroke);
      this.stroke.setColor(col(look.primary));
      this.stroke.setStrokeWidth(limb * 0.22);
      c.drawLine(sx, shoulder + H * 0.03, hx, hy, this.stroke);
    }

    // torso
    const bob = airborne ? 0 : Math.abs(Math.sin(phase)) * H * 0.02;
    this.neonRect(
      c,
      baseX - bodyW / 2,
      shoulder - bob,
      baseX + bodyW / 2,
      hip + H * 0.03 - bob,
      dark,
      1,
      this.lookNeon,
      2,
      1,
      bodyW * 0.3,
    );
    // backpack with thruster light
    const packW = bodyW * 0.55;
    const packTop = shoulder + H * 0.05 - bob;
    const packH = H * 0.2;
    this.fill.setColor(col('#1F1F45'));
    this.fill.setAlphaf(1);
    c.drawRRect(
      Skia.RRectXY(Skia.XYWHRect(baseX - packW / 2, packTop, packW, packH), packW * 0.2, packW * 0.2),
      this.fill,
    );
    const pulse = 0.7 + 0.3 * Math.sin(now * 12);
    this.softDot(c, baseX, packTop + packH * 0.62, packW * 0.36, packW * 0.36, look.accent, pulse);
    this.fill.setColor(col('#FFFFFF'));
    c.drawCircle(baseX, packTop + packH * 0.62, packW * 0.09, this.fill);

    // head + wraparound visor glow
    const headR = W * 0.105;
    const headY = shoulder - headR * 1.05 - bob;
    this.fill.setColor(col(dark));
    c.drawCircle(baseX, headY, headR, this.fill);
    this.lookNeon.core.setStrokeWidth(1.5);
    this.lookNeon.core.setAlphaf(0.7);
    c.drawCircle(baseX, headY, headR, this.lookNeon.core);
    const visor = Skia.RRectXY(
      Skia.XYWHRect(baseX - headR * 1.08, headY - headR * 0.25, headR * 2.16, headR * 0.5),
      headR * 0.25,
      headR * 0.25,
    );
    this.glowFill.setColor(col(look.primary));
    this.glowFill.setAlphaf(0.9);
    c.drawRRect(visor, this.glowFill);
    this.fill.setColor(col(look.primary));
    c.drawRRect(visor, this.fill);

    // jetpack flames from the backpack
    if (fx.jetpack > 0) {
      const flameY = packTop + packH;
      for (const side of [-1, 1]) {
        const fxX = baseX + side * packW * 0.28;
        const len = H * (0.22 + Math.random() * 0.12);
        const pb = this.pb;
        pb.reset();
        pb.moveTo(fxX - packW * 0.16, flameY);
        pb.lineTo(fxX, flameY + len);
        pb.lineTo(fxX + packW * 0.16, flameY);
        pb.close();
        const flame = pb.detach();
        this.glowFill.setColor(col(powerUpColors.jetpack));
        this.glowFill.setAlphaf(0.9);
        c.drawPath(flame, this.glowFill);
        this.fill.setColor(col(colors.gold));
        c.save();
        c.translate(fxX, flameY);
        c.scale(0.5, 0.55);
        c.translate(-fxX, -flameY);
        c.drawPath(flame, this.fill);
        c.restore();
      }
    }

    // shield bubble
    if (fx.shield) {
      const cy = baseY - H * 0.5;
      const r = H * 0.62;
      const wobble = 1 + 0.03 * Math.sin(now * 6);
      this.fill.setColor(col(powerUpColors.shield));
      this.fill.setAlphaf(0.08);
      c.drawCircle(baseX, cy, r * wobble, this.fill);
      this.glow.setColor(col(powerUpColors.shield));
      this.glow.setStrokeWidth(6);
      this.glow.setAlphaf(0.6);
      c.drawCircle(baseX, cy, r * wobble, this.glow);
      this.stroke.setColor(col(powerUpColors.shield));
      this.stroke.setStrokeWidth(1.5);
      this.stroke.setAlphaf(0.9);
      c.drawCircle(baseX, cy, r * wobble, this.stroke);
    }
    c.restore();
  }

  /** Displaced horizontal slices + colour bars right after a crash. */
  private drawGlitch(c: SkCanvas, state: GameState) {
    const vp = this.vp;
    const k = 1 - state.crashTime / (CRASH_DURATION * 0.6);
    this.glitch.setBlendMode(BlendMode.Plus);
    for (let i = 0; i < 6; i++) {
      const y = Math.random() * vp.height;
      const h = 4 + Math.random() * 26;
      this.glitch.setColor(col(i % 2 ? colors.cyan : colors.pink));
      this.glitch.setAlphaf(0.25 * k);
      c.drawRect(Skia.XYWHRect((Math.random() - 0.5) * 40, y, vp.width, h), this.glitch);
    }
    this.glitch.setColor(col(colors.pink));
    this.glitch.setAlphaf(0.12 * k);
    c.drawRect(this.bounds, this.glitch);
  }
}
