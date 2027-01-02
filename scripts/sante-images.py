#!/usr/bin/env python3
"""Santé des images : contrôle offre par offre avant publication du catalogue (02/01/2027).

Complète scripts/verification-images.py (contrôle par boutique, échantillon) : des images
cassées isolées passaient (awin-70847-45361701831 Training Fit, awin-65156-43829759272
Direct Running, image blazimg introuvable en direct comme par le proxy). Sur le site, la
carte disparaissait et laissait un trou dans la grille.

Chaque nuit, pour chaque offre :
  1. l'image d'origine puis l'image telle que le site l'affiche (proxy wsrv.nl) ;
     - réponse 200, type « image/… », dimensions lues dans les premiers octets (PNG, JPEG,
       WebP, GIF) : au moins 200 px de côté ;
  2. en cas d'échec, l'adresse sans paramètres puis les variantes connues (… _1200x → _800x) :
     si l'une fonctionne, elle remplace l'image (offre « récupérée ») ;
  3. sinon, nouvel essai quelques secondes plus tard ; si l'échec se confirme, l'offre est
     retirée du catalogue de la nuit (elle revient dès que son image refonctionne).

Contrôle progressif avec cache (branche « data », images-cache.json.gz) : une image valide
est recontrôlée au bout de 7 jours, une image en échec à chaque passage. Nombre de contrôles
par nuit borné : les offres pas encore contrôlées restent en ligne (le site garde son
affichage de secours « Photo momentanément indisponible »).
Offres des publicités (public/campagne/pub-soldes.json) : jamais retirées, signalées dans le rapport.
Sécurité : si plus de 5 % des images contrôlées échouent (panne réseau, proxy en panne), rien
n'est retiré et une alerte est écrite dans le rapport.

Rapport : public/images.json (/admin → Santé des images).
Usage : python3 scripts/sante-images.py deals.json cache.json.gz rapport.json [--appliquer]
        python3 scripts/sante-images.py --test
"""
import gzip
import json
import re
import struct
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

ENTETES = {"User-Agent": "Mozilla/5.0 (compatible; GoldealsClub-sante-images)", "Range": "bytes=0-65535"}
COTE_MIN = 200
REVALIDER_JOURS = 7
BUDGET = 9000          # contrôles au plus par nuit (≈ 10 min avec 48 connexions)
SEUIL_SECURITE = 0.05  # au-delà, rien n'est retiré (panne générale plutôt qu'images cassées)
FILS = 48


def dimensions(o):
    """Largeur, hauteur lues dans l'en-tête du fichier (None si format inconnu)."""
    try:
        if o[:8] == b"\x89PNG\r\n\x1a\n":
            return struct.unpack(">II", o[16:24])
        if o[:6] in (b"GIF87a", b"GIF89a"):
            return struct.unpack("<HH", o[6:10])
        if o[:4] == b"RIFF" and o[8:12] == b"WEBP":
            t = o[12:16]
            if t == b"VP8X":
                return (int.from_bytes(o[24:27], "little") + 1, int.from_bytes(o[27:30], "little") + 1)
            if t == b"VP8 ":
                w, h = struct.unpack("<HH", o[26:30])
                return (w & 0x3FFF, h & 0x3FFF)
            if t == b"VP8L":
                b = int.from_bytes(o[21:25], "little")
                return ((b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1)
        if o[:2] == b"\xff\xd8":
            i = 2
            while i + 9 < len(o):
                if o[i] != 0xFF:
                    i += 1
                    continue
                m = o[i + 1]
                if m in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                    h, w = struct.unpack(">HH", o[i + 5:i + 9])
                    return (w, h)
                if m in (0xD8, 0x01) or 0xD0 <= m <= 0xD7:
                    i += 2
                    continue
                i += 2 + struct.unpack(">H", o[i + 2:i + 4])[0]
        if o[:12].find(b"ftypavif") >= 0 or o[4:12] == b"ftypavif":
            j = o.find(b"ispe")
            if j > 0:
                return struct.unpack(">II", o[j + 8:j + 16])
    except Exception:
        return None
    return None


def lire(url, timeout=15):
    """(ok, raison) pour une adresse d'image."""
    try:
        req = urllib.request.Request(url, headers=ENTETES)
        with urllib.request.urlopen(req, timeout=timeout) as r:
            type_ = (r.headers.get("Content-Type") or "").lower()
            debut = r.read(65536)
            if r.status not in (200, 206):
                return False, f"http_{r.status}"
            if not type_.startswith("image/"):
                return False, "pas_une_image"
            if len(debut) < 300:
                return False, "fichier_vide"
            dim = dimensions(debut)
            if dim and min(dim) < COTE_MIN:
                return False, "trop_petite"
            return True, ""
    except urllib.error.HTTPError as e:
        return False, f"http_{e.code}"
    except Exception as e:
        return False, "delai" if "timed out" in str(e).lower() else "reseau"


def par_proxy(url):
    return "https://wsrv.nl/?url=" + urllib.parse.quote(re.sub(r"^https?://", "", url), safe="") + "&w=400&output=webp&q=80"


def interieure(url):
    """Image d'origine derrière l'enveloppe Awin (images2.productserve.com/?…&url=ssl:cdn…)."""
    if "productserve.com" in url:
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query).get("url")
        if q:
            return "https://" + re.sub(r"^(ssl:|https?://)", "", q[0])
    return url


