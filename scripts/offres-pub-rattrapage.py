#!/usr/bin/env python3
"""Offres de la pub : rattrapées après la fabrication du catalogue (02/01/2027).

Cause constatée : la fonction deals-json ne lit qu'une partie des lignes des très gros flux
(Direct Running : 9 000 lignes, une par taille, sur ~32 000 importées), dans l'ordre d'import. La
veste adidas Tech Apparel (29,43 €) et la doudoune Napapijri A-Molveno verte (91,53 €) de la vidéo
étaient bien dans le flux Awin, en stock, au prix annoncé, mais tombaient certains jours hors de
cette fenêtre : elles disparaissaient du site alors que la boutique les vendait.

Ce script relit directement dans la base locale les offres de public/campagne/pub-soldes.json
(identifiant exact, ou même article et coloris pour Superdry et Puma), réunit leurs tailles et les
ajoute au catalogue si elles n'y sont pas. Si le même article (même boutique, même photo) est déjà
présent sous l'identifiant d'une autre taille, il reprend l'identifiant de la pub (le lien de la
fiche et le contrôle de la pub restent stables). Rien n'est inventé : seulement des lignes du flux.

Usage : python3 scripts/offres-pub-rattrapage.py /tmp/deals.json   (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
        python3 scripts/offres-pub-rattrapage.py --test
"""
import json, os, re, sys, urllib.parse, urllib.request

CHAMPS = ("id,title,brand,category,gender,gender_label,sale_price,original_price,discount_percent,image_url,product_url,"
          "affiliate_url,ean,size,merchant,source,currency,promo_start_date,promo_end_date,is_super_deal,deal_level,"
          "flame_count,popularity,saved,detected_at")


def filtres(offres):
    """Requêtes PostgREST : identifiants exacts, puis préfixes article + coloris."""
    exacts, prefixes = [], []
    for o in offres:
        i = str(o.get("id") or "")
        if not i:
            continue
        exacts.append(i)
        m = re.match(r"^(awin-D\d+-\d+_\d+_)\d{8,14}$", i) or re.match(r"^(awin-D\d+-[0-9A-Z]+?)\d{3}$", i)
        if m:
            prefixes.append(m.group(1))
    return exacts, prefixes


