"""Convertit un flux produits Daisycon (CSV « ; ») au format de colonnes Awin
lu par supabase/functions/import-awin-feed, pour l'importer comme les autres flux.

Usage : python3 scripts/daisycon-vers-awin.py <flux Daisycon> <programme> <nom du marchand> <sortie>

Seules les vraies promos en stock sont gardées (prix barré > prix) : le site n'affiche
rien d'autre, et le fichier reste petit.
"""
import csv
import re
import sys

TEST = sys.argv[1:] == ["--test"]
if not TEST:
    src, prog, marchand, dst = sys.argv[1:5]
csv.field_size_limit(10_000_000)

COLONNES = [
    "aw_deep_link", "product_name", "aw_product_id", "merchant_id", "merchant_name", "description",
    "merchant_category", "search_price", "rrp_price", "brand_name", "merchant_deep_link", "large_image",
    "gender", "currency", "ean", "Fashion:size", "in_stock", "source",
]


def nombre(v):
    try:
        return float((v or "").replace(",", "."))
    except ValueError:
        return 0.0


def propre(v):
    return re.sub(r"\s+", " ", (v or "")).strip()


# Citadium : « Marque - Type - Taille M », sans nom de modèle dans le flux. On en fait
# « Type Marque – Couleur » (« Baskets New Balance – Bleu ») : la taille n'a rien à faire
# dans le titre, et la couleur distingue les modèles d'une même marque.
CITADIUM = re.compile(r"^(?P<marque>.+?) - (?P<type>.+?) - Taille\b.*$", re.I)
# Citadium : sous-vêtements et lingerie hors du site.
CITADIUM_HORS = re.compile(r"sous-v[êe]tements|lingerie|culotte|soutien-gorge|maillots? de bain", re.I)


# Espace Luxe (Daisycon) : Giglio 19810 et Stella McCartney 15224.
LUXE = ("19810", "15224")
# Giglio : « PHILIPP PLEIN Baskets Homme couleur Blanc » (marque en capitales, sans nom de modèle).
# On en fait « Baskets Philipp Plein Homme – Blanc », sur le modèle des titres Citadium.
LUXE_TITRE = re.compile(r"^(?P<marque>(?:[A-ZÀ-ÖØ-Þ0-9&'.\-]{2,} )+)(?P<reste>[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ].*)$")
LUXE_COULEUR = re.compile(r"^(?P<type>.+?)\s+(?P<genre>Homme|Femme|Enfant|Fille|Garçon|Unisexe)?\s*couleur\s+(?P<couleur>.+)$", re.I)
# Chaussures de l'espace Luxe : seulement les baskets (ni talons, ni escarpins, ni bottes, ni
# « chaussures » sans précision : le site ne parle que de sneakers et de streetwear).
LUXE_CHAUSSURES = re.compile(r"chaussures?|bottes?|bottines?|escarpins?|sandales?|mocassins?|ballerines?|mules?|derbies|richelieu|sabots?|espadrilles?|tongs?|slingback|babies", re.I)
LUXE_BASKETS = re.compile(r"baskets?|sneakers?", re.I)
MARQUES_CASSE = {"ADIDAS": "adidas", "ADIDAS ORIGINALS": "adidas Originals", "PUMA": "PUMA", "UGG": "UGG",
                 "DSQUARED2": "Dsquared2", "MSGM": "MSGM", "DKNY": "DKNY", "A.P.C.": "A.P.C.", "MCM": "MCM"}


def casse_marque(m):
    m = propre(m)
    if m.upper() in MARQUES_CASSE:
        return MARQUES_CASSE[m.upper()]
    return " ".join(w if len(w) <= 2 else w[:1] + w[1:].lower() for w in m.split(" "))


def titre_luxe(t):
    m = LUXE_TITRE.match(t)
    if not m:
        return t
    marque = casse_marque(m.group("marque"))
    reste = m.group("reste").strip()
    c = LUXE_COULEUR.match(reste)
    if c:
        genre = f" {c.group('genre').capitalize()}" if c.group("genre") else ""
        return f"{c.group('type').strip()} {marque}{genre} – {c.group('couleur').strip()}"
    return f"{marque} {reste}"


def luxe_hors_sujet(r):
    t = propre(r.get("title"))
    return bool(LUXE_CHAUSSURES.search(t)) and not LUXE_BASKETS.search(t)


