"""Make the sound effects and the background music loop from scratch.

Everything here is synthesised with numpy, so there is no licence or Content ID
risk. Run once:  .venv/Scripts/python scripts/sounds.py
Output: public/sfx/*.wav and public/music/marimba-loop.wav
"""

from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
SR = 44100
rng = np.random.default_rng(7)


def t(sec):
    return np.arange(int(sec * SR)) / SR


def env(x, attack=0.003, decay=0.15):
    tt = np.arange(len(x)) / SR
    a = np.clip(tt / attack, 0, 1)
    return x * a * np.exp(-tt / decay)


def lowpass(x, alpha):
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += alpha * (v - acc)
        y[i] = acc
    return y


def save(name, x, gain=0.8):
    x = x / (np.max(np.abs(x)) or 1) * gain
    out = ROOT / "public" / name
    out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(out, x.astype(np.float32), SR)
    print("wrote", out.relative_to(ROOT))


# --- sfx -------------------------------------------------------------------

def pop():
    tt = t(0.12)
    f = 900 * np.exp(-tt * 25) + 300
    return env(np.sin(2 * np.pi * np.cumsum(f) / SR), 0.001, 0.035)


def tick():
    tt = t(0.05)
    return env(np.sin(2 * np.pi * 2400 * tt) + 0.5 * rng.standard_normal(len(tt)), 0.0005, 0.008)


def ding():
    tt = t(1.2)
    x = sum(a * np.sin(2 * np.pi * f * tt) for f, a in [(1318.5, 1), (2637, 0.35), (3951, 0.15)])
    return env(x, 0.002, 0.35)


def whoosh():
    tt = t(0.45)
    n = rng.standard_normal(len(tt))
    shape = np.sin(np.pi * tt / tt[-1]) ** 2
    return lowpass(n, 0.18) * shape


def thud():
    tt = t(0.35)
    f = 120 * np.exp(-tt * 9) + 45
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.3 * lowpass(rng.standard_normal(len(tt)), 0.05)
    return env(x, 0.001, 0.12)


def stamp():
    return thud() + 0.5 * np.pad(tick(), (0, len(thud()) - len(tick())))


def type_key():
    tt = t(0.04)
    return env(lowpass(rng.standard_normal(len(tt)), 0.5) + 0.3 * np.sin(2 * np.pi * 1800 * tt), 0.0005, 0.01)


def success():
    out = np.zeros(int(0.9 * SR))
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5]):
        tt = t(0.6)
        note = env(np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(4 * np.pi * f * tt), 0.002, 0.18)
        s = int(i * 0.08 * SR)
        out[s:s + len(note)] += note
    return out


# --- music: soft marimba loop, I-V-vi-IV in C, 96 bpm, 8 bars ---------------

def marimba(f, dur=0.6):
    tt = t(dur)
    x = np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(2 * np.pi * f * 4 * tt) * np.exp(-tt * 30)
    return env(x, 0.002, 0.22)


def music():
    bpm = 96
    beat = 60 / bpm
    bars = 8
    total = int(bars * 4 * beat * SR)
    out = np.zeros(total + SR)
    midi = lambda m: 440 * 2 ** ((m - 69) / 12)
    chords = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]  # C G Am F
    pattern = [0, 1, 2, 1, 0, 2, 1, 2]  # eighth-note arpeggio
    for bar in range(bars):
        ch = chords[bar % 4]
        for k, p in enumerate(pattern):
            s = int((bar * 4 + k * 0.5) * beat * SR)
            note = marimba(midi(ch[p] + 12)) * (0.9 if k % 2 == 0 else 0.6)
            out[s:s + len(note)] += note
        bass = marimba(midi(ch[0] - 12), 1.6) * 0.8
        s = int(bar * 4 * beat * SR)
        out[s:s + len(bass)] += bass
        # soft shaker on off-beats
        for k in range(8):
            s = int((bar * 4 + k * 0.5 + 0.25) * beat * SR)
            sh = env(lowpass(rng.standard_normal(int(0.05 * SR)), 0.6), 0.002, 0.015) * 0.15
            out[s:s + len(sh)] += sh
    # wrap the tail into the start so the loop is seamless
    tail = out[total:]
    out = out[:total]
    out[: len(tail)] += tail
    return out


def swoosh():
    tt = t(0.3)
    n = rng.standard_normal(len(tt))
    shape = np.sin(np.pi * (tt / tt[-1]) ** 0.6) ** 3
    return lowpass(n, 0.35) * shape


def boing():
    tt = t(0.45)
    f = 220 + 120 * np.sin(2 * np.pi * 9 * tt) * np.exp(-tt * 6)
    return env(np.sin(2 * np.pi * np.cumsum(f) / SR), 0.002, 0.18)