def variantes(url):
    """Autres tailles officielles de LA MÊME photo (même fichier, même produit, même coloris) :
    jamais une autre photo. Vérifiées le 02/01/2027 sur les 30 images en échec :
      - blazimg (Direct Running, Training Fit…) : « …_1200x.webp » supprimé, « …_2000x2000.webp » servi ;
      - Dr. Martens (Amplience) : « drmartens/31060362.80.png » supprimé, « drmartens/NX_31060362.80.png » servi."""
    v = []
    url = interieure(url)
    if "blazimg.com" in url:
        v.append(re.sub(r"_1200x(\.\w+)(\?.*)?$", r"_2000x2000\1", url))
    m = re.search(r"(amplience\.net/i/drmartens/)(\d)", url)
    if m:
        v.append(url[:m.start(2)] + "NX_" + url[m.start(2):])
    sans = url.split("?")[0]
    if sans != url:
        v.append(sans)
    m = re.search(r"_(\d{3,4})x(\.\w+)?$", sans)
    if m:
        for t in ("800", "600"):
            v.append(sans[:m.start(1)] + t + sans[m.end(1):])
    return [x for x in dict.fromkeys(v) if x != url]


def controler(url):
    """{etat: valide|recuperee|defectueuse, raison, image?}"""
    # l'image d'origine d'abord (le site y revient si le proxy échoue), puis le proxy :
    # moins de requêtes vers wsrv.nl, qui limite le nombre d'appels
    ok2, raison2 = lire(url)
    if ok2:
        return {"etat": "valide"}
    ok, raison = lire(par_proxy(url))
    if ok:
        return {"etat": "valide"}
    for v in variantes(url):
        if lire(v)[0]:
            return {"etat": "recuperee", "image": v, "raison": raison2 or raison}
    time.sleep(3)
    if lire(url, 25)[0] or lire(par_proxy(url), 25)[0]:
        return {"etat": "valide"}
    return {"etat": "defectueuse", "raison": raison2 or raison}


def charger_cache(chemin):
    try:
        with gzip.open(chemin, "rt") as f:
            return json.load(f)
    except Exception:
        return {}


def a_controler(entree, maintenant):
    if not entree:
        return True
    if entree.get("etat") not in ("valide", "recuperee"):
        return True
    try:
        return maintenant - datetime.fromisoformat(entree["t"]) > timedelta(days=REVALIDER_JOURS)
    except Exception:
        return True


# délais, serveur injoignable, trop de requêtes : rien ne prouve que l'image a disparu
NON_PROBANTES = {"delai", "reseau", "http_429", "http_408"}


def hote(u):
    try:
        return urllib.parse.urlsplit(u).hostname or ""
    except Exception:
        return ""


def prefixes_pub(chemin):
    """Offres des publicités (public/campagne/pub-soldes.json) : jamais retirées par ce contrôle
    (une offre de la pub retirée apparaîtrait « épuisée » aux personnes qui cliquent sur la pub).
    Même correspondance que src/lib/pub-correspondance.js : identifiant exact, « cle », ou même
    article/coloris quand seule la taille représentée change (Superdry, Puma)."""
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
        if o.get("cle"):
            prefixes.append(str(o["cle"]))
        m = re.match(r"^(awin-D\d+-\d+_\d+_)\d{8,14}$", i) or re.match(r"^(awin-D\d+-[0-9A-Z]+?)\d{3}$", i)
        if m:
            prefixes.append(m.group(1))
    return exacts, prefixes


