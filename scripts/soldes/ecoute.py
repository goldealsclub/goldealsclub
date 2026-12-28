"""Contrôle d'écoute d'un mixage final : transcription mot à mot (faster-whisper) pour vérifier l'intelligibilité
de chaque phrase sous la musique et la prononciation des noms (Goldeals Club). Sortie : ecoute.json."""
import json, os, subprocess
import numpy as np
from faster_whisper import WhisperModel
OUT = os.environ.get("OUT", "sortie-apercus"); os.makedirs(OUT, exist_ok=True)
cmd = json.load(open("apercus/commande.json"))
modele = WhisperModel("small", device="cpu", compute_type="int8")
res = {}
for f in cmd.get("fichiers", []):
    brut = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", f, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    for nom, audio in (("normal", np.frombuffer(brut, np.float32)),):
        segs, _ = modele.transcribe(audio, language="fr", word_timestamps=True)
        mots = [[round(w.start, 2), round(w.end, 2), w.word.strip(), round(w.probability, 2)] for s in segs for w in s.words]
        res[f] = mots
        print(f, " ".join(f"{m[2]}[{m[0]}]" for m in mots))
json.dump(res, open(os.path.join(OUT, "ecoute.json"), "w"), ensure_ascii=False, indent=1)
