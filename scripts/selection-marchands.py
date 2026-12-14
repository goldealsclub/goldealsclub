#!/usr/bin/env python3
"""Sélection « le meilleur et tendance » pour les marchands à très gros catalogue.

Direct Running FR apporte ~3 000 offres par nuit, surtout du running technique : on n'en
garde que les meilleures (1 500 au plus, score minimal 8) (décision du 08/12/2026) pour que Snipes et les autres
partenaires restent bien visibles. Score = attrait de la marque + modèle tendance
+ pièce phare de saison + remise ; au plus 3 coloris par modèle.

Usage : python3 scripts/selection-marchands.py chemin/deals.json   (réécrit le fichier)
"""
import json, re, sys, datetime
from collections import Counter, defaultdict

PLAFONDS = {"Direct Running FR": 1500, "Atmosfera Sport FR": 1500, "Basket Center FR": 1500, "Sneakids FR": 1500, "Foot Store FR": 1500, "Puma FR": 1500, "Superdry FR": 800, "DressInn FR": 2000, "RunnerInn FR": 1500, "GoalInn FR": 1000, "TrainInn FR": 1000}
COLORIS_MAX = 3
SCORE_MIN = 8  # en dessous : article banal (t-shirt basique, legging, enfant à petite remise…)

MARQUES = {
    "adidas": 3, "adidas originals": 3, "nike": 3, "jordan": 3, "new balance": 3, "asics": 3, "salomon": 3,
    "the north face": 3, "napapijri": 2.5, "hoka": 2.5, "on": 2.5, "puma": 2, "reebok": 2, "saucony": 2,
    "helly hansen": 2, "columbia": 2, "le coq sportif": 2, "veja": 2, "patagonia": 2.5, "carhartt": 3,
    "superdry": 1.5, "kangol": 1.5, "project x paris": 1.5, "mitchell & ness": 2, "starter": 1.5,
    "under armour": 1.5, "mizuno": 1.5, "diadora": 1.5, "kappa": 1.5, "fila": 1.5, "umbro": 1.5,
}
MODELES = [  # [motif, poids] : 3 = incontournable du moment, 2 = valeur sûre
    (r"\bsamba\b|\bgazelle\b|spezial|\bcampus\b|\bsl ?72\b|taekwondo|\btokyo\b", 3),
    (r"superstar|stan smith|forum (low|84)|adizero (evo|sl)|adistar|ultraboost|\bboston\b|\badios pro\b", 2),
    (r"vomero|pegasus|air max|air force|\bdunk\b|cortez|p-?6000|killshot", 3),
    (r"speedcat|palermo|\bsuede\b|velocity nitro|deviate nitro", 2),
    (r"shadow 6000|jazz original|progrid omni|endorphin", 2), (r"club c|classic leather|floatride", 2),
    (r"wave rider|wave inspire|wave sky", 1), (r"skyward|kayano|gel-?nyc|1130|clifton|bondi", 2),
]
PIECES = [  # pièces phares (hiver) : [motif, poids]
    (r"doudoune|puffer|parka|down jacket|nuptse", 3), (r"polaire|fleece|sherpa", 2),
    (r"veste de surv|track ?top|track ?jacket|firebird|beckenbauer|survêtement|tracksuit", 2.5),
    (r"hoodie|à capuche|sweat", 2), (r"coupe-?vent|windbreaker|anorak|veste", 1.5),
    (r"jogging|jogger|pantalon de surv", 1), (r"bonnet|beanie|casquette|\bcap\b", 1),
]
EXCLUS = re.compile(r"chaussette|socquette|boxer|\bslip|culotte|brassi[eè]re|soutien|compression|manchon|coudi[eè]re|"
                    r"genouill|chevill|base ?layer|thermique|sous-v[eê]tement|collant|cuissard|lacet|semelle|gourde|"
                    r"bandeau|poignet|gant|athl[ée]tisme|pointes|spikes|lancer|throws|\bslides?\b|claquette|sandale", re.I)
HIVER = re.compile(r"\bshorts?\b|pantalons? courts?|maillot de bain|débardeur|tank top|bermuda|brassière|\bjupe", re.I)
ENFANT = re.compile(r"enfant|junior|kids|b[ée]b[ée]|\b(gs|ps|td)\b", re.I)


def poids(motifs, texte):
    return max((w for m, w in motifs if re.search(m, texte, re.I)), default=0)


def score(d, hiver=True):
    t = d.get("title") or ""
    if not d.get("image_url") or EXCLUS.search(t) or (hiver and HIVER.search(t)):
        return None
    prix, remise = float(d.get("sale_price") or 0), float(d.get("discount_percent") or 0)
    if prix < 15 or remise < 15:
        return None
    s = MARQUES.get((d.get("brand") or "").strip().lower(), 0.5) * 2
    s += poids(MODELES, t) * 3 if d.get("category") == "sneakers" else 0
    s += poids(PIECES, t) * (1.5 if hiver else 0.5)
    s += min(remise, 60) / 10
    if d.get("category") == "sneakers":
        s += 1.5  # cœur du site
    if ENFANT.search(t) or "enfant" in (d.get("gender") or ""):
        s -= 2
    return s


def modele(d):
    t = re.sub(r"\b(homme|femme|enfant|mixte|unisexe|chaussures?|de|running|trail|baskets?)\b", " ", (d.get("title") or "").lower())
    return (d.get("brand") or "").lower() + "|" + " ".join(re.sub(r"[^a-z0-9 ]", " ", t).split()[:4])


def selection(deals, aujourdhui=None):
    mois = (aujourdhui or datetime.date.today()).month
    hiver = mois >= 10 or mois <= 3
    par_marchand = defaultdict(list)
    for d in deals:
        par_marchand[d.get("merchant")].append(d)
    garder = set()
    for m, liste in par_marchand.items():
        if m not in PLAFONDS:
            garder.update(id(d) for d in liste)
            continue
        notes = sorted(((score(d, hiver), d) for d in liste if (score(d, hiver) or 0) >= SCORE_MIN), key=lambda x: -x[0])
        coloris = Counter()
        for s, d in notes:
            k = modele(d)
            if coloris[k] >= COLORIS_MAX:
                continue
            coloris[k] += 1
            garder.add(id(d))
            if sum(coloris.values()) >= PLAFONDS[m]:
                break
    return [d for d in deals if id(d) in garder]


if __name__ == "__main__":
    chemin = sys.argv[1]
    deals = json.load(open(chemin))
    avant = Counter(d.get("merchant") for d in deals)
    retenus = selection(deals)
    apres = Counter(d.get("merchant") for d in retenus)
    for m in PLAFONDS:
        print(f"::notice::Sélection {m} : {apres.get(m, 0)} offres gardées sur {avant.get(m, 0)}")
    json.dump(retenus, open(chemin, "w"), ensure_ascii=False)
