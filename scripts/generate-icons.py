"""Generate neon placeholder app icon, adaptive icon layers and splash image."""
from PIL import Image, ImageDraw, ImageFilter
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
BG = (11, 11, 31)
CYAN = (0, 240, 255)
PINK = (255, 46, 151)
SUN_TOP = (255, 210, 60)
SUN_BOT = (255, 46, 151)


def sun(size, cx, cy, r):
    layer = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for y in range(cy - r, cy + r):
        t = (y - (cy - r)) / (2 * r)
        col = tuple(int(SUN_TOP[i] + (SUN_BOT[i] - SUN_TOP[i]) * t) for i in range(3))
        dx = int((r * r - (y - cy) ** 2) ** 0.5) if abs(y - cy) < r else 0
        # synthwave stripes on lower half
        if y > cy and ((y - cy) // max(1, r // 8)) % 2 == 1:
            continue
        d.line([(cx - dx, y), (cx + dx, y)], fill=col + (255,))
    return layer


def glow_lines(size, lines, width, color, blur):
    layer = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for l in lines:
        d.line(l, fill=color + (255,), width=width)
    glow = layer.filter(ImageFilter.GaussianBlur(blur))
    out = Image.alpha_composite(glow, glow)
    return Image.alpha_composite(out, layer)


def emblem(size, scale=1.0):
    """Sun + perspective road + N-ish lightning bolt, centred."""
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    s = size * scale
    o = (size - s) / 2
    P = lambda x, y: (o + x * s, o + y * s)
    img = Image.alpha_composite(img, sun(size, int(P(.5, .4)[0]), int(P(.5, .4)[1]), int(.26 * s)))
    road = [
        [P(.46, .58), P(.12, .98)],
        [P(.54, .58), P(.88, .98)],
    ]
    img = Image.alpha_composite(img, glow_lines(size, road, max(2, int(s * .025)), PINK, s * .02))
    horizon = [[P(.06, .58), P(.94, .58)]]
    img = Image.alpha_composite(img, glow_lines(size, horizon, max(2, int(s * .015)), CYAN, s * .015))
    grid = [[P(.5 - .02 * k, .58 + .1 * k * k * .4), P(.5 + .02 * k, .58 + .1 * k * k * .4)] for k in []]
    bolt = [[P(.56, .5), P(.44, .72)], [P(.44, .72), P(.58, .72)], [P(.58, .72), P(.46, .94)]]
    img = Image.alpha_composite(img, glow_lines(size, bolt, max(3, int(s * .04)), CYAN, s * .03))
    return img


def bg(size):
    img = Image.new('RGBA', (size, size), BG + (255,))
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / size
        col = (int(11 + 30 * t), int(11 + 4 * t), int(31 + 40 * t), 255)
        d.line([(0, y), (size, y)], fill=col)
    return img


os.makedirs(OUT, exist_ok=True)
icon = Image.alpha_composite(bg(1024), emblem(1024, .9))
icon.convert('RGB').save(os.path.join(OUT, 'icon.png'))
bg(1024).convert('RGB').save(os.path.join(OUT, 'android-icon-background.png'))
emblem(1024, .62).save(os.path.join(OUT, 'android-icon-foreground.png'))
mono = emblem(1024, .62)
a = mono.split()[3]
white = Image.new('RGBA', (1024, 1024), (255, 255, 255, 0))
white.putalpha(a)
white.save(os.path.join(OUT, 'android-icon-monochrome.png'))
emblem(1024, 1.0).save(os.path.join(OUT, 'splash-icon.png'))
icon.convert('RGB').resize((48, 48), Image.LANCZOS).save(os.path.join(OUT, 'favicon.png'))
print('ok')
