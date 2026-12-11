#!/usr/bin/env python3
"""Musique de Noël de la pub Goldeals Club : arrangement original de « Jingle Bells ».

La mélodie (James Lord Pierpont, 1857) est dans le domaine public ; l'enregistrement est
entièrement synthétisé ici (glockenspiel, grelots, basse, nappe, rythmique hip-hop en
demi-tempo) : aucun morceau ni échantillon tiers, donc utilisable sans réserve dans les
publicités Meta et TikTok.

Usage : python3 scripts/promo/musique-noel.py sortie.wav [--duree=26]
"""
import sys, wave
import numpy as np

SR = 44100
BPM = 160
BEAT = 60 / BPM
BAR = 4 * BEAT
rng = np.random.default_rng(1857)

def arg(k, d):
    for a in sys.argv[1:]:
        if a.startswith(f"--{k}="):
            return a.split("=", 1)[1]
    return d

OUT = next((a for a in sys.argv[1:] if not a.startswith("--")), "musique-noel.wav")
DUREE = float(arg("duree", 26))
N = int((DUREE + 2.5) * SR)
L = np.zeros(N); R = np.zeros(N)

NOTE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
def hz(name):  # « E5 », « F#3 »
    n, octave = name[:-1], int(name[-1])
    semi = NOTE[n[0]] + (1 if "#" in n else 0) - (1 if "b" in n[1:] else 0)
    return 440 * 2 ** ((semi + 12 * (octave + 1) - 69) / 12)

def env(n, a, d, s=0.0, rel=None):
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    if rel:
        k = int(rel * SR)
        if k < n:
            e[-k:] *= np.linspace(1, 0, k)
    return e

def add(sig, start, gain=1.0, pan=0.0):
    i = int(start * SR)
    if i >= N:
        return
    sig = sig[: N - i]
    L[i:i + len(sig)] += sig * gain * np.sqrt(0.5 * (1 - pan))
    R[i:i + len(sig)] += sig * gain * np.sqrt(0.5 * (1 + pan))

def onepole_lp(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x); acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y

def hp(x, fc):
    return x - onepole_lp(x, fc)

# ---------- Instruments ----------
def glock(f, dur=1.6):
    n = int(dur * SR); t = np.arange(n) / SR
    parts = [(1, 1.0, 1.4), (2.756, 0.35, 0.55), (5.404, 0.16, 0.25), (8.933, 0.06, 0.12)]
    s = sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f * r * t) for r, a, d in parts)
    return s * env(n, 0.002, 10)

def bass(f, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)
    return np.tanh(1.6 * s * env(n, 0.006, 0.5, 0.55, rel=0.06)) * 0.8

def pad(freqs, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    s = np.zeros(n)
    for f in freqs:
        for det in (-0.004, 0.0, 0.004):
            ph = (f * (1 + det) * t) % 1.0
            s += 2 * ph - 1  # dent de scie
    s = onepole_lp(onepole_lp(s / (3 * len(freqs)), 1400), 1400)
    a = np.minimum(1, t / 0.25) * np.minimum(1, (dur - t) / 0.3)
    return s * a

def kick():
    n = int(0.42 * SR); t = np.arange(n) / SR
    f = 45 + 105 * np.exp(-t / 0.035)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t / 0.16) + 0.3 * np.exp(-t / 0.004) * rng.standard_normal(n) * 0.2

def snare():
    n = int(0.3 * SR); t = np.arange(n) / SR
    noise = hp(onepole_lp(rng.standard_normal(n), 7000), 900) * np.exp(-t / 0.11)
    tone = np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.05)
    return 0.8 * noise + 0.5 * tone

def hat(open_=False):
    n = int((0.18 if open_ else 0.05) * SR); t = np.arange(n) / SR
    return hp(rng.standard_normal(n), 7000) * np.exp(-t / (0.06 if open_ else 0.014)) * 0.6

def sleigh():
    n = int(0.16 * SR); t = np.arange(n) / SR
    s = hp(rng.standard_normal(n), 5000) * np.exp(-t / 0.05) * 0.5
    for _ in range(5):
        f = rng.uniform(5200, 9800); d = rng.uniform(0.0, 0.025)
        k = int(d * SR)
        ping = np.sin(2 * np.pi * f * t[: n - k]) * np.exp(-t[: n - k] / 0.03)
        s[k:] += 0.35 * ping
    return s

