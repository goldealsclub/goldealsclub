#!/usr/bin/env python3
"""Retire du catalogue les boutiques fermées au public.

Le 11/12/2026, les 454 offres Kappa FR menaient à kappafrance.myshopify.com/password
(boutique Shopify verrouillée par mot de passe) : chaque clic était perdu. Chaque nuit,
on ouvre 3 fiches produit par boutique (adresse directe, pas le lien Awin, pour ne pas
fausser les clics) ; si les 3 finissent sur une page « mot de passe », les offres de
cette boutique sont retirées jusqu'à sa réouverture. Erreur réseau ou blocage anti-robot :
la boutique reste en ligne (on ne retire que sur un signal certain).
Chaque boutique retirée est notée dans le fichier de retraits (2e argument), lu par le test
d'audit du site pour ne pas bloquer la mise en ligne à cause d'elle.

Usage : python3 scripts/verification-boutiques.py chemin/deals.json [chemin/retraits.json [retraits-de-la-veille.json]]   (réécrit le fichier)
        python3 scripts/verification-boutiques.py --test
"""
import json, re, sys, urllib.request, urllib.parse
from collections import defaultdict

ESSAIS = 3
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"


def page_verrouillee(url_finale):
    chemin = urllib.parse.urlparse(url_finale or "").path.rstrip("/").lower()
    return chemin.endswith("/password")