def traiter(deals, cache, controle=controler, budget=BUDGET, maintenant=None, proteges=(set(), [])):
    maintenant = maintenant or datetime.now(timezone.utc)
    urls = []
    vues = set()
    for d in deals:
        u = d.get("image_url") or ""
        if u and u not in vues and a_controler(cache.get(u), maintenant):
            vues.add(u)
            urls.append(u)
    # les jamais contrôlées d'abord, puis les plus anciennes
    urls.sort(key=lambda u: (u in cache, (cache.get(u) or {}).get("t", "")))
    a_faire = urls[:budget]
    avant = {u: dict(cache[u]) for u in a_faire if u in cache}
    with ThreadPoolExecutor(FILS) as pool:
        for u, r in zip(a_faire, pool.map(controle, a_faire)):
            cache[u] = {**r, "t": maintenant.isoformat(timespec="seconds")}

    controlees = len(a_faire)
    # Garde-fou « panne générale » calculé sur les images qui fonctionnaient ou n'avaient jamais été
    # contrôlées (02/01/2027) : les images déjà en échec sont recontrôlées à chaque passage, et leur
    # échec répété faisait croire à une panne (30 sur 587 = 5,1 %) : plus rien n'était retiré.
    neuves = [u for u in a_faire if (avant.get(u) or {}).get("etat") != "defectueuse"]
    echecs = sum(1 for u in neuves if cache[u]["etat"] == "defectueuse")
    securite = len(neuves) >= 50 and echecs / len(neuves) > SEUIL_SECURITE

    originales = {d.get("image_url") for d in deals}
    # Par serveur d'images (02/01/2027) : un 403 sur un serveur qui sert normalement ses autres
    # images = fichier absent (les CDN de type S3 répondent 403 pour un fichier inexistant) ;
    # un serveur qui refuse beaucoup d'images bloque les robots : on ne retire rien (non vérifiable).
    par_hote = defaultdict(Counter)
    for u in originales:
        e = cache.get(u)
        if u and e:
            par_hote[hote(u)][e.get("raison") if e.get("etat") == "defectueuse" else "ok"] += 1
    def bloque_robots(u):
        c = par_hote[hote(u)]
        return c["ok"] < 5 or c["http_403"] / max(1, c["ok"] + c["http_403"]) > 0.2
    garder, exclues, pub_gardees = [], [], []
    stats = Counter()
    boutiques = defaultdict(Counter)
    raisons = Counter()
    for d in deals:
        u = d.get("image_url") or ""
        b = d.get("merchant") or "?"
        e = cache.get(u) if u else {"etat": "defectueuse", "raison": "sans_image"}
        etat = (e or {}).get("etat") or "non_controlee"
        if etat == "defectueuse":
            r = e.get("raison") or ""
            # erreurs qui ne prouvent pas que l'image a disparu : offre gardée, « non vérifiable »
            if r in NON_PROBANTES or r.startswith("http_5") or (r == "http_403" and bloque_robots(u)):
                etat = "non_verifiable"
                raisons[("acces_refuse_robots" if r == "http_403" else r) + "_non_verifiable"] += 1
        stats[etat] += 1
        boutiques[b]["offres"] += 1
        boutiques[b][etat] += 1
        if etat == "recuperee" and e.get("image"):
            d["image_url"] = e["image"]
        if etat == "defectueuse":
            raisons[e.get("raison") or "inconnue"] += 1
            i = str(d.get("id") or "")
            if i in proteges[0] or any(i.startswith(x) for x in proteges[1]):
                stats["protegee"] += 1
                pub_gardees.append({"id": i, "boutique": b, "titre": d.get("title"), "raison": e.get("raison")})
            elif not securite:
                exclues.append({"id": d.get("id"), "boutique": b, "titre": d.get("title"), "raison": e.get("raison"), "image": u})
                boutiques[b]["exclues"] += 1
                continue
        garder.append(d)

    # cache borné aux images encore présentes
    presentes = originales
    for u in list(cache):
        if u not in presentes:
            del cache[u]

    rapport = {
        "date": maintenant.isoformat(timespec="seconds"),
        "offres": len(deals),
        "controlees_cette_nuit": controlees,
        "valides": stats["valide"],
        "recuperees": stats["recuperee"],
        "defectueuses": stats["defectueuse"],
        "exclues": len(exclues),
        "non_verifiables": stats["non_verifiable"],
        "non_controlees": stats["non_controlee"],
        "securite": securite,
        "alerte": (f"{echecs} échecs sur {controlees} contrôles (> {int(SEUIL_SECURITE * 100)} %) : panne probable, aucune offre retirée" if securite else None),
        "raisons": dict(raisons.most_common()),
        "boutiques": {b: dict(c) for b, c in sorted(boutiques.items(), key=lambda x: -x[1].get("defectueuse", 0))},
        "exemples": exclues[:40],
        # offres de la pub dont l'image est en échec : gardées en ligne, à vérifier à la main
        "pub_gardees": pub_gardees,
    }
    return garder, rapport


