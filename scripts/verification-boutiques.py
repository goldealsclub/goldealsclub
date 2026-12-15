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

Usage : python3 scripts/verification-boutiques.py chemin/deals.json [chemin/retraits.json]   (réécrit le fichier)
        python3 scripts/verification-boutiques.py --test
"""
import json, sys, urllib.request, urllib.parse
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


def echantillons(deals):
    par_marchand = defaultdict(list)
    for d in deals:
        u = d.get("product_url") or ""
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


def main(chemin, retraits=None):
    deals = json.load(open(chemin))
    fermees = []
    for marchand, urls in sorted(echantillons(deals).items()):
        finales = [adresse_finale(u) for u in urls]
        if boutique_fermee(finales):
            fermees.append(marchand)
            noter_retrait(retraits, marchand, "boutique verrouillée")
            print(f"::warning::{marchand} : boutique verrouillée ({finales[0]}), offres retirées du catalogue")
    if not fermees:
        print("Boutiques : toutes ouvertes")
        return
    gardes = [d for d in deals if d.get("merchant") not in fermees]
    print(f"::notice::Boutiques fermées retirées : {', '.join(fermees)} ({len(deals) - len(gardes)} offres)")
    json.dump(gardes, open(chemin, "w"), ensure_ascii=False)


def test():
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
    print("verification-boutiques : tests OK")


if __name__ == "__main__":
    test() if sys.argv[1:] == ["--test"] else main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
