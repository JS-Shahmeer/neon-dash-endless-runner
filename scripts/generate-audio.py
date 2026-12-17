"""
Generates Neon Dash's placeholder audio: original, synthesized from scratch,
so it is royalty-free. Replace any file in src/assets/sounds/ with your own
(same name) and nothing else needs to change.

    python3 scripts/generate-audio.py
"""
import os
import wave

import numpy as np

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "assets", "sounds")
rng = np.random.default_rng(7)


def t_of(seconds):
    return np.arange(int(SR * seconds)) / SR


def env(n, attack=0.005, decay=None, curve=4.0):
    e = np.ones(n)
    a = max(1, int(SR * attack))
    e[:a] = np.linspace(0, 1, a)
    tail = np.linspace(1, 0, n - a) ** curve
    e[a:] = tail
    return e


def saw(freq, t):
    return 2 * ((freq * t) % 1.0) - 1


def square(freq, t, duty=0.5):
    return np.where((freq * t) % 1.0 < duty, 1.0, -1.0)


def lowpass(x, cutoff):
    alpha = 1 - np.exp(-2 * np.pi * cutoff / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += alpha * (x[i] - acc)
        y[i] = acc
    return y


def write(name, x, gain=0.9):
    x = x / (np.max(np.abs(x)) + 1e-9) * gain
    data = (np.clip(x, -1, 1) * 32767).astype("<i2")
    os.makedirs(OUT, exist_ok=True)
    with wave.open(os.path.join(OUT, name), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())
    print(f"{name}: {len(x) / SR:.2f}s")


# --- SFX ---------------------------------------------------------------
def coin():
    a = t_of(0.06)
    b = t_of(0.16)
    s1 = square(988, a, 0.3) * env(len(a), 0.002, curve=1)
    s2 = square(1319, b, 0.3) * env(len(b), 0.002, curve=2.5)
    return np.concatenate([s1 * 0.6, s2 * 0.6])


def jump():
    t = t_of(0.2)
    f = np.linspace(320, 980, len(t))
    ph = np.cumsum(f) / SR
    return np.sin(2 * np.pi * ph) * env(len(t), 0.01, curve=2) + 0.3 * square(1, ph, 0.5) * env(len(t), 0.01, curve=3) * 0.2


def slide():
    t = t_of(0.3)
    noise = rng.uniform(-1, 1, len(t))
    sweep = lowpass(noise, 2500) - lowpass(noise, 300)
    return sweep * env(len(t), 0.03, curve=1.5) * 2


def powerup():
    parts = []
    for f in (523, 659, 784, 1047, 1319):
        t = t_of(0.07)
        parts.append((saw(f, t) * 0.5 + square(f * 2, t, 0.25) * 0.25) * env(len(t), 0.003, curve=1.2))
    tail = t_of(0.25)
    parts.append(np.sin(2 * np.pi * 1568 * tail) * env(len(tail), 0.003, curve=3))
    return lowpass(np.concatenate(parts), 6000)


def crash():
    t = t_of(0.7)
    f = 140 * np.exp(-t * 6) + 40
    thump = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), 0.002, curve=2.5)
    noise = lowpass(rng.uniform(-1, 1, len(t)), 3500) * env(len(t), 0.001, curve=3)
    glitch = np.round((thump + noise) * 6) / 6  # bitcrush for a digital edge
    return glitch


def shield():
    t = t_of(0.45)
    ping = sum(np.sin(2 * np.pi * f * t) for f in (1760, 2637, 3520)) / 3
    shards = (rng.uniform(-1, 1, len(t)) - lowpass(rng.uniform(-1, 1, len(t)), 4000))
    return ping * env(len(t), 0.001, curve=3) + shards * env(len(t), 0.001, curve=6) * 0.8


def tap():
    t = t_of(0.05)
    return np.sin(2 * np.pi * 1400 * t) * env(len(t), 0.001, curve=3) + square(2800, t) * env(len(t), 0.001, curve=8) * 0.2


def near_miss():
    t = t_of(0.35)
    f = np.linspace(1800, 500, len(t))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), 0.005, curve=2) * 0.8 + lowpass(rng.uniform(-1, 1, len(t)), 5000) * env(len(t), 0.002, curve=4) * 0.4


# --- Music: 120 BPM synthwave loop (8 bars) -----------------------------
def alarm():
    # two-tone klaxon, three pulses: the boss drone is coming
    parts = []
    for i in range(3):
        for f in (880, 660):
            t = t_of(0.12)
            parts.append(square(f, t, 0.5) * 0.6 * env(len(t), 0.004, curve=1.0))
        parts.append(np.zeros(int(SR * 0.04)))
    return lowpass(np.concatenate(parts), 4000)


