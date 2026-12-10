#!/usr/bin/env python3
"""Vérification de l'authenticité des remises, sur le catalogue complet (chaque nuit).

Aucune remise n'est écartée pour sa seule taille : on vérifie le prix barré avec des
preuves, et on corrige ou on retire ce qui est contredit.

Preuves, dans l'ordre :
 1. Même produit chez un autre partenaire (code-barres EAN, sinon marque + modèle, enfant
    et adulte séparés) : prix barré comparable (≤ 1,25 × le leur) → remise vérifiée.
    Même code-barres et prix barré gonflé (> 1,5 × le plus haut des leurs) → ramené au leur.
    (Un simple titre identique ne sert qu'à confirmer, jamais à corriger.)
 2. Même modèle chez le même marchand (autres coloris) : prix barré > 2 × la médiane
    des autres coloris → ramené à cette médiane (ex. short « 160 € » quand les autres
    coloris sont à 45 €).
 3. Historique (branche data) : prix barré relevé de plus de 20 % depuis le dernier
    relevé de moins de 30 jours → ramené à l'ancien (référence gonflée avant la promo).
Si la correction ramène la remise sous 5 %, ce n'en est plus une : l'offre est retirée.
Une remise ≥ 90 % sans aucune preuve n'est pas publiée (authenticité non vérifiable).

Usage : python3 scripts/verification-remises.py deals.json [historique.json.gz]
"""
import gzip, json, re, statistics, sys, unicodedata, datetime
from collections import defaultdict, Counter

ENFANT = re.compile(r"enfant|junior|kids?\b|b[ée]b[ée]|gar[cç]on|fille|\b(gs|ps|td|jr)\b|toddler|youth", re.I)
VIDES = set("""homme hommes femme femmes enfant enfants junior kids garcon fille bebe mixte unisexe adulte gs ps td jr
chaussure chaussures basket baskets sneaker sneakers de du des la le les et en pour a avec taille
noir noire blanc blanche gris grise bleu bleue rouge vert verte beige rose marron jaune orange violet
black white grey gray blue red green pink brown navy multicolore kaki camel argent dore or""".split())


# Marchands d'un même groupe (catalogue et prix partagés) : se comparer entre eux ne prouve rien.
GROUPES = {"Direct Running FR": "groupe-dr", "Basket Center FR": "groupe-dr"}
groupe = lambda m: GROUPES.get(m, m)


def norm(t):
    return unicodedata.normalize("NFD", t or "").encode("ascii", "ignore").decode().lower()


def cle_modele(d):
    marque = norm(d.get("brand")).strip()
    mots = [w for w in re.sub(r"[^a-z0-9 ]", " ", norm(d.get("title"))).split() if w not in VIDES and w not in marque.split()]
    age = "enfant" if ENFANT.search(f"{d.get('title') or ''} {d.get('gender') or ''} {d.get('gender_label') or ''}") else "adulte"
    return f"{marque}|{age}|" + " ".join(sorted(set(mots))) if mots else None


def remise(orig, prix):
    return round((orig - prix) / orig * 100) if orig and orig > prix else 0


def historique(chemin):
    """Dernier prix barré connu par identifiant d'offre, avec la date du relevé."""
    if not chemin:
        return {}
    try:
        h = json.loads(gzip.open(chemin).read())
    except Exception:
        return {}
    c = {n: i for i, n in enumerate(h["colonnes"])}
    epoque = datetime.datetime(1970, 1, 1, tzinfo=datetime.timezone.utc)
    out = {}
    for r in h["offres"]:
        vu = r[c["vu_n"]]  # minutes depuis 1970
        quand = epoque + datetime.timedelta(minutes=vu) if isinstance(vu, (int, float)) else None
        for i in str(r[c["ids"]]).split(" "):
            out[i] = (r[c["prix_initial"]], quand)
    return out


def verifier(deals, hist=None, maintenant=None):
    hist = hist or {}
    maintenant = maintenant or datetime.datetime.now(datetime.timezone.utc)
    stats, exemples = Counter(), []
    par_ean, par_modele, par_marchand_modele = defaultdict(list), defaultdict(list), defaultdict(list)
    for d in deals:
        if d.get("ean"):
            par_ean[d["ean"]].append(d)
        k = cle_modele(d)
        d["_k"] = k
        if k:
            par_modele[k].append(d)
            par_marchand_modele[(d.get("merchant"), k)].append(d)

    def corriger(d, nouveau, raison):
        avant = d["original_price"]
        d["original_price"] = round(nouveau, 2)
        d["discount_percent"] = remise(d["original_price"], d["sale_price"])
        d["verif"] = "corrige"
        stats["corrigées " + raison] += 1
        if len(exemples) < 12:
            exemples.append(f"{d.get('merchant')} | {d.get('title','')[:50]} : {avant} → {d['original_price']} € ({raison})")

    for d in deals:
        o = d.get("original_price") or 0
        # 1. Autres partenaires. Même code-barres : preuve solide (confirme ou corrige).
        #    Même modèle (titre) : sert seulement à confirmer, jamais à corriger.
        pairs_ean = [x for x in (par_ean.get(d.get("ean")) or []) if groupe(x.get("merchant")) != groupe(d.get("merchant"))]
        pairs_mod = [x for x in par_modele[d["_k"]] if groupe(x.get("merchant")) != groupe(d.get("merchant"))] if d["_k"] else []
        pairs = pairs_ean or pairs_mod
        if pairs and o <= max(x["original_price"] for x in pairs) * 1.25:
            d["verif"] = "partenaire"
            stats["vérifiées (autre partenaire)"] += 1
            continue
        if pairs_ean:
            ref = max(x["original_price"] for x in pairs_ean)
            if o > ref * 1.5:
                corriger(d, ref, "même code-barres ailleurs")
                continue
        # 2. Autres coloris du même modèle chez le même marchand
        if d["_k"]:
            autres = [x["original_price"] for x in par_marchand_modele[(d.get("merchant"), d["_k"])] if x is not d]
            if len(autres) >= 2:
                med = statistics.median(autres)
                if o > med * 2:
                    corriger(d, med, "autres coloris")
                    continue
        # 3. Historique : référence relevée juste avant la promo
        h = hist.get(d.get("id"))
        if h and h[0] and h[1] and (maintenant - h[1]).days <= 30 and o > h[0] * 1.2:
            corriger(d, h[0], "historique")

    garder = []
    for d in deals:
        d.pop("_k", None)
        d.pop("ean", None)  # inutile sur le site
        r = d.get("discount_percent") or 0
        if d.get("verif") == "corrige" and r < 5:
            stats["retirées (plus de vraie remise)"] += 1
            continue
        if r >= 90 and d.get("verif") != "partenaire":
            stats["retirées (≥ 90 % non vérifiable)"] += 1
            continue
        d["is_super_deal"] = r >= 50
        garder.append(d)
    return garder, stats, exemples


if __name__ == "__main__":
    chemin = sys.argv[1]
    deals = json.load(open(chemin))
    avec_ean = sum(1 for d in deals if d.get("ean"))
    garder, stats, exemples = verifier(deals, historique(sys.argv[2] if len(sys.argv) > 2 else None))
    print(f"::notice::Vérification des remises : {len(garder)}/{len(deals)} offres publiées, code-barres connu pour {avec_ean} ; " + ", ".join(f"{k} {v}" for k, v in stats.most_common()))
    for e in exemples:
        print(f"::notice::Remise corrigée : {e}")
    json.dump(garder, open(chemin, "w"), ensure_ascii=False)