def lire(url, cle, requete):
    req = urllib.request.Request(f"{url}/rest/v1/deals?select={CHAMPS}&{requete}", headers={"apikey": cle, "Authorization": f"Bearer {cle}"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def fusionner(deals, lignes, offres):
    """Ajoute (ou rattache) les offres de la pub trouvées dans `lignes`. Renvoie le journal."""
    exacts, prefixes = filtres(offres)
    journal = []
    par_image = {}
    for i, d in enumerate(deals):
        par_image[(d.get("merchant"), (d.get("image_url") or "").strip())] = i
    ids = {d.get("id") for d in deals}
    # une offre par article (boutique + photo), tailles réunies
    groupes = {}
    for l in lignes:
        k = (l.get("merchant"), (l.get("image_url") or "").strip())
        g = groupes.setdefault(k, {"lignes": [], "tailles": []})
        g["lignes"].append(l)
        if l.get("size"):
            g["tailles"].append(str(l["size"]))
    for k, g in groupes.items():
        # l'identifiant de la pub s'il est dans le groupe, sinon la première ligne
        vise = next((l for l in g["lignes"] if l.get("id") in exacts), None) or next((l for l in g["lignes"] if any(str(l.get("id", "")).startswith(p) for p in prefixes)), None)
        if not vise or not (float(vise.get("original_price") or 0) > float(vise.get("sale_price") or 0) > 0):
            continue
        offre = {kk: v for kk, v in vise.items() if kk != "size"}
        # seulement les tailles vendues au même prix (Napapijri : XS-M à 91,53 €, L à 240 €, XL à 219 €)
        tailles = [str(l["size"]) for l in g["lignes"] if l.get("size") and abs(float(l.get("sale_price") or 0) - float(vise.get("sale_price") or 0)) < 0.01]
        if tailles:
            offre["sizes"] = list(dict.fromkeys(tailles))[:60]
            offre["tailles_au_prix"] = True  # seulement les tailles vendues à ce prix (vérifié dans le flux)
        if offre["id"] in ids:
            continue
        if k in par_image:
            ancien = deals[par_image[k]]["id"]
            if ancien in exacts or any(str(ancien).startswith(p) for p in prefixes):
                continue  # déjà reconnue par le site (même article et coloris)
            deals[par_image[k]]["id"] = offre["id"]
            journal.append(f"{offre['id']} : déjà au catalogue sous {ancien} (autre taille), identifiant de la pub repris")
        else:
            deals.append(offre)
            journal.append(f"{offre['id']} : rattrapée ({offre.get('brand')} « {offre.get('title')} », {offre.get('sale_price')} €, {len(offre.get('sizes') or [])} taille(s))")
        ids.add(offre["id"])
    return journal


def tester():
    offres = [{"id": "awin-65156-1"}, {"id": "awin-D17002-404486_09_4070032660578"}]
    l = lambda i, img, s, t="T": {"id": i, "merchant": "M", "image_url": img, "sale_price": 29.43, "original_price": 75, "size": s, "title": t, "brand": "B"}
    deals = [{"id": "awin-D17002-404486_09_111", "merchant": "M", "image_url": "p.jpg"}]
    j = fusionner(deals, [l("awin-65156-1", "a.jpg", "S"), l("awin-65156-2", "a.jpg", "M"), dict(l("awin-65156-3", "a.jpg", "L"), sale_price=240), l("awin-D17002-404486_09_222", "p.jpg", "42")], offres)
    assert any(d["id"] == "awin-65156-1" and d["sizes"] == ["S", "M"] for d in deals), deals
    assert not any(d["id"] == "awin-D17002-404486_09_222" for d in deals), "ni doublon ni changement pour une offre déjà présente par préfixe"
    # sans prix barré : rien
    d2 = []
    fusionner(d2, [dict(l("awin-65156-1", "a.jpg", "S"), original_price=None)], offres)
    assert d2 == []
    print("offres-pub-rattrapage : tests OK")


if __name__ == "__main__":
    if "--test" in sys.argv:
        tester()
        sys.exit(0)
    chemin = sys.argv[1]
    try:
        offres = json.load(open("public/campagne/pub-soldes.json")).get("offres") or []
    except Exception:
        print("::notice::Offres de la pub : aucun fichier de campagne")
        sys.exit(0)
    url, cle = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not (url and cle and offres):
        print("::warning::Offres de la pub : base locale indisponible, rien rattrapé")
        sys.exit(0)
    exacts, prefixes = filtres(offres)
    lignes = []
    try:
        lignes += lire(url, cle, "id=in.(" + ",".join(urllib.parse.quote(f'"{i}"') for i in exacts) + ")")
        for p in prefixes:
            lignes += lire(url, cle, "id=like." + urllib.parse.quote(p + "*"))
        # toutes les tailles des articles trouvés (même boutique, même photo)
        for l in list(lignes):
            img = l.get("image_url")
            if img:
                lignes += lire(url, cle, "merchant=eq." + urllib.parse.quote(l["merchant"]) + "&image_url=eq." + urllib.parse.quote(img))
    except Exception as e:
        print(f"::warning::Offres de la pub : lecture de la base impossible ({e}), rien rattrapé")
        sys.exit(0)
    vus, uniques = set(), []
    for l in lignes:
        if l.get("id") not in vus:
            vus.add(l.get("id")); uniques.append(l)
    deals = json.load(open(chemin))
    journal = fusionner(deals, uniques, offres)
    json.dump(deals, open(chemin, "w"), ensure_ascii=False)
    for j in journal:
        print(f"::notice::Offre de la pub {j}")
    if not journal:
        print("::notice::Offres de la pub : toutes déjà au catalogue (ou absentes du flux de cette nuit)")
