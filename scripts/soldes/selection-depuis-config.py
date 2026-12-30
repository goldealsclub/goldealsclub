"""
La configuration commune de la publicité des soldes (public/campagne/pub-soldes.json) alimente :
  - la rubrique « Vus dans notre pub » du site (lue telle quelle par src/lib/pub-soldes.ts) ;
  - la vidéo (scripts/soldes/montage-episode-2/pub.py) ;
  - le contrôle des offres avant export (apercus/selection.json, écrit par ce script).

  python3 scripts/soldes/selection-depuis-config.py   → apercus/selection.json (sans vitrine : déjà choisie)
"""
import json, os
RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
cfg = json.load(open(os.path.join(RACINE, "public/campagne/pub-soldes.json")))
fiche = lambda o: {"id": o["id"], "brand": o["marque"], "nom": o["nom"], "merchant": o["boutique"], "salePrice": o["prix"], "originalPrice": o["ancien"]}
sel = {"_note": "Écrit par scripts/soldes/selection-depuis-config.py à partir de public/campagne/pub-soldes.json : ne pas modifier à la main.",
       "exclureBoutiques": cfg.get("exclureBoutiques", []), "vitrine": False,
       "accroche": fiche(cfg["offres"][0]), "deals": [fiche(o) for o in cfg["offres"][1:]]}
json.dump(sel, open(os.path.join(RACINE, "apercus/selection.json"), "w"), ensure_ascii=False, indent=1)
print("apercus/selection.json :", ", ".join(f"{o['marque']} {o['nom']} ({o['boutique']}, {o['prix']} €)" for o in cfg["offres"]))
