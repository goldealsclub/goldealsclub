"""
Maquettes sonores des deux épisodes des soldes (aperçus avant les rendus définitifs).
Musiques et bruitages Pixabay (licence Pixabay, sans Content ID), voix Gemini.
Sorties (dérivées, jamais les fichiers d'origine) : maquettes musicales A et B, échantillons de voix,
pistes son de l'aperçu du raccord. Lit apercus/commande.json.
"""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, lfilter, lfilter_zi
import soundfile as sf

SR = 44100
OUT = os.environ.get("OUT", "sortie-apercus"); os.makedirs(OUT, exist_ok=True)
TMP = "/tmp/maq"; os.makedirs(TMP, exist_ok=True)
cmd = json.load(open("apercus/commande.json"))
journal = []
def log(s): print(s); journal.append(s)

def telecharge(url, nom):
    f = os.path.join(TMP, nom)
    if not os.path.exists(f):
        subprocess.run(["curl", "-sSfL", "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
                        "-e", "https://pixabay.com/", "-o", f, url], check=True)
    return f

def charge(f):
    w = f + ".wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f, "-ac", "2", "-ar", str(SR), w], check=True)
    x, _ = sf.read(w, dtype="float32")
    return x

def debut_net(x, seuil=0.02):
    a = np.abs(x).max(axis=1); i = np.argmax(a > seuil * a.max()) if a.max() > 0 else 0
    return x[max(0, i - 40):]

def battements(f):
    try:
        r = subprocess.run(["aubio", "beat", f + ".wav"], capture_output=True, text=True, timeout=120)
        if not r.stdout.strip(): log(f"aubio : {r.stderr.strip()[:200]}")
        return [float(v) for v in r.stdout.split() if v.replace(".", "").isdigit()]
    except Exception as e:
        log(f"aubio indisponible : {e}"); return []

def fenetre_energique(x, duree):
    e = np.sqrt(np.convolve((x ** 2).mean(axis=1), np.ones(SR) / SR, mode="same"))
    n = int(duree * SR); c = np.cumsum(e)
    s = c[n:] - c[:-n]; return int(np.argmax(s)) / SR if len(s) else 0.0

def automatise(x, points):
    """points : [(t, coupure Hz, gain dB)] → filtre passe-bas et volume interpolés au fil du temps."""
    t = np.array([p[0] for p in points]); fc = np.array([p[1] for p in points]); g = np.array([p[2] for p in points])
    y = np.zeros_like(x); B = 512; zi = None
    for i in range(0, len(x), B):
        tt = (i + B / 2) / SR
        c = float(np.interp(tt, t, fc))
        b, a = butter(2, min(0.99, c / (SR / 2)))
        if zi is None: zi = np.stack([lfilter_zi(b, a) * x[0, k] for k in range(2)])
        for k in range(2):
            y[i:i + B, k], zi[k] = lfilter(b, a, x[i:i + B, k], zi=zi[k])
    tg = np.arange(len(x)) / SR
    return y * (10 ** (np.interp(tg, t, g) / 20))[:, None].astype("float32")

def place(piste, son, t, db):
    i = int(t * SR); j = min(len(piste), i + len(son))
    if i < len(piste): piste[i:j] += son[: j - i] * (10 ** (db / 20))

def duck(piste_musique, voix_spans, db=-8, rampe=0.12):
    tg = np.arange(len(piste_musique)) / SR; g = np.zeros_like(tg)
    for a, b in voix_spans:
        g = np.minimum(g, np.interp(tg, [a - rampe, a, b, b + rampe], [0, db, db, 0], left=0, right=0))
    return piste_musique * (10 ** (g / 20))[:, None]

def ecrit(x, nom, lufs=-16):
    w = os.path.join(TMP, nom + ".wav"); sf.write(w, np.clip(x, -1, 1), SR)
    ext = nom.split(".")[-1] if "." in nom else "mp3"
    sortie = os.path.join(OUT, nom if "." in nom else nom + ".mp3")
    # gain fixe (pas de compression) : la montée de l'épisode 1 et ses silences sont gardés
    m = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", w, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    mesure = float(m.split("Integrated loudness:")[1].split("I:")[1].split("LUFS")[0]) if "Integrated loudness:" in m else lufs
    gain = max(-20.0, min(20.0, lufs - mesure))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", w, "-af", f"volume={gain:.2f}dB,alimiter=limit=0.89:level=false", "-ar", str(SR)] +
                   (["-b:a", "192k"] if sortie.endswith(".mp3") else []) + [sortie], check=True)
    log(f"→ {os.path.basename(sortie)} ({len(x) / SR:.1f} s)")

# ── bruitages ──
S = {k: debut_net(charge(telecharge(u, f"sfx-{k}.mp3"))) for k, u in cmd["bruitages"].items()}
for k in ("ding", "whoosh"):
    S[k] = debut_net(charge(f"remotion/public/audio/{k}.mp3"))
def court(k, d):  # extrait court d'un bruitage, avec fondu de sortie
    s = S[k][: int(d * SR)].copy(); n = min(len(s), int(0.08 * SR)); s[-n:] *= np.linspace(1, 0, n)[:, None]; return s

E1, E2 = cmd["duree_e1"], cmd["duree_e2"]
def bruitages_e1(p):
    for t in (0.40, 0.60, 0.73, 0.93): place(p, court("interrupteur", 0.35), t, -14)
    for t in (3.80, 4.20, 4.53, 4.80, 5.03): place(p, court("page", 0.5), t, -12)
    place(p, court("tampon", 0.6), 5.97, -8)
    for t in (7.00, 7.27, 7.53, 7.80): place(p, court("mecanique", 0.25), t, -10)
    for t in (9.77, 10.50, 11.23, 11.97): place(p, court("interrupteur", 0.35), t, -9)
    place(p, court("store", 1.1), 14.30, -8)
    place(p, court("tampon", 0.4), 15.33, -12)
    place(p, court("page", 0.4), 15.67, -10)