def adresse_finale(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "fr-FR,fr;q=0.9"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.geturl()
    except Exception:
        return None  # inconnu : ne compte pas comme fermée


def boutique_fermee(finales):
    """Fermée seulement si chaque essai a abouti et que tous finissent sur /password."""
    return len(finales) > 0 and all(f is not None and page_verrouillee(f) for f in finales)


def boutique_rouverte(finales):
    """Rouverte seulement si chaque essai a abouti sans finir sur /password."""
    return len(finales) > 0 and all(f is not None and not page_verrouillee(f) for f in finales)


def deja_verrouillees(precedents):
    """Boutiques retirées comme verrouillées au contrôle précédent (public/catalogue-retraits.json)."""
    try:
        notes = json.load(open(precedents)) if precedents else {}
    except Exception:
        return set()
    return {b for b, raison in (notes.get("boutiques") or {}).items() if "verrouill" in str(raison)}


# Liens de suivi des réseaux d'affiliation : les ouvrir compterait un clic chez l'annonceur
# (Daisycon a compté 102 « clics » du 14 au 16/12/2026, presque tous venus de ce contrôle).
# On ouvre seulement l'adresse de la boutique ; si on ne peut pas la retrouver, on ne teste pas.
HOTES_SUIVI = ("awin1.com", "jf79.net", "rkn3.net", "partners.tradeinn.com", "daisycon.io", "ds1.nl", "lt45.net", "jdt8.net", "prf.hn",
               "metaffiliation.com", "netaffiliation.com", "kwanko.com")
# Kwanko (ex-NetAffiliation) : liens de suivi souvent hébergés sur un sous-domaine de la boutique
# (« https://enx.kaporal.fr/?P513DF758F0C915S1UB413be301000V4 ») ; reconnus à leur paramètre unique.
SUIVI_KWANKO = re.compile(r"^P[0-9A-Fa-f]{6,}S\d+U\w+V\d+$")


def adresse_directe(url):
    """Adresse de la boutique derrière un lien de suivi, ou l'adresse telle quelle ; None si inconnue."""
    p = urllib.parse.urlparse(url or "")
    hote = (p.hostname or "").lower()
    q = urllib.parse.parse_qs(p.query)
    suivi = (any(hote == h or hote.endswith("." + h) for h in HOTES_SUIVI)
             or (p.path.startswith("/c/") and "si" in q and "wi" in q)
             or bool(SUIVI_KWANKO.match(p.query)))
    if not suivi:
        return url
    if "ued" in q:  # Awin cread.php
        return q["ued"][0]
    dl = (q.get("dl") or [""])[0]
    if dl:
        sous = urllib.parse.parse_qs(urllib.parse.urlparse(dl).query)
        if "url" in sous and sous["url"][0].startswith("http"):  # Daisycon : …?url=https://boutique/…
            return sous["url"][0]
        if dl.startswith("http"):
            return dl
        if hote == "partners.tradeinn.com":  # dl = « dressinn/fr/produit/… »
            return "https://www.tradeinn.com/" + dl.lstrip("/")
    return None


def echantillons(deals):
    par_marchand = defaultdict(list)
    for d in deals:
        u = adresse_directe(d.get("product_url") or "") or ""
        m = d.get("merchant")
        if m and u.startswith("http") and len(par_marchand[m]) < ESSAIS:
            par_marchand[m].append(u)
    return par_marchand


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


def main(chemin, retraits=None, precedents=None):
    deals = json.load(open(chemin))
    fermees = []
    # 25/12/2026 : Kappa FR, verrouillée depuis le 11/12, est revenue sur le site parce que le
    # contrôle de la nuit n'avait pas pu ouvrir ses fiches (réponse incertaine = boutique gardée).
    # Une boutique déjà retirée comme verrouillée le reste tant qu'un contrôle complet ne l'a pas
    # vue rouverte (3 fiches ouvertes, aucune sur « mot de passe »).
    avant = deja_verrouillees(precedents)
    for marchand, urls in sorted(echantillons(deals).items()):
        finales = [adresse_finale(u) for u in urls]
        if boutique_fermee(finales):
            fermees.append(marchand)
            noter_retrait(retraits, marchand, "boutique verrouillée")
            print(f"::warning::{marchand} : boutique verrouillée ({finales[0]}), offres retirées du catalogue")
        elif marchand in avant and not boutique_rouverte(finales):
            fermees.append(marchand)
            noter_retrait(retraits, marchand, "boutique verrouillée (pas encore vue rouverte)")
            print(f"::warning::{marchand} : verrouillée au contrôle précédent, réouverture non confirmée ({finales}), offres toujours retirées")
    if not fermees:
        print("Boutiques : toutes ouvertes")
        return
    gardes = [d for d in deals if d.get("merchant") not in fermees]
    print(f"::notice::Boutiques fermées retirées : {', '.join(fermees)} ({len(deals) - len(gardes)} offres)")
    json.dump(gardes, open(chemin, "w"), ensure_ascii=False)


def test_adresses():
    assert adresse_directe("https://www.snipes.com/fr-fr/p/a") == "https://www.snipes.com/fr-fr/p/a"
    assert adresse_directe("https://www.awin1.com/cread.php?awinmid=1&awinaffid=2806680&ued=https%3A%2F%2Fplanetfoot.com%2Fp%3Fv%3D1") == "https://planetfoot.com/p?v=1"
    assert adresse_directe("https://www.awin1.com/pclick.php?p=1&a=2806680&m=7322") is None
    puma = "https://jf79.net/c/?si=17002&li=1&wi=460459&pid=x&dl=click-100210016-15010648%3Furl%3Dhttps%253A%252F%252Feu.puma.com%252Ffr%252Fp%252F1"
    assert adresse_directe(puma) == "https://eu.puma.com/fr/p/1", adresse_directe(puma)
    assert adresse_directe("https://rkn3.net/c/?si=14965&li=1&wi=460459&pid=x&dl=link%3Fid%3Dp5Z%26offerid%3D1") is None
    assert adresse_directe("https://partners.tradeinn.com/c/?si=20602&li=1&wi=460459&pid=x&dl=dressinn%2Ffr%2Fsweat%2F1%2Fp") == "https://www.tradeinn.com/dressinn/fr/sweat/1/p"
    assert adresse_directe("https://enx.kaporal.fr/?P513DF758F0C915S1UB413be301000V4") is None
    # Citadium (Daisycon 17192)
    assert adresse_directe("https://jdt8.net/c/?si=17192&li=1801013&wi=460459&pid=eac6bb") is None
    assert adresse_directe("https://action.metaffiliation.com/trk.php?mclic=P1&redir=https%3A%2F%2Fx.fr") is None
    assert adresse_directe("https://kaporal.fr/products/aipteroral?variant=1") == "https://kaporal.fr/products/aipteroral?variant=1"
    d = [{"merchant": "Superdry FR", "product_url": "https://rkn3.net/c/?si=1&wi=2&dl=link%3Fid%3D1"}]
    assert echantillons(d) == {}


def test():
    test_adresses()
    assert page_verrouillee("https://kappafrance.myshopify.com/password")
    assert page_verrouillee("https://x.myshopify.com/password/")
    assert not page_verrouillee("https://planetfoot.com/products/short?variant=1")
    assert not page_verrouillee("https://www.example.com/products/password-manager-tee")
    assert boutique_fermee(["https://k.myshopify.com/password"] * 3)
    assert not boutique_fermee(["https://k.myshopify.com/password", None, "https://k.myshopify.com/password"])
    assert not boutique_fermee(["https://k.myshopify.com/password", "https://k.com/products/a"])
    assert not boutique_fermee([])
    d = [{"merchant": "A", "product_url": f"https://a/{i}"} for i in range(5)] + [{"merchant": "B", "product_url": ""}]
    e = echantillons(d)
    assert len(e["A"]) == ESSAIS and "B" not in e
    import os, tempfile
    f = os.path.join(tempfile.mkdtemp(), "retraits.json")
    json.dump({"date": "2026-12-15", "boutiques": {}}, open(f, "w"))
    noter_retrait(f, "Kappa FR", "boutique verrouillée")
    noter_retrait(f, "Sport Outlet FR", "images illisibles")
    r = json.load(open(f))
    assert r["date"] == "2026-12-15" and r["boutiques"] == {"Kappa FR": "boutique verrouillée", "Sport Outlet FR": "images illisibles"}
    noter_retrait(None, "X", "y")  # sans fichier de retraits : rien n'est noté
    assert boutique_rouverte(["https://k.com/products/a"] * 3)
    assert not boutique_rouverte(["https://k.com/products/a", None])
    assert not boutique_rouverte(["https://k.myshopify.com/password", "https://k.com/products/a"])
    assert not boutique_rouverte([])
    assert deja_verrouillees(f) == {"Kappa FR"}
    assert deja_verrouillees(None) == set() and deja_verrouillees("/inexistant.json") == set()
    print("verification-boutiques : tests OK")


if __name__ == "__main__":
    test() if sys.argv[1:] == ["--test"] else main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None,
                                                   sys.argv[3] if len(sys.argv) > 3 else None)
