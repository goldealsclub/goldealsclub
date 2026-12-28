"""
Découpe d'une prise de voix complète en répliques, avec l'instant exact de chaque mot repère (le prix),
grâce aux horodatages mot à mot de faster-whisper. Sorties : voix/<id>.mp3 par réplique et decoupe.json.
La commande (apercus/commande.json) liste les répliques de la prise : id, texte, repere (mots qui marquent le prix).
"""
import difflib, json, os, re, subprocess, unicodedata
import numpy as np
from faster_whisper import WhisperModel

OUT = os.environ.get("OUT", "sortie-apercus")
cmd = json.load(open("apercus/commande.json"))
norme = lambda t: re.sub(r"[^a-z0-9 ]", " ", unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode()).split()
modele = WhisperModel("small", device="cpu", compute_type="int8")
rapport = {}
for prise in cmd.get("decoupe", []):
    wav = os.path.join(OUT, "voix", prise["prise"] + ".wav")
    mp3 = wav[:-4] + ".mp3"
    if os.path.exists(mp3):  # on repart du mp3 de la prise retenue (le wav peut être celui d'un essai écarté)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", mp3, "-ac", "1", "-ar", "24000", wav], check=True)
    if not os.path.exists(wav): print(f"{prise['prise']} : pas de prise"); continue
    # lecture directe en 16 kHz (sans PyAV, dont la version installée ne convient pas à faster-whisper)
    brut = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", wav, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    audio = np.frombuffer(brut, np.float32)
    segs, _ = modele.transcribe(audio, language="fr", word_timestamps=True, initial_prompt=prise.get("indice", ""))
    mots = [(w.start, w.end, w.word) for s in segs for w in s.words]
    flux = [(a, b, n) for a, b, w in mots for n in norme(w)]
    rapport[prise["prise"]] = {"mots": [[round(a, 2), round(b, 2), w.strip()] for a, b, w in mots], "repliques": []}
    # alignement du texte attendu sur le texte entendu (mot à mot), puis bornes de chaque réplique
    attendu, ligne = [], []
    for i, r in enumerate(prise["repliques"]):
        for n in norme(r["texte"]): attendu.append(n); ligne.append(i)
    entendu = [n for _, _, n in flux]
    corr = {}
    for bloc in difflib.SequenceMatcher(None, attendu, entendu, autojunk=False).get_matching_blocks():
        for d in range(bloc.size): corr[bloc.a + d] = bloc.b + d
    for i, r in enumerate(prise["repliques"]):
        idx = [corr[j] for j in range(len(attendu)) if ligne[j] == i and j in corr]
        if not idx: print(f"{r['id']}: introuvable"); continue
        j0, j1 = min(idx), max(idx)
        debut, fin = flux[j0][0], flux[j1][1]
        rep = None
        for mot in r.get("repere", []):
            k = next((j for j in range(j0, j1 + 1) if flux[j][2] == mot), None)
            if k is not None: rep = flux[k][0]; break
        a = max(0, debut - 0.06); b = fin + 0.22
        sortie = os.path.join(OUT, "voix", r["id"] + ".mp3")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ss", f"{a:.3f}", "-to", f"{b:.3f}", "-af", "afade=t=in:d=0.02,areverse,afade=t=in:d=0.08,areverse",
                        "-ar", "44100", "-b:a", "192k", sortie], check=True)
        dit = " ".join(n for _, _, n in flux[j0:j1 + 1])
        rapport[prise["prise"]]["repliques"].append({"id": r["id"], "debut": round(a, 3), "fin": round(b, 3), "duree": round(b - a, 3),
            "repere": None if rep is None else round(rep - a, 3), "entendu": dit, "manque": [m for m in norme(r["texte"]) if m not in dit.split()]})
        print(f"{r['id']}: {a:.2f}-{b:.2f} s, repère {'—' if rep is None else f'{rep - a:.2f} s'} · « {dit} »")
json.dump(rapport, open(os.path.join(OUT, "decoupe.json"), "w"), ensure_ascii=False, indent=1)