def bruitages_e2(p):
    place(p, S["clochette"], 0.05, -4)
    place(p, court("page", 0.35), 0.20, -16)
    place(p, court("store_haut", 0.9), 0.38, -6)
    place(p, court("whoosh", 0.6), 1.00, -10)
    place(p, court("ding", 0.8), 1.60, -9)
    for t in (4.5, 14.1, 24.5): place(p, court("whoosh", 0.6), t - 0.2, -9)
    for t in (7.7, 17.3, 20.5): place(p, court("store", 0.5), t - 0.2, -12)
    place(p, court("page", 0.5), 10.8, -8)
    for t in (5.5, 8.7, 11.9, 15.1, 18.3): place(p, court("ding", 0.8), t, -9); place(p, court("tampon", 0.4), t + 0.2, -13)
    place(p, S["clochette"], 28.0, -10)

# ── voix ──
def take(nom):
    f = os.path.join("voix-precedentes", nom)
    return debut_net(charge(f)) if os.path.exists(f) else None
def coupe_phrase(x):
    """Coupe une prise de deux phrases au plus long silence du milieu."""
    a = np.abs(x).mean(axis=1); fen = int(0.02 * SR)
    r = np.array([a[i:i + fen].mean() for i in range(0, len(a) - fen, fen)])
    calme = r < 0.06 * r.max(); best, bi, n, i0 = 0, len(r) // 2, 0, 0
    for i, c in enumerate(calme):
        if c: n += 1
        else:
            if n > best and 0.3 * len(r) < i < 0.75 * len(r): best, bi = n, i - n // 2
            n = 0
    k = bi * fen; return x[:k], debut_net(x[k:])
for v in ("A", "B"):
    morceaux = [take(f"voix-{v}-{r}.mp3") for r in ("e1-debut", "e1-fin", "e2-debut")]
    if all(m is not None for m in morceaux):
        pause = np.zeros((int(0.9 * SR), 2), "float32")
        ecrit(np.concatenate([morceaux[0], pause, morceaux[1], pause, morceaux[2]]), f"voix-{v}-echantillon", lufs=-16)

# ── maquettes musicales et aperçu du raccord ──
analyse = {}
for m in cmd["musiques"]:
    f = telecharge(m["mp3"], f"musique-{m['id']}.mp3"); x = charge(f)
    bt = battements(f); d = len(x) / SR
    deb1 = bt[0] if bt else 0.0
    w = fenetre_energique(x, E2); deb2 = min(bt, key=lambda b: abs(b - w)) if bt else w
    deb2 = min(deb2, max(0, d - E2 - 0.5))
    tempo = 60 / np.median(np.diff(bt)) if len(bt) > 4 else None
    analyse[m["id"]] = dict(titre=m["titre"], duree=round(d, 1), tempo=round(tempo, 1) if tempo else None, debut_e1=round(deb1, 2), debut_e2=round(deb2, 2))
    log(f"{m['id']} {m['titre']} : {d:.1f} s, tempo {tempo and round(tempo)} BPM, épisode 1 dès {deb1:.2f} s, épisode 2 dès {deb2:.2f} s")
    e1 = x[int(deb1 * SR): int((deb1 + E1) * SR)]
    e1 = automatise(e1, [(0, 520, -17), (0.9, 700, -15), (3.3, 1150, -12), (6.7, 1700, -10), (9.2, 2500, -8), (12.4, 4200, -6),
                         (14.2, 4200, -6), (15.1, 850, -9), (16.8, 850, -9), (E1, 850, -40)])
    e2 = x[int(deb2 * SR): int((deb2 + E2) * SR)]
    e2 = automatise(e2, [(0, 850, -10), (0.38, 850, -10), (0.62, 16000, -2), (E2 - 1.6, 16000, -2), (E2, 16000, -36)])
    p1 = e1.copy(); bruitages_e1(p1)
    p2 = e2.copy(); bruitages_e2(p2)
    ecrit(np.concatenate([p1, np.zeros((int(1.2 * SR), 2), "float32"), p2]), f"musique-{m['id']}-maquette")
    # piste son de l'aperçu du raccord : fin de l'épisode 1 puis début de l'épisode 2, avec la voix A
    r = cmd["raccord"]; va = take("voix-A-e1-fin.mp3"); vb = take("voix-A-e2-debut.mp3")
    q1 = e1.copy(); q2 = e2.copy()
    spans1, spans2 = [], []
    if va is not None:
        _, alerte = coupe_phrase(va); t = r["voix_e1"]; spans1.append((t, t + len(alerte) / SR))
        q1 = duck(q1, spans1); bruitages_e1(q1); place(q1, alerte, t, 0)
    else: bruitages_e1(q1)
    if vb is not None:
        t = r["voix_e2"]; spans2.append((t, t + len(vb) / SR)); q2 = duck(q2, spans2); bruitages_e2(q2); place(q2, vb, t, 0)
    else: bruitages_e2(q2)
    a1 = q1[int(r["e1_de"] * SR): int(E1 * SR)]; a2 = q2[: int(r["e2_jusqua"] * SR)]
    ecrit(np.concatenate([a1, a2]), f"raccord-son-{m['id']}.wav", lufs=-16)

json.dump(analyse, open(os.path.join(OUT, "analyse-musiques.json"), "w"), ensure_ascii=False, indent=1)
open(os.path.join(OUT, "journal-maquettes.txt"), "w").write("\n".join(journal) + "\n")