def titre(r):
    t = propre(r.get("title"))
    if prog in LUXE:
        return titre_luxe(t)
    m = CITADIUM.match(t)
    if m:
        genre = m.group("type").strip()
        genre = genre[:1].upper() + genre[1:]
        couleur = propre(r.get("color_primary"))
        t = f"{genre} {m.group('marque').strip()}"
        return f"{t} – {couleur[:1].upper() + couleur[1:].lower()}" if couleur else t
    # Superdry : « … Navy Taille: XXL » ; PUMA : « …, Vêtements, Rouge, S ».
    t = re.sub(r"\s*Taille\s*:.*$", "", t, flags=re.I)
    if t.count(", ") >= 2:
        t = t.split(", ")[0]
    # Tradeinn : « Globe Mojo 2.0 Trainers Vert EU 44 Homme » → taille retirée.
    taille = propre(r.get("size"))
    if taille and taille.lower() not in ("one size", "taille unique") and f" {taille} " in f" {t} ":
        t = re.sub(r"\s+", " ", f" {t} ".replace(f" {taille} ", " ", 1)).strip()
    return t.strip(" ,")


def marque(r):
    b = propre(r.get("brand"))
    if prog in LUXE:
        m = LUXE_TITRE.match(propre(r.get("title")))
        if m and propre(m.group("marque")).lower() == b.lower():
            return casse_marque(m.group("marque"))
    m = CITADIUM.match(propre(r.get("title")))
    if m and m.group("marque").strip().lower() == b.lower():
        return m.group("marque").strip()
    return b


def test():
    global prog
    prog = "19810"
    assert titre({"title": "PHILIPP PLEIN Baskets Homme couleur Blanc"}) == "Baskets Philipp Plein Homme – Blanc"
    assert titre({"title": "ADIDAS ORIGINALS Baskets Homme couleur Noir"}) == "Baskets adidas Originals Homme – Noir"
    assert titre({"title": "VEJA Sneakers V-82 en cuir O. T."}) == "Veja Sneakers V-82 en cuir O. T."
    assert titre({"title": "ALAÏA Chaussures à Talons Femme couleur Noir"}) == "Chaussures à Talons Alaïa Femme – Noir"
    assert marque({"title": "JUST CAVALLI Baskets Femme couleur Noir", "brand": "Just cavalli"}) == "Just Cavalli"
    assert marque({"title": "Robe", "brand": "Giglio"}) == "Giglio"
    assert luxe_hors_sujet({"title": "AMINA MUADDI Bottes Femme couleur Marron"})
    assert luxe_hors_sujet({"title": "BURBERRY Chaussures Femme couleur Gris"})
    assert luxe_hors_sujet({"title": "JUST CAVALLI Escarpin Femme couleur Fuchsia"})
    assert not luxe_hors_sujet({"title": "VEJA Baskets Femme couleur Blanc"})
    assert not luxe_hors_sujet({"title": "STONE ISLAND Veste Homme couleur Noir"})
    prog = "17192"
    assert titre({"title": "Nike - Baskets - Taille 40", "color_primary": "bleu"}) == "Baskets Nike – Bleu"
    print("daisycon-vers-awin : tests OK")


if TEST:
    test()
    sys.exit(0)

gardes = total = 0
with open(src, encoding="utf-8-sig", errors="replace", newline="") as f, open(dst, "w", encoding="utf-8", newline="") as out:
    w = csv.writer(out)
    w.writerow(COLONNES)
    for r in csv.DictReader(f, delimiter=";"):
        total += 1
        prix, barre = nombre(r.get("price")), nombre(r.get("price_old"))
        if not (barre > prix > 0) or (r.get("in_stock") or "").lower() == "false":
            continue
        if prog == "17192" and CITADIUM_HORS.search(f"{r.get('category_path')} {r.get('title')}"):
            continue
        if prog in LUXE and luxe_hors_sujet(r):
            continue
        image = (r.get("image_large") or r.get("image_default") or r.get("image_medium") or "").strip()
        image = re.sub(r"^http://", "https://", image)
        # Superdry : le service d'images refuse désormais « width=1200 » (erreur 400, images
        # invisibles sur le site) ; sans paramètre, il sert l'image en 445 × 543.
        if "laguna-live.sd.co.uk" in image:
            image = image.split("?")[0]
        ident = (r.get("sku") or r.get("model") or r.get("ean") or "").strip()
        if not image or not ident or not r.get("link"):
            continue
        w.writerow([
            r["link"].strip(), titre(r), ident, f"D{prog}", marchand, propre(r.get("description"))[:1500],
            propre(r.get("category_path")).replace("|", " > "), f"{prix:.2f}", f"{barre:.2f}",
            marque(r), "", image, propre(r.get("gender_target")), r.get("currency") or "EUR",
            (r.get("ean") or "").strip(), propre(r.get("size"))[:24], "1", "daisycon",
        ])
        gardes += 1

print(f"::notice::Daisycon {prog} ({marchand}) : {gardes} promos en stock sur {total} lignes")
