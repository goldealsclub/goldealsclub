#!/usr/bin/env python3
"""Sélection « le meilleur et tendance » pour les marchands à très gros catalogue.

Direct Running FR apporte ~3 000 offres par nuit, surtout du running technique : on n'en
garde que les meilleures (1 500 au plus, score minimal 8) (décision du 08/12/2026) pour que Snipes et les autres
partenaires restent bien visibles. Score = attrait de la marque + modèle tendance
+ pièce phare de saison + remise ; au plus 3 coloris par modèle.

Nettoyage appliqué à tous les marchands (audit du 14/12/2026) : on retire le hors-sujet
(textile de club, textile vierge, matériel de sport, pêche, équitation, animalerie…), on
unifie l'écriture des marques (« ADIDAS », « Adidas » → « adidas ») et on supprime les
doublons (même article, même prix : autres coloris, ou même article chez deux boutiques ;
on garde 3 coloris pour une sneaker, 1 pour le reste).

Handball Store FR et Direct Volley FR (Awin, acceptés le 28/12/2026) : boutiques de matériel de
handball et de volley ; plafond bas (300) et même score que les gros catalogues, pour ne garder que
les baskets et vêtements de grandes marques (décision de Goldy du 28/12/2026).

Usage : python3 scripts/selection-marchands.py chemin/deals.json   (réécrit le fichier)
"""
import json, re, sys, datetime
from collections import Counter, defaultdict

PLAFONDS = {"Direct Running FR": 1500, "Atmosfera Sport FR": 1500, "Basket Center FR": 1500, "Sneakids FR": 1500, "Foot Store FR": 1500, "Puma FR": 1500, "Superdry FR": 800, "DressInn FR": 2000, "RunnerInn FR": 1500, "GoalInn FR": 1000, "TrainInn FR": 1000, "KidInn FR": 1000, "TrekkInn FR": 1000, "XtremeInn FR": 1000, "SnowInn FR": 800, "Giglio FR": 1500, "Stella McCartney FR": 800, "Place des Tendances FR": 1500, "Citadium FR": 2000, "Blue Tomato FR": 1500, "Handball Store FR": 300, "Direct Volley FR": 300, "Sarenza FR": 2000, "Salomon FR": 1500, "i-Run FR": 1500}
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


# Hors périmètre sneakers / streetwear, quel que soit le marchand (audit du 14/12/2026).
MARQUES_HORS_PERIMETRE = {
    # textile de club et d'équipe
    "craft", "zeus", "erima", "errea", "macron", "givova", "select", "uhlsport", "sporti", "newline",
    "joma", "jako", "kempa", "spiro",
    # textile vierge / promotionnel, vêtements de travail
    "kariban", "tremblay ct", "promodoro", "result", "premier", "proact", "bella + canvas", "native spirit",
    "velilla", "b&c", "gildan", "fruit of the loom", "stedman",
    # matériel et sports hors mode : natation, montagne, golf, badminton, tennis de table, raquettes,
    # combat, fitness, semelles, chaussettes techniques
    "arena", "athlecia", "dare 2b", "la sportiva", "trezeta", "chiruca", "black clover", "powershot",
    "joola", "head", "spalding", "ea fit", "urban fitness", "booster fight gear", "twins special",
    "king pro boxing", "metal boxe", "kwon", "elite sport", "epitact", "tape design", "monnet",
    # pêche, camping, équitation, moto, animalerie, maison, jouets, bagagerie, lingerie
    "preston", "korum", "sonubaits", "zebco", "kingcamp", "highlander", "o'camp", "krakatau",
    "hkm", "hkm kids", "horse pilot", "horseware", "werner christ horse", "pen duick", "thinline",
    "furygan", "zolux", "costa nova", "playmobil", "koh lanta", "delsey", "elements lighting",
    "wacoal", "chantelle", "reima", "24 colours", "amscan",
}
# Marques dont on ne garde que les chaussures (le reste : textile d'équipe, ballons, raquettes).
MARQUES_SNEAKERS_SEULEMENT = {"hummel", "wilson"}
# Boutique officielle de la marque : la règle ci-dessus ne s'applique pas à ses vêtements.
BOUTIQUES_DE_MARQUE = {"Wilson FR"}
ARTICLES_HORS_PERIMETRE = re.compile(
    r"\bballons?\b(?! de basket\b)|match ?ball|d[ée]guisement|costume (enfant|adulte)|justaucorps|tablier|gants? de gardien|"
    r"prot[èe]ge-?tibias?|tapis de (cso|selle)|pantalon de travail|high ?viz|haute visibilit[ée]|"
    r"chaussures? de (baseball|rugby|golf|volley(-?ball)?|badminton|squash)|wrestling|tenue de lutte|"
    r"navigation de plaisance", re.I)
