#!/usr/bin/env python3
"""Diagnostic des images en mode test du catalogue (ajouté le 18/12/2026).

Le 18/12/2026, les 729 offres Citadium ont été retirées par le contrôle des images de la nuit
(scripts/verification-images.py : 100 % d'échecs), sans que les adresses en cause apparaissent
dans le résumé du workflow. En mode test, ce script montre pour quelques offres de chaque
boutique l'adresse de l'image, celle de la fiche, et la réponse obtenue de plusieurs façons :
  - « contrôle » : comme le contrôle de la nuit (même en-tête User-Agent) ;
  - « navigateur » : en-têtes d'un navigateur, avec le site en Referer (comme un visiteur) ;
  - « proxy » : par wsrv.nl, comme le site affiche les images ;
  - « sans paramètres » : l'adresse coupée avant « ? » (réparation tentée par le contrôle).
N'ouvre aucun lien d'affiliation (seulement les images).

Usage : python3 scripts/diag/images.py <fichier> où chaque ligne vaut
        « boutique<TAB>titre<TAB>adresse de l'image<TAB>adresse de la fiche » ;
        python3 scripts/diag/images.py --brut <fichier> <nom> : adresses d'images telles que
        données par le flux (une par ligne), avant toute réécriture à l'import.
"""
import sys
import urllib.error
import urllib.parse
import urllib.request
import re

CONTROLE = {"User-Agent": "Mozilla/5.0 (compatible; GoldealsClub-controle-images)"}
NAVIGATEUR = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    "Referer": "https://www.goldealsclub.com/",
}


def par_proxy(url):
    return "https://wsrv.nl/?url=" + urllib.parse.quote(re.sub(r"^https?://", "", url), safe="") + "&w=400&output=webp&q=80"


def essai(url, entetes):
    try:
        req = urllib.request.Request(url, headers=entetes)
        with urllib.request.urlopen(req, timeout=20) as r:
            debut = r.read(4096)
            type_ = r.headers.get("Content-Type", "?")
            ok = r.status == 200 and type_.startswith("image/") and len(debut) > 300
            return f"{'OK' if ok else 'ÉCHEC'} {r.status} {type_} {len(debut)} o" + ("" if r.url == url else f" (redirigé vers {r.url[:120]})")
    except urllib.error.HTTPError as e:
        try:
            corps = e.read(300).decode("utf-8", "replace")
        except Exception:
            corps = ""
        return f"ÉCHEC HTTP {e.code} {e.headers.get('Content-Type', '?')} {re.sub(r'\s+', ' ', corps)[:160]}"
    except Exception as e:
        return f"ÉCHEC {type(e).__name__} : {str(e)[:160]}"


def main(chemin):
    for ligne in open(chemin, encoding="utf-8"):
        champs = ligne.rstrip("\n").split("\t")
        if len(champs) < 4 or not champs[2]:
            continue
        boutique, titre, image, fiche = champs[:4]
        print(f"::notice::IMG {boutique} | {titre[:70]} | image : {image[:300]} | fiche : {fiche[:200]}")
        modes = [("contrôle", image, CONTROLE), ("navigateur", image, NAVIGATEUR), ("proxy", par_proxy(image), CONTROLE)]
        if "?" in image:
            modes.append(("sans paramètres", image.split("?")[0], CONTROLE))
        print(f"::notice::IMG {boutique} | " + " ; ".join(f"{nom} : {essai(u, h)}" for nom, u, h in modes))


def brut(chemin, nom):
    for url in [l.strip() for l in open(chemin, encoding="utf-8") if l.strip()][:3]:
        print(f"::notice::IMGBRUT {nom} | {url[:300]}")
        print(f"::notice::IMGBRUT {nom} | contrôle : {essai(url, CONTROLE)} ; navigateur : {essai(url, NAVIGATEUR)} ; "
              f"proxy : {essai(par_proxy(url), CONTROLE)}")


if __name__ == "__main__":
    try:
        if sys.argv[1] == "--brut":
            brut(sys.argv[2], sys.argv[3])
        else:
            main(sys.argv[1])
    except Exception as e:  # diagnostic seulement : ne fait jamais échouer le test
        print(f"::warning::Diagnostic des images impossible : {e}")
