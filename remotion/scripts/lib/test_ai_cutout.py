#!/usr/bin/env python3
"""Non-régression du détourage : chaque photo de qa/detourage/ doit être acceptée ou
refusée selon son nom (accepte-… / refuse-…). Lancé avant chaque génération de vidéo :
si le contrôle laisse passer une image fautive de référence (dont la Vans du
05/12/2026), aucune vidéo n'est fabriquée."""
import glob, os, subprocess, sys
ici = os.path.dirname(os.path.abspath(__file__))
dossier = os.path.join(ici, "..", "..", "qa", "detourage")
erreurs = 0
for f in sorted(glob.glob(os.path.join(dossier, "*.jpg"))):
    nom = os.path.basename(f)
    attendu = "accepte" if nom.startswith("accepte") else "refuse"
    p = subprocess.run([sys.executable, os.path.join(ici, "ai_cutout.py")], input=open(f, "rb").read(), capture_output=True)
    obtenu = "accepte" if p.returncode == 0 else "refuse"
    mes = [l for l in p.stderr.decode().splitlines() if l.startswith("METRIQUES")]
    print(f"{'OK ' if obtenu == attendu else 'ÉCHEC'} {nom} : {obtenu} {mes[0][10:] if mes else ''}")
    erreurs += obtenu != attendu
if erreurs:
    print(f"::error::Contrôle du détourage : {erreurs} cas de référence en échec, vidéos non générées")
    sys.exit(1)