# Boutiques Tradeinn (DressInn, RunnerInn, GoalInn, TrainInn) : titres à moitié en anglais
# (« Saucony Hurricane 24 Running Shoes Noir Femme »). On traduit le type d'article et on le
# place en tête, comme sur les autres boutiques : « Chaussures de running Saucony Hurricane 24 Noir Femme ».
TYPES_EN = [  # du plus long au plus court
    ("Half Zip Long Sleeve T-shirt", "T-shirt manches longues demi-zip"), ("Long Sleeve T-shirt", "T-shirt manches longues"),
    ("Short Sleeve T-shirt", "T-shirt manches courtes"), ("Sleeveless T-shirt", "T-shirt sans manches"),
    ("Trail Running Shoes", "Chaussures de trail"), ("Running Shoes", "Chaussures de running"),
    ("Football Boots", "Chaussures de foot"), ("Walking Shoes", "Chaussures de marche"),
    ("Full Zip Hoodie", "Sweat zippé à capuche"), ("Full Zip Sweatshirt", "Sweat zippé"),
    ("Half Zip Sweatshirt", "Sweat demi-zip"), ("Crew Sweatshirt", "Sweat col rond"),
    ("Tracksuit Jacket", "Veste de survêtement"), ("Track Jacket", "Veste de survêtement"),
    ("Track Pants", "Pantalon de survêtement"), ("Tracksuit Pants", "Pantalon de survêtement"),
    ("Puffer Jacket", "Doudoune"), ("Down Jacket", "Doudoune"), ("Padded Jacket", "Veste matelassée"),
    ("Softshell Jacket", "Veste softshell"), ("Rain Jacket", "Veste de pluie"),
    ("Sports Bra", "Brassière de sport"), ("Tank Top", "Débardeur"), ("Polo Shirt", "Polo"),
    ("Flip Flops", "Tongs"), ("Joggers Set", "Ensemble jogging"),
    ("Trainers", "Baskets"), ("Shoes", "Chaussures"), ("Boots", "Bottes"), ("Sandals", "Sandales"),
    ("Slides", "Claquettes"), ("Hoodie", "Sweat à capuche"), ("Sweatshirt", "Sweat"), ("Sweater", "Pull"),
    ("Tracksuit", "Survêtement"), ("Windbreaker", "Coupe-vent"), ("Jacket", "Veste"), ("Vest", "Gilet"),
    ("Fleece", "Polaire"), ("Joggers", "Jogging"), ("Pants", "Pantalon"), ("Shorts", "Short"),
    ("Leggings", "Legging"), ("Tights", "Collant"), ("Shirt", "Chemise"), ("Dress", "Robe"), ("Skirt", "Jupe"),
    ("Socks", "Chaussettes"), ("Beanie", "Bonnet"), ("Cap", "Casquette"), ("Sunglasses", "Lunettes de soleil"),
    ("Backpack", "Sac à dos"), ("Bag", "Sac"), ("Gloves", "Gants"),
]
TYPES_EN_RE = [(re.compile(r"(?<![\w-])" + re.escape(en) + r"(?![\w-])"), fr) for en, fr in TYPES_EN]
AGES_EN = [(re.compile(r"(\d+) ?Months?\b"), r"\1 mois"), (re.compile(r"(\d+) ?Years?\b"), r"\1 ans")]
COUPE_EN = re.compile(r" / (Regular|Relaxed|Loose|Slim|Oversized|Tall|Short|Long|\d+)\b")


