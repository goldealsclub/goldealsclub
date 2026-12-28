"""
Sons de la campagne des soldes : analyse des musiques (rythme, intensité image par image, pour animer
les rayons et le mannequin en mesure) et mixage d'un montage décrit dans apercus/montage.json.
Musiques et bruitages Pixabay (sans Content ID), voix de la campagne. Ne dépose que des fichiers dérivés.
"""
import json, os, subprocess
import numpy as np
from scipy.signal import butter, lfilter, lfilter_zi
import soundfile as sf

SR = 44100
OUT = os.environ.get("OUT", "sortie-apercus"); os.makedirs(OUT, exist_ok=True)
TMP = "/tmp/sons"; os.makedirs(TMP, exist_ok=True)
MUSIQUES = {
    "A": "https://cdn.pixabay.com/download/audio/2021/02/07/audio_75fb7fc1d6.mp3?filename=juliush-swing-train-big-band-miller-style-2667.mp3",
    "B": "https://cdn.pixabay.com/download/audio/2026/02/02/audio_867b785d4e.mp3?filename=top_sue-rock-and-roll-478141.mp3",
}
journal = []
def log(s): print(s); journal.append(s)

def telecharge(url, nom):
    f = os.path.join(TMP, nom)
    if not os.path.exists(f):
        subprocess.run(["curl", "-sSfL", "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
                        "-e", "https://pixabay.com/", "-o", f, url], check=True)
    return f

def charge(f, filtre=None):
    w = f + (".f" if filtre else "") + ".wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f] + (["-af", filtre] if filtre else []) + ["-ac", "2", "-ar", str(SR), w], check=True)
    x, _ = sf.read(w, dtype="float32"); return x, w

def battements(wav):
    r = subprocess.run(["aubio", "beat", wav], capture_output=True, text=True, timeout=180)
    return [float(v) for v in r.stdout.split() if v.replace(".", "").isdigit()]

def attaque(x, seuil=0.05):
    a = np.abs(x).max(axis=1); return float(np.argmax(a > seuil * a.max())) / SR

cmd = json.load(open("apercus/commande.json"))

