#!/usr/bin/env python3
"""Images des offres : contrôle par boutique avant publication du catalogue.

Ajouté le 14/12/2026 : le service d'images de Superdry s'est mis à refuser le paramètre
« width=1200 » de son flux ; les cartes sans image étant masquées, la boutique semblait vide
sur le site. Chaque nuit, on teste un échantillon d'images de chaque boutique, telles que le
site les affiche (proxy wsrv.nl, avec repli sur l'image d'origine) :
  - si la plupart échouent, on essaie les adresses sans paramètres et on les garde si elles
    fonctionnent ;
  - sinon, les offres de la boutique sont retirées du catalogue de la nuit (alerte dans le
    résumé du workflow) plutôt que d'afficher une boutique vide.
Le contrôle ne bloque jamais la publication : en cas de problème réseau général (plus de la
moitié des boutiques en échec), il ne retire rien.

Chaque boutique retirée est notée dans le fichier de retraits (2e argument) : le test d'audit
du site ne bloque alors pas la mise en ligne pour elle (sinon, le 15/12/2026, les images
cassées de Sport Outlet ont figé tout le site sur le catalogue de la veille).

Usage : python3 scripts/verification-images.py chemin/deals.json [chemin/retraits.json]   (réécrit le fichier)
"""
import json
import random
import re
import sys
import urllib.parse
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

ECHANTILLON = 12
SEUIL_ECHEC = 0.5
ENTETES = {"User-Agent": "Mozilla/5.0 (compatible; GoldealsClub-controle-images)"}


def image_ok(url):
    try:
        req = urllib.request.Request(url, headers=ENTETES)
        with urllib.request.urlopen(req, timeout=20) as r:
            type_ = r.headers.get("Content-Type", "")
            debut = r.read(2048)
            return r.status == 200 and type_.startswith("image/") and len(debut) > 300
    except Exception:
        return False


def par_proxy(url):
    return "https://wsrv.nl/?url=" + urllib.parse.quote(re.sub(r"^https?://", "", url), safe="") + "&w=400&output=webp&q=80"


def affichable(url):
    """Comme sur le site : le proxy, puis l'image d'origine en repli."""
    return image_ok(par_proxy(url)) or image_ok(url)


def taux_echec(urls, pool):
    if not urls:
        return 0.0
    resultats = list(pool.map(affichable, urls))
    return 1 - sum(resultats) / len(resultats)


def noter_retrait(fichier, boutique, raison):
    """Note une boutique retirée cette nuit (lu par src/test/site-audit.test.ts)."""
    if not fichier:
        return
    try:
        notes = json.load(open(fichier))
    except Exception:
        notes = {}
    notes.setdefault("boutiques", {})[boutique] = raison
    json.dump(notes, open(fichier, "w"), ensure_ascii=False, indent=1)


def main(chemin, retraits=None):
    deals = json.load(open(chemin))
    par_boutique = defaultdict(list)
    for d in deals:
        par_boutique[d.get("merchant") or ""].append(d)
    random.seed(len(deals))
    bilan, en_panne = {}, []
    with ThreadPoolExecutor(max_workers=16) as pool:
        for boutique, offres in par_boutique.items():
            avec_image = [d for d in offres if d.get("image_url")]
            echantillon = random.sample(avec_image, min(ECHANTILLON, len(avec_image)))
            echec = taux_echec([d["image_url"] for d in echantillon], pool)
            bilan[boutique] = echec
            if echec > SEUIL_ECHEC:
                en_panne.append((boutique, echantillon))
    if len(en_panne) > len(par_boutique) / 2:
        print(f"::warning::Contrôle des images : {len(en_panne)} boutiques en échec sur {len(par_boutique)}, "
              "probable panne réseau ou du proxy : rien n'est retiré")
        return
    retirer = set()
    with ThreadPoolExecutor(max_workers=16) as pool:
        for boutique, echantillon in en_panne:
            nues = [d["image_url"].split("?")[0] for d in echantillon if "?" in d["image_url"]]
            if nues and taux_echec(nues, pool) <= SEUIL_ECHEC:
                for d in par_boutique[boutique]:
                    if d.get("image_url"):
                        d["image_url"] = d["image_url"].split("?")[0]
                print(f"::warning::Images {boutique} : réparées en retirant les paramètres des adresses")
            else:
                retirer.add(boutique)
                noter_retrait(retraits, boutique, f"images illisibles ({round(bilan[boutique] * 100)} % d'échecs)")
                print(f"::warning::Images {boutique} : {round(bilan[boutique] * 100)} % d'échecs, "
                      f"{len(par_boutique[boutique])} offres retirées du catalogue de cette nuit")
    gardees = [d for d in deals if d.get("merchant") not in retirer]
    print("::notice::Images : " + ", ".join(f"{b} {round((1 - e) * 100)} %" for b, e in sorted(bilan.items())))
    json.dump(gardees, open(chemin, "w"), ensure_ascii=False)


if __name__ == "__main__":
    try:
        main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
    except Exception as e:  # le contrôle ne doit jamais empêcher la publication
        print(f"::warning::Contrôle des images impossible : {e}")