def titre_francais(t):
    """« Saucony Hurricane 24 Running Shoes Noir Femme » → « Chaussures de running Saucony Hurricane 24 Noir Femme »."""
    for motif, fr in TYPES_EN_RE:
        m = motif.search(t)
        if m:
            t = fr + " " + (t[:m.start()] + t[m.end():]).strip()
            break
    for motif, fr in AGES_EN:
        t = motif.sub(fr, t)
    return " ".join(COUPE_EN.sub("", t).split())


COULEUR_REPETEE = re.compile(r" - ([^,]+), \1$")
MARQUES_ECRITURE = {"dr. martens": "Dr. Martens", "adidas": "adidas", "adidas originals": "adidas Originals", "jjxx": "JJXX", "ugg": "UGG",
                    "asics": "ASICS", "puma": "PUMA"}


def cle_marque(b):
    return re.sub(r"[^a-z0-9]", "", (b or "").lower())


def cle_titre(t):
    return " ".join(re.sub(r"[^a-z0-9àâäçéèêëîïôöùûüÿ]+", " ", (t or "").lower()).split())


def offres_pub(chemin="public/campagne/pub-soldes.json"):
    """Offres de la publicité (02/01/2027) : jamais écartées par le dédoublonnage des coloris ni par
    la sélection des gros catalogues. Cause constatée : la doudoune Napapijri « tea leaf » de la vidéo
    (même titre, même prix que la « black ») et la veste adidas Tech Apparel disparaissaient au profit
    d'un autre coloris ou sous le plafond de Direct Running, alors qu'elles étaient en stock chez la
    boutique au prix annoncé. Reconnues par identifiant exact ou même article/coloris (Superdry, Puma)."""
    try:
        offres = json.load(open(chemin)).get("offres") or []
    except Exception:
        return set(), []
    exacts, prefixes = set(), []
    for o in offres:
        i = str(o.get("id") or "")
        if not i:
            continue
        exacts.add(i)
        m = re.match(r"^(awin-D\d+-\d+_\d+_)\d{8,14}$", i) or re.match(r"^(awin-D\d+-[0-9A-Z]+?)\d{3}$", i)
        if m:
            prefixes.append(m.group(1))
    return exacts, prefixes


PUB = (set(), [])


def protegee(d):
    i = str(d.get("id") or "")
    return i in PUB[0] or any(i.startswith(p) for p in PUB[1])


