"""
Musiques de la « pépite du jour » (17/12/2026) : vrais instruments échantillonnés
(banque GeneralUser GS, libre d'usage commercial), et non plus des sons synthétisés.

Deux ambiances, 120 BPM, 4 mesures = 8,0 s (la vidéo boucle en rythme) :
  - house : house chic de défilé / boutique (piano house, basse, kick 909, clap, charleston) ;
  - piano : piano élégant façon publicité de luxe (arpèges, cordes, pulsation douce).
Les coupes de la vidéo tombent sur les temps 2, 6 et 9 (images 30, 90 et 135).

Usage : python3 pepite-music.py <GeneralUser-GS.sf2> <dossier de sortie>
  → pepite-house.wav et pepite-piano.wav (puis mp3 avec ffmpeg)
"""
import sys
import numpy as np
import tinysoundfont

SR = 44100
BPM = 120
BEAT = 60 / BPM
S16 = BEAT / 4
BARS = 4
DUREE = BARS * 4 * BEAT  # 8,0 s
QUEUE = 2.5  # traîne de réverbération, recollée au début pour une boucle sans couture

SF2, SORTIE = sys.argv[1], sys.argv[2]


def note_name(n):
    noms = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
    base, alt, octv = n[0], n[1:-1], int(n[-1])
    return 12 * (octv + 1) + noms[base] + (1 if alt == "#" else -1 if alt == "b" else 0)


def rendre(evenements, bank, preset, drums=False, gain=1.0):
    """evenements : liste (temps_s, note_midi, vélocité, durée_s). Retourne un tableau (n, 2)."""
    synth = tinysoundfont.Synth(samplerate=SR)
    sfid = synth.sfload(SF2)
    synth.program_select(0, sfid, bank, preset, is_drums=drums)
    tl = []
    for t, n, v, d in evenements:
        tl.append((t, 1, n, v))
        tl.append((t + d, 0, n, 0))
    tl.sort(key=lambda e: (e[0], e[1]))
    total = int((DUREE + QUEUE) * SR)
    out = np.zeros((total, 2), np.float32)
    pos = 0
    for t, on, n, v in tl:
        cible = min(total, int(t * SR))
        if cible > pos:
            out[pos:cible] = np.frombuffer(synth.generate(cible - pos), np.float32).reshape(-1, 2)
            pos = cible
        if on:
            synth.noteon(0, n, int(v))
        else:
            synth.noteoff(0, n)
    if pos < total:
        out[pos:] = np.frombuffer(synth.generate(total - pos), np.float32).reshape(-1, 2)
    return out * gain


def reverb(x, duree=1.8, pre=0.012, seed=1):
    rng = np.random.default_rng(seed)
    n = int(duree * SR)
    t = np.arange(n) / SR
    env = np.exp(-t * 6.9 / duree)
    ir = np.zeros((n, 2), np.float32)
    for c in range(2):
        ir[:, c] = rng.standard_normal(n) * env
    ir[: int(pre * SR)] = 0
    # passe-bas sur l'IR (moyenne glissante) pour une réverbération douce, pas métallique
    ker = np.ones(12) / 12
    for c in range(2):
        ir[:, c] = np.convolve(ir[:, c], ker, mode="same")
    ir /= np.sqrt((ir ** 2).sum(axis=0, keepdims=True)) + 1e-9
    out = np.zeros_like(x)
    m = len(x) + n
    L = 1 << (m - 1).bit_length()
    for c in range(2):
        X = np.fft.rfft(x[:, c], L)
        H = np.fft.rfft(ir[:, c], L)
        out[:, c] = np.fft.irfft(X * H, L)[: len(x)]
    return out


def sidechain(x, kicks, profondeur=0.55, rel=0.11):
    g = np.ones(len(x), np.float32)
    t = np.arange(len(x)) / SR
    for k in kicks:
        m = t >= k
        g[m] = np.minimum(g[m], 1 - profondeur * np.exp(-(t[m] - k) / rel))
    return x * g[:, None]


def passe_haut(x, fc):
    from scipy.signal import lfilter
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.zeros_like(x)
    b0 = (1 + a) / 2
    for c in range(2):
        y[:, c] = lfilter([b0, -b0], [1, -a], x[:, c])
    return y


def boucle(x):
    """Recolle la traîne de fin au début : la musique boucle sans coupure."""
    n = int(DUREE * SR)
    y = x[:n].copy()
    queue = x[n:]
    y[: len(queue)] += queue
    return y


def master(stems, cible=0.89):
    mix = sum(stems)
    mix = np.tanh(mix * 1.1) / np.tanh(1.1)
    mix *= cible / (np.abs(mix).max() + 1e-9)
    return mix


