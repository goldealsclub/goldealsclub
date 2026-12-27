#!/usr/bin/env python3
"""Badge « Prix le plus bas depuis N jours » (ajouté le 17/12/2026).

Compare le prix de chaque offre du catalogue de la nuit avec ses prix publiés les
jours précédents (historique git de public/deals.json, un relevé par jour, 30 jours
au plus). Champ ajouté à l'offre : "bas": N (nombre de jours couverts), seulement si

  - l'offre a été vue au moins 7 jours avant aujourd'hui (on ne parle pas de « plus bas
    depuis 30 jours » pour une offre arrivée hier) ;
  - le prix du jour est inférieur ou égal au plus bas prix relevé sur la période ;
  - le prix a réellement baissé sur la période (au moins 3 % sous le plus haut relevé) :
    un prix resté identique, ou qui a bougé de quelques centimes, n'a rien d'une affaire.

Une offre est reconnue d'un jour à l'autre par son identifiant, ou à défaut comme sur le
site : même marchand + même photo (les identifiants changent avec les tailles).

Usage :
  python3 scripts/prix-bas.py <deals.json>          (dans le dépôt, historique git récupéré)
  python3 scripts/prix-bas.py --test
"""
import json, re, subprocess, sys
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse, parse_qs

FENETRE = 30
MINIMUM = 7
NOUVEAU = 7


def cle(d):
    img = (d.get("image_url") or "").strip()
    try:
        u = urlparse(img)
        inner = parse_qs(u.query).get("url")
        img = inner[0] if inner and "productserve" in u.netloc else img.split("?")[0]
    except Exception:
        pass
    return f"{(d.get('merchant') or '').lower().strip()}|{img}"


def prix(d):
    try:
        p = float(d.get("sale_price"))
        return p if p > 0 else None
    except (TypeError, ValueError):
        return None


def releves_git(aujourdhui):
    """Un catalogue publié par jour (le dernier de la journée), du plus ancien au plus récent."""
    depuis = (aujourdhui - timedelta(days=FENETRE + 1)).isoformat()
    sortie = subprocess.run(["git", "log", "--first-parent", f"--since={depuis}", "--format=%H %cI", "HEAD", "--", "public/deals.json"],
                            capture_output=True, text=True, check=True).stdout.split("\n")
    par_jour = {}
    for ligne in sortie:
        if not ligne.strip():
            continue
        sha, date = ligne.split(" ", 1)
        jour = datetime.fromisoformat(date).astimezone(timezone.utc).date()
        if jour >= aujourdhui:
            continue  # le catalogue du jour lui-même
        par_jour.setdefault(jour, sha)  # git log : le plus récent d'abord
    for jour in sorted(par_jour):
        try:
            contenu = subprocess.run(["git", "show", f"{par_jour[jour]}:public/deals.json"], capture_output=True, check=True).stdout
            yield jour, json.loads(contenu)
        except Exception as e:  # relevé illisible : ignoré
            print(f"⚠️  relevé du {jour} ignoré ({e})")


def marquer(deals, releves, aujourdhui):
    """releves : [(jour, [offres])] des jours précédents. Ajoute "bas" aux offres concernées."""
    vus_id, vus_cle = {}, {}
    for jour, liste in releves:
        for d in liste:
            p = prix(d)
            if p is None:
                continue
            for table, k in ((vus_id, d.get("id")), (vus_cle, cle(d))):
                if not k:
                    continue
                jours = table.setdefault(k, {})
                jours[jour] = min(p, jours.get(jour, p))
    n = 0
    for d in deals:
        d.pop("bas", None)
        d.pop("vu", None)
        p = prix(d)
        if p is None:
            continue
        hist = vus_id.get(d.get("id")) or vus_cle.get(cle(d))
        # « vu » (ajouté le 27/12/2026) : date d'arrivée de l'offre dans le catalogue, seulement
        # pour les offres arrivées depuis moins de NOUVEAU jours (section « Nouveautés » du site).
        if releves:
            arrivee = min(hist) if hist else aujourdhui
            if (aujourdhui - arrivee).days < NOUVEAU:
                d["vu"] = arrivee.isoformat()
        if not hist:
            continue
        premier = min(hist)
        jours = (aujourdhui - premier).days
        if jours < MINIMUM:
            continue
        bas, haut = min(hist.values()), max(hist.values())
        if p <= bas + 0.009 and p <= haut * 0.97:
            d["bas"] = min(jours, FENETRE)
            n += 1
    return n


def test():
    from datetime import date
    auj = date(2026, 12, 20)
    j = lambda k: auj - timedelta(days=k)
    o = lambda i, p, img="x": {"id": i, "merchant": "Snipes EU", "image_url": f"https://i/{img}.jpg", "sale_price": p}
    releves = [(j(12), [o("a", 80), o("b", 50), o("c", 60), o("e", 90, "e")]),
               (j(8), [o("a", 70), o("b", 50), o("c", 55), o("e", 90, "e")]),
               (j(3), [o("a", 70), o("b", 50), o("c", 50), o("d", 40), o("e2", 80, "e")])]
    deals = [o("a", 65), o("b", 50), o("c", 52), o("d", 30), o("e9", 75, "e")]
    marquer(deals, releves, auj)
    bas = {d["id"]: d.get("bas") for d in deals}
    assert bas["a"] == 12, bas          # nouveau plus bas après une baisse
    assert bas["b"] is None, bas        # prix jamais changé : pas de badge
    assert bas["c"] is None, bas        # 52 € > plus bas relevé (50 €)
    assert bas["d"] is None, bas        # vue depuis 3 jours seulement
    assert bas["e9"] == 12, bas         # reconnue par sa photo malgré un nouvel identifiant
    print("prix-bas : tests OK")


if __name__ == "__main__":
    if sys.argv[1:] == ["--test"]:
        test()
        sys.exit(0)
    chemin = sys.argv[1]
    auj = datetime.now(timezone.utc).date()
    deals = json.load(open(chemin))
    releves = list(releves_git(auj))
    n = marquer(deals, releves, auj)
    json.dump(deals, open(chemin, "w"), ensure_ascii=False)
    print(f"::notice::Prix le plus bas : {n} offres marquées ({len(releves)} relevés, du {releves[0][0] if releves else '-'} au {releves[-1][0] if releves else '-'})")
