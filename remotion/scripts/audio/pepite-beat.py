#!/usr/bin/env python3
"""Musique de la « pépite du jour » (17/12/2026) : boucle électro rythmée, composée ici
(aucun droit d'auteur tiers), à 128 BPM sur 4 mesures, soit exactement la durée de la vidéo
(7,5 s, 225 images à 30 i/s) : la vidéo boucle sans à-coup sur TikTok et Reels.

Kick à chaque temps, clap sur 2 et 4, charleston sur les contretemps, basse « house » en
contretemps, accords (La m, Fa, Do, Sol) en stabs, arpège dans les deux dernières mesures,
impact au départ. Effet « pompe » (sidechain) du kick sur le reste.

Usage : python3 remotion/scripts/audio/pepite-beat.py remotion/public/audio/pepite-beat.wav
Puis : ffmpeg -i pepite-beat.wav -codec:a libmp3lame -b:a 192k pepite-beat.mp3
"""
import sys
import wave
import numpy as np
from scipy.signal import butter, lfilter

SR = 44100
BPM = 128
BEAT = 60 / BPM
BARS = 4
N = int(round(BARS * 4 * BEAT * SR))
rng = np.random.default_rng(1906)
t_all = np.arange(N) / SR


def note_hz(n):  # n = numéro MIDI
    return 440.0 * 2 ** ((n - 69) / 12)


def place(buf, sig, start_s, gain=1.0):
    i = int(round(start_s * SR))
    if i >= len(buf):
        return
    j = min(len(buf), i + len(sig))
    buf[i:j] += gain * sig[: j - i]


def filt(x, kind, cutoff, order=2):
    b, a = butter(order, np.array(cutoff) / (SR / 2), btype=kind)
    return lfilter(b, a, x)


def env(n, attack, decay):
    t = np.arange(n) / SR
    e = np.exp(-t / decay)
    a = int(attack * SR)
    if a > 0:
        e[:a] *= np.linspace(0, 1, a)
    return e


def kick():
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    f = 45 + 95 * np.exp(-t / 0.035)
    phase = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(phase) * np.exp(-t / 0.22)
    click = filt(rng.standard_normal(n), "highpass", 3000) * np.exp(-t / 0.004) * 0.3
    return np.tanh(1.6 * (body + click))


def clap():
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    noise = filt(rng.standard_normal(n), "bandpass", [900, 3500])
    e = np.zeros(n)
    for d in (0.0, 0.011, 0.022):  # trois claquements rapprochés
        k = int(d * SR)
        e[k:] += np.exp(-(t[: n - k]) / (0.012 if d < 0.02 else 0.13))
    return noise * e * 0.55


def hat(decay):
    n = int(0.2 * SR)
    t = np.arange(n) / SR
    return filt(rng.standard_normal(n), "highpass", 7000) * np.exp(-t / decay) * 0.35


def saw(freq, n, detune=0.0):
    t = np.arange(n) / SR
    ph = (t * freq * (1 + detune)) % 1.0
    return 2 * ph - 1


def bass_note(freq, dur):
    n = int(dur * SR)
    x = 0.6 * saw(freq, n) + 0.4 * np.sin(2 * np.pi * freq * np.arange(n) / SR)
    x = filt(x, "lowpass", 420)
    return x * env(n, 0.004, 0.16)


def stab(freqs, dur):
    n = int(dur * SR)
    x = np.zeros(n)
    for f in freqs:
        for d in (-0.009, 0.0, 0.011):  # « supersaw » : 3 scies légèrement désaccordées
            x += saw(f, n, d)
    x = filt(x / (3 * len(freqs)), "lowpass", 2600)
    return x * env(n, 0.003, 0.14)


def pluck(freq, dur):
    n = int(dur * SR)
    x = 0.7 * saw(freq, n) + 0.3 * np.sign(np.sin(2 * np.pi * freq * np.arange(n) / SR))
    x = filt(x, "lowpass", 3200)
    return x * env(n, 0.002, 0.09)


def impact():
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    crash = filt(rng.standard_normal(n), "highpass", 4500) * np.exp(-t / 0.55) * 0.35
    boom = np.sin(2 * np.pi * (38 + 40 * np.exp(-t / 0.08)) * t) * np.exp(-t / 0.5) * 0.7
    return crash + boom


drums = np.zeros(N)
music = np.zeros(N)
kick_times = []

# Accords par mesure : La mineur, Fa, Do, Sol (racine de basse en MIDI, notes du stab).
PROG = [(33, [57, 60, 64]), (29, [53, 57, 60]), (36, [60, 64, 67]), (31, [55, 59, 62])]
S16 = BEAT / 4

for bar in range(BARS):
    root, chord = PROG[bar]
    for beat in range(4):
        tb = (bar * 4 + beat) * BEAT
        kick_times.append(tb)
        place(drums, kick(), tb, 1.0)
        if beat in (1, 3):
            place(drums, clap(), tb, 0.9)
        place(drums, hat(0.03), tb + 2 * S16, 1.0)            # contretemps
        place(drums, hat(0.015), tb + 3 * S16, 0.45)          # double-croche fantôme
        place(music, bass_note(note_hz(root + 12), BEAT * 0.45), tb + 2 * S16, 0.55)  # basse house
    for s in (3, 6, 10, 14):  # stabs syncopés
        place(music, stab([note_hz(n) for n in chord], S16 * 1.6), bar * 4 * BEAT + s * S16, 0.42)
    if bar >= 2:  # arpège qui monte l'énergie sur les deux dernières mesures
        arp = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[1] + 12]
        for s in range(16):
            place(music, pluck(note_hz(arp[s % 4]), S16 * 0.9), bar * 4 * BEAT + s * S16, 0.2)

place(music, impact(), 0.0, 0.8)

# Effet de pompe : le reste s'efface brièvement sous chaque kick.
side = np.ones(N)
for k in kick_times:
    i = int(k * SR)
    seg = np.arange(N - i) / SR
    side[i:] = np.minimum(side[i:], 1 - 0.6 * np.exp(-seg / 0.09))

mix = drums + music * side
# Fondu très court en fin de boucle (pas de clic au bouclage).
fade = int(0.02 * SR)
mix[-fade:] *= np.linspace(1, 0, fade)
mix = np.tanh(1.3 * mix)
mix /= np.max(np.abs(mix)) / 0.89

# Stéréo légère : stabs et arpège un peu élargis (retard de 8 ms sur la droite).
d = int(0.008 * SR)
wide = music * side
right = drums + np.concatenate([np.zeros(d), wide[:-d]])
left = drums + wide
st = np.stack([left, right], axis=1)
st = np.tanh(1.3 * st)
st /= np.max(np.abs(st)) / 0.89

out = sys.argv[1] if len(sys.argv) > 1 else "pepite-beat.wav"
with wave.open(out, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((st * 32767).astype(np.int16).tobytes())
print(f"{out} : {N / SR:.2f} s, {BPM} BPM")