# ---------- Partition (refrain de « Jingle Bells », do majeur, une ligne = une mesure) ----------
MELODIE = [
    [("E5", 1), ("E5", 1), ("E5", 2)], [("E5", 1), ("E5", 1), ("E5", 2)],
    [("E5", 1), ("G5", 1), ("C5", 1.5), ("D5", 0.5)], [("E5", 4)],
    [("F5", 1), ("F5", 1), ("F5", 1.5), ("F5", 0.5)], [("F5", 1), ("E5", 1), ("E5", 1), ("E5", 0.5), ("E5", 0.5)],
    [("E5", 1), ("D5", 1), ("D5", 1), ("E5", 1)], [("D5", 2), ("G5", 2)],
    [("E5", 1), ("E5", 1), ("E5", 2)], [("E5", 1), ("E5", 1), ("E5", 2)],
    [("E5", 1), ("G5", 1), ("C5", 1.5), ("D5", 0.5)], [("E5", 4)],
    [("F5", 1), ("F5", 1), ("F5", 1), ("F5", 1)], [("F5", 1), ("E5", 1), ("E5", 1), ("E5", 0.5), ("E5", 0.5)],
    [("G5", 1), ("G5", 1), ("F5", 1), ("D5", 1)], [("C5", 4)],
]
ACCORDS = ["C", "C", "C", "C", "F", "C", "D7", "G", "C", "C", "C", "C", "F", "C", "G7", "C"]
VOIX = {"C": ["C4", "E4", "G4"], "F": ["F3", "A3", "C4"], "G": ["G3", "B3", "D4"], "D7": ["D4", "F#4", "A3", "C4"], "G7": ["G3", "B3", "F4"]}
BASSE = {"C": "C2", "F": "F2", "G": "G2", "D7": "D2", "G7": "G2"}

intro = BAR  # une mesure de grelots et rythmique avant la mélodie
mesures = 1 + len(MELODIE)

# Rythmique hip-hop en demi-tempo : grosse caisse sur 1 et le « et » de 2, caisse claire sur 3.
for m in range(mesures):
    t0 = m * BAR
    add(kick(), t0, 0.9)
    if m > 0:
        add(kick(), t0 + 1.5 * BEAT, 0.6)
        add(snare(), t0 + 2 * BEAT, 0.55, -0.05)
    for b in range(4):
        add(hat(open_=(b == 3 and m % 2 == 1)), t0 + b * BEAT + 0.5 * BEAT, 0.2, -0.35)
    for k in range(8):  # grelots sur les croches, accent sur les temps
        add(sleigh(), t0 + k * BEAT / 2, 0.26 if k % 2 == 0 else 0.14, 0.4)

for m, (mel, acc) in enumerate(zip(MELODIE, ACCORDS)):
    t0 = intro + m * BAR
    t = t0
    for note, d in mel:
        add(glock(hz(note)), t, 0.5, 0.1)
        add(glock(hz(note) * 2, 0.6), t, 0.08, -0.2)  # brillance à l'octave
        t += d * BEAT
    add(pad([hz(n) for n in VOIX[acc]], BAR + 0.05), t0, 0.16, -0.1)
    add(bass(hz(BASSE[acc]), 2 * BEAT), t0, 0.55)
    add(bass(hz(BASSE[acc]), 2 * BEAT), t0 + 2 * BEAT, 0.5)
add(pad([hz(n) for n in VOIX["C"]], BAR), 0, 0.12)  # nappe d'intro

# Réverbération légère (réponse impulsionnelle de bruit décroissant), mixée à 18 %.
ir_n = int(1.1 * SR)
ir = rng.standard_normal(ir_n) * np.exp(-np.arange(ir_n) / SR / 0.35)
ir = onepole_lp(ir, 5000); ir /= np.sqrt(np.sum(ir ** 2))
def reverb(x):
    size = 1 << int(np.ceil(np.log2(len(x) + ir_n)))
    y = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x)]
    return x + 0.18 * y
L, R = reverb(L), reverb(R)

# Fin : fondu sur les deux dernières secondes, puis normalisation à -1 dBFS.
fin = int(DUREE * SR)
L, R = L[:fin].copy(), R[:fin].copy()
f = int(2.0 * SR)
L[-f:] *= np.linspace(1, 0, f); R[-f:] *= np.linspace(1, 0, f)
peak = max(np.max(np.abs(L)), np.max(np.abs(R)))
gain = 10 ** (-1 / 20) / peak
pcm = (np.stack([L, R], axis=1) * gain * 32767).astype("<i2")
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print(f"Musique de Noël : {OUT} ({DUREE:.1f} s, {BPM} BPM, {mesures} mesures)")