def click():
    tt = t(0.03)
    return env(np.sin(2 * np.pi * 3200 * tt) + 0.4 * rng.standard_normal(len(tt)), 0.0003, 0.004)


def riser():
    tt = t(1.2)
    f = 200 * (1 + 4 * (tt / tt[-1]) ** 2)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.5 + lowpass(rng.standard_normal(len(tt)), 0.25) * 0.5
    return x * (tt / tt[-1]) ** 2


# --- extra beds -----------------------------------------------------------------

def pluck(f, dur=0.5):
    """Karplus-Strong-ish plucked string."""
    n = int(SR / f)
    buf = rng.uniform(-1, 1, n)
    out = np.zeros(int(dur * SR))
    for i in range(len(out)):
        out[i] = buf[i % n]
        buf[i % n] = 0.5 * (buf[i % n] + buf[(i + 1) % n]) * 0.996
    return out


def pluck_loop():
    """Light pizzicato loop, 100 bpm, Am F C G (curious / explainer mood)."""
    bpm = 100
    beat = 60 / bpm
    bars = 8
    total = int(bars * 4 * beat * SR)
    out = np.zeros(total + SR)
    midi = lambda m: 440 * 2 ** ((m - 69) / 12)
    chords = [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]]
    pattern = [0, 2, 1, 2, 0, 2, 1, 2]
    for bar in range(bars):
        ch = chords[bar % 4]
        for k, p in enumerate(pattern):
            s = int((bar * 4 + k * 0.5) * beat * SR)
            note = pluck(midi(ch[p] + 12), 0.45) * (0.8 if k % 2 == 0 else 0.55)
            out[s:s + len(note)] += note
        s = int(bar * 4 * beat * SR)
        bass = env(np.sin(2 * np.pi * midi(ch[0] - 12) * t(1.8)), 0.01, 0.9) * 0.7
        out[s:s + len(bass)] += bass
    tail = out[total:]
    out = out[:total]
    out[: len(tail)] += tail
    return out


def pulse_loop():
    """Dark synth pulse, 110 bpm (night theme / tech mood)."""
    bpm = 110
    beat = 60 / bpm
    bars = 8
    total = int(bars * 4 * beat * SR)
    out = np.zeros(total + SR)
    midi = lambda m: 440 * 2 ** ((m - 69) / 12)
    roots = [45, 41, 48, 43]  # A F C G (low)
    for bar in range(bars):
        r = roots[bar % 4]
        for k in range(16):  # 16th-note pulse
            s = int((bar * 4 + k * 0.25) * beat * SR)
            tt = t(0.12)
            f = midi(r + (12 if k % 4 == 2 else 0))
            saw = 2 * ((f * tt) % 1) - 1
            note = env(lowpass(saw, 0.12), 0.002, 0.05) * (0.7 if k % 4 == 0 else 0.45)
            out[s:s + len(note)] += note
        for k in (0, 2):  # soft kick on 1 and 3
            s = int((bar * 4 + k) * beat * SR)
            tt = t(0.25)
            fk = 90 * np.exp(-tt * 18) + 40
            kick = env(np.sin(2 * np.pi * np.cumsum(fk) / SR), 0.001, 0.12) * 0.9
            out[s:s + len(kick)] += kick
        pad_t = t(4 * beat)
        pad = sum(np.sin(2 * np.pi * midi(r + 24 + iv) * pad_t) for iv in (0, 7, 12)) * 0.05
        s = int(bar * 4 * beat * SR)
        out[s:s + len(pad)] += pad * np.sin(np.pi * pad_t / pad_t[-1])
    tail = out[total:]
    out = out[:total]
    out[: len(tail)] += tail
    return out


if __name__ == "__main__":
    save("sfx/pop.wav", pop())
    save("sfx/tick.wav", tick(), 0.6)
    save("sfx/ding.wav", ding(), 0.6)
    save("sfx/whoosh.wav", whoosh(), 0.5)
    save("sfx/thud.wav", thud())
    save("sfx/stamp.wav", stamp())
    save("sfx/key.wav", type_key(), 0.4)
    save("sfx/success.wav", success(), 0.6)
    save("music/marimba-loop.wav", music(), 0.5)
    save("sfx/swoosh.wav", swoosh(), 0.5)
    save("sfx/boing.wav", boing(), 0.6)
    save("sfx/click.wav", click(), 0.5)
    save("sfx/riser.wav", riser(), 0.5)
    save("music/pluck-loop.wav", pluck_loop(), 0.5)
    save("music/pulse-loop.wav", pulse_loop(), 0.5)