def nettoyage(deals):
    """Retire le hors-sujet, unifie l'écriture des marques et supprime les doublons."""
    gardes = []
    for d in deals:
        # Images Superdry : « ?format=jpg&width=1200 » renvoie une erreur 400 (cartes masquées).
        if "laguna-live.sd.co.uk" in (d.get("image_url") or ""):
            d["image_url"] = d["image_url"].split("?")[0]
        # JD Sports répète la couleur : « … Bébé - Jaune, Jaune » → « … Bébé - Jaune ».
        d["title"] = COULEUR_REPETEE.sub(r" - \1", d.get("title") or "")
        if re.search(r"Inn FR$", d.get("merchant") or ""):
            d["title"] = titre_francais(d["title"])
        m = (d.get("brand") or "").strip().lower()
        if m in MARQUES_HORS_PERIMETRE or ARTICLES_HORS_PERIMETRE.search(d.get("title") or ""):
            continue
        # Wilson vendu par Wilson (Daisycon, 24/12/2026) : ses vêtements restent ; le matériel est déjà
        # écarté à l'import (supabase/functions/import-awin-feed, wilsonRetenu).
        if m in MARQUES_SNEAKERS_SEULEMENT and d.get("category") != "sneakers" and d.get("merchant") not in BOUTIQUES_DE_MARQUE:
            continue
        gardes.append(d)
    # Écriture des marques : la forme imposée, sinon la plus fréquente (en évitant le tout-majuscules).
    variantes = defaultdict(Counter)
    for d in gardes:
        b = (d.get("brand") or "").strip()
        if b:
            variantes[cle_marque(b)][b] += 1
    ecriture = {}
    for k, c in variantes.items():
        impose = MARQUES_ECRITURE.get(next(iter(c)).lower())
        choix = impose or max(c, key=lambda b: (c[b], not b.isupper()))
        ecriture[k] = choix.title() if not impose and choix.islower() else choix  # « new era » → « New Era »
    for d in gardes:
        b = (d.get("brand") or "").strip()
        if b:
            d["brand"] = ecriture[cle_marque(b)]
    # Doublons : même titre et même prix (autres coloris chez le même marchand, ou même article
    # chez deux boutiques). On garde 3 coloris pour une sneaker, 1 pour le reste.
    vus, resultat = Counter(), []
    # les offres de la pub passent en premier : c'est leur coloris qui est gardé
    for d in sorted(gardes, key=lambda d: (not protegee(d), -float(d.get("discount_percent") or 0))):
        cle = (cle_marque(d.get("brand")), cle_titre(d.get("title")), round(float(d.get("sale_price") or 0), 2))
        if protegee(d):
            vus[cle] += 1
            resultat.append(d)
            continue
        if vus[cle] >= (COLORIS_MAX if d.get("category") == "sneakers" else 1):
            continue
        vus[cle] += 1
        resultat.append(d)
    ordre = {id(d): i for i, d in enumerate(deals)}
    return sorted(resultat, key=lambda d: ordre[id(d)])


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
    garder = {id(d) for d in deals if protegee(d)}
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
    if "--test" in sys.argv:
        PUB = ({"awin-65156-42964797285"}, ["awin-D14965-1040607500838D8B"])
        base = {"brand": "Napapijri", "title": "Doudoune Napapijri A-Molveno Stand", "sale_price": 91.53, "discount_percent": 62, "merchant": "Direct Running FR", "category": "vestes", "image_url": "x"}
        noire = dict(base, id="awin-65156-42671891318", discount_percent=63)
        verte = dict(base, id="awin-65156-42964797285")
        r = nettoyage([noire, verte])
        assert [d["id"] for d in r] == ["awin-65156-42964797285"], r
        kaki = {"id": "awin-D14965-1040607500838D8B003", "brand": "Superdry", "title": "Superdry Veste", "sale_price": 69.99, "discount_percent": 30, "merchant": "Superdry FR", "category": "vestes", "image_url": "x"}
        banal = [dict(kaki, id=f"s{i}", title=f"Superdry Article {i}", discount_percent=70) for i in range(900)]
        r = selection(banal + [dict(kaki, discount_percent=1)])
        assert any(d["id"] == kaki["id"] for d in r)
        print("selection-marchands : tests OK")
        sys.exit(0)
    PUB = offres_pub()
    print(f"::notice::Offres de la pub protégées : {len(PUB[0])}")
    chemin = sys.argv[1]
    deals = json.load(open(chemin))
    n0 = len(deals)
    deals = nettoyage(deals)
    print(f"::notice::Nettoyage : {n0 - len(deals)} offres retirées (hors périmètre, doublons) sur {n0}")
    avant = Counter(d.get("merchant") for d in deals)
    retenus = selection(deals)
    apres = Counter(d.get("merchant") for d in retenus)
    for m in PLAFONDS:
        print(f"::notice::Sélection {m} : {apres.get(m, 0)} offres gardées sur {avant.get(m, 0)}")
    json.dump(retenus, open(chemin, "w"), ensure_ascii=False)