def ecrire(nom, x):
    import wave
    x16 = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(f"{SORTIE}/{nom}", "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(x16.tobytes())


def temps(beat, s16=0):
    return beat * BEAT + s16 * S16


# ------------------------------------------------------------------ HOUSE CHIC
def house():
    # Am9 | Fmaj9 | Dm9 | E7sus4 (retour sur Am à la boucle)
    accords = [
        (["C4", "E4", "G4", "B4"], "A1"),
        (["A3", "C4", "E4", "G4"], "F1"),
        (["C4", "E4", "F4", "A4"], "D2"),
        (["D4", "E4", "A4", "B4"], "E1"),
    ]
    piano, pad, basse, kick, clap, hat, ohat, shaker, crash = ([] for _ in range(9))
    kicks = []
    for bar, (voix, b) in enumerate(accords):
        for s in (0, 3, 6, 10, 13):  # stabs syncopés, typiques du piano house
            beat = bar * 4
            t = temps(beat, s)
            vel = 96 if s in (0, 6) else 82
            for n in voix:
                piano.append((t, note_name(n), vel, S16 * 1.6))
        for n in voix:
            pad.append((temps(bar * 4), note_name(n) - 12, 60, BEAT * 4))
        rb = note_name(b)
        for s in (2, 6, 10, 14):  # basse sur les contretemps, octave en fin de mesure
            if bar == 0 and s < 8:
                continue
            note = rb + (12 if s == 14 else 0)
            basse.append((temps(bar * 4, s), note, 104, S16 * 1.7))
    for beat in range(2, 16):
        t = temps(beat)
        kick.append((t, 36, 120, 0.2)); kicks.append(t)
        if beat % 2 == 1:
            clap.append((t, 39, 100, 0.2))
        hat.append((temps(beat, 2), 42, 76, 0.08))
        if beat % 4 == 3:
            ohat.append((temps(beat, 2), 46, 58, 0.2))
    for i in range(4 * 16):
        if i >= 16:
            shaker.append((i * S16, 70, 52 if i % 2 else 38, 0.08))
    # accents sur les coupes de la vidéo (temps 2, 6, 9) et relance en fin de boucle
    crash.append((temps(2), 49, 84, 1.5))
    for beat in (6, 9):
        crash.append((temps(beat), 57, 46, 1.0))
    for s in range(8, 16):
        clap.append((temps(14, s), 39, 50 + s * 4, 0.1))

    st = {
        "piano": rendre(piano, 0, 0, gain=0.9),
        "pad": rendre(pad, 0, 89, gain=0.35),
        "basse": rendre(basse, 0, 38, gain=0.6),
        "kick": rendre(kick, 128, 25, drums=True, gain=1.0),
        "clap": rendre(clap, 128, 25, drums=True, gain=0.8),
        "hat": rendre(hat + ohat, 128, 25, drums=True, gain=1.3),
        "shaker": rendre(shaker, 128, 25, drums=True, gain=0.9),
        "crash": rendre(crash, 128, 25, drums=True, gain=0.6),
    }
    st["piano"] = sidechain(passe_haut(st["piano"], 160), kicks, 0.35)
    st["pad"] = sidechain(passe_haut(st["pad"], 200), kicks, 0.6)
    st["basse"] = sidechain(st["basse"], kicks, 0.5, 0.09)
    wet = reverb(st["piano"] * 0.22 + st["clap"] * 0.3 + st["pad"] * 0.3 + st["crash"] * 0.2)
    return boucle(master(list(st.values()) + [wet * 0.9]))


# ------------------------------------------------------------- PIANO ÉLÉGANT
def piano_elegant():
    # Am(add9) | Fmaj7 | C/E | G6 : arpèges en croches, basse en rondes, cordes à partir du temps 2
    accords = [
        (["A2", "E3"], ["C5", "E5", "A5", "B5"]),
        (["F2", "C3"], ["A4", "C5", "E5", "G5"]),
        (["E2", "C3"], ["G4", "C5", "E5", "G5"]),
        (["G2", "D3"], ["B4", "D5", "E5", "G5"]),
    ]
    piano, cordes, sub, kick, snap, shaker, crash = ([] for _ in range(7))
    kicks = []
    motif = [0, 1, 2, 3, 2, 1, 2, 3]  # croches
    for bar, (gauche, droite) in enumerate(accords):
        for n in gauche:
            piano.append((temps(bar * 4), note_name(n), 78, BEAT * 4))
        for i, idx in enumerate(motif):
            t = temps(bar * 4 + i // 2, (i % 2) * 2)
            vel = 74 if i % 2 == 0 else 62
            piano.append((t, note_name(droite[idx]), vel, BEAT * 0.9))
        if bar >= 0:
            debut = temps(2) if bar == 0 else temps(bar * 4)
            for n in droite[:3]:
                cordes.append((debut, note_name(n) - 12, 66 if bar else 52, temps(bar * 4 + 4) - debut))
        sub.append((temps(bar * 4), note_name(gauche[0]) - 12, 90, BEAT * 3.8))
    for beat in range(2, 16):
        t = temps(beat)
        if beat % 2 == 0:
            kick.append((t, 36, 100, 0.25)); kicks.append(t)
        if beat % 4 == 2:
            snap.append((t, 39, 70, 0.2))
        shaker.append((temps(beat, 2), 70, 44, 0.08))
    crash.append((temps(2), 49, 60, 2.0))
    for beat in (6, 9):
        crash.append((temps(beat), 51, 40, 1.2))

    st = {
        "piano": rendre(piano, 0, 0, gain=1.0),
        "cordes": rendre(cordes, 0, 49, gain=0.5),
        "sub": rendre(sub, 0, 38, gain=0.45),
        "kick": rendre(kick, 128, 25, drums=True, gain=0.95),
        "snap": rendre(snap, 128, 25, drums=True, gain=0.45),
        "shaker": rendre(shaker, 128, 25, drums=True, gain=0.8),
        "crash": rendre(crash, 128, 25, drums=True, gain=0.5),
    }
    st["cordes"] = sidechain(passe_haut(st["cordes"], 150), kicks, 0.3)
    st["sub"] = sidechain(st["sub"], kicks, 0.35)
    wet = reverb(st["piano"] * 0.45 + st["cordes"] * 0.5 + st["snap"] * 0.3 + st["crash"] * 0.3, duree=2.4, seed=3)
    return boucle(master(list(st.values()) + [wet]))


ecrire("pepite-house.wav", house())
ecrire("pepite-piano.wav", piano_elegant())
print("ok")