# ── analyse : départ, rythme, intensité image par image ──
if cmd.get("action") in ("voix_b", "analyse"):
    res = {}
    for k, url in MUSIQUES.items():
        x, w = charge(telecharge(url, f"m{k}.mp3"))
        bt = battements(w); t0 = attaque(x)
        rms = np.sqrt(np.convolve((x ** 2).mean(axis=1), np.ones(SR // 15) / (SR // 15), mode="same"))
        i0 = int(t0 * SR); n = int(45 * 30)
        env = [float(rms[min(len(rms) - 1, i0 + int(i * SR / 30))]) for i in range(n)]
        ref = np.percentile(env, 95) or 1
        res[k] = dict(duree=round(len(x) / SR, 2), attaque=round(t0, 3), tempo=round(60 / np.median(np.diff(bt)), 1) if len(bt) > 4 else None,
                      battements=[round(b, 3) for b in bt if b < 60], intensite=[round(min(1, v / ref), 3) for v in env])
        # la fin du morceau (pour terminer l'épisode sur sa vraie conclusion) : tous les temps, énergie des 20 dernières secondes à 30 i/s
        res[k]["battements_tout"] = [round(b, 3) for b in bt]
        dern = len(x) / SR
        res[k]["fin_rms"] = [round(float(rms[min(len(rms) - 1, int((dern - 20 + i / 30) * SR))]), 5) for i in range(600)]
        log(f"musique {k} : attaque {t0:.2f} s, tempo {res[k]['tempo']}, {len(bt)} temps")
    json.dump(res, open(os.path.join(OUT, "analyse-sons.json"), "w"))

# ── mixage d'un montage ──
def automatise(x, points):
    t = np.array([p[0] for p in points]); fc = np.array([p[1] for p in points]); g = np.array([p[2] for p in points])
    y = np.zeros_like(x); B = 512; zi = None
    for i in range(0, len(x), B):
        c = float(np.interp((i + B / 2) / SR, t, fc)); b, a = butter(2, min(0.99, c / (SR / 2)))
        if zi is None: zi = np.stack([lfilter_zi(b, a) * x[0, k] for k in range(2)])
        for k in range(2): y[i:i + B, k], zi[k] = lfilter(b, a, x[i:i + B, k], zi=zi[k])
    return y * (10 ** (np.interp(np.arange(len(x)) / SR, t, g) / 20))[:, None].astype("float32")

def place(piste, son, t, db):
    i = int(round(t * SR)); j = min(len(piste), i + len(son))
    if 0 <= i < len(piste): piste[i:j] += son[: j - i] * (10 ** (db / 20))

def mixe(m):
    D = m["duree"]; N = int(D * SR)
    musique = np.zeros((N, 2), "float32"); effets = np.zeros((N, 2), "float32"); voix = np.zeros((N, 2), "float32")
    for s in m["musiques"]:
        x, _ = charge(telecharge(MUSIQUES[s["id"]], f"m{s['id']}.mp3"))
        a = int(s["src_debut"] * SR); seg = x[a: a + int((s["fin"] - s["t"]) * SR)]
        seg = automatise(seg, s["points"])
        n = min(len(seg), int(s.get("fondu_debut", 0.012) * SR)); seg[:n] *= np.linspace(0, 1, n)[:, None]
        if s.get("fondu_fin"): n = min(len(seg), int(s["fondu_fin"] * SR)); seg[-n:] *= np.linspace(1, 0, n)[:, None]
        place(musique, seg, s["t"], 0)
    for b in m["bruitages"]:
        filtre = "aecho=0.8:0.55:45|85:0.28|0.16" if b.get("profondeur") else None
        x, _ = charge(b["fichier"] if b.get("fichier") else telecharge(b["url"], f"s-{b['k']}.mp3"), filtre)
        x = x[int(attaque(x, 0.02) * SR) - 30 if attaque(x, 0.02) > 0.001 else 0:]
        if b.get("dur"): x = x[: int(b["dur"] * SR)].copy(); n = min(len(x), int(0.08 * SR)); x[-n:] *= np.linspace(1, 0, n)[:, None]
        place(effets, x, b["t"], b["db"])
    spans = []
    for v in m["voix"]:
        # voix : nettoyée du grave, un peu de présence pour le haut-parleur d'un téléphone, compression douce
        x, _ = charge(v["fichier"], "highpass=f=85,equalizer=f=3200:t=q:w=1.2:g=2.5,acompressor=threshold=0.12:ratio=2.5:attack=8:release=120:makeup=1.6")
        place(voix, x, v["t"], v.get("db", 0)); spans.append((v["t"], v["t"] + len(x) / SR))
    tg = np.arange(N) / SR; g = np.zeros(N)
    for a, b in spans: g = np.minimum(g, np.interp(tg, [a - 0.3, a, b, b + 0.45], [0, m.get("duck_db", -7), m.get("duck_db", -7), 0], left=0, right=0))
    mix = musique * (10 ** (g / 20))[:, None] + effets + voix
    w = os.path.join(TMP, "mix.wav"); sf.write(w, np.clip(mix, -1, 1), SR)
    me = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", w, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    mesure = float(me.split("Integrated loudness:")[1].split("I:")[1].split("LUFS")[0])
    gain = max(-20, min(20, -15 - mesure))
    sortie = os.path.join(OUT, m.get("nom", "montage") + ".wav")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", w, "-af", f"volume={gain:.2f}dB,alimiter=limit=0.89:level=false", sortie], check=True)
    log(f"→ {os.path.basename(sortie)} ({D:.1f} s, gain {gain:+.1f} dB)")

if cmd.get("action") == "mixage":
    tout = json.load(open("apercus/montage.json"))
    for m in tout.get("montages", [tout]): mixe(m)

open(os.path.join(OUT, "journal-sons.txt"), "w").write("\n".join(journal) + "\n")
