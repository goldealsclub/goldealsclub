"""Convertit un flux produits Kwanko (CSV à tabulations, configuration « Goldeals catalogue »)
au format de colonnes Awin lu par supabase/functions/import-awin-feed, pour l'importer comme
les autres flux (fid « K<programme> »).

Usage : python3 scripts/kwanko-vers-awin.py <flux Kwanko> <programme> <nom du marchand> <sortie>

Colonnes Kwanko (flux v4, boutiques Shopify comme Kaporal et Geographical Norway) : EAN,
ProductName, ProductSKU, Id, ParentId, Price (« 64.90 EUR »), CompareAtPrice, Category,
ProductURL (lien de suivi Kwanko), ProductURLClean, imageURL, AdditionalImageURL,
ManufacturerName, Description, DeliveryCost, DeliveryTime, Availability, InStock, Quantity,
Color, Size, Gender, Material, Condition, Adult, PromoIndicator. Les noms sont lus sans tenir
compte de la casse, avec quelques variantes courantes, car chaque annonceur a son propre flux.

Seules les vraies promos en stock sont gardées (prix barré > prix) : le site n'affiche
rien d'autre, et le fichier reste petit.
"""
import csv
import re
import sys

csv.field_size_limit(10_000_000)

COLONNES = [
    "aw_deep_link", "product_name", "aw_product_id", "merchant_id", "merchant_name", "description",
    "merchant_category", "search_price", "rrp_price", "brand_name", "merchant_deep_link", "large_image",
    "gender", "currency", "ean", "Fashion:size", "in_stock", "source",
]

# Variantes de noms de colonnes, par ordre de préférence (en minuscules).
CHAMPS = {
    "titre": ["productname", "name", "title", "nom"],
    "id": ["id", "productsku", "sku", "productid", "ean"],
    "prix": ["price", "saleprice", "prix"],
    "barre": ["compareatprice", "oldprice", "price_old", "priceold", "rrp", "prixbarre"],
    "lien": ["producturl", "url", "trackingurl", "link"],
    "propre": ["producturlclean"],
    "image": ["imageurl", "image", "image_link", "largeimage"],
    "marque": ["manufacturername", "brand", "marque"],
    "categorie": ["category", "categorie", "productcategory"],
    "description": ["description"],
    "genre": ["gender", "genre"],
    "taille": ["size", "taille"],
    "couleur": ["color", "colour", "couleur"],
    "ean": ["ean", "gtin"],
    "stock": ["instock", "availability", "stock"],
}


def nombre(v):
    """« 64.90 EUR », « 64,90 », « 64.90 » → 64.9 ; 0 si illisible."""
    m = re.search(r"\d+(?:[.,]\d+)?", (v or "").replace("\u00a0", "").replace(" ", ""))
    return float(m.group(0).replace(",", ".")) if m else 0.0


def propre(v):
    return re.sub(r"\s+", " ", (v or "")).strip()


def en_stock(v):
    v = (v or "").strip().lower()
    return v not in ("0", "false", "non", "no", "out_of_stock", "out of stock", "outofstock", "rupture")


def titre(t, taille, couleur):
    t = propre(t)
    # Kaporal : « AIPTERORAL BASIC Kaporal Homme - Doudoune - Noir - S » → taille retirée.
    if taille and t.lower().endswith(f" - {taille.lower()}"):
        t = t[: -len(f" - {taille}")]
    elif taille and t.lower().endswith(f" {taille.lower()}") and len(taille) <= 4:
        t = t[: -len(taille) - 1]
    return t.strip(" -,")