def tester():
    # dimensions
    png = b"\x89PNG\r\n\x1a\n" + b"\0\0\0\rIHDR" + struct.pack(">II", 900, 700) + b"\0" * 20
    assert dimensions(png) == (900, 700)
    gif = b"GIF89a" + struct.pack("<HH", 120, 90)
    assert dimensions(gif) == (120, 90)
    jpg = b"\xff\xd8" + b"\xff\xe0" + struct.pack(">H", 16) + b"\0" * 14 + b"\xff\xc0" + struct.pack(">HBHH", 17, 8, 600, 800) + b"\0" * 10
    assert dimensions(jpg) == (800, 600), dimensions(jpg)
    assert variantes("https://x/a_1200x.webp?v=1") == ["https://x/a_1200x.webp", "https://x/a_800x.webp", "https://x/a_600x.webp"]
    # traitement
    t0 = datetime(2027, 1, 2, tzinfo=timezone.utc)
    deals = [{"id": str(i), "merchant": "M", "image_url": f"https://i/{i}.jpg"} for i in range(100)]
    cassees = {"https://i/3.jpg", "https://i/7.jpg"}
    ctl = lambda u: {"etat": "defectueuse", "raison": "http_404"} if u in cassees else ({"etat": "recuperee", "image": u + "?r"} if u.endswith("/9.jpg") else {"etat": "valide"})
    cache = {}
    g, r = traiter([dict(d) for d in deals], cache, ctl, maintenant=t0)
    assert len(g) == 98 and r["exclues"] == 2 and r["recuperees"] == 1 and not r["securite"], r
    assert any(d["image_url"] == "https://i/9.jpg?r" for d in g)
    # le lendemain : rien à recontrôler sauf les échecs
    n = []
    g, r = traiter([dict(d) for d in deals], cache, lambda u: (n.append(u), ctl(u))[1], maintenant=t0 + timedelta(days=1))
    assert set(n) == cassees, n
    # panne générale : rien n'est retiré
    g, r = traiter([dict(d) for d in deals], {}, lambda u: {"etat": "defectueuse", "raison": "reseau"}, maintenant=t0)
    assert len(g) == 100 and r["securite"] and r["alerte"]
    # budget : le reste n'est pas contrôlé et reste en ligne
    g, r = traiter([dict(d) for d in deals], {}, ctl, budget=10, maintenant=t0)
    assert r["controlees_cette_nuit"] == 10 and r["non_controlees"] == 90 and len(g) >= 98
    # 403 : fichier absent sur un serveur sain (retiré) / serveur qui bloque les robots (gardé)
    d2 = [{"id": f"h{i}", "merchant": "H", "image_url": f"https://sain.cdn/{i}.jpg"} for i in range(20)] + \
         [{"id": f"b{i}", "merchant": "B", "image_url": f"https://bloque.cdn/{i}.jpg"} for i in range(10)] + \
         [{"id": "t1", "merchant": "T", "image_url": "https://lent.cdn/1.jpg"}]
    def ctl2(u):
        if u == "https://sain.cdn/0.jpg" or u.startswith("https://bloque.cdn/") and not u.endswith(("1.jpg", "2.jpg")):
            return {"etat": "defectueuse", "raison": "http_403"}
        if "lent" in u:
            return {"etat": "defectueuse", "raison": "delai"}
        return {"etat": "valide"}
    g, r = traiter([dict(d) for d in d2], {}, ctl2, maintenant=t0)
    ids = {d["id"] for d in g}
    assert "h0" not in ids and all(f"b{i}" in ids for i in range(10)) and "t1" in ids, (r["exclues"], r["raisons"])
    assert r["non_verifiables"] == 9, r
    # offres de la pub : jamais retirées, signalées
    g, r = traiter([dict(d) for d in deals], {}, ctl, maintenant=t0, proteges=({"3"}, []))
    assert len(g) == 99 and r["exclues"] == 1 and [x["id"] for x in r["pub_gardees"]] == ["3"], r
    import tempfile, os
    f = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False)
    json.dump({"offres": [{"id": "awin-D17002-404486_09_4070032660578"}, {"id": "awin-D14965-1040607500838D8B003"}, {"id": "awin-65156-1"}]}, f); f.close()
    ex, pre = prefixes_pub(f.name); os.unlink(f.name)
    assert "awin-D17002-404486_09_" in pre and "awin-D14965-1040607500838D8B" in pre and "awin-65156-1" in ex, (ex, pre)
    # images déjà en échec recontrôlées : pas de faux « panne générale »
    c3 = {f"https://i/{i}.jpg": {"etat": "defectueuse", "raison": "http_404", "t": t0.isoformat()} for i in range(10)}
    d3 = [{"id": str(i), "merchant": "M", "image_url": f"https://i/{i}.jpg"} for i in range(100)]
    c3.update({f"https://i/{i}.jpg": {"etat": "valide", "t": t0.isoformat()} for i in range(10, 100)})
    g, r = traiter([dict(d) for d in d3], c3, lambda u: {"etat": "defectueuse", "raison": "http_404"}, maintenant=t0 + timedelta(days=1))
    assert not r["securite"] and r["exclues"] == 10, r
    # variantes officielles (même photo)
    v = variantes("https://images2.productserve.com/?w=1200&h=1200&url=ssl%3Acdn.blazimg.com%2F1800%2Fproduct%2Fd%2Fx%2Fdx7956_virtual_front_-_1200x.webp")
    assert v[0] == "https://cdn.blazimg.com/1800/product/d/x/dx7956_virtual_front_-_2000x2000.webp", v
    v = variantes("https://cdn.media.amplience.net/i/drmartens/31060362.80.png?$medium$&bg=rgb(226%2C216%2C202)")
    assert v[0] == "https://cdn.media.amplience.net/i/drmartens/NX_31060362.80.png?$medium$&bg=rgb(226%2C216%2C202)", v
    print("sante-images : tests OK")