def boss_down():
    # falling zap, then a bright arpeggio of victory
    t = t_of(0.35)
    f = 1200 * np.exp(-t * 7) + 90
    zap = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), 0.002, curve=2)
    parts = [zap]
    for f in (523, 659, 784, 1047):
        t = t_of(0.09)
        parts.append((saw(f, t) * 0.45 + square(f * 2, t, 0.25) * 0.2) * env(len(t), 0.003, curve=1.5))
    tail = t_of(0.4)
    parts.append(np.sin(2 * np.pi * 1047 * tail) * env(len(tail), 0.003, curve=3))
    return lowpass(np.concatenate(parts), 6000)


def music():
    bpm = 120
    beat = 60 / bpm
    bars = 8
    n = int(SR * beat * 4 * bars)
    mix = np.zeros(n)

    def place(sig, start_s, gain=1.0):
        i = int(start_s * SR)
        end = min(n, i + len(sig))
        mix[i:end] += sig[: end - i] * gain
        if i + len(sig) > n:  # wrap for a seamless loop
            rest = sig[end - i :]
            mix[: len(rest)] += rest * gain

    # drums
    kick_t = t_of(0.35)
    kick = np.sin(2 * np.pi * np.cumsum(50 + 110 * np.exp(-kick_t * 25)) / SR) * env(len(kick_t), 0.001, curve=3)
    snare_t = t_of(0.22)
    snare = (lowpass(rng.uniform(-1, 1, len(snare_t)), 6000) * 0.8 + np.sin(2 * np.pi * 190 * snare_t) * 0.4) * env(len(snare_t), 0.001, curve=4)
    hat_t = t_of(0.05)
    hat_noise = rng.uniform(-1, 1, len(hat_t))
    hat = (hat_noise - lowpass(hat_noise, 7000)) * env(len(hat_t), 0.001, curve=5)
    for b in range(bars * 4):
        place(kick, b * beat, 1.0)
        if b % 2 == 1:
            place(snare, b * beat, 0.55)
        place(hat, b * beat + beat / 2, 0.25)
        place(hat, b * beat, 0.12)

    # chords: Am - F - C - G, two bars each pass
    roots = [57, 53, 48, 55]  # MIDI
    triads = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]]
    hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    eighth = beat / 2
    for bar in range(bars):
        ci = (bar // 2) % 4
        root = roots[ci] - 24
        for k in range(8):
            note_t = t_of(eighth * 0.95)
            f = hz(root + (12 if k % 2 else 0))
            bass = lowpass(saw(f, note_t), 900) * env(len(note_t), 0.003, curve=1.5)
            place(bass, bar * beat * 4 + k * eighth, 0.55)
        # arpeggio in 16ths
        chord = [roots[ci] + iv for iv in triads[ci]] + [roots[ci] + 12]
        sixteenth = beat / 4
        for k in range(16):
            note_t = t_of(sixteenth * 0.9)
            f = hz(chord[[0, 1, 2, 3, 2, 1, 0, 1][k % 8]] + 12)
            arp = (square(f, note_t, 0.3) * 0.5 + saw(f * 1.005, note_t) * 0.5) * env(len(note_t), 0.002, curve=2.5)
            place(lowpass(arp, 3200), bar * beat * 4 + k * sixteenth, 0.18)
        # pad
        pad_t = t_of(beat * 4)
        pad = sum(saw(hz(m), pad_t) + saw(hz(m) * 1.007, pad_t) for m in [roots[ci] + iv for iv in triads[ci]])
        pad_env = np.minimum(1, pad_t / 0.4) * np.minimum(1, (beat * 4 - pad_t) / 0.4)
        place(lowpass(pad, 1400) * pad_env, bar * beat * 4, 0.05)

    # gentle sidechain pump on the music bed
    pump = 1 - 0.35 * np.exp(-((np.arange(n) / SR) % beat) * 10)
    return mix * pump


if __name__ == "__main__":
    write("coin.wav", coin(), 0.6)
    write("jump.wav", jump(), 0.55)
    write("slide.wav", slide(), 0.5)
    write("powerup.wav", powerup(), 0.65)
    write("crash.wav", crash(), 0.85)
    write("shield.wav", shield(), 0.6)
    write("tap.wav", tap(), 0.4)
    write("nearmiss.wav", near_miss(), 0.55)
    write("alarm.wav", alarm(), 0.5)
    write("bossdown.wav", boss_down(), 0.65)
    write("music.wav", music(), 0.8)
