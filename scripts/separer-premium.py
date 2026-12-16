#!/usr/bin/env python3
"""Sépare les offres des marques premium du catalogue de tous les jours.

Usage : separer-premium.py <deals.json> <premium.json>
        separer-premium.py --test

Les marques premium (src/lib/premium.json) ont accepté Goldeals Club contre la promesse
d'être présentées à part, sur leur propre page, sobrement, sans pub payante sans leur
accord écrit. Leurs offres sont donc retirées de deals.json (accueil, catégories,
vidéos, newsletter, catalogue Meta des pubs) et rangées dans premium.json, lu seulement
par leur page de marque.

Si une boutique premium manque une nuit (flux absent), ses offres de la veille restent
au plus 3 jours, comme pour le catalogue principal.
"""
import datetime
import json
import os
import re
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(ICI, "..", "src", "lib", "premium.json")


def charger_marques(chemin=CONFIG):
    with open(chemin, encoding="utf-8") as f:
        return json.load(f)["marques"]


def nom_boutique(merchant):
    return re.sub(r"\s+(fr|eu|france)$", "", str(merchant or "").strip().lower()).strip()


def marque_premium(deal, marques):
    """Slug de la marque premium de l'offre, ou None."""
    nom = nom_boutique(deal.get("merchant"))
    for m in marques:
        if any(nom == b or nom.startswith(b + " ") for b in m["boutiques"]):
            return m["slug"]
    return None


def separer(deals, anciennes, marques, maintenant=None):
    maintenant = maintenant or datetime.datetime.now(datetime.timezone.utc)
    courant, premium = [], []
    for d in deals:
        slug = marque_premium(d, marques)
        if slug:
            premium.append({**d, "premium": slug})
        else:
            courant.append(d)
    presentes = {d.get("merchant") for d in premium}
    limite = (maintenant - datetime.timedelta(days=3)).isoformat()
    gardees = [d for d in anciennes
               if d.get("merchant") not in presentes and (d.get("detected_at") or "") >= limite
               and marque_premium(d, marques)]
    premium += gardees
    # Catégories que la marque demande de mettre en avant (ex. BOSS : sneakers, pulls, doudounes), puis remise.
    rang = {m["slug"]: {c: i for i, c in enumerate(m.get("priorites") or [])} for m in marques}
    def cle(d):
        r = rang.get(d.get("premium", ""), {})
        return (d.get("premium", ""), r.get(d.get("category"), len(r)), -(float(d.get("discount_percent") or 0)), d.get("title", ""))
    premium.sort(key=cle)
    return courant, premium, len(gardees)


def tester():
    marques = [{"slug": "hugo-boss", "boutiques": ["hugo boss"]}]
    maintenant = datetime.datetime(2026, 12, 16, tzinfo=datetime.timezone.utc)
    deals = [
        {"id": "1", "merchant": "HUGO BOSS FR", "title": "Polo", "discount_percent": 30},
        {"id": "2", "merchant": "JD Sports FR", "title": "Air Max"},
        {"id": "3", "merchant": "Hugo Boss", "title": "Sneakers", "discount_percent": 40},
        {"id": "4", "merchant": "Hugo Bossanova Shop", "title": "Autre boutique"},
    ]
    courant, premium, _ = separer(deals, [], marques, maintenant)
    assert [d["id"] for d in courant] == ["2", "4"], courant
    assert [d["id"] for d in premium] == ["3", "1"], premium
    # Priorités de la marque : les sneakers passent devant un polo plus remisé.
    m2 = [{"slug": "hugo-boss", "boutiques": ["hugo boss"], "priorites": ["sneakers", "hoodies", "vestes"]}]
    d2 = [{"id": "p", "merchant": "HUGO BOSS FR", "title": "Polo", "category": "t-shirts", "discount_percent": 50},
          {"id": "s", "merchant": "HUGO BOSS FR", "title": "Baskets", "category": "sneakers", "discount_percent": 20},
          {"id": "v", "merchant": "HUGO BOSS FR", "title": "Doudoune", "category": "vestes", "discount_percent": 30}]
    _, p2, _ = separer(d2, [], m2, maintenant)
    assert [d["id"] for d in p2] == ["s", "v", "p"], p2
    assert all(d["premium"] == "hugo-boss" for d in premium)
    # Flux absent cette nuit : les offres de la veille restent (3 jours au plus).
    anciennes = [
        {"id": "5", "merchant": "HUGO BOSS FR", "detected_at": "2026-12-15T02:00:00+00:00", "premium": "hugo-boss"},
        {"id": "6", "merchant": "HUGO BOSS FR", "detected_at": "2026-12-01T02:00:00+00:00", "premium": "hugo-boss"},
    ]
    courant, premium, n = separer([deals[1]], anciennes, marques, maintenant)
    assert [d["id"] for d in premium] == ["5"] and n == 1, premium
    # Flux présent : pas de doublon avec la veille.
    _, premium, n = separer([deals[0]], anciennes, marques, maintenant)
    assert [d["id"] for d in premium] == ["1"] and n == 0, premium
    assert marque_premium({"merchant": "HUGO BOSS EU"}, charger_marques()) == "hugo-boss"
    assert marque_premium({"merchant": "Zadig&Voltaire FR"}, charger_marques()) == "zadig-voltaire"
    print("separer-premium : tests OK")


def main():
    if sys.argv[1:] == ["--test"]:
        tester()
        return
    chemin_deals, chemin_premium = sys.argv[1], sys.argv[2]
    marques = charger_marques()
    deals = json.load(open(chemin_deals, encoding="utf-8"))
    try:
        anciennes = json.load(open(chemin_premium, encoding="utf-8"))
    except Exception:
        anciennes = []
    courant, premium, gardees = separer(deals, anciennes, marques)
    json.dump(courant, open(chemin_deals, "w", encoding="utf-8"), ensure_ascii=False)
    json.dump(premium, open(chemin_premium, "w", encoding="utf-8"), ensure_ascii=False)
    par_marque = {}
    for d in premium:
        par_marque[d["premium"]] = par_marque.get(d["premium"], 0) + 1
    detail = ", ".join(f"{k} {v}" for k, v in sorted(par_marque.items())) or "aucune"
    print(f"::notice::Marques premium (page dédiée, hors catalogue courant) : {len(premium)} offres ({detail})"
          + (f", dont {gardees} de la veille" if gardees else ""))


if __name__ == "__main__":
    main()
