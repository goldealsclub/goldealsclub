#!/usr/bin/env python3
"""Musique de la « pépite du jour » (17/12/2026, 2e version) : deep house élégante, composée
ici (aucun droit d'auteur tiers), à 120 BPM sur 4 mesures = 8,0 s, exactement la durée de la
vidéo (240 images à 30 i/s) : la vidéo boucle en rythme sur TikTok et Reels.

Accords de piano électrique (La m9, Ré m9, Fa maj9, Mi m7) joués en contretemps, nappe douce,
basse ronde, kick feutré, clap sur 2 et 4 avec un peu d'espace, shaker en doubles croches
légèrement swingué. Effet de pompe discret du kick.

Usage : python3 remotion/scripts/audio/pepite-beat.py /tmp/pepite-beat.wav
Puis : ffmpeg -i /tmp/pepite-beat.wav -codec:a libmp3lame -b:a 192k remotion/public/audio/pepite-beat.mp3
"""
import sys
import wave
import numpy as np
from scipy.signal import butter, lfilter

SR = 44100
BPM = 120
BEAT = 60 / BPM
BARS = 4
N = int(round(BARS * 4 * BEAT * SR))
S16 = BEAT / 4
SWING = 0.12 * S16  # retard des doubles croches paires
rng = np.random.default_rng(2026)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def filt(x, kind, cutoff, order=2):
    b, a = butter(order, np.array(cutoff) / (SR / 2), btype=kind)
    return lfilter(b, a, x)


def place(buf, sig, start, gain=1.0):
    i = int(round(start * SR))
    if i >= len(buf):
        return
    j = min(len(buf), i + len(sig))
    buf[i:j] += gain * sig[: j - i]


def adsr(n, a, d, s, r_start, r):
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-6), s + (1 - s) * np.exp(-(t - a) / d))
    rel = t > r_start
    e[rel] *= np.exp(-(t[rel] - r_start) / r)
    return e


def kick():
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    f = 48 + 42 * np.exp(-t / 0.03)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.28)
    click = filt(rng.standard_normal(n), "bandpass", [1500, 5000]) * np.exp(-t / 0.003) * 0.12
    return np.tanh(1.2 * (body + click))


def clap():
    n = int(0.6 * SR)
    t = np.arange(n) / SR
    noise = filt(rng.standard_normal(n), "bandpass", [1100, 4200])
    e = np.zeros(n)
    for k, d in enumerate((0.0, 0.009, 0.018)):
        i = int(d * SR)
        e[i:] += np.exp(-t[: n - i] / (0.01 if k < 2 else 0.09))
    dry = noise * e
    room = np.zeros(n)
    for d, g in ((0.031, 0.35), (0.047, 0.25), (0.071, 0.18), (0.103, 0.1)):  # petite pièce
        i = int(d * SR)
        room[i:] += g * dry[: n - i]
    return (dry + filt(room, "lowpass", 5000)) * 0.32


def shaker(gain):
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    x = filt(rng.standard_normal(n), "bandpass", [6000, 14000])
    e = np.minimum(t / 0.006, 1) * np.exp(-t / 0.03)
    return x * e * gain


def epiano(freq, dur):
    """Piano électrique (façon Rhodes) : fondamentale, harmonique 2 qui s'éteint, « tine » brève, trémolo."""
    n = int((dur + 0.6) * SR)
    t = np.arange(n) / SR
    x = (np.sin(2 * np.pi * freq * t)
         + 0.35 * np.sin(2 * np.pi * 2 * freq * t) * np.exp(-t / 0.35)
         + 0.12 * np.sin(2 * np.pi * 7.1 * freq * t) * np.exp(-t / 0.03))
    x *= 1 + 0.12 * np.sin(2 * np.pi * 4.5 * t)
    return x * adsr(n, 0.004, 0.5, 0.35, dur, 0.18)


def pad(freq, dur):
    n = int((dur + 0.5) * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * freq * 1.003 * t) + 0.15 * np.sin(2 * np.pi * 2 * freq * t)
    return filt(x, "lowpass", 1800) * adsr(n, 0.5, 1.0, 0.8, dur, 0.4)


def bass(freq, dur):
    n = int((dur + 0.05) * SR)
    t = np.arange(n) / SR
    x = np.tanh(1.8 * np.sin(2 * np.pi * freq * t)) * adsr(n, 0.006, 0.25, 0.6, dur, 0.04)
    return filt(x, "lowpass", 260)


# Accords (MIDI) : La m9, Ré m9, Fa maj9, Mi m7 — racine de basse en 1er.
PROG = [
    (33, [57, 60, 64, 67, 71]),
    (38, [57, 60, 62, 65, 69]),
    (29, [57, 60, 64, 65, 67]),
    (28, [55, 59, 62, 64, 67]),
]

drums = np.zeros(N)
keys = np.zeros(N)
low = np.zeros(N)
kicks = []

for bar in range(BARS):
    root, chord = PROG[bar]
    t0 = bar * 4 * BEAT
    for b in range(4):
        tb = t0 + b * BEAT
        kicks.append(tb)
        place(drums, kick(), tb, 0.8)
        if b in (1, 3):
            place(drums, clap(), tb, 1.0)
        for s in range(4):
            ts = tb + s * S16 + (SWING if s % 2 else 0)
            place(drums, shaker(0.22 if s == 2 else 0.12), ts)
    # Piano électrique en contretemps (motif deep house), voix douce.
    for s16, longueur in ((2, 2), (6, 3), (11, 2), (14, 2)):
        for i, m in enumerate(chord):
            place(keys, epiano(hz(m), longueur * S16), t0 + s16 * S16 + i * 0.004, 0.2)
    # Nappe sur toute la mesure.
    for m in chord[:3]:
        place(keys, pad(hz(m - 12), 4 * BEAT - 0.1), t0, 0.08)
    # Basse : sur le 1 (un poil en retard), puis contretemps.
    for s16, longueur in ((0.25, 2.5), (6, 1.5), (10, 1.5), (14, 1.5)):
        place(low, bass(hz(root + 12), longueur * S16), t0 + s16 * S16, 0.35)

side = np.ones(N)
for k in kicks:
    i = int(k * SR)
    seg = np.arange(N - i) / SR
    side[i:] = np.minimum(side[i:], 1 - 0.35 * np.exp(-seg / 0.12))

# Stéréo : piano légèrement élargi (retard de 11 ms à droite), le reste au centre.
d = int(0.011 * SR)
k_l = keys * side
k_r = np.concatenate([np.zeros(d), k_l[:-d]])
centre = drums + low * side
st = np.stack([centre + k_l, centre + k_r], axis=1)
fade = int(0.015 * SR)
st[-fade:] *= np.linspace(1, 0, fade)[:, None]
st = np.tanh(1.1 * st)
st /= np.max(np.abs(st)) / 0.89

out = sys.argv[1] if len(sys.argv) > 1 else "pepite-beat.wav"
with wave.open(out, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((st * 32767).astype(np.int16).tobytes())
print(f"{out} : {N / SR:.2f} s, {BPM} BPM")