def convertir(src, prog, marchand, dst):
    gardes = total = 0
    with open(src, encoding="utf-8-sig", errors="replace", newline="") as f:
        echantillon = f.read(4096)
        f.seek(0)
        sep = "\t" if echantillon.count("\t") >= echantillon.count(";") else ";"
        lecteur = csv.DictReader(f, delimiter=sep)
        noms = {(c or "").strip().lower(): c for c in (lecteur.fieldnames or [])}

        def col(r, cle):
            for n in CHAMPS[cle]:
                if n in noms:
                    v = r.get(noms[n])
                    if v not in (None, ""):
                        return v
            return ""

        with open(dst, "w", encoding="utf-8", newline="") as out:
            w = csv.writer(out)
            w.writerow(COLONNES)
            for r in lecteur:
                total += 1
                prix, barre = nombre(col(r, "prix")), nombre(col(r, "barre"))
                if not (barre > prix > 0) or not en_stock(col(r, "stock")):
                    continue
                image = re.sub(r"^http://", "https://", col(r, "image").strip())
                ident = col(r, "id").strip()
                lien = col(r, "lien").strip()
                if not image or not ident or not lien.startswith("http"):
                    continue
                taille = propre(col(r, "taille"))
                w.writerow([
                    lien, titre(col(r, "titre"), taille, propre(col(r, "couleur"))), ident, f"K{prog}", marchand,
                    propre(col(r, "description"))[:1500], propre(col(r, "categorie")).replace("|", " > "),
                    f"{prix:.2f}", f"{barre:.2f}", propre(col(r, "marque")) or marchand.replace(" FR", ""),
                    # Pas d'adresse directe : dans le flux configuré, ProductURLClean est aussi un lien
                    # de suivi (sous-domaine de la boutique, ex. enx.kaporal.fr/?P513…V4).
                    "", image, propre(col(r, "genre")), "EUR",
                    re.sub(r"\D", "", col(r, "ean")), taille[:24], "1", "kwanko",
                ])
                gardes += 1
    print(f"::notice::Kwanko {prog} ({marchand}) : {gardes} promos en stock sur {total} lignes")
    return gardes, total


def test():
    import os
    import tempfile
    entete = ["EAN", "ProductName", "Id", "Price", "CompareAtPrice", "Category", "ProductURL", "ProductURLClean",
              "imageURL", "ManufacturerName", "Description", "InStock", "Size", "Gender"]
    lignes = [
        ["3664138638961", "AIPTERORAL BASIC Kaporal Homme - Doudoune - Noir - S", "59837245817166", "64.90 EUR", "99.00 EUR",
         "Apparel & Accessories > Clothing > Outerwear", "https://enx.kaporal.fr/?P513DF758F0C915S1UB413be301000V4",
         "https://enx.kaporal.fr/?P513DF758F0C915S1UB413be311000V4", "https://cdn.shopify.com/a.jpg", "Kaporal",
         'La doudoune "AIPTERORAL"\tcourte', "1", "S", "Homme"],
        ["1", "Plein tarif - M", "2", "99.00 EUR", "99.00 EUR", "x", "https://enx.kaporal.fr/?P5", "", "https://c/b.jpg", "Kaporal", "", "1", "M", ""],
        ["2", "Rupture - 28", "3", "39.90 EUR", "79.90 EUR", "x", "https://enx.kaporal.fr/?P6", "", "https://c/c.jpg", "Kaporal", "", "0", "28", ""],
    ]
    with tempfile.TemporaryDirectory() as d:
        src, dst = os.path.join(d, "k.tsv"), os.path.join(d, "k.csv")
        with open(src, "w", encoding="utf-8", newline="") as f:
            csv.writer(f, delimiter="\t", quoting=csv.QUOTE_ALL).writerows([entete] + lignes)
        assert convertir(src, "81399", "Kaporal FR", dst) == (1, 3)
        r = next(csv.DictReader(open(dst, encoding="utf-8")))
        assert r["product_name"] == "AIPTERORAL BASIC Kaporal Homme - Doudoune - Noir", r["product_name"]
        assert (r["search_price"], r["rrp_price"], r["merchant_id"], r["Fashion:size"]) == ("64.90", "99.00", "K81399", "S")
        assert r["aw_deep_link"].startswith("https://enx.kaporal.fr/?P5") and r["merchant_deep_link"] == ""
    print("kwanko-vers-awin : tests OK")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--test"]:
        test()
    else:
        convertir(*sys.argv[1:5])