def main():
    if "--test" in sys.argv:
        return tester()
    chemin, cache_chemin, sortie = sys.argv[1:4]
    appliquer = "--appliquer" in sys.argv
    deals = json.load(open(chemin))
    cache = charger_cache(cache_chemin)
    pub = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--pub=")), "public/campagne/pub-soldes.json")
    garder, rapport = traiter(deals, cache, proteges=prefixes_pub(pub))
    rapport["applique"] = appliquer
    with gzip.open(cache_chemin, "wt") as f:
        json.dump(cache, f, separators=(",", ":"))
    json.dump(rapport, open(sortie, "w"), ensure_ascii=False, indent=1)
    if appliquer:
        json.dump(garder, open(chemin, "w"), ensure_ascii=False)
    print(f"::notice::Images : {rapport['controlees_cette_nuit']} contrôlées cette nuit, {rapport['valides']} valides, "
          f"{rapport['recuperees']} récupérées, {rapport['defectueuses']} défectueuses, {rapport['exclues']} offres retirées, "
          f"{rapport['non_controlees']} pas encore contrôlées")
    for x in rapport["pub_gardees"]:
        print(f"::warning::Offre de la pub gardée malgré une image en échec : {x['id']} ({x['boutique']}, {x['raison']})")
    if rapport["alerte"]:
        print(f"::warning::{rapport['alerte']}")


if __name__ == "__main__":
    main()
